# Canvas Atlas | Codebase bug audit

14 December 2026 · Branch `live-classroom-prototype` at `b1d2434` · **Read-only review. No code was changed.**

> **Status, end of 14 December.** Fixed with regression tests:
> - **Voice:** V1–V5, V7–V14, V16–V18, plus T1 and T2.
> - **Grading:** G1–G6.
> - **Lost work and lockout:** S1, S2, S5, S6 (the save timer half), S7, A1 and A7.
> - **Teaching loop:** L1, L2 and L4.
>
> Still open:
> - **Voice:** V6, V15, V19 and V20.
> - **Teaching loop:** L3, L5 and L6.
> - **App shell and storage:** S3, S4, S6 (re-rendering 25 times a second), and S8–S19.
> - **API and security:** A2–A6 and A8–A13.
> - **Tooling:** T3 and T5.
>
> The findings below are left as written, as the record of what was found.

## How this was done

- **Scope.** The web product: `apps/web` (classroom), `apps/api` (personal and hosted server, speech helper), `packages/protocol`, `packages/teacher/src/live`, `packages/voice`. The Electron desktop app was only covered by its test suite.
- **Method.** Four independent reviewers each read one area in full: the live teaching loop, the API and security, the voice pipeline, and the app shell with storage. They ran small scripts against the real functions to confirm behaviour. Their findings were then spot-checked: the grading, sample-matching, `beforeunload`/error-boundary and sign-in lockout claims were reproduced or re-read independently. I also ran the repository checks myself.
- **Labels.** **Verified** means reproduced with a script or a test, or confirmed by reading the whole code path. **Likely** means the code clearly allows it but it wasn't run. **Speculative** means it depends on the environment.
- **Origin.** "(new)" marks code added on 14 December for continuous voice. Everything else predates it.

## Current workflow, and where it breaks

1. **Landing and sign-in.** `/teach/` loads capabilities. A signed-out visitor sees the sign-in page or "Try a sample lesson". Signing in leaves the page through an OAuth redirect. **Breaks:** unsaved tab-only work is lost on that redirect (S2). In personal mode the lesson library also switches to a per-account store, so earlier lessons seem to vanish (S4). A stale registration cookie can lock personal sign-in into errors (A1).
2. **Topic → roadmap.** Signed in with plan access, the AI writes 3–5 goals. Without it, regular expressions pick a guided or prepared sample. **Breaks:** many questions open the wrong sample, e.g. "how plants use sun and water" opens Earth (S5). Planning context is cut by character count, which can produce invalid JSON (S13). The 40-lesson cap is only checked after planning has used the allowance (S12).
3. **Lesson.**
   - Each turn sends the frame and context, then the server queues it by revision. A model reply is validated, then `decide()` overrides it with the local maths rules. The browser narrates up to 4 cues and reveals drawings cue by cue.
   - Quick Ask opens a temporary board.
   - **Breaks:**
     - Grading marks right answers wrong and never marks some wrong answers wrong (G1–G5).
     - Cancelling a request can leave the browser one revision behind the server, so every later turn fails with 409 (L1).
4. **Voice (new).** Start voice conversation → microphone → voice detector → local Whisper → routing to answer, question or control phrase. **Breaks:**
   - The microphone can stay on after Stop during start-up (V1).
   - Real speech that reuses Atlas's words is thrown away as echo (V2).
   - Fillers become graded answers (V3).
   - Speech gets trapped in the focused text box (V9).
   - Voice stops at every goal change (V10).
5. **Save and review.**
   - Saving is tab-only until the student opts in. Opting in writes an IndexedDB snapshot (personal) or posts the whole library to the server (hosted).
   - **Breaks:**
     - A schema change can lock the entire library (S1).
     - Autosave never fires during Earth animation (S6).
     - The save on tab close is unreliable (S7).
     - Hosted saves hit the 6 MB limit once lessons contain photos (S8).

## Repository health (measured by me today)

| Check | Result |
|---|---|
| Type check (`tsc --noEmit`) | Pass |
| Unit tests | 923 / 924. The failure is environmental (T3). |
| API tests | 14 / 14 |
| Classroom browser tests (12) and voice browser tests (2) | All pass, with the right browser (T2, T4) |
| `npm run lint` | **23,521 errors**, almost all from build output and the demo folder (T1). Real source: 1 error. |

---

## Findings

### G · Grading (pre-existing; decides what students are told and what is recorded)

