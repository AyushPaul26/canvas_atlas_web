// A class of test students, each with their own Geniffy space, and the record of their misconceptions.
//
//   save      every answer is saved to the student's space with their own words and the date;
//             a misconception the rules recognise is also saved as its own note
//   return    a later session (days later, another browser, or the AI model) asks for the student's briefing
//   retrieve  briefing() brings back what matters for the topic, and the open misconception picks the first question
//   continue  after two right answers in a row, correct() marks the misconception mastered, so it stops coming back
//
// Geniffy holds the notes and answers the briefings. The exact counts that decide mastery (right answers in a row)
// are kept here, in a small file, because a counter must be exact and a memory is written text.
import { randomBytes } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { goalSchema, type Goal } from '../../../../packages/protocol/src/live-classroom.ts';
import { checkMath } from '../../../../packages/teacher/src/live/activities.ts';
import {
  problemFor,
  question as fractionQuestion,
  show,
  statedFraction,
} from '../../../../packages/teacher/src/live/fractions.ts';
import {
  diagnose,
  isMisconception,
  MISCONCEPTIONS,
  topicOf,
  type MisconceptionId,
} from '../../../../packages/teacher/src/live/misconceptions.ts';
import { mistakeSchema, MOST_MISTAKES, practiceSchema, type Mistake, type Practice } from '../../../../packages/protocol/src/mistakes.ts';
import { keywords, MASTERY_STREAK, practise, RULE_MISTAKES, showsMistake } from '../../../../packages/teacher/src/live/mistakes.ts';
import { MemoryError, type MemoryBackend, type Labels } from './backend.ts';
import { fileStore, type ClassStore } from './store.ts';

/** A class limit was reached. The public demo uses limits so visitors cannot use up the free memory allowance. */
export class LimitError extends Error {}
export type Limits = { students: number; attemptsPerDay: number };

export { MASTERY_STREAK };
const NOTHING_YET = 'Nothing is known about this student yet.';

const record = z.object({
  status: z.enum(['open', 'mastered']),
  first: z.string(),
  last: z.string(),
  wrong: z.number().int().nonnegative(),
  streak: z.number().int().nonnegative(),
  problem: z.string().max(40).optional(),
  answer: z.string().max(40).optional(),
  said: z.string().max(300).optional(),
  sourceId: z.string().max(200).optional(),
  mastered: z.string().optional(),
  /** Whether Geniffy holds the correction: pending while it learns, failed if it could not be made. */
  correction: z.enum(['pending', 'done', 'failed']).optional(),
});
type Rec = z.infer<typeof record>;
/** A mistake in any topic, with where Geniffy holds it. */
const held = mistakeSchema.extend({
  sourceId: z.string().max(200).optional(),
  correction: z.enum(['pending', 'done', 'failed']).optional(),
});
type Held = z.infer<typeof held>;
/** Mistakes that the maths rules name are kept in `records`; in a student's list their ids start with this. */
const RULE = 'rule:';
const student = z.object({
  id: z.string().regex(/^[a-f0-9]{12}$/),
  name: z.string().min(1).max(40),
  created: z.number(),
});
type Student = z.infer<typeof student>;
const stateSchema = z.object({
  batch: z.object({
    id: z.string().regex(/^[a-f0-9]{12}$/),
    name: z.string().max(60),
    syllabus: z.object({ name: z.string().max(200), added: z.string(), sourceId: z.string().max(200) }).optional(),
  }),
  students: z.array(student).max(200),
  records: z.record(z.string(), z.record(z.string(), record)),
  /** Mistakes in every other topic, by student. */
  mistakes: z.record(z.string(), z.array(held).max(MOST_MISTAKES)).default({}),
  /** Answers saved today, for the daily limit. */
  usage: z.object({ day: z.string(), attempts: z.number().int().nonnegative() }).optional(),
});
type State = z.infer<typeof stateSchema>;

export const studentSpace = (id: string) => 'student_' + id;
export const batchSpace = (id: string) => 'batch_' + id;
const day = (at: Date) => at.toISOString().slice(0, 10);
const spoken = (iso: string) =>
  new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const quote = (text: string, max = 300) => text.replace(/\s+/g, ' ').trim().slice(0, max);

