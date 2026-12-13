// Development probe: which Responses API features work with a ChatGPT plan token, and how fast.
// Run: node --use-system-ca scripts/probe-plan-capabilities.ts [port] [report.json]
// Then open http://127.0.0.1:<port>/start and sign in. The probe makes about ten small
// requests against the signed-in plan, writes a redacted report and revokes its token.
// Tokens, identity claims and account IDs stay in memory and are never printed or written.
import { createServer } from 'node:http';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { writeFile } from 'node:fs/promises';

const port = Number(process.argv[2] ?? 4199);
const reportPath = process.argv[3] ?? 'capability-probe.json';
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw Error('Invalid port');
const origin = 'http://127.0.0.1:' + port;
const redirect = origin + '/auth/callback';
const issuer = 'https://auth.openai.com';
const resource = 'https://api.openai.com/v1';
const scopes = 'openid profile email offline_access resource.invoke chatgpt.tokens.use.direct';
const random = () => randomBytes(32).toString('base64url');
const challenge = (v: string) => createHash('sha256').update(v).digest('base64url');
const login = { state: random(), nonce: random(), verifier: random(), used: false };

type Result = {
  name: string;
  model?: string;
  status?: number;
  ok: boolean;
  error?: { code?: string; param?: string; message?: string };
  firstEventMs?: number;
  firstTextMs?: number;
  firstActionMs?: number;
  firstToolCallMs?: number;
  toolCallsDone?: { name: string; ms: number }[];
  completedMs?: number;
  reported?: string;
  usage?: unknown;
  events?: Record<string, number>;
  output?: string;
  parsed?: boolean;
};
const report: { at: string; scopesGranted?: boolean; models?: unknown[]; results: Result[]; revoked?: boolean } = {
  at: new Date().toISOString(),
  results: [],
};

// Counts completed elements of a top-level "actions" array while text streams in.
function actionScanner() {
  let depth = 0,
    inString = false,
    escape = false,
    key = '',
    lastKey = '',
    arrayDepth = -1,
    count = 0;
  return (chunk: string) => {
    for (const ch of chunk) {
      if (inString) {
        if (escape) escape = false;
        else if (ch === '\\') escape = true;
        else if (ch === '"') {
          inString = false;
          lastKey = key;
        } else key += ch;
        continue;
      }
      if (ch === '"') {
        inString = true;
        key = '';
      } else if (ch === '{') depth++;
      else if (ch === '[') {
        depth++;
        if (arrayDepth < 0 && lastKey === 'actions') arrayDepth = depth;
      } else if (ch === '}' || ch === ']') {
        depth--;
        if (ch === '}' && depth === arrayDepth) count++;
      }
    }
    return count;
  };
}

async function respond(name: string, token: string, body: Record<string, unknown>) {
  const result: Result = { name, model: body.model as string, ok: false, events: {} };
  const t0 = performance.now();
  const ms = () => Math.round(performance.now() - t0);
  const scan = actionScanner();
  let text = '';
  try {
    const r = await fetch(resource + '/responses', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(90000),
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify({ ...body, stream: true, store: false }),
    });
    result.status = r.status;
    if (!r.ok || !r.body) {
      const fault = (await r.json().catch(() => null)) as { error?: Record<string, string> } | null;
      result.error = {
        code: fault?.error?.code,
        param: fault?.error?.param,
        message: fault?.error?.message?.slice(0, 240),
      };
      return result;
    }
    const reader = r.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = '';
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      buffer += part.value;
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';
      for (const line of lines) {
        if (!line.startsWith('data:') || line.includes('[DONE]')) continue;
        const e = JSON.parse(line.slice(5));
        result.firstEventMs ??= ms();
        result.events![e.type] = (result.events![e.type] ?? 0) + 1;
        if (e.type === 'response.output_text.delta') {
          result.firstTextMs ??= ms();
          text += e.delta;
          if (scan(e.delta) > 0) result.firstActionMs ??= ms();
        }
        if (e.type === 'response.function_call_arguments.delta') result.firstToolCallMs ??= ms();
        if (e.type === 'response.output_item.done' && e.item?.type === 'function_call') {
          result.firstActionMs ??= ms();
          (result.toolCallsDone ??= []).push({ name: String(e.item.name), ms: ms() });
          text += '\n' + e.item.name + ' ' + String(e.item.arguments ?? '').slice(0, 200);
        }
        if (e.type === 'response.completed') {
          result.completedMs = ms();
          result.reported = e.response?.model;
          result.usage = e.response?.usage;
          result.ok = true;
        }
        if (e.type === 'error' || e.type === 'response.failed' || e.type === 'response.incomplete') {
          const err = e.response?.error ?? e.error ?? e;
          result.error = { code: err?.code, param: err?.param, message: String(err?.message ?? '').slice(0, 240) };
        }
      }
    }
  } catch (e) {
    result.error = { message: (e as Error).name + ': ' + (e as Error).message.slice(0, 200) };
  }
  result.output = text.slice(0, 600);
  try {
    const value = JSON.parse(text.trim().replace(/^`{3}(?:json)?\s*|\s*`{3}$/gi, ''));
    result.parsed = Array.isArray(value?.actions);
  } catch {
    result.parsed = false;
  }
  return result;
}

