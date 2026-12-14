# Canvas Atlas | Live classroom implementation plan

14 December 2026 · Edition 05 · **Prototype approved. M0 done. M1 core built and tested in a separate test classroom on port 4191.** Your classroom on port 4189 still runs the earlier build.

### Progress log (branch `live-classroom-prototype`, local only)

| Done | Evidence |
|---|---|
| M0: snapshot, capability probe, feature switches (`flags.ts`), content-free timing marks (`timing.ts`), side-by-side test build (`build:classroom-dev`, `ATLAS_SITE_DIR`) | Commits `4823ac8`–`3706355`. Unit tests. |
| Resident Whisper (`whisper-server.exe` from the pinned archive, `npm run prepare:voice-server`), `/transcribe-pcm`, long answers split into windows and joined | **Measured:** 3.4 s sentence 0.30–0.34 s (was 2.0–2.6 s). 15 s answer 0.87 s with the full text. |
| Web Audio narrator with ducking and exact offsets. Watchdog for stalled audio output. | Unit and browser tests |
| Voice session: microphone frames read straight from the track (worklet fallback), voice detector with barge-in, longer pause allowed after a question, echo check, echo text guard | 14 segmenter/intent/downsampler tests |
| Classroom: **Start voice conversation**, Mute, Stop. Local control phrases. Questions and talk over Atlas go to the temporary board. Hands-free answers. What the student heard is sent with the next request. | `tests/web-e2e/voice-conversation.spec.ts`: **2/2 pass**, plus the existing 12 classroom browser tests, 924 unit tests (1 old desktop failure) and 14 API tests |

**Measured in the automated browser test** (synthetic SAPI voice, rule-based teacher, muted audio, so not real-hardware results):

| Metric | Result | Note |
|---|---|---|
| T5 end of speech → transcript | 1.48–1.56 s | Mostly the deliberate 1.2 s thinking pause after a question. Recognition itself is about 0.3 s. |
| T1 onset → volume lowered | Immediate in code | The gain ramp adds about 30–40 ms |
| T2 onset → narration stopped | 0.76 s | Above the 300 ms target, because 400 ms of voiced speech is required while Atlas talks, to avoid false interruptions. The volume drops at once, so Atlas is quiet well before it stops. Tune with T3 on real speakers. |

**Done later on 14 December:**
- Voice bugs from the [audit](2026-12-14-codebase-bug-audit.md) are fixed (V1–V5, V7–V14, V16–V18), with 11 new regression tests.
- Tooling fixed: `npm run lint` is clean, and Playwright finds the installed browser.
- Quick visual upgrade (§9.7): hand-drawn strokes that write themselves, hatched fills, focus emphasis, a camera push and KaTeX captions, behind the `handDrawn` switch.
- Measured: all browser suites pass, 12 classroom and 2 voice.

**Correctness and lost-work fixes (commit `915b9c5`), from the [audit](2026-12-14-codebase-bug-audit.md):**
- **Grading (G1–G6):**
  - A correct answer after two misses is no longer stored as wrong.
  - Explained answers are judged by the value they state.
  - Spoken numbers are read.
  - The garden needs a real metre.
  - The model may mark wrong only answers the local check cannot parse.
  - Live mode no longer counts every wrong attempt as help.
- **Lost work (S1, S2, S6, S7):**
  - One bad lesson is set aside instead of hiding the library.
  - The library carries a format stamp.
  - Leaving warns when work would be lost.
  - Autosave can no longer be postponed forever, and also runs when the tab is hidden.
- **Sign-in and server (A1, A7):** a missing registration file no longer locks personal sign-in, and "[DONE]" in model text no longer breaks a turn.
- **Teaching loop (L1, L2, L4):**
  - A cancelled turn is forgotten by the server, so the revision can no longer fall behind.
  - Recovery resumes from the start.
  - Typed answers stay answers.
- **Topic matching (S5):** whole words only.
- **Tests:**
  - 33 new unit tests (grading, salvage, topics) and 3 new API tests.
  - Unit tests: 1030/1034 pass. The 4 failures are the known environmental desktop tests.
  - API tests: 17/17.
  - The classroom, live-teacher and connected-teacher browser suites pass.
  - Four 3D landing-page tests failed, with a different set in each of two runs. Those pages contain none of the changed code.
- **Your speaker test on 14 December** (informal, not measured): Atlas no longer felt slow, with no false or missed interruptions.

**Resolved the same day: the cause was Windows power throttling, not Kokoro.**
- Windows 11 "efficiency mode" ran the hidden Kokoro worker on power-saving cores.
- Exempting the worker (`apps/api/src/power.ts`, applied to every worker as it starts) took one sentence from **about 8 s to about 1.2 s**.
- The guided opening explanation went from **47–50 s to 15.7 s**, with first audio at 3.9 s instead of 14.7 s (Measured).
- Raising process priority made no difference.
- The resident Whisper server was not throttled.
- The Electron desktop app probably has the same problem with its Kokoro worker. The new `onSpawn` hook is ready for it, but it is unverified.

The earlier diagnosis, kept for the record:

**New measured bottleneck: Kokoro narration speed.**
- In-process generation runs at **2.3× real time** on this PC (i5-13450HX, mains power): a 3 s sentence takes about 7 s, and 10–13 s while the browser is busy. Thread count makes no difference (4, 8 and 12 threads all take about 6.9 s).
- Prefetching every sentence of a reply helps only slightly.
- Options:
  - A faster local voice model: Kokoro int8 or Piper. This needs your approval for a download.
  - Check whether Windows power throttling of background processes is the cause, by launching from your own terminal.
  - Device voices as an instant fallback.

**Still open in M1:**
- A real-hardware session on laptop speakers to measure T3 and T4 (false and missed interruptions).
- A live-account run of acceptance steps A1–A4 with the ChatGPT model.
- Tuning the confirmation threshold against T2 versus T3.

The AI is the teacher. The canvas is its whiteboard. The voice is how it talks. The roadmap is its lesson plan. This plan turns today's turn-based classroom into a lesson that is spoken, drawn and adjusted continuously, without giving up the existing design or the student's saved work.

Companion documents: [handoff](../../../../output/Canvas-Atlas-Claude-Handoff.md), [architecture guide](../../../../output/Canvas-Atlas-Architecture.html), [pilot guide](../../live-classroom-pilot.md), and the Edition 04 [audit](2026-12-12-canvas-atlas-live-teaching-audit.md) and [plan](2026-12-12-canvas-atlas-live-teaching-plan.md). Where those disagree with the source, this plan follows the source.

### Evidence labels used throughout

| Label | Meaning |
|---|---|
| **Measured** | I ran it on this computer on 14 December 2026. |
| **Code** | I read it in the current working tree. The file and line are cited. |
| **Reported** | Stated by the previous implementation run. I have not reproduced it. |
| **Docs** | Taken from official provider documentation, with a link, checked on 14 December 2026. |
| **Target** | A goal for future work. Not a result. |
| **Unverified** | Nobody has checked this yet. |

---

## 1. Summary and key decisions in plain English

1. **The ChatGPT plan stays the teacher's brain. Voice runs separately.** OpenAI documents ChatGPT plan usage only through `POST /v1/responses`. That path excludes audio input, transcription, Realtime and text-to-speech (**Docs**, [preview limitations](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations)). So listening and speaking must run locally, with Whisper and Kokoro on your computer. The plan account only receives text. OpenAI's own realtime voice models would need a separate developer API key and paid usage. I list them as an optional paid add-on, never as the default.
2. **Fix listening latency with what is already installed.** Today each utterance launches `whisper-cli.exe`, which re-encodes a 30-second window. That took **1.9–2.6 s** for a 3.4 s sentence (**Measured**). The same binary with a 512-frame audio context took **0.55–0.64 s** with an identical transcript (**Measured**, one clean synthetic sample, accuracy still to be tested). The verified whisper.cpp download also contains `whisper-server.exe` and Silero VAD tools, which have not been unpacked yet.
3. **Use a single path for presenting lessons in the browser.** Every lesson becomes a short stream of small **teaching actions** such as *say*, *draw*, *highlight*, *ask* and *wait*. The browser plays them in order, keeps voice and drawing in sync, and stops instantly when interrupted. Three sources feed that path: a streamed model turn (new), a complete turn in today's format (converted), and rule-based guided practice (converted).
4. **Deliver small validated actions while the rest is still being generated.** The server reads the model's output as it arrives. It checks each action against the board, the activity rules and a fixed budget, then forwards it immediately. Nothing unvalidated reaches the screen. If streaming fails, Atlas falls back to today's complete-turn protocol.
5. **The board becomes a document with stable object IDs and separate layers.** Teacher drawings, a temporary layer for answering questions, the student's ink and simulation state are kept apart. Teacher actions can never modify student ink. At any moment, "what the student saw" is the board after action number *N*.
6. **A rule-based director decides what kind of move is allowed. The model writes the content.** The director knows when Atlas may continue on its own, when it must ask a question, how long to wait, when to revisit a prerequisite and when to stop calling the model. "Keep teaching" becomes optional, and model calls stay capped.
7. **Reuse the desktop work deliberately.** Desktop modules that already fit the browser can be reused rather than rewritten: the continuous microphone pipeline (`localSpeech.ts`), the Web Audio playback clock (`audioPlayback.ts`), the scene timeline, the Konva/rough/KaTeX board, JSXGraph maths, the three.js scenes, orbit maths, the sandboxed maths and physics models, the adaptive policy and the assessment schemas. KaTeX, JSXGraph, roughjs, matter-js, Konva and motion are already installed but unused by the web app (**Code**).
8. **Learner memory moves out of the lesson snapshot into its own records.** These records hold evidence, misconceptions, mastery levels and revision dates, linked to stable concept IDs. Students can inspect, correct and clear them. The mastery levels are simple and explainable rather than an opaque score.
9. **Hosted public deployment depends on an OpenAI approval outside our control.** The self-serve flow the personal app uses is documented for open-source and locally hosted apps only. A paid or remotely hosted site must go through OpenAI's interest form and a review (**Docs**, [open-source flow](https://developers.openai.com/siwc/token-sharing-open-source), [quickstart](https://developers.openai.com/siwc/quickstart)). Apply early. Until then, the personal app is the real product and the public site stays a labelled sample.
10. **The first milestone proves the interrupt-and-resume loop on today's protocol.** The student talks without pressing Speak, interrupts Atlas, gets a new drawn explanation, and returns to the same question with their work intact. Streaming comes next, once this works.

---

## 2. What I checked

| Check | Result | Label |
|---|---|---|
| Read the handoff, architecture guide (HTML), pilot guide, and the Edition 04 audit and plan | Done. The PDF duplicates the HTML, so I used the HTML. | — |
| Read `useTeacher.ts`, `LiveClassroom.tsx`, `Board.tsx`, `Mic.tsx`, `Ink.tsx`, `Activity.tsx`, `speech.ts`, `store.ts`, the `main.tsx` planning flow, `live-classroom.ts`, `classroom.ts`, `reducer.ts`, `activities.ts`, `policy.ts`, `app.ts`, `providers.ts`, `local-auth.ts`, `local-speech.ts`, `recognition.ts`, `kokoro.ts`, `session.ts`, `stream.ts`, `server.ts`, `schema.sql` | Findings are in sections 3 and 4. | Code |
| Inventoried desktop and shared packages for reuse | Section 12. | Code |
| `node --test apps/api/test/*.test.ts` | **13 / 13 passed** | Measured |
| `vitest run tests/unit` | **895 / 896 passed.** One desktop-only failure in `tests/unit/current-build-manifest.test.ts`: the launcher error text did not match `/npm run package/`. This is likely environmental (a path containing spaces). It does not affect the web classroom. | Measured |
| `tsc --noEmit` | **Passed** (exit 0, 13 s) | Measured |
| Playwright classroom suites | **Not rerun.** `build:classroom` would overwrite `apps/api/site`, which the running server on port 4189 is using. The previous run reported 12 passing. | Reported |
| Personal server | `GET /health` and `GET /teach/` on 127.0.0.1:4189 both returned **HTTP 200**. Left untouched. | Measured |
| Whisper latency, 3.4 s synthetic sentence, base.en, 16-thread CPU | `-t 4` (current): **1.88 s** inside the tool, **2.0–2.6 s** wall time including process start. `-t 8`: 1.42 s. `-t 4 -ac 512`: **0.64 s**. `-t 8 -ac 512`: **0.55 s**. Model load is 170 ms. The encoder takes the rest. All transcripts were exact. | Measured |
| Resident `whisper-server.exe`, unpacked to a temporary folder from the hash-verified 1.8.2 archive, `-t 8 -ac 512` | 3.4 s sentence: **0.29–0.31 s** over HTTP, 0.44 s on the first request, transcript exact. **A 15 s answer was cut off after about 10 s** and the model invented the ending, because a 512-frame context covers about 10.24 s. Long utterances must be split at pauses into chunks under 9 s. | Measured |
| Git state | HEAD `88e7cfc` tracks 510 files, mostly desktop. **84 files under `apps/web`, `apps/api`, `tests/web-e2e` and the live teaching modules are untracked.** The working web product is not under version control. **Resolved 14 December:** local snapshot `4823ac8` on branch `live-classroom-prototype`, with your approval. Not pushed anywhere. | Measured |
| OpenAI plan-usage capabilities, limits and pricing | Section 5. | Docs |