| ID | Severity | Problem | Where | Evidence |
|---|---|---|---|---|
| G1 | **High** | After two wrong attempts, a **correct** answer is graded wrong and stored as incorrect. √36: "7", "5", then "6" gives `retry`/`choice` and `correct:false`. The policy offers a choice before checking the evidence. Same for the garden "7 m". | `activities.ts:494-532`, `policy.ts:10`, `reducer.ts:84` | Verified |
| G2 | **High** | Wrong answers outside the local grammar are never marked wrong, even when the model says `retry`. Examples: "7 because 7 x 7 = 49" and "8 m because 8 x 8 = 64" both come back `unclear`, as does √50 "6 and 7". The student loops on "Walk me through your method" and never gets a repair. | `activities.ts:237-239, 298-300`, `reducer.ts:81-86` | Verified |
| G3 | Medium | Correct explained answers are rejected as `unclear`: "6 multiplied by itself is 36", "36 = 6 x 6 so each side is 6", "5 because 5 + 3 = 8" (a bare "5" passes), and parabola "no real roots". | `reducer.ts:70-71`, `activities.ts:193, 288` | Verified |
| G4 | Low | The garden unit check is bypassed: "7 times 7 makes 49" counts as correct because "makes" contains "m". | `activities.ts:296` | Verified |
| G5 | Medium | In live mode, one wrong attempt always counts as help. The local retry's `assisted:true` overrides the model, so the goal shows "Solved with support" and future planning is skewed. | `reducer.ts:88` | Verified |
| G6 | Low-Med | The legacy sample checker rejects "25 tiles", "y = 6", "4/8", "five" and "x = 5." (trailing full stop). | `lessons.ts:573-585` | Verified |

### L · Live teaching loop state (pre-existing unless marked)

| ID | Severity | Problem | Where | Evidence |
|---|---|---|---|---|
| L1 | **Medium** (structural) | `cancel()` always clears `pending`. If the server already committed the turn, the browser falls one revision behind, every later turn gets 409, and nothing recovers for 30 minutes. Same-key Retry can also 409, because the fingerprinted context changes between attempts. | `useTeacher.ts:60`, `session.ts:56` | Likely |
| L2 | Low | `recover()` doesn't reset the playback offset or aside cue, so resume starts in the wrong place. | `useTeacher.ts:188-197` | Verified (read) |
| L3 | Med-Low (new) | Clicking Start voice conversation while push-to-talk is recording leaves the mic status stuck on "Listening" and disables the input until a dialog or turn changes it. | `LiveClassroom.tsx:131-133`, `Mic.tsx` | Verified (read) |
| L4 | Medium | A typed answer starting with "What…", "Wait…", "Explain…" or "How many…" is sent as a Quick Ask, and the draft disappears after "Back to my work". | `LiveClassroom.tsx` `submit()` | Verified (read) |
| L5 | Low | A slider on the temporary board writes the main board's focus. | `Board.tsx:378` | Verified (read) |
| L6 | Low (accessibility) | Square tiles and parabola points can't be reached by keyboard. Diagram nodes ignore Space. | `Board.tsx` | Verified (read) |

### V · Continuous voice (new code from 14 December)

