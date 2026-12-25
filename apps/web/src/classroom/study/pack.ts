// The reel and the colourful notes come from one study pack. The AI writes it from the lesson record (studyContext);
// when no AI is available the classroom builds it from the same record (lessonStudy), so both always work.
import type { Lesson } from '../../../../../packages/protocol/src/classroom';
import type { Study } from '../../../../../packages/protocol/src/study';

const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + '…' : t;
};
/** The first sentence, for a point that should read in one breath. */
const sentence = (s: string, n = 200) => clip(/^.*?[.!?](?=\s|$)/.exec(s.trim())?.[0] ?? s, n);

/** Which progress a pack was made for: a pack is made again once the student has done more. */
export function studyKey(l: Lesson) {
  const work = l.tutor
    ? l.tutor.log.length + '.' + l.tutor.revision
    : Object.values(l.attempts).reduce((n, a) => n + a.length, 0) + '.' + l.index;
  return [l.mode, work, l.done ? 'done' : 'open'].join(':');
}

/** The steps the student reached, in order. */
export function reached(l: Lesson) {
  const steps = l.plan.steps;
  const seen = l.tutor
    ? steps.filter((s) => l.tutor!.frames[s.id]?.reply || l.tutor!.log.some((e) => e.step === s.id))
    : steps.filter((s, i) => i <= l.index || l.done || l.attempts[s.id]?.length);
  return seen.length ? seen : steps.slice(0, 1);
}

/** The lesson as the AI reads it: what was taught, asked and answered, and what memory knew beforehand. */
export function studyContext(l: Lesson, language?: string) {
  return JSON.stringify({ language, ...studyRecord(l) }).slice(0, 15000);
}
export function studyRecord(l: Lesson) {
  const steps = reached(l);
  const record = l.tutor
    ? {
        goals: l.plan.steps.map((s) => ({
          step: s.id,
          title: s.goal?.title ?? s.title,
          objective: s.goal?.objective,
          status: l.tutor!.frames[s.id]?.success
            ? 'done'
            : l.tutor!.frames[s.id]?.skipped
              ? 'skipped'
              : l.tutor!.frames[s.id]?.reply
                ? 'in progress'
                : 'not started',
        })),
        // The latest turns, kept small: a free model allows about 8,000 tokens a minute.
        turns: l.tutor.log.slice(-24).map((e) => ({
          step: e.step,
          student: e.event.kind === 'start' ? undefined : clip(e.event.kind + ': ' + e.event.text, 300),
          teacher: clip(e.reply.cues.map((c) => c.say).join(' '), 400),
          board: e.reply.marks
            .map((m) => m.label)
            .concat(e.reply.drawing?.map((d) => d.label) ?? [])
            .concat(e.reply.cues.flatMap((c) => (c.write ? [c.write] : [])))
            .slice(0, 8),
          asked: e.reply.question,
          verdict: e.reply.verdict,
          why: clip(e.reply.why, 240),
        })),
        memory: l.tutor.memory,
      }
    : {
        steps: steps.map((s) => ({
          step: s.id,
          title: s.title,
          explained: s.cues,
          question: s.question,
          answer: s.answer,
          why: s.why,
          attempts: (l.attempts[s.id] ?? []).slice(-6).map((a) => ({ said: a.text, correct: a.correct })),
        })),
      };
  return { title: l.plan.title, subject: l.plan.subject, ...record };
}

