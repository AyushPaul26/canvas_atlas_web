import type { VisualStoryPlan } from '../../../packages/protocol/src/visual-story';

export const storyFixture = (): VisualStoryPlan => ({ id: 'story', version: 1, revision: 1, planId: 'plan', planVersion: 1, conceptId: 'concept', objects: [{ id: 'leaf', name: 'Selected leaf', representation: 'leaf', claimIds: ['claim'] }], shots: [{ id: 'shot', purpose: 'Explain a leaf', focusObjectId: 'leaf', scaleLabel: 'Leaf · schematic', representation: 'diagram', claimIds: ['claim'], nextShotIds: [] }], claims: [{ id: 'claim', text: 'A leaf contains cells.', sourceRefs: [] }] });
