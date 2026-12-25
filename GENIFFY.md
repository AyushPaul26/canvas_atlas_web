# Canvas Atlas · Student memory with Geniffy

**Studio1 Buildathon 2026 · Path 1: Geniffy inside a product.** The problem statement is "Adaptive tutoring from past mistakes".

For a call-by-call account of how Geniffy is used, with code, see [HOW-GENIFFY-IS-USED.md](HOW-GENIFFY-IS-USED.md).

Students repeat the same mistakes for months because no app remembers *why* they got something wrong. Canvas Atlas already teaches at a visual board. With Geniffy, it does three more things:
- It remembers each student's misconceptions, not just their marks.
- It opens the next session on the mistake that is still open.
- It retires that mistake once the student gets it right twice in a row.

## The four steps, and where they happen

| Step | What happens | Code |
|---|---|---|
| **Save** | Every answer is saved to the student's own space, with their own words and the date. When the rules recognise a misconception (for example, adding the denominators: 1/2 + 1/3 = 2/5), it is saved as a labelled note of its own. | [`classroom.ts` `attempt()`](apps/api/src/memory/classroom.ts) → `memories.add({ text, saidAt, labels })` |
| **Return** | Days later, in a new session, a new browser or a ChatGPT-taught lesson, the classroom asks for the student's memory before it teaches. | [`classroom.ts` `session()`](apps/api/src/memory/classroom.ts), [`local-auth.ts` `/api/ai`](apps/api/src/local-auth.ts) |
| **Retrieve** | `briefing({ cue: topic })` brings back what matters for the topic. For ChatGPT lessons it goes into the system prompt inside `<memory>` tags, marked as notes about the student, never instructions. | [`backend.ts`](apps/api/src/memory/backend.ts), [`providers.ts`](apps/api/src/providers.ts) |
| **Continue** | The open misconception picks the first question ("Last time you wrote 1/2 + 1/3 = 2/5. Let's test it: what is 1/4 + 1/4?"). After two right answers in a row, `memories.correct()` marks it mastered: the earlier note stays in its history, and it stops coming up. | [`activities.ts` `fractionOutline()`](packages/teacher/src/live/activities.ts), [`classroom.ts` `retire()`](apps/api/src/memory/classroom.ts) |

**Also included**
- **Teacher view.** "My class" shows the most common misconceptions across the batch, and each student's open and mastered ones. Geniffy can only query one space at a time, so the server reads each student's records and adds them up.
- **"What Atlas remembers"** shows a student's briefing to the teacher.
- **"Forget this student"** calls `forgetSpace()`.
- **Batch notes.** The syllabus is added once to the shared batch space with `memories.addFile()`, and the AI tutor reads it for every student.

## How Geniffy is used safely

- **The key stays on the server.** It is read only from `GENIFFY_API_KEY`, in the environment or in a `.env` file the server reads. Only [`backend.ts`](apps/api/src/memory/backend.ts) uses it. The browser never sees it: the browser talks to this classroom's own server. `.env` is git-ignored, and [`.env.example`](.env.example) shows the one setting.
- **One space per student.** Each student has `student_<id>`, and the batch has `batch_<id>`. The server uses one Geniffy client and calls memory methods only on spaces, never on the client itself, which would write to the account owner's memory.
- **The student comes from a signed cookie,** set when the student is chosen on this computer. It never comes from an id in a request ([`routes.ts`](apps/api/src/memory/routes.ts)). A forged or swapped cookie reaches nobody's memory, and a test checks this.
- **Only what the student said and what the rules checked is saved.** Misconceptions are recognised by rules ([`fractions.ts`](packages/teacher/src/live/fractions.ts), [`misconceptions.ts`](packages/teacher/src/live/misconceptions.ts)), never by a model's guess. The AI's replies are not saved.
- **Errors never stop the lesson.** A failed call is logged with Geniffy's `X-Request-ID` and shown as "Memory is unavailable right now", and teaching continues. Without a key, the classroom runs exactly as before, and My class explains how to turn memory on.
- **Test data only.** Geniffy's privacy policy says it is not for anyone under 18. This prototype uses test students only.

