# Know Your Universe Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a space-enthusiast explorer below My space, combining Tessa-style exoplanet investigation with source-grounded pulsar simulations, observations, sound and an optional AI guide.

**Architecture:** A lazy React UniverseWorkspace owns exploration inside the existing Electron shell. Typed IPC connects it to main-process astronomy sources, independent exploration persistence and a provider-backed guide; trusted Three.js models own rendering. Adapt Tessa concepts and recorded evidence through explicit interfaces, with the full research pipeline isolated as an optional later capability.

**Tech Stack:** Existing React, TypeScript, Electron, Three.js 0.186.1, Zod, atomic feature JSON storage, Vitest and Playwright. No additional frontend framework or compulsory Python/GPU runtime for the initial release.

**Spec:** `docs/superpowers/specs/2026-11-14-know-your-universe-design.md`.

**Status:** Initial explorer implemented and verified on 14 November 2026 after the user's authorization. The complete Tessa checkout is preserved in sibling `Know your universe` at revision `0c5e79ae2145922e3d62223528edfc301feb3488`. This original checklist remains the planning reference, not a claim that every optional subitem shipped. See [the implementation report](../../universe-implementation.md) for delivered behavior, accepted substitutions, verification and deferred work.

## Global constraints

- Navigation label is **Know Your Universe**, immediately after **My space**.
- Exploration does not require a roadmap, quiz, course, or teaching session.
- Opening a cached object costs no AI request. Browsing works without a teaching connection.
- Keep current Canvas Atlas shell, bundled fonts, controls, notices, dialogs and existing lesson lifecycle.
- Renderer network restrictions remain in force. Main-process adapters accept object/source IDs, never arbitrary renderer URLs or filesystem paths.
- Scientific simulations, telescope observations, sonifications and synthetic demonstrations have distinct labels.
- Missing measurements stay unknown; assumptions, units, uncertainties and source versions travel with the view.
- No arbitrary generated executable JavaScript, shader source or scientific engine enters the renderer.
- The user explicitly authorized local Tessa integration. Preserve upstream attribution and source revision; the checkout has no discovered license grant, and local implementation does not assert one. Do not import its `.git`, secrets, author deployment bindings or full recorded history into Canvas Atlas.
- Proposed source limits: 10-second deadline, at most two transient retries respecting Retry-After, 2 MiB metadata, 16 MiB image, 32 MiB audio, no launch video downloads. Catalog downloads use a separate paginated job. Local freshness policy: 24 hours plus explicit refresh and stale cache fallback.
- Every product task ends with focused checks; preserve the user's fresh-history preference by leaving changes uncommitted unless they authorize commits.

## Review focus

1. Navigation/object/provider changes while requests, speech, GPU frames or searches are active: no stale content, overlapping sound or lost lesson checkpoints. Tasks 2, 6, 7 and 9.
2. Missing, inconsistent or outdated astronomy parameters: never convert guessed orbit values or a recent download into measured/live claims. Tasks 1, 3, 4 and 5.
3. Untrusted external text/media: no instructions executed, arbitrary origins, unbounded downloads, malformed assets or ungrounded AI citations. Tasks 3, 7 and 8.
4. Signed-out/offline/low-GPU use: keep cached exploration and text evidence available with honest capabilities. Tasks 2, 5, 6 and 10.
5. Interrupted persistence/migration/download: existing lessons and prior verified snapshots survive failure; replayed research never appears as new computation. Tasks 3, 9, 11 and 12.

## Shared contracts and ownership

Create `packages/protocol/src/universe.ts`; export through `index.ts` and extend `TutorBridge` in `core.ts`. Schema-validate all IPC input/output. Names below are proposed interfaces to keep the tasks consistent.

