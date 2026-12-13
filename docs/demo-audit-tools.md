# Demo audit: observatory, notes, settings and recording tools

Read-only source audit, 14 November 2026. No production code, user data, credentials, accounts or UI were changed. Tests were inspected, not rerun. Paths below are relative to the repository. Existing validation reports are historical evidence, not a claim of a new live-provider check.

## Supported claims and good shots

| Area | Defensible demonstration / narration | Source |
| --- | --- | --- |
| Know Your Universe | A source-backed observatory with Explore, Planet Hunt and Saved modes. Five packaged objects: Crab Pulsar, Vela Pulsar, TRAPPIST-1, Kepler-90 and TIC 71503196. | `apps/desktop/src/renderer/universe/UniverseWorkspace.tsx`; `resources/universe/seed-objects.json` |
| Interactive 3D | Rotate and zoom, pause/play, vary display speed, change object/system/map views and layers. The UI labels illustrative geometry and distinguishes display speed from source rotation rates. Keyboard controls and a static fallback exist. | `apps/desktop/src/renderer/universe/UniverseViewport.tsx:128`; `universe-visuals.ts`; `universe-orbits.ts` |
| Evidence | Overview measurements, observations, sound, cited story and sources. Observation, publication and retrieval dates remain distinct. Sources retain credits, rights, snapshot hashes and model assumptions. | `apps/desktop/src/renderer/universe/UniverseDetails.tsx:15`; `UniverseMedia.tsx` |
| Genuine media | Packaged Crab and Vela observation images; Vela has verified telescope-data sonification. Sonification explicitly maps brightness to volume and distance to pitch. Separate synthetic pulsar audio demonstrates repetition only. | `resources/universe/prepare-seeds.py:37`; `apps/desktop/src/main/universe/universe-service.ts:121`; `apps/desktop/src/renderer/universe/UniverseMedia.tsx` |
| Catalog/search | Bundled evidence loads locally. Explicit refresh can retrieve NASA Exoplanet Archive catalog data and NASA image metadata. Cached snapshots survive source failures, with stale-data warnings. | `apps/desktop/src/main/universe/universe-service.ts:93`; `universe-network.ts` |
| Planet Hunt | Recorded Tessa candidate TIC 71503196: light curve, phase-folded curve, recorded verdict, reasons, limitations and upstream revision. | `apps/desktop/src/renderer/universe/UniverseDetails.tsx:19`; `resources/universe/prepare-seeds.py:71` |
| Guide | Questions use the selected teaching provider and selected immutable source snapshot. Replies cite supplied sources; optional bounded directives can focus an object or change view/layers. | `apps/desktop/src/main/universe/universe-service.ts:133`; `apps/desktop/src/renderer/universe/UniverseWorkspace.tsx` |
| Saved explorations | Save personal note, paused camera/control state, guide messages and pinned source snapshots locally; reopen or delete a saved view. | `apps/desktop/src/renderer/universe/UniverseWorkspace.tsx`; `apps/desktop/src/main/universe/universe-service.ts:152` |
| Universe to lesson | **Learn in Canvas Atlas** creates a normal lesson from the selected exact snapshot, with saved source material and provenance. A roadmap precedes explicit **Start Teaching**. Existing source previews, progress, notes and resume are reused. | `apps/desktop/src/main/universe/universe-lesson-handoff.ts:16`; `universe-study-material.ts`; `universe-lesson-evidence.ts`; `tests/e2e/universe-learning-handoff.spec.ts:6` |
| Notes | Generate AI notes from studied explanations, or create an offline study record. Version history, open PDF and save PDF are implemented. Notes can contain printable 3D model captures. | `apps/desktop/src/renderer/notes/LessonNotes.tsx`; `apps/desktop/src/main/notes/notes-pdf.ts:54`; `tests/e2e/notes-spatial.spec.ts:6` |
| Imported courses | Import PDF, TXT or Markdown, select optional PDF pages, see readability/warnings, select up to five materials, create a course outline and open individual lessons. PDF limit 25 MiB/200 pages; text/Markdown 1 MiB. | `apps/desktop/src/renderer/materials/MaterialImport.tsx:16`; `apps/desktop/src/main/documents/document-service.ts:213` |
| Learning settings | Starting level, steady/smaller-step pace, detailed/extra-depth explanations. | `apps/desktop/src/renderer/learning/LearningSettings.tsx:21` |
| Teaching connections | ChatGPT official sign-in, Gemini and Groq keys, available model selection. Provider choice is separate from voice choice. Existing ChatGPT conversations are not imported. | `apps/desktop/src/renderer/ai/TeachingSettings.tsx:58`; `apps/desktop/src/renderer/App.tsx:1009` |
| Voice | Local microphone recognition, local narration, optional local Kokoro female voice, ElevenLabs and Gnani narration, voice preview and speed controls. External narration sends spoken lesson text to that provider. | `apps/desktop/src/renderer/voice/VoiceSettings.tsx:124`; `apps/desktop/src/renderer/App.tsx:1009`; `resources/voice/kokoro-worker.cjs:14` |

## Claims to qualify

