// Content-free timing marks for the conversation targets (T1, T2, T5, T6, T8 in the plan).
// Nothing here stores words, audio or identifiers. Export with window.atlasTiming.summary().
import { flag } from './flags.ts';

export type MarkName =
  | 'speech.onset' // VAD saw a possible start of student speech
  | 'speech.confirm' // speech long enough to count as an interruption
  | 'speech.revert' // false start, teacher volume restored
  | 'speech.end' // last voiced frame of an utterance
  | 'transcript.final' // final words available
  | 'audio.ducked' // teacher volume lowered
  | 'audio.stopped' // teacher audio stopped after an interruption
  | 'audio.playing' // a teacher sentence started playing
  | 'command.sent' // a teaching request left the browser
  | 'turn.composing' // the model started writing
  | 'turn.result' // the complete turn arrived
  | 'draw.applied'; // a board element appeared

export type Metric = 'T1 duck' | 'T2 stop' | 'T5 transcript' | 'T6 first audio' | 'T6b model first text' | 'T8 sync';

type Event = { name: MarkName; at: number };
const events: Event[] = [];
const samples = new Map<Metric, number[]>();
const listeners = new Set<() => void>();
let last: Partial<Record<MarkName, number>> = {};

export function percentile(values: number[], p: number) {
  if (!values.length) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index];
}

function record(metric: Metric, ms: number) {
  if (!Number.isFinite(ms) || ms < 0 || ms > 120000) return;
  const list = samples.get(metric) ?? [];
  list.push(Math.round(ms));
  if (list.length > 200) list.shift();
  samples.set(metric, list);
}

/** Record a mark and derive any metric that ends at it. */
export function mark(name: MarkName, at = performance.now()) {
  if (!flag('timing')) return;
  events.push({ name, at });
  if (events.length > 600) events.shift();
  const since = (from: MarkName) => (last[from] === undefined ? NaN : at - last[from]!);
  if (name === 'audio.ducked') record('T1 duck', since('speech.onset'));
  if (name === 'audio.stopped') record('T2 stop', since('speech.onset'));
  if (name === 'turn.composing') record('T6b model first text', since('command.sent'));
  if (name === 'audio.playing' && last['command.sent'] !== undefined && (last['audio.playing'] ?? 0) < last['command.sent']!) {
    // First teacher audio after a request, measured from the end of the student's speech when it caused the request.
    const origin =
      last['speech.end'] !== undefined && last['speech.end']! <= last['command.sent']! ? last['speech.end']! : last['command.sent']!;
    record('T6 first audio', at - origin);
  }
  last[name] = at;
  listeners.forEach((l) => l());
}

/** Record a metric measured directly by its owner (for example T5, paired per utterance by the voice session). */
export function measure(metric: Metric, ms: number) {
  if (!flag('timing')) return;
  record(metric, ms);
  listeners.forEach((l) => l());
}

/** Speech-to-drawing offset: when a board element appeared versus when its anchor said it should. */
export function syncError(expectedAt: number, appliedAt = performance.now()) {
  if (!flag('timing')) return;
  record('T8 sync', Math.abs(appliedAt - expectedAt));
}

export function summary() {
  return Object.fromEntries(
    [...samples.entries()].map(([metric, list]) => [
      metric,
      { n: list.length, p50: percentile(list, 50), p95: percentile(list, 95), last: list.at(-1) },
    ]),
  ) as Partial<Record<Metric, { n: number; p50: number; p95: number; last?: number }>>;
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function resetTiming() {
  events.length = 0;
  samples.clear();
  last = {};
  listeners.forEach((l) => l());
}

if (typeof window !== 'undefined')
  (window as unknown as { atlasTiming: unknown }).atlasTiming = {
    summary,
    events: () => events.map((e) => ({ ...e })),
    reset: resetTiming,
  };
