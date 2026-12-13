# Universe Learning Handoff Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a learner select any already listed Know Your Universe object, choose **Learn in Canvas Atlas**, and receive its source-backed roadmap in the existing lesson workspace; also correct the guide's rejection of vetted greetings and its misleading Settings recovery action.

**Architecture:** Add an IDs-only `beginUniverseLesson` command to the existing core IPC admission boundary. Main resolves the exact immutable snapshot, adapts it into ordinary local study material, and atomically publishes material, a normal lesson, and a durable request binding; the existing topic planner gains a conditional source-backed branch. Existing lesson, source, story, voice, playback, and assessment pipelines continue unchanged in purpose; guide responses keep strict factual validation with a narrow host-owned conversational exception and serializable error results.

**Tech Stack:** Existing TypeScript 5.9, React 19, Electron 44, Zod 4, Node 24 / `node:sqlite`, Vitest 5, and Testing Library. Add no dependencies.

**Spec:** `docs/superpowers/specs/2026-11-14-universe-learning-handoff-design.md` — read alongside this plan. Supporting evidence: `docs/superpowers/plans/universe-handoff-flow-audit.md`, `universe-handoff-storage-audit.md`, and `universe-guide-error-audit.md`.

## Global Constraints

- This delivery is **plan-only**. Implement only after a subsequent instruction authorizes implementation. Do not change product code, create commits, package/build releases, launch installed apps, or run paid/provider calls while preparing this plan.
- Implementation remains in the current checkout unless separately instructed. Do not commit automatically during implementation either; the task checklists deliberately contain no commit steps.
- CTA copy: **Learn in Canvas Atlas**, at the very bottom below the existing guide and personal-note dock. The selected object's name remains visible beside the action.
- Preserve the existing catalog, bundled objects, NASA search, filters, viewport/rendering, observations, sound, saved explorations, and general topic/course entry behavior.
- Automatically create the roadmap and enter the existing lesson workspace. **Start Teaching remains explicit.** No automatic first concept, voice, or teaching beat during handoff/planning.
- Resolve only the exact `{objectId, snapshotId}` supplied by the selected loaded object. No hidden refresh, broader search, full-source download, new astronomical claim, or research-pipeline run.
- Keep `DATABASE_VERSION = 3`. Store compact origin in session JSON and request bindings in existing preferences; add no table or migration.
- Preserve the full validated selected object minus presentation-only `cache` in immutable Universe provenance. Curve arrays remain only in that sidecar; media bytes never enter it. Canonical teaching text excludes curve arrays, media data, camera state, elapsed time, and view transforms.
- Universe provenance envelope and canonical text each have a **1 MiB** serialized-byte limit. Fail before publication if exceeded; do not truncate source facts, rights, or limitations. Preserve Wikipedia's existing **8,192-byte** provenance limit.
- Keep unknown values null, candidate/confirmed/flagged/rejected status, separate observation/publication/retrieval dates, source rights, uncertainty, and illustrative assumptions honest. Required orientation evidence must survive bounded planning/teaching/story contexts or the request must fail before generation.
- Guide correction accepts citation-free replies only for the exact complete host-owned strings in Task 6 and `directives: []`. All other replies retain existing citation, numerical, executable-content, and directive checks. No automatic repair call in this patch.
- Expected guide failures cross Electron as a strictly validated serializable result envelope, never as custom thrown Error properties. Settings recovery appears only for authentication/setup/model configuration.
- All tests below use local fixtures and fake providers. During eventual implementation, Task 7 explicitly authorizes the production build and isolated-profile Electron E2E; no live network, secrets, paid calls, real user profile, installed-app relaunch, package, or installer verification.

## Review Focus

1. A previous object remains rendered during selection loading: the CTA must not start its stale lesson; test selection/loading races in Task 5.
2. Cancellation happens just after durable commit: retain the recoverable session, ignore late redirect, and reuse its request binding; test both sides of the commit boundary in Tasks 2 and 4.
3. A retry reopens an already planned or studied session: never replan, reset progress, or create another lesson; test Tasks 1 and 5, including a deleted binding tombstone.
4. Large source/history contexts omit caveats: required orientation and cited ranges survive together or generation fails; test Task 3 with oversized optional history and wrong extraction versions.
5. A harmless greeting is followed by an unsupported claim, or an Error loses properties over Electron: reject the former and preserve correct typed recovery for the latter; test Task 6.

---

## File Structure and Execution Order

Existing files below were verified in the audited checkout. Paths marked **Create** are new. Tasks 1–5 form the handoff dependency chain; Task 6 can be implemented independently after Task 1's public guide contracts; Task 7 verifies the combined behavior. Keep tests with their owning task and avoid unrelated App refactors.

