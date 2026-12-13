# Know Your Universe → Canvas Atlas learning

Design proposal and code analysis, 14 November 2026. **Planning only: no product implementation in this change.**

## Requested outcome

Add one bottom action, **Learn in Canvas Atlas**, to the currently selected object in Know Your Universe. It creates an ordinary Canvas Atlas lesson, prepares its roadmap, and opens the existing learning workspace. The learner previews the roadmap and presses the existing **Start Teaching** button. Include the selected object's evidence in that lesson and fix the guide rejection shown after asking “hi.” Preserve the rest of the application.

The user explicitly set aside broader object discovery and live simulation work. This proposal does not expand catalog search, add Earth/black hole lookup, generate new 3D object families, rerun Tessa research, or replace the teaching engine.

## Analysis scope and current architecture

The audit mapped the desktop application and supporting packages, then traced the complete affected path through renderer navigation, IPC, admission, persistence, planning, evidence retrieval, teaching, source previews, notes, and tests. It also examined the separate Universe guide path. This is a feature integration audit, not a claim that every generated asset, dependency, historical Tessa run, or line of the sibling projects was reviewed.

Paths in this document are relative to `living-canvas`.

| Area | Current responsibility | Implication for this feature |
| --- | --- | --- |
| `apps/desktop/src/renderer/App.tsx` | Navigation, model readiness, lesson creation, roadmap preview, teaching/playback, pause/save, settings | Own the handoff here; reuse the normal learning screen and lifecycle. |
| `renderer/universe/UniverseWorkspace.tsx` and adjacent components | Selected object/snapshot, Explore/Planet Hunt/Saved, guide, notes, media and 3D view | Add one footer callback; keep existing controls and content. |
| `main/universe/*`, `main/universe-provider.ts`, `main/universe-ipc.ts` | Trusted snapshots, sources, local saved explorations, optional remote guide | Resolve the exact selected snapshot in main; do not use renderer-supplied scientific text. |
| `main/ipc-router.ts`, `preload/app-bridge.ts`, `packages/protocol` | Typed native operations, trusted sender checks, cancellation, data contracts | Add an IDs-only lesson entry point to existing lesson admission. |
| `main/ai/learning-plan-coordinator.ts`, `packages/teacher/src/planner.ts` | Topic roadmap generation and bounded repair | Currently forbids all source references; add a conditional branch for a Universe-origin lesson. |
| `main/documents/*`, `main/storage/document-repository.ts` | Canonical materials, source ranges, publication/recovery, retrieval | Adapt Universe evidence to this system instead of creating a second citation format. |
| `main/storage/session-repository.ts`, `database.ts` | Saved sessions, accepted plans, progress, checkpoints; SQLite schema v3 | Add optional origin metadata and durable request deduplication using existing JSON/preferences. |
| `main/ai/lesson-coordinator.ts`, `visual-story-planner.ts`, `packages/teacher` | Source-aware teaching and visual-story generation | Reuse existing inputs, with mandatory object limitations retained in context. |
| `packages/scene`, `packages/simulation`, `main/sandbox`, `main/voice`, `packages/voice` | Canvas rendering, simulations, execution isolation and speech | No replacement or new simulation/voice backend needed. |
| `main/notes`, `renderer/materials/SourcePreview.tsx` | Notes, credits, source preview | Existing excerpts work; extend provenance/credits without changing the lesson UX. |
| `../Know your universe` | Full renamed Tessa checkout; the app uses selected adapted data/geometry | No additional clone or upstream modification required. |
| `../graphify` | Separate repository analysis tooling | No runtime integration change needed. |

The main integration gap is concrete: `createSession(topic)` only creates a topic lesson. Passing “TRAPPIST-1” alone would produce a generic lesson without the selected snapshot, candidate classification, source dates, or existing evidence citations. Passing a large JSON prompt as the topic would still bypass the material/reference model and hit context limits.

The existing source-backed teaching machinery is already suitable. What is missing is a reliable bridge from a selected Universe object to that machinery **before** its roadmap exists.

## Learner experience

