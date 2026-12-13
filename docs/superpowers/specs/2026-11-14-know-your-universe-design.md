# Know Your Universe — repository analysis and proposed design

Date: 14 November 2026. Status: user authorized implementation after reviewing this analysis; initial explorer implemented and verified; see docs/universe-implementation.md for delivered scope and remaining roadmap.

## Intent

Add **Know Your Universe** directly below **My space** in Canvas Atlas. This is a space enthusiast's observatory: explore objects, investigate evidence, watch explanatory simulations, hear data translated to sound, and ask an AI guide. Canvas Atlas learning remains the place for structured lessons. Exploring space must not require a roadmap, quiz, course, or teaching session.

The user's pulsar example is the flagship experience: “Take me to a pulsar” opens a named object, a rotatable simulation, real observations, sound when available, key properties, formation and discovery stories, and source-grounded questions. The entire Tessa repository is assessed as an integration source; its research pipeline is not confused with an immediately embeddable UI.

## Evidence inspected

- Canvas Atlas: current working source, version 0.8.9, Electron + React + TypeScript, workspace packages, SQLite, Three.js 0.186.1. Current code takes precedence over the older Graphify output and the historical integration contract.
- Tessa: cloned and renamed to the sibling `Know your universe` folder using Git HTTPS because `gh` is unavailable. Inspected revision: `0c5e79ae2145922e3d62223528edfc301feb3488`. The checkout has 6,101 tracked files; 5,833 are recorded run artifacts. Analysis covers the executable subsystem families, schemas, documentation and representative recorded outputs; historical result files were not individually scientifically revalidated.
- The supplied screenshot establishes sidebar placement and the existing visual identity.
- Official NASA, Chandra, HEASARC, MAST and NASA Exoplanet Archive references listed below establish data capabilities. No project dependencies were installed, upstream scripts executed, scientific pipeline run, or runtime correctness claimed during this planning task.

## What Tessa actually supplies

| Subsystem / evidence | Actual role | Integration disposition |
|---|---|---|
| `site/src/universe.ts`, `sky.ts`, `tour.ts`, `tourcards.ts` | Three.js catalog map, survey sky, discovery filters and guided destinations. The Milky Way background is procedural; catalog object positions come from data. | Adapt map, selection and tours into the explorer after reuse permission is established. Replace global routing/DOM ownership with a lifecycle-controlled React mount. |
| `site/src/system.ts`, `transit.ts`, `explain.ts` | Planetary-system orbits, transit/discovery explanations; assumed values and illustrative geometry are present. | Reuse tested orbital calculations and visual techniques; retain and strengthen assumption labels. These are not photographs or exact present-day measurements. |
| `site/src/star.ts`, `checks.ts`, `charts.ts`, `data.ts` | Case files, light curves, phase-folded curves, diagnostic results, model dossiers and observing windows. | Planet Hunt evidence view, with explicit candidate/confirmed/rejected/flagged distinctions and dataset dates. |
| `site/src/ask.ts`, `site/worker/index.ts`, `site/worker/tools.ts` | An evidence/tool-based guide through a Cloudflare Worker and Meta's API. | Port the evidence/tool concepts to Canvas Atlas's selected AI provider. Do not import Meta-only account requirements or an upstream shared endpoint. |
| `site/src/search/*`, `site/worker/search.ts`, `site/migrations/*` | Browser-worker dip search and first gate; server assignment/results/follow-up records. | Later bounded local search mode. Preserve scientific qualification; browser search is not full validation. Visitor attribution/email collection is not needed for local exploration. |
| `pipeline/*`, `survey/*`, `tools/*` | Python acquisition, transit search, checks, classification support, catalogs, ephemerides, false-positive analysis, exports and command-line orchestration. | Optional Research mode with an isolated managed runner. Retain the full subsystem in the integration roadmap rather than making Python a requirement for the main tab. |
| `agent/*`, `finetune/*`, `serve/*`, `research/*` | Research agent prompts, training/evaluation and model serving; optional GPU dependencies and separate environments. | Research infrastructure, not renderer dependencies. Glimmer live inference needs separately provisioned service/model resources; changing the guide model does not replace the scientific vetter. |
| `demo/*`, `runs/*`, `predictions/*` | Bundled examples, recorded scientific runs, predictions and provenance. | Versioned sample/evidence imports when permitted. Distinguish original recorded conclusions from analyses newly run by Canvas Atlas. Expired observing predictions are not current windows. |
| `tests/*`, site evaluation/parity scripts | Scientific algorithm checks and selected frontend/search/guide evaluation. | Preserve relevant checks and add Electron lifecycle, network, source, audio and UI coverage. Existing tests do not establish integration readiness. |
| `video/*` | Promotional/demo production material. | Reference only; not part of the application runtime. |