### Task 1: Define strict handoff/origin contracts and durable request bindings

**Files**

- Modify: `packages/protocol/src/universe.ts`, `packages/protocol/src/core.ts`.
- Modify: `apps/desktop/src/main/storage/session-repository.ts`.
- Test (existing): `tests/unit/universe-contracts.test.ts`, `tests/integration/session-storage.test.ts`.

**Interfaces**

- Export `BeginUniverseLessonRequest = {requestId: string; objectId: string; snapshotId: string}` with strict `beginUniverseLessonRequestSchema` using existing ID validators.
- Export strict `UniverseLessonOrigin`: `{version: 1; kind: 'universe'; requestId; objectId; objectName; objectKind; snapshotId; snapshotSha256; adapterVersion: 'universe-study-v1'; documentId; extractionVersion; normalizedSha256; orientationRef: SourceRef; capturedAt: string}`. Validate that `orientationRef` belongs to the same document/extraction, `capturedAt` is an ISO timestamp assigned when creating the lesson, and all hashes are lowercase SHA-256 hex. Capture time is not part of deterministic material/snapshot hashes and never becomes an observation date.
- Add optional `origin?: UniverseLessonOrigin` to `LessonSession`, and `beginUniverseLesson(input: BeginUniverseLessonRequest): Promise<LessonSession>` to `TutorBridge`.
- Extend `SessionRepository.create(topic, preferences?, origin?)` with an optional third validated origin argument; ordinary calls retain their behavior. Parse a present origin during `load` rather than blindly trusting saved JSON.
- Add `findUniverseHandoff(input: BeginUniverseLessonRequest): LessonSession | undefined` and `bindUniverseHandoff(input: BeginUniverseLessonRequest, sessionId: string): void`. Store a strictly parsed version-1 preference under `universe-handoff:${requestId}` with exact object/snapshot binding and `status: 'created' | 'deleted'`.
- `findUniverseHandoff` returns only the bound existing lesson whose origin matches all identity fields. Mismatch, corrupt binding, missing referenced lesson, or `deleted` rejects with fixed errors; never silently recreates. `delete(id)` changes its exact request binding to a compact deleted tombstone in the same transaction. A new deliberate action gets a new request ID.
- Export `UniverseGuideResult` / `universeGuideResultSchema`: `{ok:true, reply:UniverseGuideReply}` or `{ok:false, error:{code, message, recovery, retryAfterSeconds?}}`. Codes: `configuration`, `format`, `provenance`, `transport`, `timeout`, `rate_limit`, `quota`, `snapshot`, `cancelled`, `provider_changed`, `safety`, `internal`; recovery: `settings | retry | reload | none`; retry seconds integer 0–86,400. `askUniverseGuide` returns this result in the public bridge; update its renderer-local duplicate when Task 6 lands.

- [ ] **Step 1: Add failing contract/storage tests.** Reject renderer topic/evidence/URL/extra fields; reject a cross-document orientation ref; round-trip an origin through create/load/export; keep legacy sessions unchanged; bind one request once; reject same request with different IDs; reopen after repository restart; delete then reject same request while allowing a fresh request ID. Parse strict guide success/failure envelopes and reject extra fields/invalid recovery.
- [ ] **Step 2: Confirm failure.** Run `node node_modules/vitest/vitest.mjs run tests/unit/universe-contracts.test.ts tests/integration/session-storage.test.ts`. Expect failures for the missing schemas/methods, not environment/setup failures.
- [ ] **Step 3: Implement the interfaces above.** Keep preference validation and request-to-origin comparison inside repository methods. Call `bindUniverseHandoff` only from a caller-owned transaction; do not introduce a second persistence store. Preserve version 3 and ordinary lesson export format.
- [ ] **Step 4: Run the same tests.** Expect all selected tests passing, including origin preservation and tombstone behavior.

### Task 2: Adapt pinned snapshots into ordinary material with atomic publication

**Files**

- Create: `apps/desktop/src/main/universe/universe-study-material.ts`.
- Modify: `apps/desktop/src/main/documents/source-provenance.ts`, `apps/desktop/src/main/documents/document-service.ts`, `apps/desktop/src/main/documents/online-source-service.ts`, `apps/desktop/src/main/app.ts` (publication callback only).
- Create test: `tests/unit/universe-study-material.test.ts`.
- Test (existing): `tests/integration/document-import-atomic.test.ts`, `tests/integration/online-document-publication.test.ts`, `apps/desktop/src/renderer/materials/SourcePreview.test.tsx`.

**Interfaces**

