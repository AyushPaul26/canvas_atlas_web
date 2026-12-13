# Canvas Atlas | Live teaching implementation plan

12 December 2026 · Edition 04 · Proposed work. This is the next engineering sequence for the web classroom. The [current-state audit](2026-12-12-canvas-atlas-live-teaching-audit.md) explains the evidence. Retain the [previous plan](2026-12-12-canvas-atlas-web-classroom.md) for visual direction and the [classroom guide](../../web-classroom.md) for current commands. Existing app behavior remains unchanged.

## 1. The first lesson we must prove

**Product promise.** A student tells Atlas what happened at school. Atlas finds the appropriate starting point, teaches one idea, notices what the learner did, changes course when useful and remembers what the learner actually demonstrated.

Keep the existing spacewalk, sign-in, topic box, roadmap review and board. The first working demonstration should fit in one ordinary classroom session. Start with a typed question. Add ink and voice to the same flow.

### The acceptance lesson

1. A Class 8 student enters “We learned square roots today.” Atlas proposes three goals, explains the starting point and lets the student adjust it. Creating a roadmap does not predetermine the entire conversation.
2. On **Start teaching**, the tutor builds a square, highlights one edge as it speaks and asks how many tiles lie along each edge of a square containing 36 tiles. It stops to listen.
3. The learner writes `36 ÷ 2 = 18`. Atlas shows the exact transcription for confirmation. It acknowledges the division, displays two rows of 18 and asks which sides must match.
4. The learner tries three rows of 12, then six rows of six. The board preserves all 36 tiles and the original work. It highlights equal edges at the right moment.
5. The learner interrupts with “Why not two rows?” Atlas answers beside the selected edge. The open question, current arrangement and student ink survive the interruption.
6. Atlas offers a fresh 49 m² garden problem. The student explains that 7 m by 7 m makes 49 m². Record this separately from the guided exercise.
7. After saving and reopening, give the student who succeeded a new challenge such as estimating √50. Give a student who still confuses area and side length a short review with a different number.

**Release test.** Repeat with 64 and 81 so a hardcoded 36-tile sequence cannot pass. Also test a student who immediately explains six correctly. They should bypass remediation. A learner who asks only for the units should keep the same problem.

## 2. Who decides what happens next

**Architecture decision.** Keep React, TypeScript, Fastify, Zod and the current storage options. One reducer records what happened and determines the next permitted actions. The model proposes an explanation within those bounds. The browser draws it and reports what the student actually saw and heard.

