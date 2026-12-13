# Know Your Universe backend implementation

Implemented 14 November 2026. Changes are uncommitted.

## Contracts and public API

`packages/protocol/src/universe.ts` supplies strict Zod schemas and the `UniverseBridge` interface. Object snapshots retain measurements/basis/uncertainty, citations, distinct observation/publication/retrieval dates, media representation/credit, illustrative presets, planet orbital assumptions and scientific epoch scale, recorded investigation provenance, and saved camera/control state. DTOs contain registry IDs rather than renderer-controlled download paths/URLs.

`apps/desktop/src/main/universe/universe-service.ts` exports `UniverseService({dataDirectory, resourceDirectory?, fetch?, completeGuide?})`. Methods are `getCatalog`, `getObject`, `loadMedia`, `askGuide`, `getSource`, `listSaved`, `saveView`, `deleteSaved`, `cancel`, `cancelAll`, `dispose`. Requests accept the protocol input DTOs; network and guide methods optionally accept an external AbortSignal. Root integrates IPC, safety/provider admission, and source opening.

## Sources and reproducible offline material

- Five genuine offline objects: Crab, Vela, TRAPPIST-1, Kepler-90, and recorded TIC 71503196. TRAPPIST-1 planets share the Agol et al. 2021 published solution. Kepler-90 default per-planet references are explicitly described as mixed rather than a jointly fitted dynamical solution.
- Public NASA Exoplanet Archive TAP responses supply explicit 100-row catalog requests and bounded 30-row system requests. Planet names become searchable aliases. Catalog pages do not discard fetched hosts to make room for bundled entries. Opaque persisted cursors use host/planet keyset conditions; a real request verified that SQL OFFSET is rejected, so it is not used.
- NASA Image Library metadata refresh preserves publication/observation ambiguity: date_created is never promoted to an observation time. Assets labeled as artist concepts are identified as illustrations. Network requests have exact reviewed HTTPS origins, redirect bounds and same-origin policy, 10-second total deadlines, two transient retries, streaming byte caps, JSON/MIME validation and media signatures.
- Actual credited Crab and Vela observation JPEGs and the complete official Vela sonification audio are bundled. The Vela MP3 is a root-prepared audio extraction from the official video, not generated sound. SHA256, byte length, transformation and credit are recorded in `resources/universe/media/provenance.json`; runtime reads verify hashes. No Crab sonification is falsely claimed.
- `resources/universe/prepare-seeds.py` reads data only and never executes upstream code. It normalizes 20,641 finite recorded TESS samples into 1,200 evenly selected display samples plus median values in 160 phase bins. Recorded Glimmer verdict/reasons/open questions remain attributed and labeled candidate/replayed evidence. BTJD remains explicitly separate from UTC.
- `resources/universe/manifest.json` hashes all shipped data/media files. Upstream revision is `0c5e79ae2145922e3d62223528edfc301feb3488`. User authorization for local Tessa integration is recorded; source attribution remains. No wider upstream license is invented.

## Persistence and guide behavior

Atomic staged JSON writes maintain immutable source snapshots and independent saved explorations without touching the lessons database. Saving a historical pinned view does not promote it over the latest dataset. An optional saved catalog pins up to 1,000 map summaries: main compares each against its trusted immutable object, rejects forged positions, and persists every pinned object without promoting latest pointers. Snapshot/media filenames are derived from hashes. Remote media URL registries and cache SHA sidecars survive restart. Failed refreshes preserve verified snapshots; corrupt saved files are retained and reported. Saved records are bounded to 200 and an 8 MiB serialized quota checked before replacement.

The optional guide invokes only the root-injected completion callback. Trusted snapshot context and explicit untrusted-evidence instructions are built in main. Replies reject unknown citations, unsupported numeric values, executable payloads and object-incompatible scene directives. Numeric statements must preserve complete canonical property/value/unit facts or complete cited claim text supplied in context. A supported distance cannot authorize the same number as a mass: wrong-property and wrong-unit regressions are covered. Recognized object identifiers are handled separately. Guide work has a separate 120-second deadline. Cancellation rejects results even if an injected fetch/provider ignores AbortSignal. No provider means an actionable Settings error, never fabricated AI.

Deterministic citation and numeric checks cannot establish the semantic truth of every free-text sentence. Provider instructions and source-visible answers remain necessary; this is not an independent scientific validation pipeline.

## Verification

Tests were added before implementation and observed failing for missing contracts/services. Latest focused run: `node node_modules/vitest/vitest.mjs run tests/unit/universe-contracts.test.ts tests/integration/universe-sources.test.ts tests/integration/universe-guide.test.ts` — **21 passed, 3 files**, 14 November 2026 at 15:55 local time.

Coverage includes genuine offline datasets; strict DTO rejection; pinned restart/save/delete; failed refresh; redirect rejection; streamed metadata bounds; MIME rejection; missing dates; local image/sonification hashes; remote registry restart and offline cache; cache corruption; refresh deduplication; immutable history; saved corruption/quota preservation; exact planet-name lookup; complete 100-host pages/keyset cursor; provider absence; forged citations; unsupported numeric/executable answers; bounded directives; and cancellation of noncooperative providers.

`node node_modules/typescript/bin/tsc --noEmit --pretty false` returned exit 0 after the final saved-map protocol changes. Focused ESLint over all backend/protocol/test files also returned exit 0. Root owns final joined build/lint/UI validation. Optional Python/GPU research execution and new scientific searches remain later scope; no upstream scripts or pipeline were run.