- New `prepareUniverseStudyMaterial(object: UniverseObject): PreparedUniverseStudyMaterial` produces `{name, text, sha256, provenance, orientationRange:{start:0,end:number}}`. `sha256` equals the canonical UTF-8 text hash. No request ID, clock time, view transform, or random identity enters deterministic content.
- `UniverseSourceProvenance` is an explicit `provider:'universe'` variant containing version 1, adapter version, the full validated object without `cache`, `snapshotSha256`, and `normalizedSha256`. Hash a deterministic recursive key-sorted JSON serialization, preserving array order; reject nonfinite data via the existing object schema before hashing.
- Preserve the current Wikipedia validator as `wikipediaSourceProvenanceSchema` / `WikipediaSourceProvenance`; export the discriminated union as `sourceProvenanceSchema` / `SourceProvenance`. Update `PreparedStudySource` and its online cache/parser to use the Wikipedia-specific type/schema. Apply 8,192-byte Wikipedia versus 1 MiB Universe envelope limits on stage **and** read; verify snapshot/text hashes on reopening.
- Add `DocumentService.importPreparedText(prepared: PreparedStudySource | PreparedUniverseStudyMaterial, options?: {signal?: AbortSignal; finalize?: (records: DocumentPublicationRecord[]) => void}): Promise<DocumentManifest[]>`. Existing `importOnlineText(prepared, signal?)` delegates without changing its interface or behavior.
- Extend `DocumentPublication.commit(batchId, records, signal, finalize?)`. In `app.ts` call `finalize(records)` after document rows are saved and before the batch marker, inside the existing synchronous transaction. Reject a supplied finalizer when no publication service is configured. Execute it on reused/deduplicated material too.
- Extend the synchronous `DocumentService.getCreditEvidence(documentId)` return shape additively to `{credits: string[]; parent: {manifest: DocumentManifest; sections: DocumentSection[]}; parents?: unknown[]}`. For Universe, `parents` contains the separately safety-approved immutable provenance object; preserve the existing approved content `parent`. The `app.ts` notes callback adds `evidence.parent` and `...(evidence.parents ?? [])` to its existing returned parents list. Do not construct an unapproved combined wrapper as a provenance parent.

- [ ] **Step 1: Write failing adapter and publication tests.** Assert stable text/hash for identical snapshots with different cache state; different snapshot/version changes origin; canonical source/date/credit records remain intact; unknown is not zero; candidate is not confirmed; illustrative orbital assumptions remain explicit; text contains no raw curves/camera/media bytes. Test 1 MiB rejection, preserved 8,192-byte Wikipedia rule, surrogate-safe orientation ref, finalizer rollback, and finalization on reused material without deleting that preexisting material on failure.
- [ ] **Step 2: Confirm failure.** Run `node node_modules/vitest/vitest.mjs run tests/unit/universe-study-material.test.ts tests/integration/document-import-atomic.test.ts tests/integration/online-document-publication.test.ts`.
- [ ] **Step 3: Implement canonical material and provenance.** Start text with a required orientation block containing identity/revision, recorded investigation status, the object's actual assumptions, all investigation limitations, and always-needed numerical/model qualifications, plus fixed warnings distinguishing dated evidence from live observations or a new scientific run. Generic warnings alone cannot replace actual limitations. Keep this block at most 8 KiB UTF-8 and 12,000 UTF-16 code units; reject before publication if it cannot fit. Preserve actual measurements/uncertainties, claims, planet parameters with their assumptions, investigation verdict/reasons/limitations, and complete source metadata in subsequent labeled sections; keep relevant qualifications beside each fact. Do not interpret generated geometry as measured evidence.
- [ ] **Step 4: Implement the prepared-text publication seam.** Reuse staging, safety review, immutable extraction, existing journal recovery, and `existingDocumentIds: []`. Include provider/object/snapshot/adapter version in the material deduplication origin key. Resolve the final document/extraction identity from the actual publication records; no guessed UUIDs. Persist full provenance before promotion; run finalizer even with zero new directories. Recheck signal before commit; preserve committed material/session if cancellation arrives afterward.
- [ ] **Step 5: Preserve preview and notes attribution.** Keep SourcePreview using ordinary exact text excerpts. For Universe, `getCreditEvidence` asserts provenance approval and derives bounded human-facing credits from it, with complete unchanged attribution retained in local material/sidecar; use one source-identification credit per source (publisher + source ID + an explicit “Full attribution and rights are in the saved source material.” suffix), within existing 100 × 500 notes-credit bounds. Preserve provenance review on import/reopen through the existing document-review path, and implement the additive parents return/app wiring above. Do not force full rights into 20 × 500 manifest warnings. Wikipedia credits remain unchanged. Add preview assertions that source text is readable inert text and notes tests that the approved provenance actually reaches derivation parents.
- [ ] **Step 6: Verify.** Run the Step 2 command plus `node node_modules/vitest/vitest.mjs run apps/desktop/src/renderer/materials/SourcePreview.test.tsx tests/unit/lesson-notes-service.test.ts tests/integration/notes-safety-provenance.test.ts`. Expect passing rollback, dedupe, provenance-integrity, preview, and credit regressions.