| ID | Severity | Problem | Where | Evidence |
|---|---|---|---|---|
| V1 | **High** | Stop, a hidden tab or leaving the classroom **during start-up** doesn't stop anything. When `getUserMedia` resolves, listening starts with the mic open and no UI. After unmount, the closed classroom's handlers can still send turns. A double click on Start runs two calibration lines. | `session.ts:104-149, 321-337`, `useVoiceConversation.ts` | Verified (mocked browser) |
| V2 | **High** | The echo guard discards real speech that reuses Atlas's words: "There are eighteen tiles along the top edge" scores 1.0 and "Why do two rows of eighteen make thirty six?" scores 0.86. `strictEcho` then stays on for good. It even applies in captions-only mode, where echo is impossible. | `session.ts:267-273`, `intent.ts:47-54` | Verified |
| V3 | Medium | Fillers ("Hmm.", "Okay.", "Thank you." hallucinations) are sent as graded answers when they don't interrupt. Any later utterance cancels an answer in flight. An answer split by a pause becomes two turns, and the second alone grades `unclear`. | `LiveClassroom.tsx` `hear()` | Verified |
| V4 | Medium | The state gets stuck on "Hearing you" after a cough, and "Understanding" never shows, because the detector fires its events before clearing `active`. | `segmenter.ts` `finish()`, `session.ts` `idle()` | Verified (read) |
| V5 | Medium | A short cough over leftover speaker echo still interrupts Atlas, because the release threshold ignores `strictEcho`. | `segmenter.ts:73` | Verified (script) |
| V6 | Medium | Speed changes now change **pitch**. Web Audio `playbackRate` resamples, unlike `<audio>`. 1.5× is about 7 semitones higher. This also affects the legacy Player. | `narrator.ts:85` | Verified (platform behaviour) |
| V7 | Medium | The calibration line can overlap real narration. While it plays, every student utterance is discarded, and any noise sets strict mode. | `useVoiceConversation.ts:65-71`, `narrator.ts` | Verified (read) |
| V8 | Medium | The noise floor can't rise above about 0.012 rms. In a noisy room the detector produces back-to-back 30 s utterances, which Whisper turns into "answers". | `segmenter.ts:84` | Verified (script) |
| V9 | Medium | Whenever the text box has focus, **all** speech goes into it and is never sent. The box keeps focus after Enter in guided mode and after Type, Quick Ask or Hint. | `LiveClassroom.tsx:264` | Verified (read) |
| V10 | Medium | Voice turns off at every goal change, including the spoken "next", because the classroom component remounts per goal. | `main.tsx:757` | Verified (read) |
| V11 | Medium | Dead branch: `!fr.reply.question` is never true, because the schema requires a question. So "I don't get it" said over Atlas is graded as an answer. "Eighteen?" said hesitantly is routed as a question. | `LiveClassroom.tsx:298` | Verified (read) |
| V12 | Low-Med | "Slower" or "faster" resumes at the old pace, because of a stale `prefs` closure. | `LiveClassroom.tsx:282-286` | Verified (read) |
| V13 | Low-Med | A false interrupt resumes narration even if the student has paused or opened Quick Ask since. | `LiveClassroom.tsx` `onFalseInterrupt` | Likely |
| V14 | Low-Med | Stale "what the student heard" data is attached to a later, unrelated turn. | `useTeacher.ts:152, 225` | Verified (read) |
| V15 | Low | Interrupting the spoken question at the end of a reply replays the whole last sentence (no offset is tracked for it). | `useTeacher.ts:122-124` | Verified (read) |
| V16 | Low | After a split, the final chunk can be pure silence, which Whisper often hears as "you". | `segmenter.ts:154-155` | Verified (script) |
| V17 | Low | The timing metrics are misleading: T1 is about 0 by construction, T2 marks the request rather than actual silence, and T5/T6 can pair the wrong events. | `timing.ts`, `session.ts` | Verified (read) |
| V18 | Low | Muting during start-up doesn't disable the track. "Pause" while Atlas is thinking doesn't stop the coming reply. A 429 from the fallback recognizer silently drops a chunk. Network errors show "Failed to fetch". | various | Verified (read) |
| V19 | **Medium** (security) | The resident `whisper-server.exe` has no authentication and sends `Access-Control-Allow-Origin: *`. Its `/load` route can make it exit or open another model file. A page that finds the port (it can be scanned), or DNS rebinding, could kill or misuse it. There is also a small race between picking a free port and binding it. | `whisper-server.ts` | Likely (binary and upstream source) |
| V20 | Low | After a whisper-server crash it is never restarted, and recognition silently falls back to about 2 s per sentence. | `recognition.ts:100-110` | Verified (read) |

### S · App shell, storage and other screens (pre-existing)

