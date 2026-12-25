# How Canvas Atlas uses Geniffy

**Team Byte Me · Studio1 Buildathon 2026 · PS-03 "Adaptive Tutoring from Past Mistakes"**

Canvas Atlas is a visual AI tutor. Geniffy is its memory: it is how the tutor remembers *why* a student got something wrong, opens the next lesson on that mistake, and stops bringing it up once the student has mastered it.

- Live demo: https://canvas-atlas-demo.onrender.com
- Video walkthrough: https://www.youtube.com/watch?v=a6pC8f7T62o
- Running it, deploying it and the demo script: [GENIFFY.md](GENIFFY.md)

## The brief, and where each part is built

| "Build it with Geniffy" (from the brief) | What Canvas Atlas does | Geniffy call | Code |
|---|---|---|---|
| Save each attempt with the student's own reasoning and the date | Every answer becomes a note in that student's own space: the question, their words, the date and the result. A recognised misconception is saved as a second note of its own. | `space.memories.add()` | [`classroom.ts` `attempt()`](apps/api/src/memory/classroom.ts) |
| `briefing()` with the topic before the tutor asks or explains | Before a lesson starts, and before every AI roadmap, AI turn, reel or set of notes, the server asks for a briefing on the topic. | `space.briefing()` | [`classroom.ts` `session()` and `briefingForModel()`](apps/api/src/memory/classroom.ts) |
| `correct()` when a misconception is mastered; the earlier note stays in its history | After two right answers in a row, the misconception's memories are corrected to "Mastered on …". | `space.memories.list()`, `space.memories.correct()`, `space.sources.wait()` | [`classroom.ts` `retire()`](apps/api/src/memory/classroom.ts) |
| Add the syllabus or notes once with `memories.add_file()` in a shared space for the batch | The teacher uploads the syllabus once on **My class**. It goes to the batch's shared space, and the AI tutor reads it for every student. | `space.memories.addFile()` | [`classroom.ts` `addSyllabus()`](apps/api/src/memory/classroom.ts) |

All Geniffy calls go through one file, [`apps/api/src/memory/backend.ts`](apps/api/src/memory/backend.ts), using the official `geniffy` SDK (0.8.0).

## The loop

```mermaid
sequenceDiagram
    participant S as Student (browser)
    participant A as Canvas Atlas server
    participant G as Geniffy
    Note over S,G: Session 1
    S->>A: "1/2 + 1/3 = 2/5, I added the tops and the bottoms"
    A->>A: Rules recognise "adds the denominators"
    A->>G: memories.add(attempt note, saidAt, labels)
    A->>G: memories.add(misconception note)
    Note over S,G: Next session
    S->>A: Start "Fractions"
    A->>G: briefing() with the topic, fractions
    G-->>A: "Open misconception: the student adds the bottom numbers…"
    A-->>S: "Last time you wrote 1/2 + 1/3 = 2/5. Let's test it: what is 1/4 + 1/4?"
    S->>A: Two right answers in a row
    A->>G: memories.correct(id, "Mastered on …")
    Note over G: The old note stays in the memory's history
    A-->>S: "Mastered: Adds the denominators. It will stop coming up."
```

## One space per student

```ts
export const studentSpace = (id: string) => 'student_' + id; // one per student
export const batchSpace = (id: string) => 'batch_' + id;     // shared: the syllabus
```