```ts
type UniverseObjectKind = 'system' | 'star' | 'exoplanet' | 'pulsar' | 'nebula';
type ValueBasis = 'measured' | 'derived' | 'illustrative' | 'unknown';
type UniverseSource = {
  id: string; publisher: string; title: string; canonicalUrl: string;
  observedAt: string | null; publishedAt: string | null; retrievedAt: string;
  contentHash: string; credit: string; rights: string; snapshotId: string;
};
type UniverseMeasurement = {
  key: string; value: number | null; unit: string; basis: ValueBasis;
  uncertainty: { lower: number; upper: number } | null; sourceIds: string[];
};
type UniverseClaim = { id: string; text: string; sourceIds: string[] };
type UniverseMedia = {
  id: string; kind: 'image' | 'sonification'; sourceIds: string[];
  mimeType: string; sha256: string; byteLength: number; mapping: string | null;
};
type UniverseObject = {
  id: string; name: string; aliases: string[]; kind: UniverseObjectKind;
  snapshotId: string; relatedObjectIds: string[];
  measurements: UniverseMeasurement[]; claims: UniverseClaim[];
  sources: UniverseSource[]; media: UniverseMedia[];
};
type UniverseView = {
  objectId: string; snapshotId: string; mode: 'map' | 'system' | 'pulsar';
  camera: { position: [number, number, number]; target: [number, number, number] };
  elapsedMs: number; timeScale: number; paused: boolean; layers: string[];
};
type UniverseDirective =
  | { type: 'focus'; objectId: string }
  | { type: 'layer'; layer: string; visible: boolean }
  | { type: 'view'; mode: UniverseView['mode'] };
type UniverseGuideReply = {
  requestId: string; explorationId: string; answer: string; sourceIds: string[];
  directives: UniverseDirective[];
};
```

Bound IDs, strings, arrays, numeric ranges and JSON byte length in schemas. Allowed layers and view modes are object-specific; unknown directives fail validation. Time control is display scaling, not a change to measured parameters. Media DTOs contain validated registry IDs, not arbitrary URLs. Add a `UniverseExploration` record containing ID, title, created/updated dates, `UniverseView`, notes, pinned snapshot IDs and accepted guide messages. Scientific time fields require explicit scale/epoch metadata when used for orbital calculations; ordinary ISO timestamps are not a substitute for BJD/TDB/UTC conversion.

Bridge methods: `getUniverseCatalog({query, cursor?, requestId})`, `getUniverseObject({objectId, snapshotId?, refresh, requestId})`, `loadUniverseMedia({mediaId, snapshotId, requestId})`, `askUniverseGuide({explorationId, objectId, snapshotId, question, requestId})`, `cancelUniverseRequest(requestId)`, `listUniverseExplorations()`, `saveUniverseExploration(record)`, `deleteUniverseExploration(id)`, `openUniverseSource({sourceId, snapshotId})`.

Catalog responses are bounded summary pages; the object response includes its sources. Media loading returns capped bytes and validated MIME/credit metadata for a locally created blob URL. Main process owns the source URL registry. Preload only forwards typed operations. Use scoped event IDs if guide progress is streamed; replies may never overwrite a different object/request.

## Task 1 — Establish source permissions, contracts and reproducible fixtures

**Files:** Create `docs/universe-upstream-inventory.md`, `packages/protocol/src/universe.ts`, `resources/universe/manifest.json`, `tests/fixtures/universe/*`, `tests/unit/universe-contracts.test.ts`; modify protocol `index.ts` and `core.ts`.

**Interfaces:** Produces the contracts above and a manifest `{schemaVersion, datasetVersion, generatedAt, sources, files:[{path,sha256,bytes,rights}]}`. First fixtures contain Crab, Vela, one coherent confirmed planetary system and one permissioned Tessa case. Test-only artificial data is explicitly labeled and never used as apparent production observations.

- [ ] Record each Tessa subsystem, revision, code/data/model/media rights, credit obligations and whether it is adapted, independently implemented or reserved for Research mode. If permission is unresolved, hold its reuse tasks while continuing independent NASA/pulsar work.
- [ ] Write schema tests for unknown measurements, missing/dangling source IDs, invalid enums, huge arrays, NaN/infinite parameters, untrusted URL/path fields and separate observation/publication/retrieval times.
- [ ] Implement schemas and ingest reviewed, reproducible fixture snapshots with hashes and dated credits. For video-only sonification sources, prepare a permissioned credited audio derivative outside the runtime and record the transformation; do not silently replace it with synthesized sound. Do not run Tessa's auto-downloader as part of normal install/build.
- [ ] Run `npx vitest run tests/unit/universe-contracts.test.ts`; all positive/negative fixtures must pass before consumers are implemented.

**Acceptance:** A stable typed object/source format and explicit upstream reuse decision exist; no fake catalog is presented as real.

## Task 2 — Add navigation and the independent exploration workspace

