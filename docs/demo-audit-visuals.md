# Canvas Atlas visual demo audit

Date: 14 November 2026. Read-only source and existing evidence audit; the only new file is this report. No app controls, live provider calls, credential files, or production data mutations were used. File references are relative to the repository root. Existing tests demonstrate implementation, not that a fresh live model will choose every capability on its first answer.

## Best real-demo choice

Use the existing **plant → leaf → cell → chloroplast/photosynthesis** lesson as the reliable visual anchor. This subject has four dedicated schematic builders, source-backed evidence of real saved 3D scenes, and a verified saved PDF. Add a newly generated follow-up in the actual app to show that the teacher is live. Gravitation/orbits is the best alternative for motion plus numerical interaction, but requires live generation and an orbit is illustrative unless an appropriate numerical model is explicitly generated.

Important identity correction: `docs/3d-notes-verification-2026-11-14.md` calls a notes ID a session ID. Direct `.test-tmp/notes-3d/installed-notes.json` gives:

- Actual lesson/session: `89e89fac-10ee-4b2c-aa0a-66b59a1cad5d`.
- Saved notes: `22ff965a-644b-4297-a440-e5df753f8659`.
- Verified PDF: `C:\Users\Ayush Paul\AppData\Roaming\living-canvas\notes\04df41b298705cea287d137780d07706ef524c185fe070113898e03ff452bade\22ff965a-644b-4297-a440-e5df753f8659.pdf`.
- `.test-tmp/notes-3d/installed-pdf-verification.json` reports one embedded 13-node model image on PDF page 5; it also names `.test-tmp/notes-3d/installed-model-page-5.png`.
- `.test-tmp/notes-spatial/real-models.json` records rendered saved plant, leaf and chloroplast scenes with respectively 3, 6 and 13 nodes, all with substantial nonbackground pixels.

These files prove prior saved/rendered results. They do not prove the app is currently on that lesson or that its latest state has not changed. Identify it by its title/content in **My lessons**; no UI title was extracted in this audit.

## Implemented learner-facing inventory

