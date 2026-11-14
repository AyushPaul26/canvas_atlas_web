# Personalized Visual Teaching Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generate personalized, narrated visual journeys across scales, assess understanding, and demonstrate a bounded source-grounded remediation cycle.

**Architecture:** A semantic story planner and shot compiler extend the existing accepted-beat pipeline. Konva, Three.js, narration playback, safety admission and SQLite remain the execution foundation. Milestones A+B establish the submission; C adds realistic assets and optional online discovery without blocking the core workflow.

**Tech Stack:** Existing Electron/React/TypeScript/Zod, Konva, Three.js, SQLite, Vitest and Playwright. No new runtime package for A+B; Three.js GLTFLoader is an existing-package addon in C.

**Spec:** [Approved design](../specs/2026-11-14-personalized-visual-teaching-design.md). User authorized implementation on 14 November 2026; delivered results and remaining empirical validation are recorded in the progress ledger and verification report.

## Global Constraints

- Preserve the core product: a personal AI teacher generates substantive explanations, narrates them, draws and animates as it speaks, and responds to interruptions.
- At most two pending beats remain in flight.
- A planning segment has at most 12 shots, 64 semantic objects, hierarchy depth 8 and a 64 KiB serialized limit.
- Use an explicitly supplied logical viewport of 960 x 540 and padding fraction 0.12. Center a degenerate bound with a minimum extent of 40 logical pixels.
- At most two remediation attempts per diagnostic cycle; then offer an explicit next choice.
- MVP defaults to local learner `default`; account/profile switching and concept equivalence across unrelated courses are deferred.
- No new runtime package for A+B. Retain Windows/Node engine requirements from `package.json` and all existing protocol/runtime limits unless the spec explicitly adds a stricter one.
- A missing or unsupported asset falls back explicitly. Existing lesson/audio/provider behavior must remain compatible.
- Narration, source grounding, scientific correctness and assessed learning evidence are distinct responsibilities; a passed schema is not proof of any other one.

## Review Focus

- Cross-scale or unknown-object requests resolve to honest views/fallbacks; they never invent hidden anatomical detail by enlarging a silhouette (Tasks 1–4).
- Cancellation or changed evidence/provider after planning cannot publish a stale shot, feedback or assessment (Tasks 4, 6, 7).
- Voice failure, resize, reduced motion and learner edits preserve narration/visual position and existing notes without granting false completion (Tasks 2, 5).
- Partial, hinted, skipped and ambiguous answers do not become unsupported misconceptions or permanent mastery (Tasks 6–8).
- v2 database migration, missing assets, source revision changes and exports preserve recoverability and attribution (Tasks 5, 9, 10).

## File ownership and shared interfaces

Paths below are repository-relative. New modules are deliberately small; use existing integration patterns.

| Area | New files | Existing integration points |
|---|---|---|
| Story contracts | `packages/protocol/src/visual-story.ts`, `assessment.ts` | `core.ts`, `visuals.ts`, `playback.ts`, `index.ts` |
| Scene compilation | `packages/scene/src/story/focus.ts`, `compiler.ts`, `objects.ts` | `packages/scene/src/timeline.ts`, `index.ts` |
| AI planning | `packages/teacher/src/story-planner.ts`, `assessment.ts`; `apps/desktop/src/main/ai/visual-story-planner.ts`, `assessment-coordinator.ts`, `adaptive-policy.ts` | teacher `index.ts`; main `lesson-coordinator.ts`, `ipc-router.ts`, `app.ts` |
| Persistence | `apps/desktop/src/main/storage/story-repository.ts`, `assessment-repository.ts` | `database.ts`, `session-repository.ts` |
| UI | `apps/desktop/src/renderer/learning/StoryBreadcrumbs.tsx`, `UnderstandingEvidence.tsx` | `LearningWorkspace.tsx`, `App.tsx`, `visuals/Scene3D.tsx` |
| Optional sources / 3D | `main/documents/online-source-service.ts`, `source-provenance.ts`; `main/assets/visual-asset-service.ts`; `renderer/visuals/CuratedModel.tsx` | source index/document publication; typed bridge; notes; packaging |
| Measurement | `scripts/eval-learning.mjs`; `tests/fixtures/learning-eval/*.json` | existing live eval helpers and preparation diagnostics |

