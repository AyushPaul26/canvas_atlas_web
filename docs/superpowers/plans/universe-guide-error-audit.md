# Universe guide rejection audit — 2026-11-14

Planning evidence only. No production code changed, no credentials inspected, and no live model request made.

## Confirmed failure and limits of the screenshot

- `apps/desktop/src/main/universe/universe-service.ts:137` rejects every completion with either zero `sourceIds` or any source ID outside the selected immutable snapshot, using the same message: `Guide citation is absent from the trusted evidence`.
- The provider output schema (`apps/desktop/src/main/universe-provider.ts:7`) and public reply schema (`packages/protocol/src/universe.ts:37`) both permit an empty array. The prompt limits citations to supplied evidence, but does not say that a pure greeting must cite anything (`universe-service.ts:135`). A valid, claim-free greeting can therefore pass both shape checks and fail final admission.
- The exact screenshot message is a post-generation provenance rejection, not the missing-credentials message. `createUniverseCompletion` checks readiness, admits safety, completes generation, checks provider scope, and parses output before service admission (`universe-provider.ts:15-30`). Missing configuration has distinct errors at `universe-service.ts:131` and `ai/provider-manager.ts:132-136`.
- A greeting with `sourceIds: []` deterministically reproduces the screenshot. The screenshot alone cannot distinguish an empty list from an unknown ID because the error merges both; the actual rejected response was not inspected.
- `UniverseWorkspace.tsx:152` saves only the message string. `UniverseWorkspace.tsx:182` offers **Open AI settings** for every guide failure, including this provenance rejection. The button does not establish that authentication failed.

## Offline verification

Temporary harness: `.test-tmp/universe-guide-audit/repro.test.ts`, with `.test-tmp/universe-guide-audit/vitest.config.ts`.

Command:

```text
node node_modules/vitest/vitest.mjs run --config .test-tmp/universe-guide-audit/vitest.config.ts
```

Result: **9 tests passed**. Fake ready provider plus real provider adapter/service reproduce these current behaviors:

1. Protocol accepts `{answer: 'Hi! What would you like to explore?', sourceIds: [], directives: []}`; the service rejects it with the screenshot message after one fake provider call.
2. Claim-free clarification with no sources gets the same rejection.
3. Unknown source ID gets the same rejection.
4. Absent completion provider produces a different configuration error.
5. Exact cited canonical TRAPPIST-1 orbital-period statement passes.
6. Numerically equivalent prose is rejected.
7. Source retrieval date from the snapshot is rejected because it is not a canonical numeric fact.
8. Unsupported number words pass when any real source ID is present.
9. Negation wrapped around an exact canonical numeric statement passes.

Existing relevant checks:

```text
node node_modules/vitest/vitest.mjs run tests/integration/universe-guide.test.ts tests/unit/universe-provider.test.ts tests/unit/universe-contracts.test.ts tests/unit/universe-ipc-boundary.test.ts apps/desktop/src/renderer/universe/UniverseWorkspace.test.tsx
```

Result: **37 tests passed across 5 files**. Existing tests cover provider setup, invalid IDs, unsupported digits/property/unit substitutions, code output, cancellation, known object names, provider-scope changes, IPC sender checks, and UI draft preservation. They omit empty-citation greetings/clarifications and error-specific recovery actions. The current Electron E2E (`tests/e2e/universe.spec.ts:5`) exercises signed-out exploration/media/saved snapshots, not guide generation.

## Narrow proposed correction

Keep factual provenance checks strict and retain the current reply schema. Add a small main-owned registry of complete, vetted, claim-free strings, such as:

- `Hi! What would you like to explore?`
- `Would you like to explore the model, the observations, or the sources?`
- `Which part would you like me to explain?`

Put these exact supported alternatives into guide instructions. Main-process validation may accept `sourceIds: []` only when **the entire answer** is a registry member and `directives: []`. Trim outer whitespace only; do not use a broad natural-language classifier. These generic templates do not interpolate upstream object text. All replies still pass strict shape, executable-content, numeric, and directive validation; any supplied unknown ID remains invalid.

Every other reply, including a greeting followed by a scientific assertion, requires nonempty snapshot-valid source IDs and all existing numeric/directive checks. A model-owned `kind`, `claimFree`, or `needsCitation` field must never disable validation. Neither a greeting-like user request, short answer, nor absence of digits proves that generated text has no scientific claim. Do not fabricate a first-source citation or accept arbitrary citation-free prose.