| ID | Severity | Problem | Where | Evidence |
|---|---|---|---|---|
| S1 | **High** | One record that fails the schema blocks the **whole library**: a blank library with saving disabled, and no migration, version stamp or per-lesson recovery. Any future tightening of the schema would lock every existing user out of their lessons. | `store.ts:88`, `main.tsx:228, 260-263`, `live-classroom.ts:171` | Verified (mechanism) |
| S2 | **High** | No `beforeunload` warning anywhere (confirmed). Tab-only saving is the default, and the logo, Continue with ChatGPT, Authorize plan and Explore orbit links all leave the page, losing unsaved work. | `shared.tsx:16`, `main.tsx:1031, 1252, 1258`, `Workspace.tsx:850` | Verified |
| S3 | Med-High | In hosted mode, saves after session expiry return 401 with only a "Could not save" toast. The suggested reconnect path needs a live session and lands on a raw JSON 401 page. | `store.ts:147`, `main.tsx:276`, `app.ts:102` | Verified (read) |
| S4 | Medium | The library storage key changes on sign-in, so lessons saved as a guest or under another account seem to vanish, with no import. A personal server restart signs everyone out. | `store.ts:166` | Verified (read) |
| S5 | Medium | Sample matching opens the wrong lesson: "how plants use sun and water" → Earth, "Geography of India" → graphs, "balanced diet" → equations, "cloud computing" → water cycle, "first half of the 20th century" → fractions. | `lessons.ts:448-485`, `activities.ts` `subjectFor` | Verified |
| S6 | Medium | Autosave never fires during Earth animation: updates every 40 ms keep resetting the 850 ms timer. The whole app also re-renders 25 times a second. | `Player.tsx:190-208`, `main.tsx:306-316` | Verified (read) |
| S7 | Medium | The save on tab close is unreliable: async IndexedDB and `fetch` without `keepalive`, and no `visibilitychange` save for mobile. | `main.tsx:309-311`, `store.ts:135` | Likely |
| S8 | Medium | Hosted saves send the whole library, including image data URLs, after every change. About a dozen photo lessons exceed the 6 MB limit, and then every save fails. | `main.tsx:294-297`, `app.ts:37` | Verified (limits) |
| S9 | Med-Low | Sign out goes ahead even when the final save failed, so the failure is never shown. | `main.tsx:1230-1236` | Verified (read) |
| S10 | Low-Med | Editing the roadmap loses the current position, and the second edit always jumps back to step 1. | `Workspace.tsx:60-66` | Verified (read) |
| S11 | Low-Med | Opening a step from the review marks the lesson as not done. | `Workspace.tsx:549-555` | Verified (read) |
| S12 | Low | The 40-lesson cap is checked after AI planning, so the plan allowance is spent and the result thrown away. | `main.tsx:494` | Verified (read) |
| S13 | Low | Planning context is cut at 15,000 characters, which can produce invalid JSON and drop the material excerpt. | `main.tsx:434`, `Player.tsx:385` | Verified (script) |
| S14 | Low | PDFs over 40 pages are refused with no page picker. Long file names are cut before the extension check. Text files are silently truncated. | `store.ts:196-240` | Verified (read) |
| S15 | Low | `#constructor` and `#toString` open a blank route. | `main.tsx:200` | Verified |
| S16 | Low | `refreshModels` says "account changed" when the session has actually expired. | `main.tsx:146-148` | Verified (read) |
| S17 | Low | No React error boundary (confirmed), so any render error blanks the app and loses tab-only work. | `apps/web/src` | Verified |
| S18 | Low | A second tab falls back to "This tab only", with no way to keep its edits. | store and save flow | Verified (read) |
| S19 | Speculative | WebGL contexts are not force-released on 3D toggles. Provider keys are cleared when the page goes into the back/forward cache. pdf.js has no CMap for some Indic fonts. | `Earth.tsx:101`, `Workspace.tsx:760`, `speech.ts:35` | Speculative |

### A · API server and security (pre-existing unless marked)

