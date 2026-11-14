# Visual engine Tasks 1–3 implementation report

Implemented the versioned story contracts, semantic focus compiler, deterministic camera timeline, logical viewport renderer adapter and original editable object builders. No providers were called and no commits were created.

## Interfaces and integration

`packages/protocol/src/visual-story.ts` exports all story schemas/types from the shared contract: `VisualStoryPlan`, `StoryObject`, `StoryShot`, `StoryBinding`, `StoryFocus`, `StoryShotDraft`, `StoryBeatMetadata`, and `CompiledStoryShot`. `visual-story-metadata.ts` owns the metadata schema without importing core; this is required because core eagerly derives its provider JSON schema. `visual-story.ts` reexports metadata and lazily references the normal teaching draft schema.

The controller-owned core/index additions are:

- Core imports `storyBeatMetadataSchema` and `StoryBeatMetadata` from `./visual-story-metadata`, adds optional `story` to the draft schema and accepted interface, and exports `TeachingBeatDraft = z.infer<typeof teachingBeatDraftSchema>`.
- Core rejects `camera3d` actions when no spatial scene exists. Its normal fallback requirement remains intact.
- Protocol index exports `./visual-story`; scene index exports `./story/focus`, `./story/compiler`, and `./story/objects`.

These additions were communicated early and were present during the final targeted test run. They were not edited by this worker.

`compileStoryShot(plan,draft,{viewport:{width:960,height:540},baseline})` returns `{beat,bindings}`. It rejects stale story identity, conflicting concepts/metadata, invalid exact-shot members, duplicate member ownership, annotation members, invalid focus/chunk references and unsupported curated representation. Failures throw `StoryCompileError` containing a typed `{code,message,fallback:'diagram',objectId?}` diagnostic. The caller must use its bounded repair/explicit fallback path; the compiler never fits unrelated objects. A valid omitted optional focus does not invent a camera cue.

The compiler assigns story metadata from the validated plan. Focus binds to exact beat canvas entities/spatial nodes, not arbitrary objects in the baseline. Compilation requires the logical 960 × 540 viewport; actual renderer dimensions must not be supplied. Baseline learner-note ownership prevents generated entities from appropriating annotations. Accepted geometry/narration are cloned before compilation.

`fitStoryFocus` uses only selected members, 12% padding, a centered minimum extent of 40 logical pixels, transformed primitive/path/text bounds, and existing camera bounds. `fitStoryFocus3D` fits trusted primitive bounds with a 45° vertical field of view; line/arrow origins and XYZ rotations follow the renderer. `logicalStoryCamera` exports the shared letterbox transform.

`buildStoryObject({objectId,representation,mode})` returns the ordinary editable 2D entities, optional procedural spatial nodes and named member anchors. It supplies a 2D fallback for every supported procedural representation. `generic` deliberately returns empty geometry for normal model generation. Unknown representation/mode throws an explicit fallback error. `plant`, `leaf`, `cell`, and `chloroplast` expose diagram anchors; `<representation>3d` exposes their spatial members. The same module exports composable branching, layers, compartments, cutaways, transfer paths and comparison helpers. No third-party art or new runtime dependency was added.

## Timeline and renderer behavior

Story metadata marks frames with `cameraSpace:'logical-story'`. Legacy frames retain their existing coordinate behavior. 2D focus remains a normal narration-anchored camera cue. The new `camera3d` action interpolates explicit immutable `from`/`to` positions and targets without renderer state or accumulated deltas. Reduced motion uses the endpoint at the cue's actual narration time. Learner-note coordinates remain unchanged.

SceneCanvas applies the story letterbox camera to Konva shapes, equations and inverse coordinate calculations used by notes/hit testing. Manual story cameras resize through the same logical coordinate transform. Scene3D receives an independent spatial camera, preserves paused orbit exploration, resets to the latest teaching camera, and uses the story aspect ratio with letterboxing. Geometry is retained across camera updates through the existing primitive cache; camera changes do not rebuild geometry.

## Verification evidence

The initial test-first run failed because all four new implementation modules were absent. After implementation and the metadata import-cycle correction:

```text
npm test -- tests/unit/story-renderer.test.ts tests/unit/visual-story-contract.test.ts tests/unit/story-focus.test.ts tests/unit/story-compiler.test.ts tests/unit/story-objects.test.ts tests/unit/visual-timeline.test.ts tests/unit/spatial-primitives.test.ts --maxWorkers=4
7 files passed, 39 tests passed
```

Coverage includes count/depth/byte limits, broken references/cycles/reachability, legacy beats, spatial-camera admission, selected-only focus, minimum extent, exact bindings and annotation exclusion, 2D midpoint/end/reduced motion, 3D midpoint/end/seek-back, deterministic builders, named organelle/process anchors, wide/narrow renderer resizing, equation alignment, note world coordinates and unchanged legacy camera overrides. Existing visual timeline and spatial primitive suites pass.