1. The learner selects any currently supported object in Explore, Planet Hunt, or Saved.
2. At the very bottom, below the current guide and personal-note area, a small footer reads **Continue learning about TRAPPIST-1** and offers **Learn in Canvas Atlas**. The name follows the actual loaded selection. Existing guide/save actions remain where they are.
3. Clicking pauses the Universe animation/audio, cancels its outstanding guide request, and preserves the existing prior-lesson pause/save lifecycle. It does not submit the personal note or guide answer as scientific evidence.
4. The button reads **Preparing lesson…** while the selected snapshot is admitted and saved. It is unavailable while an object is loading, a selection has failed, settings are open, or a handoff/save is already pending. An old object left visible during loading cannot be launched accidentally.
5. A new ordinary lesson opens in Canvas Atlas with its existing **Preparing roadmap…** state. No topic retyping, document picker, course picker, or extra provider setup screen is introduced.
6. The existing roadmap appears. The learner presses **Start Teaching**, then uses normal canvas explanations, questions, voice, progress, source previews, and notes.
7. The lesson appears in **My lessons** and can be resumed normally. It keeps its original evidence even if Know Your Universe refreshes later.

For TRAPPIST-1, an illustrative roadmap might cover the host star, interpreting the listed planets and orbit parameters, what those observations establish, and what the model assumes. This is an example, not a hardcoded curriculum. The model chooses a manageable sequence using the selected evidence and saved learning preferences. Unsupported formation/discovery details must not be invented or attributed to a source that does not contain them.

The control follows existing Canvas Atlas typography, color, focus, keyboard, and busy-state conventions. Use the full action label rather than the ambiguous “Canvas Atlas.” It wraps vertically at narrow widths; no new floating overlay or observatory redesign.

## Chosen architecture

```text
Selected object ID + snapshot ID
          ↓
App handoff admission (one request ID)
          ↓
Main resolves exact saved snapshot
          ↓
Canonical study material + immutable provenance
          ↓
Atomic material/session/request publication
          ↓
Existing planTopic with selected source excerpts
          ↓
Existing roadmap → Start Teaching → normal lesson
```

### Contract and trust boundary

Add `beginUniverseLesson({requestId, objectId, snapshotId}): Promise<LessonSession>` to the core lesson IPC registration. Validate a strict request with existing bounded Universe identifier rules. The renderer cannot submit an alternative topic, source URL, document path, facts, model selection, or prompt. Main resolves the exact snapshot using the existing pinned lookup and checks object membership. It does not refresh or search during handoff.

Use the existing `cancelSafetyAdmission(requestId)` boundary, connected through the new operation to material preparation/publication. `cancelUniverseRequest` currently cancels only Universe service work and is insufficient on its own. Keep sender/main-frame verification, configured-provider checks, safety admission, source review, and current-provider checks.

`beginUniverseLesson` saves a normal lesson; it does not make a planning or teaching generation call. The renderer invokes the existing `planTopic` afterward. A successfully retried request that returns an already planned lesson uses the existing load/resume path and **does not replan**; current replanning resets learning progress.

### Saved origin and study material

Add a strict, versioned optional `LessonSession.origin` with `kind:'universe'`, request/object/snapshot IDs, snapshot hash, adapter version, document ID/extraction version, required qualifier references, and capture time. Validate this branch on creation/load. Legacy sessions omit it. Keep the full scientific payload out of the session JSON/topic.

Generate deterministic, readable source text internally from the selected snapshot. Preserve:

- Identity, aliases, kind, exact snapshot and source association.
- Claims, measurements, units, uncertainties, and measured/derived/illustrative/unknown distinctions. Null unknown values remain unknown.
- Planet parameters together with their fallback/orientation/phase assumptions.
- Candidate/confirmed/rejected/flagged status, recorded investigation verdict, limitations, and revision. A recorded model verdict is not a new observation or confirmed discovery.
- Source publisher/title/URL, original observed/published/retrieved dates, content hash, credit and rights.
- Distinction between observation, sonification, synthetic audio, and explanatory geometry where relevant.

Exclude camera/view state, elapsed animation time, media bytes, and large light-curve arrays from teaching text. Do not present display size, illustrative orbital phase, beam geometry, or an app refresh time as a scientific measurement.

Use the existing canonical DocumentSection/SourceRef system, including UTF-16 offsets and extraction versions. Add an explicit `provider:'universe'` provenance branch alongside the existing Wikipedia branch. Never give NASA/Tessa material Wikipedia's license or pretend the full linked articles were downloaded.

