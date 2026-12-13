# Know Your Universe implementation

The subsequent [notes/review correction](universe-review-fix-2026-11-14.md) is packaged and launched from `release/universe-review-fix-0.8.9/win-unpacked/Canvas Atlas.exe`. It fixes source-credit derivation after notes approval and distinguishes unavailable reviews from content rejection.

## Learning handoff update — 14 November 2026

The workspace implementation now includes **Learn in Canvas Atlas** below the guide and personal note. It creates a normal saved lesson from the selected immutable object snapshot, prepares a source-backed roadmap, and keeps **Start Teaching** explicit. Original sources, dates, candidate status, uncertainty and model limitations travel through existing material citations, teaching, previews and notes. Retries retain the lesson and its source revision; a refreshed catalog cannot replace its saved evidence.

The guide now accepts a small set of complete claim-free greetings/clarifications without fabricated citations. Scientific answers retain their citation/numeric/directive checks. Expected failures cross IPC as validated results, with appropriate Retry, Reload snapshot or AI settings recovery and preserved questions.

Verification and build scope for this update are recorded in [universe-learning-handoff-validation.md](universe-learning-handoff-validation.md). At the user's follow-up request, the verified launcher was updated to the tested `release/universe-learning-0.8.9/win-unpacked/Canvas Atlas.exe` package and the updated app was opened. The earlier initial-delivery record below is retained as historical evidence.

Implemented in the current Canvas Atlas workspace on 14 November 2026. The complete Tessa repository is cloned and renamed to `../Know your universe`. No commits or pushes were made.

## Delivered

- **Know Your Universe** immediately below **My space**, with native Explore, Planet Hunt and Saved sections.
- Interactive Three.js pulsar models for Crab and Vela, a source-coordinate map and orbital-system exploration. Camera controls, layers, slowed simulation time, keyboard alternatives, reduced motion and graphics fallback are included.
- Source-backed local TRAPPIST-1 and Kepler-90 systems; explicit NASA Exoplanet Archive search and paginated retrieval; NASA image metadata refresh. Public data browsing needs no new API key.
- Overview, Observations, Sound, Story and Sources panels. Original measurements, assumptions, dates, provenance and citations remain separate from illustrative geometry.
- Bundled verified Crab/Vela telescope images and official Vela sonification, plus a separately labeled synthetic pulse demonstration. Audio is opt-in and stops on navigation/settings; playback types exclude each other.
- One genuine recorded Tessa investigation (TIC 71503196), including source light-curve samples, folded medians, verdict, model, revision and limitations. It is explicitly recorded evidence rather than a newly executed pipeline.
- Guide questions reuse the existing selected Canvas Atlas AI service and safety boundary. Source citations, numeric property/value/unit statements and declarative scene commands are validated. No AI/key is needed for local exploration; asking the guide requires an existing configured AI connection.
- Save, reopen, rename and delete explorations with personal notes, exact paused simulation clock, camera/layers and pinned source/map snapshots. Atomic feature JSON storage is independent of the existing lesson database.

## Verification

- `npm run typecheck` / direct TypeScript check passed after the final implementation changes.
- Full `npm run lint` passed.
- Broad Vitest run: 1,582 passed and one skipped; four existing authentication/junction tests were blocked by sandbox permissions. Both affected files passed outside the sandbox (21 tests), with isolated test data. Later focused runs covered final changes: 26 frontend/media/audio tests, 21 backend contract/source/guide tests, and 50 tests in the combined UI/provider/IPC run before the final two focused regressions.
- The production build and Windows directory package passed. Existing dependency bundling warnings remain (module directives and JSXGraph eval warning); no new runtime errors were observed in the explorer.
- Actual Electron test passed with an isolated signed-out profile: native sidebar entry, real WebGL canvas, genuine image loading, MP3 playback, no lesson creation, save/reopen after process restart and compact-width overflow check.
- The same complete explorer test passed against the packaged executable, including packaged resources and persistence across restart.
- Existing lesson-close checkpoint Electron regression passed.
- Desktop and 900px screenshots were inspected. Source/media manifest hashes and byte lengths verified for all six listed artifacts.
- Live NASA TAP requests verified the supported keyset query; an unsupported OFFSET query was caught and removed. No live paid/user-account AI response or voice synthesis was requested for testing.
- Independent code review finished with no remaining Critical or Important findings after fixes to source paging, exact planet lookup, snapshot promotion, storage quotas, confirmed filtering, saved map/clock and numeric property mismatches.

## Launch

Use the existing `Launch Canvas Atlas.cmd` in the `living-canvas` project. Its verified current-build manifest selects `release/know-your-universe-0.8.9/win-unpacked/Canvas Atlas.exe`. Existing older builds and installed app files remain present. The normal user library is used only when the user launches; testing used separate profiles.

## Scope decisions and remaining roadmap

The initial explorer adapts Tessa's visual/investigation experience into native Canvas Atlas rather than embedding its global browser application. The full upstream checkout is retained separately. Its Python research runner, multi-gigabyte corpus, BLS/gate pipeline, GPU/Glimmer service, training and full historical investigation browser are not installed or executed by this app. Those are later Research capabilities from plan Tasks 11–13.

AI guide narration, expanded case import and additional object families remain future enhancements. Arbitrary guide prose is not independently scientifically proven; numerical source checks prevent known property/unit substitutions but are not a general truth engine. Telescope observations are dated records, not a live view of the present pulsar surface.

Source inventory, attribution and asset provenance: [universe-upstream-inventory.md](universe-upstream-inventory.md). Implementation details and component test coverage: the three `docs/superpowers/plans/universe-*-report.md` reports. The earlier design checklist contains proposals superseded by the documented storage and initial-scope decisions here.
