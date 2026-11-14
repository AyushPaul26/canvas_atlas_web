# Canvas Atlas 0.8.7 verification

The reported blank/paused lesson failures are repaired. Installation is gated on a complete live lesson and a successful replay in the final packaged app.

## Repairs

- Semantic plant/leaf geometry can share members along an explicit part-of hierarchy. Unrelated ownership remains rejected.
- Production story compilation uses the procedural plant, leaf, cell and chloroplast builders, validates actual geometry, and adds narration-synchronized focus. Planned shots cannot be skipped by premature completion or repeated accidentally.
- Generated diagrams preserve explanatory labels, reserve space for anatomy and fit their context. The desktop diagram fits above playback controls; short screens retain scrolling. Equations retain their unwrapped bounds.
- Pausing before the first beat or during a follow-up keeps prepared content resumable without unintended speech. Retry preserves the original concept/question, including failed automatic continuations.
- Internal generation reviews display a generation retry rather than asking the learner to clarify an already clear topic. Safety still withholds unapproved content. Fixed renderer scaffold has narrow provenance; generated prose is not trusted automatically.
- Failures persist paused progress. Discovering an unchanged saved model no longer cancels speech/playback. Safe audit metadata distinguishes input, output and derivation failures without storing raw content or credentials.

## Live verification

An isolated profile used the existing protected ChatGPT and ElevenLabs connections. No normal lessons were copied into it and normal learner preferences were unchanged.

The completed run used requested/served **gpt-6-astra**, with **ElevenLabs** speech. It began at 14:05:16 IST and completed at 14:16:02 IST on 14 November 2026. It generated one compact beginner photosynthesis lesson, not a prerecorded fixture.

- Five teaching steps completed with durable presentation acknowledgements.
- Ordered plant → leaf → chloroplast focus had actual spatial geometry (3, 6 and 13 nodes), 2D camera cues and 3D camera cues.
- Twenty native audio-buffer starts contained signal and ended; this includes restarting a paused chunk, rather than twenty distinct teaching steps.
- Pause before the first prepared beat kept speech silent until Resume.
- Pause during narration kept the audio cursor and visual timeline stable; Resume completed playback.
- A diagnostic question about oxygen's source and a fresh transfer question about a plant in darkness received actual model assessments. Both were recorded correct.
- The roadmap reached completed status after the closing narration. No runtime alert passed the gate.

The first exploratory run found overlapping labels and viewport clipping, which were corrected. Its test harness also attempted a duplicate answer while assessment was pending; answer identity tracking fixed that harness error. It is not counted as a complete passing run.

The final package additionally restores the previous equation-bounds behavior, covered by a focused regression; the biology geometry is unchanged by that correction. The exact final packaged executable reopened the completed live session and replayed its closing explanation through four real voice buffers. Progress and assessment evidence remained unchanged, and no alert appeared.

## Automated verification

- Final complete suite: **1,500 passed, one optional test skipped**.
- TypeScript and ESLint passed.
- Native tests passed for voice recovery, saved pause/resume, visual story/assessment restoration, and desktop/short-screen viewport sizing.
- A Windows import-cleanup assertion now uses the same bounded directory-visibility allowance as its adjacent recovery test; publication and preserved-document assertions remain immediate.

## Evidence

- Complete run: `.test-tmp/lesson-reliability-live/final-run/progress.json`
- Generated lesson: `.test-tmp/lesson-reliability-live/final-run/complete-session.json`
- Camera/checkpoint/completion evidence: `.test-tmp/lesson-reliability-live/final-run/playback-evidence.json`
- Final package replay: `.test-tmp/lesson-reliability-live/final-run/final-package.json`
- Screenshots: `.test-tmp/lesson-reliability-live/final-run/`
- Release test log: `.test-tmp/lesson-reliability-release-suite.log`
- Final installer: `release/lesson-reliability-0.8.7-final/Canvas Atlas Setup 0.8.7.exe`

Final executable SHA-256: `2b6dc47acc83d3a70c3ab19a1a38475d409e8487d0d8ade4b3a3115cedcfb869`.

Final app archive SHA-256: `8a970b8ec4a3fadad182d9186a8677f6b09ced9f5cab30e147d1c2efddf83fc0`.

## Installation

Installed 0.8.7 after both live gates passed. Installed executable and archive hashes match the verified final package. A consistent backup was taken before installation. All 22 normal-profile lesson snapshots, preferences and encrypted connection records were unchanged by installation; SQLite quick-check passed.

Installed-app startup then verified the normal library has 22 lessons, gpt-6-astra is ready, ElevenLabs remains selected, and both saved voice keys are present. Details: `.test-tmp/lesson-reliability-install/{before,after,installation,startup}.json`.
