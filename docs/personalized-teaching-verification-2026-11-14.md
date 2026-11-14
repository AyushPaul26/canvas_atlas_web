# Personalized narrated teaching — implementation and verification

Date: 14 November 2026 (IST). Source baseline: Canvas Atlas 0.8.5, `9f58375`.

## Delivered behavior

- AI-generated semantic story plans, narrated shots and object bindings support coherent changes of scale. Camera motion follows narration; procedural diagrams/3D use the existing constrained renderer.
- View breadcrumbs browse previously presented scenes without creating narration, coverage or assessment credit. Paused story framing, notes and heard progress restore before audio resumes.
- Pre-answer rubrics bind to exact question instances and accepted beats. Saved responses are assessed separately from coverage, with uncertainty, literal supporting quotations, numerical tolerances and source validation.
- A bounded policy selects clarification, another visual, an experiment, a transfer check or advancement. Repair exhaustion requires a learner choice; explicit Skip stays ungraded and remains usable.
- Understanding feedback is collapsed by default so the visual workspace stays prominent. Delayed feedback refreshes use functional state updates to preserve newer scenes and transcripts.
- English Wikipedia discovery is opt-in. Selected revisions become reviewed canonical local documents through the existing atomic publication boundary; provenance and approved attribution survive source preview and PDF notes.
- A local manifest-only GLB service validates paths, hashes, geometry, textures and lifecycle, with diagram fallback. Its initial catalog is empty; no realistic model library is claimed.
- Database v3 adds story/rubric/cycle storage. Migration backs up an existing v2 database before changing it and preserves old lessons and raw evidence.

## Verification

| Gate | Final evidence |
|---|---|
| Complete unit/integration/renderer suite | 150 files passed; 1 optional file skipped. **1,443 tests passed; 1 optional test skipped.** |
| Strict-provider/schema integration | 83 focused tests passed, including red-to-green strict-provider null optionals inside spatial unions. Existing 100-property tool budget is retained. |
| Real Guardian integration | Actual coordinators, repositories and Guardian tested together for story/rubric provenance, playback receipts, assessment, hints and fresh transfer. Synthetic provider outputs only. |
| Native story workflow | 1 native Electron E2E test passed on the final provider-compatible bundle (54.8 seconds). Real nonzero test PCM and playback receipts; pause/reopen framing, notes, replay, feedback, breadcrumbs and final reopen checked. |
| Packaged startup | 1 Windows executable smoke test passed with an isolated profile; main UI and optional source controls opened without renderer errors. |
| Production build | `npm run build` passed; main entry syntax checked. |
| TypeScript / lint | Both final commands passed, exit 0. |
| Independent review | No confirmed blocker in the final static integration review; see `superpowers/plans/final-review-report.md`. |

The first restricted run exposed pre-existing loopback-auth and Windows-junction permission failures. Those suites passed all 21 tests with required local permissions. No authorization implementation was weakened to make them pass.

An intermittent incomplete-journal directory assertion was not reproduced in eight focused repeats or 1,500 raw filesystem cycles. The test retains immediate no-publication assertions and now gives Windows directory visibility up to one second to settle. The production atomic-publication code was not changed speculatively.

Native testing found a genuine delayed-feedback race and missing initial paused camera reconstruction. Both received failing regression cases before fixes, followed by passing component and native checks.

## Build and launch

The verified local Windows executable is:

`release/personalized/win-unpacked/Canvas Atlas.exe`

The existing `Launch Canvas Atlas.cmd` resolves this directory through the atomically written, version- and SHA-256-checked `release/current-build.json`. A separate folder avoids replacing the locked previous executable. The local build is unsigned; packaging used the already-installed Electron runtime and retained executable version metadata while skipping signing. No new installer was published.

All native tests used isolated profiles. They did not connect an AI account or use the normal saved-lesson database. The selected teaching and voice connections remain the runtime choices.

## Validation boundaries

The evaluation command `npm run eval:learning -- --mode=fixtures` checks scoring against 30 synthetic answer cases and 20 synthetic retrieval queries, with explicit development/held-out splits. These are provisional fixtures, not human labels, live model accuracy or student learning outcomes.

No live provider lesson or public Wikipedia availability claim is made. Actual scientific quality, provider latency/cost, human-labeled accuracy and retention need separate real-session evaluation. No external account keys or credentials were extracted.

The realistic-asset loader is implemented and tested using a minimal original synthetic GLB; an approved realistic biology catalog must be supplied before claiming realistic plant/cell anatomy. Current generated spatial views remain schematic and retain 2D fallback.
