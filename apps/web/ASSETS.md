# Canvas Atlas web media

- **earth-day.webp** NASA Earth Observatory, Blue Marble Next Generation, January 2004 global base image. Resized to 4096 × 2048, color-graded over the oceans, and converted to WebP. [Source collection](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/base-map/) · [Original file](https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-base/january/world.200401.3x5400x2700.jpg)
- **earth-clouds.webp** Solar System Scope, Earth Clouds texture. Converted to a 2048 × 1024 grayscale mask, rescaled its contrast, and encoded it as WebP. [Solar Textures](https://www.solarsystemscope.com/textures/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- **atlas-astronaut.glb** Original Blender astronaut with a sculpted pressure suit, gold visor, and life-support pack. The web export is centered at the torso and embeds the woven fabric textures and the 16-second `AN_Atlas_EVA_Float` loop. The armature animates the shoulders, elbows, wrists, hips, knees, and ankles. [Editable Blender model](art/atlas-astronaut.blend)
- **atlas-airlock.glb** Original Blender station hardware. The hatch, tether clip, and solar array with its truss are independent parts. The browser connects the suit to the clip with a moving curve. [Editable Blender model](art/atlas-airlock.blend)
- **atlas-surveyor.glb** Original Blender model of the Canvas Atlas Earth observation probe. The browser loads the metallic-roughness model with Meshopt compression. [Editable Blender model](art/atlas-surveyor.blend)
- **orbit-poster.webp**, **orbit-poster-compact.webp**, and **orbit-poster-portrait.webp** Wide, phone, and tablet captures from the astronaut opening. Each uses the Earth imagery, cloud texture, and astronaut model credited above.

The landing scene uses the first complete spacewalk in the supplied recording as a timing and composition reference. Scroll position drives the camera, Earth horizon, and text in [story-frame.ts](src/landing/story-frame.ts). The astronaut continues to move while the camera rests. The visor renders a second view of the live rig during the transition. No frames or audio from the recording are served.

Thermal colors, cooling tubes, sleeve layers, spacecraft scale, and orbital position are illustrations. The interactive satellite model and circular path are available in the [orbit lesson](learn/orbits/index.html).

- **horizon.jpg** and **world.jpg** are classroom stills from the Canvas Atlas Earth artwork prepared for the web plan. The interactive globe uses the Earth and cloud textures credited above.
- The classroom uses locally bundled Bricolage Grotesque, DM Sans and Kalam via Fontsource, and Lucide interface icons.