| Surface | Implemented interactions and behavior | Source evidence |
|---|---|---|
| Main navigation | Canvas Atlas home; My space; Know Your Universe; My lessons; New lesson; recent lessons; Settings. New topic → Create roadmap → choose a concept's Start Teaching. Existing concepts can be revisited. | `apps/desktop/src/renderer/App.tsx:982`, `:999`, `:1001`, `:1003`; `learning/Roadmap.tsx`; `learning/LearningWorkspace.tsx` |
| 2D lesson canvas | Rough-styled rectangles, circles, ellipses, lines, arrows, paths, plots and text; KaTeX equations. Select via canvas or Canvas objects list; drag unlocked objects; edit text/equation text and X/Y; arrow keys move, Shift changes step to 10; Delete/Backspace removes. Pan tool, wheel zoom, zoom buttons, Fit drawing to canvas. Add your note creates an editable learner annotation. | `apps/desktop/src/renderer/SceneCanvas.tsx:68`, `:135`, `:191`, `:206`, `:217`, `:225`, `:237` |
| Selected drawing questions | Selecting an object changes the question prompt to Ask about the selected drawing. Selection is passed with the question. | `apps/desktop/src/renderer/App.tsx:1005` and its send handler |
| Narration-linked 2D motion | Reveal/hide; highlight; tweens of position, size, radius, opacity, rotation, stroke width, font size; piecewise 2D paths; camera changes; synchronized experiment control changes. Immutable frame evaluation and stable IDs preserve learner notes across replay. | `packages/protocol/src/visuals.ts`; `packages/scene/src/timeline.ts`; `packages/scene/src/visual-schedule.ts`; `packages/teacher/src/visual-instructions.ts` |
| Narration playback | Pause teaching, Resume teaching/Retry teaching, Replay, mute/unmute. Status distinguishes preparing, speaking, finishing animation, paused and completed. Saved playback checkpoints permit restoration. | `learning/PlaybackControls.tsx`; `useLessonPlayback.ts`; `audioPlayback.ts`; `tests/e2e/path-animation.spec.ts` |
| Silent animation exploration | Play, Pause, Replay, 0.5×/1×/1.5×/2×, closed-path Loop, position scrubber, Start. This pauses teacher narration. Reduced motion shows endpoint and disables scrub/speed/loop. | `learning/AnimationControls.tsx`; `useVisualExploration.ts`; `App.tsx:1005` |
| 3D lesson view | Three.js/WebGL schematic box, sphere, cylinder, cone, plane, line and arrow; material choices; positions, rotations, scales and labels. Drag orbit, wheel zoom, directional buttons, +/- and arrow keys, Home/Reset view. Interaction is enabled while teaching is paused; resuming restores the teaching camera. Object-label legend available. No camera panning. | `visuals/Scene3D.tsx`; `visuals/visual-adapters.ts`; `visuals/VisualStage.tsx`; `packages/protocol/src/visuals.ts` |
| 3D fallback | Every spatial lesson retains the explanatory 2D diagram and text description. If WebGL, schema or model loading fails the view reports a fallback rather than losing the lesson. | `visuals/VisualStage.tsx:26`; `visuals/Scene3D.tsx:29` |
| Procedural biological story | Plant, leaf, cell, chloroplast builders produce editable 2D schematic geometry and optional real 3D nodes. Connected shots carry focus object, part/detail relations and scale label. Visual journey breadcrumbs return to previously presented views. | `packages/scene/src/story/objects.ts`; `packages/scene/src/story/compiler.ts`; `packages/teacher/src/story-planner.ts`; `learning/StoryBreadcrumbs.tsx`; `apps/desktop/src/main/ai/visual-story-planner.ts` |
| Interactive math | Trusted data-only model renders precise JSXGraph curves, vectors and points. Explore graph pauses teaching, exposes draggable bound points and keyboard coordinate fields. Diagram returns to canvas. Controls are locally evaluated and saved. | `visuals/MathExplorer.tsx`; `visuals/MathStage.tsx`; `packages/protocol/src/math-model.ts`; `packages/simulation/src/math-model.ts`; `tests/e2e/visual-models.spec.ts` |
| 2D mechanics | Trusted Matter model: circles, rectangles, static floors/walls, joints, uniform gravity, masses, velocities, forces, restitution/friction. Numeric controls and measurements; run/pause/reset; deterministic fixed-step replay and input history. | `packages/protocol/src/physics-model.ts`; `packages/simulation/src/physics-model.ts`; `packages/simulation/src/model-runtime.ts`; `useSimulation.ts`; `App.tsx:1005` |
| Custom experiments | Isolated QuickJS simulation init/step/input/render; bounded state and frames; controls can be slider/number/toggle/select; measurements, assumptions and illustrative/checked label; Ask about this experiment supplies committed observation state. | `packages/simulation/src/index.ts`; `apps/simulation-host/src/simulation.worker.ts`; `useSimulation.ts`; `apps/desktop/src/main/ai/experiment-observation.ts`; `App.tsx:1005` |
| Learning conversation | Typed questions, More simply, Another example, Go deeper, Animate this, optional conversation rail. Understanding check supports answer, Help me think it through, Skip for now. Concept and coverage context, saved evidence, branching Back to lesson. | `App.tsx:1005`; `learning/LearningWorkspace.tsx`; `learning/UnderstandingEvidence.tsx` |
| Material-based teaching | Upload Study Material with selected PDF page ranges, select up to five eligible sources, Create course outline, Open lesson then Start Teaching; original source preview. Optional Find online sources imports selected Wikipedia results as local documents. | `materials/MaterialImport.tsx`; `materials/OnlineSources.tsx`; `materials/SourcePreview.tsx`; `docs/personalized-teaching-verification-2026-11-14.md` |
| Lesson notes | Generate notes (selected live AI), Create notes offline, saved-version chooser/history, Open PDF and Save PDF. Notes cover studied explanations, preserve 2D diagrams and static captured 3D images. | `notes/LessonNotes.tsx`; `apps/desktop/src/main/notes/studied-content.ts`; `spatial-capture.ts`; `notes-html.ts`; `docs/3d-notes-verification-2026-11-14.md` |
| Voice | Teacher voice toggle, speaking-speed adjustment, local continuous microphone recognition and editable live drafts; pauses send questions; Interrupt & speak. Speaker mode suspends recognition during teacher audio; headphones permit spoken interruptions. Voice readiness and provider depend on installation/configuration. | `useVoice.ts`; `voice/VoiceSettings.tsx`; `App.tsx:1005`, `:1009`; `packages/voice/src` |
| Universe observatory | Star map, Orbital system or Pulsar model; drag/keyboard/button camera exploration/reset; Play/Pause model; 0.25×/1×/2×/3× display speed; axes/orbits/labels layers, pulsar beams/line of sight/nebula layers; schematic pulse trace. Catalog selection, source-detail tabs, live Ask guide, Personal note, Save view. Static SVG fallback. | `universe/UniverseViewport.tsx:126`; `universe/UniverseWorkspace.tsx:359`; `universe/UniverseDetails.tsx`; `universe/SavedUniverseView.tsx` |

