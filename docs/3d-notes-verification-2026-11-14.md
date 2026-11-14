# 3D models in saved notes — Canvas Atlas 0.8.9

Notes now include printable images of the lesson's saved 3D models beside the relevant studied explanations, with full model labels and descriptions. The existing 2D diagrams remain included. PDF images are static; interactive rotation remains in the lesson.

## Implementation

- Optional `spatialScene` preserves compatibility with previously saved notes.
- Studied visual selection includes 3D-only lessons, prioritizes distinct 3D views, and reports a clear limit rather than silently omitting more than six distinct views.
- Geometry/camera contribute to deduplication and coverage freshness. Labels, descriptions and model metadata are included in safety admission; safety checks remain enforced.
- New presentation saves derive the shown 3D pose and camera from accepted cues and the stored playback clock, excluding hidden and fully transparent nodes. Historical base scenes are retained without migration. Partially transparent visible models are printed as solid static views.
- An isolated hidden window uses the existing Scene3D renderer and approved asset loader to produce bounded 1280×720 PNG images. The PDF renderer waits for images and fonts, and fails without replacing older notes if capture fails.

## Verification

- Full regression suite: 1,528 passed, one optional test skipped. TypeScript and ESLint passed.
- Native renderer test passed. Real saved plant, leaf and chloroplast scenes rendered with 3, 6 and 13 nodes respectively.
- GPT-6 Astra generated new AI notes from a copy of the user's latest saved lesson. That lesson contains one 13-node 3D chloroplast/cell scene alongside its earlier 2D plant/leaf diagrams. All saved messages and teaching steps were preserved.
- The QA PDF contains a 1280×720 model image on page 5, with full labels. Its rendered page was visually inspected. A final main-window screenshot in the live harness timed out after notes generation succeeded; independent PDF inspection and a fresh final-package run verified the saved result instead.
- The exact final package reopened the saved AI notes and generated a new offline PDF with the 3D model. Its app archive SHA256 is `176c28cca443dbb8609c98ea833f10f409f94891180c431be5bea26184e50a30`.
- Installed files match the tested package. All 23 session snapshots, preferences, and encrypted connections were unchanged across installation; a consistent backup was retained under `private/session-backups/`.
- The installed app generated and saved new AI notes in the original session (`22ff965a-644b-4297-a440-e5df753f8659`), retaining its previous notes versions. The actual saved PDF was independently parsed and rendered: page 5 contains the 13-node chloroplast/cell snapshot and full labels. The PDF is open in the updated app.

Evidence is in `.test-tmp/notes-3d/` (`suite.log`, `after-live.json`, `pdf-verification.json`, `final-package.json`, `installation.json`, `install-before.json`, `install-after.json`, `installed-notes.json`, `installed-pdf-verification.json`) and `.test-tmp/notes-spatial/real-models.json`.