The optional source/3D paths in this table are under `apps/desktop/src/` unless fully specified in a task. Existing files are integration points, not invitations for broad rewrites.

Shared contracts, all exported from `@living-canvas/protocol`:

```ts
type VisualStoryPlan = {
  id: string; version: 1; revision: number; planId: string; planVersion: number;
  conceptId: string; objects: StoryObject[]; shots: StoryShot[];
  claims: Array<{ id: string; text: string; sourceRefs: SourceRef[] }>;
};
type StoryObject = {
  id: string; name: string; parentId?: string;
  relation?: 'part-of' | 'detail-view-of';
  representation: 'generic' | 'plant' | 'leaf' | 'cell' | 'chloroplast';
  claimIds: string[];
};
type StoryShot = {
  id: string; purpose: string; focusObjectId: string; scaleLabel: string;
  representation: 'diagram' | 'procedural3d' | 'curated3d';
  claimIds: string[]; nextShotIds: string[];
};
type StoryBinding = { objectId: string; memberIds: string[] };
type StoryFocus = { objectId: string; chunkId: string; at: 'start' | 'end' | number; durationMs: number };
type StoryShotDraft = {
  storyId: string; storyRevision: number; shotId: string;
  beat: TeachingBeatDraft; bindings: StoryBinding[]; focus?: StoryFocus;
};
// Export TeachingBeatDraft = z.infer<typeof teachingBeatDraftSchema> from core.ts.
type StoryBeatMetadata = { storyId: string; storyRevision: number; shotId: string; focusObjectId: string; scaleLabel: string };
// Add optional story: StoryBeatMetadata to TeachingBeat and its validated draft.
type CompiledStoryShot = { beat: TeachingBeat; bindings: StoryBinding[] };
type AssessmentVerdict = 'correct' | 'partial' | 'incorrect' | 'insufficient-evidence';
type QuestionCheck = {
  questionInstanceId: string; rubricId: string; rubricVersion: number;
  questionKind: 'diagnostic' | 'transfer';
};
// Main attaches optional check:QuestionCheck to the accepted TeachingBeat.
// pendingCheck and LearnerEvidence retain check plus owning beatId.
type QuestionRubric = {
  id: string; version: number; conceptKey: string; prompt: string;
  requiredIdeas: string[]; misconceptionIds: string[]; sourceRefs: SourceRef[];
  numeric?: { value: number; tolerance: number; unit: string };
};
type AnswerAssessment = {
  evidenceId: string; rubricId: string; rubricVersion: number;
  verdict: AssessmentVerdict; misconceptionIds: string[];
  evidenceQuotes: string[]; hintUsed: boolean; feedback: string;
  assessorVersion: string; sourceRefs: SourceRef[];
};
type AdaptiveAction = 'clarify' | 'revisit-prerequisite' | 'alternative-visual' |
  'guided-experiment' | 'transfer-check' | 'advance' | 'offer-choice';
type AdaptiveCycle = {
  id: string; learnerId: string; conceptKey: string; rubricId: string;
  attempt: number; phase: 'diagnostic' | 'remediation' | 'transfer' | 'closed';
  action: AdaptiveAction; assessmentEvidenceId?: string;
};
```

Bounds not otherwise specified: use existing contract IDs; at most 64 claims/plan, 100 refs/claim, 32 required ideas/rubric, 16 misconception IDs, 16 quotes of 500 characters, feedback 2,000 characters. Clamp neither malformed IDs nor invalid scientific values; reject and use the bounded repair/fallback path. `conceptKey` is `${planId}:${planVersion}:${conceptId}` validated against the actual plan, not a globally inferred topic identity.

## Milestone A — Generated narrated visual journeys

### Task 1: Versioned story contracts and compatibility

**Files:** create `packages/protocol/src/visual-story.ts`; modify protocol `core.ts`, `visuals.ts`, `index.ts`; test `tests/unit/visual-story-contract.test.ts` and existing visual contracts.

