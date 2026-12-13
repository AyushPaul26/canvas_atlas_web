# Know Your Universe: upstream inventory

The user requested local integration of [Rishi943/tessa](https://github.com/Rishi943/tessa) into Canvas Atlas on 14 November 2026. The full checkout remains separately available in `../Know your universe`, renamed from `tessa`. Inspected upstream revision: `0c5e79ae2145922e3d62223528edfc301feb3488`.

No LICENSE, COPYING or NOTICE license grant was found in that revision. This inventory preserves attribution and describes local reuse; it does not assert a new upstream license or grant redistribution rights.

| Upstream component | Integration |
|---|---|
| `site/src/universe.ts` | Source-coordinate catalog map and scene separation inform the native Three.js observatory. |
| `site/src/system.ts` | Kepler orbit geometry and axis transformation adapted in `renderer/universe/universe-orbits.ts`, with explicit unknown phases and assumptions. |
| TESS investigation TIC 71503196 | One genuine recorded dossier and light curve are imported into the bounded seed dataset. Original revision, path, verdict, model and limitations travel with the object. |
| `site/src/charts.ts`, star/check/transit views | Evidence exploration informs the accessible native charts and detail panels. |
| Cloudflare Ask Tessa worker | Replaced with the existing Canvas Atlas selected AI service and review boundary. No author credentials or fixed provider copied. |
| Python research, Glimmer, TRICERATOPS, training, historical run corpus | Preserved in the full sibling checkout. Not installed or executed by the Canvas Atlas explorer. |

Pulsar graphics, native navigation, lifecycle, media controls, main-process source adapters and persistence are implemented specifically for Canvas Atlas. Model geometry and phases are explanatory. No real-time pulsar surface image or new scientific discovery is claimed.

## Scientific data and media

NASA Exoplanet Archive published planetary-system solutions supply the bundled TRAPPIST-1 and Kepler-90 models and optional live catalog retrieval. The exact source URLs, parameter basis, assumptions, content hashes and retrieval dates are in `resources/universe/seed-objects.json`; raw seed archive rows are retained alongside it. Each live snapshot records its own source evidence.

Crab/Vela images and Vela sonification originate from the Chandra X-ray Observatory. `resources/universe/media/provenance.json` records exact upstream asset URLs, checksums, credit, observation/release context and transformations. Vela MP3 contains the full audio extracted from the official composite video; it is data sonification, not sound recorded traveling through space. The separately offered synthetic pulse is explicitly illustrative.

`resources/universe/manifest.json` inventories distributed feature data and media. `prepare-seeds.py` documents generation of the bounded seed data from the raw archive rows and selected upstream case; the desktop runtime does not execute this script.

## Scope and operation

Open Canvas Atlas and choose **Know Your Universe** below My space. Explore begins with local objects and has no AI/key requirement. Search NASA catalog and Refresh sources request public data. Ask guide uses the selected existing AI account; no separate AI service is configured. Save view preserves the dated source snapshot, camera, control state and personal note locally, separately from lesson history.

The initial integration supports the explorer and recorded investigation replay. Full research execution, GPU model hosting, transit-pipeline reruns, expanded recorded-case import and AI guide narration remain outside the delivered initial explorer.