export type Attempt = {
  goal: Goal;
  /** The question as the student saw it. */
  question?: string;
  answer: string;
  /** The teacher's verdict, used only for topics the rules cannot grade (open questions). */
  verdict?: 'correct' | 'retry' | 'unclear' | 'unassessed';
  /** The board setting the question refers to (the parabola's c). */
  variable?: number;
  at?: Date;
};

export class ClassMemory {
  private state!: State;
  private queue: Promise<unknown> = Promise.resolve();
  private readonly backend: MemoryBackend;
  private readonly store: ClassStore;
  private readonly limits: Limits;
  /** Mastery corrections still being written, so tests and shutdown can wait for them. */
  readonly pending = new Set<Promise<void>>();
  private constructor(backend: MemoryBackend, store: ClassStore, limits: Limits) {
    this.backend = backend;
    this.store = store;
    this.limits = limits;
  }

  /**
   * Opens a class: from a folder (the personal classroom's class.json) or a store (one demo class). A new class gets
   * `id` when given, so a demo class's id and its stored record match.
   */
  static async open(
    backend: MemoryBackend,
    where: string | ClassStore,
    options: { id?: string; name?: string; limits?: Partial<Limits> } = {},
  ) {
    let store: ClassStore;
    if (typeof where === 'string') {
      await mkdir(where, { recursive: true, mode: 0o700 });
      store = fileStore(join(where, 'class.json'));
    } else store = where;
    const memory = new ClassMemory(backend, store, { students: 200, attemptsPerDay: Infinity, ...options.limits });
    const saved = await store.load();
    if (saved !== undefined) memory.state = stateSchema.parse(saved);
    else {
      memory.state = {
        batch: { id: options.id ?? randomBytes(6).toString('hex'), name: options.name ?? 'Demo batch' },
        students: [],
        records: {},
        mistakes: {},
      };
      await memory.save();
    }
    return memory;
  }
  /** The class id: also the id of the batch's shared space. */
  get id() {
    return this.state.batch.id;
  }
  private save() {
    return this.store.save(this.state);
  }
  /** Erases every space this class holds in Geniffy: each student's and the batch's. */
  erase() {
    return this.serial(async () => {
      for (const s of this.state.students) await this.backend.forget(studentSpace(s.id));
      if (this.state.batch.syllabus) await this.backend.forget(batchSpace(this.state.batch.id));
      this.state.students = [];
      this.state.records = {};
      this.state.mistakes = {};
    });
  }
  /** One change at a time, so two quick answers never overwrite each other's counts. */
  private serial<T>(run: () => Promise<T>): Promise<T> {
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => {});
    return next;
  }

  student(id: string) {
    return this.state.students.find((s) => s.id === id);
  }
  addStudent(name: string) {
    return this.serial(async () => {
      if (this.state.students.length >= this.limits.students)
        throw new LimitError('This class has ' + this.limits.students + ' students, the most it can have.');
      const s: Student = { id: randomBytes(6).toString('hex'), name: quote(name, 40), created: Date.now() };
      this.state.students.push(s);
      await this.save();
      return s;
    });
  }
  /** "Forget this student": their Geniffy space and every record here, for good. */
  forget(id: string) {
    return this.serial(async () => {
      if (!this.student(id)) return false;
      await this.backend.forget(studentSpace(id));
      this.state.students = this.state.students.filter((s) => s.id !== id);
      delete this.state.records[id];
      delete this.state.mistakes[id];
      await this.save();
      return true;
    });
  }

  /** Opening a session: the student's briefing for the topic, and the open misconception to start from. */
  async session(id: string, topic: string, about = topic) {
    const memory = this.backend.space(studentSpace(id));
    // Asked with the student's own topic, so Geniffy retrieves what matters for it.
    const briefing = (await memory.briefing(about + ': mistakes, misconceptions and progress')) || NOTHING_YET;
    const open = Object.entries(this.state.records[id] ?? {})
      .filter(([m, r]) => r.status === 'open' && isMisconception(m) && MISCONCEPTIONS[m].topic === topic)
      .sort(([, a], [, b]) => b.last.localeCompare(a.last));
    const [m, r] = open[0] ?? [];
    return {
      briefing,
      recall:
        m && r && isMisconception(m)
          ? {
              misconception: m,
              label: MISCONCEPTIONS[m].label,
              problem: r.problem,
              answer: r.answer,
              said: r.said,
              when: spoken(r.first),
            }
          : undefined,
    };
  }

  /** The student's and the batch's briefings, for the AI model's prompt. */
  async briefingForModel(id: string, cue: string) {
    const student = await this.backend.space(studentSpace(id)).briefing(cue, 2400);
    const syllabus = this.state.batch.syllabus
      ? await this.backend
          .space(batchSpace(this.state.batch.id))
          .briefing(cue, 1200)
          .catch(() => '')
      : '';
    return (student || NOTHING_YET) + (syllabus ? '\n\nFrom the batch syllabus:\n' + syllabus : '');
  }

  /** Saves an answer, records a misconception, and retires one after enough right answers in a row. */
  attempt(id: string, input: Attempt) {
    return this.serial(async () => {
      if (!this.student(id)) throw new MemoryError('Choose a student first.');
      const goal = goalSchema.parse(input.goal);
      const at = input.at ?? new Date();
      const date = day(at);
      this.count(date);
      const topic = topicOf(goal);
      const answer = quote(input.answer);
      const frame = { variable: input.variable ?? 0 };
      // The rules grade what they can. Only an open question takes the teacher's verdict.
      const graded = checkMath(goal, frame, answer);
      const result = ['correct', 'retry', 'unclear'].includes(graded)
        ? (graded as 'correct' | 'retry' | 'unclear')
        : graded === 'model'
          ? input.verdict === 'correct' || input.verdict === 'retry'
            ? input.verdict
            : 'unclear'
          : 'retry';
      const misconception = diagnose(goal, frame, answer);
      const problem = goal.kind === 'fraction' ? fractionQuestion(problemFor(goal.value)) : undefined;
      const asked = quote(input.question ?? problem ?? goal.objective, 240);
      const memory = this.backend.space(studentSpace(id));
      await memory.add({
        title: 'Attempt · ' + topic + ' · ' + date,
        saidAt: at.toISOString(),
        labels: { kind: 'attempt', topic, result, ...(misconception ? { misconception } : {}) },
        text:
          'On ' +
          date +
          ' the student practised ' +
          topic +
          '. Question: ' +
          asked +
          ' The student answered, in their own words: "' +
          answer +
          '". The answer was ' +
          (result === 'correct' ? 'correct' : result === 'retry' ? 'not correct' : 'not yet clear') +
          '.',
        // The note is history only. The misconception, a claim that can stop being true, lives in its own note,
        // so correcting that one note is enough to stop it coming back.
      });
      const records = (this.state.records[id] ??= {});
      const mastered: MisconceptionId[] = [];
      if (misconception) {
        const prior = records[misconception];
        if (prior?.status === 'open') {
          prior.wrong++;
          prior.streak = 0;
          prior.last = date;
        } else {
          const stated = goal.kind === 'fraction' ? statedFraction(answer) : undefined;
          const saved = await memory.add({
            title: 'Misconception · ' + MISCONCEPTIONS[misconception].label,
            saidAt: at.toISOString(),
            labels: { kind: 'misconception', topic, misconception },
            text:
              'Open misconception, first seen on ' +
              date +
              ': the student ' +
              MISCONCEPTIONS[misconception].note +
              (problem ? ' (they answered ' + problem + ' = ' + (stated ? show(stated) : answer) + ')' : '') +
              '.',
          });
          records[misconception] = {
            status: 'open',
            first: date,
            last: date,
            wrong: 1,
            streak: 0,
            problem,
            answer: stated ? show(stated) : undefined,
            said: answer,
            sourceId: saved.id,
          };
        }
      }
      // Mastery needs right answers in a row: any wrong answer in the topic breaks every open streak there, whether it
      // repeats the mistake, shows another one or matches none. An unclear answer neither counts nor breaks.
      const inTopic = Object.entries(records).filter(
        ([m, r]) => r.status === 'open' && isMisconception(m) && MISCONCEPTIONS[m].topic === topic,
      );
      if (result === 'retry') {
        for (const [, r] of inTopic) {
          r.streak = 0;
          r.last = date;
        }
      } else if (result === 'correct' && !misconception) {
        for (const [m, r] of inTopic) {
          if (!isMisconception(m)) continue;
          r.streak++;
          r.last = date;
          if (r.streak >= MASTERY_STREAK) {
            r.status = 'mastered';
            r.mastered = date;
            r.correction = 'pending';
            mastered.push(m);
            const value = goal.kind === 'fraction' ? statedFraction(answer) : undefined;
            this.track(this.retireRule(id, m, r, problem && value ? problem + ' = ' + show(value) : answer, date));
          }
        }
      }
      await this.save();
      const open = Object.entries(records)
        .filter(([, r]) => r.status === 'open')
        .map(([m]) => m);
      return {
        result,
        misconception: misconception ? { id: misconception, label: MISCONCEPTIONS[misconception].label } : undefined,
        mastered: mastered.map((m) => ({ id: m, label: MISCONCEPTIONS[m].label })),
        open,
      };
    });
  }
  private track(work: Promise<void>) {
    this.pending.add(work);
    void work.finally(() => this.pending.delete(work));
  }
  /** One more answer saved today, within the class's daily limit. */
  private count(date: string) {
    const usage = this.state.usage?.day === date ? this.state.usage : { day: date, attempts: 0 };
    if (usage.attempts >= this.limits.attemptsPerDay)
      throw new LimitError('This class has saved its answers for today. Memory starts again tomorrow.');
    this.state.usage = { day: date, attempts: usage.attempts + 1 };
  }

  /** Everything this student got wrong and why, open and mastered, in every topic. */
  mistakes(id: string): Mistake[] {
    const ruled = Object.entries(this.state.records[id] ?? {}).flatMap(([m, r]) =>
      isMisconception(m)
        ? {
            id: RULE + m,
            ...RULE_MISTAKES[m],
            status: r.status,
            first: r.first,
            last: r.last,
            ...(r.mastered ? { mastered: r.mastered } : {}),
            wrong: r.wrong,
            streak: r.streak,
            ...(r.problem ? { asked: 'What is ' + r.problem + '?' } : {}),
            ...(r.said ? { said: r.said } : {}),
          }
        : [],
    );
    const others = (this.state.mistakes[id] ?? []).map(({ sourceId: _, correction: __, ...m }) => m);
    return [...ruled, ...others].sort((a, b) => b.last.localeCompare(a.last));
  }

  /**
   * Saves one answer from the quiz game, a warm-up or an open question: with the belief behind a wrong one, and one
   * step closer to mastery for a right one aimed at a remembered mistake.
   */
  practice(id: string, given: Practice, at = new Date()) {
    return this.serial(async () => {
      if (!this.student(id)) throw new MemoryError('Choose a student first.');
      const p = practiceSchema.parse(given);
      const date = day(at);
      this.count(date);
      const memory = this.backend.space(studentSpace(id));
      // Aimed at a mistake the maths rules name, or a wrong answer that shows one: it belongs in that record.
      const aimed = p.target?.startsWith(RULE) ? p.target.slice(RULE.length) : '';
      const rule =
        isMisconception(aimed) && (p.correct || showsMistake(RULE_MISTAKES[aimed], p))
        ? aimed
        : p.correct
          ? undefined
          : Object.entries(RULE_MISTAKES).find(([, m]) => m.belief === p.belief)?.[0];
      const answer = quote(p.said);
      const records = (this.state.records[id] ??= {});
      const first = !!rule && isMisconception(rule) && !records[rule] && !p.correct;
      if (first) records[rule] = { status: 'open', first: date, last: date, wrong: 0, streak: 0, said: answer };
      const ruled = rule && isMisconception(rule) ? records[rule] : undefined;
      const known = this.state.mistakes[id] ?? [];
      // An id nobody remembers (a model made it up) aims at nothing.
      const target = known.some((m) => m.id === p.target) ? p.target : undefined;
      const done = ruled
        ? undefined
        : practise<Held>(known, { ...p, target }, date, () => randomBytes(6).toString('hex'));
      await memory.add({
        title: 'Attempt · ' + quote(p.topic, 80) + ' · ' + date,
        saidAt: at.toISOString(),
        labels: { kind: 'attempt', topic: 'open', result: p.correct ? 'correct' : 'retry' },
        // History only, as in attempt(): what the student believes lives in its own note, which can be corrected.
        text:
          'On ' +
          date +
          ' the student practised ' +
          p.topic +
          ' (' +
          p.concept +
          '). Question: ' +
          p.question +
          ' The student answered: "' +
          answer +
          '". The answer was ' +
          (p.correct ? 'correct' : 'not correct') +
          (p.assisted ? ', after the explanation had been shown.' : '.'),
      });
      let mastered = false,
        mistake: Mistake | undefined,
        outcome = done?.outcome ?? 'none';
      if (ruled && rule && isMisconception(rule)) {
        if (!p.correct) {
          if (first || ruled.status === 'mastered')
            ruled.sourceId = (await memory.add(this.note(rule, RULE_MISTAKES[rule], date, at))).id;
          ruled.status = 'open';
          delete ruled.mastered;
          delete ruled.correction;
          ruled.wrong++;
          ruled.streak = 0;
          ruled.last = date;
          outcome = first ? 'new' : 'again';
        } else if (ruled.status === 'open' && !p.assisted) {
          ruled.streak++;
          ruled.last = date;
          mastered = ruled.streak >= MASTERY_STREAK;
          outcome = mastered ? 'mastered' : 'progress';
          if (mastered) {
            ruled.status = 'mastered';
            ruled.mastered = date;
            ruled.correction = 'pending';
            this.track(this.retireRule(id, rule, ruled, answer, date));
          }
        }
        mistake = this.mistakes(id).find((m) => m.id === RULE + rule);
      } else if (done) {
        const was = known.find((m) => m.id === done.mistake?.id);
        const now = done.mistake;
        this.state.mistakes[id] = done.list;
        if (now && (outcome === 'new' || (outcome === 'again' && was?.status === 'mastered'))) {
          const { id: sourceId } = await memory.add(this.note(now.id, now, date, at));
          this.state.mistakes[id] = done.list.map((m) => (m.id === now.id ? { ...m, sourceId, correction: undefined } : m));
        }
        if (now && outcome === 'mastered') {
          mastered = true;
          this.state.mistakes[id] = done.list.map((m) => (m.id === now.id ? { ...m, correction: 'pending' as const } : m));
          this.track(
            this.retire(
              id,
              { kind: 'misconception', misconception: now.id },
              now.sourceId,
              'no longer believes that “' + now.belief + '” They know that: ' + now.fix,
              now.concept,
              answer,
              date,
              (outcome) => {
                const m = this.state.mistakes[id]?.find((x) => x.id === now.id);
                if (m?.status === 'mastered') m.correction = outcome;
              },
            ),
          );
        }
        mistake = this.mistakes(id).find((m) => m.id === now?.id);
      }
      await this.save();
      return { outcome, mistake, mastered };
    });
  }
  /** The note that holds one mistake. Correcting this one note is enough to stop it coming back. */
  private note(id: string, m: Pick<Mistake, 'topic' | 'concept' | 'belief' | 'fix'>, date: string, at: Date) {
    return {
      title: 'Misconception · ' + quote(m.concept, 80),
      saidAt: at.toISOString(),
      labels: { kind: 'misconception', misconception: id },
      text:
        'Open misconception in ' +
        m.topic +
        ' (' +
        m.concept +
        '), seen on ' +
        date +
        ': the student believes that “' +
        m.belief +
        '” What is true: ' +
        m.fix,
    };
  }
  private retireRule(id: string, m: MisconceptionId, r: Rec, example: string, date: string) {
    return this.retire(
      id,
      { kind: 'misconception', misconception: m },
      r.sourceId,
      'no longer ' + MISCONCEPTIONS[m].note + '.',
      MISCONCEPTIONS[m].label,
      example,
      date,
      (outcome) => {
        const now = this.state.records[id]?.[m];
        if (now?.status === 'mastered') now.correction = outcome;
      },
    );
  }
  /**
   * Corrects the misconception's memories to say it is mastered. Geniffy keeps the earlier note in the memory's
   * history and never uses it again, so briefings stop bringing the mistake back. Runs after the answer is saved,
   * because the note may still be being learned.
   */
  private async retire(
    id: string,
    labels: Labels,
    sourceId: string | undefined,
    nowKnown: string,
    title: string,
    example: string,
    date: string,
    settle: (outcome: 'done' | 'failed') => void,
  ) {
    const memory = this.backend.space(studentSpace(id));
    const text =
      'Mastered on ' +
      date +
      ': the student ' +
      nowKnown +
      ' They answered ' +
      MASTERY_STREAK +
      ' questions correctly in a row, for example ' +
      example +
      '.';
    const learned = async () => (await memory.list(labels)).filter((x) => x.status !== 'corrected');
    let outcome: 'done' | 'failed' = 'failed';
    try {
      if (!this.student(id)) return;
      let current = await learned();
      if (!current.length && sourceId) {
        await memory.wait(sourceId, 30000);
        current = await learned();
      }
      if (current.length) {
        // Every memory learned from the misconception note is corrected, and the corrections are learned before
        // the teacher sees "done", so the next briefing already says mastered.
        const corrections = [];
        for (const x of current) corrections.push(await memory.correct(x.id, text));
        await Promise.all(corrections.map((c) => memory.wait(c.sourceId, 30000).catch(() => undefined)));
      } else {
        // Nothing was learned from the note to correct, so the mastery is saved as a note of its own.
        await memory.add({ title: 'Mastered · ' + title, labels: { ...labels, kind: 'mastery' }, text });
      }
      outcome = 'done';
    } catch (e) {
      console.warn('Could not record a mastered misconception in memory: ' + (e as Error).message);
    }
    await this.serial(async () => {
      // The student was forgotten while this was being written: the writes above made their space again, so it
      // is erased once more. Nothing about a forgotten student may stay.
      if (!this.student(id)) {
        await this.backend.forget(studentSpace(id)).catch(() => undefined);
        return;
      }
      settle(outcome);
      await this.save();
    });
  }

  /** The teacher's view: every student, and the most common misconceptions across the batch. */
  overview() {
    type Group = { id: string; label: string; topic: string; open: string[]; mastered: string[] };
    const groups = new Map<string, Group>();
    // A mistake the rules name is one group. In other topics the AI words each belief anew, so students are grouped
    // by the idea they got wrong, under the first wording.
    const count = (key: string, name: string, status: Mistake['status'], first: Omit<Group, 'open' | 'mastered'>) => {
      const g = groups.get(key) ?? { ...first, open: [], mastered: [] };
      groups.set(key, g);
      if (g.open.includes(name)) return;
      if (status === 'open') g.mastered = g.mastered.filter((n) => n !== name);
      if (!g[status].includes(name)) g[status].push(name);
    };
    const students = this.state.students.map((s) => {
      const list: (Omit<Held, 'topic' | 'concept' | 'belief' | 'fix'> & { label: string })[] = [];
      for (const [m, r] of Object.entries(this.state.records[s.id] ?? {})) {
        if (!isMisconception(m)) continue;
        const { label, topic } = MISCONCEPTIONS[m];
        list.push({ ...r, id: m, label });
        count(m, s.name, r.status, { id: m, label, topic });
      }
      for (const m of this.state.mistakes[s.id] ?? []) {
        const label = m.concept + ': “' + m.belief + '”';
        list.push({ ...m, label });
        const key = [...keywords(m.concept)].sort().join(' ') || m.id;
        count(key, s.name, m.status, { id: m.id, label, topic: m.topic });
      }
      return {
        id: s.id,
        name: s.name,
        open: list
          .filter((m) => m.status === 'open')
          .map((m) => ({ id: m.id, label: m.label, since: m.first, wrong: m.wrong, streak: m.streak })),
        mastered: list
          .filter((m) => m.status === 'mastered')
          .map((m) => ({ id: m.id, label: m.label, on: m.mastered, correction: m.correction })),
      };
    });
    return {
      batch: { name: this.state.batch.name, syllabus: this.state.batch.syllabus?.name },
      students,
      common: [...groups.values()].sort(
        (a, b) => b.open.length - a.open.length || b.mastered.length - a.mastered.length,
      ),
      mastery: MASTERY_STREAK,
    };
  }
  /** What Atlas remembers about one student, for the teacher. */
  async remembers(id: string) {
    return (
      (await this.backend.space(studentSpace(id)).briefing('mistakes, misconceptions and progress')) || NOTHING_YET
    );
  }
  /** The syllabus or notes, added once to the batch's shared space. */
  addSyllabus(filename: string, data: Uint8Array) {
    return this.serial(async () => {
      // The batch space holds only the syllabus, so replacing it starts the space afresh: the old file's
      // memories must not keep answering beside the new one's.
      if (this.state.batch.syllabus) {
        await this.backend.forget(batchSpace(this.state.batch.id));
        this.state.batch.syllabus = undefined;
        await this.save();
      }
      const source = await this.backend
        .space(batchSpace(this.state.batch.id))
        .addFile(data, filename, { kind: 'syllabus' });
      this.state.batch.syllabus = { name: filename, added: day(new Date()), sourceId: source.id };
      await this.save();
      return this.state.batch.syllabus;
    });
  }
}