const user = (text: string) => [{ role: 'user', content: [{ type: 'input_text', text }] }];
const teachingTask =
  'A Class 8 student interrupted: "Wait, why do both sides of a square need to match?" ' +
  'The board shows 36 tiles arranged as 2 rows of 18.';
const actionInstructions =
  'You are a patient tutor. Return only JSON {"actions":[...]} with 3 to 5 items, in teaching order. ' +
  'Each item is {"kind":"say","text":"one short spoken sentence"} or ' +
  '{"kind":"highlight","target":"tiles.edge.top|tiles.edge.left"} or, last, {"kind":"ask","text":"one check question"}.';
const fn = (name: string, description: string, properties: Record<string, unknown>) => ({
  type: 'function',
  name,
  description,
  strict: true,
  parameters: { type: 'object', properties, required: Object.keys(properties), additionalProperties: false },
});
const tools = [
  fn('say', 'Speak one short sentence to the student.', { text: { type: 'string' } }),
  fn('highlight', 'Highlight a board object.', { target: { type: 'string', enum: ['tiles.edge.top', 'tiles.edge.left'] } }),
  fn('ask', 'Ask one check question and end the turn.', { text: { type: 'string' } }),
];
const toolInstructions =
  'You are a patient tutor. Teach by calling the tools in order: two or three say calls, one highlight, then one ask. Do not write plain text.';

async function runProbes(token: string) {
  const list = await fetch(resource + '/models', {
    headers: { authorization: 'Bearer ' + token },
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
  });
  const data = (await list.json().catch(() => ({}))) as {
    models?: { slug: string; display_name?: string; visibility?: string; input_modalities?: string[] }[];
  };
  const visible = (data.models ?? []).filter((m) => m.visibility === 'list' && m.slug !== 'auto');
  report.models = visible.map((m) => ({ id: m.slug, name: m.display_name, inputs: m.input_modalities }));
  console.log('Models listed: ' + visible.map((m) => m.slug).join(', '));
  if (!visible.length) return;
  const primary = visible[0].slug;
  const base = { model: primary };
  const steps: [string, Record<string, unknown>][] = [
    ['baseline-text', { ...base, instructions: 'Reply with one short sentence.', input: user('Say hello to a Class 8 student.') }],
    ['actions-json-prompt', { ...base, instructions: actionInstructions, input: user(teachingTask) }],
    [
      'actions-json-schema',
      {
        ...base,
        instructions: actionInstructions,
        input: user(teachingTask),
        text: {
          format: {
            type: 'json_schema',
            name: 'teaching_actions',
            strict: true,
            schema: {
              type: 'object',
              additionalProperties: false,
              required: ['actions'],
              properties: {
                actions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    additionalProperties: false,
                    required: ['kind', 'text', 'target'],
                    properties: {
                      kind: { type: 'string', enum: ['say', 'highlight', 'ask'] },
                      text: { type: ['string', 'null'] },
                      target: { type: ['string', 'null'] },
                    },
                  },
                },
              },
            },
          },
        },
      },
    ],
    ['tools-top-level', { ...base, instructions: toolInstructions, input: user(teachingTask), tools }],
    [
      'tools-namespace',
      {
        ...base,
        instructions: toolInstructions,
        input: user(teachingTask),
        tools: [{ type: 'namespace', name: 'atlas_board', description: 'Canvas Atlas teaching actions.', tools }],
      },
    ],
    [
      'tools-additional-input',
      {
        ...base,
        instructions: toolInstructions,
        input: [{ type: 'additional_tools', tools }, ...user(teachingTask)],
      },
    ],
    [
      'reasoning-low',
      { ...base, instructions: 'Reply with one short sentence.', input: user('Say hello to a Class 8 student.'), reasoning: { effort: 'low' } },
    ],
    [
      'prompt-cache-key',
      { ...base, instructions: 'Reply with one short sentence.', input: user('Say hello to a Class 8 student.'), prompt_cache_key: 'atlas-probe' },
    ],
  ];
  for (const m of visible.slice(1, 3).map((v) => v.slug))
    steps.push(['actions-json-prompt', { model: m, instructions: actionInstructions, input: user(teachingTask) }]);
  for (const [name, body] of steps) {
    const r = await respond(name, token, body);
    report.results.push(r);
    console.log(
      [
        name.padEnd(24),
        String(r.model).padEnd(18),
        r.ok ? 'ok ' : 'ERR',
        'status ' + (r.status ?? '-'),
        'first text ' + (r.firstTextMs ?? '-') + ' ms',
        'first action ' + (r.firstActionMs ?? '-') + ' ms',
        'done ' + (r.completedMs ?? '-') + ' ms',
        r.error ? 'error ' + [r.error.code, r.error.param].filter(Boolean).join('/') : '',
      ].join(' | '),
    );
  }
}

