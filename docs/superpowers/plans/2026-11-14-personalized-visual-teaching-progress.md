# Implementation ledger — personalized visual teaching

Plan: `2026-11-14-personalized-visual-teaching.md`; baseline `9f58375`; branch `build/living-canvas`.
User authorized implementation on 14 November 2026. Reuse the existing non-main build checkout under the desktop workspace policy. Preserve all existing user material.

## Preflight

| Tasks | Shared contract / check | Ruling |
|---|---|---|
| 1/2/3/4/5 | Story schema -> compiler -> provider -> saved beat -> renderer | Scene worker owns story/scene/renderer modules; controller owns existing core/provider/store glue. |
| 6/7/8/9 | Immutable question/rubric/evidence -> assessment -> action -> UI/evaluation | Assessment worker owns new modules and tests; controller integrates accepted beat/pending check and UI. |
| 5/7 | v3 persistence | One migration owned by controller; no parallel database edits. |
| 2/10 | Spatial primitive and asset boundaries | Asset worker adds focused local catalog helper; scene worker and controller integrate only after contracts stabilize. |
| 5/11 | Document publication and provenance | Online sources remain opt-in and go through existing publication and review. |
| 1–12 | Task tests vs implementation | Preserve old formats; run meaningful new tests before implementation and regressions after integration. |

Ruling: use dependency-coherent task groups with non-overlapping ownership for parallel implementation, then independent review — individual tasks share contracts heavily — cost if wrong is integration rework.
Ruling: do not commit, push, install third-party repositories, or touch normal user data during implementation; retain a reviewable working diff and isolated tests — repository .git is read-only under current permissions.
Ruling: realistic assets require reviewed actual model files; provide local allowlisted loading plus procedural fallback, never claim absent models exist.
Ruling: human-labeled learning outcomes and live-provider measurements require real observations; implement evaluators and clearly labeled fixtures without fabricating accuracy or efficacy.

## Tasks

- [x] 1 Story contracts
- [x] 2 Focus compiler and camera timeline
- [x] 3 Editable object builders
- [x] 4 Generated narrated stories
- [x] 5 Persistence, navigation and recovery (paused framing and native recovery passed)
- [x] 6 Rubrics and assessment
- [x] 7 Evidence and bounded policy
- [x] 8 Adaptive learner experience
- [x] 9 Evaluation tooling (synthetic harness only; human labels/live measurements outstanding)
- [x] 10 Curated model loading/fallback (catalog empty; no realistic models claimed)
- [x] 11 Optional online sources
- [x] 12 Integration verification and documentation

Baseline typecheck/test suite started; results pending. No live provider calls or external keys used.

## Verification and integration findings

Baseline: typecheck passed; restricted full suite 1,358 passed / four sandbox-related failures. Those original auth/junction suites subsequently passed all 21 tests with required local permissions.

Independent Astra review found and verified fixes for Guardian provenance, validated opaque IDs, old story-tool history, and feedback/source language approval. Real-Guardian end-to-end coordinator tests pass through story, rubric, actual playback receipts, answer assessment and fresh transfer.

Initial post-integration full run: 1,437 passed / one offline-PDF timing failure. Isolated App suite and focused offline-PDF rerun passed; no test timeout increased. Subsequent full run: 1,440 passed / one optional skipped.

Native testing found an assessment-refresh race overwriting a newer visual step. A same-turn regression was observed failing before the functional state-update fix, then all three focused cases passed. Final native rerun and paused-camera restoration verification are in progress. Do not claim final native acceptance from intermediate screenshots.

Default packager attempted a network Electron download; switched to the installed local Electron distribution. A packaging attempt overlapping a renderer rebuild lost a hashed asset; subsequent packaging is serialized after the final build. Do not publish a partly packed directory or update the current-build manifest before package verification.

## Final handoff

- Full frozen-source suite: **1,443 passed, 1 optional skipped**, 150 files passed / 1 skipped; process exit 0.
- Final TypeScript command: exit 0 (`Final TypeScript check passed.`). Final ESLint command: exit 0 (`Final lint check passed.`). Production build: exit 0.
- Final native story E2E: passed, exit 0, 54.8 seconds. Final Windows packaged startup smoke: passed, exit 0, 5.6 seconds test time.
- Strict-provider null optionals in spatial unions received an observed failing case before the shared schema-selection fix; 83 targeted schema/provider/Guardian tests passed afterwards.
- Explicit Skip now dismisses the active adaptive cycle without creating a grade. Regression observed failing before fix, then all nine targeted controller/policy/Guardian checks passed.
- Source-import publication remains immediately atomic. Bounded Windows directory-visibility wait stabilized the existing temporary-journal assertion; no speculative production filesystem change.
- Evidence summary is collapsed by default to preserve visual teaching space. No new runtime dependencies or external assets/accounts were installed.
- Packaged unsigned local build: `release/personalized/win-unpacked/Canvas Atlas.exe`. Existing launcher manifest atomically updated and version/SHA-256 verified after packaging passed.
- See `docs/personalized-teaching-verification-2026-11-14.md` for scope and empirical-validation limits. Human scientific review, human-labeled/live provider metrics and a realistic asset catalog remain external validation/content work, not claimed results.

No commits, pushes or changes to the normal saved-lesson profile were performed. Working changes are ready for review on the existing build branch.
