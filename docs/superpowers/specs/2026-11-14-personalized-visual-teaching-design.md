# Personalized Visual Teaching Engine — Proposed Design

Date: 14 November 2026 (IST). Baseline: Canvas Atlas 0.8.5, commit `9f58375`.
Status: user authorized implementation on 14 November 2026. See `../../personalized-teaching-verification-2026-11-14.md` for delivered behavior, checks and validation boundaries.

## Intent and accepted direction

Preserve the core product: a personal AI teacher generates substantive explanations, narrates them, draws and animates as it speaks, and responds to interruptions. Extend it to plan coherent journeys across scales and assess whether its explanation helped. The user explicitly selected animated diagrams and realistic 3D, and emphasized that personalized generation and explanatory narration remain the core USP.

First priority is a convincing AI & Intelligent Systems submission, followed by improved student understanding and retention. The recommended release sequence is narration-driven diagrams plus procedural 3D, then assessed adaptation, then curated realistic 3D and optional online content discovery. This sequence is a planning recommendation, not a delivery-time guarantee.

Success is an AI-generated photosynthesis lesson that can show a plant, focus on a particular leaf, transition to a leaf section and mesophyll cell, reveal a chloroplast, explain relevant processes, ask a diagnostic question, and choose a different explanation when evidence warrants it. Another topic must also work to demonstrate a general engine rather than a single scripted showcase.

## Approaches

1. Generate an image/video for every explanation. Useful for illustration, but object identity, editable anatomy, text, predictable timing, interruption and live assessment need extra systems. Keep optional illustration/video export outside the critical path.
2. Generate and execute arbitrary animation/3D application code. Broad flexibility, with high validation, runtime, packaging and replay costs. Do not add another execution surface.
3. Generate a semantic storyboard, narration and bounded visual specifications; compile them into the existing deterministic renderer. Reuse visual parts and approved assets, while generating the lesson composition, explanation, questions and adaptation. **Recommended hybrid**, consistent with the user's selected diagrams + 3D direction.

Reusable parts are shape builders, known object relationships, asset metadata and scientific checks. They are not fixed full lessons. At the same topic and level, a request such as “focus on where oxygen comes from” must produce a materially different story from “explain the overall energy transformation.”

## What exists and what is missing

- `packages/protocol/src/visuals.ts` already defines timed visibility, highlight, tween, path, 2D camera and experiment cues, and bounded primitive 3D scenes.
- `packages/scene/src/timeline.ts` evaluates frames from accepted immutable beats. `SceneCanvas.tsx` fits geometry, including hidden reveals. `Scene3D.tsx` renders primitive geometry; it does not load arbitrary anatomical models.
- Narration chunks and presentation receipts drive continuation. Preserve this coordination and the distinction between presented content and understanding.
- Teacher prompts already encourage alternative explanations after confusion. Raw checks are stored, but structured correctness and a bounded remediation policy are missing.
- `SourceIndex` supports FTS5/BM25 with lexical fallback and bounded source excerpts. Source ranges are verified; claim support and retrieval accuracy require separate evaluation.
- Existing scene entities have no object group, image or semantic cross-scale hierarchy. A camera zoom alone cannot reveal structure that was never represented.

## Example experience: photosynthesis

| View | Narrated purpose | Interaction / evidence |
|---|---|---|
| Plant | Introduce light energy, water and carbon dioxide in the context of the learner's question | Ask for a prediction before revealing a result |
| Selected leaf | Keep the same semantic leaf identity; explain why this view matters | Focus on the leaf and retain a breadcrumb back to the plant |
| Leaf section / mesophyll cell | Explain the change in scale and relevant structures | Reveal only the labels needed for this explanation |
| Chloroplast | Identify the organelle and distinguish structures at the chosen level | Rotate a useful 3D view or use an equivalent 2D section |
| Process | Separate light-dependent processes from carbon fixation when appropriate to level | Trace water, carbon dioxide and energy with distinct labeled paths |
| Assessment | Check the specific objective without disclosing the answer | Evaluate, clarify uncertainty, or choose an intervention |

