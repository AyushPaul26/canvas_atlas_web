import type { FastifyInstance, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { ClientError } from '../repository.ts';
import type { Command, Reply } from '../../../../packages/protocol/src/live-classroom.ts';
import { visualModel, catalogueText, visualLibrary, type Area } from '../../../../packages/protocol/src/visual-library.ts';
import { activity } from '../../../../packages/teacher/src/live/activities.ts';
export const planInstructions =
  'Plan only. Return JSON without fences {title,subject,reason,goals:[{title,objective,evidence,minutes,kind,value,page}]}. Provide 3 to 5 editable objectives, with no script or answer key. Short titles (120 characters), reason under 300 characters, objective and expected evidence under 180 characters each. minutes 1 to 15, page a supplied page number or null. Start from relevant prior evidence, respect syllabus prerequisites. If ambiguous first ask a clarifying question during teaching. Kinds: open for arbitrary subjects including diagrams, earth for Earth rotation and orbit, square for side of a tiled square (value is its perfect square AREA from 4 to 144), garden for side in metres of a square of a different perfect square area, estimate for bounding a non-square root below 144, equation for x+n=2n+2 with n=value, parabola for y=x²-c, fraction for adding two fractions with fraction strips (value 1 to 8 picks the problem: 1 is 1/2+1/3, 2 is 1/4+1/4, 3 is 1/3+1/6, 4 is 1/2+1/4, 5 is 2/5+1/5, 6 is 1/2+1/2, 7 is 3/8+1/4, 8 is 1/3+1/3). Use an integer value from 1 to 144, 1 for open or earth. Use open for anything that does not exactly fit. For square roots prefer square 36, garden 49 and estimate 50 unless prior evidence or the request suggests another number.';
/**
 * Subject first, then topic, then the path: how the planner chooses a subject and a visual for each step. Names only,
 * so it also fits the small allowance of the free models.
 */
export function planVisualsInstructions(area?: Area) {
  const models = visualLibrary.filter((m) => !area || m.area === area).map((m) => m.name + ' (' + m.title + ')');
  return (
    ' Work in this order: the subject, then the topic within it, then a path of steps that each build on the one before, from something the student can see to something they can do alone. ' +
    (area
      ? 'The student chose the subject ' + area + ': teach the topic as part of it, and return "area":"' + area + '".'
      : 'Return "area": science, maths or social (history, geography, civics, economics), or null when none fits.') +
    ' Give every goal of kind open a "visual": what the board will show for it. Use a ready-made model when one fits the step: ' +
    models.join(', ') +
    '. Otherwise one of: ' +
    'map (places, routes and regions on real terrain, with its own timeline of events: the best choice for history and geography), timeline (events in order when places do not matter), chart (only for a step about real figures), graph (functions and coordinates), physics (forces and motion), sketch (anything else drawn on the board)' +
    '. Neighbouring steps may share a model and look at different parts of it.'
  );
}
/** The living map, timeline and chart in as few words as the free models' allowance needs. */
const drawnLive: Record<string, string> = {
  map: '"map":{"region":"world | india | south-asia | asia | middle-east | europe | mediterranean | africa | north-america | south-america | oceania","places":[{"id":"delhi","label":"Delhi","at":[longitude,latitude],"kind":"city | capital | port | battle | monument | event | nature","note":"one fact"}],"routes":[{"id":"march","label":"Salt March","points":[[longitude,latitude],[longitude,latitude]],"tone":"gold"}],"areas":[]},"timeline":{"events":[{"id":"e1930","label":"Salt March","when":"March 1930","year":1930,"place":"id of a place or left out","note":"one fact"}]}. Use 2 to 6 places with true coordinates, and 2 to 6 events in order. Leave timeline out when time does not matter',
  chart: '"chart":{"kind":"bar | line | share","title":"...","unit":"...","labels":["..."],"series":[{"id":"a","label":"...","values":[1,2]}],"source":"..."}. Only figures you are sure of, rounded',
};
/** For the free models: the step's model is already on the board, and the tutor only has to speak about it. */
export function plannedVisualInstructions(visual: string | null | undefined) {
  // History happens somewhere: a timeline comes with its map.
  if (visual === 'timeline') visual = 'map';
  if (visual && Object.hasOwn(drawnLive, visual))
    return (
      ' The board of this step is a living picture, so the rule about a drawing or marks does not apply: marks and drawing must be [] and "scene" is required, or the student sees an empty board. "scene":{' +
      drawnLive[visual] +
      '. ids are lowercase letters, digits and hyphens. Everything appears as you say its label, so cues must have 3 or 4 entries: each say names the next thing by its label, as a story with people, causes and consequences.'
    );
  if (!visual || !visualModel(visual)) return '';
  return (
    ' The board already shows this ready-made moving model, so leave marks and drawing empty and teach from it:\n' +
    catalogueText(undefined, visual) +
    '\nEach part lights up when you say its name, so cues must have 3 or 4 entries, each saying what one or two parts do, by name, in plain words. To move a slider while you speak, add "scene":{"actions":[{"do":"set","target":"slider id","value":number,"cue":index of the sentence}]}. The student can move the sliders too: invite them to try one and predict what will happen.'
  );
}
/** A study pack from a finished lesson: the reel and the colourful notes are both made from it. */
export const studyInstructions =
  'Write a study pack for the student who took this lesson, from the lesson record in context. Return only a JSON object without fences: {title, summary, ideas:[{title, points, term, meaning, step}], watch:[{mistake, fix}], quiz:[{question, options, answer, why}], next}. summary is one sentence. ideas has 2 to 5 key ideas in teaching order, each with a short title, 1 to 3 points (each one plain sentence under 25 words), optionally one key term with its meaning, and step set to the id of the lesson step it comes from. watch has up to 3 mistakes this student really made, one per distinct mistake, taken from wrong answers in the record or from the memory notes, each with a one-sentence fix; never invent a mistake, use [] when there are none. quiz has 2 to 4 multiple-choice questions on what was taught: options are 3 or 4 short distinct choices, answer is the 0-based index of the correct option, why explains it in one sentence. next suggests one thing to practise next. Speak to the student as you. Use only what the lesson taught, the learner language and plain text without markdown.';
export const turnInstructions =
  'Conduct ONE short live tutoring turn in the learner language. The roadmap is context. Never script future turns. Read the visible board, selected object, recent discussion, experiment state and the student’s latest event. Start by illustrating a single idea and inviting a prediction. On continue, use new evidence and the interruption to choose the next explanation or demonstration. Do not repeat the previous transcript. On ask or help answer the student’s question with a temporary board example and preserve the original task. If heardBeforeInterruption is present the student spoke over you and heard only that part: respond to what they said first and do not assume they heard unheardAfterInterruption. On answer assess the method, use a different visual to repair mistakes and clarify when ambiguous. Follow supplied math constraints. Only actual hints or solutions count as assisted. ' +
  'Return plain JSON without markdown: {"action":"demonstrate","cues":[{"say":"short spoken phrase","write":"equation or caption","focus":"none"}],"question":"one check","why":"short explanation of the teaching choice for the student","verdict":"unassessed","assisted":false,"marks":[]}. Use 1-4 cues. say and why up to 300 characters each, write up to 120, question up to 240. focus top, left, both, total or none. action explain, clarify, demonstrate, experiment, check, advance or choice. verdict unassessed except answer (unclear, retry, correct). ' +
  'For each new concept or request to illustrate, create a fresh visual for THIS explanation. For open topics always include a drawing or marks. Choose one form. A diagram uses marks [{id,label,column,row,shape,cue,from}] with unique cells on a 3 by 3 grid, indices 0-2, shape circle, box or text, from an earlier id for a link or null. A custom sketch uses drawing [{id,kind,points,label,tone,cue}] up to 24 shapes in a 900 by 450 canvas. points are [x,y] pairs. Use two opposite corners for box or ellipse, two endpoints for line or arrow, 2 to 48 points for path, one point for label. Only label draws text. Other shapes need short accessible names too. Use tone sky, gold, mint or ink. Keep text short, inside the canvas and separate. All ids unique lowercase slugs starting with letters, labels up to 64 characters, cue is the zero-based index of the matching spoken phrase. Build the visual across cues and reuse relevant IDs. ' +
  'Visual style: everything a cue names or counts must appear on the board in that same cue, as a shape, a label or an arrow pointing at it. Draw the picture in the left two thirds (x 40 to 600) and put labels and equations on the right (x 620 to 860), at least 30 units from every edge, with labels never overlapping shapes or each other. Use 6 to 16 shapes with one main subject; closed paths (first point equals last) are filled. Speak for the ear: short sentences, one idea each, numbers as words in say but digits in write and labels. Put one short equation or result in write when there is one. ' +
  'Prefer the interactive board when it fits. For square choose board:{rows:integer factor of area no larger than its root}. For parabola choose board:{variable:integer from -9 to 9}, for equation a subtraction 0 to value, for fraction the number of equal pieces to cut both strips into, 1 to 12. Do not change the problem under assessment. For a direct visual follow-up you may use a diagram or sketch instead. No code, markup or external resources.';
export function constraints(command: Command) {
  const { goal, frame, event } = command;
  if (['open', 'earth'].includes(goal.kind) || event.kind === 'continue') return undefined;
  const { question, verdict, action } = activity(goal, frame, event);
  return { question, verdict, action };
}
type Entry = {
  fingerprint: string;
  response: Promise<unknown>;
  revision: number;
  step: string;
  event: Command['event'];
  /** Set once the turn has advanced the track. */
  committed?: boolean;
  /** The browser discarded this turn, so it must not commit (or, if newest, is rolled back). */
  abandoned?: boolean;
};
type Track = { next: number; cache: Map<string, Entry>; time: number; pending: boolean };
// Short-lived retry window for an authenticated pilot. Saved lessons are authoritative on cold start.
export function turnQueue() {
  const tracks = new Map<string, Track>();
  const run = async (
    owner: string,
    input: { command?: Command },
    signal: AbortSignal,
    generate: () => Promise<unknown>,
  ) => {
    const c = input.command;
    if (!c) return generate();
    const id = JSON.stringify([owner, c.lesson]);
    for (const [key, t] of tracks) if (!t.pending && Date.now() - t.time > 30 * 60 * 1000) tracks.delete(key);
    if (!tracks.has(id) && tracks.size >= 256)
      throw new ClientError('This classroom is busy. Try again later.', 429);
    const track: Track = tracks.get(id) ?? {
      next: c.revision,
      cache: new Map(),
      time: Date.now(),
      pending: false,
    };
    // The command identifies a turn. The context (playback position, recent text) may change between a request
    // and its same-key retry, so it is not part of the fingerprint.
    const fingerprint = createHash('sha256')
      .update(JSON.stringify({ ...input, context: undefined }))
      .digest('hex');
    const prior = track.cache.get(c.key);
    if (prior) {
      if (prior.fingerprint !== fingerprint)
        throw new ClientError('That command has changed. Reload this lesson.', 409);
      return prior.response;
    }
    if (track.pending)
      throw new ClientError('The previous turn is still finishing. Try again in a moment.', 409, 'busy');
    if (c.revision !== track.next)
      throw new ClientError(
        'The lesson changed in another request. Reopen the latest saved lesson.',
        409,
        'revision',
      );
    tracks.set(id, track);
    track.pending = true;
    const entry: Entry = { fingerprint, response: Promise.resolve(), revision: c.revision, step: c.step, event: c.event };
    const response = Promise.resolve()
      .then(generate)
      .then((result) => {
        signal.throwIfAborted();
        if (entry.abandoned) throw new ClientError('This turn was cancelled.', 409, 'cancelled');
        const reply = (result as { reply: Reply }).reply;
        if (!reply) throw new ClientError('A teaching turn is missing.', 502);
        track.next++;
        entry.committed = true;
        const modelUse = (result as { modelUse?: unknown }).modelUse;
        return { reply, revision: track.next, key: c.key, ...(modelUse ? { modelUse } : {}) };
      })
      .catch((e) => {
        track.cache.delete(c.key);
        throw e;
      })
      .finally(() => {
        track.pending = false;
        track.time = Date.now();
      });
    entry.response = response;
    track.cache.set(c.key, entry);
    if (track.cache.size > 20) track.cache.delete(track.cache.keys().next().value!);
    return response;
  };
  const replay = async (owner: string, lesson: string, after: number, key: string) => {
    const track = tracks.get(JSON.stringify([owner, lesson]));
    if (!track || Date.now() - track.time > 30 * 60 * 1000) return;
    const entry = track.cache.get(key);
    if (!entry || entry.revision !== after) return;
    const accepted = (await entry.response) as { reply: Reply; revision: number; key: string };
    return { ...accepted, step: entry.step, event: entry.event };
  };
  // The browser cancelled a turn. One still generating will not commit. One already committed is forgotten if it is
  // the newest, so the browser (which discarded it) and the server agree on the revision again.
  const abandon = (owner: string, lesson: string, key: string) => {
    const track = tracks.get(JSON.stringify([owner, lesson]));
    const entry = track?.cache.get(key);
    if (!track || !entry) return;
    entry.abandoned = true;
    if (entry.committed && track.next === entry.revision + 1) {
      track.next = entry.revision;
      track.cache.delete(key);
    }
  };
  return Object.assign(run, { replay, abandon });
}

// Finite catch-up stream. A reconnect can only replay a committed turn for that account.
export function eventRoutes(
  app: FastifyInstance,
  queue: ReturnType<typeof turnQueue>,
  owner: (req: FastifyRequest) => Promise<string> | string,
) {
  app.get(
    '/api/lessons/:id/events',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const account = await owner(req);
      const { id } = z.object({ id: z.uuid() }).parse(req.params);
      const { after, key } = z
        .object({ after: z.coerce.number().int().nonnegative(), key: z.uuid() })
        .parse(req.query);
      const accepted = await queue.replay(account, id, after, key);
      if (!accepted) return reply.code(204).send();
      if ((await owner(req)) !== account) throw new ClientError('Reconnect your account.', 403);
      return reply
        .type('text/event-stream')
        .header('Cache-Control', 'private, no-store')
        .send('id: ' + accepted.revision + '\nevent: turn\ndata: ' + JSON.stringify(accepted) + '\n\n');
    },
  );
  app.post(
    '/api/lessons/:id/abandon',
    { config: { rateLimit: { max: 30, timeWindow: '1 minute' } } },
    async (req, reply) => {
      const account = await owner(req);
      const { id } = z.object({ id: z.uuid() }).parse(req.params);
      const { key } = z.object({ key: z.uuid() }).parse(req.body);
      queue.abandon(account, id, key);
      return reply.code(204).send();
    },
  );
}