**Interfaces:** export schemas/types above; add `camera3d` action `{type:'camera3d',from:{position:[x,y,z],target:[x,y,z]},to:{position:[x,y,z],target:[x,y,z]},durationMs}` using existing coordinate/duration bounds.

- [ ] Write failing cases: 12 shots accepted / 13 rejected; 64 objects accepted / 65 rejected; depth 8 accepted / 9 rejected; cycles, missing focus/claim/next IDs rejected; legacy beats parse unchanged.
- [ ] Run `npm test -- tests/unit/visual-story-contract.test.ts --maxWorkers=4`; confirm failure before implementation.
- [ ] Implement strict schemas and graph validators; accept `camera3d` only with a spatial scene; bound serialized plans at 65,536 UTF-8 bytes. Plan claims without sourceRefs are explicitly ungrounded.
- [ ] Run the new suite plus `npm run typecheck`; inspect source compatibility. Commit the task when implementation is separately authorized.

### Task 2: Pure focus compiler and 3D camera timeline

**Files:** create `packages/scene/src/story/focus.ts`, `compiler.ts`; modify scene `index.ts`, `timeline.ts`, `readability.ts`; modify renderer `SceneCanvas.tsx`, `visuals/VisualStage.tsx`, `visuals/Scene3D.tsx`; test `tests/unit/story-focus.test.ts`, `story-compiler.test.ts`, `visual-timeline.test.ts`.

**Interfaces:** `fitStoryFocus(members: SceneEntity[], viewport:{width:number;height:number}, padding:number):VisualCamera`; `compileStoryShot(plan:VisualStoryPlan,draft:StoryShotDraft,options:{viewport:{width:number;height:number};baseline:SceneEntity[]}):CompiledStoryShot`. Expose 3D fit bounds helper from focus module; timeline remains pure.

- [ ] Write failures for selecting only one leaf's members, 40-pixel minimum bounds, invalid member ID, 2D focus at midpoint/end, 3D midpoint camera, deterministic seek-back, reduced-motion endpoint and unchanged learner-note coordinates.
- [ ] Run `npm test -- tests/unit/story-focus.test.ts tests/unit/story-compiler.test.ts tests/unit/visual-timeline.test.ts --maxWorkers=4` and confirm failures for the new behavior.
- [ ] Compile semantic focus to camera cues with 960x540 viewport / 0.12 padding; preserve existing camera behavior. Add optional `cameraSpace:'logical-story'` to `VisualFrame` and use the spec's letterbox transform in SceneCanvas/overlays/hit testing only for these frames; test wide and narrow resizing. Validate bindings against the exact beat, reject learner-note members, require unique member ownership and existing chunk IDs, add immutable story metadata, and use explicit 3D camera interpolation. A semantic focus failure returns a typed fallback diagnostic, not silently fitted unrelated objects.
- [ ] Pass tests; add renderer verification for resize and resetting paused orbit to the teaching camera. Commit the focused change.

### Task 3: Reusable editable object builders

**Files:** create `packages/scene/src/story/objects.ts`; test `tests/unit/story-objects.test.ts`; create `tests/fixtures/learning-eval/visual-scenarios.json`.

**Interfaces:** `buildStoryObject(input:{objectId:string;representation:StoryObject['representation'];mode:'diagram'|'procedural3d'}):{entities:SceneEntity[];spatialNodes:SpatialScene['nodes'];anchors:Record<string,string[]>}`. `generic` returns empty geometry for normal model generation, not a fabricated object.

- [ ] Write failures asserting deterministic IDs, editable bounded geometry, named leaf/cell/chloroplast anchors, distinct organelle/process paths, and explicit unsupported-mode fallback.
- [ ] Run `npm test -- tests/unit/story-objects.test.ts --maxWorkers=4`; implement the minimal original geometry builders and composable branching/layer/compartment/cutaway/transfer/comparison helpers in the same module. Let the AI supply generated labels, layout, relationships and content through normal primitives; retain the 2D fallback and current 3D budgets.
- [ ] Have a human inspect plant/leaf/mesophyll/chloroplast diagrams and approve the fixture's required relationships; do not label these as photorealistic or independently scientific merely because tests pass.
- [ ] Pass schema/geometry tests and commit. Bioicons are optional reference material; copy no unverified third-party art.

