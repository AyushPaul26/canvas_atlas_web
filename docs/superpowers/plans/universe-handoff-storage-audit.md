# Universe handoff: storage and provenance audit

Read-only implementation audit, 2026-11-14. No production changes, test execution, network calls, or provider calls were performed. Paths below are relative to `living-canvas`.

## Recommended boundary

Use `beginUniverseLesson({requestId, objectId, snapshotId})` to resolve the exact selected object in main, prepare one deterministic source material, and atomically create an ordinary lesson with an immutable origin association. Return that session to the existing roadmap preview and Start Teaching flow. Extend the existing `planTopic` implementation with a conditional source-backed branch for this stored origin. Do not create a course or a second lesson UI.

The source material adapter should use existing document sections and `SourceRef` citations. Retain an immutable, versioned Universe origin alongside it. Neither an object name alone nor an origin JSON object alone participates in the current lesson citation system.

| Approach | Actual effect | Assessment |
| --- | --- | --- |
| `createSession(object.name)` | Creates ordinary topic session; planner deliberately requires empty source arrays. Teacher receives topic truncated to 300 characters. | Does not carry object identity, dates, candidate status, facts, or verifiable citations. |
| Put a large JSON/text context in `topic` | Hits learner-request and context truncation; still has no canonical document references. | Wrong persistence and trust boundary. |
| Add immutable Universe context only | Can preserve facts and origin, but needs new citation/preview/retrieval/notes machinery or stays uncitable. | Useful metadata, insufficient alone. |
| Immutable origin + internal material adapter | Reuses source validation, retrieval, source preview, notes credits, accepted plans, and ordinary lesson playback. | Smallest complete source-backed route. |

## Current contracts and persistence

- `packages/protocol/src/universe.ts` defines strict `universeObjectSchema`: `id`, `name`, `aliases`, `kind`, `snapshotId`, `relatedObjectIds`, `measurements`, `claims`, `sources`, `media`, `assumptions`, `visual`, optional `investigation`, optional presentation-only `cache`.
- Each `UniverseSource` contains `id`, `publisher`, `title`, `canonicalUrl`, separate nullable `observedAt` and `publishedAt`, non-null `retrievedAt`, `contentHash`, `credit`, `rights`, `snapshotId`. Validation rejects duplicate source IDs, unresolved references, and source/object snapshot mismatches.
- `UniverseMeasurement`: `key`, nullable `value`, `unit`, `basis: measured|derived|illustrative|unknown`, nullable `{lower,upper}` uncertainty, `sourceIds`. Unknown means null, never zero. Schema currently allows zero source IDs on a measurement, so the adapter cannot silently call every numeric value source-verified.
- `UniverseInvestigation`: `tic`, `status: candidate|confirmed|rejected|flagged`, `recordedAt`, `upstreamRevision`, `upstreamPath`, `model`, `verdict`, `reasons`, `limitations`, `sourceIds`, optional-through-null light/folded curves, `periodDays`, `epochBTJD`.
- `apps/desktop/src/main/universe/universe-store.ts`: immutable snapshot files keyed by hash of snapshot ID; `putObject(object, promote=true)` rejects conflicting bytes; `promote=false` preserves latest pointer. Saved explorations are separate JSON files. It does not open the lesson database.
- `UniverseService.getObject(raw, outer?: AbortSignal)` in `universe-service.ts:87` resolves the supplied snapshot and checks object identity before any latest/refresh path. Use `{objectId,snapshotId}` without refresh. Do not fetch a newer object during handoff.
- `getObject` adds `cache`; remove that presentation state when hashing/copying immutable scientific context. Pinned lookup currently reports cache status `bundled` regardless of the original retrieval route; this is not a scientific date or freshness guarantee.
- Bundled snapshots begin in memory, while refreshed and saved snapshots are persisted. A handoff must either stage its required immutable provenance with the material or explicitly pin the original snapshot. Do not assume a bundled seed remains available in all future app versions.
- `apps/desktop/src/main/universe-ipc.ts:8`: feature IPC verifies the exact trusted window/main frame and strictly parses requests and returned DTOs. New handoff accepts IDs only, not renderer-supplied facts, source URLs, paths, or document text.
- `apps/desktop/src/main/storage/database.ts:5`: current `DATABASE_VERSION=3`; sessions store a JSON snapshot. Version 2 introduced documents/sections/plans; version 3 added story/rubric/adaptive tables. Existing migrations make `.v1.bak`/`.v2.bak` backups only when migrating an existing corresponding version.
- `SessionRepository.create(topic, preferences?)` (`session-repository.ts:24`) writes a new random-ID session. `load` at line 35 restores plans/progress. `savePlan` at line 130 verifies every plan reference against `document_sections` and rejects mutation of an accepted plan version. `export` at line 258 emits `{format:'living-canvas-lesson',version:1,lesson:load(id)}`.
- `LessonSession` (`packages/protocol/src/core.ts:192`) currently has no origin/material-before-plan field. `LearningPlan` (`learning.ts:10`) has `sourceDocumentIds` and per-concept `sourceRefs`; refs must belong to declared documents.

