# Universe to Canvas Atlas: learning-flow audit

Read-only implementation planning audit, 2026-11-14. No product code changed; no provider, classifier, paid model, or live upstream calls were made. Scope: a bottom-of-workspace “Learn in Canvas Atlas” action for the currently selected, already listed Universe object. Preserve existing search, observatory, roadmap preview, teaching, and history behavior.

## Existing contract and lifecycle

All file references below are relative to the repository root; line numbers describe the audited checkout.

| Concern | Evidence | Consequence |
|---|---|---|
| Selected object and exact source revision | `apps/desktop/src/renderer/universe/UniverseWorkspace.tsx:58`, `:76–93`; object contains `id` and `snapshotId` | Handoff captures the selected loaded object revision; never re-search, select the first result, or silently refresh. |
| Existing source snapshot lookup | `apps/desktop/src/main/universe/universe-service.ts:59–61`, `:87–93` | Main can resolve an exact snapshot and check its `objectId`; renderer must send only IDs. |
| Existing topic start | `apps/desktop/src/renderer/App.tsx:659–675` | Safety-admitted session creation precedes redirect to `lesson`, then `prepareRoadmap`. |
| Roadmap creation | `App.tsx:636–657` | Existing loading and retry UI can handle handoff planning; no new learning screen is needed. |
| Roadmap preview is separate from teaching | `packages/teacher/src/planner.ts:8–10`; `App.test.tsx:703–716`; `learning/LearningWorkspace.tsx:7–11` | Automatically create a roadmap, then retain the existing Start Teaching action. Do not automatically call `startConcept`. |
| Teaching begins through existing request tracking | `App.tsx:850–864`; `main/ai/lesson-coordinator.ts:53–64` | First concept, selected model, safety admission, progress, narration, visuals and assessment keep using their existing pipeline. |
| Existing persisted lesson fields | `packages/protocol/src/core.ts:192–205`; `storage/session-repository.ts:24–43` | No Universe origin or pre-plan material IDs currently exist. A name-only topic loses provenance. |
| Existing bridge | `core.ts:231–232`, `:262–263`; `preload/app-bridge.ts:18`, `:29` | `createSession(topic, requestId)` does not accept source information. Its request ID currently cancels safety admission; it is not durable idempotency. |

## Recommended narrow entry point

Add a typed main-process command, for example:

```ts
type BeginUniverseLessonRequest = {
  requestId: string;
  objectId: string;
  snapshotId: string;
};
beginUniverseLesson(input: BeginUniverseLessonRequest): Promise<LessonSession>;
```

The feature returns a normal saved lesson. App then invokes unchanged `planTopic({sessionId})`, unless the returned lesson already has a roadmap. The command itself must not generate a roadmap, emit teaching beats, prepare speech, or start a concept. Keep one existing planner and one teaching pipeline.

The IPC request schema must be strict, use `universeIdSchema`, and reject extra topic/evidence/URL/path/provider fields. Main resolves the exact trusted snapshot and constructs the lesson topic and bounded source material. A label such as “Learn about Crab Pulsar” is sufficient; do not encode evidence JSON into the 6,000-character topic string (`core.ts:20`). For a candidate, keep the object name and its recorded classification intact.

A persisted optional lesson origin can identify the pinned Universe object/snapshot and internal material document IDs. It must be assigned by main and included in the saved session before its safety provenance is derived. Existing sessions omit it unchanged. The storage audit determines whether a small request table or existing preference-marker pattern is preferable for durable deduplication; no new general-purpose workflow store is required.

## Preserve source context through existing materials

Preferred path, coordinated with the storage audit: deterministically adapt the pinned Universe snapshot into internally generated readable material, using the existing DocumentService / DocumentRepository / SourceIndex / SourceRef facilities. Do not introduce parallel beat citation types, fake Wikipedia provenance, a course picker, or a second teaching engine.

Keep real object names, aliases, source identifiers, canonical URLs, snapshot IDs/hashes and dates, measured/derived/illustrative/unknown distinctions, uncertainty, candidate/confirmed/rejected/flagged status, investigation limitations, and simulation assumptions. Exclude media bytes and large light-curve arrays from planning evidence. Do not claim the adapter downloaded complete source articles or performed a new scientific investigation. Store source credits using the document service’s proper internal provenance/credit seam so later notes can retain them (`main/app.ts:111`).

The existing learning path supports this after roadmap acceptance:

- `main/app.ts:112–117` retrieves evidence from `plan.sourceDocumentIds`, prioritizing the active concept’s source refs.
- The same resolver reaches both `VisualStoryPlanner` and `LessonCoordinator` (`app.ts:121–122`). No new teacher signature is necessary when supplying real `SourceExcerpt[]`.
- `packages/teacher/src/index.ts:49–100` builds source-aware teaching context, bounded to 64 KiB; `:9–10` verifies citation ranges. `visual-instructions.ts:33` treats source text as untrusted evidence and prohibits invented source references.
- `main/ai/visual-story-planner.ts:25–40` already consumes evidence and validates claim citations; `lesson-coordinator.ts:283–296` consumes retrieved and actually included evidence.
- `LearningWorkspace.tsx:11` already renders View source actions. Existing SourcePreview can show the internal readable text; original source link presentation is a small separate provenance decision for the storage/UI audit.