Detailed molecular views are conditional on depth and prerequisites. Never require every learner to see every view. Label schematic transitions “not to scale”; use a matched transition or cutaway between distinct scales instead of implying a literal physically accurate continuous microscope zoom. Scientific acceptance cases include: oxygen release traced to water, carbon in carbohydrates traced to carbon dioxide, and light represented as energy rather than a material ingredient. Human reviewers approve the acceptance corpus before evaluation.

## Architecture

`request + preferences + assessed evidence -> source evidence -> story planning -> shot generation -> validation/compilation -> accepted teaching beat -> narration-driven timeline -> student response -> assessment -> bounded next action`

Keep the existing provider, voice, safety, persistence and renderer boundaries. Add focused modules; avoid placing the whole feature in `App.tsx` or `lesson-coordinator.ts`.

### Story planning and generation

Introduce `VisualStoryPlan` version 1: a bounded semantic object graph, pedagogic shot outline, objectives, supported claims and source references. A planning segment has at most 12 shots, 64 semantic objects, hierarchy depth 8 and a 64 KiB serialized limit. These are new segment limits, not a cap on total lesson length; later segments continue explicitly.

Objects have stable IDs, names, optional `parentId`, relation (`part-of` or `detail-view-of`), representation intent and supported claim IDs. Shots have a purpose, focus object, scale label, representation preference (`diagram`, `procedural3d`, `curated3d`), and permitted next shot IDs. Validate references, cycles and reachability. Store source refs separately from object labels so an object being drawn is never evidence for a scientific claim.

Generate each shot through a `StoryShotDraft` that contains the normal teaching-beat draft, an object-to-entity/node binding map, optional focus request, and the versioned story identity. Narration and visual actions are generated together from the same objectives/evidence; existing narration chunk IDs anchor the cues. At most two pending beats remain in flight. The app assigns trusted IDs and compiles focus requests before normal beat admission. Store compiled beats for replay; do not regenerate on replay.

General scenes remain generative. A subject-independent composition vocabulary covers branching structures, layered surfaces, compartments, cutaways, particle transfer and comparisons. The model chooses content, layout, quantities, relationships, labels and narration anchors; builders emit normal editable primitives. Optional original procedural builders for plant, leaf, cell and chloroplast improve the biology showcase, with named anchors. They are helpers, not the only allowed subject vocabulary. Unsupported specialist geometry gets an honest diagram fallback. No frame-by-frame LLM calls. Within the existing context budget, send relevant claims, the active shot, adjacent transitions and assessed evidence; do not attach an entire maximum-size story to every request. Validate nested refs against canonical extraction and the actual excerpts supplied to that request.

### Focus and transitions

Introduce a pure `compileStoryShot` function. Compute 2D focus from selected members' validated bounds using an explicitly supplied logical viewport of 960 x 540 and padding fraction 0.12. Convert that region to the existing camera action. Center a degenerate bound with a minimum extent of 40 logical pixels. Exclude learner notes and unrelated hidden objects from focus bounds; do not delete or alter them.

Story cameras use the 960 x 540 logical viewport. For actual viewport W x H, let s=min(W/960,H/540); convert x'=(W-960s)/2+xs, y'=(H-540s)/2+ys, zoom'=zoom*s. Mark only story frames with this coordinate space and leave legacy camera overrides untouched. Renderer label layout may use screen-space overlays or a readable fallback at narrow sizes; it must not silently clip labels. Apply the same transform to equation overlays and hit testing.

For 3D, add an optional `camera3d` cue with explicit `from` and `to` position/target vectors and a bounded duration. This is separate from the legacy 2D camera cue. Fit trusted node/model bounds in the compiler, interpolate from the immutable baseline in the timeline, and preserve user orbit controls while paused. Camera updates must not reload/redecode model assets per frame. Reduced motion shows the explanatory endpoint without a sweeping transition.

The semantic graph provides continuity between shots, while each scale has its own small coordinate space. A breadcrumb provides navigation. Returning to a view restores its accepted beat, checkpoint and learner annotations. Each accepted beat records immutable story/shot/version metadata; old lessons without metadata continue to work.

### Personalization and assessment

Use the existing level, pace and depth settings. Add evidence-based state scoped to an explicit local learner ID and a plan/version/concept key. MVP defaults to local learner `default`; account/profile switching and concept equivalence across unrelated courses are deferred. Read relevant prerequisite assessments from the same course, rather than assuming title similarity means the same skill.

