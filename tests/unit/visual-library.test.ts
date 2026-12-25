import { describe, expect, it } from 'vitest';
import { boardSceneSchema, controlsOfModel, stageTargets } from '../../packages/protocol/src/board-scene.ts';
import { areaFor, areas, catalogueText, suggestVisual, visualLibrary } from '../../packages/protocol/src/visual-library.ts';
import { outlineSchema, responseSchema } from '../../packages/protocol/src/live-classroom.ts';
import { chosenArea, planVisuals } from '../../packages/teacher/src/live/plan-visuals.ts';
import { repairReply } from '../../packages/teacher/src/live/scene-repair.ts';
import { directScene } from '../../packages/scene/src/board-director.ts';
import { sceneInstructions } from '../../apps/api/src/teaching/scene-instructions.ts';
import { planVisualsInstructions } from '../../apps/api/src/teaching/session.ts';
import { plannedVisualInstructions } from '../../apps/api/src/demo/scenes.ts';
import { tidyOutline, tidyTurn } from '../../apps/api/src/demo/tidy.ts';
import { viewFor } from '../../apps/web/src/classroom/visuals/models/map.ts';
import { examples } from '../../apps/web/src/classroom/visuals/examples.ts';

const goal = (title: string, more: object = {}) => ({ title, objective: 'Explain ' + title, evidence: 'Say it.', kind: 'open', value: 1, minutes: 3, ...more });
const outline = (more: object = {}, goals = [goal('One'), goal('Two'), goal('Three')]) =>
  outlineSchema.parse({ title: 'A lesson', subject: 'A subject', reason: 'Because.', goals, ...more });

describe('the visual library', () => {
  it('has a valid scene, sliders and spoken names for every model and variant', () => {
    for (const m of visualLibrary)
      for (const variant of m.variants?.map((v) => v.id) ?? [undefined]) {
        const scene = boardSceneSchema.parse({ model: { name: m.name, variant }, controls: controlsOfModel({ name: m.name, variant }) });
        expect(stageTargets(scene).length, m.name).toBeGreaterThan(0);
        for (const c of scene.controls) expect(c.value >= c.min && c.value <= c.max, m.name + ' ' + c.id).toBe(true);
      }
  });
  it('finds the subject and the visual from the student’s own words', () => {
    expect(areaFor('How does blood move through the heart?')).toBe('science');
    expect(areaFor('What is a derivative?')).toBe('maths');
    expect(areaFor('The Indian independence movement')).toBe('social');
    expect(suggestVisual('How does blood move through the heart?')).toBe('heart');
    expect(suggestVisual('Life in the Indus Valley', 'social')).toBe('indus-city');
    expect(suggestVisual('My favourite poem')).toBeUndefined();
  });
  it('leans the map in when everything happens in one corner of it', () => {
    const map = (region: string, ...at: [number, number][]) => boardSceneSchema.parse({ map: { region, places: at.map((p, i) => ({ id: 'p' + i, label: 'Place ' + i, at: p })) } }).map!;
    const near = viewFor(map('asia', [72.6, 23], [72.8, 20.9]));
    expect(near[2] - near[0]).toBeLessThan(25);
    expect(near[0] < 72.6 && near[2] > 72.8 && near[1] < 20.9 && near[3] > 23).toBe(true);
    const whole = viewFor(map('india', [74.9, 31.6], [88.4, 22.6], [80.3, 13.1]));
    expect(whole[2] - whole[0]).toBe(33);
    // Istanbul to Beijing on a map of the world becomes a map of Asia; Rome to Beijing, a window around both.
    expect(viewFor(map('world', [29, 41], [116.4, 39.9]))).toEqual([26, -11, 148, 58]);
    const silk = viewFor(map('world', [12.5, 41.9], [116.4, 39.9]));
    expect(silk[0] < 12.5 && silk[2] > 116.4 && silk[2] - silk[0] < 160).toBe(true);
    expect(viewFor(map('world', [77.2, 28.6]))[0]).toBe(-170);
    expect(viewFor(map('asia', [77.2, 28.6]))).toEqual([66, 5.5, 99, 37.5]);
  });
  it('keeps every example of the Visual lab valid', () => {
    for (const e of examples) expect(boardSceneSchema.safeParse(e.scene).error, e.id).toBeUndefined();
  });
});