/** A study pack built from the lesson record alone: the teacher's own words, the student's real answers. */
export function lessonStudy(l: Lesson): Study {
  const steps = reached(l);
  const t = l.tutor;
  const ideas = steps.slice(0, 7).map((s) => {
    if (t) {
      const turns = t.log.filter((e) => e.step === s.id);
      const reply = turns.find((e) => e.event.kind === 'start')?.reply ?? turns[0]?.reply ?? t.frames[s.id]?.reply;
      // What the teacher taught, before any feedback on an answer.
      const taught = turns.filter((e) => e.event.kind !== 'answer');
      const said = [
        ...new Set((taught.length ? taught : turns).flatMap((e) => e.reply.cues.map((c) => sentence(c.say)))),
      ].slice(0, 3);
      const term = reply?.marks[0]?.label ?? reply?.drawing?.find((d) => d.kind !== 'label')?.label;
      return {
        title: clip(s.goal?.title ?? s.title, 90),
        points: said.length ? said : [clip(s.goal?.objective ?? s.title, 240)],
        ...(term ? { term: clip(term, 48) } : {}),
        step: s.id,
      };
    }
    return {
      title: clip(s.title, 90),
      points: s.cues.slice(0, 3).map((c) => sentence(c)),
      ...(s.labels[0] ? { term: clip(s.labels[0], 48) } : {}),
      step: s.id,
    };
  });
  const watch: Study['watch'] = [];
  const quiz: Study['quiz'] = [];
  if (t) {
    t.log.forEach((e, i) => {
      if (e.event.kind !== 'answer') return;
      const asked = t.log
        .slice(0, i)
        .reverse()
        .find((p) => p.step === e.step)?.reply.question;
      if (e.reply.verdict === 'retry' && watch.length < 3)
        // The fix is what the teacher told the student next, not the teacher's own reason for the move.
        watch.push({
          mistake: clip('You answered “' + e.event.text + '”', 240),
          fix: clip(e.reply.cues.map((c) => c.say).join(' '), 240),
        });
      if (e.reply.verdict === 'correct' && asked && quiz.length < 4)
        quiz.push({
          question: clip(asked, 240),
          options: [],
          answer: 0,
          why: clip('You answered “' + e.event.text + '”. ' + sentence(e.reply.cues[0].say), 240),
        });
    });
  } else {
    for (const s of steps) {
      const wrong = l.attempts[s.id]?.find((a) => !a.correct && a.text);
      if (wrong && watch.length < 3)
        watch.push({ mistake: clip('You answered “' + wrong.text + '”', 240), fix: clip(wrong.reason || s.why, 240) });
      const options = [...new Set(s.options.map((o) => clip(o, 90)))].slice(0, 4);
      const answer = options.indexOf(clip(s.answer, 90));
      if (quiz.length < 4)
        quiz.push(
          options.length >= 2 && answer >= 0
            ? { question: clip(s.question, 240), options, answer, why: clip(s.why, 240) }
            : { question: clip(s.question, 240), options: [], answer: 0, why: clip(s.answer + '. ' + s.why, 240) },
        );
    }
  }
  const total = l.plan.steps.length;
  const done = t
    ? l.plan.steps.filter((s) => t.frames[s.id]?.success).length
    : l.plan.steps.filter((s) => l.attempts[s.id]?.some((a) => a.correct)).length;
  const open = l.plan.steps.find((s) => (t ? !t.frames[s.id]?.success : !l.attempts[s.id]?.some((a) => a.correct)));
  return {
    title: clip(l.plan.title, 120),
    summary: clip(
      (done
        ? 'You completed ' + done + ' of ' + total + (total === 1 ? ' step. ' : ' steps. ')
        : 'You started ' + steps.length + ' of ' + total + (total === 1 ? ' step. ' : ' steps. ')) + l.plan.reason,
      300,
    ),
    ideas,
    watch,
    quiz,
    next: open
      ? clip('Next time, finish “' + (open.goal?.title ?? open.title) + '”.', 240)
      : 'Try a harder question on this topic, or teach it to someone in your own words.',
  };
}

/** Models tend to put the right answer first: each answer moves to a place set by its question's wording. */
export function mixQuiz(pack: Study): Study {
  return {
    ...pack,
    quiz: pack.quiz.map((q) => {
      if (q.options.length < 2) return q;
      let h = 7;
      for (const c of q.question) h = (h * 31 + c.charCodeAt(0)) >>> 0;
      const to = h % q.options.length;
      const options = q.options.filter((_, k) => k !== q.answer);
      options.splice(to, 0, q.options[q.answer]);
      return { ...q, options, answer: to };
    }),
  };
}
