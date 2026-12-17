// The study pack behind the interactive reel and the colourful notes, built from a sample lesson when no AI writes it.
import { expect, test } from 'vitest';
import { lessonSchema } from '../../packages/protocol/src/classroom';
import { studySchema } from '../../packages/protocol/src/study';
import { catalogue, newLesson } from '../../apps/web/src/classroom/lessons';
import { lessonStudy, mixQuiz, studyContext, studyKey } from '../../apps/web/src/classroom/study/pack';

const sample = () => newLesson(catalogue[0].plan, 'sample', 'Squares');

test('a sample lesson gives a pack that passes the same check as the AI’s, with the student’s real mistake', () => {
  const lesson = sample();
  const [first, second] = lesson.plan.steps;
  lesson.index = 1;
  lesson.attempts[first.id] = [
    { text: '10', hinted: false, correct: false, reason: 'Count the tiles, not the sides.' },
  ];
  lesson.attempts[second.id] = [{ text: second.answer, hinted: false, correct: true }];
  const pack = studySchema.parse(lessonStudy(lesson));
  expect(pack.ideas.map((d) => d.title)).toEqual([first.title, second.title]);
  expect(pack.ideas.every((d) => d.points.length >= 1 && d.step)).toBe(true);
  expect(pack.watch).toEqual([{ mistake: 'You answered “10”', fix: 'Count the tiles, not the sides.' }]);
  // A step's own choices become a multiple-choice check with the right answer marked.
  const choice = pack.quiz.find((q) => q.options.length);
  if (choice) expect(choice.options[choice.answer]).toBe(first.options.length ? first.answer : second.answer);
  expect(pack.summary).toMatch(/^You completed 1 of \d+ steps\./);
  // Kept with the lesson, it still saves.
  expect(lessonSchema.safeParse({ ...lesson, study: { key: studyKey(lesson), by: 'lesson', pack } }).success).toBe(
    true,
  );
});

test('a pack is made again only once the student has done more', () => {
  const lesson = sample();
  const before = studyKey(lesson);
  expect(studyKey({ ...lesson })).toBe(before);
  lesson.attempts[lesson.plan.steps[0].id] = [{ text: '4', hinted: false, correct: false }];
  expect(studyKey(lesson)).not.toBe(before);
  expect(studyKey({ ...lesson, done: true })).not.toBe(studyKey(lesson));
});

test('the AI reads what was taught and answered, and the right answer is not always first', () => {
  const lesson = sample();
  lesson.attempts[lesson.plan.steps[0].id] = [{ text: 'nine', hinted: false, correct: false }];
  const context = JSON.parse(studyContext(lesson));
  expect(context.title).toBe(lesson.plan.title);
  expect(context.steps[0].attempts).toEqual([{ said: 'nine', correct: false }]);

  const quiz = ['Which is a square number?', 'What is 5 × 5?', 'How many tiles fill a 3 by 3 square?'].map(
    (question) => ({ question, options: ['right', 'b', 'c', 'd'], answer: 0, why: 'Because.' }),
  );
  const mixed = mixQuiz({ title: 't', summary: 's', ideas: [{ title: 'i', points: ['p'] }], watch: [], quiz });
  expect(mixed.quiz.every((q) => q.options[q.answer] === 'right' && q.options.length === 4)).toBe(true);
  expect(new Set(mixed.quiz.map((q) => q.answer)).size).toBeGreaterThan(1);
  // The same question always lands in the same place, so the reel and the notes agree.
  expect(mixQuiz({ ...mixed, quiz }).quiz).toEqual(mixed.quiz);
});