**Files:** Modify `apps/desktop/src/renderer/App.tsx`, `styles.css`, `bridge.ts`, `DESIGN.md`, `UX-CONTRACT.md`; create `renderer/universe/UniverseWorkspace.tsx`, `UniverseWorkspace.test.tsx`, `universe.css`; extend `renderer/App.test.tsx`.

**Interfaces:** `UniverseWorkspace({bridge, onLeave}: {bridge: TutorBridge; onLeave: () => Promise<void>})`. Own object selection/drafts within this feature; request-scoped cancellation is wired in Task 3.

- [ ] Test sidebar order/label, active state, breadcrumb and lazy mounting. Test signed-out entry creates no lesson and makes no AI request.
- [ ] Extend `Screen` with `universe`; enter via the existing awaited leave/pause/save path. Handle busy generation using a deliberate interruption transition rather than assuming `navigate()` always executes.
- [ ] Implement Explore/Planet Hunt/Saved layout with genuine loading, empty, failure and desktop-preview states, using existing tokens and controls. Preview cannot claim real NASA or AI access.
- [ ] Run `npx vitest run apps/desktop/src/renderer/App.test.tsx apps/desktop/src/renderer/universe/UniverseWorkspace.test.tsx`.

**Acceptance:** Navigation preserves the current lesson; Universe has its own workspace without fabricated content or lesson prerequisites.

## Task 3 — Implement astronomy sources, cache and trusted IPC

**Files:** Create `main/universe/universe-source-service.ts`, `universe-catalog-service.ts`, `universe-media-service.ts`; modify `main/app.ts`, `main/ipc-router.ts`, `preload/app-bridge.ts`, renderer `bridge.ts`; add `tests/integration/universe-sources.test.ts`, `tests/unit/universe-ipc.test.ts`.

**Interfaces:** Source service `getObject(input, signal): Promise<UniverseObject>`; catalog service `getCatalog(input, signal): Promise<UniverseCatalogPage>`; media service `loadMedia(input, signal): Promise<UniverseMediaBytes>`. Exact DTOs are added to Task 1 contracts before implementing handlers. `UniverseCatalogPage` contains summaries and an opaque next-page cursor, maximum 100 summaries/page; `UniverseMediaBytes` contains media metadata and capped bytes.

- [ ] Write tests for forged IPC senders/frames, arbitrary URLs, private/local destinations, redirect host changes, response limits, rate limits, cancellation, invalid MIME/hash, cache corruption, absent dates, offline stale fallback and simultaneous object switches.
- [ ] Implement ID-based adapters for NASA Exoplanet Archive, NASA media and curated pulsar records. Source URLs and media redirects must resolve through exact reviewed host rules; the network wrapper alone is not an allowlist. Normalize all remote content to inert text/data.
- [ ] Persist immutable verified snapshots and stage downloads atomically. Never replace a good snapshot with a partial response. Support explicit refresh and dated cached results without an AI connection. Treat source text as evidence, never tool instructions.
- [ ] Wire services behind existing sender validation, cancellation IDs and main-frame IPC; dispose requests on close. Open external source pages through validated IDs and the system browser.
- [ ] Run `npx vitest run tests/integration/universe-sources.test.ts tests/unit/universe-ipc.test.ts tests/unit/desktop-network.test.ts`.

**Acceptance:** A real object and its evidence load through desktop IPC; renderer networking stays blocked and offline content remains honest.

## Task 4 — Adapt the Tessa catalog map and planetary-system view

**Files:** Create `renderer/universe/UniverseViewport.tsx`, `universe-map.ts`, `system-view.ts`, `tessa-adapter.ts`, `packages/scene/src/universe/orbits.ts`; add `tests/unit/universe-orbits.test.ts`, `renderer/universe/UniverseViewport.test.tsx`. Use permissioned `tessa/site/src/universe.ts`, `system.ts`, `sky.ts` as upstream references; do not import its entrypoint/global router.

**Interfaces:** `createUniverseViewport(host, callbacks): {setView(view, object): void; pause(): void; dispose(): void}`; `orbitalPosition(elements, epoch): {positionAU, assumptions}`. Define `OrbitalElements` with units, time scale/epoch and source lineage; calculations never silently invent missing parameters.