Assess against a versioned rubric created and persisted before a diagnostic/transfer question is published. Main assigns a unique questionInstanceId and attaches a `check` record to the accepted beat, then copies it plus beatId to pendingCheck and raw learner evidence. That record binds questionInstanceId, rubricId, rubricVersion and questionKind. Assessment verifies the same association in all three places, including after restart; repeated question text does not identify an instance. Answers cannot substitute another rubric. Legacy conversational questions can stay ungraded. Transfer questions target the same objective with a changed application and cannot repeat a revealed answer. Record verdict (`correct`, `partial`, `incorrect`, `insufficient-evidence`), supported misconception IDs, evidence quotations, hint use, assessor/rubric version, source refs, and a concise feedback explanation. Use deterministic units/tolerance checks for supported numerical items; use constrained provider assessment for explanatory answers. Do not treat model confidence as a calibrated probability or skipped/help responses as incorrect answers.

Use a small deterministic policy to select: clarify, revisit-prerequisite, alternative-visual, guided-experiment, transfer-check, or advance. At most two remediation attempts per diagnostic cycle; then offer an explicit next choice. One wrong answer can suggest a misconception; ambiguous answers require clarification. A successful transfer check records independent performance, not permanent mastery.

Persist observations and interpretations separately. Use the existing `learner_evidence.inference` column for versioned assessment results and new dedicated tables for story plans, rubrics and adaptive cycle state. Introduce a transactional v2->v3 migration with backup, preserve old snapshots, and leave legacy inference NULL. Readiness forecasts and trained knowledge tracing are later work.

### Sources and visual assets

Treat these as separate inputs: educational text supports facts; assets depict objects; the teaching engine generates explanations and actions.

- MVP requires no new API key: use the existing teaching connection, existing narration choices, permitted uploaded study material and original reviewed reference text.
- A topic-only lesson can still run without a source pack. It must be labeled general model explanation; it cannot claim source grounding or invent citations. The assessed submission demo uses a reviewed permitted source pack.
- Bundle original vector/procedural assets first. Optional individually reviewed Bioicons / Commons assets need source, creator, license, modification and attribution records. SVG research assets are converted offline to bounded native primitives or reviewed build-time assets; no raw remote SVG/HTML executes in the learner renderer.
- Optional public Wikipedia text discovery uses MediaWiki in the main process. Pin revisions, normalize to canonical text, store provenance and feed the same local index. Render a source picker and show online/offline state. Source text remains untrusted. Supplementary Wikipedia material is not a sole curriculum authority.
- Optional Commons/Openverse discovery finds assets, not ready-made narrated lessons. Do not make runtime asset downloads a prerequisite for the demonstration.
- Curated realistic 3D uses bundled GLB assets through Three.js `GLTFLoader`, a manifest allowlist and digest-checked local reads. No model-generated path or URL may choose a resource. Limit a model to 5 MiB, 50,000 vertices, eight embedded textures of at most 2048 x 2048, no external buffers/textures, and only reviewed uncompressed baseline glTF features initially. Keep the existing 50,000-vertex aggregate scene budget and require a 2D fallback. A missing or unsupported asset falls back explicitly.

### Narration, continuity and failures

Use the currently selected local/ElevenLabs/Gnani voice. Every normal teaching shot has meaningful explanatory narration; arbitrary presentation timestamps are never substituted for actual audio progress. Narration explains relationships and causes, rather than merely naming drawn objects. No new voice provider is needed.

Reuse cancellation epochs, provider identity checks, immutable accepted beats, saved playback receipts and branch-return behavior. Changing a provider, session, evidence revision or story plan invalidates pending generated work. TTS failure retains the accepted shot, exposes Retry and does not mark it heard. A future explicit reading path may record user-acknowledged reading separately; silent exploration is not narration completion.

Source and asset requests need bounded downloads, timeouts, cancellation, informative User-Agent and rate-limit backoff. Cache permitted immutable content/assets by revision/digest; generated personalized text must be keyed by learner state and provider context. Apply existing admission/content review to new planner inputs, storyboard output, rubrics and assessment feedback. Additional model work uses the existing safety/provider integration; never route around it for speed.