Tessa's site and Canvas Atlas use the same Three.js version. However, Tessa is vanilla TypeScript with page-level DOM, history and fetch ownership; Canvas Atlas is React inside a restricted Electron renderer. Copying the whole site into the app would introduce conflicting lifecycle, navigation, styles, provider setup and network behavior.

Tessa has no runtime audio or pulsar-rendering engine in its site. Its video-production voice scripts are separate tooling, so the requested sonification player and pulsar models are new feature work.

Tessa's `site/scripts/copy-data.mjs` downloads roughly 105 MB of exported website data when local exports are missing. Visitor-search light curves, described as roughly 3.6 GB, are excluded. A clone alone is therefore not a self-contained functioning planet explorer. Production must have a reproducible, permissioned dataset with a manifest and explicit download behavior, rather than depending silently on the author's hosted site.

No repository-level LICENSE, COPYING or NOTICE was found at the inspected revision. Confirm permission and attribution requirements before copying or distributing Tessa code/data. Continue the design independently; do not treat public visibility as an explicit reuse grant. Dataset, model and media permissions must also be recorded separately.

## Current Canvas Atlas integration points

| Existing owner | Required change |
|---|---|
| `apps/desktop/src/renderer/App.tsx` (`Screen`, `navigate`, sidebar, breadcrumb) | Add `universe` screen after My space. Enter through existing awaited pause/save/leave behavior. Preserve lesson state when entering and returning. |
| `apps/desktop/src/renderer/styles.css`, `DESIGN.md`, `UX-CONTRACT.md` | Reuse shell, fonts, buttons, notices, dialogs, spacing and keyboard behavior. Record the scoped universe viewport and exploration lifecycle as deliberate additions. |
| `apps/desktop/src/main/window.ts`, `network.ts` | Keep restricted renderer networking. Fetch NASA/catalog/media data in the main process through the existing desktop network session. |
| `packages/protocol/src/core.ts`, `index.ts`, preload `app-bridge.ts`, main `ipc-router.ts`, renderer `bridge.ts` | Add validated, cancelable universe methods/events and honest browser-preview behavior. Discovery must work without a teaching connection. |
| `apps/desktop/src/main/documents/online-source-service.ts`, `source-provenance.ts` | Reuse design patterns for cancellation, caps and provenance, not their Wikipedia-only schemas or connection-gated routes. Add a distinct astronomy source service. |
| `apps/desktop/src/main/ai/provider-manager.ts`, safety contracts, voice services | Reuse selected account/provider, permissions and voice configuration. Add a universe guide coordinator rather than using LessonCoordinator to manufacture lessons. |
| `apps/desktop/src/renderer/visuals/Scene3D.tsx`, `packages/scene` | Reuse Three.js utilities, cleanup, keyboard controls and fallback patterns. Add a separate continuously animated UniverseViewport; do not alter the lesson renderer's audio-driven timing contract. |
| `apps/desktop/src/main/storage/database.ts` | Add versioned exploration/source-cache persistence, independent of lesson progress and mastery. Preserve existing sessions through a tested additive migration. |

## Proposed experience

Navigation order: **New lesson → My space → Know Your Universe → My lessons**. Inside the section, use three modes: **Explore**, **Planet Hunt**, **Saved**. A small optional “Today's discovery” entry belongs inside Explore, not in the existing home dashboard.

```text
Canvas Atlas sidebar       Know Your Universe   [Explore | Planet Hunt | Saved]
                           [Search an object or ask where to go…] [Refresh sources]
My space                   ┌───────────────────────────┬──────────────────────────┐
Know Your Universe         │                           │ Crab Pulsar              │
My lessons                 │  3D universe / selected   │ Overview · Observations  │
                           │  object's simulation      │ Sound · Story · Sources   │
                           │                           │ Properties and evidence  │
                           │ Rotate · Zoom · Reset     │ Dates, credits, unknowns │
                           ├───────────────────────────┴──────────────────────────┤
                           │ Pause · time scale · layers · Compare with observation│
                           │ Ask about this object…                        [Send] │
                           └──────────────────────────────────────────────────────┘
```