Renderer paths without the full prefix above are under `apps/desktop/src/renderer/`. Note service paths without the prefix are under `apps/desktop/src/main/notes/`.

## Suggested real UI recording sequence

1. Open the actual desktop app. **My lessons** → open the saved photosynthesis/plant lesson matching the session above. The browser preview explicitly lacks desktop teaching/account/local-voice capabilities.
2. Use a **Visual journey** breadcrumb if present to show plant/leaf, then the cell/chloroplast view. Breadcrumbs exist only for actual saved story beats and only expose the last twelve story views. Do not expect them in a legacy non-story lesson.
3. **Pause teaching** if narration is active. On the **3D view**, drag left/right, scroll slightly, then **Reset view**. Keep the 2D companion diagram in shot. **Object labels** exposes full labels.
4. **Canvas objects** → select a named structure. In **Ask your teacher a question**, enter: `Why are the thylakoids stacked, and how does their structure help the light-dependent reactions? Explain using the model already on my canvas and keep the key labels visible.` Send and capture the real generated explanation.
5. If meaningful motion is absent, click **Animate this**. Wait for real response and admitted visuals. Alternatively ask: `Animate a light-energy marker moving to the thylakoid and show the resulting energy carriers moving toward the stroma. Keep the organelle and labels still; make clear this is a schematic illustration, not a molecular trajectory.`
6. Show **Pause teaching**, **Resume teaching**, and **Replay** in the **Teaching playback** group. Then use the separate **Animation exploration** Play/Speed/position controls if available. There are two Replay buttons when both groups appear, so distinguish their groups. Loop is enabled only if accepted motion has a closed path.
7. **Add your note**, replace `Your note` in **Selected object text** with `Thylakoids capture light; the stroma uses the energy carriers.` Move it slightly, then use **Fit drawing to canvas**. This proves user-editable lesson content.
8. If a check appears, answer or choose **Help me think it through**; show evidence only after the real response. Use **More simply** if useful, then **Back to lesson** only when a branch return is offered.
9. **Generate notes** for current studied content, wait for completion, then **Open PDF**. For the pre-existing saved version, page 5 contains the verified 3D image. A newly generated version may use different page numbering. **Create notes offline** is separately labeled and must not be described as live AI generation.
10. Optional adjacent scene: **Know Your Universe** → choose a pulsar → **Pulsar model** → rotate camera, toggle **Emission beams** and **Line of sight**, show **Pulse trace**, pause/resume. Ask the live guide one source-based question and use a normal visible Learn/lesson handoff if present. This is a dedicated explanatory observatory, not a freshly generated 3D lesson.

## Prompts for genuinely new lessons

Use **New lesson** → **What would you like to learn today?** → paste → **Create roadmap** → choose **Start Teaching**. The app automatically attempts a generated semantic story when a learning plan exists; there is no separate user-facing switch required to enable the story planner (`lesson-coordinator.ts:287`). Prompts guide model selection of implemented features; they cannot guarantee a particular output.

### Strongest new 2D/3D story

> Teach me how photosynthesis works, starting with a whole plant, then a leaf cross-section, a plant cell and a chloroplast. I know the basics but want to understand how structure supports function. Use a connected visual journey with readable labels and real rotatable schematic 3D models where depth helps, always with a matching 2D diagram. Explain each change of scale honestly. Animate the relevant energy or material transfers while you describe them, and ask one prediction question before moving on.

The plant/leaf/cell/chloroplast representations are directly supported by `packages/scene/src/story/objects.ts`. They are original schematic geometry, not realistic anatomy.