## Research decisions (primary documentation checked 14 November 2026)

| Resource | Access / suitability | Decision |
|---|---|---|
| [MediaWiki Action API](https://www.mediawiki.org/wiki/API:Main_page), [image metadata](https://www.mediawiki.org/wiki/API:Imageinfo) | Public read API, including revision and file metadata; follow request etiquette | Optional supplementary text / asset discovery; pin provenance |
| [Commons reuse](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia) | Individual files have individual license/attribution requirements | Curate before bundling; verify file pages |
| [Bioicons](https://github.com/duerrsimon/bioicons) | Downloadable biology SVGs, no key; individual icon licenses differ from repository software license | Useful biology asset source, reviewed subset only |
| [Openverse TypeScript client](https://docs.openverse.org/packages/js/api_client/index.html), [terms](https://docs.openverse.org/terms_of_service.html) | Anonymous access supported; OAuth optional for higher limits; caller handles backoff and verifies underlying licenses | Later broad discovery; no hardcoded quota or live availability claim |
| [OpenStax current book notice](https://openstax.org/books/biology-2e/pages/8-1-overview-of-photosynthesis), [licensing help](https://help.openstax.org/s/article/Licensing-information-of-OpenStax-textbooks) | Current notice requires prior written permission for AI ingestion; current textbook license is CC BY-NC-SA | Exclude from automatic ingestion absent permission |
| [Three.js GLTFLoader](https://threejs.org/docs/pages/GLTFLoader.html) | Existing Three.js ecosystem can load glTF; asset lifecycle and external resources need control | Use for curated realistic 3D in later milestone |
| [Manim Community](https://github.com/ManimCommunity/manim) | MIT Python animation framework | Optional future export pipeline; no live Python dependency |
| [Penrose](https://github.com/penrose/penrose) | MIT declarative diagram generation | Revisit for constraint layout if measured layout problems justify it |
| [Sketchfab download API](https://sketchfab.com/developers/download-api/downloading-models) | Download integration requires end-user OAuth and asset-specific reuse terms | Optional later; avoid mandatory sign-in in MVP |

These are documentation checks, not authenticated provider/API smoke tests. No external keys, accounts, dependencies or repositories were installed.

## Delivery and evaluation

Milestone A: generated narrated multi-scale diagrams/procedural 3D, durable story identity, focus and replay. Milestone B: labeled diagnostic items, structured assessment, bounded visual remediation and transfer checks. Together A+B form the track submission. Milestone C: curated realistic GLB views and optional supplementary source discovery. Milestone D: delayed revision and broader subjects.

Use a human-reviewed corpus across photosynthesis and inverse-square reasoning. Start with 30 labeled answer cases (15 development, 15 held-out), 20 retrieval queries (10 development, 10 held-out), and at least six visual scenarios covering both topics, personalization changes, interruption, replay and fallback. These small sets support engineering decisions, not broad educational efficacy claims.

Report raw counts and denominators, grading agreement, unsupported-diagnosis rate, retrieval Recall@3, citation support, independent transfer performance, calls/tokens per cycle and median/p95 request-to-first-usable-narrated-visual latency. Separate provider generation, review, compile and TTS time. Compare current tutor and adaptive loop on matched fresh items; use real students for any learning claims and report the protocol. Repeated automated outputs are not student learning outcomes.

Hard functional gates: every planned focus resolves or explicitly falls back; no generated content is presented before admission; narration/visuals stay aligned on pause/replay; interrupted work cannot publish; source/asset attribution survives notes export; saved v2 lessons reopen without changed coverage; scientific acceptance cases are human reviewed. Quality targets and latency budgets are provisional until baseline measurements exist; do not fabricate benchmark results.

## Scope boundaries and builder discretion

No framework rewrite, new model training, new voice provider, arbitrary external code execution, guaranteed photorealistic generation for every topic, or unsupported exam-readiness percentage. Keep open-topic teaching working; supported domain helpers improve quality without silently claiming universal anatomy.

Builder may choose primitive geometry details, easing functions and exact CSS within existing styles. The limits, narration behavior, evidence semantics, phase ordering and fallback behavior above are deliberate design decisions. Any new external service, changed permissions or increased runtime budgets need an explicit design update.