### Task 3: Make topic planning source-aware and preserve required qualifiers

**Files**

- Create: `apps/desktop/src/main/universe/universe-lesson-evidence.ts`.
- Modify: `apps/desktop/src/main/ai/learning-plan-coordinator.ts`, `apps/desktop/src/main/ai/visual-story-planner.ts`, `apps/desktop/src/main/documents/source-index.ts`, `apps/desktop/src/main/app.ts` (evidence wiring).
- Modify: `packages/teacher/src/planner.ts`, `packages/teacher/src/index.ts`.
- Test (existing): `tests/integration/learning-plan.test.ts`, `tests/integration/supplied-source-regressions.test.ts`, `tests/integration/visual-story-generation.test.ts`.

**Interfaces**

- `LearningPlanCoordinator.Options` gains `planningEvidence?(session: LessonSession, signal: AbortSignal): Promise<{documentIds: string[]; excerpts: SourceExcerpt[]}>` and `validateSourceRef?(ref: SourceRef): void`. Public `planTopic({sessionId,level?})` is unchanged.
- `buildPlanningInstructions(sourceBacked = false): string` preserves ordinary topic rules; the true branch uses supplied evidence, exact source IDs/ranges, and qualified object identity.
- Extend `SourceIndex.retrieveEvidence` input with optional `requiredSourceRefs?: SourceRef[]`. Validate and include required ranges whole before optional retrieval within the existing 32 KiB budget. A required range that is invalid, exceeds an excerpt limit, or cannot fit fails rather than being shortened.
- New `createUniverseLessonEvidence({documents, documentStore, sourceIndex, safety})` returns a resolver `(lesson: LessonSession, query: string, signal?: AbortSignal) => Promise<{documentIds: string[]; excerpts: SourceExcerpt[]}>`. It validates origin against stored provenance/document/extraction/hashes, reviews material, supplies `orientationRef` as required, then resolves normal relevant refs. It never calls Universe latest/cache/network. Task 4 invokes it before roadmap; the normal app evidence callback uses it only when `lesson.origin?.kind === 'universe'`.
- In `buildLessonContext` use `session.origin.orientationRef` to locate its exact included excerpt, add it before optional concept/history/scene, and fail if absent or unable to fit with required experiment observation. Preserve the 64 KiB total. No new public teacher method signature or `SourceExcerpt` wire field is needed.

- [ ] **Step 1: Add failing tests.** Fake provider input must contain the selected source snapshot, saved learning preferences, and required orientation. Reject forged/cross-snapshot/out-of-supplied-range refs and unselected document IDs; require a source ref per concept in the source-backed branch. Normal topic tests still require empty source arrays. Test cancellation/provider changes save no plan. Test huge optional history cannot displace orientation; missing orientation and stale extraction fail before any provider call. Story generation must receive the same orientation and source refs.
- [ ] **Step 2: Confirm failure.** Run `node node_modules/vitest/vitest.mjs run tests/integration/learning-plan.test.ts tests/integration/supplied-source-regressions.test.ts tests/integration/visual-story-generation.test.ts`.
- [ ] **Step 3: Implement resolver and conditional planner.** Resolve evidence before building the safety task/provider input. Keep model/scope/identity/snapshot guards and two repair attempts; include reviewed evidence among safety provenance parents. Validate exact allowed documents and call both `assertSuppliedSourceRefs` and `validateSourceRef` for every generated ref. Preserve empty refs for ordinary topics. Bound complete planning JSON to 64 KiB, failing before generation if required input cannot fit.
- [ ] **Step 4: Wire existing teaching/story retrieval and enforce required context.** Reserve full orientation in SourceIndex and teacher context; optional content uses remaining budget. Validate the exact orientation ref/text in the final serialized `buildLessonContext` result, including its experimentObservation branch, before the provider call; do not merely trust retrieval order. `VisualStoryPlanner` must verify orientation in its final 64 KiB context immediately before generation. Existing LessonCoordinator supplied-evidence validation and source-based beat rules remain in force. Each relevant fact keeps local qualifiers; required orientation carries the global uncertainty/status rules.
- [ ] **Step 5: Verify.** Run the Step 2 command. Expect normal topic regressions, grounded planning, actual-supplied-range checks, cancellation, and mandatory orientation tests all passing.