### Task 4: Generate stories and narrated shots through existing providers

**Files:** create teacher `story-planner.ts`, main AI `visual-story-planner.ts`; modify teacher `index.ts`, `visual-instructions.ts`, main `lesson-coordinator.ts`, `preparation-batch.ts`, `app.ts`; test `tests/integration/visual-story-generation.test.ts`.

**Interfaces:** `VisualStoryPlanner.plan(input:{sessionId:string;conceptId:string},signal:AbortSignal):Promise<VisualStoryPlan>`; `generateShot(input:{sessionId:string;storyId:string;storyRevision:number;shotId:string;action?:AdaptiveAction},signal:AbortSignal):Promise<CompiledStoryShot>`. Inject store/provider/model/source/safety/compile dependencies in its constructor using existing coordinator conventions.

- [ ] Write fixtures for two topics and two learner-depth settings. Assert differing objectives/narration/shot choices, referenced visible objects, actual source refs, at most two pending beats, and no autoplay during roadmap preview.
- [ ] Add failures for changed provider, source revision, story revision, user cancellation, unknown target, misleading supported-claim IDs and generation repair exhaustion. Run the new suite and confirm new-path failures.
- [ ] Add structured planning/shot tools and exact input/output review using existing provider contracts. Include relevant shot/claim/prerequisite context within the existing 64 KiB context budget; validate nested refs against both canonical text and supplied excerpts. Compile before existing readability/motion checks and normal admission/prepare. Extend preparation-batch explanation/repair matching with story identity so visual repairs cannot silently change the pedagogic shot. Persist source evidence before publication; prevent unreviewed drafts reaching renderer/audio. Reuse the existing maximum of two output-repair attempts.
- [ ] Pass the integration suite and existing lesson-continuation / provider-history suites. Verify generated narration explains causes and relationships, rather than merely enumerating scene objects. Commit.

### Task 5: Persistence, breadcrumbs, narration recovery and export

**Files:** create `main/storage/story-repository.ts`, renderer `learning/StoryBreadcrumbs.tsx`; modify `storage/database.ts`, `session-repository.ts`, `protocol/playback.ts`, `ipc-router.ts`, preload `app-bridge.ts`, renderer `bridge.ts`, `App.tsx`, `learning/LearningWorkspace.tsx`, main notes `studied-content.ts` / `notes-html.ts` / `notes-pdf.ts`; test `tests/integration/story-storage.test.ts`, `tests/e2e/visual-story.spec.ts`.

**Interfaces:** `StoryRepository.save(sessionId:string,plan:VisualStoryPlan):void`, `load(sessionId:string,storyId:string,revision:number):VisualStoryPlan`; typed bridge `getVisualStory({sessionId,storyId,revision})`. A renderer cannot save/approve its own plan. Add optional versioned story cursor `{storyId,storyRevision,shotId}` to checkpoint and mirror it in the session snapshot.

- [ ] Write failing migration tests for existing v2 and fresh databases: transactional v3 tables `visual_story_plans(session_id,story_id,revision,payload)`, `question_rubrics(session_id,id,version,payload)`, `adaptive_cycles(session_id,id,payload)`, plus preserved original data and rejected future versions. Create one consistent v2 backup before migration; interrupted migration retries safely. Table keys/FKs include owning session and cascade deletion. Task 7 reuses these tables.
- [ ] Write resume cases for closing inside a leaf zoom, visiting a prior accepted shot, preserving annotations, TTS retry, reduced motion, and source/asset credit in notes export. Browsing heard shots cannot count unseen prepared content as presented.
- [ ] Implement migration/repository/typed reads, restore exact compiled beat + camera checkpoint, add breadcrumb navigation and a clear scale label. Keep normal narration as playback authority; a failed/unavailable voice cannot create a completed receipt.
- [ ] Build and run `npm test -- tests/integration/story-storage.test.ts tests/integration/playback-progress.test.ts --maxWorkers=4`, then `npm run build` and `npx playwright test tests/e2e/visual-story.spec.ts`. Commit after verification.

## Milestone B — Assessed adaptive teaching and track evidence