| Component | Responsibility | Implementation boundary |
|---|---|---|
| Roadmap | Goal IDs, dependencies, source references, starting rationale and success criteria. | New `packages/protocol/src/live-classroom.ts`. Keep the old step specification for saved lessons and samples. |
| Teaching policy | Decide whether to clarify, demonstrate, ask, evaluate, revisit, offer a fresh problem or end. | Pure functions in `packages/teacher/src/live/`. Extract applicable rules from [adaptive-policy.ts](../../../apps/desktop/src/main/ai/adaptive-policy.ts#L3). |
| Turn coordinator | Authenticate, assemble a bounded context, apply policy, validate a proposal, commit it once and handle cancellation. | Proposed `apps/api/src/teaching/`. Both launchers call the same service through separate account adapters. |
| Shared board | Keep objects, equations, ink, simulation controls and camera state. Apply safe operations and return selections with stable IDs. | Browser adapter in `apps/web/src/classroom/board/` over shared scene and simulation packages. |
| Playback | Present a short explanation, synchronize captions and drawing, acknowledge completion and yield to interruptions. | Extract a playback controller from [Player](../../../apps/web/src/classroom/Player.tsx#L120). Voice and text share one turn. |
| Learning record | Store what was attempted, how it was solved, what changed and what should be revisited. | Opt-in IndexedDB locally. Versioned, owner-scoped records in PostgreSQL for the hosted service. |

### Decision boundaries

A teacher turn begins at lesson start, a completed explanation, a student answer, an explicit question, a request for another view or a meaningful experiment result. Pointer movement, animation frames, keystrokes and partial microphone transcripts stay local. A pause alone incurs no AI request.

**Scope control.** Use an ordinary HTTP request for the first typed implementation. Introduce a resumable event stream after the state transitions work. No always-on model call, extra orchestration framework or dedicated video service is needed for the first proof.

## 3. A session that can be interrupted

All names and routes below are proposed. Keep `/api/ai` compatible for legacy sessions during migration. Select the new flow per lesson with a server capability and a version field.

### State and messages

| Record | Required information |
|---|---|
| Goal | Stable ID, concept ID, prerequisites, objective, source references, evidence needed and optional visual suggestions. |
| Session checkpoint | Session and plan revision, active goal, pending question, stage, scene revision, viewport, simulation tick, student draft, narration cursor, completed cues, branch stack and last event sequence. |
| Learner command | Unique command ID, expected session revision, turn ID, action, relevant question ID and selected object or confirmed evidence IDs. Resolve the owner from the server session. |
| Teacher turn | Goal, reason code, short spoken segments, validated board operations with cue anchors, referenced evidence, fallback text and at most one active check. Keep the rubric and solution outside the learner-facing payload. |
| Evidence | Question instance, rubric version, attempt ID, original response, received help, verdict, reason, supporting work and correction history. |

### State transitions

- `Ready → Presenting → Waiting`. Wait for a presentation receipt before counting a cue as shown. A pending question blocks automatic advancement. Skip remains explicit and unassessed.
- `Waiting → Assessing → Clarify / Demonstrate / Check / Advance`. Ask what the learner meant when evidence is weak. A partial answer can trigger one guided experiment. After two unsuccessful repairs offer a prerequisite review or a choice.
- `Presenting or Waiting → Interrupted → Follow-up → Return`. Save the parent position first. A follow-up can change a temporary layer. Merge only requested changes. Restore the parent's open question and original work.
- `Any state → Paused or Recoverable error`. Silence audio immediately, preserve input and reject late responses. Resume at the last confirmed position or explicitly replay the current phrase.

**Invariant.** The same accepted events must reconstruct the same board and question. Replay, retry and reconnect must not create a second grade or initiate a duplicate provider request. A new question can use the learner's approved allowance.

## 4. First changes in the repository

Deliver the work as small reviewable changes. Each numbered package of work below ends in a test. The initial critical path is W0 through W4. The public deployment track can begin with registration and budget checks while local work continues.

### W0 · Reproduce the baseline and protect student work

- [ ] Inventory the untracked web, API, tests, contract, documentation, assets, Vite and Playwright configuration. Review root manifest and lockfile changes. Prepare a reviewed source change without staging unrelated work, credentials, generated builds, private records or local models.
- [ ] Use a clean Windows checkout and a clean Linux build job. Move the direct Windows-only runtime behind an optional platform dependency or desktop-only install path. Verify Windows packaging, installed Kokoro discovery and a hosted build with no local model.
- [ ] Capture an anonymized v1 fixture with a lesson, ink, source, answer, draft and voice preference. Add a feature switch with legacy behavior as the fallback. Preserve existing IDs and avoid automatic rewriting.
- [ ] Turn [the observed failures](2026-12-12-canvas-atlas-live-teaching-audit.md#a2-what-i-reproduced) into tests in `tests/unit/classroom.test.ts` and `apps/api/test/teaching.test.ts`. Record the failure before implementing the correction.

**Exit.** A clean checkout builds sample and connected targets. The saved fixture reopens identically. The current sample still completes without an AI service.

### W1 · Fix the meaning of an answer

- [ ] Add a typed question specification, quantity, unit and expected mathematical relation. Compute supported answers from the problem. If a generated key, options or rendered state disagree, withhold the check and repair it before presentation.
- [ ] Accept equivalent expressions within a restricted grammar. For `x + 3 = 8` accept `5` and `x = 5`. Distinguish metres from square metres. Never evaluate arbitrary user code.
- [ ] Separate a wrong attempt, clarification, hint requested, hint delivered, solution shown and independent response. Base help on actual disclosures. Reuse [assessment contracts](../../../packages/protocol/src/assessment.ts#L5). A low-confidence interpretation stays ungraded.

**Exit.** Both 20 and 25 are offered in a deliberately inconsistent tile fixture. The invalid question is rejected before display. A clarification alone does not remove independent credit.

## 5. Prove the loop before expanding it

### W2 · One complete lesson with a deterministic teacher

- [ ] Build `packages/teacher/src/live/reducer.ts` and a small square-area activity with side length, total tiles, row count and column count. Reuse `Visual.tsx` initially. Parameterize the garden, units and allowed factor pairs. A row-count change must conserve the number of tiles.
- [ ] Run the reducer in a fixture-driven browser session. Make the action for “18 because I divided by two” depend on the confirmed working. A bare “18” first gets a short question about the method. A sound explanation moves straight to an unaided problem.
- [ ] Bind the board, prompt, typed answer and pause/return controls to the same state. Compare two runs with the same roadmap and different responses. Save a replayable test trace.

**Exit.** A working browser demonstration passes the typed decision branches in section 1 with no provider. Capture the interruption and return flow for subsequent instrumented tests. Label this clearly as guided practice. This proves the orchestration, not live AI quality.

### W3 · Replace the scripted connected path

- [ ] Split `main.tsx` planning from teaching. Produce three to five editable goals, estimated time, rationale, preview, source and expected evidence. Ask one disambiguating question when needed. Preserve the draft and require review after meaningful changes.
- [ ] On Start teaching, request a single next action. Provide only the current goal, relevant excerpts, recent confirmed evidence, visible state, current question and constraints. Exclude future solutions from ordinary follow-ups.
- [ ] Implement `apps/api/src/teaching/coordinator.ts` plus a provider interface. Reuse the local or hosted grant, cancellation and model checks. Validate complete proposals before applying them. Allow a bounded repair for invalid structure under the existing usage consent. Otherwise preserve the board and offer retry or labelled guided practice.
- [ ] Derive model instructions, validation and UI capabilities from one activity registry. Generated and sample routes must accept the same applicable operations for a supported activity.

**Exit.** Use a controlled provider fixture first. Then, with eligible authorized access, run the same two learner paths on the personal server. Record redacted turn IDs, reason codes, board actions and outcomes. A generated paragraph on a fixed slide fails this test.

## 6. Live transport and safe interruption

### W4 · Deliver accepted actions to the browser

The minimum protocol uses authenticated, same-origin requests. Adapt the existing [personal](../../../apps/api/src/local-auth.ts#L429) and [hosted](../../../apps/api/src/app.ts#L178) authorization checks. Keep the browser from supplying the account owner or choosing an arbitrary model endpoint.

| Proposed route | Behavior |
|---|---|
| `POST /api/roadmaps` | Return goals, source references and starting rationale. Review edits as a new version. |
| `POST /api/lessons` | Bind the reviewed roadmap revision, create a session and return its initial checkpoint. Make double-clicking Start safe. |
| `POST /api/lessons/:id/commands` | Accept start, ask, answer, experiment, interrupt, resume and skip with an idempotency key and expected revision. A duplicate returns its prior result. A stale edit returns a recoverable conflict. |
| `GET /api/lessons/:id/events?after=N` | Stream ordered, validated events with monotonically increasing IDs. Resume from the last applied ID. A missing history range triggers a snapshot fetch. |
| `GET /api/lessons/:id` | Restore the latest permitted checkpoint and sequence. A second tab must not silently replace a newer attempt. |

### Event and failure rules

- [ ] Commit the accepted command, state change and event records together. Deduplicate on owner, session and command ID. Keep one current response generation per session. Reject output from an older generation before committing or playing it.
- [ ] Bring in server-sent events as a delivery channel. Separate transport heartbeats from teaching events. Buffer only complete safe actions. A network reconnect must never call the model solely to replay accepted work.
- [ ] Interrupt locally before waiting for the network. Stop audio, freeze the scene, invalidate pending speech and cancel the server turn. On an uncertain upstream outcome, reconcile first. Never automatically repeat a potentially billable request.
- [ ] Recheck session and plan permission during long requests. On expiry or quota exhaustion preserve the open problem and offer reconnect, captions, local practice or manual continuation as applicable.

**Exit.** Disconnect after a board event, reconnect twice and inject a late answer from the cancelled turn. Only one drawing, one evidence record and one active voice survive. Verify the same behavior behind the staging proxy.

## 7. Teach on a shared, editable board

### W5 · Draw from structured instructions

- [ ] Introduce a board document with stable object IDs, typed geometry, accessible labels, mathematical source, units, relationships and layer ownership. Separate the teacher's objects, the student's ink and a temporary explanation. Keep selection and undo history independent.
- [ ] Implement a small set of validated operations first. Create, label, connect, highlight, move, transform an equation, set a model control and remove a teacher object. Reject unknown IDs, invalid units, unsupported actions, external scripts and excessive geometry. Each operation has an ID and a scene revision.
- [ ] Connect [the compiler](../../../packages/scene/src/story/compiler.ts#L13) through a web adapter. Start with tiles and editable equation lines. Keep earlier lines visible. Render formula source using KaTeX, make terms selectable and offer a readable text alternative.
- [ ] Map the logical scene and legacy ink into the same viewport. Test letterboxing, zoom, resize and mobile orientation changes against known points. Avoid stretching old strokes. Keep the selected object visible when Quick Ask opens.

### Prove it generalizes

| Teaching problem | Visual response | Evidence of success |
|---|---|---|
| “Why is √36 not 18?” | Change an arrangement of the same 36 tiles. Compare both edges. | The learner can explain why equal groups alone are insufficient. |
| “Why did the 3 disappear?” | Transform `x + 3 = 8` by subtracting three from both sides. Link the term to the balance. | The learner repeats the operation with different quantities. |
| “Why are there two roots?” | Plot `y = x² - 4`, label both intersections and let the learner vary the constant. | The graph, table and equation agree for two, one and zero real intersections. |

**Exit.** A new valid equation renders without adding a separate screen. Selecting the same term after replay resolves to the same object. “Show another way” changes the representation while preserving values and the open problem. When a specialized model is unavailable, explain the limitation and offer a checked diagram or text.

## 8. Read the right work and answer in place

### W6 · Handwriting and Quick Ask

- [ ] Add a lasso or rectangle selection for ink. Show the selected crop and any selected board objects in a preview. Keep an explicit “all my writing on this step” action. Reuse [PhotoCrop](../../../apps/web/src/classroom/PhotoCrop.tsx#L5) for an in-lesson homework image. Let the student confirm exactly what will be shared.
- [ ] Attach a capture ID, scene revision, stroke IDs and image bounds. Check the selected model's image capability. Send only the approved crop. Return a transcription with uncertain spans. Where positions are known, highlight the symbol on the crop. Otherwise show editable text beside it.
- [ ] Invalidate the old read if selected strokes change. Require confirmation before assessment. Typed work remains available for denied access, uncertain reads and missing vision. A photo stays scoped to this question unless the learner explicitly keeps it.
- [ ] Send the confirmed work, selected object IDs, current cue, heard text, model inputs, question instance and relevant source excerpt to the tutor. Keep the unsent draft in the checkpoint. Ask before sharing extra material. Distinguish a request for help from an answer submission.
- [ ] Return a short explanation and optional validated operations. Demonstrate a correction on a temporary layer. Offer **Add to board**, **Try again** and **Return to lesson**. Never overwrite the original ink or silently close the check.

### Two cases that must pass

**Ambiguous exponent.** Two equations are visible. The student circles the second. The model reads a superscript as `[?]`. Only the selected work is sent. Atlas waits for the edit, preserves the first line and the original ink, and grades nothing until the learner submits.

**Question during an answer.** Halfway through typing a response, the learner selects a term and asks “Where did this come from?” Atlas points to the preceding line. After returning, the draft, selected term, simulation values and pending question are unchanged. A clarification that reveals no solution is recorded separately from a hint.

**Exit.** Replay both cases with a late transcription, an edited selection, a failed upload, a denied grant and a narrow mobile viewport. No stale response can annotate a newer drawing.

## 9. Make the exchange conversational

### W7 · One playback clock, then student speech

- [ ] Route live explanations, questions, feedback and Quick Ask through the same audio controller. Preserve Heart and Michael on personal installations, compatible device speech, captions, and the optional Gnani and ElevenLabs settings. Show the provider and payer before a paid preview or lesson. Never change payer automatically.
- [ ] Use measured clip position and [the scene schedule](../../../packages/scene/src/visual-schedule.ts#L10) for reveal and emphasis. Record heard chunk IDs, audio offset, applied visual IDs and simulation tick. Separate spoken maths from display maths. With uncertain timing, reveal the phrase together. Avoid simulated word precision.
- [ ] Add explicit push-to-talk and tap-to-talk with visible recording, stop, cancel, transcript edit and submit. When enabled, scope microphone permission to the classroom's own origin. Keep camera access disabled. Avoid background listening. Release tracks on exit, sign-out or revocation.
- [ ] Start with a separate local speech-to-text adapter. Evaluate the existing [desktop capture flow](../../../apps/desktop/src/renderer/useVoice.ts#L111) and recognition worker. On hosted web, use a tested on-device recognizer or an explicitly consented supported transcription service. If unavailable, keep typing and ink. Do not silently send microphone audio to another provider.
- [ ] Starting speech interrupts narration first. Discard unfinished transcripts on cancellation. Prevent echo and duplicate submission. Resume seekable clips from their saved position. For device voices that cannot seek, label a phrase restart.

**Provider boundary.** The [OpenAI local plan usage limitations](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations) exclude audio input and transcription in that flow. Keep speech recognition separate. Send only the approved transcript into the teaching turn. The hosted agreement must be checked independently.

**Exit.** Interrupt Heart midway through a derivation, ask a spoken question, hear the answer, return and switch to Michael. Repeat at 0.75x, 1x and 1.5x. Test denied permission, blocked autoplay, no model, network failure, invalid voice ID, revoked key and exhausted credits. The board remains usable with captions throughout.

## 10. Give the next lesson a reason to change

### W8 · Curriculum, materials and learning evidence

Start the small evidence record in W1. Complete this work before calling the tutor personalized. A pilot with one reviewed chapter and two students can prove the design.

- [ ] Replace single predecessor names with stable IDs for curriculum version, subject, unit, objective and concept. Support several prerequisite edges, a text outline and a graph. Show proposed changes before accepting them. Detect duplicates, missing targets and cycles.
- [ ] Ingest pasted text, readable PDFs and confirmed image text. Preserve document version, page, excerpt and optional crop coordinates. Make references reopen the right page. Flag scanned pages and request an approved photo or manual correction before using uncertain text.
- [ ] Match the question to objectives using reviewed names, aliases, classroom level and prerequisite links. Retrieve relevant passages across the source, including later pages. When two units plausibly match, ask one short question. If no syllabus exists, start with a diagnostic.
- [ ] Track exposure, attempts, mistakes, delivered help, self-correction, independent success and explanation on a new problem as distinct evidence. Record which representation helped only when supported by an observation or the student's preference. Let the student inspect and correct the record.
- [ ] Build the next lesson from the relevant concept history, not only the last three sessions. Include a visible rationale such as “Yesterday you counted the tiles correctly but needed a hint to find the edge.” Keep the reason editable and link to the relevant attempt.

### Same question, different starting points

| Student history | First action tomorrow |
|---|---|
| No evidence about square area | Ask for a prediction using a small grid. |
| Twice divided area by two, then solved with a hint | Compare side length and area using an unfamiliar arrangement. |
| Independently explained the 49 m² garden | Ask which two integers bound √50 and why. |
| Only opened notes or watched the recap | Do not promote mastery. Invite a short check. |

**Exit.** Insert four unrelated lessons between the original exercise and return. The recommendation still follows the relevant evidence. Remove that evidence and verify it no longer shapes the next session.

## 11. Extend the visual classroom and revision

### W9 · Simulations and Know Your Universe

- [ ] Use a shared state for simulation tick, units, inputs, selected object and model version. Let 2D and 3D render the same state. Student drag, zoom, ink and questions suspend teacher camera motion. Make the return to teacher control explicit.
- [ ] Start with Earth. Carry the student's question, selected object, view, simulated time, measurements and source version into the roadmap. Follow the [desktop origin contract](../../../packages/protocol/src/universe-learning.ts#L10). Remove the forced sample path in connected mode. Keep “Try the Earth sample” as an explicit alternative.
- [ ] Add the Sun and at least one other planet before presenting a solar system explorer. Label simplified distances and time. Offer a usable labelled diagram when WebGL fails. Test a prediction before and after a student changes a control.
- [ ] After the core pilot, extend the same machinery to a leaf-to-cell cutaway and linked gears. Use reviewed geometry, supported models, bounded camera moves and an equivalent static explanation. Keep decoration separate from the teaching state.

**Exit.** Pause, switch between 2D and 3D, ask about the planet, resume and reopen the corresponding lesson. The object, time, phase, question and source agree.

### W10 · Revision from the actual lesson

- [ ] Build an outline and transcript from accepted teaching events and presentation receipts. Include the diagram the learner actually saw, their corrected reasoning, verified page links and a fresh practice question. Clearly label skipped or unfinished parts.
- [ ] Retain browser print for the sample. Add a private PDF export for saved sessions. Show a preview, default handwriting to excluded and provide explicit controls for including questions or student work.
- [ ] Keep the silent recap labelled. After the teacher works, add optional narrated replay from the same event sequence, with cancellation, retry, deletion and an explicit cost choice. Reuse valid existing clips where allowed.

**Exit.** Compare the live board, reopened lesson and exported notes after a correction. They show the same quantities. A deleted source cannot reappear from an export job. A failed export leaves teaching available.

## 12. Save work without changing its meaning

Design the first checkpoint with W2, implement session storage alongside W4 and complete migration before inviting real students. Keep v1 readers intact throughout the pilot.

### Safe evolution of the data

| Data | Change and safeguard |
|---|---|
| Legacy library | Read existing v1 records as legacy sessions. Preserve raw source, answer, ink and position. Mark ambiguous historical help as unknown. Never fabricate an independent success. |
| Local sessions | Use a separate IndexedDB version or store per local owner. Keep guests separate. Continue in memory if storage is denied. Save only when the user opts in. Use a finite memory buffer for unsaved turns and tell learners when reloading would lose them. |
| Hosted sessions | Add owner-scoped sessions, commands, ordered events and checkpoints through an additive migration. Key records by owner and session. Enforce unique command IDs and sequence numbers per session. Persist accepted mutations transactionally. |
| Evidence and sources | Store versioned curriculum, objective links, question instances and attempts. Keep object keys private. Separate original ink, confirmed text, model inference and editable corrections. Include source references in deletion and export handling. |

### Migration and recovery

- [ ] Add `apps/api/migrations/` with a numbered migration and version check. Reuse [the repository](../../../apps/api/src/repository.ts#L146) for ownership, revision checks and encrypted payloads. Do not post the entire library or an animation frame for each teaching action.
- [ ] Write a checkpoint after a question, interruption, meaningful scene change or completion. Persist simulation parameters and tick, not rendered frames. Rebuild from a checkpoint and subsequent accepted events. Compact only after comparing the reconstructed state.
- [ ] Dry-run migration on synthetic data including two owners, conflicting tabs, missing media, expired grants and a damaged snapshot. Copy on write. Compare counts and normalized exports. Keep the v1 copy within the agreed retention period and honor deletion in both versions.
- [ ] On sign-out stop requests, narration, microphone and tab secrets. Separate clearing lessons, removing voice credentials and account deletion. Test actual cleanup of private objects and derived records.

**Exit.** A restore test must recover pending work without replaying a billable provider request. A rollback leaves v2 records recoverable and v1 lessons readable.

## 13. What counts as a passing release

These are proposed targets. No measured latency, learning improvement or provider reliability is claimed.

| Test layer | Required evidence |
|---|---|
| Domain and maths | Every A2 probe passes. Test factor pairs, equivalent notation, units and near-misses. Vary numbers, question wording and step order. Reject a mismatched answer, impossible dimensions and unknown object IDs. |
| Decisions | A wrong method, a correct explanation, uncertain handwriting and a clarification lead to distinct expected actions. No progress credit for skipped, replayed or unconfirmed work. |
| Transport | Cancel before and after delivery, reorder two events, retransmit a command, expire a grant and disconnect mid-sentence. No duplicate mutation, evidence or automatic repeat of a chargeable operation. |
| Voice and animation | At 0.75x, 1x and 1.5x, aim for a 95th-percentile error under 150 ms between a verified audio cue and its highlight. Stop local audio within 150 ms of interruption. Report estimated timings separately. |
| Browser | A 390 px phone, tablet and laptop pass the same lesson. Keyboard, screen reader labels, captions, reduced motion, portrait/landscape, blocked storage, denied mic and WebGL fallback are all exercised. |
| Learning quality | Ask a teacher to review correctness and instructional choices. Compare a fresh unassisted problem after an adaptive explanation with the existing sample. Record the method and errors, not just completion. |
| Release | Clean Linux build, Windows desktop smoke, two-owner isolation, file removal, backup restore, usage limits and rollback pass. Separate test doubles from provider-backed evidence. |

### Verification sequence

- [ ] Run `npm run typecheck`, `npm run lint`, `npm run test:unit`, `npm run test:integration` and `npm run test:classroom-api` with synthetic data. Keep existing desktop coverage.
- [ ] Run `npm run build:site` followed by `npm run test:e2e:site`. Preserve the sample's zero external AI, auth and voice requests. Build `npm run build:classroom` separately.
- [ ] Add a connected Playwright suite against a controlled Fastify instance. Test generated sessions, transcription confirmation, voice and cancellation. Follow with a consented real-account smoke test on a non-sensitive question. Keep paid voice checks separate and opt-in.

**Record per run.** Save the build ID, device, provider mode, redacted event timeline, expected branch, observed result and any failure. Do not retain raw student payloads in test reports.

## 14. Deployment gates and account access

The intended topology keeps the free sample independent. A successful sample rollout does not authorize a hosted classroom. Open the provider access track early so the product can progress locally while access is reviewed.

### Lane A · Public learning sample

Build from the reviewed source with `npm ci` and `npm run build:site` after resolving the platform dependency. Publish only `apps/web/out` as static content. Verify `/`, `/teach/`, refresh and `/learn/orbits/`. Label sample mode before a learner enters a topic. Compare the built asset inventory against public files and exclude secrets, local voice discovery files and student data.

### Lane B · Personal live pilot

Use `npm run build:classroom` then `npm run start:personal` on the learner's computer. Keep loopback, the local registration and personal credentials on that host. Test both granted and denied access, model visibility, input capability and revocation. Confirm Kokoro discovery with and without the local model. Local speech must not be advertised as included hosted compute.

### Lane C · Hosted classroom

Use a separate HTTPS staging origin, server registration and database. Treat identity and permission to use a learner's plan as independent. Present an honest signed-in sample state if plan access is absent. Never copy a personal registration to a shared host or silently switch to a developer-funded OpenAI key.

- [ ] Confirm the website client, exact callbacks, approved plan usage, available model catalogue, supported inputs and limits for this deployment. Filter capabilities per user and refresh on account changes. Do not present a static model list as proof of eligibility.
- [ ] Keep the HTTP input history bounded and managed by Atlas. For the documented local route retain streaming with storage disabled. Validate any hosted differences against the issued integration.
- [ ] Complete a private end-to-end test on the deployed origin before exposing generation. If access is pending, publish only the labelled sample and continue personal testing.

**Official references.** [Website sign-in access](https://developers.openai.com/siwc/website), [local registration and hosted interest](https://developers.openai.com/siwc/token-sharing-open-source), [models and inference](https://developers.openai.com/siwc/token-sharing-open-source/models-and-inference) and [learner permission and usage](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites). Recheck at release.

## 15. Stage, observe and roll back

### Proposed hosted rollout

- [ ] Start with one Fastify service on Railway. Use the `living-canvas` repository root. Install with the lockfile and build tools, build with `npm run build:classroom` and start with `npm run start:classroom`. Serve the connected site and API on the same origin. Set `HOST=0.0.0.0`, honor `PORT` and set `ATLAS_ORIGIN` to the exact HTTPS origin.
- [ ] Use a separate Supabase PostgreSQL project and private `atlas-materials` bucket per environment. Apply [the existing schema](../../../apps/api/schema.sql) and reviewed migrations with a dedicated migration identity. Verify the runtime role and row policies together. Test that the server checks ownership before file access. See [private buckets](https://supabase.com/docs/guides/storage/buckets/fundamentals).
- [ ] Keep database, application encryption, storage and permitted provider secrets in server configuration only. Back up the encryption key separately from the database. Exercise full recovery, sign-out, deletion, consent withdrawal and usage exhaustion using synthetic records first.
- [ ] Retain `/health` for liveness. Add readiness for database and migration compatibility. Show optional-provider outages as degraded capabilities. Configure [Railway health checks](https://docs.railway.com/deployments/healthchecks) and a separate synthetic lesson check. Verify stream buffering, timeouts and abort handling through HTTPS.

### Decision to widen access

Monitor time to first meaningful explanation, interruption delay, failed turns, ungraded attempts, recovery success and independent transfer. Track model calls, speech characters, storage and compute per completed lesson. Agree on spending caps before enabling funded services. Require a data retention and learner-eligibility review before a school pilot.

**Rollback.** Concentrate the first live cohort behind a server flag. Disable new live sessions on cross-account data exposure, wrong grading, persistent duplicate effects, unexpected billing or failed restoration. Stop affected operations, preserve student work and serve the last compatible reader. Restore the prior artifact against the additive schema. Reopen only after replay and isolation tests pass.

## 16. Delivery order and definition of done

The items below are ordered by learning value and dependency. Ownership names describe roles. One developer can take several roles. Each release requires reviewed evidence from the preceding gate.

| Milestone | Lead and work | Exit decision |
|---|---|---|
| M0 · Baseline | Repository and QA. W0, new grading fixtures and the cloud access inquiry. | Fresh checkout is reproducible. Old work opens. New failures are reproducible. |
| M1 · Teaching logic | Learning engine. W1 and W2 with a memory-only session and basic evidence. | The same lesson branches correctly with different attempts, including unseen numbers. |
| M2 · Personal live lesson | API and web. W3 and W4 with the first checkpoint, grant checks and generic tile activity. | A real authorized account produces a different next teaching action for different evidence. Replay does not call the provider. |
| M3 · Shared classroom | Board, voice and accessibility. W5, W6 and W7. | A student can interrupt aloud, point at work, correct a transcription and return to the same question. |
| M4 · Personal teacher | Curriculum and data. W8 plus the migration and retention checks in section 12. | The tomorrow test passes with unrelated intervening lessons, restored data and a fresh problem. |
| M5 · Private web pilot | Operations and QA. Sections 13 to 15, approved access and the first Earth handoff from W9. | Two eligible users finish separate sessions on HTTPS. Recovery and rollback are rehearsed. |
| M6 · Wider coverage | Visuals and revision. Expand W9 and W10 after the core works. | Each additional model or export has its own teaching, accessibility and accuracy test. |

### The first engineering handoff

**Open the first change with the tests.** Capture one five-by-five wrong-key case, one equivalent algebra answer, one unassisted retry, one clarification and the missing generated tile activities. Show the failing result, add the narrow fix, then demonstrate the 36-tile loop on new numbers.

**Defer until the teaching proof.** Another landing-page redesign, a marketplace of voice providers, a large asset library, simultaneous editing and a video rendering service would consume effort without answering the central question.

**The release question.** Can Atlas explain why it chose this next step for this student, respond to what they just did, and show tomorrow that they can now do it independently?
