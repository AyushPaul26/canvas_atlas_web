# Learning and notes without secondary AI review

The desktop app now selects `SafetyGuardian` local mode. Lesson admission,
provider input, generated explanations, notes and saved material no longer
depend on a separate AI classifier or its confidence, capacity or availability.
Local mode also removes the exact-text derivation check that could reject
otherwise valid assembled notes and source credits. Existing saved lessons
can be validated locally without an old model-review receipt.

Deterministic content checks, schema validation, request binding, cancellation,
provider identity checks and notes evidence validation remain active. The AI
provider's own policies remain in effect. Local and model-reviewed receipts use
separate policy identities. Model review remains available to existing callers
that explicitly use the Guardian's default mode; desktop startup uses local mode.

Validation: regression tests first reproduced unavailable-reviewer and missing
receipt failures. The local-mode unit tests pass, and real document/notes
publication tests pass for all five bundled objects in both modes, including an
unavailable reviewer in local mode. Typecheck, changed-file lint and production
build pass. The full suite initially passed 1,650 tests with nine failures and one
skip. All nine failures passed on rerun: simulation-envelope, universe-learning-flow
and model-runtime with one worker; chatgpt-auth and current-build-manifest with
native permissions for localhost callbacks and junction fixtures.