- Do not call the observatory live telescope footage or a new planet-discovery pipeline. Planet Hunt displays a recorded upstream investigation; the object remains a candidate.
- Do not call geometry photorealistic or physically to scale. Orbital positions/size treatment include stated assumptions; source rotation and animation speed differ.
- The real Vela audio is a data mapping, not sound traveling through space. The synthetic pulse is neither telescope data nor the object's measured spin rate.
- Do not claim all AI features work offline. Saved approved lessons/notes, bundled Universe material and local voice run locally; teaching/guide and new online safety checks require the selected service.
- Notes reflect studied content, not all unseen generated steps. Source PDF previews currently expose approved text and warn that embedded images are not displayed/reviewed.
- Source schemas and numerical guide checks constrain output but do not establish universal scientific correctness. The historical handoff report states numeric checking is exact-string checking, not general semantic verification.
- Avoid displaying account email, storage paths, keys or connecting/disconnecting accounts while filming. Settings can be a brief cropped supporting shot.

## Suggested real recording sequence (about 2–3 minutes)

1. Open the real desktop app at a clean home screen; establish the tutor's main learning workflow using an already prepared lesson. Record visible interactions and output.
2. Enter Know Your Universe. Rotate Crab or Vela, pause/play, change one layer and show model labeling. Keep mouse movements slow.
3. Choose Vela. Open **Observations → Load observation image**; then **Sound → Load verified audio**. If audio is audible in the final mix, play a brief sample and retain its on-screen attribution.
4. Briefly show **Sources**, then TRAPPIST-1 orbital view or the source-coordinate map. Narration: “The model, observations and source evidence stay together.”
5. Show **Planet Hunt** and the candidate's recorded light curve, with a short truthful caption: “Recorded candidate evidence.”
6. Return to a strong object, enter a small personal note, **Save view**, open **Saved**, then restore it.
7. Use **Learn in Canvas Atlas**, wait for its actual roadmap, show source citation, then **Start Teaching**. Use a provider already connected by the user; provider latency can be trimmed honestly in editing.
8. Show the lesson's existing interactions and generate/open notes; record the actual PDF. If time/connection fails, **Create notes offline** is a real implemented fallback and should be described accurately.
9. Brief optional cutaway to imported materials/course outline and learning preferences. Finish on the active learning canvas, not settings.

Do not substitute fixture network responses for real AI while presenting the recording as a live product result. Test fixtures are useful implementation evidence, not authentic live-provider demo footage.

## Architecture and existing coverage

- Main renderer has sandbox/context isolation and no Node integration; window opening and navigation are restricted (`apps/desktop/src/main/window.ts:8`). IPC validates the main window/main frame and strict request schemas (`ipc-router.ts:124`). Credentials use Electron `safeStorage` (`app.ts:69`). These are supported architecture statements, not a fresh security certification.
- Documents parse in an isolated hidden renderer with denied permissions/network boundaries, constrained CSP and a scoped MessagePort (`documents/document-host.ts:25`). Startup uses single-instance locking and explicit disposal (`app.ts:150`, `app.ts:160`); startup/close lifecycle tests exist.
- Relevant E2E tests cover signed-out Universe with genuine media and restart; native handoff/retry/source preservation/explicit teaching; local PDF import/restart; notes PDF and spatial captures; teaching-provider/voice settings persistence. Several provider tests deliberately use synthetic responses and isolated profiles.
- `docs/universe-learning-handoff-validation.md` records a packaged handoff run passing and earlier full-suite results with later focused reruns. It explicitly says no live account-specific AI response was used. This audit did not independently rerun those tests.

## Available recording and narration tools

Read-only availability checked on this machine:

- Full FFmpeg: `C:\Users\Ayush Paul\AppData\Local\Programs\Python\Python312\Lib\site-packages\imageio_ffmpeg\binaries\ffmpeg-win-x86_64-v9.0.2.exe`. `-devices` confirms **gdigrab** (Windows screen capture), **dshow**, and lavfi. `-encoders` confirms **libx264** and **AAC**. This is the best verified capture/edit/encode binary.
- Playwright FFmpeg: `C:\Users\Ayush Paul\AppData\Local\ms-playwright\ffmpeg-1013\ffmpeg-win64.exe` (availability only; capabilities not probed).
- Another FFmpeg exists under `C:\Users\Ayush Paul\AppData\Local\Programs\Softdeluxe\Free Download Manager\ffmpeg.exe` (not probed).
- Python: `C:\Users\Ayush Paul\AppData\Local\Programs\Python\Python312\python.exe`; installed packages include `edge_tts` and `imageio_ffmpeg`. `moviepy`, `pyttsx3` and `soundfile` were absent in that interpreter.
- Edge TTS CLI: `C:\Users\Ayush Paul\AppData\Local\Programs\Python\Python312\Scripts\edge-tts.exe`. Available, but no network generation/voice-list check was made during this audit.
- Offline female neural voice: repository `resources/voice/kokoro-worker.cjs` uses sherpa ONNX **af_heart**, speaker ID 3, 24 kHz. Full model, voices and token files exist at `C:\Users\Ayush Paul\Desktop\my fav project\learner guide\living-canvas\.test-tmp\repairs-2026-11-10\local-voice-test-profile\voice\kokoro-multi-lang-v1_0`. Worker accepts newline JSON `{id,text}` (max 600 chars/segment) and returns base64 float32 PCM. No synthesis run was made here.
- Windows voice registry lists Zira and David; COM voice enumeration failed with `0x80045039`, so SAPI is not a verified ready fallback.
- FFmpeg, FFprobe and OBS were not on PATH; no OBS folder appeared in the quick Program Files check. No installation was performed.