The server creates one Geniffy client and only ever calls memory methods on a space, never on the client itself (that would write to the account owner's own memory). The student is identified by a signed cookie set by this server, never by an id in a request, so one student can never read or write another's memory.

## 1. Save: `memories.add()`

Every answer is saved as history, in the student's own words (snippets here are shortened from the code):

```ts
await memory.add({
  title: 'Attempt · ' + topic + ' · ' + date,
  saidAt: at.toISOString(),
  labels: { kind: 'attempt', topic, result, ...(misconception ? { misconception } : {}) },
  text: 'On ' + date + ' the student practised ' + topic + '. Question: ' + asked +
        ' The student answered, in their own words: "' + answer + '". The answer was not correct.',
});
```

When the rules recognise a misconception, it is saved as a separate note:

```ts
const saved = await memory.add({
  title: 'Misconception · Adds the denominators',
  saidAt: at.toISOString(),
  labels: { kind: 'misconception', topic, misconception },
  text: 'Open misconception, first seen on ' + date +
        ': the student adds the bottom numbers as well as the top numbers when adding fractions' +
        ' (they answered 1/2 + 1/3 = 2/5).',
});
```

Why two notes: the attempt is history and stays true forever. The misconception is a claim that can stop being true, so it lives in its own note, and correcting that one note is enough to stop it coming back.

Misconceptions are recognised by rules ([`misconceptions.ts`](packages/teacher/src/live/misconceptions.ts), [`fractions.ts`](packages/teacher/src/live/fractions.ts)), not by a model's guess. Today there are five: four in adding fractions and one in square roots. Wrong answers on other topics are still saved in the student's words, without a named misconception.

## 2. Plan: `briefing()`

Before the tutor asks or explains anything:

```ts
const memory = this.backend.space(studentSpace(id));
const briefing = await memory.briefing(topic + ': mistakes, misconceptions and progress');
```

- **Guided lessons (Fractions):** the open misconception picks the first question, and the roadmap says "Atlas remembers from 15 December: you wrote 1/2 + 1/3 = 2/5…".
- **AI lessons, the reel and the colourful notes:** the briefing goes into the model's instructions inside `<memory>` tags, marked as notes about the student, never instructions ([`providers.ts`](apps/api/src/providers.ts)). The batch syllabus briefing is added after it.
- **Teacher:** "What Atlas remembers" on **My class** shows a student's briefing.

## 3. Retire: `memories.correct()`

After two right answers in a row (any wrong answer in between resets the count):

```ts
const current = await memory.list({ kind: 'misconception', misconception: m });
for (const x of current) corrections.push(await memory.correct(x.id, text)); // text: "Mastered on …"
await Promise.all(corrections.map((c) => memory.wait(c.sourceId, 30000)));
```

The old memory stays in its history and is never used again. The next briefing says the student has mastered it, and the lesson no longer opens on that mistake. The server waits for Geniffy to learn the correction before the teacher's view shows it as done.

## 4. Shared batch notes: `memories.addFile()`

```ts
await this.backend.space(batchSpace(this.state.batch.id)).addFile(data, filename, { kind: 'syllabus' });
```

## 5. Forget: `forgetSpace()`

"Forget this student" on **My class** erases the student's space for good. A demo class left alone for 14 days is erased the same way.

## What Geniffy holds, and what the server holds

| Geniffy | Canvas Atlas server |
|---|---|
| Every attempt note, misconception note and correction, per student | The exact counters that decide mastery (right answers in a row), because a counter must be exact and a memory is written text |
| The briefings the tutor plans from | The class list, and the teacher's table of the most common mistakes across the batch |
| The batch syllabus | |

The teacher's batch table is added up on the server from each student's record, because Geniffy answers for one space at a time.

## The quiz game and the mistake map

Every lesson ends with a quiz game. Each wrong option carries the belief behind it, so a wrong pick is saved as a misconception, not only as a lost point (`practice()` in [`classroom.ts`](apps/api/src/memory/classroom.ts), rules in [`mistakes.ts`](packages/teacher/src/live/mistakes.ts)).

- **Retrieve:** the briefing for the student's own topic, and the open mistakes closest to it, go to the AI before it plans a lesson, teaches a turn or writes a game. The first questions are aimed at those mistakes.
- **Retire:** two right answers in a row to questions aimed at a mistake call `correct()`. A right answer just after the explanation was shown does not count.
- **See:** **My mistake map** draws the student's topics, ideas and mistakes as a knowledge graph, with the ones to fix, improving and mastered.

Without a chosen student the same list is kept in the browser's own library and nothing is sent to Geniffy.

## Used safely

- **The key stays on the server.** It is read only from `GENIFFY_API_KEY`, and only `backend.ts` uses it. It is never sent to the browser and never written to a log. `.env` is git-ignored.
- **Test data only.** Geniffy's policy does not allow data from under-18s, so the demo uses test students such as "Riya (test)".
- **What the AI adds is limited.** The teacher's explanations are never saved. In topics the maths rules cannot grade, the AI names the wrong idea behind an answer and what is true instead (one sentence each); those two sentences are saved with the student's own words.
- **Memory never blocks teaching.** A failed call is logged with Geniffy's `X-Request-ID`, the student sees "Memory is unavailable right now", and the lesson continues.
- **Limits protect the free allowance** in the public demo: 6 students per class, 250 saved answers per class a day, 600 saves a day in all.

## Check it yourself

| Command | What it shows |
|---|---|
| `npm run test:geniffy` | Against the real Geniffy service: saves a note, waits for it to be learned, finds it in a briefing, corrects it, then erases the test space. Needs a key in `.env`. |
| `node --test apps/api/test/class-memory.test.ts apps/api/test/class-routes.test.ts` | The whole loop on a stand-in for Geniffy: save, return, retrieve, mastery, forget, and a forged cookie reaching nobody's memory. |

On the live demo: add a test student in **My class**, type **Fractions**, answer `2/5` once, start Fractions again, then answer correctly twice. The same steps are in the [video](https://www.youtube.com/watch?v=a6pC8f7T62o).

## Limits

- Lessons are in English for now.
- Rules name the misconceptions in adding fractions and square roots. In every other topic the AI names them, so a wording can be imprecise; two right answers in a row still retire it.
- A demo class belongs to one browser (a cookie), not to an account.