Keep the current pale Canvas Atlas shell and bundled typography. A dark astronomical viewport is a scoped content surface, not a replacement app theme. On narrow windows the detail rail becomes a drawer/stack; controls and questions stay reachable. Provide a searchable list alternative to 3D picking, keyboard camera controls, reduced motion and a 2D fallback. Do not autoplay sound or high-frequency flashing.

### Explore

- Search by object name/alias or select from the map. Ambiguous names show choices. Unknown objects get source search or an honest unsupported-model message, not invented properties.
- Open exoplanet systems and a curated Crab/Vela pulsar pair at launch. Related systems can include pulsar planets where supported by verified catalog data.
- **Overview:** type, distance, period, radius/mass where known, units, uncertainties, what is measured versus estimated, and what remains unknown.
- **Observations:** actual published telescope images/video, wavelength/instrument descriptions and observation dates. Compare alongside the model.
- **Sound:** curated data sonifications with their mapping explained; optional synthetic pulse demonstration labeled as synthesized. Absence of audio is a supported state.
- **Story:** how this object forms, how astronomers found it, why it matters. Separate pulsar-class discovery from discovery of the selected pulsar.
- **Sources:** claim/parameter citations, telescope/instrument, observation and publication dates, last checked time, credits and the model's assumptions.
- **Ask the guide:** context-aware questions such as “Why does it pulse?”, “Show its magnetic axis”, “How do we know a planet is here?”. The guide can select trusted views/layers and bounded controls; it cannot inject executable JavaScript or silently replace measurements.

### Pulsar walkthrough

1. Select Crab Pulsar. Immediately show a cached, dated object card or a real loading state.
2. Load a trusted model: rotating neutron star, rotation axis, magnetic axis and two emission beams. The surrounding nebula is explicitly an illustration unless the view is an observed image.
3. Let the visitor change viewing angle, show the beam crossing the line of sight, and inspect a schematic pulse trace. Geometry not constrained by source data stays labeled illustrative.
4. Default visible rotation to a slowed explanatory scale. Show the sourced physical rotation separately. A user experiment changes demonstration values, not the displayed catalog facts; Reset restores the source-backed preset.
5. Play a curated sonification on explicit request and explain what its pitch/volume encode. Pause or duck guide narration to avoid overlapping speech and sound. A synthesized pulse sound is a separate mode.
6. Open formation/discovery and source details, then save the exploration with its dataset version, camera and controls. Reopening must reproduce that snapshot before offering updates.

### Planet Hunt

Retain Tessa's distinctive evidence experience: the star map, known planets and candidate filters, system orbits, a case file with light curve and folded transit, checks, alternative explanations and source references. Recorded Tessa model verdicts are attributed records, not a new Canvas Atlas result. A repeating dip alone never becomes “planet discovered.”

Add browser/desktop-worker search in a later phase with explicit dataset download, CPU progress/cancel controls and a clear first-stage result. Optional full Research mode can then run the Python checks, specialist vetter, gate 2 and TRICERATOPS with stage-by-stage provenance and real execution/replay labels. Training infrastructure remains a separately deployed research tool.

### Saved

An observatory of saved object views, source snapshots, personal notes and previous investigations. Saving an exploration does not create lesson messages, coverage or mastery. Optional “Learn this in Canvas Atlas” can prefill a lesson draft with selected evidence; creating the lesson remains explicit and is outside the initial release.

## Scientific and data contract

There is no basis for promising a live close-up of a pulsar. Latest downloaded data, latest publication, observation time and the physical time at the object are different. Display labels **Telescope observation**, **Scientific simulation**, **Data converted to sound**, **Synthetic demonstration**, and **Latest available update** as appropriate. Every view can show its assumptions without overwhelming the main controls.

| Source | Use | Boundaries |
|---|---|---|
| NASA Exoplanet Archive TAP | Confirmed exoplanets and published parameters; TOI records kept distinct | `pscomppars` is useful for the map but combines references; use coherent `ps` solutions for detailed physical models when possible. Missing values remain missing. |
| NASA Image and Video Library | Object media search and metadata | Media archive, not a live telescope. `date_created` is not automatically an observation timestamp. |
| Chandra/JPL curated object pages | Pulsar explanations, observations and sonifications | Retain per-asset credits, observation dates and sound-mapping descriptions. |
| HEASARC CRABTIME | Optional later Crab timing updates | Monthly ephemerides; do not extrapolate exact present rotational phase or use the historical PULSAR table as a current catalog. |
| MAST | Later public observation/time-series discovery | Observation time, release time and public rights differ. Raw FITS/science products need an ingestion pipeline; they are not automatically display-ready pictures. |
| APOD | Optional editorial discovery card | Daily publication, not live observation. Verify the current official API contract at implementation; current guide describes `science.nasa.gov/wp-json/wp/v2/apod-basic`. |
| SDO | Later “The Sun today” | Near-real-time browse products with real timestamps and outage states; do not apply that freshness claim to distant objects. |