## Existing source machinery to reuse

- `SourceRef` (`packages/protocol/src/documents.ts:6`) is `{documentId, extractionVersion, sectionId, page?, start, end}`. Offsets are UTF-16 code units of exact canonical extracted text. `assertSourceRef` rejects missing sections, stale versions, out-of-range spans, wrong pages, and surrogate-pair splits.
- `DocumentRepository.saveDocument(manifest, sections)` uses the same SQLite connection, validates ownership/size, and prohibits changing an existing extraction version (`storage/document-repository.ts:8`). A new snapshot or adapter serialization version must not overwrite old section bytes.
- `DocumentService` stores `original`, `manifest.json`, `sections.json`, and optional provenance in private material directories. It has staging, an `.imports` journal, atomic directory promotion, and a synchronous publication callback. `getSections`, `getSourceExcerpt`, `getSourcePreview`, `getCreditEvidence` require approved material.
- `DocumentService.importOnlineText(prepared, signal?)` (`documents/document-service.ts:155`) is the closest reusable path, but `PreparedStudySource` / `SourceProvenance` are strictly Wikipedia-specific. Do not cast or mislabel Universe data as that shape.
- `source-provenance.ts:7` only accepts provider `wikipedia`, language `en`, page/revision IDs, its pinned URL, CC BY-SA license, and normalization `mediawiki-plain-v1`; its file reader caps the envelope at 8192 bytes. An explicit discriminated Universe provenance variant or separate typed Universe provenance envelope is required. Preserve existing Wikipedia validation unchanged.
- `DocumentService.importPathsInternal` at line 171 deduplicates by canonical hash, selected PDF ranges, and origin key. Add an explicit Universe origin key containing snapshot identity and adapter version. Include these in deterministic canonical text too. Reusing a local file with coincidentally identical bytes must not erase origin.
- Prepared Universe text must use `existingDocumentIds: []`, as the existing online path does. Plain import defaults to all existing documents and would incorrectly hit the five-material course cap for unrelated library files.
- Text is limited to 1 MiB; per-section text is split into at most 200,000 UTF-16 code units. Reject oversized material before publication; do not silently truncate evidence, assumptions, or source credits.
- `SourceIndex.retrieveEvidence({documentIds, query, sourceRefs?}, budgetBytes=32*1024)` (`documents/source-index.ts:50`) prioritizes exact concept refs, then bounded lexical/FTS excerpts. Teacher context has a separate 64 KiB cap. Origin restrictions and critical caveats must accompany relevant evidence rather than live only at the tail of a long material.
- `app.ts:112-122` retrieves evidence from `lesson.plan.sourceDocumentIds`, checks materials, requires source-backed beats to cite selected docs, and validates exact refs. `LessonCoordinator` additionally checks refs against excerpts actually supplied after context truncation. `assertSuppliedSourceRefs` (`packages/teacher/src/index.ts:9`) validates containment, not scientific entailment.
- `LearningPlanCoordinator.planTopic({sessionId,level?})` (`learning-plan-coordinator.ts:18`) currently sends topic/preferences/level only and rejects document refs at line 45; `packages/teacher/src/planner.ts:10` requires empty source arrays. Both need a conditional source-backed path, preserving current topic behavior. Resolve document IDs from saved origin before a plan exists; do not accept IDs from the renderer during planning.
- Do not route through `CourseCoordinator.planCourse` merely to obtain citations: it performs summary and outline inference and creates a course with multiple lesson assignments, which changes the requested flow unnecessarily.

## Proposed durable shape (planning recommendation)

Add a strict, versioned optional `LessonSession.origin` discriminated by `kind:'universe'`, containing `requestId`, `objectId`, `snapshotId`, `snapshotSha256`, `adapterVersion`, `documentId`, `extractionVersion`, and captured-at time. It may include a bounded source/evidence metadata projection for exported origin readability; scientific dates stay inside the saved source metadata and are never replaced by captured-at.