### Task 6: Rubrics and structured assessment

**Files:** create protocol `assessment.ts`, teacher `assessment.ts`, main AI `assessment-coordinator.ts`; modify protocol `index.ts`, `learning.ts`, `core.ts`, main `lesson-coordinator.ts`; test `tests/unit/answer-assessment.test.ts`, `tests/integration/assessment-provider.test.ts`.

**Interfaces:** `assessNumericAnswer(input:{answer:string;evidenceId:string;hintUsed:boolean;rubric:QuestionRubric}):AnswerAssessment|undefined` (only explicitly supported numeric formats/units); `AssessmentCoordinator.prepareQuestion(input:{sessionId:string;conceptKey:string;question:string;kind:'diagnostic'|'transfer'},signal:AbortSignal):Promise<QuestionRubric>`; `AssessmentCoordinator.assess(input:{sessionId:string;evidenceId:string},signal:AbortSignal):Promise<AnswerAssessment>`. The coordinator loads the actual question/answer/rubric/hint state; renderer supplies no verdict, rubric ID or source evidence. Add optional `check:QuestionCheck` to accepted TeachingBeat, and optional `{check:QuestionCheck,beatId:string}` to pending-check/observed-evidence schemas; absent means legacy/ungraded. Main creates questionInstanceId when binding the persisted rubric to the accepted beat. Use Task 7's repository through an injected persistence interface; Task 6 uses test doubles and Task 7 wires concrete storage before enabling the feature.

- [ ] Add labeled cases: correct paraphrase, partial explanation, conflicting answer, vague “yes,” hint-assisted correct answer, skipped/help response, wrong oxygen source, unsupported diagnosis, source mismatch, and numeric units/tolerance. Quotes must be verbatim substrings of the saved answer.
- [ ] Run new tests and confirm failures. Implement reviewed rubric generation from actual evidence before accepted question publication, strict validation, numeric checker, rubric-bound model assessment and uncertainty handling. Match questionInstanceId/rubric/beat in accepted payload, pending check and evidence; test repeated prompt text and restart with a delayed answer. Reject mismatched questions and changed versions. Use a fresh application for a transfer question and include prior revealed items as exclusions. Rubric and allowed misconceptions are fixed before the response; provider changes/cancellation invalidate assessment publication.
- [ ] Pass tests. Keep observations immutable, feedback concise and evidence-linked, and do not expose a model's private reasoning. Commit.

### Task 7: Evidence persistence and bounded policy

**Files:** create storage `assessment-repository.ts`, AI `adaptive-policy.ts`; modify `session-repository.ts`, `lesson-coordinator.ts`, teacher context; test `tests/unit/adaptive-policy.test.ts`, `tests/integration/adaptive-cycle.test.ts`.

**Interfaces:** `AssessmentRepository.saveRubric(sessionId:string,rubric:QuestionRubric):void`, `saveAssessment(sessionId:string,assessment:AnswerAssessment):void`, `loadRelevant(sessionId:string,conceptKey:string):AnswerAssessment[]`, `saveCycle(sessionId:string,cycle:AdaptiveCycle):void`; `chooseAdaptiveAction(input:{cycle:AdaptiveCycle;assessment:AnswerAssessment;prerequisiteGap?:string}):AdaptiveAction`.

- [ ] Write failure cases: skipped/help stays unassessed, uncertain -> clarify, supported misconception -> alternative visual, known prerequisite gap -> revisit, successful remediation -> fresh transfer-check, successful independent transfer -> advance, two attempted repairs -> offer-choice. No answer yields automatic permanent mastery.
- [ ] Assert idempotent save by evidence/rubric version, correct plan/concept/learner association, cancelled late assessments discarded, legacy NULL inference readable, and relevant same-course prerequisite evidence included.
- [ ] Implement versioned inference envelope `{version:1,assessment:AnswerAssessment}` and use v3 rubric/cycle tables from Task 5. Keep raw observed evidence unchanged. Persist short action reason codes and student-facing summaries; do not store hidden chain-of-thought.
- [ ] Pass unit/integration suites and existing learning-storage tests; commit.

### Task 8: Learner-visible adaptive cycle and useful experiment evidence