### Task 4: Add the core IPC handoff admission and cancellation boundary

**Files**

- Create: `apps/desktop/src/main/universe/universe-lesson-handoff.ts`.
- Modify: `apps/desktop/src/main/ipc-router.ts`, `apps/desktop/src/main/app.ts`, `apps/desktop/src/preload/app-bridge.ts`, `apps/desktop/src/renderer/bridge.ts`.
- Create test: `tests/integration/universe-lesson-handoff.test.ts`.
- Test (existing): `tests/unit/intent-ipc-boundary.test.ts`, `tests/unit/ipc-boundary.test.ts`.

**Interfaces**

- `UniverseLessonHandoff` receives existing UniverseService, DocumentService, SessionRepository, and SafetyGate in its constructor. `begin(input: BeginUniverseLessonRequest, signal: AbortSignal, assertCurrent: () => void): Promise<LessonSession>` receives the sole per-request router guard and resolves/publishes one lesson; it performs no roadmap/provider teaching call.
- Core router `beginUniverseLesson` uses strict request parsing, existing trusted main-frame check, `requireTeachingModel`, `assertSelection`, and the admissions/cancelSafetyAdmission map. Reserve the request before the first asynchronous step. Same in-flight request and exact IDs share its promise; different IDs under the same request reject.
- Preload forwards `lc:beginUniverseLesson`. Browser fallback rejects with the existing desktop-only unavailable behavior; do not simulate creation. This command is not registered in feature-local `universe-ipc.ts`.
- `interrupt(sessionId)` also calls `services.planner?.cancel(sessionId)`. Document readiness gating includes handoff and source-backed `planTopic`.

- [ ] **Step 1: Write failing service/IPC tests.** Cover exact pinned lookup with `refresh` absent, no network fetch, trusted sender/main-frame rejection, malformed IDs/extra fields, mismatched snapshot/object, settings/model unavailable before publication, denied safety, snapshot/material publication failure, duplicate concurrent calls, restart replay, provider change/window close/cancellation before commit, and late cancellation after commit. Assert saved preferences captured at creation and no call to planner/startConcept/speech.
- [ ] **Step 2: Confirm failure.** Run `node node_modules/vitest/vitest.mjs run tests/integration/universe-lesson-handoff.test.ts tests/unit/intent-ipc-boundary.test.ts tests/unit/ipc-boundary.test.ts`.
- [ ] **Step 3: Implement admission and atomic creation.** Check durable mapping first, reusing a matching saved session; still review/access it through existing saved-lesson safety rules. For a new request, snapshot current provider identity/scope; resolve exact object with linked signal; build topic `Learn about ${object.name}` and material; authorize original learner intent with the resolved evidence, then call `importPreparedText`. Inside its synchronous finalizer recheck abort/alive/current provider/permit, derive `orientationRef` from actual section text and prepared range, create the session with current saved preferences and strict origin, write the request binding, and derive approved saved provenance. No awaits in this transaction. A thrown finalizer rolls back all SQLite writes and the importer's existing journal removes only new uncommitted directories.
- [ ] **Step 4: Complete cancellation wiring.** `cancelSafetyAdmission(requestId)`, provider-change cancellation, router dispose and window close abort the handoff signal and material import; they must not delete a committed lesson. Delete only the matching in-flight map entry in `finally`. Add regression that Pause/interrupt aborts roadmap, clears the job, and permits same-session retry without “already being prepared.”
- [ ] **Step 5: Verify.** Run the Step 2 command and `node node_modules/vitest/vitest.mjs run tests/integration/learning-plan.test.ts`. Expect all admission/rollback/idempotency/cancel tests passing with no generated beats and no external requests.

### Task 5: Add the bottom CTA and reuse the App lesson lifecycle

**Files**

- Modify: `apps/desktop/src/renderer/universe/UniverseWorkspace.tsx`, `apps/desktop/src/renderer/universe/universe.css`, `apps/desktop/src/renderer/App.tsx`.
- Test (existing): `apps/desktop/src/renderer/universe/UniverseWorkspace.test.tsx`, `apps/desktop/src/renderer/App.test.tsx`.

**Interfaces**

- UniverseWorkspace accepts `onLearnInCanvasAtlas?: (input: {objectId:string; snapshotId:string}) => Promise<void>`, `onCancelLearningHandoff?: () => void`, and `learningHandoffBusy?: boolean`. The child supplies only loaded identity; parent owns request IDs, auth checks, navigation and lesson state.
- Add App `beginUniverseLesson(input): Promise<void>` and a discriminated pending admission for topic versus Universe, sharing existing cancellation hooks and synchronous busy lock. Retain a failed logical handoff's request ID for the same selected object/snapshot. A selection change clears that retry identity; successful completion clears it, so a later intentional action gets a fresh ID.
- UI copy: footer `Continue learning about ${object.name}`, action `Learn in Canvas Atlas`, admission pending `Preparing lesson…`; existing roadmap preparation, failure/retry and Start Teaching copy stay unchanged.