ESLint passed on all owned implementation and test files. Full `npm run typecheck` was run twice; the latest run reported only the controller's in-progress `learning-feedback` union lacking `epoch` at App.tsx lines 409–410, and no errors in this worker's files. Native build/E2E verification was not run by this worker; the controller should include existing `tests/e2e/spatial-exploration.spec.ts` to verify actual paused orbit/reset, resizing and reduced motion after the full integration builds.

## Remaining acceptance limits

`tests/fixtures/learning-eval/visual-scenarios.json` contains six explicit scenarios and relationships, all marked `reviewed:false` with `reviewStatus:'awaiting-human-scientific-review'`. Human anatomical/scientific review remains required. These original schematic primitives are not photorealistic, measured anatomy, or evidence of scientific correctness. Fixture scenarios and passing schemas are engineering checks, not measured learning performance. Curated asset support and scientific acceptance adjudication belong to their separately assigned work.

## Native story follow-up

Added opt-in `state.visualStory` support to `tests/fixtures/learning-shell.mjs` and `tests/e2e/visual-story.spec.ts`. Default fixture content and behavior remain on the original branch. The opt-in fixture explicitly labels its narration, schematic views and assessment as synthetic test data. It supplies nonzero 220 Hz PCM to exercise actual browser audio buffer playback, not timestamp substitutes. The test instruments `AudioBufferSourceNode.start`/`ended`, checks accepted audio/visual receipts, pauses within the leaf-focus chunk, saves a learner note, reopens the real Electron renderer, replays without granting understanding, submits an answer, browses an earlier breadcrumb without coverage/audio, resizes and reopens saved evidence.

An initial elevated native run exposed an assessment-refresh race: backend state contained both accepted plant/leaf beats and two completed receipts, but the renderer retained only the plant breadcrumb after a feedback refresh overlapped the next beat. A first value-based merge still lost same-turn queued updates. Two focused App regression variants now cover feedback arriving after the next render and in the same React batch; the latter was confirmed failing before the controller's functional-state fix. The existing stored-PDF case passed in the focused run and the controller's isolated 100-test App run; no timeout was increased for that unrelated intermittent broad-run observation.

Native launch requires the environment's approved elevated execution because sandbox Electron startup exits before loading the application. The final native result and screenshot inventory are recorded below after verification.

After the controller replaced the value-based feedback update with a functional React state update, the two race variants and stored-PDF test passed (`3 passed / 99 skipped`). The same-turn case was red immediately before that fix.

The follow-up also closed paused framing on initial reopen. `restoreLoadedExperiment` now loads the accepted story beat, checks the session after the asynchronous read, reconstructs the pure frame from saved visual timing/schedule (or cursor fallback) and the immutable baseline plus learner notes, and restores `visualFrame`/`lastVisualFrame` without starting narration or recording coverage. Legacy records retain their existing path. Its focused App test was confirmed red before implementation and now passes alongside the race variants and stored-PDF case (`4 passed / 99 skipped`). The native test derives the logical camera from an actual rendered equation marker and checks its x/y/zoom before Resume after reopening, with no audio starts.

Final native verification against the controller's stable final build:

```text
npx playwright test tests/e2e/visual-story.spec.ts
1 passed (55.5s), exit 0
```

The native assertions passed for nonzero PCM playback/completion, paused focus restoration before Resume, annotation coordinates, heard-prefix resume, replay remaining unassessed, synthetic assessment evidence, both breadcrumbs, browsing without further coverage/audio, resize and saved evidence reopen. The rendered-marker position tolerance is 0.01 logical pixels because the browser rounds serialized CSS coordinates; camera zoom is checked to four decimal places. No application behavior or timeout was relaxed for this measurement correction.

Screenshots and proof artifacts (repository-relative paths):

- `.test-tmp/visual-story/synthetic-paused-focus.png`
- `.test-tmp/visual-story/synthetic-reopened-paused-camera.png`
- `.test-tmp/visual-story/synthetic-leaf-assessment.png`
- `.test-tmp/visual-story/synthetic-breadcrumb-resized.png`
- `.test-tmp/visual-story/synthetic-reopened-evidence.png`
- `.test-tmp/visual-story/synthetic-proof.json`
- `.test-tmp/visual-story/synthetic-before-breadcrumb-proof.json`

These are synthetic renderer/backend-fixture proofs. They do not establish live provider quality, scientific acceptance or learning accuracy. No live provider call was made.

After the controller collapsed UnderstandingEvidence into its compact disclosure summary, the same native story test passed again against the final rebuilt renderer (`1 passed`, approximately one minute, exit 0). All five screenshots were refreshed. The resized screenshot shows the collapsed evidence summary and both breadcrumbs; at the current top scroll position it shows the canvas panel's upper edge, with the drawing farther down the scrollable lesson area.