The Universe provenance sidecar stores the full validated selected `UniverseObject` minus presentation-only `cache`, together with adapter version and canonical text hash. This preserves bundled seeds independently of future app resources and mutable latest pointers. The snapshot hash is computed from versioned deterministic serialization of that retained snapshot; the material hash covers the generated text. Upstream source hashes remain distinct. Apply a 1 MiB bound to each generated text/provenance envelope and reject oversized input before publication rather than silently losing scientific qualifications. Preserve the existing 8 KiB Wikipedia provenance bound through provider-specific validation.

Compact orientation/limitation excerpts must be supplied for every Universe roadmap, teaching, and visual-story request. Keep measurement-specific caveats beside their claims. Reserve the required excerpt space before ordinary retrieval/trimming; if required qualifiers cannot fit, fail with a useful error rather than supply unqualified claims. Enforce this at the final bounded provider context, not only at SourceIndex output.

Source previews continue displaying local readable excerpts. Full provenance remains in the material; source credits for notes come from that typed provenance, with explicit bounds. Include the reviewed provenance itself among the approved parents used to derive those credits; the existing manifest/sections parent alone cannot establish the provenance-only attribution. Do not silently squeeze all rights/credits into the current short manifest-warning fields. Existing JSON lesson export contains origin and source references; this proposal does not promise a portable archive of document files.

### Publication and retry

Reuse DocumentService's staging/journal/promotion/recovery path. Add a main-only synchronous publication finalizer that runs inside the existing SQLite transaction after document sections are saved and before the import commit marker. It creates the session with saved preferences/origin and writes `universe-handoff:<requestId>`. The finalizer must run for reused/deduplicated material too. Do not run it in a nontransactional fallback or place awaited provider/file work inside the database transaction.

Use `existingDocumentIds: []` for this internally prepared material so unrelated documents do not trigger the existing five-file course limit. A new intentional lesson may reuse the same immutable material without reusing another lesson's progress.

The request preference has a strict versioned binding to object/snapshot/session. Reserve in-flight requests before asynchronous work. Identical concurrent retries share one result; reuse of an ID for different input fails. Before commit, cancellation/provider change/review denial creates no lesson or request mapping. After commit, retain the lesson even if navigation is canceled; the same request can recover it after restart. Deleting that lesson replaces its exact request record with a small `deleted` tombstone, so an old request cannot silently recreate it. A new deliberate click uses a fresh request ID.

This uses the existing schema v3 JSON/preferences facilities. No database migration or second database is needed. The normal lesson delete/export/load paths must preserve these semantics without modifying unrelated lessons.

### Roadmap and teaching integration

Add a main-only planning evidence resolver to `LearningPlanCoordinator`. For a Universe origin, it resolves the stored internal material before the plan exists, reviews it, and supplies bounded exact excerpts. The planner receives the selected evidence and required qualifiers along with the saved learning preferences.

The model must return the exact allowed source document IDs and real excerpt-contained references for every grounded concept. Validate both persisted section membership and containment in the excerpts actually sent. A citation proves source-span membership, not scientific entailment; prompts must distinguish supported statements from general explanations and acknowledge missing information. Keep existing bounded planning repairs and topic-only behavior, which continues requiring empty source arrays.

Await `documentsReady` for the new entry point and source-backed planning. Add `planner.cancel(sessionId)` to the existing interrupt path; currently Pause can invalidate the renderer while the planner continues running. Keep current cancellation/provider/model/safety guards.

After planning, the existing lesson coordinator and visual-story planner already retrieve evidence from the plan's document IDs. Reuse them, ensuring the mandatory qualifier excerpt survives their final context budgets. No new teaching beat format, canvas engine, source reference format, voice engine, or course UI is required.

### Renderer lifecycle and failures

Keep orchestration in App; the Universe component supplies selected IDs and scoped cancellation only. Use the existing synchronous action lock. Capture selection generation, request ID, provider/model identity and current screen before asynchronous work; check them after awaits. Selection changes, navigation, settings, provider changes, unmount, and closing invalidate the matching admission and suppress late redirects/errors.

Pause/save the previous lesson before creating another. If saving fails, remain in the explorer and show the failure. Reset the same presentation state as normal lesson loading, including stale visual frames/source previews. Refresh My lessons after creation even when roadmap planning fails.