- [ ] **Step 1: Add failing UI tests.** CTA is after guide/note dock, names the selected object, and passes exact loaded IDs for each supported kind. It is disabled for no object, object loading/error, settings inactive, or save/handoff pending. An outstanding guide request is canceled by the CTA and cannot apply late directives. Double click creates once. Selecting another object, navigating, settings, provider change or unmount cancels and prevents late redirect/error. Auth/model unavailable opens Settings without creating a session. Previous lesson checkpoint/save is awaited before handoff. Failed roadmap retries the same session; returned existing plan skips planning and preserves progress. Stale visual frame/source preview is cleared when adopting a new lesson.
- [ ] **Step 2: Confirm failure.** Run `node node_modules/vitest/vitest.mjs run apps/desktop/src/renderer/universe/UniverseWorkspace.test.tsx apps/desktop/src/renderer/App.test.tsx`.
- [ ] **Step 3: Implement selected-object action.** Add the bottom section only in the selected object workspace, after the existing dock. Keep catalog/search/viewport code and markup unchanged. During handoff make the child inactive to stop guide/sonification and pause the view using existing cleanup. Cancel on object scope changes; keep selection available after Settings/failure. Do not auto-save a new exploration or personal note as a prerequisite.
- [ ] **Step 4: Implement App orchestration.** Gate with current `teachingReady`, capture request and provider identity, enter the synchronous action lock, await existing `leave()` (pause/checkpoint/save), then call the bridge. Guard each await against request identity, selection generation, screen, settings, closing, and provider changes. Adoption resets scene/controls/selection/question/source preview/visual frame/presentation and simulation state, epochs/retry/accepted-beat state using the existing lifecycle. Redirect into `lesson`, refresh saved lessons, then run existing `prepareRoadmap` only when no plan exists. If a deduplicated session already has a plan, follow normal load/restore behavior. Keep Start Teaching explicit.
- [ ] **Step 5: Verify.** Run the Step 2 command. Require the existing “plans a topic before teaching” and “universe navigation” regressions to pass unchanged. Assert zero `startConcept`, speech, simulation generation or `sendMessage` calls before explicit Start Teaching.

### Task 6: Correct conversational guide validation and serialize recovery errors

**Files**

- Create: `apps/desktop/src/main/universe/universe-guide-errors.ts`.
- Modify: `apps/desktop/src/main/universe/universe-service.ts`, `apps/desktop/src/main/universe-provider.ts`, `apps/desktop/src/main/universe-ipc.ts`, `apps/desktop/src/main/ai/provider-manager.ts`, `apps/desktop/src/preload/app-bridge.ts` (result schema validation), `apps/desktop/src/renderer/universe/UniverseWorkspace.tsx`.
- Test (existing): `tests/integration/universe-guide.test.ts`, `tests/unit/universe-provider.test.ts`, `tests/unit/universe-ipc-boundary.test.ts`, `tests/unit/ai-provider-manager.test.ts`, `apps/desktop/src/renderer/universe/UniverseWorkspace.test.tsx`.

**Interfaces**

- Host-owned exact complete conversational answers, outer whitespace trimmed only:
  - `Hi! What would you like to explore?`
  - `Would you like to explore the model, the observations, or the sources?`
  - `Which part would you like me to explain?`
- `UniverseGuideError` is a main-only typed error carrying a fixed code; `toUniverseGuideFailure(error: unknown): Extract<UniverseGuideResult,{ok:false}>` emits only fixed safe copy/recovery. Use existing `publicPreparationFailure` for provider classifications. In ProviderManager preserve a parallel `Partial<Record<ProviderId, PublicPreparationFailure>>` readiness-failure record beside sanitized `errors`; set it from the original `refreshModels` failure, clear it with successful refresh/credential change, and reattach it using `preparationError` when `ensureReady` fails. Annotate genuinely missing connection/plan access as authentication and a successfully loaded catalog missing the selected model as model-unavailable, without changing ordinary public messages. Never turn a failed catalog transport/rate-limit request into a model-configuration error. The current `complete` path preserves provider errors directly. Unknown errors become safe `internal`, never raw remote bodies.
- `UniverseService.askGuide` continues to validate and return `UniverseGuideReply` internally. `universe-ipc.ts` wraps expected failures in `UniverseGuideResult` after sender/frame validation; strict invalid IPC request/sender failures still reject. Preload validates the result envelope and returns it; no reliance on serialized Error properties.
- Recovery mapping: `configuration → settings`; `format/provenance/transport/timeout/rate_limit/internal → retry`; `snapshot → reload`; `quota/cancelled/provider_changed/safety → none`. Cancellation/provider-changed responses are discarded under the existing request/selection guards. Preserve fixed public learner-safety copy via existing safety helpers. Unknown errors use a safe generic retry message, never guessed authentication advice.