This is a deliberately narrow initial behavior. Supporting arbitrary conversational prose without false exemptions requires a stronger validated response contract, not a looser empty-array check. Keep provider readiness/safety behavior in place; avoid introducing silent offline scientific answers.

## Numeric validation: preserve it, describe it honestly

`universe-service.ts:21-30` builds canonical strings from non-null measurements, a subset of planet properties, digit-containing claims, and investigation period/epoch. At `:141-144`, the service removes exact strings whose source sets intersect the reply's sources, removes known object identifiers, then rejects remaining ASCII digits.

This prevents the tested property/unit/number swaps. It also intentionally rejects formatting changes, rounding, conversion, correct prose, numbered lists, and most dates/counts. It excludes some snapshot properties (for example inclinations and source dates) from the canonical set. Matching is case-sensitive. Do not solve greetings by removing this guard or broadly allowing arbitrary numbers.

It is not semantic fact verification: valid source IDs do not prove a sentence is entailed; words such as “nine thousand” and a negated exact statement can pass. If natural numerical explanation is a later requirement, design structured fact references rendered by the main process, including property, unit, basis, uncertainty, and source association. Treat that as a separate hardening task; do not claim current validation guarantees all prose is scientifically true.

## Recovery/error UX

Use stable guide-specific error codes, not provider-error string matching in the renderer. Transport expected failures in a validated result envelope at `universe-ipc.ts:14`, with a safe message and explicit recovery action; `preload/app-bridge.ts:8` currently forwards `invoke` unchanged, so relying on custom thrown Error properties would be fragile. Preserve the existing sender/main-frame checks.

Suggested categories and UI:

| Category | User-facing behavior |
|---|---|
| Provider setup/auth/model unavailable | Explain connection/model issue; show Open AI settings. |
| Invalid JSON/output shape | “The guide could not format an answer. Try again.” Keep question editable. |
| Missing/unknown citation or unsupported number | “The guide could not verify that answer against these sources. Try again or ask a narrower question.” Show Retry; no settings link. |
| Transport/timeout/rate limit | Safe connection/rate-limit message with suitable retry; no implication credentials are missing. |
| Snapshot unavailable/mismatch | Explain that selected evidence must be reloaded; no automatic silent switch of snapshot. |
| Canceled/provider changed | Discard late results, retain draft, respect existing request/version guards. |
| Save failure before generation | Explain that the exploration could not be saved; provider has not yet been called (`UniverseWorkspace.tsx:144`). |

Do not expose raw response bodies, credentials, or rejected text in user errors. Main-side diagnostics can record reason code, request ID, snapshot ID, whether citations were empty, unknown-ID count, and attempt count without storing secrets or complete prompts.

## Repair bounds

Automatic repair is not necessary to fix the greeting bug. First improve the contract/prompt and recovery action. If included, cap it at one additional generation for repairable shape/provenance failures; never loop until accepted. Hold the original snapshot, overall deadline, AbortSignal, selected provider/model/credential scope, and safety admission/review boundaries. Send fixed validation reason codes plus the same trusted evidence; do not silently add sources, strip unmatched numbers, or publish a partial response. Run the complete validator on the repaired result. Abort on cancellation/provider change and do not retry auth, policy, transport, or executable-content failures as provenance repair. If the second result fails, return the classified failure and keep the draft.

## Required regression tests for implementation

1. `hi` on TRAPPIST-1 with each vetted greeting/clarification and empty citations succeeds through provider adapter plus service; no science citation appears in UI.
2. Scientific response with `[]` fails even when the question was `hi`; mixed greeting-plus-fact fails; prefix/suffix additions to a safe template fail.
3. Model `kind: 'conversation'` or `needsCitation: false` is rejected by strict schema; arbitrary no-digit factual prose does not receive an empty-citation exemption.
4. Approved template with unknown IDs still fails; approved template with directives does not bypass directive/citation validation.
5. Existing valid canonical fact succeeds; nonexistent IDs, property/unit swaps, unsupported digits, executable text, and illegal directives remain rejected.
6. UI receives a typed provenance error: draft remains, Retry is offered, Open AI settings is absent. Auth/setup error offers settings. Cancellation has no late answer or stale error.
7. IPC error envelope validates all fields and retains sender/frame enforcement; forged renderer classification cannot skip service validation.
8. If repair is implemented: first invalid/second valid, two invalid, cancellation during repair, provider-scope change between attempts, same snapshot/deadline retained, safety review on both attempts, maximum two generations.

No full live paid reproduction is needed for these tests. Keep the temporary audit tests as documented current behavior rather than confusing them with post-fix expected results.
