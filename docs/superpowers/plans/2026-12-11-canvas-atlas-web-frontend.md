# Canvas Atlas Web Frontend Implementation Plan

> **For implementation** Use the Superpowers executing-plans workflow. Use subagent-driven development when the execution is assigned to subagents. The checkboxes track implementation.

**Goal** Build an astronomical first-visit experience and a working orbit sample for Canvas Atlas Web.

**Architecture** A standalone Vite entry serves the public landing page and a directly reachable sample lesson. The landing uses semantic HTML over a single Three.js scene, and the sample uses React controls over the same orbit model. The browser draws the scene locally, including the first interactive teaching example.

**Tech stack** Existing npm workspace, Node.js 24.11.1 or newer, React, TypeScript, Vite, Three.js, Bricolage Grotesque, DM Sans, Vitest, and Playwright.

**Spec** [Landing requirements](#landing-requirements) below capture the design direction from the screen recording and Canvas Atlas teaching brief.

## Landing requirements

The recording shows [Lumette’s Tether](https://lumette.ai/kits/tether). Its full-screen Earth horizon, foreground subject, and continuous camera movement are the motion references. The baseline uses an original Canvas Atlas composition. A custom silver observation satellite, a restrained mint orbital path, and an open Earth horizon give the introduction a subject that can also become a live lesson. A licensed Tether source package would be a separate adaptation input if supplied.

### First visit

- On `/`, show the **Canvas Atlas** wordmark, **See what you’re learning.**, and **A personal AI tutor that explains your schoolwork on a live, interactive canvas.** Keep the headline and primary action visible at 1280 × 800 and 360 × 800.
- **Start learning** links directly to `/learn/orbits/`. **Explore the scene** links to `#follow-the-orbit` through normal document scrolling. The hero copy and both links are available before WebGL starts.
- At **Arrival**, show a large, sunlight-lit Earth with cloud detail and a blue atmospheric rim against dark space, with the satellite in the foreground. Frame Earth low and right in the wide view, with open dark space behind the copy. On narrow screens, reframe the Earth and satellite below the copy.
- At **Follow the orbit**, move toward the satellite and reveal the mint flight path using the same scene. Show the heading **Follow the orbit.** and the sentence **Watch the satellite move along its path around Earth.**
- At **Read the diagram**, pull back to an elevated view and blend into a schematic representation of Earth and the path. Show **Read the diagram.** and **The same motion is easier to see when we trace its path.** Link **Try the orbit lesson** to the working sample.

### First lesson

- The heading is **Orbiting Earth** and the entry identifies it as a **Sample lesson**. A simulated satellite moves along an illustrative circular orbit. The display labels the model **Simplified circular orbit**.
- A toggle labeled **Play** or **Pause**, a **Reset** button, and a native **Orbit progress** slider let visitors explore the path. Start paused at 0%. Play completes one revolution in 12 seconds and stops at 100%. Play from 100% restarts the pass. Seeking with the slider pauses playback, and Reset returns to 0% paused.
- Ask **Does the satellite’s distance from Earth’s center change in this model?** Offer **It stays the same** and **It changes**. **Check answer** responds with a short explanation the student can connect to the model.
- The sample runs with local teaching content and uses the same orbital state for the 3D view and the 2D fallback. It gives the first frontend a usable teaching entry. Future generated lessons can use the planned ChatGPT account connection and Gnani AI narration through the teaching workflow.

## Global constraints

- The site routes use `apps/web`. The existing `npm run dev:web` remains the desktop renderer’s browser preview. The site gets its own commands and build output.
- The reference informs camera movement, scale, and lighting. Use original layout, copy, and satellite geometry, with licensed or otherwise authorized Earth imagery and recorded credits.
- Render a single WebGL canvas through the landing story. Use scroll position to control the camera and CSS for the document and overlays. Keep natural scrolling and keyboard navigation.
- The landing uses readable HTML with a static poster. The sample has a readable 2D view with working controls under reduced motion, WebGL failure, or asset failure.
- Use the existing font packages and CSS tokens for color, typography, focus, and motion. Start from a dark navy ground, cool white type, and Atlas mint for the orbital path. Use one main action style and a visible focus ring.
- Keep visual assets local. Target at most 180 KiB for the opening poster, 450 KiB for the Earth map, and 120 KiB for the cloud map. Cap pixel ratio at 1.25 on compact screens and 1.75 on wider screens. Check actual load and frame behavior on a phone before acceptance.

## Review focus

1. A phone-width first screen exposes the heading and **Start learning**, and the layout has no horizontal overflow. Pin this in Task 1.
2. A direct visit to `/learn/orbits/` works from the production output, and its return link goes to the landing. Pin this in Task 1.
3. A browser with reduced motion or unavailable WebGL can read each chapter and reach the lesson. Pin both configurations in Task 3.
4. A slow or missing Earth texture keeps the poster in view, and context loss after startup restores it without blocking the primary action. Pin these states in Task 3.
5. Reaching the end of a pass, seeking, or resetting keeps the probe, slider, and displayed progress in sync. Pin the boundaries in Tasks 2 and 4.

## Repository baseline and file map

The current browser configuration loads `apps/desktop/src/renderer`. Its preview bridge can load a sample session shell, but its teaching commands are unavailable. This implementation gives the first visitor a real browser sample and builds on the repository’s existing frontend stack.

| Path | Responsibility |
|---|---|
| `apps/web/vite.config.ts`, `apps/web/index.html`, `apps/web/learn/orbits/index.html` | Static build entries and semantic markup for the two routes |
| `apps/web/src/styles/site.css` | Shared tokens, responsive story, canvas and poster states, lesson styling, and focus |
| `apps/web/src/landing/main.ts`, `apps/web/src/landing/story-frame.ts` | Landing entry, scroll position, and chapter framing |
| `apps/web/src/scene/orbit-model.ts`, `apps/web/src/scene/orbit-scene.ts` | Shared orbital state and Three.js scene lifecycle |
| `apps/web/src/lesson/main.tsx`, `apps/web/src/lesson/OrbitLesson.tsx`, `apps/web/src/lesson/playback.ts` | Sample entry, controls, feedback, and playback calculations |
| `apps/web/public/media/earth-day.webp`, `apps/web/public/media/earth-clouds.webp`, `apps/web/public/media/orbit-poster.webp`, `apps/web/ASSETS.md` | Local textures, original fallback image, and asset provenance |
| `package.json`, `.gitignore`, `playwright.site.config.ts` | Site scripts, generated-output ignore, and site test runner |
| `tests/unit/site-orbit.test.ts`, `tests/web-e2e/canvas-atlas-site.spec.ts` | Orbital and camera math, browser usability, and transition checks |

Use `apps/desktop/src/renderer/universe/universe-orbits.ts` for the existing pure orbital calculation. Use `apps/desktop/src/renderer/universe/UniverseViewport.tsx` as a reference for renderer cleanup and resize. The public page owns its own scene so its layout and camera can tell a different story.

Run the implementation commands from `living-canvas`. Restore the checked-in dependencies with `npm ci` if they are missing. Install the Playwright Chromium browser with `npm exec -- playwright install chromium` when needed for the site checks.

---

### Task 1. Make the landing and sample routes work

**Files** `apps/web/vite.config.ts`, the two HTML entries, `apps/web/src/styles/site.css`, `package.json`, `.gitignore`, `playwright.site.config.ts`, and `tests/web-e2e/canvas-atlas-site.spec.ts`.

**Interfaces** The landing owns `[data-orbital-story]`, `[data-orbit-stage]`, `#follow-the-orbit`, and `#orbit-diagram`. The sample owns `#orbit-lesson`. Both route links use normal `href` navigation.

- [ ] Add two Vite HTML inputs through `build.rolldownOptions.input`, resolving paths from the config file. Set `apps/web/out/` as the output, add that directory to `.gitignore`, and use only the root-installed dependencies. Wire these scripts in the root package without replacing existing entries.

| Script | Command |
|---|---|
| `dev:site` | `vite --config apps/web/vite.config.ts --host 127.0.0.1 --port 5174 --strictPort` |
| `build:site` | `vite build --config apps/web/vite.config.ts` |
| `preview:site` | `vite preview --config apps/web/vite.config.ts --host 127.0.0.1 --port 4175 --strictPort` |
| `test:e2e:site` | `playwright test --config playwright.site.config.ts` |

- [ ] Configure `playwright.site.config.ts` with `testDir: 'tests/web-e2e'`, Chromium, a default viewport of 1280 × 800, and `use.baseURL` at `http://127.0.0.1:4176`. Start the production preview in `webServer` via `npm run preview:site -- --port 4176`. Create stub HTML pages and add the following browser assertions.

~~~ts
await page.goto('/');
await expect(page.getByRole('heading', { name: 'See what you’re learning.' })).toBeVisible();
const start = page.getByRole('link', { name: 'Start learning', exact: true });
await expect(start).toBeInViewport({ ratio: 1 });
await start.click();
await expect(page).toHaveURL(/\/learn\/orbits\/$/);
await expect(page.getByRole('heading', { name: 'Orbiting Earth' })).toBeVisible();
await page.getByRole('link', { name: 'Back to Canvas Atlas' }).click();
await expect(page).toHaveURL((url) => url.pathname === '/');
~~~

- [ ] Add a fresh visit to `/learn/orbits/` and a separate first-screen test at 360 × 800. Assert the primary link fits inside the viewport with `toBeInViewport({ ratio: 1 })` and `document.documentElement.scrollWidth <= window.innerWidth`. Run `npm run build:site` and `npm run test:e2e:site`. The stub should build and fail on the expected heading and link.
- [ ] Implement the exact landing copy and sample heading from the requirements. Place the sticky visual layer and the copy in the same grid area, with the copy above the visual layer. Use three scroll sections of at least `100svh`. Give the primary link a visible default and focus state. Keep scene placeholders as part of the semantic page structure during this task.
- [ ] Build and rerun the site tests. Expect both routes and the mobile first view to pass. Confirm that `apps/web/out/index.html` and `apps/web/out/learn/orbits/index.html` exist.

### Task 2. Define the orbit and scroll camera as testable data

**Files** `apps/web/src/scene/orbit-model.ts`, `apps/web/src/landing/story-frame.ts`, `apps/web/src/landing/main.ts`, `apps/web/index.html`, and `tests/unit/site-orbit.test.ts`.

**Interfaces** Use the following public contracts in the scene and lesson.

~~~ts
type Point3 = readonly [number, number, number];
type CameraPose = { position: Point3; target: Point3 };
type OrbitFrame = {
  phase: number;
  camera: CameraPose;
  trail: number;
  diagram: number;
};
type StoryFrame = OrbitFrame & {
  chapter: 'arrival' | 'orbit' | 'diagram';
};
function orbitPositionAt(phase: number): Point3;
function storyFrameAt(progress: number, compact: boolean): StoryFrame;
~~~

- [ ] Add unit tests for a circular radius of 1.6 world units, an origin-centered orbit in the XZ plane, and bounded progress. Assert `orbitPositionAt(0)[0]` is close to 1.6, `orbitPositionAt(.25)[2]` is close to 1.6, and `orbitPositionAt(1)` returns to the start within floating-point tolerance. Assert the radius is constant at each quarter, `storyFrameAt(NaN, false)` matches the opening frame, and progress below 0 or above 1 matches the nearest endpoint. Assert that the diagram mix is 0 at the beginning and 1 at the end, and the compact opening camera differs from the wide camera. Run `npm exec -- vitest run tests/unit/site-orbit.test.ts` and confirm it fails on the missing modules.
- [ ] Wrap the existing `prepareOrbit` and `orbitPosition`. Prepare the orbit once with `{ semiMajorAxisAu: 1, eccentricity: 0, inclinationDeg: 90, periodDays: 1 }` and index 0. Clamp finite phase to 0–1 and map non-finite phase to 0. Scale the returned position to 1.6 scene units. Keep this normalized model in the frontend and keep the sample labels in percent of one revolution.
- [ ] Set camera anchors at 0, .5, and 1. Wide starting positions are `[1.25, .85, 3.2]`, `[1.65, .56, 2.6]`, and `[.22, 3.7, 3.15]`, with targets `[-.52, .16, 0]`, `[.36, .12, .50]`, and `[0, 0, 0]`. Compact positions are `[.5, 1.1, 4]`, `[.9, .9, 3.35]`, and `[0, 4.6, 3.8]`, with targets `[.08, .33, 0]`, `[.14, .22, 0]`, and `[0, 0, 0]`. Interpolate with smoothstep between anchors. Change chapter at one-third and two-thirds. Use `.08 + .32 * progress` as the landing phase, reveal the trail over .20–.65, and blend into schematic over .65–.95. Use 767px as the compact breakpoint.
- [ ] Connect `main.ts` as the landing’s module entry. Compute scroll progress from the story element’s viewport-relative top and the difference between its height and the sticky viewport height. Coalesce scroll and resize updates in `requestAnimationFrame` and reflect the active chapter on `data-chapter`. Keep the HTML anchor navigation independent of the camera calculation.
- [ ] Run the unit tests again and expect them to pass. Add a browser test that uses **Explore the scene** and expects the story to reach `data-chapter="orbit"`, then scrolls `#orbit-diagram` into view and expects `data-chapter="diagram"`. Build and run the site suite.

### Task 3. Render the live scene and fallback

**Files** `apps/web/src/scene/orbit-scene.ts`, `apps/web/src/landing/main.ts`, `apps/web/index.html`, `apps/web/src/styles/site.css`, the three media assets, `apps/web/ASSETS.md`, and `tests/web-e2e/canvas-atlas-site.spec.ts`.

**Interfaces** `mountOrbitScene(canvas: HTMLCanvasElement, onState: (state: 'loading' | 'ready' | 'poster') => void): { setFrame(frame: OrbitFrame): void; setVisible(visible: boolean): void; dispose(): void }`. The landing writes this status to `data-scene-state`. The canvas has `data-orbit-canvas`, and the decorative fallback image has `data-orbit-poster`.

- [ ] Add browser cases for WebGL unavailable and reduced motion. In the first case, stub WebGL context creation to return null before navigation. In the second, set `page.emulateMedia({ reducedMotion: 'reduce' })`. Assert `data-scene-state="poster"`, a visible poster, and a usable **Start learning** link. In a context with JavaScript disabled, assert the poster, first heading, and link are still visible. On a WebGL-capable runner, delay the Earth texture, assert the poster remains visible during loading, then fail the request and assert that the poster and CTA are still available. Add a separate live-scene case that dispatches a cancelable `webglcontextlost` event on the working canvas and asserts the poster returns. Build and run the site suite to confirm the fallback expectations fail before integration.
- [ ] Prepare a 2048 × 1024 WebP Earth map from the January global base image in [NASA’s Blue Marble collection](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-map/). Prepare a 1024 × 512 grayscale WebP from the **Clouds** image in [NASA’s Blue Marble 2002 collection](https://science.nasa.gov/earth/earth-observatory/the-blue-marble-true-color-global-imagery-at-1km-resolution/). Record the original files, credit, and transformations in `ASSETS.md`, following [NASA’s media guidance](https://www.nasa.gov/nasa-brand-center/images-and-media/). Put the credit on the landing page.
- [ ] Implement `mountOrbitScene` with one renderer, one perspective camera, and the shared orbital calculation. Build the satellite from geometry with a bus, tilted solar panels, and an antenna. Light it with directional sunlight. Give Earth a thin cloud shell and a cool atmosphere rim, and use a sparse star field. Update the orbit line reveal and the Earth’s schematic treatment from `OrbitFrame`. Switch to ready after the first successful draw with the loaded textures. On load or context failure, enter poster mode. Dispose materials, geometries, textures, renderer, observers, listeners, and queued frames. Ignore stale completion callbacks from asset loads after disposal.
- [ ] Load the scene module after the opening HTML is available. Use `ResizeObserver` for drawing-buffer size and `IntersectionObserver` plus document visibility for render eligibility. On a reduced-motion setting change, release the live renderer and present the still. Returning to full motion can mount again from the latest story frame.
- [ ] Capture the original opening composition from the running renderer, compress it to `orbit-poster.webp`, and add the poster to the static landing markup. Frame it on narrow screens using the same open space behind the heading as the compact camera. Keep the poster visible while WebGL starts and after a fatal renderer failure.
- [ ] Build and run the site suite. Verify the actual WebGL sequence in a desktop browser, including scrolling backward across all three chapters. Use a headless renderer for the GPU cases only where WebGL is available and collect the equivalent real-browser checks otherwise. Confirm on a phone-width viewport that the satellite and limb stay in frame and the copy remains readable.

### Task 4. Turn Start learning into an interactive orbit lesson

**Files** `apps/web/learn/orbits/index.html`, `apps/web/src/lesson/main.tsx`, `apps/web/src/lesson/OrbitLesson.tsx`, `apps/web/src/lesson/playback.ts`, `apps/web/src/styles/site.css`, and the unit and browser test files.

**Interfaces** The React lesson mounts in `#orbit-lesson`. A pure `advanceOrbit(phase: number, elapsedMs: number): number` returns the next normalized phase. Both visual representations and the HTML output consume this phase. The same `orbitPositionAt` function supplies the probe position to the WebGL scene and XZ projection to the schematic.

- [ ] Add unit assertions for `advanceOrbit(0, 3000) === .25`, `advanceOrbit(.95, 1000) === 1`, and negative elapsed time preserving the phase. Add browser assertions for the initial paused state, a keyboard-adjustable slider, and both answer paths. With the browser clock controlled, assert that playback reaches 100% and stops, Play restarts from 0%, seeking pauses, and Reset returns the slider and output to 0%. Use `getByRole('slider', { name: 'Orbit progress' })` and the label `Orbit position` for the output. Run the focused checks and confirm they fail before wiring the controls.
- [ ] Implement the lesson’s single playback state, its controls, and a separate question form. Track animation time with requestAnimationFrame while playing, clear timing when paused or hidden, and use elapsed milliseconds to update the normalized phase. Show percent traveled in the output. For **It changes**, respond **Follow the circle and compare the distance to Earth’s center.** For **It stays the same**, respond **Correct. In this circular model, the satellite stays the same distance from Earth’s center.**
- [ ] Connect the shared scene when WebGL and motion settings allow it. Use a simple 2D diagram of the same circular orbit otherwise, still driven by the slider. Expose the current percent in text. Label the viewport **Simplified circular orbit**. Use a polite live region only for answer feedback, so autoplay updates stay quiet for screen-reader users.
- [ ] Run `npm exec -- vitest run tests/unit/site-orbit.test.ts`, `npm run build:site`, and `npm run test:e2e:site`. Expect the same play, seek, pause, and check behavior with both rendering modes. Confirm a direct visit to the sample makes its controls usable without the landing page’s state.

### Task 5. Review the complete first-visit experience

**Files** Only adjust the Task 1–4 files where a review check finds a concrete issue.

- [ ] Run the unit and site suites, `npm run typecheck`, and `npm exec -- eslint apps/web playwright.site.config.ts tests/unit/site-orbit.test.ts tests/web-e2e/canvas-atlas-site.spec.ts`. Record fresh results. Compare any repository-wide failures with the starting state.
- [ ] Record screenshots at 1440 × 900, 1280 × 800, and 360 × 800 for the first view, schematic chapter, and orbit lesson. Review one real desktop and one real phone if available. Check Earth-horizon scale, light, camera continuity, legible headlines, and whether a first-time visitor can find the primary action.
- [ ] Use a cold browser load with network throttling to check poster and copy first, then the 3D reveal. Verify asset sizes and inspect the network requests. Check forward and backward scrolling, observer cleanup after leaving the page, keyboard focus, and both motion settings.
- [ ] Capture final proof for the four deliverables in the review notes: opening scene, scroll-controlled reveal, direct working lesson link, and the same exercise in the 2D fallback. Record the source credits and any device checks that remain unverified.

## References

- [Lumette’s Tether, the movement and atmosphere reference](https://lumette.ai/kits/tether)
- [Vite’s multi-page build setup](https://vite.dev/guide/build.html#multi-page-app)
- [Three.js WebGLRenderer](https://threejs.org/docs/pages/WebGLRenderer.html)
- [Playwright’s web-server configuration](https://playwright.dev/docs/test-webserver)