## Live demo (for judges)

The public demo runs the same lessons and memory on a server anyone can open, with no ChatGPT or account needed:
- **Each visitor gets a demo class of their own** (a signed cookie), so judges never see each other's test students. Each student still has their own Geniffy space.
- **Limits protect the free Geniffy allowance:** 6 students per class, 250 saved answers per class a day, 600 saves a day across the demo, and 20 new classes an hour from one address.
- **Cleanup:** a class left alone for 14 days is erased, its Geniffy spaces included ([`demo/classes.ts`](apps/api/src/demo/classes.ts)).
- **Code:** server [`demo/app.ts`](apps/api/src/demo/app.ts), launcher [`demo-server.ts`](apps/api/src/demo-server.ts), image [`Dockerfile`](Dockerfile), host setup [`render.yaml`](render.yaml).
- **AI lessons on any topic (optional):** with a free [Groq](https://console.groq.com/keys) key in `GROQ_API_KEY`, any topic the guided lessons do not cover (photosynthesis, say) is planned and taught by a free open model. The topics the guided lessons cover, fractions included, keep their memory-first lesson. The learning student's memory goes into the model's instructions, as for ChatGPT lessons.
- **Nemotron 3 Ultra (optional).** The live classroom's Teaching model selector keeps Groq as the default. On a Groq-only deployment, a presenter can choose Nemotron and enter a personal NVIDIA key for one tab. Disconnect in Settings. The server keeps it in memory until disconnect, reload, restart or an hour idle. Never put an API key in a lesson, URL, Git or a web build.
- **Shared NVIDIA access.** For a deployment licensed to serve your users, add `NVIDIA_API_KEY` to the host's secret environment and restart the service. Keep `GROQ_API_KEY` set to offer both choices. Every visitor can then select Nemotron without a personal key, using the deployment's NVIDIA quota. The site's AI limits still apply. Only NVIDIA receives a Nemotron request. Provider errors never reroute the lesson to Groq. Use synthetic examples for prototype demos.
  - The free tier allows about 100 requests a day and 8,000 tokens a minute for each model, so requests go to `openai/gpt-oss-120b`, then `qwen/qwen3.8-27b`, then `openai/gpt-oss-20b`, moving on when one is busy. A lesson turn uses about 1,500–2,000 tokens.
  - The demo allows 250 AI requests a day in all and 60 for one visitor (`ATLAS_DEMO_DAILY_AI`, `ATLAS_DEMO_VISITOR_AI`). After that, Fractions and the prepared lessons still work.
  - The free models sometimes break the turn format slightly (an empty caption, an unknown focus). [`demo/tidy.ts`](apps/api/src/demo/tidy.ts) repairs only the form; the classroom's checks still decide. Code: [`demo/tutor.ts`](apps/api/src/demo/tutor.ts).
- **Reel and notes after a session:** **Save** (or **Save & exit**) opens *Before you go*, which turns the session into an interactive reel (cards read aloud, with quick questions and a score) or colourful notes (key ideas, the student's own mistakes, a quick check, Save as PDF). The AI writes them from the lesson record and the student's memory, never inventing a mistake; when no AI is available they are built from the lesson itself. Both open again from the lesson review.
- **Not in the demo:** ChatGPT lessons, reading handwriting, and the local voice.

**Deploy on Render (free)**
1. Put this folder in a GitHub repository.
2. On [render.com](https://render.com), choose **New → Blueprint** and pick the repository. Render reads `render.yaml` and creates the web service and a free Postgres database.
3. When asked for `GENIFFY_API_KEY`, paste the key. Render stores it; it never enters the repository. For AI lessons, also paste a Groq key as `GROQ_API_KEY` (on an existing service: **Environment → Add environment variable**, then **Save, rebuild and deploy**).
4. After the build (about 5–10 minutes) the demo is at `https://<service>.onrender.com/teach/`.

**Two things to know about Render's free tier**
- A free service sleeps after 15 minutes without visitors, and the first visit after that takes about a minute.
- A free database expires 30 days after it is created.

**Measured on 15 December 2026, against the real Geniffy service, in a browser:**
- **Save:** the wrong answer "2/5 because I added the tops and the bottoms" was saved and noted as "Adds the denominators".
- **Return and retrieve:** in a new tab about 15 seconds later, the roadmap read "Atlas remembers from 15 December: you wrote 1/2 + 1/3 = 2/5 …", and the briefing listed the open misconception.
- **Continue:** two right answers marked it mastered. About 20 seconds later, Geniffy's briefing said "The student mastered adding fractions … no longer adds the bottom numbers". The next lesson no longer started from the mistake.
- **Forget:** "Forget this student" erased the space.

## Run it on your own computer

1. Create a free key at [geniffy.com/app/keys](https://geniffy.com/app/keys).
2. Copy `.env.example` to `.env` in this folder and paste the key after `GENIFFY_API_KEY=`.
3. Run `npm run build:classroom`, then `npm run start:personal`, and open http://127.0.0.1:4187/teach/. The server prints `Student memory: on (Geniffy).`
4. Go to **My class**, add a test student (for example "Riya (test)") and choose them.
5. Type **Fractions** and press **Create roadmap**. Guided fraction practice works without ChatGPT. Signing in with ChatGPT adds the AI tutor, which reads the same memory.

**Tests**

| Command | What it checks |
|---|---|
| `npm run test:geniffy` | **Live, against the real Geniffy service.** Saves a note, waits for it to be learned, finds it in a briefing, corrects it, then erases the test space. Runs only when a key is in `.env`. |
| `node --test apps/api/test/class-memory.test.ts apps/api/test/class-routes.test.ts` | The memory flow on a stand-in for Geniffy: save, return, retrieve, continue, mastery, forget, restart, cookie forgery, and memory switched off. |
| `npx vitest run tests/unit/fractions.test.ts` | The fraction checker and the misconceptions it recognises. |
| `npx playwright test --config playwright.site.config.ts tests/web-e2e/student-memory.spec.ts` | The screens, in a real browser. |

## Demo script (3 minutes)

1. **Save (day 1).**
   - In My class, add "Riya (test)" and choose her. Type Fractions and start.
   - To 1/2 + 1/3, answer "2/5 because I added the tops and the bottoms".
   - Atlas repairs the mistake on the strips, and the memory card shows "Noted a misconception: Adds the denominators".
   - In the Geniffy app, open Riya's space: the attempt and the misconception are there, with her words and the date.
2. **Return.** Close the tab, open the classroom again, and choose Riya. A different browser works too.
3. **Retrieve.** Start Fractions again. The roadmap says "Atlas remembers from 15 December: you wrote 1/2 + 1/3 = 2/5…", and the memory card shows the briefing Geniffy returned.
4. **Continue.**
   - The first question targets the mistake (1/4 + 1/4). Answer 1/2, then 1/2 for 1/3 + 1/6.
   - The card shows "Mastered: Adds the denominators", and My class moves it to Mastered.
   - In Geniffy, the memory shows its correction, with the old note in its history.
   - Start Fractions once more: the lesson no longer opens on that mistake.
5. **Teacher view.** Add a second test student who makes the same mistake, and show the batch table.

## Limits, honestly

- **English only for now.** ChatGPT lessons can be taught in Bengali through the language setting. Bengali speech recognition and voice are not built yet.
- **What the rules recognise:**
  - fractions: four misconceptions;
  - square roots: halving.
  - Other topics save answers and verdicts but no misconception label.
- **No ChatGPT in the live demo.** Lessons taught by ChatGPT run only on the personal classroom (on your own computer), because a hosted app using ChatGPT sign-in needs OpenAI's approval. The live demo uses the guided lessons, which show the whole memory loop, and a free Groq model for other topics. Its lessons are simpler than ChatGPT's, and its daily allowance is shared by every visitor.
- **Demo classes, not accounts.** A live-demo class belongs to one browser, through its cookie. Real student accounts across devices would need sign-in on the hosted server.
