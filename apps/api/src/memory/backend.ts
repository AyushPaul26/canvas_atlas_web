// The only file that talks to Geniffy. Everything else uses this small interface, so tests can run on a fake and the
// key never leaves the server. The key comes from GENIFFY_API_KEY (the SDK also reads it from a .env file in the
// folder the server runs in); it is never sent to a browser or written to a log.
import { Geniffy, GeniffyError } from 'geniffy';

export type Labels = Record<string, string>;
export type StoredMemory = { id: number; text: string; status: string };
export interface MemorySpace {
  /** What this moment needs, written for a prompt; '' when nothing is known. */
  briefing(cue: string, budgetChars?: number): Promise<string>;
  /** Saves a note. Geniffy learns from it in the background (usually seconds). */
  add(note: { text: string; title: string; labels: Labels; saidAt?: string }): Promise<{ id: string }>;
  addFile(data: Uint8Array, filename: string, labels: Labels): Promise<{ id: string }>;
  /** Waits until a source is learned (or failed), and returns its status. */
  wait(sourceId: string, timeoutMs: number): Promise<string>;
  /** The memories learned from sources carrying these labels, newest first. */
  list(labels: Labels): Promise<StoredMemory[]>;
  /** Replaces a wrong or outdated memory. The old one stays in its history and is never used again. Returns the
   *  correction's source, which Geniffy learns like any note. */
  correct(id: number, text: string): Promise<{ sourceId: string }>;
}
export interface MemoryBackend {
  space(name: string): MemorySpace;
  /** Erases a space and everything in it, for good. */
  forget(name: string): Promise<void>;
}

/** A failed memory call, with Geniffy's request id when the call arrived, for the log and for support. */
export class MemoryError extends Error {
  requestId?: string;
  constructor(message: string, requestId?: string, cause?: unknown) {
    super(message, { cause });
    this.requestId = requestId;
  }
}
async function logged<T>(operation: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    const request = e instanceof GeniffyError ? e.requestId : undefined;
    const reason = e instanceof GeniffyError ? (e.code ?? String(e.status ?? 'network')) : 'unexpected';
    // The request id is safe to log: it names the call in Geniffy's Requests page and carries no content or key.
    console.warn('Geniffy ' + operation + ' failed: ' + reason + (request ? ' (X-Request-ID ' + request + ')' : ''));
    throw new MemoryError(
      e instanceof GeniffyError && e.status === 401
        ? 'The Geniffy key was refused. Check GENIFFY_API_KEY.'
        : 'Memory is unavailable right now. Teaching continues without it.',
      request,
      e,
    );
  }
}

/** Geniffy, or undefined when no key is configured (the classroom then runs without memory). */
export function geniffyBackend(apiKey = process.env.GENIFFY_API_KEY): MemoryBackend | undefined {
  let client: Geniffy;
  try {
    // One client for the whole process. Memory calls are only ever made on a space bound to one student or batch,
    // never on the client itself, which would write to the account owner's own memory.
    client = new Geniffy(apiKey ? { apiKey, integration: 'canvas-atlas/0.1' } : { integration: 'canvas-atlas/0.1' });
  } catch {
    return undefined;
  }
  return {
    space(name) {
      const s = client.space(name);
      return {
        briefing: (cue, budgetChars = 3000) => logged('briefing', () => s.briefing({ cue, budgetChars })),
        add: (note) => logged('add', async () => ({ id: (await s.memories.add(note)).id })),
        addFile: (data, filename, labels) =>
          logged('add file', async () => ({
            id: (await s.memories.addFile(data, { filename, title: filename, labels })).id,
          })),
        wait: (id, timeoutMs) => logged('wait', async () => (await s.sources.wait(id, { timeoutMs })).status),
        list: (labels) =>
          logged('list', async () =>
            (await s.memories.list({ labels, limit: 50 })).memories.map((m) => ({
              id: m.id,
              text: m.text,
              status: m.status,
            })),
          ),
        correct: (id, text) =>
          logged('correct', async () => ({ sourceId: (await s.memories.correct(id, text)).source.id })),
      };
    },
    forget: (name) => logged('forget space', () => client.forgetSpace(name)),
  };
}
