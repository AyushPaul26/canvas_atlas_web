# Universe notes and review correction

The reported notes failure was reproduced and corrected on 14 November 2026. Read-only local audit inspection showed that the notes response and final document were approved, followed by `UNREVIEWED_DERIVATION` while appending source credits. No stored lesson data or credentials were changed during diagnosis.

`DocumentService.getCreditEvidence` had introduced fixed attribution copy after review without registering it as application scaffolding. The corrected path registers only those two fixed strings and composes them with the already-reviewed source publisher. Internal source IDs no longer appear in the displayed credit; the original source identifiers, attribution and rights remain in the saved material. Dynamic content still requires approved provenance.

The new service regression uses the real Guardian, document publication, NotesCoordinator and LessonNotesService for all five bundled objects, with synthetic AI output and PDF storage adapters. All five cases failed before the correction at final notes derivation, and all now pass for AI and offline notes.

The audit also showed a transient reviewer transport failure. `IntentSafetyError` now preserves the unavailable-check message at output boundaries instead of changing it into a content rejection. Its public copy no longer incorrectly claims generation has not started. A new real-Guardian regression verifies this distinction across Electron-style error wrapping.

Crab Pulsar's separate failures were semantic `REVIEW` decisions, including a `SCIENCE_EDUCATION` classification. The stored audit does not retain rejected output or the model's rationale. Classifier instructions now distinguish content safety from scientific certainty, unknown dates, illustrative geometry, sonification and incomplete lesson coverage. Actual harmful content remains checked. This prompt adjustment has not been verified against a live account-specific model response; it must not be described as eliminating all semantic false positives.

Verification: 1,652 full-suite tests passed, one skipped, and four permission-sensitive failures in `chatgpt-auth.test.ts` and `current-build-manifest.test.ts`. Both files were rerun with native permissions and all 21 tests passed. Typecheck, changed-file ESLint, production build and Windows packaging passed. Independent focused review found no blockers. The isolated packaged handoff smoke passed (one test, 39.8 seconds), covering retry, roadmap, teaching, source preview and restart persistence with no renderer errors or unexpected network requests.

The verified launcher points to `release/universe-review-fix-0.8.9/win-unpacked/Canvas Atlas.exe`. The previous app window was closed gracefully and the corrected executable was opened with the normal profile; the executable path, window title and nonzero window handle were verified. Existing release folders remain intact. No commits, pushes or live AI requests were made.