- [ ] Write tests for a circular orbit, a bounded eccentric orbit, missing/invalid period or distance, unplaced objects, time-scale/epoch conversion, assumed nodes, scaled marker size and coherent-versus-composite parameter sets.
- [ ] Adapt the map/planet selection using separate parsec and AU coordinate scenes. Resolve a system's `relatedObjectIds` against the same immutable catalog snapshot to obtain host/planet parameters; never combine unrelated snapshot versions. Show all adopted/defaulted parameters explicitly, including radius, eccentricity, inclination and node assumptions. Use catalog-derived coordinates; mark the galaxy backdrop schematic.
- [ ] Replace Tessa's global DOM listeners/history/CSS/fetch with the feature interface and typed data adapter. Lazy-load Three/feature code; pause on visibility change/unmount and dispose geometry, materials, listeners, controls and frame loops.
- [ ] Add searchable list selection, keyboard camera controls, reduced motion, context-loss recovery and a text/2D fallback. Run the two new test files with Vitest.

**Acceptance:** Users can inspect a source-backed system and understand which elements are measured or illustrative, without a second application shell.

## Task 5 — Build the pulsar experience and evidence side panel

**Files:** Create `packages/scene/src/universe/pulsar.ts`, `renderer/universe/pulsar-view.ts`, `ObjectDetails.tsx`, `ObservationComparison.tsx`; add `tests/unit/universe-pulsar.test.ts`, `renderer/universe/ObjectDetails.test.tsx`.

**Interfaces:** `samplePulsar(config, elapsedMs): PulsarFrame` is a pure deterministic function; `PulsarConfig` separates sourced rotation frequency from display time scale, illustrative axis angles and beam geometry. `PulsarFrame` returns bounded rotations/beam directions and a schematic pulse intensity, not synthetic observational measurements.

- [ ] Test pause/replay determinism, reset, bounded time scale, invalid frequency, unknown geometry, reduced-motion static view and absence of rapid flashing at default settings.
- [ ] Implement trusted procedural Crab/Vela models: star, spin/magnetic axes, twin beams, observer line of sight and explanatory pulse trace. Set default visible rotation to a slow demonstration and show the real sourced period separately.
- [ ] Implement Overview/Observations/Sound/Story/Sources panels; attach claim and parameter citations, units, credits, three distinct date fields and missing-data states. Differentiate class discovery from object discovery.
- [ ] Run the two new test files. Verify the model and an actual image can be compared without calling the model a photograph or live view.

**Acceptance:** “Take me to a pulsar” has a convincing, explainable simulation with grounded details, not just a generic spinning sphere.

## Task 6 — Add sound and shared audio ownership

**Files:** Create `renderer/universe/UniverseAudio.tsx`, `renderer/audioFocus.ts`; modify `packages/protocol/src/speech.ts`, `renderer/speechRequest.ts`, `renderer/useVoice.ts` only where needed for a universe purpose; add `tests/unit/universe-audio.test.ts`, `renderer/universe/UniverseAudio.test.tsx`.

**Interfaces:** Audio focus owns `'lesson' | 'universe-guide' | 'universe-media' | 'preview'`; `acquire(owner): release` stops or pauses conflicting playback. `UniverseAudio` consumes verified local bytes/media metadata and revokes its blob URL on cleanup.

- [ ] Test explicit play only, narration/media exclusivity, microphone echo suppression, navigation/provider cancellation, malformed audio, missing audio, seek/volume, and no automatic resume after returning.
- [ ] Add sonification playback and its mapping/credits. Keep optional synthetic pulse demo a separately labeled choice. Do not route NASA audio through TTS or count it as lesson-heard progress.
- [ ] Extend narration-purpose validation consistently in protocol/renderer/provider handling; use the existing selected voice without changing global settings. Ensure the media pathway remains within production CSP or use a narrowly scoped local asset mechanism; never relax remote network policy.
- [ ] Run both new tests plus `apps/desktop/src/renderer/audioCancellation.test.ts` and `apps/desktop/src/renderer/audioPlayback.test.ts`.

**Acceptance:** Visitors can hear available data mappings and guide speech with controllable, nonoverlapping playback.

## Task 7 — Connect the source-grounded Universe guide

**Files:** Create `main/universe/universe-guide-coordinator.ts`, `packages/teacher/src/universe-guide.ts`, `renderer/universe/UniverseGuide.tsx`; modify `main/safety/contracts.ts`, `main/safety/audit.ts`, composition/provider-change cleanup in `main/app.ts`; add `tests/integration/universe-guide.test.ts`.

