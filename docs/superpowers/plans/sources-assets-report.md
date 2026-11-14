# Tasks 10–11 implementation report

Implemented the optional source/asset infrastructure and its desktop integration. No live provider requests, account access, source downloads or third-party model downloads were performed.

## Source discovery and atomic publication

- `OnlineSourceService.searchStudySources({query,language},signal)` accepts English study topics only. It constructs fixed `https://en.wikipedia.org/w/api.php` requests, disables redirects/credentials, uses an application User-Agent, serializes requests, retries rate-limit/maxlag responses with bounded backoff, caps responses at 2 MiB and canonical text at 1 MiB, and supports timeout/cancellation (including queued cancellation).
- `prepareStudySource({provider:'wikipedia',pageId,revisionId},signal)` requests `action=parse&oldid=...`; returned page/revision IDs must exactly match. TextExtracts was deliberately avoided because its current-page extracts cannot pin historical revision text. Provider HTML is converted to inert plain text; attributes, active/metadata elements, figures, tables, equations and reference markers are omitted. Unsupported entities/malformed markup fail explicitly. No raw HTML is persisted or rendered. Instruction-like language remains untrusted reference text and passes the ordinary material safety review before publication.
- License metadata must explicitly match CC BY-SA 4.0. A bounded 64-entry pinned cache retains canonical text, exact normalized SHA-256, revision URL, retrieval time, attribution and normalization/version metadata. Cache reads verify IDs, schema and exact text hash.
- `DocumentService.importOnlineText(prepared,signal?)` verifies the exact normalized digest, writes a temporary private TXT input, then reuses the existing staging/journal/atomic index publication flow. `source-provenance.json` is synced and staged before directory promotion. Revisions deduplicate separately, including when canonical text happens to match. Temporary inputs are removed after success/failure/cancellation.
- `getProvenance(documentId)` checks owning document/extraction version and canonical hash. `getCreditEvidence(documentId)` returns exact approved `Source credit: ...` manifest warnings plus the approved `{manifest,sections}` parent for offline notes derivation. Credit warnings include attribution, revision URL, license and modifications before safety review/publication. Long credits split into bounded warnings rather than violating the 500-character warning limit.
- Typed optional search/import/cancel bridge methods carry request IDs; main IPC gates requests to the trusted frame, bounds active requests, and cancels on close/provider changes. The OnlineSources UI is opt-in and uses the same local material/course workflow after explicit import. Saved source previews display the approved credit warnings.

## Curated asset boundary and fallback

- `resources/visual-assets/manifest.json` intentionally contains an empty catalog. No licensed realistic plant, leaf or chloroplast model has been reviewed/bundled. Procedural/diagram fallback remains the honest shipped representation.
- `VisualAssetService.loadApprovedVisualAsset(assetId)` accepts a manifest ID only; renderer-supplied paths/URLs are rejected. The backend bounds local file reads, confines files to the resolved asset directory, verifies SHA-256, and validates actual GLB bytes before decoding.
- The supported baseline is static, uncompressed triangle meshes with embedded PNG textures. External buffers/images, extensions, animation, skins, morph targets, malformed offsets/indexes, cyclic/multiply owned nodes and unsupported features fail explicitly. Limits: 5 MiB/asset, 50,000 vertices/complete scene, eight textures, 2048×2048 texture dimensions, 128 nodes. Actual POSITION data and transformed world bounds must agree with accessor and manifest metadata.
- `decodeApprovedVisualAsset(asset,signal)` checks the digest again and uses the existing Three.js GLTFLoader on bytes without a path. Its loading manager rejects external/data URLs; embedded image blob URLs are permitted. Decoded geometry/bounds are cross-checked. Cleanup deduplicates shared geometry/material/texture disposal and handles late cancellation.
- Spatial protocol nodes support `kind:'curated',assetId` without paths/URLs. Scene3D creates an asset-ID keyed group, loads/decodes once, updates transforms/cameras without redecoding, waits for all models before rendering, rejects aggregate budgets, and disposes on replacement/unmount/context loss. Failures use the existing 2D fallback.
- `compileStoryShot` permits curated views only with backend-supplied `approvedAssets` metadata (`bounds`, `vertexCount`, `textureCount`, `digest`), validates aggregate budgets, and fits the actual approved bounds. Absent catalog resolution rejects the curated draft explicitly. The empty catalog does not advertise realistic assets to the planner.

## Verification

TDD failures were observed before the new service modules, decoder, atomic online-import API, spatial curated acceptance/loading, compiler support, credit publication and provider/queued cancellation behavior were implemented.

Focused regression command (72 tests passed across 10 files):

```text
npm test -- tests/unit/visual-asset-service.test.ts tests/unit/curated-model.test.ts tests/unit/curated-story-compiler.test.ts tests/unit/online-source-ipc.test.ts tests/integration/online-sources.test.ts tests/integration/online-document-publication.test.ts tests/integration/document-import-atomic.test.ts tests/integration/document-import.test.ts apps/desktop/src/renderer/visuals/Scene3D.test.tsx apps/desktop/src/renderer/materials/SourcePreview.test.tsx --maxWorkers=4
```

The tests use original synthetic minimal GLB bytes, actual GLTFLoader decoding, original offline source fixtures and injected fetch responses. They cover digest/path/extension/resource/budget rejection, oversized embedded texture headers, exact text offsets, revision mismatch, license absence, timeout/backoff/cancellation/cache, trusted IPC, atomic rollback/restart/provenance, decode disposal, context loss and no geometry reload during camera updates. Targeted ESLint passed. Whole-repository typecheck is handled at the root integration gate; concurrent root notes wiring was still being reconciled at the last check.

Remaining acceptance gates belong to final integration: native Electron/packaged build validation, real licensed anatomical asset selection and scientific review, human visual inspection, live source smoke tests, and measured retrieval comparison. This report claims no photorealistic asset availability, native acceptance pass, live benchmark or scientific correctness from schema tests.

Primary API references consulted: [MediaWiki revisions](https://www.mediawiki.org/wiki/API:Revisions/en), [TextExtracts](https://www.mediawiki.org/wiki/Extension:TextExtracts/en), [page contents](https://www.mediawiki.org/wiki/API:Get_the_contents_of_a_page).