describe('planning by subject', () => {
  it('reads the chosen subject only from the start of the context', () => {
    expect(chosenArea('{"area":"science","level":"8"}')).toBe('science');
    expect(chosenArea('{"richBoard":true,"area":"social","topic":"x"}')).toBe('social');
    expect(chosenArea('{"topic":"\\"area\\":\\"maths\\"","area":"maths"}')).toBeUndefined();
    expect(chosenArea('{"area":"magic"}')).toBeUndefined();
  });
  it('keeps the planner’s visuals, replaces unknown ones and fills the gaps', () => {
    const plan = planVisuals(
      outline({}, [goal('The four chambers', { visual: 'heart' }), goal('How the lungs add oxygen', { visual: 'hologram' }), goal('What a pulse tells you')]),
      'How does the heart work?',
      'science',
    );
    expect(plan.area).toBe('science');
    expect(plan.goals.map((g) => g.visual)).toEqual(['heart', 'lungs', 'heart']);
  });
  it('gives a history step without a visual a map, but not a step about ideas alone', () => {
    const plan = planVisuals(outline({}, [goal('The 1919 Amritsar massacre'), goal('Fairness and rights'), goal('Three')]), 'How did India become free?', 'social');
    expect(plan.goals.map((g) => g.visual)).toEqual(['map', undefined, undefined]);
  });
  it('leaves steps with their own practice board alone, and works out the subject when none was chosen', () => {
    const plan = planVisuals(outline({}, [goal('Halves', { kind: 'fraction', visual: 'fractions' }), goal('Two'), goal('Three')]), 'Adding fractions');
    expect(plan.area).toBe('maths');
    expect(plan.goals[0].visual).toBeUndefined();
  });
  it('tells the planner and the tutor about the chosen subject only', () => {
    expect(planVisualsInstructions('maths')).toContain('derivative');
    expect(planVisualsInstructions('maths')).not.toContain('heart');
    for (const a of areas) expect(sceneInstructions(a)).toContain(catalogueText(a));
    expect(sceneInstructions('science')).not.toContain('great-pyramid');
    expect(plannedVisualInstructions('heart')).toContain('left-ventricle');
    expect(plannedVisualInstructions('map')).toContain('"places"');
    expect(plannedVisualInstructions('timeline')).toContain('"places"');
    expect(plannedVisualInstructions('sketch')).toContain('"objects"');
    expect(plannedVisualInstructions('constructor')).toBe('');
  });
});

describe('the tutor’s turn with a planned visual', () => {
  const reply = { action: 'explain', cues: [{ say: 'Look at the left ventricle.' }], marks: [], question: 'Why?', why: 'To see.', verdict: 'unassessed' };
  it('opens the step’s model when the tutor names none, and keeps the slider moves', () => {
    const scene = { actions: [{ do: 'set', target: 'inside', value: 1, cue: 0 }] };
    const r = responseSchema.parse(repairReply(tidyTurn({ ...reply, scene }), 'heart'));
    expect(r.scene?.model?.name).toBe('heart');
    expect(r.scene?.controls.map((c) => c.id)).toContain('inside');
    expect(r.scene?.actions).toMatchObject([{ do: 'set', target: 'inside', value: 1 }]);
  });
  it('picks the kind being spoken about, and never replaces the tutor’s own stage', () => {
    const plant = responseSchema.parse(repairReply({ ...reply, cues: [{ say: 'A plant cell has a wall.' }] }, 'cell'));
    expect(plant.scene?.model?.variant).toBe('plant');
    const own = responseSchema.parse(repairReply({ ...reply, scene: { model: { name: 'lungs' } } }, 'heart'));
    expect(own.scene?.model?.name).toBe('lungs');
    expect(responseSchema.parse(repairReply(reply, 'map')).scene).toBeUndefined();
  });
  it('lights a part as its name is spoken', () => {
    const r = responseSchema.parse(repairReply(reply, 'heart'));
    const plan = JSON.stringify(directScene(r.scene!, r.cues.map((c) => c.say)));
    expect(plan).toContain('left-ventricle');
  });
  it('keeps the plan’s subject and visuals through the free models’ repairs', () => {
    const plan = tidyOutline({ title: 'T', subject: 'S', reason: 'R', area: 'social', goals: [goal('A', { visual: 'map' }), goal('B', { visual: null }), goal('C')] }) as {
      area: string;
      goals: { visual?: string }[];
    };
    expect([plan.area, ...plan.goals.map((g) => g.visual)]).toEqual(['social', 'map', undefined, undefined]);
  });
});