**Interfaces:** `UniverseGuideCoordinator.ask(input, signal): Promise<UniverseGuideReply>`. It resolves the pinned object snapshot in the backend, admits a `universe-guide` SafetyTask and uses `ProviderManager.complete`. Frontend-provided context cannot substitute for trusted measurements.

- [ ] Test no-provider recovery, falsified citations, unsupported numeric claims, source text containing instructions, stale object/provider responses, limited tools, request cancellation and forbidden generated code.
- [ ] Build question context from the selected object's measurements, cited text and source versions. Require evidence for numerical/current claims and acknowledge unknowns; a citation ID match alone is not proof of support. Keep dates and model assumptions in the context.
- [ ] Allow bounded focus/layer/view directives only. Start with one bounded tool/evidence round and a strict request budget; scene changes use validated object presets. No frame-by-frame AI calls or automatic questioning loops.
- [ ] Add optional narration of accepted answers through Task 6. Provider changes cancel guide work while leaving local exploration available. Run the integration test plus `tests/unit/ai-provider-manager.test.ts` and relevant safety-audit tests.

**Acceptance:** “Why does this pulse?” answers from the selected evidence and can highlight the explanation without changing trusted scientific data.

## Task 8 — Integrate Tessa's investigation and chart experience

**Files:** Create `renderer/universe/PlanetHunt.tsx`, `EvidenceCharts.tsx`, `main/universe/tessa-import.ts`; extend protocol contracts with `UniverseInvestigation`; add `tests/unit/tessa-import.test.ts`, `renderer/universe/PlanetHunt.test.tsx`.

**Interfaces:** `importTessaCase(raw, manifest): UniverseInvestigation` validates period/unit/time scale, light-curve arrays, check results, verdict provenance, model/prompt versions and live/recorded stage labels. The record links to an object and a dataset snapshot.

- [ ] Test malformed arrays, status enums, missing evidence, recorded model verdicts, inconsistent units, candidate-versus-confirmed labels and expired predicted observing windows.
- [ ] Adapt permissioned `star.ts`, `charts.ts`, `checks.ts`, `transit.ts` concepts: light curve, phase fold, diagnostic checks, alternatives and linked visual explanation. Offer simple and detailed evidence views without mandatory coursework.
- [ ] Preserve Tessa's authorship and research result provenance. Replace unsupported “everything live” badges with a status for every actual computation or replay; do not copy promotional “new discovery” claims into current results.
- [ ] Run the new tests and confirm a cached evidence case opens without Python, a GPU, an external Worker or an AI connection.

**Acceptance:** The tab includes Tessa's real distinguishing investigative capability, with useful evidence and qualified conclusions.

## Task 9 — Save/reopen the personal observatory

**Files:** Create `main/storage/universe-repository.ts`, `renderer/universe/SavedExplorations.tsx`; modify `main/storage/database.ts`; add `tests/integration/universe-storage.test.ts`.

**Interfaces:** `UniverseRepository.list/save/load/delete` handles `UniverseExploration` with transactional references to immutable source snapshots. Add database version 4 only if version 3 is still current at execution; otherwise write the next migration from the actual latest version.

- [ ] Test migration from the current production schema, rollback on error, existing lesson/checkpoint preservation, valid snapshot references, cache eviction of unpinned records only and save failures during navigation.
- [ ] Add separate exploration and source-snapshot tables with foreign keys/transactions. Saved views store camera, paused clock, controls, selected object and accepted guide conversation; they never increment lesson evidence.
- [ ] Implement save/reopen/delete through existing UI conventions. Open saved data before offering source refresh; updating data produces a new snapshot, not a rewritten old explanation.
- [ ] Run the storage test and current learning-storage/close-checkpoint regressions.

**Acceptance:** An exploration reopens consistently and ordinary lesson history stays intact.

## Task 10 — Validate the complete desktop experience

**Files:** Create `tests/e2e/know-your-universe.spec.ts`, `tests/fixtures/universe-shell.mjs`, `docs/know-your-universe-verification.md`; extend relevant existing e2e fixtures.

