# Lesson reliability repair and release gate

User-approved scope: fix the seven audited generation/playback failures, then prove a complete new photosynthesis lesson with the saved real AI and voice connection before installing the candidate.

1. Repair hierarchical visual bindings and connect semantic biology builders to production shot compilation. Verify usable plant, leaf, chloroplast scenes and focus cues without replacing personalized narration with a canned lesson.
2. Distinguish internal output review from learner ambiguity; retain fail-closed safety and add bounded stage/surface/task diagnostics without raw content or credentials.
3. Restore direct retry after zero-beat generation failure, persist paused progress, and resume content queued while the first generation was paused.
4. Stop unchanged background model discovery from canceling active playback or speech; preserve cancellation for genuine model/connection invalidation.
5. Add regression tests for each failure, run typecheck/lint/unit/integration/native playback checks, and review the combined patch.
6. Build an uninstalled candidate. Use an isolated test profile and the user's authorized protected connections for a complete new AI-generated photosynthesis lesson. Record actual audio signal/completion, plant → leaf → chloroplast scene/focus changes, understanding checks, pause/resume and completion. Diagnose and repair any failure before proceeding.
7. Only after that gate passes, preserve the normal library/settings/keys, install the candidate, verify its version/artifact identity and preservation, and open it.

Decisions: reuse the current checkout and preserve prior uncommitted work; no web image/video feature in this repair. Protected credentials may be used only through intended app provider flows and must never appear in logs or plaintext files. New live-test lessons stay in the isolated profile.

## Progress

- Implemented with failing-then-passing regressions: hierarchical bindings, production semantic builders and camera focus, shot progression, contextual safety recovery/audit, paused queued playback, first-step recovery, durable pause status, unchanged model catalog refresh.
- Fresh review caught and repairs cover: fixed builder scaffold provenance through actual Guardian; pause during follow-up admission; retry after automatic continuation failure. Static scaffold alone is registered trusted; dynamic AI names and narration still require reviewed provenance.
- Root regressions: provider manager 48/48; coordinator/progress 25/25; story sequence/planner/progress 10/10. First full integrated run had three failures in fixtures/edge tests concurrently being updated; final authoritative run is pending.
- Live verification uses a fresh isolated protected profile (no normal lessons copied), a compact beginner photosynthesis lesson with one roadmap concept, three ordered views, diagnostic and transfer questions. Normal advanced learner preferences are untouched.
- Release candidate version: 0.8.7. Final typecheck/build passed; complete suite 1,496 passed / 1 optional skipped. Three native voice/playback/story checks passed. Fresh candidate installer built successfully; not installed.
- First live candidate run started 2026-11-14 13:53 IST with actual gpt-6-astra and saved ElevenLabs voice, in `.test-tmp/lesson-reliability-live/profile`. It generated and narrated all three ordered views; generation pause and speech pause/resume passed. The harness then tried to submit the same answer twice while assessment was pending and timed out (harness fixed with answered-question identity tracking). This is NOT a complete passing live run.
- Visual inspection additionally found generated geometry covering authored labels and an active 2D canvas taller than its visible area. Corrective geometry/context framing and responsive sizing are being applied and tested before the final live rerun.
- Final full live run PASSED: gpt-6-astra + ElevenLabs; five completed steps; actual 3D plant, leaf and chloroplast; two correct assessments; stable generation/speech pause and successful resume. Completed 14:16:02 IST.
- Final package replay PASSED with four real audio buffers, unchanged completed progress/assessment evidence and no alerts. Final equation compatibility correction passed a regression; final complete suite: 1,500 passed, one optional skipped.
- Installation gate PASSED. Installed 0.8.7; exact executable/archive match; 22 lessons, preferences and encrypted connection records preserved; installed startup/model readiness/voice configuration verified.
- Verification report: `docs/lesson-reliability-verification-2026-11-14.md`.