**Files:** create renderer `learning/UnderstandingEvidence.tsx`; modify `LearningWorkspace.tsx`, `App.tsx`, typed IPC/preload bridge, `ai/experiment-observation.ts`; test `tests/e2e/adaptive-learning.spec.ts`, `tests/integration/experiment-question-context.test.ts`.

**Interfaces:** typed bridge `getUnderstanding({sessionId,conceptId})` returns approved assessment summaries and cycle action; use existing answer submission and committed experiment observation rather than a parallel chat channel.

- [ ] Write end-to-end failures for a learner predicting an outcome, changing a control, explaining the observed state, receiving a different visual after an assessed error, and answering a fresh item. The grader cannot read a displayed answer key or unrevealed transfer answer.
- [ ] Implement the small evidence panel with “covered,” “answered with help,” and “answered independently” distinctions. Let learners question feedback or request another explanation; permit a human-controlled next choice after repair exhaustion.
- [ ] Verify narration continues through the existing timeline, follow-ups restore branch position, absent measurements remain unavailable, and no click/slider movement alone is interpreted as understanding.
- [ ] Pass the targeted suites, build and run the native adaptive E2E test. Commit.

### Task 9: Honest accuracy, efficiency and scientific evaluation

**Files:** create `scripts/eval-learning.mjs`, `tests/fixtures/learning-eval/answers.json`, `retrieval.json`, `rubrics.json`; update `package.json` with `eval:learning`; add `tests/unit/learning-eval.test.ts`; write measured results later to `docs/personalized-teaching-evaluation.md`.

**Interfaces:** `npm run eval:learning -- --mode=fixtures` validates frozen fixtures/scoring; `--mode=live --profile=<isolated-path>` opts into existing app-authorized provider flow. Never read normal-user credentials or embed provider secrets in fixtures/commands. Report JSON includes configuration, split, raw numerator/denominator and stage timings.

- [ ] Have a human label 30 answers (15 development / 15 held-out), 20 retrieval queries (10 / 10), and six visual scenarios before tuning. Include photosynthesis and inverse-square reasoning, paraphrases, ambiguity and out-of-corpus queries.
- [ ] Test scoring with known fixture predictions, repeat-run IDs, zero-denominator handling, missing source/measurement data and median/p95 calculations. Fixture mode establishes harness correctness only; never present its synthetic scores as live accuracy.
- [ ] Implement assessment agreement, unsupported-diagnosis rate, Recall@3, manually adjudicated citation support, transfer performance and separate latency/call/token reporting. Reuse preparation diagnostics; include safety and TTS work. Leave unavailable cost fields unknown rather than guessing.
- [ ] Run fixtures, then bounded opt-in live trials and human content checks. Only report actual results, providers/models, sample sizes and protocol. Rehearse one coherent demo and record a fallback walkthrough with accurate labeling. Commit tooling and reviewed results; exclude private accounts/raw student data.

## Milestone C — Richer assets and supplementary sources

### Task 10: Curated realistic 3D with deterministic fallback

**Files:** create protocol `visual-assets.ts`, main `assets/visual-asset-service.ts`, renderer `visuals/CuratedModel.tsx`, `resources/visual-assets/manifest.json`, reviewed asset/license files; modify protocol `visuals.ts`, typed read bridge, `Scene3D.tsx`, packaging resources and notes credits; test `tests/unit/visual-asset-service.test.ts`, `tests/e2e/curated-model.spec.ts`.

**Interfaces:** `loadApprovedVisualAsset(assetId:string):Promise<{bytes:Uint8Array;digest:string;credits:AssetCredits}>`; schema allows a curated spatial node referencing only `assetId`, never a URL or filesystem path. Digest/manifest lookups are backend-owned. Scene bounding metadata feeds Task 2's 3D focus compiler.