However, planning is currently deliberately source-free:

- `learning-plan-coordinator.ts:10` has no evidence resolver.
- `:26` gives safety the lesson and learner needs; `:30` sends only topic, saved preferences, and optional level to the model.
- `:45` rejects all document IDs/source refs.
- `packages/teacher/src/planner.ts:10` requires empty citations.

Make this one coordinator conditionally source-aware when the saved origin declares internal material IDs. Suggested main-only dependency:

```ts
planningEvidence?(session: LessonSession, signal: AbortSignal): Promise<{
  documentIds: string[];
  excerpts: SourceExcerpt[];
}>;
```

Load and review saved internal material before making the planning call. Include the bounded evidence in the safety task and provider context. Preserve the existing source-free branch byte-for-byte in behavior. In the source-backed branch, require the exact selected document IDs and validate every concept ref against both the supplied excerpts (`assertSuppliedSourceRefs`) and persisted document sections. Require real source refs per grounded concept. Reuse the validation pattern in `course-coordinator.ts:68`, `:83–86` without invoking course planning or its course UI. Keep the existing two repair attempts.

Material status and astronomy cautions need to survive retrieval. A candidate/unknown/illustrative warning buried in an optional section can disappear when a later concept retrieves different excerpts. Ensure a compact orientation/limitations excerpt is always supplied or repeat the relevant qualifications in each authoritative section. Do not imply ordinary general explanations are direct observations of the selected object.

`ipc-router.ts:219–225` currently waits for document readiness only for material commands and existing teaching commands. Extend its readiness logic to source-backed topic planning and the new entry point; `planTopic` is currently absent.

## Renderer handoff sequence and races

1. Expose a callback from `UniverseWorkspace` to App, for example `onLearnInCanvasAtlas({objectId,snapshotId})`. Add the button at the bottom of the selected-object workspace; show the selected object’s name beside the action.
2. Disable handoff when there is no object, object loading/error is active, settings are open, or a handoff/save is in flight. Old `object` remains mounted while a different selection loads (`UniverseWorkspace.tsx:78–93`), so testing only `Boolean(object)` is insufficient.
3. Gate with App’s `teachingReady` predicate, including API providers (`App.tsx:36`, `:253–256`). If unavailable, open Settings, retain the selected object, and make the user’s explicit retry create the lesson. Do not create an orphan lesson before discovering that no model is available.
4. Capture IDs, a request token, connection identity, and a selection generation synchronously. App connection identity is `[teachingProvider, teachingRevision, model]` (`:129`). Child selection changes increment `scope` (`UniverseWorkspace.tsx:78`); integrate handoff cancellation with this scope.
5. Quiesce the Universe guide/sonification/animation before handoff; the existing `active=false`/unmount cleanup already stops guide work and pauses the view (`UniverseWorkspace.tsx:120–122`). Cancel an in-flight guide rather than allowing its late directives to change the selected object during admission. This action does not need to automatically save an unrelated personal note or create an extra saved exploration.
6. In App, call the existing leave/pause/save lifecycle before replacing the lesson: `App.tsx:604–614`. Awaiting it preserves previous narration/checkpoints/canvas edits. Preserve its failure behavior: if the old lesson cannot save, do not redirect or create a new lesson behind the failed action.
7. Await `beginUniverseLesson`; check current request, selected IDs/generation, screen, settings state, provider identity, and closing state after every await. Navigation/settings/unmount/selection change must invalidate the request and cancel the matching main admission. Do not apply late success or error to a later selection.
8. Adopt the normal lesson, reset the existing presentation/session state, and redirect to `lesson`; then call `prepareRoadmap`. Reset stale `visualFrame`, source preview, and old presentation state as well as scene/controls. `load` and course startup already explicitly clear visual frame (`App.tsx:697–703`, `:952`); blindly copying only `startLesson` can leave a previous visualization visible.
9. Refresh saved lessons after session creation even if planning fails. Show the existing roadmap error/retry on that same lesson. No automatic repeat loop or duplicate session creation is needed.

Keep orchestration inside App. UniverseWorkspace should not directly manage lesson state, call `startConcept`, synthesize provider prompts, or navigate through an imitation topic form. A small shared “adopt created lesson” helper is reasonable only to keep the direct and normal start reset logic consistent; avoid extracting unrelated App machinery.

## Cancellation and idempotency details