- [ ] **Step 1: Add failing provider/service tests.** Each vetted template with `sourceIds:[]` and `directives:[]` succeeds; a prefix/suffix, mixed greeting/fact, arbitrary no-digit factual prose, unknown source ID, or any directive cannot use that exemption. Model `kind`/`needsCitation` extras fail strict schema. Keep canonical fact success and forged citation/property/unit/number/executable/directive rejection tests. Assert exactly one provider generation per ask, including failure.
- [ ] **Step 2: Add failing IPC/UI tests.** JSON round-trip each failure envelope through mocked `ipcRenderer.invoke`; provenance failure retains question and shows Retry without Settings; configuration shows Settings; timeout/rate limit retain draft and safe retry; snapshot reload is explicit; provider change/cancel cannot append stale reply/error. Test actual ProviderManager `ensureReady` after fake catalog transport/auth/rate/model-absence failures, not only pretyped guide errors. Save failure before guide call displays local save recovery and makes no provider request. Untrusted frame cannot obtain a result envelope.
- [ ] **Step 3: Confirm failure.** Run `node node_modules/vitest/vitest.mjs run tests/integration/universe-guide.test.ts tests/unit/universe-provider.test.ts tests/unit/universe-ipc-boundary.test.ts tests/unit/ai-provider-manager.test.ts apps/desktop/src/renderer/universe/UniverseWorkspace.test.tsx`.
- [ ] **Step 4: Implement narrow exception and typed main errors.** Add the exact templates to guide instructions. Check all supplied IDs for snapshot membership; only an exact registry member with no directives may omit citations. Run existing executable/numeric/directive validation for every accepted reply. Distinguish invalid shape, provenance, unavailable snapshot, timeout, cancellation and provider-change at their original main-process boundaries. Reuse provider failure metadata for auth/model/rate/quota/transport; do not infer error kind from user-visible strings. Do not add repair calls, fabricate citations, strip unsupported numbers, or treat digit-free prose as fact-free.
- [ ] **Step 5: Implement envelope and error-specific UI.** Change the renderer-local bridge signature to `UniverseGuideResult`. Read `result.ok` before appending a reply; preserve draft on failure and render recovery from the validated enum. For `retry`, call the ordinary ask flow with a new guide request ID only after a user click. For `reload`, reload the same pinned selected snapshot without silently changing revision. A save failure remains a local distinct message and never suggests model Settings.
- [ ] **Step 6: Verify.** Run the Step 3 command. Expect all factual validators preserved, accepted pure templates, one generation maximum, and correctly differentiated recovery after an actual JSON transport round-trip.

### Task 7: Verify the combined offline handoff and document the result

**Files**

- Create test: `tests/integration/universe-learning-flow.test.ts`.
- Create Electron E2E: `tests/e2e/universe-learning-handoff.spec.ts`.
- Create test-only native fixture: `tests/fixtures/native-universe-handoff.ts`; reuse `tests/fixtures/safety-classifier.ts` and the real-provider transport fixture patterns in existing `tests/e2e/ai-providers.spec.ts` / `tests/fixtures/native-safety.ts`.
- Modify tests only as required: `apps/desktop/src/renderer/App.test.tsx`, `tests/integration/universe-lesson-handoff.test.ts`.
- Modify documentation after implementation: `DESIGN.md`, `UX-CONTRACT.md`, `docs/universe-implementation.md`.
- Create after implementation: `docs/universe-learning-handoff-validation.md`.

**Interfaces**

- Integration tests use real local SessionRepository/DocumentService/UniverseService, the new handoff service, real LearningPlanCoordinator, and fake provider responses, with a temporary directory and a fetch stub that throws on any request. The new E2E runs the built development Electron main entry against an isolated profile, actual preload/IPC/persistence, and synthetic provider HTTP responses; it does not replace `beginUniverseLesson` or `planTopic` with mocked bridge methods.

