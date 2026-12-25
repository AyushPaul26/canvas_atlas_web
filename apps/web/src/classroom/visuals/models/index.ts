// Every 3D model in the visual library, each loaded only when a lesson needs it.
import type { Builder, Model, Options } from '../kit';

const organs = () => import('./organs'),
  life = () => import('./life'),
  matter = () => import('./matter'),
  earth = () => import('./earth'),
  past = () => import('./past');
const builders: Record<string, () => Promise<Builder>> = {
  heart: async () => (await organs()).heart,
  lungs: async () => (await organs()).lungs,
  brain: async () => (await organs()).brain,
  eye: async () => (await organs()).eye,
  kidney: async () => (await organs()).kidney,
  digestion: async () => (await organs()).digestion,
  body: async () => (await organs()).body,
  cell: async () => (await life()).cell,
  neuron: async () => (await life()).neuron,
  dna: async () => (await life()).dna,
  photosynthesis: async () => (await life()).photosynthesis,
  atom: async () => (await matter()).atom,
  molecule: async () => (await matter()).molecule,
  matter: async () => (await matter()).matter,
  circuit: async () => (await matter()).circuit,
  magnet: async () => (await matter()).magnet,
  'solar-system': async () => (await earth()).solarSystem,
  'earth-layers': async () => (await earth()).earthLayers,
  volcano: async () => (await earth()).volcano,
  'water-cycle': async () => (await earth()).waterCycle,
  solid: async () => (await import('./solids')).solidShape,
  'great-pyramid': async () => (await past()).greatPyramid,
  'indus-city': async () => (await past()).indusCity,
  'steam-engine': async () => (await past()).steamEngine,
};
export const builtModels = Object.keys(builders);
export async function build(name: string, options: Options): Promise<Model> {
  const builder = await builders[name]?.();
  if (!builder) throw Error('There is no 3D model called ' + name);
  return builder(options);
}
