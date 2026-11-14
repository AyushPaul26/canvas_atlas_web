# Assessment and evaluation implementation report

Date: 14 November 2026. Scope: approved Tasks 6–7 new assessment modules and Task 9 evaluation tooling. Existing protocol exports, beat/evidence integration, database migration, app wiring and learner UI are owned by the integration controller. No commits, provider calls, installations or normal-user data access were performed by this worker.

## Implemented modules

- `packages/protocol/src/assessment.ts`: strict bounded rubric, check, assessment, action and cycle schemas; exact plan/version/concept validation. Composed concept keys allow 340 characters so two valid 160-character IDs remain usable. Numeric values and tolerance must be finite; negative tolerance is rejected.
- `packages/teacher/src/assessment.ts`: structured rubric/assessment tools (`assessment.prepare_rubric`, `assessment.assess_answer`), concise student-facing feedback instructions, literal answer quote validation, rubric-allowed misconception validation, fixed source-range validation, and deterministic numeric checking. Supported conversions include length, time, mass, force in N, percent, and dimensionless numbers. Unsupported or ambiguous expressions/units defer to explanatory assessment; units are never inferred.
- `apps/desktop/src/main/ai/assessment-coordinator.ts`: injectable provider/model/store/safety boundaries; initial attempt plus two output repairs; fresh safety admission and output review; cancellation, model, provider identity/scope and saved-state guards. Rubrics are persisted before question publication. Assessment loads saved evidence, accepted beat, pending check and rubric, then matches question-instance/rubric/version/beat/question/concept associations. Repeated prompt text cannot replace question identity. Skipped/help and legacy unbound responses remain ungraded. Numeric results also undergo admission and review. Provider reasoning/history is neither returned as feedback nor stored here.
- `apps/desktop/src/main/storage/assessment-repository.ts`: direct adapter for the shared SQLite connection. Observed evidence remains unchanged; inference is `{version:1,assessment}`. Saves are idempotent and immutable. Rubrics cannot cite unrelated documents even when their ranges are canonically valid. Fresh source revision changes invalidate pending work; historical readings may use retained canonical extractions. Relevant evidence is restricted to the same exact plan/version, the local learner, and the same course; prerequisite evidence is included. Cycle attempt counts cannot decrease or exceed two. A fresh transfer rubric can replace the current rubric in a cycle only for the same concept.
- `apps/desktop/src/main/ai/adaptive-policy.ts`: deterministic clarify/prerequisite/alternative visual/experiment/transfer/advance/choice decisions. Successful independent transfer can advance; assisted correctness requests a fresh transfer. After two unsuccessful remedial interventions the policy offers a choice. It makes no permanent mastery assertion.
- `scripts/eval-learning.mjs`: importable scoring helpers plus fixture and explicit isolated-profile live entry points. Reports configuration, run IDs, splits, raw metric numerators/denominators, separate stage distributions, calls/tokens/cost when measured, and null for unavailable values. Median uses the middle pair for even samples; p95 uses nearest rank.

## Integration interfaces

`new AssessmentCoordinator({store,provider,model,safety?})` exposes the two planned methods:

```ts
prepareQuestion({sessionId,conceptKey,question,kind},signal): Promise<QuestionRubric>
assess({sessionId,evidenceId},signal): Promise<AnswerAssessment>
```

The exported `AssessmentStore` is satisfied directly by `new AssessmentRepository(sessionRepository.db)`. Its context/input DTOs are exported from the coordinator module. The input adapter reads the actual raw evidence, exact accepted beat and retained pending check. Keep the pending check until assessment finishes, then clear it through the existing lesson coordinator. The renderer supplies neither rubric IDs nor verdicts.

Repository public operations: `saveRubric`, `loadRubric(sessionId,id,version)`, `saveAssessment`, `loadRelevant(sessionId,conceptKey)`, `saveCycle`, `loadCycle(sessionId,id)`, `loadLatestCycle(sessionId,conceptKey)`, `loadContext`, `loadAssessmentInput`. `loadRelevant` includes related prerequisite assessments; learner UI should match raw evidence/concept before attributing a result to the active concept. Cycles use stable backend IDs, local learner `default`, and the current rubric ID.