| Failure | Behavior |
| --- | --- |
| No available configured AI model | Open existing AI settings and retain selection; explicit retry after setup. No lesson created first. |
| Snapshot missing/mismatched | Stay in Universe and ask for that object to be reloaded; no silent switch to newer evidence. |
| Material review/storage failure before commit | Keep selection, show retry, no half-created lesson. |
| Roadmap generation failure after commit | Keep the saved lesson and show existing Retry roadmap; retry uses that session. |
| Canceled before commit | No lesson or material association; no late navigation. |
| Canceled after commit | Keep durable lesson; suppress late navigation and recover by retry/history. |
| Retry returns a lesson with a roadmap | Restore it without regeneration or loss of progress. |

## Guide error: verified cause and correction

The screenshot text comes from `main/universe/universe-service.ts:137`. It rejects a generated reply if its citation list is empty **or** contains an unknown source ID. The provider/public schemas already allow an empty list. A harmless greeting with `sourceIds: []` therefore passes shape validation and is rejected afterward.

A fake ready provider reproduces the exact error for “Hi! What would you like to explore?” No live rejected response was inspected, so the screenshot alone cannot prove whether that particular response had empty or unknown citations. Missing AI configuration has a different earlier error. The renderer currently offers **Open AI settings** for every guide failure, which misdiagnoses this validation case.

Use the narrow fix:

1. Add a tiny main-owned registry of full, claim-free greeting/clarification strings and teach the provider those exact alternatives. Empty citations are allowed only when the **entire trimmed answer** equals one registry string and directives are empty. Do not interpolate untrusted object text into these templates.
2. Preserve shape, source membership, numeric, executable-content, safety, provider-scope, and scene-directive checks. Mixed greeting-plus-fact text and all other scientific answers still need valid citations. Do not trust a model's self-declared “conversational” flag or attach a fake citation.
3. Return expected guide errors through a strict serializable result envelope. Electron IPC does not reliably preserve custom properties on thrown errors. Use stable codes and explicit recovery actions at the protocol/main/UI boundary. Classify setup/auth/model failures where structured readiness/provider status is known, preserving cancellation; do not guess their category from the renderer's error string. Unexpected unclassified provider failures use a safe generic retry response.
4. Offer **Retry** for answer-format/provenance failures, **Open AI settings** for actual setup/auth/model issues, and a reload action for unavailable evidence. Preserve the draft and discard canceled/stale responses. Classify source-save failure separately before generation. Unknown failures get a safe generic retry message, not guessed authentication advice.
5. Do not add automatic regeneration in this first fix. Manual retry is explicit and uses the same selected snapshot. No rejected scientific answer is displayed as a fallback.

The existing numeric guard is exact-string based: it can reject valid paraphrases/dates and accept some unsupported prose/negations. Preserve it for this scoped fix; do not describe it as semantic truth verification. General scientific-answer validation is separate work.

## Verification and acceptance

Audit evidence: **9 deterministic guide audit tests passed**, and **37 existing guide/provider/contracts/IPC/UI tests passed across five files**. These validate current behavior and expose the gap; they are not tests of an implemented handoff. No live provider calls, account changes, or product updates were performed for this plan.

Implementation acceptance:

- Every currently supported loaded object can enter the normal lesson flow through the bottom action, including a recorded candidate.
- One logical click creates one session; a retry never overwrites progress or silently changes snapshot.
- The roadmap precedes teaching; no automatic `startConcept` call.
- Sources, dates, uncertainties and candidate/model limitations survive save/reopen, refresh, retrieval and source preview.
- Greetings work without fabricated citations; uncited factual/mixed output remains rejected; error recovery matches the real failure.
- Existing Explore/Planet Hunt/Saved, visual controls, sound, notes, search, ordinary topic lessons, document lessons, and Wikipedia provenance retain their behavior.
- Focused unit/integration tests, an isolated-profile Electron handoff scenario, typecheck and production build pass. Use fake providers/local fixtures; no paid calls or real user-library mutation in tests.

Detailed implementation tasks are in [the implementation plan](../plans/2026-11-14-universe-learning-handoff.md). Supporting evidence: [learning flow audit](../plans/universe-handoff-flow-audit.md), [storage/provenance audit](../plans/universe-handoff-storage-audit.md), and [guide error audit](../plans/universe-guide-error-audit.md). This design's choices resolve the alternatives in those earlier audit reports.