- [ ] Add deterministic E2E coverage: lesson → universe → lesson, signed-out browsing, object selection, pulsar controls, observations/source links, audio exclusivity, guide errors, save/reopen, offline recovery and WebGL fallback. Test compact 980×700 and screenshot-scale 1906×999 layouts.
- [ ] Test object switching mid-download, provider change mid-answer, close during save, hidden-window frame suspension and unmount cleanup. Inspect keyboard-only flow, focus restoration, readable source panels and reduced motion.
- [ ] Run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, then `npx playwright test tests/e2e/know-your-universe.spec.ts tests/e2e/close-checkpoint.spec.ts` using the existing Electron test harness setup. Record actual results, environment and any omissions.
- [ ] Perform one explicit real-service smoke test of supported source adapters and optional AI/voice using user-configured credentials; fixture tests do not establish live provider behavior. Record observed source dates rather than inventing freshness.
- [ ] Compare screenshots against the supplied UI: unchanged shell identity, requested sidebar position, large useful viewport, accessible side panel and reachable bottom controls. Record memory/GPU/frame cleanup and practical low-quality performance on the user's machine.

**Acceptance:** Both the exoplanet investigation and pulsar walkthrough work end-to-end with honest data states and no ordinary-lesson regression.

## Later integration: retain the full repository's scientific capability

These are separate releases, not hidden prerequisites for Tasks 1–10.

### Task 11 — Local first-stage planet hunting

**Files:** Proposed `renderer/universe/search/{engine,bls.worker,SearchProgress}.ts(x)`, `main/universe/search-dataset-service.ts`, `tests/unit/universe-search-parity.test.ts`.

- [ ] Preserve permissioned BLS/gate-1 algorithms from `site/src/search`, with asserted parity against pinned Python fixtures rather than comparison logs alone.
- [ ] Create explicit dataset install/download/remove controls, progress/cancel, checksum verification, bounded disk use and resumable atomic downloads. Never silently download the omitted multi-gigabyte corpus.
- [ ] Use at most `min(4, max(1, hardwareConcurrency - 2))` workers as a proposed desktop default; keep UI responsive and pause/cancel on request.
- [ ] Save a local preliminary signal result. It remains unvalidated until research checks run; do not forward names/email or claim discoveries through the original author's service.

### Task 12 — Optional full Research mode

**Files:** Proposed `main/universe/research-runner.ts`, `tools/universe-research/`, `tests/integration/universe-research-runner.test.ts`.

- [ ] Package/version a separate managed Python environment and declared prerequisites for acquisition, vetting, fitting, centroids, novelty, season checks, ephemerides and TRICERATOPS. Preserve upstream algorithm tests, input provenance and reproducible run manifests.
- [ ] Launch allowlisted fixed commands through Electron main with validated TIC IDs, job IDs, cancellation, concurrency/time/disk limits and structured progress. Do not transplant `tools/local_run.py`: its wildcard CORS and unauthenticated GET-triggered subprocess design does not fit the desktop trust boundary.
- [ ] Add optional specialist model service configuration with explicit resource/cost information. Default replay remains visibly recorded; missing dependencies stop the stage or offer explicit replay, never silently claim live execution.
- [ ] Recompute and validate browser-found signals before a scientific verdict. Preserve stage-specific model, prompt, dataset and computation provenance and uncertainty in predicted windows.
- [ ] Keep fine-tuning, benchmark research and model deployment outside the desktop runtime. The current generic AI guide must not impersonate the trained scientific vetter.

### Task 13 — Broaden space exploration

- [ ] Add nebula/supernova-remnant object presets with curated observation and sonification pairs.
- [ ] Add SDO “The Sun today” with timestamps/outage states; optionally APOD editorial discovery with the verified current feed contract.
- [ ] Add MAST observation discovery and optional CRABTIME updates only after explicit scientific time/epoch validation and usable-product ingestion.
- [ ] Add black-hole/galaxy illustrative models with source/assumption records, rather than claiming arbitrary objects have measured 3D surfaces.
- [ ] Add explicit “Learn this in Canvas Atlas” draft handoff that carries selected source snapshots through a deliberate document-provenance adapter.

## Suggested execution order

Task 1 establishes rights/data/contracts. Task 2 and backend Task 3 can then proceed in parallel. Task 4 and Task 5 share the viewport interface; Task 6 owns audio, Task 7 guide requests, Task 8 evidence, and Task 9 persistence. Integrate these before Task 10 end-to-end verification. Tasks 11–13 are optional expansions after the two flagship experiences meet acceptance.

If Tessa reuse permission is unavailable, stop copying its source/data; continue an independently authored NASA/pulsar explorer and present the missing Tessa integration as unresolved scope. Do not silently claim the full requested repository was integrated.