- [ ] Select and review actual plant/leaf/chloroplast models; record author, source, license, modifications and anatomical suitability. If no suitable model is available, ship the procedural version and state that limitation.
- [ ] Write failures for wrong digest, unknown/path-like ID, missing asset, remote texture/buffer, unsupported extension, over 5 MiB, scene total above 50,000 vertices, more than eight textures or dimensions above 2048x2048. Exercise disposal and context loss.
- [ ] Implement local-only GLB loading, reviewed uncompressed baseline features, manifest bounds cross-check, lifecycle cleanup and 2D fallback. Test that camera animation does not reload/decode model geometry per frame. Preserve original primitive-node support; reject an entire over-budget scene rather than silently dropping anatomy.
- [ ] Verify realistic views still use generated narration, stable bindings, camera focus, interruption, restart and credits export. Run unit/native tests and package a Windows build. Commit.

### Task 11: Optional online source discovery with provenance

**Files:** create main `documents/online-source-service.ts`, `source-provenance.ts`, renderer `materials/OnlineSources.tsx`; modify existing document publication/index, IPC bridge and source preview; test `tests/integration/online-sources.test.ts`.

**Interfaces:** `searchStudySources(input:{query:string;language:string},signal:AbortSignal):Promise<OnlineSourceCandidate[]>`; `importStudySource(input:{provider:'wikipedia';pageId:number;revisionId:number},signal:AbortSignal):Promise<DocumentManifest>`. `OnlineSourceCandidate` has provider/page/revision IDs, title, URL and applicable license. Renderer cannot provide arbitrary fetch URLs. Store provenance in a sidecar keyed to documentId/extractionVersion using the existing atomic document publication boundary, without weakening source-reference checks.

- [ ] Add fixtures for pinned revisions, normalized exact offsets, changed revision, injection inside content, HTML metadata, offline cache, rate limit, timeout, empty result and missing license. Require reviewed permission for original demo text; do not ingest OpenStax by default.
- [ ] Implement the one allowlisted MediaWiki adapter with informative User-Agent, serial requests, caching, bounded response and cancellation. Normalize retrieved content to existing canonical text/sections and retain the exact normalized hash/provenance. User chooses external sources; retrieval uses the same local index.
- [ ] Pass integration tests. Compare Recall@3 against baseline before adding query expansion or semantic reranking. Add embedding infrastructure only if a documented failure and evaluation improvement justify it; it is not a prerequisite for this plan.
- [ ] Commit; keep Commons/Openverse runtime discovery and Sketchfab login out of the critical path. A curated asset manifest is already sufficient for Task 10.

## Final integration gate and follow-on work

### Task 12: Submission and regression gate

**Files:** update `README.md`, `docs/solution-pitch.md`, `docs/personalized-teaching-evaluation.md`; adapt relevant existing E2E suites rather than duplicating them.

- [ ] Run `npm run typecheck`, `npm run lint`, `npm test -- --maxWorkers=4`, `npm run build`; then targeted native story/adaptive/asset E2E suites. Fix material failures before claiming completion.
- [ ] Reopen real v2 test fixtures after migration; verify source-based and topic-only lessons, all configured provider adapters with synthetic responses, local/cloud voice failure handling, notes export and interruption/replay. Live provider smoke tests are separate opt-in work.
- [ ] Demonstrate different personalized narrated paths for the same topic, a new topic, one assessed misconception, one chosen intervention, and a fresh transfer response. Present actual accuracy/latency/call measurements with sample sizes. Claim only milestones that actually shipped.
- [ ] Build/package, inspect credits and optional asset inclusion, record the demo, and update public pitch from final behavior. Commit verified work when execution is authorized.

Next release: delayed retrieval practice, stable cross-course skill mapping, broader scientific acceptance corpus and an explicit user-acknowledged reading path. Forecasting exam readiness and photorealistic asset generation for arbitrary topics need separate validation/design.

## Execution notes

Do not promise all milestones in the remaining hackathon window. Measure available time and the first implementation slice, then stop at a coherent A+B submission if necessary. A visual-only partial build must be presented as a visual teaching upgrade, not a validated adaptive tutor. If there is time for only one slice, combine one source-backed multi-scale narrated concept with one diagnostic/repair/transfer cycle before adding asset APIs.

Self-review checklist: story and assessment types match across tasks; every Review Focus risk has a named owner/test; existing integrations listed here exist in the baseline; new files are explicitly marked; milestone C is optional for A+B; no current test/live benchmark is claimed in this planning document.