---

## 3. Current state: implemented, partial, tested, unverified

| Capability | Status | Evidence |
|---|---|---|
| Landing page, astronaut, orbital theme | Implemented | Code (`apps/web/src/landing/*`) |
| Continue with ChatGPT (personal) | Implemented, tested with mocks | Code `local-auth.ts`. API tests pass (Measured). Real-account eligibility is Unverified. |
| Account model list and picker | Implemented, tested with mocks | Code `providers.ts:25`, `ModelPicker.tsx` |
| AI roadmap (3–5 goals) | Implemented | Code `main.tsx:369`, `session.ts:8` |
| Turn-based adaptive teacher | Implemented, tested with mocks | Code `useTeacher.ts:170`, `providers.ts:198`, `reducer.ts:51` |
| Streaming to the browser | **Partial.** Only progress phases are streamed. The reply arrives complete. | Code `stream.ts:8-9`, `providers.ts:259-285` |
| Board: tiles, garden, estimate, equation, parabola, Earth, 3×3 diagram, sketch with up to 24 shapes | Implemented | Code `Board.tsx`, `live-classroom.ts:39-111` |
| Stable object IDs and teacher operations (move, group, transform, remove) | **Missing.** IDs exist per reply only. The board is rebuilt from each reply. | Code `Board.tsx:20-82` |
| Drawing synced to speech | **Partial.** Shapes appear at cue boundaries. Timing uses audio `timeupdate` or word-count timers. | Code `useTeacher.ts:57-129` |
| Handwriting, crop, photo import, transcription review | Implemented | Code `Ink.tsx`, `LiveClassroom.tsx:193-223` |
| PDF and text materials with ranked excerpts | Implemented | Code `store.ts:167-239` |
| Quick Ask and Back to my work | Implemented, browser-tested | Code `LiveClassroom.tsx:151-164`. Reported e2e. |
| Voice input | **Partial.** Push-to-talk, up to 20 s, one recording at a time. Optional send after 1.4 s of silence. Each utterance spawns `whisper-cli`. | Code `Mic.tsx:92-165`, `recognition.ts:44-50`. Measured latency. |
| Continuous listening and barge-in | **Missing** | Code |
| Kokoro Heart and Michael narration | Implemented, tested | Code `kokoro.ts`. API test (Measured). |
| Gnani and ElevenLabs narration | Implemented. Live keys Unverified. | Code `providers.ts:332` |
| Teacher controls the Earth scene (for example, "stop rotation, keep orbiting") | **Missing.** Reply `board` supports only `rows` and `variable`. The Earth activity tells the student to toggle the controls. | Code `live-classroom.ts:83-89`, `activities.ts:303-366` |
| Curriculum prerequisite graph | Partial. Up to 120 topics with up to 24 links each, stored in preferences. | Code `classroom.ts:158-181` |
| Long-term memory | **Partial.** Up to four recent progress records are packed into a 1,200-character string. There is no misconception record, mastery level or revision schedule. | Code `main.tsx:404`, `main.tsx:453`, `activities.ts:32` |
| Lesson storage | Implemented. Opt-in IndexedDB snapshot of up to 40 lessons and 100 turns per lesson. | Code `store.ts:33-95` |
| PDF notes, silent recap | Implemented | Code `Workspace.tsx`, `RecapPlayer.tsx` |
| Hosted backend (Postgres, encryption, private files) | Implemented, tested on PGlite. Deployment Unverified. | Code `repository.ts`, `schema.sql`. API tests. |
| Durable turn ordering | **Missing.** The queue lives in process memory, keeps 20 entries per lesson for 30 minutes, and is lost on restart. | Code `session.ts:29-91` |
| Hosted microphone | Disabled. `microphone=()` unless personal. | Code `app.ts:79-82` |
| Content-Security-Policy header | **Missing** | Code (no match in `apps/api/src`) |

---

## 4. Current architectural problems

Each problem names the cause in the code and the fix proposed later in this plan.

| # | Problem | Cause in code | Effect on the student | Fixed in |
|---|---|---|---|---|
| P1 | The teacher's decision arrives in one block | The server collects the full model text (`providers.ts:259-285`) and validates the whole reply (`providers.ts:287-296`). `deliver()` deliberately forwards only phase names (`stream.ts:8-9`). | Silence while generating, then playback of a finished script. | §8 streamed actions |
| P2 | One reply is limited to 1–4 cues | `responseSchema.cues.max(4)`, `drawing.max(24)`, `marks.max(9)` (`live-classroom.ts:80-82`) | Long explanations need extra round trips and "Keep teaching". | §8, §9 |
| P3 | The board has no memory | `FreeDrawing` and `Diagram` render `reply.drawing` and `reply.marks` (`Board.tsx:20-146`). A new reply replaces the picture. | The teacher cannot move, regroup or transform what is already on the board. | §9 board document |
| P4 | Voice is one recording per click | `MediaRecorder`, 20 s cap, track stopped after each recording (`Mic.tsx:110-148`). The mic is reset when `asking`, `thinking` or `modal` changes (`LiveClassroom.tsx:123-125`). | Every exchange needs a button press. Atlas can't hear you while it talks. | §7 continuous voice |
| P5 | Slow transcription | A new `whisper-cli.exe` per utterance, a 30 s encoder window and a `busy` lock that rejects overlapping calls (`recognition.ts:29-50`). | About 3.5–4.5 s from the end of speech to text: a 1.4 s silence rule (`Mic.tsx:132`) plus the 2.0–2.6 s Measured. | §7.4 |
| P6 | Narration uses separate `<audio>` elements | `new Audio()` per cue, with offsets from `timeupdate`, which fires about every 250 ms (`store.ts:291-298`). | Ducking can't be immediate. Sync is coarse. Resume can repeat a phrase. | §7.3 Narrator |
| P7 | Intent comes from a regular expression | `isQuestion` decides between ask and answer (`LiveClassroom.tsx:229-235`). | Spoken answers that start with "what" or "how" are misread as questions, and the other way round. | §7.6 utterance routing |
| P8 | Nobody records what the student actually heard | `seen` is a cue index (`live-classroom.ts:142`). The audio offset is saved only for the main reply. | After an interruption, the model can't tell how much of its explanation landed. | §8.4 receipts |
| P9 | Autonomy depends on the student | A new decision needs an event. A turn without a question still waits for "Keep teaching" (`LiveClassroom.tsx:264-272`). | Students push the lesson forward manually. | §8.6 director |
| P10 | Context is cut by character count | `JSON.stringify(context).slice(0, 15000)` (`useTeacher.ts:260`). Memory is `.slice(0, 1200)` (`main.tsx:453`). | Important evidence can be cut silently. A cut-off JSON string reaches the model. | §8.5 context assembler |
| P11 | The teacher cannot act on the scene | Reply `board` has only `rows` and `variable` (`live-classroom.ts:83-89`). | "Stop its rotation but keep it orbiting" cannot be carried out. Acceptance step 6 fails. | §9.6 |
| P12 | Recovery is in memory only | `turnQueue` uses a `Map` (`session.ts:30`). | A restart or second server instance loses the recovery window. | §11 |
| P13 | Memory is a summary string | `progress()` returns recent attempt records (`activities.ts:32-62`). | No misconception history, mastery level or revision schedule. | §10 |
| P14 | The real product isn't version-controlled | 84 untracked app files (Measured). | A disk failure or overwrite has no recovery point. Every refactor here is risky. | M0 |
| P15 | Platform coupling | The API imports desktop modules directly (`recognition.ts:6`, `kokoro.ts:7`). The root manifest lists `sherpa-onnx-node` and the optional `sherpa-onnx-win-x64`. | A clean Linux build of the hosted server is unverified. | M7 |

---

## 5. Provider constraints and paid services

### 5.1 What the ChatGPT plan token can do (Docs, checked 14 December 2026)