Recommended data flow: explicit request → main-process source adapter → validated immutable snapshot → saved provenance/media cache → bounded scene parameters and guide evidence → viewport/details. Network and AI are separate operations: opening a cached object costs no AI request. Remote text is untrusted evidence, never agent instructions.

Curated sonification assets need a preparation step: where the source supplies only a video, obtain permission for the intended reuse and produce a credited audio derivative outside the runtime, preserving the source URL/hash and transformation record. Launch playback uses verified audio files; it does not download video or silently invent a substitute sound.

Proposed launch limits: 10-second request deadline, at most two retries for transient errors respecting Retry-After, 2 MiB JSON metadata response, 16 MiB image and 32 MiB audio asset, no video downloads at launch. Default source freshness policy is 24 hours with explicit refresh and stale cache fallback; this measures local refresh, not observation recency. Large catalog exports use separate paginated/download jobs. All limits are implementation proposals to validate, not properties claimed for NASA services.

## Approach decision (recommended, not yet user-approved)

1. Embed the hosted Tessa website: fastest demonstration, but retains external service dependence, duplicate navigation/settings and poor desktop integration. Not recommended for the requested integrated product.
2. **Adapt Tessa modules into a native Canvas Atlas feature and add astronomy adapters/pulsar models:** recommended. Preserves its useful experience and fits current provider, storage, security and accessibility owners.
3. Bundle the complete research stack immediately: includes more scientific workflow, but introduces multiple Python environments, data downloads, model serving and possible GPU costs before the core experience works. Keep as optional Research mode after the explorer.

## Delivery boundaries and acceptance

First release is complete when a visitor can enter from the sidebar without AI sign-in, explore a source-backed star/system map, open an available Tessa evidence case, explore Crab/Vela with observation comparison and optional sound, ask grounded questions with their configured AI, and save/reopen a view without affecting ordinary lessons. Permissioned Tessa code/data is a prerequisite for its reused parts; the independent NASA/pulsar layer can proceed separately if those rights are unresolved.

Later releases cover local dip search, advanced research execution, additional object families (nebulae, black holes, galaxies), near-real-time solar imagery and optional lesson handoff. Do not show empty feature buttons as working capabilities. No arbitrary generated scientific engine, photorealistic live pulsar claim, background survey/GPU work or public discovery submission is part of the first release.

## Official references

- [NASA Exoplanet Archive TAP](https://exoplanetarchive.ipac.caltech.edu/docs/TAP/usingTAP.html) and [PS versus composite parameters](https://exoplanetarchive.ipac.caltech.edu/docs/API_PS_columns.html).
- [NASA media API documentation](https://images.nasa.gov/docs/images.nasa.gov_api_docs.pdf).
- [NASA pulsar explainer](https://science.nasa.gov/mission/hubble/science/science-behind-the-discoveries/hubble-pulsars/) and [light-travel time](https://science.nasa.gov/mission/webb/science-overview/science-explainers/how-does-webb-see-back-in-time/).
- [Vela sonification](https://chandra.cfa.harvard.edu/sound/vela.html), [observation details](https://chandra.cfa.harvard.edu/photo/2024/ar/), [Crab sonification](https://www.jpl.nasa.gov/videos/sound-of-space-data-crab-nebula-sonification/).
- [CRABTIME](https://heasarc.gsfc.nasa.gov/W3Browse/all/crabtime.html), [historical pulsar catalog](https://heasarc.gsfc.nasa.gov/W3Browse/catalog/pulsar.html), [MAST metadata](https://mast.stsci.edu/api/v0/_c_a_o_mfields.html).
- [Current APOD guide](https://api.nasa.gov/assets/files/apod/APOD-APIs-and-RSS-info.pdf), [SDO browse imagery](https://sdo.gsfc.nasa.gov/data/dataaccess.php).
- [NASA media guidance](https://www.nasa.gov/nasa-brand-center/images-and-media/) and [Chandra permissions](https://www.chandra.cfa.harvard.edu/photo/image_use.html).
