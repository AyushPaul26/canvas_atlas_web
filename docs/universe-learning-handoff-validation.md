# Universe learning handoff validation

Implemented in the current workspace on 14 November 2026. Existing uncommitted Universe work was retained. No commits, pushes, paid AI requests, or changes to the real user lesson library were made.

## Delivered behavior

- A bottom **Learn in Canvas Atlas** button uses the currently loaded object and exact snapshot.
- Main resolves and reviews that snapshot, generates canonical source material and immutable provenance, and atomically saves its document, normal lesson, and request binding. The SQLite version remains 3.
- The existing topic planner conditionally receives exact saved excerpts. All grounded concepts cite supplied ranges; the existing teacher and visual-story paths receive the same evidence with required orientation/limitations preserved through context budgets.
- The existing roadmap precedes the explicit **Start Teaching** action. Source previews, notes attribution, saved preferences, lesson history and resume use the existing infrastructure.
- Concurrent requests and retries are deduplicated; post-commit cancellation retains the saved lesson. A deleted lesson has a request tombstone. An existing planned lesson is restored without replanning/resetting progress.
- The guide permits only complete host-owned conversational templates to omit citations. Other scientific replies retain current validation. Expected failures use strict serializable code/message/recovery results; settings links are reserved for actual configuration failures.
- Same-snapshot recovery preserves the question and pinned load arguments. A canceled handoff retains its retry identity when returning to the same selection.

## Verification observed

All service/model tests use fake providers and local fixtures. The native scenario uses the real development Electron main process, preload, IPC and storage with synthetic HTTP provider responses and an isolated temporary user-data directory.

| Check | Observed result |
| --- | --- |
| New origin/contracts and existing session storage | 10 tests passed across 3 files; restart, rollback, request mismatch, delete tombstone and legacy sessions covered. |
| Material/publication/preview/credit suite | 42 tests passed across 6 files. |
| Handoff/IPC/planning suite | 49 tests passed. |
| Planner/source-context/story regression group | 17 tests passed across 4 files. |
| Real integrated material → roadmap → restart | 2 tests passed; all five bundled objects, required candidate qualifications, approved credit parents and missing-provenance rejection covered. |
| Backend independent review checks | 102 tests passed across 14 files; no remaining confirmed backend defects. |
| UI/guide implementation group | Initial 203 tests passed; subsequent focused guide/provider regressions passed. |
| Final UI recovery regressions | 140 tests passed across App and UniverseWorkspace after correcting three review findings. |
| Full `npm test` run | 1,638 passed, 1 skipped, and 4 sandbox-blocked failures across 174 files. |
| Restricted checks rerun with required local permissions | `chatgpt-auth.test.ts` and `current-build-manifest.test.ts`: all 21 tests passed. The four blocked cases were simulated authorization callbacks and a temporary Windows directory-junction check. |
| `npm run typecheck` | Passed. |
| Changed-file ESLint | Final check passed for 44 changed TypeScript/config/test files. |
| `npm run build` | Passed after correcting UTF-8 encoding and bundling the new preload schema dependency. Existing dependency module-directive/JSXGraph warnings remain. |
| Native Electron handoff scenario | Final built-code run passed (1 test, 21.4 seconds) with no page errors or unexpected network requests: greeting, failed roadmap/same-session retry, cited roadmap, explicit teaching gate, source preview, narrow footer and source/plan persistence after restart. |
| Packaged Windows handoff scenario | Passed (1 test, 25.9 seconds) against the new packaged executable, with isolated user data and synthetic providers. Verified the footer, retry, roadmap, explicit teaching, source preview and persistence after restart; no page errors or unexpected network. |

Counts overlap between focused groups; they are not additive. The full suite preceded the last targeted review fixes. Targeted checks cover those later changes.

Commands include:

```text
npm test
node node_modules/vitest/vitest.mjs run tests/integration/chatgpt-auth.test.ts tests/unit/current-build-manifest.test.ts
node node_modules/vitest/vitest.mjs run tests/integration/universe-learning-flow.test.ts tests/integration/universe-learning-evidence.test.ts
node node_modules/vitest/vitest.mjs run apps/desktop/src/renderer/App.test.tsx apps/desktop/src/renderer/universe/UniverseWorkspace.test.tsx
npm run typecheck
npm run build
node node_modules/@playwright/test/cli.js test tests/e2e/universe-learning-handoff.spec.ts --workers=1
```

## Review corrections

The desktop run caught an external `zod` dependency in the sandboxed preload. Preloads now bundle their dependencies as isolated entries; the Electron sandbox remains enabled. A malformed Windows-encoded text sequence in the edited workspace component was repaired as UTF-8.

Review also corrected preservation of a handoff request on same-selection remount, preservation of the guide question during snapshot recovery, retention of the pinned snapshot when recovery itself fails, and provider-scope checking when completion rejects.

Final review found that saved media metadata was absent from the teaching text. The fix now includes media metadata and reserves its representation/mapping in mandatory orientation. Vela's sonification qualification is verified in actual planning and story inputs, final teaching context, and reopened lessons. The final adapter/evidence group passed 15 tests across three files; the scoped review marked the finding resolved with no remaining P1/P2 findings. Typecheck, changed-file lint and the production build passed again after all fixes.

## Practical limits and build scope

At the user's follow-up request, the production build and Windows directory package were rebuilt. The verified current-build launcher now points to `release/universe-learning-0.8.9/win-unpacked/Canvas Atlas.exe`. The older window was closed gracefully and the updated executable was launched with the normal user profile; its executable path and visible window handle were verified. The older release remains available in its original folder.

Packaging used the installed Electron distribution after a runtime-download DNS failure; a transient Windows executable lock cleared on retry. The packaged smoke test allowed 30 seconds for cold Universe loading after the original 5-second assertion proved too short. Computer-use inspection was unavailable because its helper could not initialize; actual launch was verified through the process path and window title/handle. Packaged test screenshots were visually inspected separately.

No live account-specific AI response was used in validation. The native fixture exercises the existing teaching fallback when synthetic story generation is unavailable and a synthetic assessment outage; separate existing story tests cover generation/compilation. The feature does not expand object search or add new 3D families. Existing numerical guide checks remain exact-string checks, not general semantic fact verification. JSON lesson export preserves origin/references but does not bundle material files into a portable archive.

The final native run also captured the 900px footer and roadmap under `.test-tmp/universe-learning-handoff/evidence/`; both were visually inspected. The bottom button remains reachable, the guide/note layout is retained, and the roadmap exposes sources and the explicit Start Teaching action.