| Capability | Plan token? | Source |
|---|---|---|
| `POST /v1/responses` with `stream: true` and `store: false` | Yes, and both settings are required | [models and inference](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference) |
| `GET /v1/models` | Yes | same |
| Function or custom tools | Yes, grouped in namespaces or supplied through `additional_tools` | [preview limitations](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations) |
| Image input | Yes, if the model accepts it | same |
| `previous_response_id`, system-role items, `temperature`, `max_output_tokens`, `background`, `metadata`, `truncation`, `prompt_cache_retention` and others | **No.** Send full history in `input` and use `instructions`. | same |
| Audio input, transcription, Files API | **No** | same |
| Realtime API, text-to-speech, embeddings | **No documented route.** Other routes return `subscription_sharing_route_not_supported`. | [errors and recovery](https://developers.openai.com/siwc/token-sharing-open-source/errors-and-recovery) |
| Structured outputs (`text.format: json_schema`), reasoning effort, prompt caching key | **All three accepted. Measured on 14 December** with your plan ([probe report](2026-12-14-capability-probe.md)). Strict schema output parsed correctly. Prompt caching on long prompts is still unverified. | Measured |
| Function tools in a namespace | Accepted as `{ "type": "namespace", "name", "description", "tools": [...] }`. **Only one tool call per response**, so each further action would need another request. | Measured |
| Eligible plans | Go, Plus, Pro and Business. Business admins approve each app. Free, Enterprise and Edu are not listed. | [help article](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites) |
| Usage | Counts against the plan's allowance. Users can set per-app weekly caps. Spending credits is opt-in. The Plus 5-hour limit is shared across apps. | same, [profiles and sessions](https://developers.openai.com/siwc/token-sharing-open-source/profiles-and-sessions) |
| Tokens | Access tokens last 1 hour. Refresh tokens last 30 days and rotate on each use. Refreshes must be serialized. | [token reference](https://developers.openai.com/siwc/token-sharing-open-source/token-reference) |
| Hosted or paid app | Interest form, then registration and review. No client secret for the open-source loopback flow. Hosted confidential clients use a secret. | [open-source flow](https://developers.openai.com/siwc/token-sharing-open-source), [website](https://developers.openai.com/siwc/website) |
| Minors | The plan-usage docs say nothing on age. OpenAI's Terms require users to be at least 13, with parental permission under 18. | [terms of use](https://openai.com/policies/terms-of-use/) |

**What this means for the design.**

- The planner, teacher and handwriting reader keep using `/v1/responses`.
- Because there is no `max_output_tokens`, the server enforces its own limits on actions and bytes, and cancels the upstream stream when a turn exceeds them.
- Because there is no `previous_response_id`, every turn sends a bounded, curated history. The current code already does this.
- Function tools are documented as allowed. They are the cleanest way to stream one validated action at a time, but the namespace format must be verified with a live probe before use.

### 5.2 Items that require paid services or extra credentials

| Item | When needed | Who pays | Default |
|---|---|---|---|
| ChatGPT plan allowance | Every roadmap, teaching turn and handwriting read | The learner's own plan | On, with the existing disclosure (`main.tsx:600`) |
| OpenAI developer API key: `gpt-realtime-2.1` (audio $32 per 1M input tokens, $64 per 1M output), `gpt-realtime-2.1-mini` ($10 / $20), `gpt-transcribe` ($0.0045 per minute), `gpt-live-transcribe` ($0.017 per minute) | Only for an optional "cloud voice" or hosted transcription mode | The operator (you) | **Off.** Never a silent fallback. Prices from [the pricing page](https://developers.openai.com/api/docs/pricing). `gpt-4o-mini-tts`, `gpt-4o-transcribe` and `gpt-realtime` shut down between January and February 2027 ([deprecations](https://developers.openai.com/api/docs/deprecations)). |
| Third-party speech recognition for hosted voice (Deepgram, AssemblyAI, ElevenLabs Scribe, Sarvam, Gnani and others) | Hosted continuous voice, Hindi and Hinglish | The operator, or the user's own key | Off. Compared in §7.8. |
| Gnani or ElevenLabs narration | Optional voices | The user's key, or a capped operator allowance (`ATLAS_VOICE_DAILY_CHARACTERS`) | Off (exists today) |
| Hosting, database and domain | Hosted lane only | The operator | See §17 |

---

## 6. Proposed architecture

### 6.1 Principles

- **The server decides what counts. The browser decides when it's shown.** The server validates and orders teaching actions and commits evidence. The browser schedules speech and drawing, and reports what was actually heard and seen.
- **Every action is small, typed, validated and reversible.** No generated code runs. Unknown visual types are rejected and replaced by an honest fallback.
- **One outstanding generation per lesson.** Each turn carries a `generation` number, and anything stale is dropped on both sides.
- **The student's work is never overwritten.** Teacher operations cannot reach the student layer. Interruptions push a branch and returns pop it.
- **The three modes stay separate.** A feature proved in personal mode is not claimed for hosted mode, and the reverse.

### 6.2 Component diagram

```text
                               BROWSER  ·  React classroom (/teach/)
 ┌───────────────────────────────────────────────────────────────────────────────────┐
 │  VoiceSession (new)                 TeacherClient (useTeacher v2)    Board v2     │
 │  mic ▸ AudioWorklet 16 kHz          command ▸ POST /api/turns        document     │
 │  ▸ VAD ▸ barge-in ▸ endpoint        actions ◂ NDJSON stream          (stable IDs, │
 │  ▸ utterance ─────────────────────▶ generation gate, late-drop       layers:      │
 │       │                                   │                          teacher /    │
 │  Transcriber adapter                Director (client half):          aside /      │
 │  local helper | in-browser |        auto-continue, silence timers,   student /    │
 │  consented cloud                    turn budget                      sim)         │
 │                                           │                             ▲         │
 │                          Performance timeline (new) ────── ops ─────────┘         │
 │                          say ▸ Narrator (Web Audio, ducking gain, exact clock)    │
 │                          receipts: heard text + visibleSeq + interruption point   │
 │  Journal (IndexedDB v2): events · board checkpoints · evidence · mastery           │
 └──────────┬─────────────────────────────────────┬──────────────────────────────────┘
            │ PCM speech segments (loopback only)  │ same-origin HTTPS, cookie session
            ▼                                      ▼
 ┌──────────────────────────────┐   ┌────────────────────────────────────────────────┐
 │ Speech helper (personal)     │   │ Atlas API (Fastify)                             │
 │ resident Whisper (server or  │   │ TurnCoordinator ─ ContextAssembler              │
 │ sherpa worker), cli fallback │   │ Director (server half: allowed moves, caps)     │
 │ Kokoro worker, cancellable   │   │ ActionExtractor ▸ Validator (board, activity    │
 │ sentence synthesis           │   │   rules, maths checks, registry, budgets)       │
 └──────────────────────────────┘   │ ▸ sequenced actions ▸ TurnStore                 │
                                    │ TurnStore: memory (personal) | Postgres (hosted)│
                                    │ LearnerStore (hosted) · auth adapters           │
                                    └───────────────────────┬────────────────────────┘
                                                            │ POST /v1/responses
                                                            │ stream:true, store:false
                                                            ▼
                                              OpenAI · learner's ChatGPT plan
```

### 6.3 Runtime modes after this plan

| Mode | Teacher | Listening | Speaking | Storage |
|---|---|---|---|---|
| Public sample (`build:site`) | Rule-based guided practice, labelled | Off, typing only | Captions or device voice | Opt-in IndexedDB |
| Personal (`start:personal`) | ChatGPT plan, streamed actions | **Continuous local voice** (helper) | Kokoro, device voice, or the user's own provider keys | IndexedDB v2 per account |
| Hosted (`start:classroom`), **blocked on OpenAI approval** | ChatGPT plan once approved | In-browser recognition by default, consented cloud option | Device voice, browser Kokoro (experimental) or provider | Postgres plus private files |

---

## 7. Continuous two-way voice conversation (Priority 1)

### 7.1 What the student experiences

1. In the Atlas panel, the student presses **Start voice conversation**. One permission prompt appears, then a two-second echo check. Atlas plays a short phrase and listens for its own voice. If it hears itself, it suggests headphones.
2. A listening ring stays visible. Its states are **Listening**, **Hearing you**, **Thinking**, **Speaking** and **Muted**. The controls are **Mute** (the mic stays open, so the browser's recording light stays on), **Stop** (the tracks are released) and **Type instead**.
3. The student speaks naturally. When they pause, Atlas answers. While Atlas talks, the student can talk over it and Atlas stops within a fraction of a second. Short "mm-hmm" or "okay" sounds do not stop Atlas.
4. Typing never fights with voice. While the text box has focus, speech is written into the box instead of being sent.
5. On **Stop**, sign-out, leaving the lesson, a hidden tab or a revoked permission, the microphone tracks are released and the indicator disappears.

### 7.2 Voice state machine

```text
             Start (user gesture)
  Off ─────────────────────────────▶ Arming ──permission + echo check──▶ Listening
   ▲                                   │ denied ▶ Off + "Type instead"      │   ▲
   │                                                                   onset│   │ revert (<400 ms, no words)
   │ Stop / exit / sign-out /                                               ▼   │
   │ tab hidden / revoked          ┌──────────── teacher speaking? ───── Hearing
   │                               │ yes: Duck (gain 0.25, ≤150 ms)          │ endpoint (silence 600–1500 ms,
   │                               │   confirm (≥350 ms voiced or ≥1 word)   │ adaptive, see 7.5)
   │                               │   ▶ INTERRUPT: stop audio, freeze ops,  ▼
   │                               │     write receipt                  Transcribing ──final──▶ Routing
   │                               └─ no: continue                           │ empty/noise ▶ Listening
   Muted ◀── Mute ── Listening ── Unmute ──▶ Listening                       ▼
                                                     local control intent ▶ act locally (no model call)
                                                     content ▶ command to TeacherClient (utteranceId = key)
```

### 7.3 Speaking: a Web Audio narrator

- **New file:** `apps/web/src/classroom/audio/Narrator.ts`. It adapts the desktop `createAudioPlayback` (`apps/desktop/src/renderer/audioPlayback.ts:37`, 19 tests). Its design already provides "one live source plus one prefetched", a clock tied to the AudioContext, and `stop() → 'interrupted'`. Two changes:
  - Use one long-lived `AudioContext` with a **ducking `GainNode`**. The desktop version closes a context per chunk.
  - Report `heard` text up to the playback offset. Desktop `narrationPrefixAt` in `localSpeech.ts` does this already.
- Kokoro output is decoded once into an `AudioBuffer`. The clock is `context.currentTime`, sampled every animation frame rather than from `timeupdate`. This gives the exact offset needed for interruption receipts and drawing sync.
- Synthesis works one sentence at a time, keeping the current sentence plus the next prepared (the `NarrationBuffer` pattern from the sibling Super-Acharya project). On interruption, queued Kokoro jobs are aborted. `kokoro.ts:50` already checks the signal before starting a queued job.
- sherpa-onnx's Kokoro `generateAsync({ onProgress })` returns audio in chunks split at punctuation, about 5–20 words each. Returning `0` from the callback stops generation (**Docs**, [sherpa `non-streaming-tts.js`](https://github.com/k2-fsa/sherpa-onnx/blob/master/scripts/node-addon-api/lib/non-streaming-tts.js)). Using this in `kokoro-worker.cjs`:
  - long sentences start playing after their first chunk, and
  - barge-in can stop synthesis cleanly. Today's only option is `cancel()`, which kills the child process (desktop `neural-tts.ts`).
- Device voices (`speechSynthesis`) keep working. `onboundary` gives estimated word timing, and the activity strip labels the timing as **estimated**.

### 7.4 Listening: capture, detection and transcription

| Stage | Personal mode (first) | Why |
|---|---|---|
| Capture | `getUserMedia({audio:{echoCancellation:{ideal:"all"}, noiseSuppression:true, autoGainControl:true}})`, then check `track.getSettings()` to see what the browser actually applied. An `AudioWorklet` downsamples to 16 kHz mono in 20 ms frames. Narration plays through Web Audio **in the same page** to the default output device. | Replaces `MediaRecorder` and the decode/re-encode step (`Mic.tsx:4-39`). On Windows, Chrome's browser-wide echo cancellation has covered Web Audio and media elements by default since M110. `"all"` adds a system loopback reference on Windows 11 from M141 (**Docs**, [Chromium switches](https://chromium.googlesource.com/chromium/src/+/main/media/base/media_switches.cc), [blink-dev](https://groups.google.com/a/chromium.org/g/blink-dev/c/x5nfoaUAUWY)). Firefox cancels page audio. Edge and Safari behaviour is **Unverified**. |
| Voice activity | Start with the desktop `LocalSpeechPipeline` (`localSpeech.ts:17`, 11 tests). It has an adaptive noise floor, 180 ms onset, 900 ms release, 350 ms pre-roll and generation-tagged partials. If the energy detector misses T3, upgrade to Silero: `@ricky0123/vad-web` 0.0.31 (ISC licence, 32 ms frames; **set `model: "v5"`** because the default is legacy; reduce the 1,400 ms default `redemptionMs`), or the sherpa-onnx WASM VAD (about 4 MB). | Ready-made and tested now. Silero is more robust to noise later. |
| Transcription | Loopback `POST /transcribe-pcm` with raw 16-bit PCM, so the browser no longer builds a WAV. The helper keeps one recognizer loaded: **Option A** `whisper-server.exe` from the already verified 1.8.2 archive, or **Option B** a worker using the installed `sherpa-onnx-node` (whose `OfflineRecognizer` and `Vad` exist in 1.13.8). Set the audio context from the utterance length (about 512 frames for ≤10 s, the full window for longer), use 8 threads, and keep `whisper-cli` as the fallback. | Measured 0.55–0.64 s versus 1.9–2.6 s. A resident model also skips the 170 ms load and process start. |
| Partial words for barge-in | During teacher speech only, send the first ~1 s of voiced audio for a quick transcription to confirm real words. The VAD alone handles the duck. | Separates "a cough" from "wait, why…" |
| Overlap | Replace the `busy` 429 (`recognition.ts:31`) with a two-slot queue where the newest request wins. Stale generations are cancelled. | Rapid speech never fails with "Already listening" |
| Long answers | `whisper-server`'s audio context is fixed when it starts, so the browser splits speech at VAD pauses into chunks of ≤9 s. Earlier chunks are transcribed while the student is still talking (the desktop pipeline already sends rolling windows), and the text is joined. A chunk with no pause is forced to split at 9 s with 0.5 s overlap, and duplicate words are removed with `mergeTranscript` (`localSpeech.ts:143`). | Measured: a 15 s answer through a 512 context lost its last ~5 s and invented the ending. |

**Option A or B** is decided in M0 by measuring both.

- **Option A** needs no new model download. `whisper-server` keeps the model loaded and offers `POST /inference` (multipart WAV) with optional built-in VAD ([whisper.cpp server](https://github.com/ggml-org/whisper.cpp/tree/master/examples/server)). Its archive hash is already pinned in `resources/models/manifest.json`, but `whisper-server.exe` needs its own pinned hash before it is extracted.
- **Option B** opens up sherpa's streaming English models, with partial words while the student is still speaking (for example `zipformer-en-kroko`, 57 MB), as well as Moonshine (30–111 MB, no 30-second padding) and multilingual models. The PCM upload would then move to a loopback WebSocket.
- **Keep `sherpa-onnx-node` pinned to 1.13.x for now.** Version 2.0 removed espeak-ng, which changes how Kokoro text is phonemised ([PR 4055](https://github.com/k2-fsa/sherpa-onnx/pull/4055)).
- Any new model download stays an explicit user action, as the existing manifest policy requires (`downloadPolicy: explicit-user-action-only`).

### 7.5 Turn-taking, pauses, noise and echo

| Situation | Rule |
|---|---|
| End of utterance | Default 700 ms of silence. After Atlas asks a question, **1,200 ms**, because students think mid-answer. If the transcript ends in "and", "so", "because", "um", "like" or a number word, wait another 1,000 ms for continuation (desktop `awaitingContinuation`, 900 ms). Saying "done" or "that's my answer", or pressing Enter, commits immediately. |
| False starts | Voiced audio under 250 ms, or a transcript that is only filler, is discarded with no interruption recorded. |
| Background noise | Adaptive noise floor (desktop VAD) or Silero probability above 0.6 for 3 frames. Noise suppression is on in the browser. |
| Echo from Atlas | (1) Browser echo cancellation. (2) While Atlas is speaking, the onset threshold rises (×1.8 on the energy VAD, 0.8 on Silero) and confirmation needs ≥350 ms. (3) **Text guard:** a transcript whose words mostly match the sentence Atlas is saying (token overlap above 0.6) is treated as echo and dropped. (4) Headphones mode lowers thresholds to normal. (5) The echo check at start recommends headphones when needed. |
| Ambiguous transcript on a graded answer | If the transcript has under 3 words, contains `[?]` or has low confidence (where available), Atlas shows it for 1.5 s with **Edit** before sending. Questions are sent straight away. |
| Long silence after a question | No model call. At 10 s, a gentle local nudge, which the model supplies in advance in the `ask` action. At 30 s, offer a hint or a simpler version. At 90 s, pause the lesson and keep listening only for "I'm back" or a typed message. |

### 7.6 What happens if the student speaks while Atlas is working

| Atlas is… | Immediate local effect | Then |
|---|---|---|
| **Generating** (nothing played yet) | The activity strip shows "Heard you". Generation continues for up to 400 ms while the utterance is checked. | If it's a backchannel, nothing happens. Otherwise, **cancel the generation** (abort the upstream request and bump the generation) and send the utterance as a new command with `during: "generating"`. Any part of the cancelled turn that was never played counts as unseen. |
| **Drawing** (operations running, no speech) | The current atomic operation snaps to its end state within 100 ms. Pending operations freeze. | Same as speaking. `visibleSeq` records exactly what is on screen. |
| **Speaking** | Duck within 150 ms, then confirm and **stop** within 300 ms. Queued speech and visual operations are cancelled. The receipt records the heard prefix and audio offset. | Control intents are handled locally. Content becomes a command with `interrupted: {heard, unseen, visibleSeq}`. |
| **Waiting for an answer** | Normal turn-taking. | The utterance goes to the teacher as an answer or a question (see below). |

**Routing an utterance.**

- `packages/teacher/src/live/intent.ts` (new) moves `isQuestion` out of the component and adds **local control intents**: *stop, pause, continue or go on, repeat that, slower, louder, go back, next goal*. These cost no model call.
- Everything else becomes one new event kind, **`utterance`**, with context about what Atlas was doing. The teacher model decides whether it's an answer or a question.
- For supported maths activities, the server still runs `checkMath` (`activities.ts:178`) whenever the model classifies an utterance as an answer, so deterministic grading is kept.
- Typed input keeps today's explicit **Check answer** and **Ask Atlas** buttons.

**No duplicate submissions or grades.**

- Each final transcript gets an `utteranceId` (UUID), which becomes the command key. The existing deduplication (`session.ts:50-55`) returns the earlier result for a repeated key.
- Evidence is keyed by command key, so a retry, a recovery replay or a reconnect cannot create a second graded attempt.
- The browser refuses to submit while a command with a different key is pending. The new utterance cancels and replaces the pending one.

**Resuming from what the student actually heard.**

- The receipt stores `heardText`: the spoken text up to the playback offset, mapped proportionally to words, or exactly when the engine provides word marks.
- The receipt also stores `visibleSeq`, the board document revision at the moment of interruption.
- The next prompt receives both, plus a one-line summary of the unseen remainder ("You had planned to …"), never the unseen text as if it had been said.
- After an aside, the student chooses **Return**. Atlas then:
  - restores the main board layer and draft,
  - repeats the open question,
  - and either replays the rest of the interrupted explanation **locally with no model call** (when the board hasn't changed) or asks for a fresh continuation (one call) when the aside changed the student's understanding.
- The aside turn proposes which option to use, and the director decides.

### 7.7 Hindi and Hinglish (later work, with the choices measured first)

- `ggml-base.en` is English-only.
- **Local candidates for Hindi** (sherpa-onnx, offline, after the VAD has cut the speech into segments):
  - multilingual Whisper: base 208 MB, small 639 MB, turbo 564 MB
  - Dolphin base int8: 81 MB, covers about 40 Asian languages
  - Qwen3-ASR 0.6B int8: 879 MB
  - Omnilingual 300M: 292 MB
- There is **no official streaming Hindi model and no official Hinglish model**. How well any of these handles code-mixed speech is **Unverified** ([sherpa releases](https://github.com/k2-fsa/sherpa-onnx/releases/tag/asr-models)).
- **Hosted recognisers with explicit code-mix modes**: Deepgram Nova-3 `multi`, Sarvam `saaras:v4` `codemix`, Gnani `codemix`, ElevenLabs Scribe, AssemblyAI (§7.8).
- **Narration**: Kokoro v1.0 includes Hindi voices (`hf_alpha`, `hf_beta`, `hm_omega`, `hm_psi`), but sherpa lists only English and Chinese as officially supported. `lang=hi` works through espeak-ng on 1.13.x, which is one more reason to keep that pin.
- **Plan**: a language setting with **English only** in v1, and an evaluation task in M6 scored on word error rate over 50 recorded Hindi and 50 Hinglish classroom utterances. Each local model is compared with one hosted code-mix service.

### 7.8 Recognition options compared

| Option | Latency (Target) | Privacy | Cost | Languages | Mode |
|---|---|---|---|---|---|
| Local Whisper base.en, resident, reduced context | ~0.4–0.7 s after endpoint | Audio stays on the PC | $0 | English | **Personal v1** |
| Local sherpa-onnx (streaming English, multilingual models) | Streaming partials | Stays on the PC | $0 | Depends on model | Personal v2 |
| In-browser recognition (WASM or WebGPU Whisper or sherpa) | Depends on device | Stays on the device | $0 to operate. 40–150 MB first download. | Depends on model | **Hosted default** |
| Web Speech API (Chrome) | Fast | **Audio goes to the browser vendor's cloud** | $0 | Many, including hi-IN | Hosted, experimental, disclosed |
| Paid cloud speech-to-text through the Atlas server | Streaming | Audio goes to the vendor | Per minute (§17) | Vendor list | Hosted, opt-in, capped |
| OpenAI `gpt-transcribe` or Realtime (developer key) | Streaming | Goes to OpenAI | $0.0045 per minute and up | Unverified list | Optional paid |

**Hosted streaming speech-to-text list prices** (vendor pages, checked 14 December 2026; all support Hindi streaming):

| Vendor | Code-mixed Hindi-English | Price | Turn detection |
|---|---|---|---|
| ElevenLabs Scribe v3 Live | Multilingual mode | $0.22 per hour | VAD commit, `turn_prediction` |
| AssemblyAI streaming | Yes, on by default | $0.30 per hour | `end_of_turn` |
| Deepgram Nova-3 `multi` / Flux multi | Yes | $0.0058 / $0.0078 per minute (Flux labelled promotional) | `endpointing`, EndOfTurn |
| Azure Speech | Partial | about $1.00 per hour | Semantic segmentation |
| Google Chirp 3 | Unverified | $0.016 per minute | `endpointing_sensitivity` |
| Sarvam `saaras:v4` | `codemix` mode | ₹0.49 per minute | `vad_signals` |
| Gnani (v3) | `codemix` format | Not public | VAD headers |

Sources: [Deepgram](https://deepgram.com/pricing), [AssemblyAI](https://www.assemblyai.com/pricing), [ElevenLabs](https://elevenlabs.io/pricing/api), [Google](https://cloud.google.com/speech-to-text/pricing), [Azure](https://azure.microsoft.com/en-us/pricing/details/cognitive-services/speech-services/), [Sarvam](https://www.sarvam.ai/api-pricing), [Gnani](https://docs.gnani.ai/api/STT/stt-websocket.md). Any of these needs an operator key, a server-side WebSocket proxy, a cap per student and explicit consent before audio leaves the device.

**End-of-turn detection (later).** Pipecat Smart Turn v3.2 is BSD-2 licensed, an 8 MB ONNX model and includes Hindi ([repo](https://github.com/pipecat-ai/smart-turn)). It could cut the 1,200 ms silence wait after questions. It needs mel features computed in JavaScript, so it's an M4 or M6 experiment. LiveKit's turn detector is licensed only for use inside LiveKit Agents, so it's excluded.

---

## 8. Real-time teaching orchestration (Priorities 2 and 3)

### 8.1 Teaching actions

New file: `packages/protocol/src/teaching-actions.ts`, a Zod discriminated union. Every action is small, has an ID, and makes sense on its own.

| Kind | Purpose | Key fields and limits |
|---|---|---|
| `assess` | Verdict on the student's answer. **Must come first** when the event is an answer. | `verdict`, `misconception?` (catalogue ID), `evidence` (≤200 chars), `assisted` |
| `say` | One spoken sentence | `id`, `text` (≤300), `write?` (caption, ≤120) |
| `board` | One board operation (§9.3) | `op`, target IDs, `at` anchor (`{say, t: start \| end \| 0..1}`, `now`, or `next`, which waits for the next sentence; the probe showed models often send an operation before its sentence), `ms` (≤4,000) |
| `scene` | One operation on a simulation or 3D widget | `widget`, `param`, `value`, `at` |
| `ask` | One check, which ends the turn | `id`, `text` (≤240), `expects` (number, explanation, choice or prediction), `nudge?`, `hint?` |
| `wait` | Stop and let the student explore | `seconds` (≤120), `prompt?` |
| `continue` | End the turn without a question. The director may auto-continue. | `reason` |
| `advance` | Goal finished. Requires evidence the director accepts. | `summary` |
| `revisit` | Move to a prerequisite mini-goal | `conceptId`, `reason` |

**Rules for a turn.**

- Up to 40 actions, 12 `say` actions and 60 KB.
- Exactly one terminal action (`ask`, `wait`, `continue`, `advance` or `revisit`), which must come last.
- An anchor may only refer to a `say` already emitted.
- Teaching rationale ("why") goes in `continue.reason` or `ask` metadata for the "Why this step?" panel. Private model reasoning is never shown.

### 8.2 How the model produces actions

**Settled by the probe (14 December): source 2 with strict `json_schema` is the primary path.** Function tools return one call per response, so a 6-action turn would need 6 requests. Schema mode was also the fastest setup for the default model, with the first complete action at 3.18 s against 6.08 s for plain-text JSON. Models also often send a `highlight` before the first `say`, so anchors gain `at: "next"`, which holds the operation until the next sentence starts.

`apps/api/src/teaching/extract.ts` (new) turns a provider stream into `TeachingAction`s. It supports three sources:

1. **Function tools** (documented as allowed). Each tool call (`say`, `draw`, `ask` and so on) is one action, taken at `response.output_item.done`. The tools are grouped in one namespace as the docs require.
2. **JSON array in text** (works today). The model returns `{"actions":[…]}`. A small streaming JSON scanner emits each top-level element of `actions` as soon as its closing brace arrives. No existing code does this: the desktop readers wait for the full arguments (**Code**, `tool-stream.ts:63`, `groq-stream.ts:99`). It uses `text.format: json_schema` strict mode only if the probe confirms that is supported.
3. **Complete reply (v1).** Today's `Reply` is converted by `packages/board/src/convert-v1.ts`: cues become `say` actions, `drawing` and `marks` become `board create` operations anchored to their cue, `board.rows` becomes `arrange`, `question` becomes `ask`, and `verdict` becomes `assess`. Guided practice (`activity()`) uses the same converter.

### 8.3 One streamed turn

**Browser → server**

```http
POST /api/turns            Accept: application/x-ndjson     X-Atlas: classroom
{
  "v": 2, "lesson": "4b1e…", "key": "c0a7… (utteranceId)", "revision": 12, "generation": 7,
  "step": "goal-1", "model": "<selected id>",
  "event": { "kind": "utterance", "text": "Wait, why do both sides need to match?",
             "method": "voice", "during": "speaking" },
  "interrupted": { "turn": "8f1c…", "visibleSeq": 6,
                   "heard": [{ "say": "s1", "complete": true }, { "say": "s2", "ms": 1840, "of": 3600 }],
                   "heardText": "Two rows of eighteen make 36, but the top" },
  "board": { "rev": 41, "selection": ["tiles.edge.top"] },
  "draft": "18 because I divided by two"
}
```

**Server → browser** (one JSON object per line; each line was validated before it was sent)

```json
{"type":"turn","turn":"9d22…","generation":7,"revision":12,"model":{"requested":"<id>"}}
{"type":"phase","phase":"thinking"}
{"type":"action","seq":1,"action":{"kind":"say","id":"s1","text":"Good question. A square has four equal sides, so the top edge and the left edge must be the same length."}}
{"type":"action","seq":2,"action":{"kind":"board","op":"create","layer":"aside","object":{"id":"cmp-top","type":"label","text":"top = 18","style":"hand","near":"tiles.edge.top"},"at":{"say":"s1","t":0.4},"ms":700}}
{"type":"action","seq":3,"action":{"kind":"board","op":"create","layer":"aside","object":{"id":"cmp-left","type":"label","text":"left = 2","style":"hand","near":"tiles.edge.left"},"at":{"say":"s1","t":0.7},"ms":700}}
{"type":"action","seq":4,"action":{"kind":"say","id":"s2","text":"With two rows of eighteen the sides are 18 and 2. That's a long rectangle, not a square."}}
{"type":"action","seq":5,"action":{"kind":"board","op":"highlight","targets":["tiles.edge.top","tiles.edge.left"],"tone":"gold","at":{"say":"s2","t":"start"},"ms":1600}}
{"type":"action","seq":6,"action":{"kind":"ask","id":"q1","text":"So for 36 tiles, how many rows would make both edges the same?","expects":"number","nudge":"Try the 6 × 6 button and compare the edges.","resume":"reask-original"}}
{"type":"done","turn":"9d22…","revision":13,"actions":6,"model":{"requested":"<id>","reported":"<id from provider>"}}
```

**Receipt** (browser → server, after the end of each segment and when interrupted, using `keepalive` fetch):

```json
POST /api/turns/9d22…/receipt
{ "generation": 7, "visibleSeq": 6, "heard": [{"say":"s1","complete":true},{"say":"s2","complete":true}],
  "ended": "completed", "at": 1765700000000 }
```

### 8.4 Ordering, acknowledgement, cancellation, recovery and fallback

| Concern | Rule |
|---|---|
| Ordering | `seq` is consecutive within a turn. The browser applies actions strictly in order. If there's a gap, it waits up to 1 s, then fetches the missing range from `GET /api/turns/:turn/actions?after=n` (from the journal, so the model is never called again). |
| Acknowledgement | Receipts are not needed for flow control, so there are no round trips during playback. The server stores the last receipt on the turn record. The next command also carries `interrupted.heard`. |
| Cancellation | The browser aborts the fetch and sends `POST /api/turns/:turn/cancel {generation}`. The server aborts the upstream request. Any action with an older generation is dropped by the browser and never committed by the server. Reaching the server still uses plan allowance, and the UI says so. |
| Interrupted playback | The turn is stored with `status: "interrupted"`, its heard prefix and `visibleSeq`. Actions after `visibleSeq` are kept as unseen for audit but **never counted as taught or graded**. |
| Lost connection | Reconnecting with the turn ID replays the accepted actions from the journal. If the upstream stream died before `done`, the turn is marked failed and the student sees **Retry** (`key` reused, so a duplicate is still deduplicated). It never regenerates automatically. |
| Invalid action | It is dropped and logged as a counted, content-free validation error. If the turn would end without a terminal action, the server adds a terminal: for supported activities, the rule-based `ask` from `activity()`, **tagged `origin: "rules"` and shown as such**. For open topics, `continue` with "Let me try that again" and **Retry**. Nothing generated is faked. |
| Contradictory verdict | `assess` comes first and is checked against the deterministic baseline from `constraints()` (`session.ts:14`). If it conflicts, the server cancels the upstream request before anything plays and serves the rule-based reply. The current logic in `decide()` (`reducer.ts:51-95`) moves to the server, where it runs on the first action. |
| Fallback to complete turns | Used when the capability flag `actionStream` is false, when the extractor emits nothing within 8 s, or when two invalid actions come in a row. The server then buffers, validates the whole reply with today's `responseSchema` and returns it converted, on the same browser path. |
| Limits | Enforced on the server: action count, bytes and a 65 s timeout (`providers.ts:239`). Exceeding a limit cancels the upstream request and ends the turn at the last valid action, with a terminal added as above. |

### 8.5 Context assembler (replaces string truncation)

`apps/api/src/teaching/prompt.ts` (new) builds the request from typed parts. Each part has a budget and a priority, and lower-priority parts are dropped whole, never cut mid-string:

1. Instructions, the action vocabulary and the list of available widgets
2. Goal, current check and director constraints
3. The interruption receipt and heard text
4. The visible board: object IDs, types, labels, coarse positions and relations (≤2,500 chars, `packages/board/src/describe.ts`)
5. The student's draft, selection and confirmed ink or photo text
6. Recent exchanges, using heard text only
7. Learner memory for this concept and its prerequisites (§10)
8. Source excerpts

The model receives valid JSON. Today, a truncated JSON string can reach the model (`useTeacher.ts:260`).

### 8.6 Teaching director (Priority 3)

`packages/teacher/src/live/director.ts` (new) is pure and unit-tested. It reuses `nextAction` (`policy.ts`) and the desktop `chooseAdaptiveAction` (`apps/desktop/src/main/ai/adaptive-policy.ts:4`).

**Teaching state machine**

```text
  Idle ──start──▶ Presenting ──terminal: ask──▶ Waiting ──utterance / answer / experiment──▶ Assessing
   ▲               │   ▲   │                      │  │                                      │
   │               │   │   └─terminal: continue──▶ Auto-continue (≤2 in a row, then must ask)│
   │               │   └──────────────────────────┘  └─silence: nudge 10 s ▶ hint 30 s ▶ pause 90 s
   │               │ student speaks                                                         │
   │               ▼                                                      correct ▶ Transfer check ▶ Advance
   │           Interrupted ──aside turn──▶ Aside ──Return──▶ Presenting (resume) or Waiting (re-ask)
   │                                                      retry ×2 ▶ Revisit prerequisite or Choice
  Paused ◀── pause · tab hidden · voice stopped · budget reached · plan limit (no model calls while paused)
```

**What the director controls**

| Decision | Rule (initial values, adjustable) |
|---|---|
| Allowed terminal actions | `advance` only after an independent correct answer with an explanation for the goal's evidence. Otherwise it becomes `ask`. `revisit` only to a concept that is an actual prerequisite in the graph. |
| Auto-continue | After a `continue` terminal, the next turn is requested **when playback ends**, unless the student is speaking, typing, drawing or paused. At most 2 consecutive automatic turns, then the next turn must end with `ask`. |
| Smooth continuation (optional, default off) | Request the next turn when the current one is 70% played, to hide latency. This costs one call if the student interrupts. |
| Model call budget | Default 12 calls per goal and 60 per hour. When reached, Atlas pauses with "Continue anyway?" and never continues silently. The server's existing limit of 15 calls per minute still applies. |
| Confusion signals | Two retries, "I don't get it", hint requests or silence after a check lead the director to suggest `simplify`, a different representation, or `revisit`. The model chooses within the suggestion. |
| Respecting pause | No automatic turns, nudges or recognition submissions while paused. |
| Adaptation test | For square roots, the director chooses the next value from evidence (for example 49 after an independent 36, or 64 or 81 for transfer) and passes it as a constraint. So acceptance step 5 is checked by rule, not left to chance. |

---

## 9. Dynamic visualization (Priorities 2 and 4)

### 9.1 Board document

New package `packages/board/`: pure TypeScript, shared by the browser and the API.

```ts
type BoardDocument = {
  version: 1; rev: number;                    // rev increments per applied op
  objects: Record<ObjectId, BoardObject>;     // stable IDs: lowercase slug, unique per goal
  order: ObjectId[];                          // z-order
  layers: { teacher: ObjectId[]; aside: ObjectId[] };  // student ink stays in lesson.ink (unchanged)
  widgets: Record<WidgetId, WidgetState>;     // tiles, plot, earth, orbitalSystem, pendulum, …
  camera: { x: number; y: number; zoom: number };
};
```

**Object types (v1)**

- `shape`: line, arrow, rectangle, ellipse, polyline, polygon or curve, with `style: "hand" | "clean"`
- `text`: Kalam handwriting or the print font
- `math`: KaTeX subset, parsed with `trust: false`, `maxExpand` and `maxSize`, rejected if KaTeX throws
- `tiles`: count, rows and edges, so edges can be addressed as `tiles.edge.top`
- `numberline`, `axes` with `plot` (a restricted expression grammar: `x`, numbers, `+ − × ÷ ^`, `sin cos tan sqrt abs log exp pi`; no `eval`)
- `table` (≤5×5) and `group`

**Coordinates.** A logical 1600 × 900 canvas, letterboxed. Today's legacy ink keeps its own 1000 × 600 mapping (`Ink.tsx:47-51`), and the two are converted in one tested place.

### 9.2 Layers and the "exact board"

- **Teacher**: persistent for the goal.
- **Aside**: temporary, for answering a question. It is cleared on Return unless the student presses **Add to board**.
- **Student**: ink, drafts and selections. Teacher operations cannot reach it, and the validator rejects any target there.
- **Sim**: widget parameters and time.

`visibleSeq` maps to a board `rev`. Checkpoints are saved after each question, interruption and goal change, so the board the student saw can always be rebuilt.

### 9.3 Operations

`create`, `update` (style or text), `move` (to or by), `transform` (scale or rotate), `arrange` (tiles rows, conserving the count), `morph` (equation step, with term mapping so terms slide into their new places), `highlight`, `annotate` (a pointer arrow plus label to a target), `group`, `ungroup`, `remove`, `camera`, `clearLayer(aside)` and `write` (progressive handwriting reveal).

**Validation, in order.** Schema → target IDs exist in the document after the earlier accepted operations → layer allowed → geometry inside the canvas → limits (≤150 objects per goal, ≤40 operations per turn, ≤64 points per polyline, text ≤120 chars, maths ≤200 chars, ≤8 simultaneous animations) → activity rules (for example, `arrange` rows must divide the tile count) → registry (widget type and parameter known).

**Rendering.**

- `apps/web/src/classroom/board/`: an SVG renderer at first, extending today's `FreeDrawing` and `Diagram`.
- roughjs and Kalam give the handwriting look. Lines use a stroke-dash reveal, which is how "handwritten explanations" are drawn.
- Movement uses Web Animations or `motion`.
- `prefers-reduced-motion` shows the end state immediately.
- Every object has an accessible label, and the board offers a text description.
- The desktop Konva `SceneCanvas` (`apps/desktop/src/renderer/SceneCanvas.tsx`) is the upgrade path if SVG becomes slow above about 150 objects.

### 9.4 Keeping drawing in step with speech

- The timeline schedules each `board` and `scene` action at its anchor on the Narrator clock: `say` start time + `t` × duration. Start-and-end anchors are exact.
- Fractional anchors use the audio clock rather than word timing, so their accuracy is about ±150 ms. That is the target to measure.
- With device voices, timing comes from estimated boundaries and is labelled as estimated.
- If synthesis is late, the drawing waits for the audio. The desktop `buffer()` provides this (`audioPlayback.ts:145`). The two never drift apart.

### 9.5 Widget registry (Priority 4)

Each widget has the same parts: a schema, a renderer, an operation handler, a short description for the model, a validator, an accessible description, a reduced-motion version and a 2D fallback.

| Widget | Source to reuse | Milestone |
|---|---|---|
| Tiles and garden (any area up to 144, not just perfect squares, for estimation) | `Board.tsx` `Square` | M3 |
| Equation transformer (line-by-line, term mapping) | KaTeX (installed) and desktop `MathStage` ideas | M3 |
| Function plot and number line | Web `Graph`, desktop `MathStage.tsx` (JSXGraph), `packages/simulation/src/math-model.ts` (data-only expressions) | M3–M5 |
| Geometry construction (points, segments, circles, angles) | JSXGraph via `MathStage` | M5 |
| Physics experiments (pendulum, projectile, incline, collisions) with student-adjustable parameters | `packages/simulation/src/physics-model.ts` (matter-js), run in a Worker | M5 |
| Earth (rotate, revolve, tilt, day and night) | `Earth.tsx` | M3 (actions), M5 (3D) |
| Orbital system: Sun, planets, Moon | `Earth.tsx`, desktop `universe-orbits.ts` (Kepler maths), `universe-visuals.ts`, `Scene3D.tsx` | M5 |
| Science diagram templates, starting with **photosynthesis**: leaf cross-section, chloroplast, stomata, gas and water arrows, sunlight. Each part is a stable ID the teacher can reveal, label, highlight or animate (for example particles flowing in or out). A balanced-equation line uses KaTeX. | New reviewed SVG templates plus the board operations from §9.3. No generated artwork. | M3 (leaf and arrows), M5 (chloroplast and particle flow) |
| Curated 3D models (cell, atom, gears) | desktop `CuratedModel.tsx` with approved GLTF assets only | M5+ |

### 9.6 Example: the moving solar system, and an unsupported request

- `orbitalSystem` loads bodies from a reviewed data file (sizes, distances, orbital and rotation periods, tilt), cited to NASA fact sheets.
- Scale is a parameter, `true | compressed`, always labelled.
- Supported scene operations: `setParam(body, rotate | revolve | trail | label)`, `timeScale`, `focus(body)` and `pause/play`.
- The renderer is three.js and reuses the existing Earth scene. A 2D view from above is the fallback when WebGL fails.

**Acceptance step 6** ("Stop its rotation but keep it orbiting"):

1. The student selects Earth, so its stable ID is in `selection`.
2. The utterance goes to the teacher.
3. The model returns `scene setParam earth rotate=false at s1:start`, then `say` lines explaining the change, then `ask`.
4. The validator checks that `earth` exists and the parameter is allowed.
5. The scene changes exactly when the sentence starts. The receipt confirms it was shown, so the scene and the explanation agree.

**Unsupported request** ("show two black holes merging"):

- The model only sees registry widgets, so an unknown widget type is rejected by the validator.
- The prompt tells the model to say plainly that this simulation is not available yet and to draw a labelled sketch instead.
- If no valid visual survives, the board shows "This visual isn't available yet". No placeholder animation is invented.

---

### 9.7 Visual style system (adopted 14 December)

These ideas are adapted from a video-production guide the user supplied (Claude with HyperFrames, Kokoro and Whisper word timings). We write our own style specifications. We do **not** copy the Lemo-Opuscar style prompts or docs, because the guide says they are CC BY-NC.

| Rule | Implementation | Milestone |
|---|---|---|
| **Visuals follow the voice, word by word** | Run the resident Whisper over each Kokoro sentence while the previous one plays. Board actions anchor to a word (`at: { say, word }`). Estimated timing is labelled as such. | M2–M3 |
| **Everything the narration names appears while it is named** | A teacher rule plus a validator check: every `say` has at least one visual action. Numbers become counters, named parts become callouts, steps get circles and underlines. | Quick upgrade (rule), M3 (actions) |
| **Never a static slide** | Lines draw themselves (write-on). Reveals are layered. A gentle camera push toward the current focus. The current cue is emphasised and earlier ones dimmed. | Quick upgrade |
| **One fixed look** | A board style kit drawn in code: roughjs hand-drawn strokes, the Kalam font, KaTeX equations, a fixed palette and stroke weights. No image generation. | Quick upgrade |
| **Style recipes for teaching** | Marker on paper (maths), line-art cutaway with callouts (science), sketchnote (processes and notes), colour-coded parts, 3D explainer (exploded view, cutaway, camera pushes to the named part) | M3 (maths), M5 (science and 3D) |
| **Readability** | Highlights stay at least 1.5 s, one main subject per frame, a pause before reveals, karaoke captions from word timings | M2–M3 |
| **Writing for the ear** | Short sentences, one idea each, numbers as words in speech | Quick upgrade (teacher rules) |
| **Shared visual kit per goal** | Objects are created once and reused or changed across turns | M3 |
| **Sound design (optional)** | Short effects on visible actions, ducked under the voice, with an off switch and licences checked | Later |
| **Narrated recap video** | HyperFrames renders the actual lesson board with Kokoro narration and word-timed captions, replacing the silent recap | Later |

**Order of work agreed 14 December:**
1. Fix the voice bugs from the audit (V1–V11).
2. Do the quick visual upgrade.
3. Continue with M2.

## 10. Long-term student intelligence (Priority 5)

### 10.1 Records

These reuse `packages/protocol/src/assessment.ts` and `learning.ts`, which the desktop app already uses.

| Record | Fields |
|---|---|
| Concept | Stable `id`, name, aliases, subject, curriculum and version, level, prerequisite concept IDs (several allowed, checked for cycles) |
| Evidence | `id`, concept, lesson, goal, command key, kind (exposure, attempt, explanation, self-correction, transfer, help requested, help delivered), verdict, **assistance level 0–4** (none / nudge / hint / worked step / solution shown), independent, method (voice, typed, ink, photo), misconception IDs, quoted student words (≤200 chars), source (`rules` or `model:<id>`), time |
| Misconception catalogue | `id` (for example `sqrt.halving`, `area-vs-side`, `units.m-vs-m2`), concept, description, detector (rule-based for supported activities, such as `checkMath` returning `halved`), repair strategies |
| Learner misconception | Catalogue ID, status (suspected, confirmed, resolving, resolved), evidence IDs, first and last seen |
| Mastery | Concept, **level**, last evidence, next review date, history |
| Correction | What the student changed in their own record and why. Stored as an event, never as a silent edit. |

### 10.2 Mastery levels, explainable and inspectable

`unseen → introduced → practising (correct with help) → independent (correct without help, with an explanation) → transferred (independent on a new problem) → retained (independent again after 3 or more days)`.

- A level rises only on evidence. Wrong answers after mastery lower it one step, and the next review is brought forward.
- **Revision schedule:** 1, 3, 7, 21 and 60 days after `independent` or above. The interval is halved after a failure. A simplified spaced-repetition rule is easier to explain than a fitted model.
- The roadmap planner gets the concepts that are due for review, their active misconceptions and the reasons for both. The reason stays visible on the roadmap, for example: "Yesterday you halved 36. Today we'll compare edges first."

### 10.3 Student control

A **My learning** panel in Settings and Review shows concepts, levels, misconceptions and the attempts behind them. The student can mark "This was graded wrongly" (a correction event, which recomputes the level), delete a piece of evidence, or clear everything. The memory text sent to the model is built from these records only, so deleting a record removes it from future prompts.

---

## 11. Database and storage architecture

### 11.1 Personal and guest (IndexedDB)

The existing library database (`atlas-classroom.v1[.owner]`) is kept exactly as it is and still written, so old readers and rollback keep working. A **separate** database `atlas-learning.v2[.owner]` holds:

| Store | Key | Written when |
|---|---|---|
| `sessions` | lesson + goal | Start, end, generation change |
| `events` | session + seq | Each accepted command, each batch of actions (250 ms debounce), receipts, interruptions |
| `checkpoints` | session + board rev | After a question, interruption or goal change. The last 20 per goal are kept. |
| `concepts`, `edges` | concept ID | Syllabus edits. Migrated from `prefs.syllabus`, keeping its UUIDs. |
| `evidence`, `misconceptions`, `mastery`, `corrections` | IDs | On commit or correction |

- The opt-in rule is unchanged: nothing is written until the student chooses to save.
- Unsaved sessions stay in memory, with the existing warning.
- The 40-lesson and 100-turn limits on the snapshot stay. Long histories live in `events`.

### 11.2 Hosted (PostgreSQL)

- Add `apps/api/migrations/` with numbered SQL files and a `schema_version` check at start-up. `schema.sql` becomes `001_baseline.sql`.
- All new tables live in the `atlas` schema with row-level security on.
- Student content is encrypted with the existing AES-256-GCM helper.

| Table | Purpose and constraints |
|---|---|
| `class_sessions` | `(owner, lesson)` primary key, `revision`, `generation`, `status`. **One outstanding turn**, enforced with `SELECT … FOR UPDATE` and a revision check. This replaces the in-memory `turnQueue`. |
| `commands` | `unique(owner, lesson, key)`, fingerprint, status, result reference. Gives deduplication across restarts and server instances. |
| `turns` | ID, generation, requested and reported model, status (`streaming`, `done`, `interrupted`, `failed`, `cancelled`), receipt |
| `turn_actions` | `(turn, seq)` unique, encrypted payload. Used by the replay route. |
| `checkpoints` | `(owner, lesson, goal, rev)` |
| `concepts`, `concept_edges`, `evidence`, `misconception_instances`, `mastery`, `corrections` | As in §10. Deleting an owner cascades to all of them. |
| `usage_daily` | Model calls and speech minutes per owner per day, for the caps |

Lesson snapshots (`atlas.lessons`) continue alongside these tables during migration.

---

## 12. File-by-file implementation strategy

Paths are relative to `living-canvas`. **New** = create, **Mod** = modify, **Reuse** = import or adapt existing desktop or package code.

### Shared packages

| File | Action | Change |
|---|---|---|
| `packages/protocol/src/teaching-actions.ts` | New | Action union, stream envelope, receipt, limits, v2 command |
| `packages/protocol/src/board.ts` | New | Board document, objects, operations, anchors |
| `packages/protocol/src/learner.ts` | New | Concept, evidence, misconception, mastery and correction schemas (reusing `assessment.ts` and `learning.ts`) |
| `packages/protocol/src/live-classroom.ts` | Mod | Event kind `utterance`, `utteranceId`; Frame gains `boardRev` and the last receipt; tutor `version: 3` with an exact v2 → v3 upgrade function. v2 records stay readable. |
| `packages/protocol/src/classroom.ts` | Mod | Voice conversation preferences (mode, sensitivity, headphones, language). `Account` gains capability flags `actionStream` and `voiceConversation`. |
| `packages/board/src/{document,validate,describe,anchors,convert-v1}.ts` | New | Apply operations, semantic validation, text description for the model, tile-edge anchors, v1 reply → actions |
| `packages/teacher/src/live/director.ts` | New | Allowed moves, auto-continue, silence policy, budgets. Reuses `policy.ts` and desktop `adaptive-policy.ts`. |
| `packages/teacher/src/live/intent.ts` | New | Local control intents and question detection (moved from `LiveClassroom.tsx:229`) |
| `packages/teacher/src/live/misconceptions.ts` | New | Catalogue and rule-based detectors, starting from the `checkMath` results |
| `packages/teacher/src/live/reducer.ts` | Mod | Commit turns built from actions, store receipts, aside as a board layer, interrupted turns |
| `packages/teacher/src/live/activities.ts` | Mod | Activities produce board and scene operations. Earth uses `scene setParam`. Tiles accept any area. |

### API

| File | Action | Change |
|---|---|---|
| `apps/api/src/teaching/coordinator.ts` | New | Turn lifecycle, generations, cancellation, receipts, limits, fallback |
| `apps/api/src/teaching/extract.ts` | New | Streaming action extractor (tools, JSON array, v1) |
| `apps/api/src/teaching/prompt.ts` | New | Context assembler with budgets. The instructions move here from `session.ts`. |
| `apps/api/src/teaching/store.ts` | New | `TurnStore` interface: memory version (personal) and Postgres version (hosted) |
| `apps/api/src/teaching/session.ts` | Mod | `turnQueue` sits behind `TurnStore`. Replay reads the journal. |
| `apps/api/src/teaching/stream.ts` | Mod | Forwards validated actions. Comment and rule updated. |
| `apps/api/src/providers.ts` | Mod | Split out `streamResponse()` (an async iterator of text deltas and completed tool items). Optional tool and schema settings behind probe flags. |
| `apps/api/src/local-auth.ts`, `apps/api/src/app.ts` | Mod | Register `POST /api/turns`, `/api/turns/:id/{receipt,cancel,actions}` and capability flags. `/api/ai` stays for planning, reading and v1 turns. |
| `apps/api/src/local-speech.ts` | Mod | `POST /transcribe-pcm` (raw PCM, larger body limit, rate limit sized for conversation) and a cancel route |
| `apps/api/src/teaching/recognition.ts` | Mod | Resident recognizer (Option A or B), audio context from duration, 8 threads, newest-wins queue, `whisper-cli` fallback |
| `resources/voice/whisper-worker.cjs` | New (Option B) | sherpa `OfflineRecognizer` and `Vad` in a child process, mirroring `kokoro-worker.cjs` |
| `resources/models/manifest.json` | Mod | Pin `whisper-server.exe` (and any VAD model) by size and SHA-256 before extraction |
| `apps/api/src/kokoro.ts` | Mod | Abort all queued jobs for a tab on barge-in. Sentence-sized requests. |
| `apps/api/migrations/*.sql`, `apps/api/src/repository.ts` | New / Mod | §11.2 tables and repository methods |

### Web

| File | Action | Change |
|---|---|---|
| `apps/web/src/classroom/voice/VoiceSession.ts` | New (Reuse) | Mic, AudioWorklet, VAD (desktop `LocalSpeechPipeline`), state machine, barge-in, echo guard |
| `apps/web/src/classroom/voice/capture-worklet.ts` | New | 16 kHz framing (replaces the deprecated `ScriptProcessorNode` used by desktop `useVoice.ts`) |
| `apps/web/src/classroom/voice/useVoiceConversation.ts`, `VoiceBar.tsx` | New | Hook and UI: Start, Mute, Stop, ring, transcript chip, headphones tip, echo check |
| `apps/web/src/classroom/audio/Narrator.ts` | New (Reuse) | Adapted desktop `audioPlayback.ts` with a persistent context and ducking |
| `apps/web/src/classroom/live/timeline.ts` | New (Reuse) | Action scheduler, anchors, receipts. Ideas from `packages/scene/src/visual-schedule.ts` and `useLessonPlayback.ts`. |
| `apps/web/src/classroom/live/useTeacher.ts` | Mod (major) | Consume the action stream, generations, interruption, director hooks, receipts. Keep the v1 path behind a flag. |
| `apps/web/src/classroom/live/LiveClassroom.tsx` | Mod | Mount `VoiceBar`. "Keep teaching" becomes optional. Remove the mic reset on state changes (`:123-125`). |
| `apps/web/src/classroom/live/Board.tsx` | Mod | Becomes a host. It renders the board document and keeps `Square`, `Graph` and `Globe` as widgets. |
| `apps/web/src/classroom/board/*` | New | `SvgBoard.tsx`, object renderers (shape, text, math, tiles, plot, number line), `animate.ts`, `selection.ts` |
| `apps/web/src/classroom/live/Mic.tsx` | Keep | Push-to-talk stays as a fallback and for browsers without AudioWorklet |
| `apps/web/src/classroom/live/Activity.tsx` | Mod | New states: Listening (hands-free), Hearing you, Interrupted, Estimated timing |
| `apps/web/src/classroom/Earth.tsx`, `scenes/OrbitalSystem.tsx` | Mod / New | Accept scene operations, expose selectable objects, solar system |
| `apps/web/src/classroom/store.ts` | Mod | IndexedDB v2 stores and migration. Stream reader for `action` lines. `speak()` delegates to the Narrator. |
| `apps/web/src/classroom/memory/MemoryPanel.tsx` | New | Inspect, correct and clear |
| `apps/web/src/classroom/main.tsx` | Mod | Planning uses learner records for due reviews and misconceptions instead of a summary string |

### Desktop and packages reused rather than rewritten

`apps/desktop/src/renderer/{localSpeech,audioPlayback,audioEncoding}.ts`, `visuals/{MathStage,Scene3D,VisualStage,visual-adapters,CuratedModel}.tsx`, `universe/{universe-orbits,universe-visuals}.ts`, `SceneCanvas.tsx` (upgrade path), `packages/scene/*`, `packages/simulation/{math-model,physics-model,model-runtime}.ts`, `packages/teacher/{assessment,intent-policy,learner-safety,tool-schema}.ts`, `apps/desktop/src/main/ai/adaptive-policy.ts`.

The QuickJS source-execution path (`packages/simulation/src/index.ts`) stays **disabled for model output**. Only declarative models are used.

---

## 13. Libraries and services

| Need | Choice | Status |
|---|---|---|
| Maths typesetting | KaTeX 0.19 | Installed, used by desktop only |
| Interactive graphs and geometry | JSXGraph 1.14 | Installed, used by desktop only |
| Handwritten look | roughjs 4.6 and the Kalam font | Installed |
| Animation | Web Animations API, `motion` 14 | Installed |
| Physics | matter-js 0.20 | Installed |
| 3D | three 0.186 | Installed and used |
| Large boards (if needed) | Konva and react-konva | Installed |
| Local recognition and VAD | whisper.cpp 1.8.2 (`whisper-server.exe` in the pinned archive) and/or `sherpa-onnx-node` 1.13.8 (`OfflineRecognizer`, `Vad` present). **Stay on 1.13.x** until Kokoro is retested on 2.x. | Installed or downloaded. Not yet extracted or wired. |
| Browser VAD (optional upgrade) | `@ricky0123/vad-web` 0.0.31 (ISC, Silero v5) or sherpa-onnx WASM VAD | **New dependency.** Add only if the energy VAD misses the false-interruption target. |
| Streaming JSON extraction | Small in-house scanner (about 150 lines with tests) | New code, no dependency |
| Server-to-browser stream | Existing NDJSON over `fetch` | Exists |
| Database | PostgreSQL via `pg`, PGlite in tests | Installed |
| Monitoring (hosted) | Structured logs without content, `/health` and `/ready`, and an optional error tracker on a free tier | New, M7 |

No new paid service is needed for M0–M6 in personal mode.

---

## 14. Milestones

Effort is in **focused developer-days for one developer working with an AI assistant**. These are estimates (**Target**) and include tests. Each milestone sits behind a feature flag and has a rollback (§16.4).

| Milestone | Scope | Effort | Exit criteria |
|---|---|---|---|
| **M0 · Foundations** | Put the source under version control (you review the staging list first; no secrets, `private/`, models or builds). Quarantine or fix the launcher test. Add timing marks for each target in §15. Measure baselines. With your authorization, run a **capability probe** on your account (function tools namespace, `json_schema`, reasoning effort, time to first token per listed model). Choose recognizer Option A or B with measurements. Add feature flags. | 3–5 | A clean checkout builds. The baseline numbers and probe results are recorded in a doc. |
| **M1 · Interrupt and resume (smallest end-to-end)** | §14.1 | 10–15 | Acceptance steps 1–4 pass (§15.3) |
| **M2 · Streamed teaching actions** | Action protocol, extractor, coordinator, validation, `/api/turns`, receipts, cancel, replay, fallback, verdict-first rule | 8–12 | First audio before the turn finishes generating. All §15.4 transport tests pass. |
| **M3 · Board document and generated visuals** | `packages/board`, operations, layers, SVG renderer with handwriting style, tiles for any area, equation transformer, plot, Earth scene operations, checkpoints | 12–18 | Acceptance steps 5–6. Board identical after reload. |
| **M4 · Autonomous director** | Director, auto-continue, silence policy, budgets, prerequisite revisit, misconception catalogue v1 | 6–10 | "Keep teaching" unused in a 10-minute lesson. Zero calls during silence. Caps respected. |
| **M5 · Visualization engine** | JSXGraph geometry, physics widgets in a Worker, orbital system 3D with 2D fallback, curated models, honest unsupported fallback | 15–25 | Each widget passes accuracy, accessibility and reduced-motion tests |
| **M6 · Learner intelligence** | IndexedDB v2, evidence, mastery, revision, My learning panel, planning integration, Hindi and Hinglish recognition evaluation | 10–15 | The "tomorrow" test (§15.3, T-R) passes |
| **M7 · Hosted production** | OpenAI interest form (**start in M0**), Linux build, migrations, Postgres `TurnStore`, browser recognition, CSP and security headers, staging, monitoring, backups, rollback drill, consent and age flow | 20–30, **plus OpenAI review time (unknown)** | Two eligible test users finish lessons on HTTPS staging. Restore and rollback rehearsed. |

**Total: about 84–130 focused days.** M2 and M3 can overlap once the action schema is fixed.

### 14.1 The smallest end-to-end milestone (M1)

**Goal.** Prove that a student can interrupt Atlas by voice, get a new visual explanation and resume the same lesson, all on **today's complete-turn protocol**.

**In scope**

1. **Start voice conversation**, Mute, Stop and Type instead. Personal mode, Chrome or Edge on Windows.
2. `VoiceSession`: AudioWorklet, desktop energy VAD, endpointing as in §7.5, echo guard, the echo check at start.
3. Resident recognizer with a duration-based audio context, plus `/transcribe-pcm`.
4. `Narrator` with ducking and exact offsets. Kokoro one sentence at a time.
5. `timeline.ts` plays converted v1 replies, revealing each shape or mark at its cue on the audio clock. Receipts record heard text and the revealed cue.
6. Interruption: duck, confirm, stop, then the utterance goes out as an `ask` (aside) through the existing `/api/ai` turn, with `interrupted.heardText` and the visible marks in context. The aside drawing goes on the temporary layer. **Return** restores the board and draft and repeats the open question. The rest of the explanation can be replayed locally.
7. Hands-free answers: after `ask`, the next final transcript is sent as `answer` with `key = utteranceId`.
8. Timing log (content-free) and a developer overlay.

**Out of scope for M1:** streamed actions, the board document, the director, the learner model and hosted voice.

**Why this is the smallest proof.** It needs no protocol change on the server beyond a larger context field and the recognition route. Every new browser part (voice, narrator, timeline, receipts) is reused by M2–M4. And it tests the riskiest physical problem, echo and barge-in on real laptop speakers, before anything is built on top of it.

---

## 15. Testing and acceptance

### 15.1 Measurable targets

All personal mode, Windows laptop, Chrome or Edge. Each one is measured from timing marks and reported as p50 and p95. **These are targets, not results.**

| ID | Metric | How measured | Target | Current baseline |
|---|---|---|---|---|
| T1 | Speech onset → teacher audio ducked | VAD onset mark → gain ramp complete | ≤150 ms p95 (headphones), ≤250 ms (speakers) | None. Barge-in doesn't exist. |
| T2 | Speech onset → narration stopped and visuals frozen | Onset → `stop()` resolved and timeline frozen | ≤300 ms p95 | None |
| T3 | False interruptions | Teacher stopped with no student speech, in scripted sessions | ≤1 per 10 min of teacher speech (speakers, quiet room), ≤1 per 30 min (headphones) | Unverified |
| T4 | Missed interruptions | Deliberate ≥2-word interruptions not detected | ≤5% | — |
| T5 | End of speech → final transcript | Last voiced frame → transcript event | ≤1.0 s p50, ≤1.6 s p95 | About 3.5–4.5 s (1.4 s silence rule plus 2.0–2.6 s Measured recognizer) |
| T6 | End of student speech → first teacher audio | Last voiced frame → first `playing` | M1: report only. M2: ≤3.0 s p50, ≤5.0 s p95. | **At risk.** Probe: first complete action takes 2.1–3.2 s depending on model and format, one sample each. With about 1.0 s for the endpoint and transcription, that's roughly 3.5–4.5 s before Kokoro starts. Re-baseline after M0 collects 20 or more samples. |
| T7 | First meaningful drawing | First visual operation applied after the command | ≤1.0 s after its anchor sentence starts. ≤4 s p50 from end of speech (M2). | Unverified |
| T8 | Speech–drawing sync | Operation start − anchor time on the audio clock | ±150 ms p95 (measured clock). Device voices ±500 ms, labelled estimated. | `timeupdate` is coarse (about 250 ms) |
| T9 | Lost work | Strokes, drafts, selections or the pending question missing after 50 scripted interruptions, 10 reloads and 5 server restarts | **0** | Unverified |
| T10 | Duplicate effects | Second graded attempt, or a second provider call from replay or reconnect | **0** | Deduplication exists in memory (Code) |
| T11 | Model calls when idle | Calls during pause or silence | **0**. ≤2 automatic turns in a row. Caps respected. | — |
| T12 | Resume fidelity | Board and draft after Return, compared deeply with the state before the interruption | Equal in 100% of cases | Reported for typed Quick Ask |

### 15.2 Automated tests

| Layer | New tests |
|---|---|
| Unit (vitest) | Action schema and limits. Extractor fed byte-by-byte, with chunks split mid-string, mid-escape and mid-number. Board operation validation (unknown IDs, wrong layer, tile conservation, geometry limits). Board description stays under budget. v1 converter equivalence on all existing reply fixtures. Director state transitions and caps. Intent classifier (control, question, answer and Hinglish forms later). Echo text guard. Misconception detectors. Mastery transitions and schedule. v2 → v3 tutor upgrade. IndexedDB migration with a v1 fixture. |
| API (`node --test`) | Streamed turn against a fake upstream SSE. Cancel mid-stream (late actions dropped and not committed). Conflicting `assess` triggers the rule-based reply before any action is sent. Invalid action dropped and a terminal added (`origin: rules`). Replay after disconnect makes no upstream call. Duplicate key returns the earlier turn. Two owners isolated. Postgres `TurnStore` on PGlite with two simulated server instances. Recognition route queue and cancellation. |
| Browser (Playwright) | Chrome's **fake microphone** (`--use-fake-device-for-media-stream --use-file-for-fake-audio-capture=<wav>`) plays the acceptance utterances. A fake Kokoro returns timed tones. A fake provider streams scripted actions. Assertions on board state, receipts, ducking events, mic release and no duplicate requests. |
| Hardware (manual, scripted) | Laptop speakers and headphones. Quiet room and a fan or TV at about 50 dB. 10 minutes of teacher speech each, counting T3 and T4. Results recorded per device. |
| Live account (opt-in, your authorization) | `scripts/eval-live.mjs` style runs on non-sensitive topics, kept separate from mock results. The redacted timeline is stored, never raw audio or student text. |

### 15.3 Acceptance scenarios, from the handoff

| Step | Scenario | Pass condition | Milestone |
|---|---|---|---|
| A1 | Atlas asks √36. Student says "18". | Atlas asks about the method. No grade is recorded. | M1 |
| A2 | "I divided by two" | Halving recognized (`checkMath` returns `halved`). Board shows 2 × 18 with the edges compared. | M1 (v1 replies), M3 (operations) |
| A3 | Interrupt mid-sentence with "Wait, why do both sides need to match?" | Stopped within 300 ms. The aside uses the board as seen (receipt checked). Draft and ink are unchanged. | **M1** |
| A4 | Return. Atlas rearranges to 6 × 6 and asks. Student explains aloud with no button press. | Hands-free answer graded once | **M1** |
| A5 | The next example comes from the evidence (49, then 64 or 81), plus an unexpected question | The director constraint shows in the turn. The board follows the new number. | M3–M4 |
| A6 | Earth: select the planet and say "Stop its rotation but keep it orbiting" | The scene operation applies at its sentence. Scene state equals the narration claim (checked from the action log). | M3 |
| A7 | "Teach me photosynthesis" (an open topic with no built-in rules). The student interrupts with "wait, where does the oxygen come from?" | Atlas builds the leaf diagram while it talks, stops within 300 ms, highlights the water arrow on **the same** diagram rather than redrawing, then returns to its open question. A later lesson starts from any misconception recorded here, such as mixing up respiration and photosynthesis. | M1 (interrupt), M3 (diagram operations), M6 (memory) |
| T-R | The "tomorrow" test: 4 unrelated lessons in between, then a new square-roots roadmap | The roadmap starts from the right review and cites its evidence. Deleting that evidence changes the plan. | M6 |

### 15.4 Transport and failure checklist (M2)

- Cancel before the first action, cancel mid-action, and cancel after `done`.
- Two actions arriving out of order.
- A repeated command key.
- Expired plan, quota reached, and a revoked plan permission.
- Disconnect in the middle of a sentence.
- Server restart (personal: the turn is marked failed and offered for Retry; hosted: the turn is recovered from the journal).
- Throughout all of these: only one voice, one drawing set and one evidence record survive.

---

## 16. Deployment strategy

### 16.1 Three lanes

| Lane | What ships | Gate |
|---|---|---|
| A · Public sample | `build:site` static output, labelled guided practice | Exists. Republish after M1 with voice off. |
| B · Personal app | `build:classroom` plus `start:personal` on the learner's PC, with continuous voice | Each milestone's exit tests, then your own use. Optional open-source release, since the self-serve plan flow covers open-source local apps (**Docs**). |
| C · Hosted classroom | `start:classroom`, Postgres and private files | **OpenAI approval for remotely hosted plan usage** (§5.1). Until then, Lane C runs only as a private staging site without plan-backed teaching. |

### 16.2 Hosted infrastructure (M7, starting proposal)

- One Fastify service, so the site and API share an origin.
- A managed Postgres database and private object storage (the existing Supabase support), with separate projects for staging and production.
- Migrations run by a dedicated role before the service starts.
- Readiness checks for the database and schema version.
- A single instance first, then a second one once the Postgres `TurnStore` and cancellation across instances (database flag or `LISTEN/NOTIFY`) pass the two-instance test.
- Build and test on Linux in CI. Move the Windows-only sherpa package so it's only required on the personal and desktop paths.

### 16.3 Security and privacy checklist

- Add a Content-Security-Policy (`default-src 'self'`, no inline scripts, `connect-src` limited to self and the loopback helper in personal mode), HSTS and `Permissions-Policy: microphone=(self)` only when hosted voice is enabled.
- Rate limits per account as well as per IP. Limits on body size per route.
- Audio is never stored. Transcripts are stored only as part of the lesson the student chose to save. Logs contain timings and counters, not content.
- Tokens stay on the server, in memory for personal mode and encrypted for hosted mode, as today. Refreshes are serialized (`local-auth.ts:144` already does this).
- Data rights: export, delete per lesson, delete learner records, delete the account. The deletion test covers private files.
- **Minors.** OpenAI's Terms require users to be at least 13, with guardian permission under 18. If you serve students in India, the DPDP Act's verifiable parental consent for children also needs review (**Unverified**; get legal advice before a school pilot). Add an age and guardian step before plan connection. A line exists today at `main.tsx:810`.

### 16.4 Rollback

| Change | Rollback |
|---|---|
| Continuous voice (`voice.conversation`) | Flag off restores push-to-talk `Mic.tsx` (kept unchanged) |
| Streamed actions (`actions.stream`) | Flag off restores the complete-turn protocol. The converter keeps one browser path. |
| Board v2 (`board.v2`) | Flag off restores the v1 renderers. The v1 reply is kept inside each turn record. |
| Director (`director.auto`) | Flag off brings back the manual "Keep teaching" |
| Learner v2 (`learner.v2`) | The v1 library is still written. Planning falls back to the `progress()` summary. |
| Hosted release | Redeploy the previous artifact. Migrations only add, so the old reader still works. A server flag can disable new live sessions. |

Every milestone is tagged in git, which is why the source must be committed in M0.

---

## 17. Costs (assumptions, to be confirmed at the time of purchase)

| Item | Personal | Hosted pilot |
|---|---|---|
| AI teaching | The learner's ChatGPT plan (Go, Plus, Pro or Business). Continuous voice means more turns, so the director's caps and the per-app cap in ChatGPT settings matter. | Same, once OpenAI approves. No developer cost is described in the docs. |
| Listening and narration | $0. Local CPU. | $0 with in-browser recognition and device voices. Paid streaming recognition costs about $0.22–1.00 per hour of student speech (ElevenLabs, AssemblyAI, Deepgram, Azure list prices, §7.8), or ₹0.49 per minute with Sarvam. Only the minutes the student actually speaks are sent, because the VAD in the browser cuts silence out. |
| Hosting | $0 | Assumption: a small container at about $5–25 per month, managed Postgres at about $0–25 per month, a domain at about $10–15 per year. **Unverified. Check current pricing.** |
| Optional OpenAI realtime voice (developer key) | Off | `gpt-realtime-2.1-mini` audio $10 per 1M input tokens and $20 per 1M output. `gpt-realtime-2.1` $32 / $64 (**Docs**). Measure the cost per minute in a pilot before offering it. |
| Your time | Section 14: about 84–130 focused days | — |

---

## 18. Technical risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Atlas hears itself on laptop speakers (false interruptions) | High | High | Echo cancellation, higher threshold while speaking, text echo guard, echo check, headphones mode. Measure T3 in M1 before building on top. Silero upgrade. |
| OpenAI does not approve hosted plan usage, or delays it | Medium | High (Lane C) | Apply in M0. Personal app as the primary product. Optional open-source release. An explicit, opt-in paid developer-key mode only if you decide. |
| Model time to first token makes conversation feel slow | Medium | High | Streamed actions (first sentence early), probe models in M0, recommend a fast model for teaching turns, show real activity states (never fake filler speech) |
| Function tools or structured outputs behave differently on plan tokens | Medium | Medium | The extractor supports three sources. The probe runs before commitment. |
| Accuracy loss from reduced audio context | Medium | Medium | Context chosen from duration. Word error rate test on recorded speech from students and you. Full context for long utterances. |
| Model emits invalid or overlapping drawings | High | Medium | Server validation, limits, layout anchors (`near`, tile edges) instead of raw coordinates where possible, drop and log |
| Narration says one thing while the scene shows another | Medium | High | Scene operations anchored before the sentence that refers to them. Checks against the action log. Verdict-first rule for grading. |
| Too many plan-allowance calls in hands-free mode | Medium | Medium | Director caps, zero idle calls, local control intents, visible per-session count |
| Refactoring `useTeacher` and `LiveClassroom` breaks the working pilot | Medium | High | Feature flags, v1 path kept, existing 12 browser tests rerun on each change, source committed first |
| Old saved lessons stop opening | Low | High | Upgrade function with a v1/v2 fixture test. The v1 store stays written. |
| Upgrading `sherpa-onnx-node` to 2.x breaks Kokoro phonemisation (espeak-ng removed) | Medium if upgraded | High | Pin 1.13.x. Run the Kokoro tests before any upgrade. |
| Echo cancellation differs in Edge and Safari | Medium | Medium | Check `getSettings()` at run time. Default to headphones mode when the echo check fails. Personal v1 supports Chrome and Edge on Windows only. |
| Minors and consent compliance | Medium | High | Age and guardian flow. Legal review before school use. Minimal data. Deletion. |
| One developer, a large scope | High | Medium | M1 to M4 deliver the core value. M5 and M7 can be cut back without breaking the core. |

---

## 19. Decisions

### Answered on 14 December 2026

| Question | Decision | Effect on the plan |
|---|---|---|
| Capability probe on your ChatGPT plan | **Approved** | Runs in M0. It needs one sign-in from you, because the running server keeps tokens in memory only and they are never read from outside. |
| Hardware | **Laptop and desktop PC speakers.** Headphones are not assumed. | Speakers mode is the default. The echo check, raised threshold while Atlas speaks, text echo guard and soft barge-in (duck, then confirm) are all part of M1, not later. T3 (false interruptions on speakers) is the main M1 exit metric. A headphones toggle stays available. |
| Language | **English first.** Other languages later through Gnani and other providers, using your own keys. | v1 voice is English-only. The M6 language work starts with a Gnani speech-to-text adapter (it has a `codemix` mode, price not public) alongside the existing Gnani narration, and local models become a fallback to evaluate. |
| Paid voice or recognition | **Deferred.** Prototype first. | Every paid option stays off. M1–M4 use only local Whisper, Kokoro and your ChatGPT plan. |
| Priority | **Get the prototype working first.** | M0 is trimmed to what M1 needs (snapshot, flags, timing marks, probe). Hosted work (M7) waits. |

### Still open

1. **Local version control.** May I save a snapshot of the current source with git **on this computer only**, after you review the file list? Nothing is pushed to GitHub or anywhere else.
2. **Recognizer route.** `whisper-server` (no new download) or sherpa-onnx (new model download, needed for streaming later). I'll measure both in M0 before recommending one.
3. **Hosted access.** Should I draft the OpenAI interest-form answers? Deferred until the prototype works.

---

## Appendix A · Mapping from your priority list

| Your priority | Sections | Milestones |
|---|---|---|
| 1 Continuous two-way voice | §7 | M1 (core), M6 (languages), M7 (hosted) |
| 2 Real-time visualization generation | §8.1–8.5, §9 | M2, M3 |
| 3 Autonomous teaching intelligence | §8.6 | M4 |
| 4 Advanced visualization engine | §9.5–9.6 | M5 |
| 5 Long-term student intelligence | §10, §11 | M6 |
| 6 Production deployment | §5, §11.2, §16, §17 | M7 |
