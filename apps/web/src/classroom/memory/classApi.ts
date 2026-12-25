// The browser side of student memory. It never sees the Geniffy key: every call goes to this classroom's own server,
// which knows the learning student from a signed cookie and talks to Geniffy.
import { useSyncExternalStore } from 'react';
import type { Goal } from '../../../../../packages/protocol/src/live-classroom';
import type { Recall } from '../../../../../packages/teacher/src/live/activities';
import { topicOf } from '../../../../../packages/teacher/src/live/misconceptions';
import type { Mistake } from '../../../../../packages/protocol/src/mistakes';
import { connected, request } from '../store';

export type Student = { id: string; name: string; created: number };
export type ClassInfo =
  | { enabled: false; reason: string }
  | {
      enabled: true;
      current: Student | null;
      /** Everything the learning student got wrong and why. */
      mistakes?: Mistake[];
      batch: { name: string; syllabus?: string };
      mastery: number;
      students: {
        id: string;
        name: string;
        open: { id: string; label: string; since: string; wrong: number; streak: number }[];
        mastered: { id: string; label: string; on?: string; correction?: 'pending' | 'done' | 'failed' }[];
      }[];
      common: { id: string; label: string; topic: string; open: string[]; mastered: string[] }[];
    };
export type MemoryEvent = { kind: 'saved' | 'noticed' | 'mastered' | 'error'; text: string; at: number };
type State = {
  info?: ClassInfo;
  /** What memory brought back when the current lesson started. */
  session?: { lesson: string; student: string; studentId: string; briefing: string; recall?: Recall };
  events: MemoryEvent[];
};

let state: State = { events: [] };
const listeners = new Set<() => void>();
function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}
export const note = (kind: MemoryEvent['kind'], text: string) =>
  set({ events: [...state.events, { kind, text, at: Date.now() }].slice(-6) });
/** A new lesson: what was noted in the last one is no longer news. */
export const newLessonNotes = () => set({ events: [] });
/** What memory holds now, outside a component. */
export const memoryNow = () => state;
export function useMemory() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
}
/** The learning student, when memory is on and one is chosen. */
export const learner = () => (state.info?.enabled ? state.info.current : null);
/**
 * The lessons that belong to whoever is learning now: the chosen student's, or the device learner's when nobody is
 * chosen. Past results from one student must never plan another student's lesson.
 */
export const ownLessons = <T extends { learner?: string }>(lessons: T[]) => {
  const id = learner()?.id;
  return lessons.filter((l) => l.learner === id);
};

export async function loadClass() {
  if (!connected) return;
  const before = learner()?.id;
  let info: ClassInfo;
  try {
    info = await request<ClassInfo>('class');
  } catch {
    info = { enabled: false, reason: 'Student memory needs the personal classroom server.' };
  }
  // A different student: what memory brought back, and what it saved, belonged to the previous one.
  const after = info.enabled ? info.current?.id : undefined;
  set(after === before ? { info } : { info, session: undefined, events: [] });
  return state.info;
}
async function change<T>(url: string, body: unknown) {
  const result = await request<T>(url, body);
  await loadClass();
  return result;
}
export const addStudent = (name: string) => change<Student>('class/students', { name });
export const chooseStudent = (id: string) => change<Student>('class/select', { id });
export const stopLearning = () => change('class/leave', {});
export const forgetStudent = (id: string) => change('class/forget', { id });
export const remembers = (id: string) => request<{ briefing: string }>('class/remembers', { id });
export async function addSyllabus(file: File) {
  if (file.size > 4 * 1024 * 1024) throw Error('Choose a file under 4 MB.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return change<{ name: string }>('class/syllabus', { filename: file.name, data: btoa(binary) });
}

/**
 * Before a lesson starts: the student's briefing for the topic, and the open misconception to start from. Returns
 * undefined (and the lesson starts as usual) when nobody is learning or memory is unavailable.
 */
export async function recallFor(kind: Goal['kind'] | '', about?: string) {
  const student = learner();
  if (!student) return undefined;
  try {
    return await request<{ briefing: string; recall?: Recall }>('memory/session', {
      topic: topicOf({ kind: kind || 'open' }),
      ...(about?.trim() ? { about: about.trim().slice(0, 300) } : {}),
    });
  } catch (e) {
    note('error', (e as Error).message);
    return undefined;
  }
}
export function showSession(lesson: string, briefing: string, recall?: Recall) {
  const student = learner();
  if (student) set({ session: { lesson, student: student.name, studentId: student.id, briefing, recall }, events: [] });
}

/** After every answer: saved with the student's own words; a misconception or a mastery is reported back. */
export async function remember(attempt: {
  goal: Goal;
  question?: string;
  answer: string;
  verdict?: string;
  variable?: number;
}) {
  if (!learner() || !attempt.answer.trim()) return;
  try {
    const r = await request<{
      result: string;
      misconception?: { id: string; label: string };
      mastered: { id: string; label: string }[];
    }>('memory/attempt', { ...attempt, answer: attempt.answer.slice(0, 500) });
    if (r.misconception) note('noticed', 'Noted a misconception: ' + r.misconception.label + '.');
    else
      note(
        'saved',
        'Saved this answer (' +
          (r.result === 'correct' ? 'right' : r.result === 'retry' ? 'not yet right' : 'not yet clear') +
          ').',
      );
    for (const m of r.mastered) note('mastered', 'Mastered: ' + m.label + '. It will stop coming up.');
    if (r.misconception || r.mastered.length) void loadClass();
  } catch (e) {
    note('error', (e as Error).message);
  }
}