The document-side Universe provenance should bind `objectId`, `snapshotId`, immutable snapshot hash, adapter version, canonical text hash, and the exact original `UniverseSource[]`. Persist the needed immutable snapshot/projection with material staging before publication so source re-opening does not depend on mutable latest state. A small binding alone is insufficient if it points to a bundled snapshot that is never written to disk.

Canonical material sections should preserve:

1. Selected object identity, kind, aliases, exact snapshot, and explicit scope.
2. Claims with their source IDs; measurements with units, basis, null unknowns, and uncertainty.
3. Planet parameters with per-planet assumptions and epoch scale/meaning. NASA's existing `basis:'measured'` planet record also contains illustrative default angles/phase and sometimes circular/edge-on fallbacks; do not teach all its fields as measured.
4. Investigation status, recorded time, upstream path/revision, recorded model/verdict/reasons, limitations, and BTJD meaning. The bundled TIC 71503196 record is a candidate; its model verdict explicitly may be wrong and was not rerun.
5. Object/model assumptions, and each source's publisher/title/URL, observed/published/retrieved dates, original content hash, credit, and rights.
6. Clear separation of observation, illustration, and sonification metadata if included. Camera coordinates, display scale, animation time, beam angles, and rendered geometry are not new measurements.

Keep candidate status and relevant limitations in the same supplied excerpt as its numerical claims, or explicitly prepend a short required qualifier excerpt on each retrieval. An unrelated source-catalog section is easy to omit under retrieval budgets. Neither a valid source span nor a safety approval proves an astronomy claim true.

The source content hash in `UniverseSource` identifies the upstream snapshot payload; the material's SHA-256 identifies the adapter's canonical text. Store both with different names. Refreshing the same object produces a new snapshot/document origin; it must not rewrite the prior lesson's evidence.

## Atomic publication, cancellation, and retry

Existing `DocumentPublication.commit(batchId,records,signal)` is configured in `app.ts:83` as `store.transaction`: save documents/sections, write `document-import:${batchId}` marker, check abort. Recovery reads that marker and rolls back newly owned directories when publication did not commit.

Minimal extension: an internal optional synchronous `finalize(records)` callback in the prepared-import publication path. Invoke it inside that existing SQLite transaction after documents are saved and before the batch marker. It must never cross IPC and must contain no awaits. A Universe coordinator's finalizer checks abort, active request, current provider/identity, and current safety permit, creates the session with saved preferences and origin, and writes the request-to-session mapping. A thrown finalizer rolls back documents, session, mapping, and marker together; the existing importer then removes uncommitted promoted files.

If this is implemented as `DocumentPublication.commit(batchId,records,signal,finalize?)`, the no-publication/test path must reject a finalizer rather than run a non-atomic fallback. Run the finalizer even when all input documents deduplicated and no new directory/journal was required. Bind the final origin to the actual returned/reused document ID, not a guessed ID.

- Reserve an in-flight entry keyed by request ID before asynchronous safety/model readiness. Same ID + same object/snapshot shares its promise/result; same ID + different pinned IDs fails.
- Forward one linked AbortSignal through admission, resolving/preparing material, DocumentService, and any awaited safety review. `cancelUniverseRequest` alone currently reaches only UniverseService's private request controllers, not document import or lesson admission.
- Check cancellation/provider change immediately before the synchronous transaction. Before commit, canceled work must leave no visible lesson/material association; importer recovery handles staged files.
- Once committed, the session is durable. A late cancellation must not delete it or its material. Keep the mapping so retry/restart can return the committed session; renderer may ignore late navigation.
- Planning failure happens after session creation: retain the new session and material and retry planning in that same session. Do not call `beginUniverseLesson` with a new request ID merely because roadmap generation failed.
- New intentional button actions can use new request IDs and create fresh lessons while deduplicating identical immutable material. Do not conflate stable source identity with user action identity.

No new database is needed. A strict optional session JSON field plus a preference `universe-handoff:${requestId}` containing the versioned binding and session ID supports atomic persistence under current schema v3. Add repository methods that validate it, reject mismatched IDs, verify the returned session's origin, and remove its exact preference on session deletion using `origin.requestId`. Resolve stale/missing mapped sessions explicitly; never silently change source selection.

A dedicated `universe_handoffs` table is a reasonable alternative if relational uniqueness and cascade deletion are preferred, but it requires schema v4, a v3 backup/migration branch, and migration tests. It is not required for this feature. Do not add tables dynamically outside the central migration path. The current preference primary key already gives durable request-ID uniqueness.