async function revoke(client: string, refresh?: string) {
  if (!refresh) return false;
  const r = await fetch(issuer + '/api/accounts/oauth/revoke', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    body: new URLSearchParams({ client_id: client, token: refresh, token_type_hint: 'refresh_token' }),
  }).catch(() => undefined);
  return !!r?.ok;
}

const server = createServer(async (req, res) => {
  if (req.headers.host !== '127.0.0.1:' + port || req.socket.remoteAddress !== '127.0.0.1') {
    res.writeHead(403).end();
    return;
  }
  const url = new URL(req.url ?? '/', origin);
  if (url.pathname === '/start') {
    const p = new URLSearchParams({
      client_id: 'dynamic_agent_client',
      response_type: 'code',
      redirect_uri: redirect,
      ext_agent_host_id: 'urn:uuid:' + randomUUID(),
      agent_name_hint: 'Canvas Atlas',
      resource,
      scope: scopes,
      state: login.state,
      nonce: login.nonce,
      code_challenge_method: 'S256',
      code_challenge: challenge(login.verifier),
    });
    res.writeHead(302, { location: issuer + '/api/accounts/authorize?' + p }).end();
    return;
  }
  if (url.pathname !== '/auth/callback' || login.used || url.searchParams.get('state') !== login.state) {
    res.writeHead(404).end();
    return;
  }
  login.used = true;
  const page = (message: string) =>
    res
      .writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      .end('<!doctype html><title>Canvas Atlas probe</title><p style="font:18px sans-serif">' + message + '</p>');
  if (url.searchParams.get('error')) {
    page('Sign-in was not completed. You can close this tab.');
    console.log('Sign-in returned an error: ' + url.searchParams.get('error'));
    server.close();
    return;
  }
  const client = url.searchParams.get('client_id') ?? '';
  try {
    const t = await fetch(issuer + '/api/accounts/oauth/token', {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        client_id: client,
        code: url.searchParams.get('code') ?? '',
        redirect_uri: redirect,
        code_verifier: login.verifier,
        resource,
      }),
    });
    if (!t.ok) throw Error('Token exchange failed with HTTP ' + t.status);
    const tokens = (await t.json()) as { access_token: string; refresh_token?: string; scope?: string };
    const granted = (tokens.scope ?? '').split(/\s+/);
    report.scopesGranted = granted.includes('chatgpt.tokens.use.direct') && granted.includes('resource.invoke');
    page('Signed in. The capability probe is running in the terminal. You can close this tab.');
    console.log('Signed in. Plan scopes granted: ' + report.scopesGranted);
    if (report.scopesGranted) await runProbes(tokens.access_token);
    report.revoked = await revoke(client, tokens.refresh_token);
    console.log('Token revoked: ' + report.revoked);
  } catch (e) {
    page('The probe could not finish sign-in. You can close this tab.');
    console.log('Probe failed: ' + (e as Error).message);
  } finally {
    await writeFile(reportPath, JSON.stringify(report, null, 2));
    console.log('Report written to ' + reportPath);
    server.close();
  }
});
server.listen(port, '127.0.0.1', () => console.log('Open ' + origin + '/start to sign in (expires in 15 minutes).'));
setTimeout(() => {
  if (!login.used) {
    console.log('No sign-in within 15 minutes. Exiting.');
    server.close();
  }
}, 15 * 60 * 1000).unref();
