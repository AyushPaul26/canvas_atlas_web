# Canvas Atlas | Live teaching audit

12 December 2026 · Edition 04 · Findings from the working tree at `living-canvas`. Read this with the [implementation plan](2026-12-12-canvas-atlas-live-teaching-plan.md). The [Edition 03 web plan](2026-12-12-canvas-atlas-web-classroom.md) and [earlier frontend plan](2026-12-11-canvas-atlas-web-frontend.md) are retained for design and historical context.

## A1. Where the teacher loses control

**Finding.** Atlas can generate a lesson and answer questions. Once a lesson starts, the player follows a sequence it already has. The student's latest thinking rarely changes the next visual, explanation or question. That is the difference a learner feels.

### Trace through the current web app

| Learner action | What the code does | What the teacher cannot yet do |
|---|---|---|
| Create roadmap | [main.tsx, start](../../../apps/web/src/classroom/main.tsx#L331) sends a topic and context. The response already includes narration, visuals, checks and answers. | Defer the choice of explanation until it sees an attempt. |
| Start teaching | [Roadmap](../../../apps/web/src/classroom/Workspace.tsx#L46) primes speech and routes to a step. [Player](../../../apps/web/src/classroom/Player.tsx#L120) advances local cues. | Choose a new teaching action when the student needs one. |
| Interrupt | [Quick Ask](../../../apps/web/src/classroom/Player.tsx#L348) pauses playback and appends a text response for live sessions. | Draw a correction, revisit a prerequisite and return to the same unresolved question. |
| Check answer | [submit](../../../apps/web/src/classroom/Player.tsx#L268) checks the stored answer. Special cases exist for the garden and tiles. | Ask about the student's reasoning and choose a different worked example from that evidence. |
| Return tomorrow | [Planning context](../../../apps/web/src/classroom/main.tsx#L347) includes at most three recent lesson summaries, including last correctness and hint flags. | Retrieve the relevant misconception from an older lesson and justify the new starting point. |

### Why streaming alone will not fix it

[The API contract](../../../packages/protocol/src/classroom.ts#L174) exposes `plan`, `ask` and `read`. [The provider](../../../apps/api/src/providers.ts#L163) already reads streaming model output. It concatenates the deltas, waits for completion and returns one plan or text. Streaming those same words faster would leave the teacher's decisions unchanged.

**My design error.** I extended a reliable offline demonstration into the connected teaching path, then added voices, screens and exports before validating adaptive instruction. The new test of success is whether two learners at the same step get different, justified next actions and can later solve a fresh problem unaided.

## A2. What I reproduced

These are read-only checks against the web lesson helpers and the API adapter in the current checkout. I supplied synthetic responses in memory. No student records, account tokens, inference requests or paid voice services were involved.

| Probe | Observed behavior | Consequence |
|---|---|---|
| Use the four square-roots sample steps as one-step provider responses. Give each valid multiple-choice options. | Both `tiles` cases pass. `divide` and `garden` pass the shared plan schema but fail the provider validator. | The live teacher cannot select the best demonstration or its follow-up activity. |
| Submit a five-by-five tile question with options 20, 25, 30 and deliberately key it as 20. | The adapter accepts the plan. The current answer checker awards 20 and rejects 25. | A structurally valid plan can teach and reward an arithmetic error. |
| Ask only “Can I pause?” or make one unaided wrong attempt, in separate fresh lessons. | `assisted` returns true in each case. The no-event control returns false. | The next correct attempt can be labelled “With help” even when no hint was delivered. |
| In the prepared algebra lesson, answer “If x + 3 = 8, what is x?” | `5` passes. `x = 5` fails. | The format of a valid answer can trigger unnecessary remediation. |
| In sample mode, ask to learn the solar system. | The topic matcher returns the prepared Earth lesson. | A broader request can silently narrow to one example. |

### How to turn these into regression tests

Build fixtures from [the catalogue](../../../apps/web/src/classroom/lessons.ts#L443). Pass each through [planSchema](../../../packages/protocol/src/classroom.ts#L46) and [generateLesson](../../../apps/api/src/providers.ts#L139) with an isolated fetch stub emitting an output delta then completion. Compare the accepted activity against [the renderer](../../../apps/web/src/classroom/Visual.tsx#L220) and the [checker](../../../apps/web/src/classroom/lessons.ts#L573). For help attribution, compare empty, wrong, clarification, delivered hint and revealed solution using [assisted](../../../apps/web/src/classroom/lessons.ts#L631).

**Interpretation.** These checks demonstrate what the code permits. They do not measure how often a provider would generate a bad lesson. Fix grading and evidence before trusting a personalized recommendation.

## A3. Syllabus, lessons and student memory

### What survives the redesign

Keep the astronaut opening, the sign-in choice, the short topic box, sample access, source preview, roadmap review and the student's library. The six prepared topics are useful for offline learning and regression testing. Keep access to saved lessons even when an AI grant expires.

| Area | Working today | Gap against the original brief |
|---|---|---|
| Topic and level | [Workspace entry](../../../apps/web/src/classroom/main.tsx#L758) takes a topic, a syllabus selection or one material. It carries level and language into planning. | No explicit ambiguity check, low-confidence match or first diagnostic when prior evidence is absent. |
| Syllabus | [Syllabus import](../../../apps/web/src/classroom/Workspace.tsx#L194) filters short lines and heading patterns. It defaults each row to the preceding topic. Learners can change a prerequisite. | [Preferences](../../../packages/protocol/src/classroom.ts#L144) hold up to 25 named topics with a single dependency each. There are no durable objective IDs, multi-parent links, version history or mastery per objective. |
| School material | [Material reader](../../../apps/web/src/classroom/store.ts#L94) supports readable PDFs, text, Markdown and photos. Photos can be cropped, transcribed and corrected. | Scanned PDFs need another input. The planner clips document text to 10,000 characters. Quick Ask takes up to 3,200. Later pages may be missed. Confirmed photo text goes to planning but has no durable evidence field. |
| References | The syllabus shows extracted text while the file is present. A lesson can reopen its source. | The syllabus retains the filename and page after review. Claim-to-page links, source version checks and grounding of each generated step are absent. |
| Roadmap | [Roadmap editing](../../../apps/web/src/classroom/Workspace.tsx#L107) lets students reorder, remove or start a step. | A fixed three minutes per step is an estimate. Students cannot revise a learning goal, compare versions, ask for a targeted replan or see why a particular past answer changed the order. |
| Long-term context | Attempts, hints, ink, chat and snapshots are recorded. A prepared lesson can suggest where to retry. | [Planning](../../../apps/web/src/classroom/main.tsx#L347) sends an abbreviated list from recent lessons. No durable skill history, source-aware retrieval, reviewed corrections or schedule for revisiting gaps. |

**Privacy and quality are linked.** The current prompt truncates serialized context by character count. Important evidence can fall off the end while unrelated recent activity remains. Retrieve only relevant, approved excerpts and construct a valid bounded request after ranking them.

## A4. The teaching surface and voice

| Area | Working today | Missing behavior |
|---|---|---|
| Board | [Visual](../../../apps/web/src/classroom/Visual.tsx#L13) renders tiles, a balance, fractions, slope, the water cycle, Earth and labelled concepts. A student can select some objects and use ink. | The board is regenerated from a step and a few numbers. No general editable scene, stable IDs for each object, teacher operations, undoable correction layer or persistent derivation history. |
| Dynamic visuals | The [provider catalogue](../../../apps/api/src/providers.ts#L208) accepts six specialized visual families plus `concept`. [Balance](../../../apps/web/src/classroom/Visual.tsx#L92) supports two equations. | Outside the catalogue the common fallback is a title and labels. “Another way” generally shows prepared text. The model cannot compose a new diagram, transform a line of maths or switch view for a diagnosed misconception. |
| Handwriting | [Read ink](../../../apps/web/src/classroom/Player.tsx#L301) renders a crop around all ink on the current step. Live users can review the transcription and correct uncertain symbols. | No lasso around one line, stroke identity, in-lesson photo attachment, symbol-to-ink mapping or proposed correction the learner can accept separately. |
| Quick Ask | [The request](../../../apps/web/src/classroom/Player.tsx#L356) includes the step, focus label, model values, confirmed work and two recent exchanges. | It omits the exact cue and heard prefix, open answer draft, previous attempts and an explicit question identity. Sending the full step includes future cues and the answer. It cannot safely steer a branch of the same lesson. |
| Voice | [Teacher settings](../../../apps/web/src/classroom/shared.tsx#L211) offer device voices, local Heart and Michael where available, Gnani and ElevenLabs. | Teacher speech covers scripted cues. Quick Ask responses and new checks have no complete spoken dialogue path. [The web server](../../../apps/api/src/app.ts#L72) currently disables microphone access. |
| Synchronization | [Playback](../../../apps/web/src/classroom/Player.tsx#L129) waits for audio to start, handles errors and holds the cue boundary until speech finishes. | The clock uses [word-count estimates](../../../apps/web/src/classroom/lessons.ts#L636) and a timer. Resume can repeat a phrase. Exact voice offsets, heard segments, rewindable drawing actions and synchronized speech marks are missing. |

**Keep from Super Acharya.** Its [classroom workflow](../../../../Super-Acharya/README.md#L17) and [teacher stream](../../../../Super-Acharya/server/routes/api/teacher-stream.post.ts#L44) connect selected work, board revision and progressive teacher actions. Adopt that interaction pattern while retaining Atlas's roadmap, experiments and 3D views. The comparison links require the sibling checkout.

## A5. Experiments, evidence and revision

### What an answer changes today

[The lesson player](../../../apps/web/src/classroom/Player.tsx#L242) can skip, finish, reveal, hint or retry. A special response explains 18 as a row in a rectangle. The retry can rearrange 36 tiles. The garden asks for a reason from a fixed menu. The activities are useful, but the model cannot initiate a comparable correction for a different number based on what the student wrote.

A correct response, a skipped step, a viewed explanation and an independent solution are different events. [The recap](../../../apps/web/src/classroom/Workspace.tsx#L368) uses the first correct result for a step. Future planning uses its last attempt. These can disagree. Neither preserves a fully versioned connection between the question, the student's reasoning, the assistance actually received and a later unaided application.

### What a returning student gets

| Surface | Existing value | Missing work |
|---|---|---|
| Know Your Universe | [Earth workspace](../../../apps/web/src/classroom/Workspace.tsx#L604) offers a globe, facts, source and diagram. | [The handoff](../../../apps/web/src/classroom/main.tsx#L1069) passes a fixed question and spin. The [planning branch](../../../apps/web/src/classroom/main.tsx#L342) bypasses live generation when spin is supplied. Broader object exploration and a source-grounded personal handoff are missing. |
| Experiments | [Earth](../../../apps/web/src/classroom/Earth.tsx#L139) shares spin and orbit with the lesson diagram, offers a follow view and supports interaction. | Missing a general simulation clock, teacher-directed camera, transferable selection and synchronized follow-up after an experiment. A whole solar system, biological cutaways and linked mechanics are scope for later releases. |
| Save and resume | [Browser storage](../../../apps/web/src/classroom/store.ts#L31) and [hosted repository](../../../apps/api/src/repository.ts#L127) support snapshots. Some per-step state is restored. | No ordered journal of accepted actions, interrupted branch stack, exact narration receipt or safe replay after an in-flight response. Earth updates also flow through lesson state about every 40 ms. Keep animation frames out of durable writes. |
| Notes and recap | [Print view](../../../apps/web/src/classroom/Workspace.tsx#L438) includes attempts, chat and optional ink. [Video](../../../apps/web/src/classroom/RecapPlayer.tsx#L175) can record a silent recap locally. | A planned step can appear even if skipped. Notes need the actual taught diagrams, corrected reasoning and verified references. A narrated recap and private export lifecycle are optional later work. |

## A6. Reuse the desktop work deliberately

**What went off course.** The web classroom uses a separate lesson schema and player. Its classroom imports share protocol and voice pieces, but the adaptive policy, visual compiler, playback receipts and evidence flow below are outside its teaching path. Copying the entire desktop application would also bring Electron, storage and provider assumptions into the browser.

| Existing implementation | Reuse decision and boundary |
|---|---|
| [Adaptive policy](../../../apps/desktop/src/main/ai/adaptive-policy.ts#L3), [question contracts](../../../packages/protocol/src/assessment.ts#L5) and [assessment helpers](../../../packages/teacher/src/assessment.ts) | Extract pure decisions into the teacher package. Retain question and rubric versions, assistance attribution and bounded retries. Require an explanation when the objective calls for it. |
| [Assessment coordinator](../../../apps/desktop/src/main/ai/assessment-coordinator.ts#L76), [lesson coordinator](../../../apps/desktop/src/main/ai/lesson-coordinator.ts#L66) and [request epochs](../../../apps/desktop/src/main/ai/request-epochs.ts#L1) | Port the invariants for ownership, stale responses, saved branches, cancellation and evidence checks. Replace Electron IPC and the desktop session store with web interfaces. |
| [Story planning](../../../packages/teacher/src/story-planner.ts#L15), [compiler](../../../packages/scene/src/story/compiler.ts#L13), [timeline](../../../packages/scene/src/timeline.ts#L48) | Test compilation against real web fixtures. Adapt the compiler's 960 x 540 viewport to the responsive board. Preserve the existing 1000 x 600 legacy ink transform. Verify the browser and Node module boundaries. |
| [Cue schedule](../../../packages/scene/src/visual-schedule.ts#L10) and [playback hook](../../../apps/desktop/src/renderer/useLessonPlayback.ts#L81) | Reuse measured chunk timing, completed cue IDs and presentation receipts. Supply web audio and renderer adapters. Estimated timings must remain distinguishable. |
| [Model runtime](../../../packages/simulation/src/model-runtime.ts#L34) and [3D renderer](../../../apps/desktop/src/renderer/visuals/Scene3D.tsx) | Expose only validated declarative models and reviewed assets. Isolate expensive simulation. Do not enable the legacy source-execution path for model output. |
| [Voice capture](../../../apps/desktop/src/renderer/useVoice.ts#L111), [sources](../../../apps/desktop/src/main/documents/source-provenance.ts), [Universe origin](../../../packages/protocol/src/universe-learning.ts#L10), [studied content](../../../apps/desktop/src/main/notes/studied-content.ts) | Reuse behavior and test cases. Replace desktop transcription, file paths, native services and PDF generation. Review [content checks](../../../packages/teacher/src/learner-safety.ts) across inputs, outputs and stored work. |

**Compatibility test.** Feed both renderers the same validated beat and compare object positions, cue order, selected IDs and the final state. Reject a port that silently loses meaning on a phone.

## A7. What can actually ship

The checkout contains three distinct modes. A feature proved in one mode does not establish it works in the others.

| Mode | Evidence and boundary |
|---|---|
| Public sample | [Vite](../../../apps/web/vite.config.ts#L6) and [scripts](../../../package.json#L17) build static pages into `apps/web/out`. Six prepared subjects, reading practice, captions and optional device speech are useful offline once loaded. There is no hosted tutor in this build. |
| Personal classroom | [Launcher](../../../apps/api/src/local-server.ts#L7) binds to loopback. [Personal auth](../../../apps/api/src/local-auth.ts#L157) reads the available model catalogue. [Speech helper](../../../apps/api/src/local-speech.ts#L16) holds optional provider keys per tab in memory. [Kokoro](../../../apps/api/src/kokoro.ts#L15) depends on local model files. This is the first place to prove real adaptive teaching with an eligible account. |
| Hosted classroom | [Hosted entry](../../../apps/api/src/server.ts#L5), [account routes](../../../apps/api/src/app.ts#L89), [configured models](../../../apps/api/src/providers.ts#L21), [SQL](../../../apps/api/schema.sql#L5) and [private files](../../../apps/api/src/repository.ts#L208) exist. The hosted model list is configured. Production registration, learner-specific eligibility, deployment and available capacity are unverified. |

### Release blockers found in the working tree

- **Reproducibility.** At inspection, HEAD was `88e7cfc`. Git listed zero tracked files and 48 untracked files under `apps/web`, 14 under `apps/api` and three under `tests/web-e2e`. The classroom contract is untracked. The root package manifest and lockfile are modified. A deployment from that commit alone cannot contain this work.
- **Linux build risk.** The [root dependency list](../../../package.json#L96) includes a required Windows x64 native package. The [lockfile](../../../package-lock.json#L7997) declares its OS and CPU. A clean Linux install remains unverified. Keep desktop packaging intact while isolating this dependency.
- **Proof.** [Browser tests](../../../tests/web-e2e/classroom.spec.ts#L17) exercise the static experience. [Personal auth](../../../apps/api/test/local.test.ts#L106), [hosted API](../../../apps/api/test/classroom.test.ts#L18) and [speech tests](../../../apps/api/test/speech.test.ts) use local fixtures or mocks. They do not prove a live, multi-turn classroom or a cloud restore.

**Review scope.** The counts are a local snapshot before this documentation pass. I reviewed source, the supplied product brief, earlier plans and test coverage, and ran the synthetic probes in A2. I did not run a new production pilot, access learner accounts, spend provider credits or deploy anything.