Expected v3 tables, supplied by the controller: `question_rubrics(session_id,id,version,payload)` keyed by session/id/version and `adaptive_cycles(session_id,id,payload)` keyed by session/id, both with session cascade deletion. Existing `learner_evidence.inference` holds assessments. No new assessment table is required.

## Verification

New tests were written and observed failing before their implementation. Later targeted red/green cases also reproduced composed-key rejection, cross-rubric cycle progression, numeric provider-change publication, unsupplied source acceptance, and mismatched-policy rubric acceptance before fixes.

- Fresh targeted run: `npm test -- tests/integration/adaptive-cycle.test.ts tests/integration/assessment-coordinator.test.ts tests/unit/assessment.test.ts tests/unit/adaptive-policy.test.ts tests/unit/learning-eval.test.ts --maxWorkers=2`: **14 passed across five files**.
- `npm run typecheck`: passed on the shared integration tree at the time of the check.
- Scoped ESLint across all owned TS/MJS modules/tests: passed.
- `node --check scripts/eval-learning.mjs`: passed.
- `node scripts/eval-learning.mjs --mode=fixtures`: passed; generated `.test-tmp/learning-eval/fixtures-6ba39c46-7314-459a-ba05-bc942eb9123f.json`. This is a scoring self-check using frozen synthetic predictions, not a provider benchmark.
- Full `npm test -- --maxWorkers=4` was run during concurrent integration: **1,396 passed, 22 failed, one skipped** across 146 files. Failures were reported to the controller: `context-accounting.test.ts` nine (new unconditional empty understanding field changed byte-preserving contexts); `Scene3D.test.tsx` six; `tool-schema.test.ts` two (117 properties exceeded 100, and changed action union); `path-motion-contracts.test.ts` one (117 properties exceeded 100); baseline `chatgpt-auth.test.ts` three (browser opening unavailable) and `current-build-manifest.test.ts` one (junction creation denied). These are integration/environment results, not a claim of a passing whole repository. The controller is resolving integration failures separately.

Tests cover literal quotes, hint-state mismatch, vague-answer uncertainty, allowed diagnoses, source mismatch, supported numeric units/tolerance, incorrect-instance rejection, repeat-transfer rejection, cancelled/changed-provider publication, bounded repair exhaustion, immutable inference, restart binding, isolated session associations, legacy null inference, fixed rubric immutability, and same-concept cross-rubric cycles.

## Evaluation status and outstanding measurements

The 30 answer cases (15 development, 15 held out), 20 retrieval cases (10/10), and three rubrics are explicitly tagged `synthetic-provisional-not-human-reviewed`. They cover photosynthesis and inverse-square reasoning. Frozen predictions validate scoring and zero-denominator handling; their apparent agreement is not measured grading accuracy. They must be scientifically and independently human reviewed before tuning or benchmarking. Visual scenarios are supplied by the scene worker.

Fixture reports contain no fabricated student, provider, citation, token, cost, safety, TTS or latency observations. Citation support requires explicit human adjudication. Independent transfer metrics include only records explicitly marked as actual student observations. Missing measurements produce null, never zero performance or guessed cost.

`node scripts/eval-learning.mjs --mode=live --profile=<isolated-path>` reuses the existing app-authorized `eval-live.mjs` teaching flow. It refuses a nonempty profile without the evaluation marker; connect inside the isolated app, never copy normal credentials. This path is implemented but was not run. It measures an authorized roadmap/first teaching preparation trial and labels that limit explicitly; it does not silently treat prepared output as heard narration or a full adaptive learning cycle.

Remaining work for a measured submission: human rubric/answer/relevance/citation review, fresh matched baseline/adaptive trials, scripted adaptive response submission in the authorized app, recorded independent student transfer, and joined generation/review/compile/safety/TTS diagnostics for request-to-first-usable-narrated-visual latency and complete per-cycle usage. No human learning efficacy, live grading agreement, scientific acceptance, or latency claim is established by this worker. Semantic paraphrase assessment and transfer novelty remain constrained provider judgments, not proofs furnished by schema validation.