### Broad physics alternative

> Teach me why gravity weakens with distance and how that relates to orbits. First show two labeled masses, force arrows and the inverse-square equation. Include a simple rotatable 3D view of the masses with a matching 2D explanation. Give me a distance control so I can compare the force at r and 2r. Then animate one complete orbit in 2D while keeping the central body and labels still. State which parts are illustrative and the assumptions of any numerical model.

The visual instructions explicitly support this composition. Do not use the trusted uniform-gravity Matter model as an inverse-square orbital solver. An orbit path is an illustration unless a correct small custom model is generated.

### Reliable way to request the math-specific interaction

> Help me understand slope using a live coordinate graph. Show an origin O and a point P with draggable x and y coordinates, a vector from O to P and the line through them. Provide bounded horizontal and vertical controls, with x between 0.5 and 4 so the slope never divides by zero. Show how the graph and slope change when I move P, and ask me to predict the result before I explore.

When the accepted lesson includes a trusted math model, **Explore graph** appears. Click it; drag the highlighted point or change **P x**/**P y**. These precise labels depend on the generated point label. **Diagram** returns to the explanatory board. A generic static plot alone does not expose Explore graph.

### Mechanics-specific interaction

> Teach me falling and bouncing with a simple interactive 2D rigid-body model: one ball above a static floor, adjustable uniform gravity and restitution, clear units and visible time and position measurements. Explain the assumptions, make one prediction before I change a control, then let me run, pause and reset it.

## Contracts and honest limitations

- Current `resources/visual-assets/manifest.json` has `assets: []`. The curated GLB loader is implemented, but there is no bundled realistic asset catalog. Story planning currently passes `curatedAssets: []` explicitly. Do not promise realistic plant anatomy, arbitrary imported 3D objects or photorealistic models.
- Spatial models are bounded to 128 nodes/50,000 vertices/512 KiB. Primitive 3D labels are deliberately limited on-screen to avoid overlap; the full legend remains available. 3D has rotate/zoom, no scene editing or object dragging. Accepted camera animation is implemented (`camera3d` protocol/timeline), but not advertised in the general visual instruction list and not guaranteed from a natural prompt.
- Paths are 2D board-object paths, 2–64 points, at most 60 seconds per cue. They do not target spatial nodes. Spatial node numeric tweening exists but arbitrary 3D path animation does not.
- A 3D card sits above the 2D fallback rather than providing a general 2D/3D tab. Spatial camera controls are disabled during narration. Graph exploration is a separate Diagram/Explore graph choice available only for a math model.
- Canvas rendering is hand-drawn styled geometry, not a freehand pen tool. **Add your note** adds editable text. Simulation-owned objects are locked; adjust their controls instead. Manual graph changes are local and do not require a model response per drag.
- Teaching playback and silent animation exploration are different clocks/controls. Reduced-motion preferences can hide the motion you expect to record by showing the explanatory endpoint.
- Math model supports bounded expression trees, curves/points/vectors; not an arbitrary CAS or graphing language. JSXGraph's own general pan/zoom are disabled in this integration.
- Matter is 2D rigid bodies with uniform gravity, not a planetary engine. All custom simulations remain subject to sandbox budgets, safety review and runtime failure handling. Illustrative measurements should not be presented as experimentally verified values.
- Narration timing within a chunk is approximate; sentence boundaries are more reliable. Existing voice connections/readiness were not inspected. A silent captured screen does not prove audio generation; record and validate the real audible output.
- Underlying provider choice, quota, connection and safety review affect live generation and latency. The source audit did not make a live-generation success claim. `tests/e2e/spatial-exploration.spec.ts`, `path-animation.spec.ts`, and much of personalized-story coverage use fixtures; they must not be shown or described as a real AI response.
- Existing evidence reports real saved biology model/notes rendering. Those historical verification results should be distinguished from anything freshly observed during this recording.
- The Universe pulsar trace is explicitly schematic with arbitrary intensity, not telescope data. Its visible rotation rate is slowed for display; orbital systems label simulated days per second. Do not conflate display scale/geometry with measured scale.
- Exported notes/PDFs contain static 3D snapshots. Interactive rotation remains in the app.