## Preview, notes, exports, and compatibility

- Existing `SourcePreview` DTO is `{documentId,page?,pageLabel?,caption,assetId?,dataUrl?,text?,warnings}`. `renderer/materials/SourcePreview.tsx` displays text and warnings as text, without source-origin links. Canonical evidence and readable credits work immediately through it. If clickable original URLs are required, add an optional validated origin field plus a main-owned ID-based open-source handler; never pass arbitrary renderer URLs to `shell.openExternal`.
- `getCreditEvidence` returns manifest warnings starting `Source credit: `. `app.ts:111` collects these for plan source docs and `LessonNotesService` derives the credited notes from approved parents. `notes-html.ts:151` already displays `sourceCredits`; generated notes cover studied explanations, not every source fact.
- Manifest warnings are capped at 20 x 500 characters; notes credits at 100 x 500. Universe can have 100 sources with 4000-character rights/credit strings. Do not squeeze arbitrary complete provenance into warnings or silently truncate it. Keep full metadata in the typed immutable origin/canonical material, and deliberately bound/chunk human-facing credits; if necessary make `getCreditEvidence` produce checked Universe credits directly instead of relying solely on manifest warnings.
- `SessionRepository.export` automatically includes an additive origin field and existing source refs. It does not currently bundle document text/provenance, even for ordinary source lessons. Do not promise a portable source archive unless the export format is intentionally expanded; include enough origin metadata to identify the pinned sources in the current export.
- Ordinary topic creation, uploaded documents, Wikipedia provenance, saved explorations, ordinary plans, playback, and existing notes paths should retain their current behavior. New origin branches should be conditional and absent for legacy sessions. No change to existing lessons or migration is needed with the JSON/preference design.

## Targeted verification for implementation

New tests should use deterministic local fixtures and fake providers; none require paid or live calls.

- `tests/unit/universe-contracts.test.ts`: strict request/origin schema, renderer fact/URL rejection, snapshot-object mismatch, required source membership, nullable dates, unknown values.
- New `tests/unit/universe-study-material.test.ts`: deterministic canonical bytes, separate hashes/date semantics, candidate/limitations adjacent to claims, illustrative orbital fallback labels, no raw geometry-as-evidence, UTF-16 refs, size rejection.
- `tests/integration/universe-sources.test.ts`: old snapshot remains after refresh, pinned exact lookup offline, seed origin survives restart without depending on latest, no hidden refresh/network.
- New `tests/integration/universe-lesson-handoff.test.ts`: one session per request; mismatch rejection; duplicate concurrent requests; retry after restart; current preferences captured; rollback on finalizer failure; cancellation at review/staging/precommit; late cancellation after commit; planning failure retry retains origin; ordinary topic untouched.
- `tests/integration/document-import-atomic.test.ts` and `tests/integration/online-document-publication.test.ts`: finalizer participates in existing journal transaction/recovery; reused material still finalizes; failure never deletes preexisting material; Wikipedia import semantics unchanged.
- `tests/integration/learning-plan.test.ts`: conditional evidence branch contains exact selected material; all sourced concepts have validated supplied refs; forged/cross-snapshot refs repair/reject; topic plans still forbid invented refs; canceled source planning saves nothing.
- `tests/integration/supplied-source-regressions.test.ts`: evidence spans excluded by context budget cannot be cited; origin qualifiers cannot disappear while related numeric claims remain supplied.
- `tests/integration/learning-storage.test.ts`, `tests/integration/session-storage.test.ts`, `tests/integration/learning-preferences.test.ts`: origin round-trip/reopen/delete/export and transaction rollback. Add v3-to-v4 preservation/newer-version rejection tests only if a new table is chosen.
- `apps/desktop/src/renderer/materials/SourcePreview.test.tsx`: local Universe excerpt and dated source credits readable without executing URLs/markup.
- `tests/unit/lesson-notes-service.test.ts`, `tests/integration/notes-safety-provenance.test.ts`, `tests/integration/local-study-notes.test.ts`: approved source credits survive AI and offline notes; only actually studied explanations are summarized.
- `tests/unit/universe-ipc-boundary.test.ts` plus `tests/unit/online-source-ipc.test.ts`: trusted main frame, strict payload, linked cancellation and provider changes.

Verification commands after implementation: `npm run typecheck`; targeted `npm test -- <paths>` for the tests above; existing Universe/lesson E2E tests with fake bridges. Broaden only for changed surfaces or a failing regression.