| ID | Severity | Problem | Where | Evidence |
|---|---|---|---|---|
| A1 | **Medium** | **Personal sign-in lockout.** The missing-file check is reversed (`if (code !== 'ENOENT') return; throw e;`). After `private/web-login` is removed, or the folder moves or is re-cloned, the year-long registration cookie makes `/api/capabilities` and `/auth/openai` return 500 until cookies are cleared. | `local-auth.ts:114-116` | Verified (test with `app.inject`, re-read) |
| A2 | Medium (hosted) | One user can block new turns for everyone for 30 minutes. The queue has a global cap of 256 tracks, and failed turns keep their track. | `session.ts:40-42, 58` | Verified (script) |
| A3 | Medium (hosted) | Rate limits are keyed by IP without `trustProxy`, so behind a proxy all users share one bucket. They are also in memory and per instance. | `app.ts:37, 61` | Likely |
| A4 | Medium (hosted) | The Postgres pool has no `error` handler, so an idle connection drop crashes the server. | `server.ts:7-12` | Verified (read and pg source) |
| A5 | Low-Med | A same-key retry fails if the original HTTP connection closes, because generation is tied to that socket. | `session.ts:50-55`, `app.ts:213` | Verified (script) |
| A6 | Low-Med (hosted) | The Atlas-paid daily voice allowance is global rather than per user, and it is charged before synthesis with no refund on failure. | `app.ts:231-233`, `repository.ts:119-126` | Verified (read) |
| A7 | Low | Any model text containing `[DONE]` makes the turn fail with "Incomplete response". | `providers.ts:267` | Verified (script) |
| A8 | Low (hosted) | The callback consumes the login challenge before checking state, so a crafted link can cancel someone's sign-in. | `app.ts:113-117` | Verified (read) |
| A9 | Low (hosted) | The account-consistency header is optional in hosted mode. | `app.ts:57` | Verified (read) |
| A10 | Low | Replaced or expired sessions don't revoke their refresh tokens at OpenAI. | `local-auth.ts:319-321, 209-212` | Likely |
| A11 | Low | Ctrl+C during start-up leaves the speech helper running. | `local-server.ts:15-22` | Verified (read) |
| A12 | Low | Error mapping is inconsistent (replay returns 500, 413/415 become "audio unavailable"). A fractional `touched` value makes saves fail. | `session.ts:87`, `local-speech.ts:42-50` | Verified |
| A13 | Low / ops | Row-level security is on with no policies or grants. File cleanup can get stuck on one key. There is no CSP or HSTS. | `schema.sql`, `repository.ts:42-46` | Verified (read) |

### T · Tooling (measured by me)

| ID | Severity | Problem | Evidence |
|---|---|---|---|
| T1 | Medium | `npm run lint` reports 23,521 errors because `eslint.config.js` doesn't ignore the built bundles in `apps/api/site`, `apps/api/site-dev` or `demo-production/`. Real source has **1 error**: an unused `t` in `apps/api/test/speech.test.ts:54` (new). | Verified |
| T2 | Medium | Playwright 1.64.1 expects Chromium build 1248, but 1254 is installed, so `npm run test:e2e:site` fails unless `ATLAS_CHROMIUM` points at the installed browser. | Verified |
| T3 | Low | The desktop launcher test fails when `NoDefaultCurrentDirectoryInExePath=1`, which this environment sets. It should call `.\Launch Canvas Atlas.cmd`. It passes without the variable. | Verified |
| T4 | Note | The voice browser test needs full Chromium. The headless shell has no audio device, so Web Audio cannot run there. | Verified |
| T5 | Low | `demo-production/` (412 MB) is neither tracked nor ignored. | Verified |

---

## Root causes

1. **Grading treats a regular-expression grammar as a veto.** It can accept the model's "correct" for unparsed answers but never its "retry", and the attempt counter overrides the evidence. This explains G1–G5.
2. **Lesson state is split** between the saved frame, React state and refs (playback position, aside cue, heard text), and is reset in only some paths. The revision protocol assumes "cancelled" means "not committed" and cannot resynchronise. This explains L1, L2, V14 and V15.
3. **Persistence is one strictly parsed snapshot.** Tab-only by default, no unload protection, the whole library uploaded on each change and no migrations. This explains S1, S2 and S6–S9.
4. **Voice routing handles each utterance on its own.** There is no merging, confirmation or noise rejection, and the session is tied to the goal component instead of the lesson. This explains V3 and V9–V11.
5. **Server state lives in one process's memory**: queue, replay and rate limits. Each generation is bound to its HTTP connection. Hosted mode isn't production-ready (A2–A6).
6. **Topic routing uses first-match regular expressions** with no word boundaries (S5).

## Recommended fix order

1. **Before your voice test (about 1 day):** V1, V2, V3, V4, V9, V10, V11, plus T1 and the lint error. These are the problems you would hit first on laptop speakers.
2. **Correctness and lost work (2–3 days):**
   - Grading: G1, G2, G3, G5.
   - Lost work and lockout: S2 (warn before leaving unsaved work), A1 (sign-in lockout), L1 (resynchronise the revision), S1 (salvage per lesson and add a version stamp), S6 and S7 (save reliability), S5 (topic matching), A7.
3. **Voice quality (1–2 days):**
   - Detector and narration: V5–V8, V12–V16.
   - Recognizer security: V19. Replace `whisper-server` with an in-process recognizer (sherpa-onnx worker), or at minimum restart it automatically and monitor it.
   - Timing: V17 (honest metrics).
4. **Before any hosted deployment:** A2–A6, A8–A13, S3, S4, S8, plus a CSP.