- [ ] **Step 1: Add a failing connected-flow regression.** Select a bundled object by exact IDs, begin once, create a cited plan using the supplied source ranges, reload stores, and assert same origin/provenance/required orientation and roadmap survive. Repeat with a recorded candidate and a refreshed locally seeded system snapshot; ensure candidate remains candidate and the older pinned snapshot survives a later local refresh. Assert zero external fetches and no concept start until an explicit test invocation.
- [ ] **Step 2: Add failure/retry assertions.** Fail planning once, then retry `planTopic` on the same session; assert one lesson/material identity and unchanged origin. Replay the handoff request after the plan exists and assert the UI path does not replan. Exercise deletion tombstone, publication failure, and post-commit canceled navigation through existing task fixtures rather than adding a new generic harness.
- [ ] **Step 3: Run the focused combined checks.** Run `node node_modules/vitest/vitest.mjs run tests/integration/universe-learning-flow.test.ts tests/integration/universe-lesson-handoff.test.ts tests/integration/learning-plan.test.ts tests/integration/supplied-source-regressions.test.ts tests/integration/visual-story-generation.test.ts tests/integration/universe-guide.test.ts tests/unit/universe-contracts.test.ts tests/unit/universe-provider.test.ts tests/unit/universe-ipc-boundary.test.ts apps/desktop/src/renderer/universe/UniverseWorkspace.test.tsx apps/desktop/src/renderer/App.test.tsx`. Expect all selected files passing, no unhandled rejection, no temporary fixture leakage, and zero network/provider calls beyond the fakes.
- [ ] **Step 4: Run static verification once.** Run `npm run typecheck`. Run `node node_modules/eslint/bin/eslint.js` with the explicit changed `.ts` / `.tsx` paths from Tasks 1–6 and their changed tests; do not lint an unquoted shell expansion on Windows. Resolve findings introduced by this patch; report unrelated preexisting failures without broadening scope.
- [ ] **Step 5: Implement the isolated native fixture and E2E.** `installNativeUniverseHandoff(app: ElectronApplication): Promise<void>` installs test-only fake catalog, safety-classifier, roadmap, story/teaching, and guide responses using the existing native provider interception pattern, and denies every other HTTP/fetch request. Use a fresh `mkdtemp` directory below `.test-tmp/universe-learning-handoff`, set `LIVING_CANVAS_USER_DATA` to it, remove `ELECTRON_RUN_AS_NODE` from the child environment, and launch only `apps/desktop/out/main/app.js` with bundled development Electron; ignore packaged-executable override variables. Install interception before connecting a fake Groq credential. Synthetic plan refs must be copied from actual received material evidence. Assert one session/roadmap after CTA, zero story/teaching requests before Start Teaching, then click Start Teaching and observe the normal generated lesson. Cover one failed planning request plus explicit same-session Retry roadmap, a guide greeting, source preview, narrow-width footer, and isolated restart with pinned origin. Collect page errors and unexpected-network counts; close all test windows in `finally`. No production testing backdoor or user-profile access.
- [ ] **Step 6: Run production build and the isolated scenario after implementation.** Run `npm run build`, then `node node_modules/@playwright/test/cli.js test tests/e2e/universe-learning-handoff.spec.ts --workers=1`. Expect build success, the E2E passing with no page errors/unexpected network, and proof of the explicit Start Teaching gate. These commands are for the authorized implementation phase; do not run them while delivering this plan.
- [ ] **Step 7: Record observed validation.** Write exact commands, test counts, tested failure/race cases, remaining limitations, and confirmation that catalog/search/rendering and explicit Start Teaching are preserved in the validation document. Distinguish the successful development build/isolated test launch from unperformed packaging/installed-app relaunch. Record that no live provider, user-library mutation or commit was performed. Review the final diff for accidental changes outside the file map.
- [ ] **Step 8: Update the existing product documentation narrowly.** Add the verified bottom-footer handoff, pinned source transfer, explicit Start Teaching gate, and guide recovery distinctions to `DESIGN.md`, `UX-CONTRACT.md`, and `docs/universe-implementation.md`. Preserve earlier delivery/validation history; identify the new behavior and link its validation record instead of rewriting old test claims. Check that all three documents agree with the implemented copy and lifecycle.

## Completion Criteria

- One bottom CTA transfers the current loaded object's pinned evidence into one ordinary source-backed lesson and automatically prepares its roadmap.
- The user reaches the current Canvas Atlas lesson UI and chooses Start Teaching; normal topic/course/search/observatory behavior remains intact.
- Atomic creation, strict trust boundaries, source/status/qualifier preservation, same-request retry, cancellation, and deletion behavior are covered by focused offline tests.
- Vetted greetings work without fabricated citations; all factual guide replies retain existing validation, and errors offer the correct recovery after Electron serialization.
- Focused tests, typecheck, production build and isolated native E2E pass; changed-file lint is resolved, and validation is documented. Packaging or relaunching the installed application requires a separate explicit user instruction; no commit is implicit.