- App’s synchronous `busyAction` lock prevents repeated action dispatch (`App.tsx:591–601`). React busy state alone is not sufficient for double clicks.
- Existing `safetyAdmission` is topic-specific and its `current()` requires `screen === 'topic'` (`:50`, `:666–667`). Extend it to a discriminated topic/Universe admission or add a narrowly scoped handoff ref; do not call the topic submit function with synthetic form state.
- Existing cancel-on-navigation/settings/auth/unmount hooks are at `:131–136`, `:385–390`, `:447`, `:628–629`, `:953`. They must include the new admission and release only its matching busy action.
- `cancelSafetyAdmission(requestId)` cancels the existing IPC admission controller (`ipc-router.ts:43–51`, `:172`). Reuse that cancellation surface for the new command if it participates in the same admission map. If an internal document import is used, connect its cancellation signal too; canceling only the UniverseService request map does not cancel DocumentService publication.
- Main should validate teaching readiness/provider identity before asynchronous safety/material preparation and again immediately before commit (`ipc-router.ts:69–79`). The safety task should contain the original fixed learner intent and resolved pinned material as evidence, never guide-generated narration.
- Publish material, create the lesson with captured preferences, attach origin, and persist the request-to-session mapping in one synchronous SQLite commit callback after all asynchronous checking succeeds. Recheck abort, window/dispose, provider scope and permit inside this transaction. Do not perform asynchronous model or file network work inside the transaction. Follow the DocumentService journal/publication seam described by the storage audit.
- A canceled operation before commit creates no lesson/mapping. If commit won the race, retain the saved lesson and mapping; ignore the late redirect. Do not delete a successfully created user lesson to simulate rollback.
- Duplicate in-flight requests for the same `requestId` and exact IDs should share the operation/result; duplicate completed requests return the existing lesson. Reusing a key with different IDs must reject. Do not implement this using the current behavior of cancel-and-replace admissions, which is not deduplication.
- Retain the same request ID for retrying one failed logical handoff. A new deliberate action after success may create a new lesson. Handle a mapping to a deliberately deleted lesson explicitly instead of silently reusing or recreating it.
- If a deduplicated response already has `plan`, skip `prepareRoadmap` and use normal loading/restoration. `learning-plan-coordinator.ts:44` otherwise increments version and `session-repository.ts:126–128` resets concept progress/playback. A retry must not invisibly replan a studied lesson.
- **Existing narrow cancellation gap:** `ipc-router.ts:178` handles `interrupt` via safety/coordinator/notes only; add `services.planner?.cancel(sessionId)`. App Pause preempts a start/roadmap (`:594–610`), but the current planner can remain in flight until its next guard; an immediate retry may see “already being prepared.” Cancellation should actually abort the planner and release its job map.
- Existing planner guards already reject stale provider/model/scope and changed approved lesson snapshots (`learning-plan-coordinator.ts:21–28`), and model changes cancel planner jobs (`main/app.ts:139`). Extend these to origin/material identity rather than weakening them.

## Focused test plan

Use fake providers, temporary local stores, and deferred promises. No paid or live calls.

1. `renderer/universe/UniverseWorkspace.test.tsx`: button targets the current loaded exact snapshot for every supported object kind; old object during loading/error cannot launch; double click is single-flight; selecting another object or opening Settings cancels/ignores late handoff; guide cleanup occurs.
2. `renderer/App.test.tsx`: successful action creates one session and one roadmap without typing a topic or calling `startConcept`; shows existing Start Teaching. Prior lesson pause/checkpoint/save precedes new creation. Disconnected/unavailable model opens Settings without creation. Provider change/navigation/unmount invalidates late admission. Planning error leaves saved lesson with Retry roadmap; retry does not create a second lesson. Already-planned deduplicated return skips replan and restores progress. No stale prior canvas/source preview leaks.
3. `tests/unit/intent-ipc-boundary.test.ts` or a new focused handoff IPC test: strict IDs-only contract; untrusted sender rejected; missing/mismatched snapshot rejected; cancellation before commit produces no saved lesson; provider change/closing/denied safety cannot publish; exact duplicate request returns same lesson; mismatched request reuse rejects; post-commit retry survives process restart.
4. `tests/integration/learning-plan.test.ts`: source-backed lesson uses actual pinned evidence and saved preferences; refs/documents are exact and bounded; fabricated refs/no-source refs repair then fail; normal topic remains source-free. Provider cancellation and pause do not save stale plans. Test all object kinds and candidate/unknown/illustrative warnings through representative fixtures rather than special hardcoded astronomy plans.
5. Teacher/story integration tests: accepted roadmap refs retrieve the same saved evidence after restart and Universe cache refresh; source validation still rejects invented citations; no need to modify teaching APIs. Verify required uncertainty/status qualifications cannot be dropped by evidence selection.
6. One native offline e2e: listed object -> bottom CTA -> roadmap -> explicit Start Teaching, plus failure/retry using the same saved lesson. Existing navigation tests (`App.test.tsx:1505–1513`) and explicit roadmap-before-teaching test (`:703–716`) remain regression anchors.

## Remaining decisions for the implementation plan

The user’s scope is sufficient to proceed without asking about search or a new learning UX. Resolve internally: exact bottom CTA label; whether duplicate request mapping uses an additive small table or existing preference-marker convention; explicit behavior for a deleted mapped lesson; compact origin schema and document-credit representation; selection handoff callback cancellation mechanism. None justifies expanding the feature into general astronomy discovery, automatic teaching, full source downloads, or a new provider workflow.
