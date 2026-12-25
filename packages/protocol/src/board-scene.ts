// The live board's scene: objects the tutor draws and the timed actions that move, reveal and emphasise them while
// it speaks. Adapted from the desktop engine's validated entities and visual cues (`visuals.ts`, `core.ts`), in a
// compact form the model can write in one teaching turn. Everything is data: no code, markup or URLs.
import { z } from 'zod';
import { mathModelSchema, validateMathBindings, type MathModel } from './math-model.ts';
import { PLACEHOLDER, readExpression } from './expression.ts';
import { modelControls, visualModel, visualNames } from './visual-library.ts';

export const SCENE_LIMITS = Object.freeze({ objects: 40, actions: 48, points: 48, controls: 6 });
/** The logical board: 900 × 450, the same as today's sketches. Motion may leave it a little. */
export const BOARD = Object.freeze({ width: 900, height: 450 });

const id = z
  .string()
  .regex(/^[a-z][a-z0-9-]{0,35}$/)
  .refine((s) => s !== 'constructor' && s !== 'prototype', 'Reserved ID');
const x = z.number().finite().min(-200).max(1100);
const y = z.number().finite().min(-200).max(650);
const point = z.tuple([x, y]);
const ms = z.number().int().min(0).max(20000);
const space = z.number().finite().min(-1000).max(1000);
export const sceneTones = ['sky', 'gold', 'mint', 'ink', 'rose', 'violet'] as const;
/** A short expression in plain maths, using the scene's control IDs and t. Checked when the scene is validated. */
const bound = z.string().trim().min(1).max(80);
export const boundProperties = ['x', 'y', 'w', 'h', 'r', 'rotation', 'opacity', 'size'] as const;
export const sceneEases = ['smooth', 'spring', 'steady'] as const;

/**
 * One board object. Circles, dots, ellipses, text and equations are placed by their centre (x, y); a rect by its
 * top-left corner. Lines, arrows, paths and polygons use board points, and x, y shift the whole shape (normally 0).
 */
export const sceneObjectSchema = z
  .object({
    id,
    kind: z.enum(['line', 'arrow', 'rect', 'circle', 'ellipse', 'dot', 'path', 'polygon', 'text', 'equation']),
    label: z.string().trim().min(1).max(64),
    x: x.default(0),
    y: y.default(0),
    w: z.number().finite().min(1).max(900).nullish(),
    h: z.number().finite().min(1).max(450).nullish(),
    r: z.number().finite().min(1).max(225).nullish(),
    points: z.array(point).max(SCENE_LIMITS.points).nullish(),
    /** The words of a text object, or a short equation in plain maths ("y = x² - 4", "√36 = 6"). */
    text: z.string().trim().min(1).max(120).nullish(),
    size: z.number().finite().min(12).max(48).nullish(),
    tone: z.enum(sceneTones).default('sky'),
    fill: z.boolean().default(false),
    rotation: z.number().finite().min(-360).max(360).nullish(),
    opacity: z.number().finite().min(0).max(1).nullish(),
    /** The spoken sentence (0-based) with which the object draws itself on. */
    cue: z.number().int().min(0).max(3).default(0),
    /** A line, arrow or path whose stroke flows from its first point to its last: a current, a force, a process. */
    flow: z.boolean().nullish(),
    /**
     * Properties that follow the scene's sliders (and time t, in seconds), as plain maths: {w: "side*40"}.
     * The object then responds as the student or the tutor moves a slider.
     */
    bind: z
      .object({
        x: bound.nullish(),
        y: bound.nullish(),
        w: bound.nullish(),
        h: bound.nullish(),
        r: bound.nullish(),
        rotation: bound.nullish(),
        opacity: bound.nullish(),
        size: bound.nullish(),
      })
      .strict()
      .nullish(),
  })
  .strict()
  .superRefine((o, c) => {
    const n = o.points?.length ?? 0;
    const issue = (message: string) => c.addIssue({ code: 'custom', message: o.id + ': ' + message });
    if ((o.kind === 'line' || o.kind === 'arrow') && n !== 2) issue('a line or arrow needs two points.');
    if (o.kind === 'path' && n < 2) issue('a path needs at least two points.');
    if (o.kind === 'polygon' && n < 3) issue('a polygon needs at least three points.');
    if (o.kind === 'rect' && (!o.w || !o.h)) issue('a rect needs w and h.');
    if (o.kind === 'ellipse' && (!o.w || !o.h)) issue('an ellipse needs w and h.');
    if (o.kind === 'circle' && !o.r) issue('a circle needs r.');
    if ((o.kind === 'text' || o.kind === 'equation') && !o.text) issue('text and equations need text.');
  });
export type SceneObject = z.infer<typeof sceneObjectSchema>;

/** A property a `change` action can animate. */
export const sceneProperties = ['w', 'h', 'r', 'rotation', 'opacity', 'size'] as const;
export type SceneProperty = (typeof sceneProperties)[number];

/**
 * One timed action, at `at` (0 start to 1 end) of spoken sentence `cue`:
 * show, hide, highlight, unhighlight, pulse (a ripple of attention) · move to `to` · path along `points` · change `property` to `value` ·
 * camera to centre `to` at `zoom` · set experiment control `target` to `value` · view: move the 3D camera to `xyz`.
 * `ms` is how long a motion takes. Targets may be board objects, 3D shapes or orbiting bodies.
 */
export const sceneActionSchema = z
  .object({
    do: z.enum(['show', 'hide', 'highlight', 'unhighlight', 'pulse', 'move', 'path', 'change', 'camera', 'set', 'view']),
    cue: z.number().int().min(0).max(3),
    /** Where in the sentence (0 start to 1 end). Left out, the director times it to the word that names the target. */
    at: z.number().finite().min(0).max(1).nullish(),
    target: id.nullish(),
    to: point.nullish(),
    /** A 3D position: where `move` takes a 3D shape, or where `view` puts the 3D camera. */
    xyz: z.tuple([space, space, space]).nullish(),
    points: z.array(point).min(2).max(SCENE_LIMITS.points).nullish(),
    property: z.enum(sceneProperties).nullish(),
    value: z.number().finite().min(-100000).max(100000).nullish(),
    zoom: z.number().finite().min(0.5).max(4).nullish(),
    ms: ms.default(900),
    /** How a motion moves: smooth (ease in and out), spring (a small overshoot), steady (constant speed). */
    ease: z.enum(sceneEases).nullish(),
    /** A move or path leaves a dotted trail of where the object has been. */
    trail: z.boolean().nullish(),
  })
  .strict()
  .superRefine((a, c) => {
    const issue = (message: string) => c.addIssue({ code: 'custom', message: a.do + ': ' + message });
    if (a.do !== 'camera' && a.do !== 'view' && !a.target) issue('needs a target.');
    if (a.do === 'move' && !a.to && !a.xyz) issue('needs to (or xyz for a 3D shape).');
    if (a.do === 'view' && !a.xyz) issue('needs xyz, the camera position.');
    if (a.do === 'path' && !a.points) issue('needs points.');
    if (a.do === 'change' && (!a.property || a.value == null)) issue('needs a property and a value.');
    if (a.do === 'camera' && !a.to && a.zoom == null) issue('needs to or zoom.');
    if (a.do === 'set' && a.value == null) issue('needs a value.');
  });
export type SceneAction = z.infer<typeof sceneActionSchema>;

/** A slider the student and the tutor share. `set` actions and the student both move it. */
export const sceneControlSchema = z
  .object({
    id,
    label: z.string().trim().min(1).max(48),
    min: z.number().finite().min(-100000).max(100000),
    max: z.number().finite().min(-100000).max(100000),
    step: z.number().finite().positive().max(10000).nullish(),
    value: z.number().finite().min(-100000).max(100000),
    unit: z.string().max(12).nullish(),
  })
  .strict()
  .refine((c) => c.min < c.max && c.value >= c.min && c.value <= c.max, 'A control needs min < max and a value in range.');
export type SceneControl = z.infer<typeof sceneControlSchema>;

/**
 * A graph the student can explore: functions of x (and time t), points that may be dragged through controls, and
 * vectors between points. Expressions are plain maths using x, t and the scene's control IDs ("a*x^2 - c").
 * Run by the desktop maths engine (`createMathModelSession`) and drawn with JSXGraph.
 */
const expression = z.string().trim().min(1).max(160);
const finite = z.number().finite().min(-1_000_000).max(1_000_000);
export const sceneGraphSchema = z
  .object({
    left: finite,
    right: finite,
    bottom: finite,
    top: finite,
    xLabel: z.string().max(40).nullish(),
    yLabel: z.string().max(40).nullish(),
    plots: z
      .array(
        z
          .object({ id, label: z.string().max(60).nullish(), y: expression, from: finite.nullish(), to: finite.nullish() })
          .strict(),
      )
      .max(6)
      .default([]),
    points: z
      .array(
        z
          .object({
            id,
            label: z.string().max(60).nullish(),
            x: expression,
            y: expression,
            /** Controls a drag sets; the dragged coordinate must be exactly that control's name. */
            dragX: id.nullish(),
            dragY: id.nullish(),
          })
          .strict(),
      )
      .max(8)
      .default([]),
    vectors: z
      .array(z.object({ id, label: z.string().max(60).nullish(), from: id, to: id }).strict())
      .max(6)
      .default([]),
  })
  .strict();
export type SceneGraph = z.infer<typeof sceneGraphSchema>;

// The desktop physics model (physics-model.ts), restated here so the server can validate it without the desktop
// contracts. Bodies are in metres; y grows downward; gravity is in m/s².
const bodyId = z.string().min(1).max(80).regex(/^[A-Za-z][\w.-]*$/);
const metres = z.number().finite().min(-100).max(100);
const size = z.number().finite().min(0.01).max(50);
export const physicsTargets = {
  gravityX: [-50, 50],
  gravityY: [-50, 50],
  mass: [0.01, 1000],
  friction: [0, 1],
  restitution: [0, 1],
  velocityX: [-100, 100],
  velocityY: [-100, 100],
  forceX: [-1000, 1000],
  forceY: [-1000, 1000],
} as const;
export const scenePhysicsSchema = z
  .object({
    pixelsPerMeter: z.number().finite().min(10).max(300).default(80),
    gravity: z
      .object({ x: z.number().finite().min(-50).max(50), y: z.number().finite().min(-50).max(50) })
      .strict()
      .default({ x: 0, y: 9.81 }),
    bodies: z
      .array(
        z
          .object({
            id: bodyId,
            shape: z.enum(['circle', 'rect']),
            x: metres,
            y: metres,
            radius: size.optional(),
            width: size.optional(),
            height: size.optional(),
            mass: z.number().finite().min(0.01).max(1000).default(1),
            vx: z.number().finite().min(-100).max(100).default(0),
            vy: z.number().finite().min(-100).max(100).default(0),
            angle: z.number().finite().min(-Math.PI * 2).max(Math.PI * 2).default(0),
            angularVelocity: z.number().finite().min(-100).max(100).default(0),
            friction: z.number().finite().min(0).max(1).default(0.1),
            frictionAir: z.number().finite().min(0).max(1).default(0),
            restitution: z.number().finite().min(0).max(1).default(0.5),
            isStatic: z.boolean().default(false),
            color: z.string().regex(/^#[\da-fA-F]{6}$/).default('#7775E7'),
            label: z.string().max(80).optional(),
          })
          .strict()
          .refine(
            (b) => (b.shape === 'circle' ? !!b.radius && !b.width && !b.height : !!b.width && !!b.height && !b.radius),
            'A circle needs only its radius; a rect needs only width and height.',
          ),
      )
      .min(1)
      .max(32),
    joints: z
      .array(
        z
          .object({
            id: bodyId,
            bodyA: bodyId,
            bodyB: bodyId.optional(),
            pointA: z.object({ x: metres, y: metres }).strict().optional(),
            pointB: z.object({ x: metres, y: metres }).strict().optional(),
            length: z.number().finite().min(0).max(200).optional(),
            stiffness: z.number().finite().min(0).max(1).default(1),
            damping: z.number().finite().min(0).max(1).default(0),
          })
          .strict(),
      )
      .max(32)
      .default([]),
    bindings: z
      .array(
        z
          .object({
            controlId: z.string().min(1).max(160).regex(/^[\w:.-]+$/),
            target: z.enum(Object.keys(physicsTargets) as [keyof typeof physicsTargets, ...(keyof typeof physicsTargets)[]]),
            bodyId: bodyId.optional(),
          })
          .strict(),
      )
      .max(32)
      .default([]),
  })
  .strict();
export type ScenePhysics = z.infer<typeof scenePhysicsSchema>;

/** A slider's step: as written, or a round hundredth of its range (0.2 for 0 to 20). */
export function stepOf(c: Pick<SceneControl, 'min' | 'max' | 'step'>) {
  if (c.step) return c.step;
  const raw = (c.max - c.min) / 100,
    power = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].find((m) => m * power >= raw)! * power;
}
/** Whether a value sits on the slider's steps; a range input would move it to the nearest one otherwise. */
export const onStep = (c: Pick<SceneControl, 'min' | 'max' | 'step'>, value: number) => {
  const n = (value - c.min) / stepOf(c);
  return Math.abs(n - Math.round(n)) < 1e-6;
};

/** The scene's sliders as the desktop engine's controls. */
export const engineControls = (controls: SceneControl[]) =>
  controls.map((c) => ({
    id: c.id,
    label: c.label,
    type: 'slider' as const,
    value: c.value,
    min: c.min,
    max: c.max,
    // The engine rounds inputs to its step: a value off the steps keeps exact input instead.
    ...(onStep(c, c.value) ? { step: stepOf(c) } : {}),
    ...(c.unit ? { unit: c.unit } : {}),
  }));

/** The desktop maths model for a scene graph. Throws with a readable reason when it cannot be built. */
export function graphModel(graph: SceneGraph, controls: SceneControl[]): MathModel {
  const names = new Set(controls.map((c) => c.id));
  const model = mathModelSchema.parse({
    version: 1,
    kind: 'math',
    bounds: { left: graph.left, right: graph.right, bottom: graph.bottom, top: graph.top },
    axes: {
      ...(graph.xLabel ? { xLabel: graph.xLabel } : {}),
      ...(graph.yLabel ? { yLabel: graph.yLabel } : {}),
    },
    plots: graph.plots.map((p) => ({
      id: p.id,
      ...(p.label ? { label: p.label } : {}),
      expression: readExpression(p.y, names),
      domain: { min: p.from ?? graph.left, max: p.to ?? graph.right },
      samples: 200,
    })),
    points: graph.points.map((p) => ({
      id: p.id,
      ...(p.label ? { label: p.label } : {}),
      x: readExpression(p.x, names, true),
      y: readExpression(p.y, names, true),
      ...(p.dragX || p.dragY
        ? { drag: { ...(p.dragX ? { xControl: p.dragX } : {}), ...(p.dragY ? { yControl: p.dragY } : {}) } }
        : {}),
    })),
    vectors: graph.vectors.map((v) => ({ id: v.id, ...(v.label ? { label: v.label } : {}), from: v.from, to: v.to })),
  });
  validateMathBindings(model, engineControls(controls));
  return model;
}

/** Every physics control must be a slider within the physical range of what it sets (as the desktop requires). */
export function checkPhysics(physics: ScenePhysics, controls: SceneControl[]) {
  const bodies = new Map(physics.bodies.map((b) => [b.id, b]));
  if (bodies.size !== physics.bodies.length) throw Error('Physics bodies need unique IDs.');
  for (const j of physics.joints)
    if (!bodies.has(j.bodyA) || (j.bodyB && !bodies.has(j.bodyB)) || j.bodyA === j.bodyB)
      throw Error('A joint must connect two different bodies.');
  const used = new Set<string>();
  for (const b of physics.bindings) {
    const control = controls.find((c) => c.id === b.controlId);
    if (!control) throw Error('A physics binding uses an unknown control: ' + b.controlId);
    const [min, max] = physicsTargets[b.target];
    if (control.min < min || control.max > max)
      throw Error(b.controlId + ' must stay between ' + min + ' and ' + max + ' for ' + b.target + '.');
    const gravity = b.target === 'gravityX' || b.target === 'gravityY';
    if (gravity ? b.bodyId !== undefined : !b.bodyId || !bodies.has(b.bodyId) || bodies.get(b.bodyId)!.isStatic)
      throw Error('A physics binding needs a moving body (or none, for gravity).');
    if (used.has(b.target + ':' + (b.bodyId ?? ''))) throw Error('Two controls set the same physics value.');
    used.add(b.target + ':' + (b.bodyId ?? ''));
  }
  const bound = new Set(physics.bindings.map((b) => b.controlId));
  if (controls.some((c) => !bound.has(c.id))) throw Error('Every control in a physics scene must set a physics value.');
}

/** A 3D scene of simple shapes (the desktop spatial scene, primitives only). Rotate and zoom are the student's. */
const xyz = z.tuple([space, space, space]);
export const spaceShapes = ['box', 'sphere', 'cylinder', 'cone', 'plane', 'line', 'arrow'] as const;
export const sceneSpaceSchema = z
  .object({
    nodes: z
      .array(
        z
          .object({
            id,
            kind: z.enum(spaceShapes),
            label: z.string().trim().max(48).nullish(),
            position: xyz,
            /** Radians about x, y and z. */
            rotation: xyz.nullish(),
            scale: z.tuple([z.number().positive().max(500), z.number().positive().max(500), z.number().positive().max(500)]).nullish(),
            tone: z.enum([...sceneTones, 'wireframe']).default('sky'),
            segments: z.number().int().min(3).max(64).nullish(),
          })
          .strict(),
      )
      .min(1)
      .max(64),
    camera: z.object({ position: xyz, target: xyz }).strict(),
    /** What the scene shows, in words: read aloud by screen readers and shown when 3D is unavailable. */
    description: z.string().trim().min(1).max(400),
  })
  .strict();
export type SceneSpace = z.infer<typeof sceneSpaceSchema>;

/**
 * Bodies orbiting a centre, from one model shown flat (from above) or in 3D. Distances are relative (the furthest
 * fits the view); a period is the seconds one orbit takes on screen; a spin is the seconds one turn takes.
 */
export const sceneOrbitsSchema = z
  .object({
    centre: z
      .object({ label: z.string().trim().min(1).max(40), tone: z.enum(sceneTones).default('gold'), size: z.number().min(0.1).max(3).default(1) })
      .strict(),
    bodies: z
      .array(
        z
          .object({
            id,
            label: z.string().trim().min(1).max(40),
            distance: z.number().min(0.3).max(30),
            period: z.number().min(1).max(600),
            size: z.number().min(0.05).max(2).default(0.3),
            tone: z.enum(sceneTones).default('sky'),
            spin: z.number().min(0.2).max(600).nullish(),
            /** Where it starts, in degrees around the centre. */
            start: z.number().min(0).max(360).default(0),
          })
          .strict(),
      )
      .min(1)
      .max(8),
    view: z.enum(['flat', '3d']).default('flat'),
    /** What one on-screen orbit of each body stands for, in words ("one year"). */
    unit: z.string().max(24).nullish(),
  })
  .strict();
export type SceneOrbits = z.infer<typeof sceneOrbitsSchema>;

/** A ready-made visual from the library (visual-library.ts), directed by its part and slider names. */
export const sceneModelSchema = z
  .object({
    name: z.enum(visualNames),
    /** Which kind, for models that have several ("plant" for a cell). */
    variant: z.string().max(40).nullish(),
    /** The function of x to draw, for the derivative and integral ("x^2 / 2"). */
    formula: z.string().trim().min(1).max(80).nullish(),
  })
  .strict();
export type SceneModel = z.infer<typeof sceneModelSchema>;

const lonLat = z.tuple([z.number().finite().min(-180).max(180), z.number().finite().min(-85).max(85)]);
export const mapRegions = [
  'world',
  'india',
  'south-asia',
  'asia',
  'middle-east',
  'europe',
  'mediterranean',
  'africa',
  'north-america',
  'south-america',
  'oceania',
] as const;
export const placeKinds = ['city', 'capital', 'port', 'battle', 'monument', 'event', 'nature'] as const;
/** A relief map: places, routes that light up and tinted areas. Longitude first, in degrees. */
export const sceneMapSchema = z
  .object({
    region: z.enum(mapRegions),
    places: z
      .array(
        z
          .object({
            id,
            label: z.string().trim().min(1).max(40),
            at: lonLat,
            kind: z.enum(placeKinds).nullish(),
            /** What happened or matters here, shown when the student opens it. */
            note: z.string().trim().min(1).max(220).nullish(),
          })
          .strict(),
      )
      .max(16)
      .default([]),
    routes: z
      .array(
        z
          .object({
            id,
            label: z.string().trim().min(1).max(48),
            points: z.array(lonLat).min(2).max(24),
            tone: z.enum(sceneTones).default('gold'),
          })
          .strict(),
      )
      .max(8)
      .default([]),
    /** Tinted land: today's countries by their three-letter ISO code, or a rough outline for an old state. */
    areas: z
      .array(
        z
          .object({
            id,
            label: z.string().trim().min(1).max(48),
            countries: z.array(z.string().regex(/^[A-Z]{3}$/)).max(60).nullish(),
            outline: z.array(lonLat).max(40).nullish(),
            tone: z.enum(sceneTones).default('sky'),
            note: z.string().trim().min(1).max(220).nullish(),
          })
          .strict()
          .refine((a) => !!a.countries?.length || (a.outline?.length ?? 0) >= 3, 'An area needs countries or an outline.'),
      )
      .max(8)
      .default([]),
    /** Rivers to bring out, by name ("Ganges", "Nile"). */
    rivers: z.array(z.string().trim().min(1).max(40)).max(8).nullish(),
  })
  .strict();
export type SceneMap = z.infer<typeof sceneMapSchema>;

/** Events in order. It may stand under a map, where an event names the place it happened. */
export const sceneTimelineSchema = z
  .object({
    events: z
      .array(
        z
          .object({
            id,
            label: z.string().trim().min(1).max(60),
            /** The date as people write it ("15 August 1947", "c. 2500 BCE"). */
            when: z.string().trim().min(1).max(28),
            /** The same date as a number, negative before the common era, for its place on the line. */
            year: z.number().finite().min(-14e9).max(3000),
            note: z.string().trim().min(1).max(220).nullish(),
            place: id.nullish(),
            tone: z.enum(sceneTones).nullish(),
          })
          .strict(),
      )
      .min(2)
      .max(14),
  })
  .strict();
export type SceneTimeline = z.infer<typeof sceneTimelineSchema>;

/** Figures compared: bars, a line over time, shares of a whole, or two mirrored sides (a population pyramid). */
export const sceneChartSchema = z
  .object({
    kind: z.enum(['bar', 'line', 'share', 'pyramid']),
    title: z.string().trim().min(1).max(90),
    unit: z.string().trim().max(24).nullish(),
    labels: z.array(z.string().trim().min(1).max(28)).min(2).max(14),
    series: z
      .array(
        z
          .object({
            id,
            label: z.string().trim().min(1).max(40),
            values: z.array(z.number().finite().min(-1e15).max(1e15)).min(2).max(14),
            tone: z.enum(sceneTones).nullish(),
          })
          .strict(),
      )
      .min(1)
      .max(4),
    /** Where the figures come from, and their year. */
    source: z.string().trim().min(1).max(120).nullish(),
  })
  .strict()
  .superRefine((chart, c) => {
    const issue = (message: string) => c.addIssue({ code: 'custom', message });
    if (chart.series.some((s) => s.values.length !== chart.labels.length)) issue('Every series needs one value for each label.');
    if ((chart.kind === 'share' || chart.kind === 'pyramid') && chart.series.some((s) => s.values.some((v) => v < 0)))
      issue('Shares cannot be negative.');
    if (chart.kind === 'share' && chart.series[0].values.every((v) => v === 0)) issue('A share chart needs a value.');
    if (chart.kind === 'pyramid' && chart.series.length !== 2) issue('A pyramid compares exactly two series.');
  });
export type SceneChart = z.infer<typeof sceneChartSchema>;

/** The sliders of a scene with a library model: the model's own, starting where the tutor set them. */
export function controlsOfModel(model: SceneModel, given: readonly Partial<SceneControl>[] = []): SceneControl[] {
  return modelControls(model.name, model.variant).map((c) => {
    const wanted = given.find((g) => g.id === c.id)?.value;
    const value = typeof wanted === 'number' && Number.isFinite(wanted) ? Math.max(c.min, Math.min(c.max, wanted)) : c.value;
    return { ...c, value };
  });
}

/** Something on the stage (not a board object) that can be shown, hidden, highlighted and asked about by name. */
export type StageTarget = {
  id: string;
  label: string;
  /** Other words for it. */
  say?: string[];
  /** It arrives when the voice first names it (a place, a route, an event) instead of being there from the start. */
  arrives: boolean;
};
export function stageTargets(s: Partial<BoardScene>): StageTarget[] {
  return [
    ...(s.space?.nodes ?? []).map((n) => ({ id: n.id, label: n.label ?? n.id, arrives: false })),
    ...(s.orbits?.bodies ?? []).map((b) => ({ id: b.id, label: b.label, arrives: false })),
    ...(s.orbits ? [{ id: 'centre', label: s.orbits.centre.label, arrives: false }] : []),
    ...(visualModel(s.model?.name)?.parts ?? []).map((p) => ({ id: p.id, label: p.label, say: p.say, arrives: false })),
    ...(s.map?.areas ?? []).map((a) => ({ id: a.id, label: a.label, arrives: true })),
    ...(s.map?.places ?? []).map((p) => ({ id: p.id, label: p.label, arrives: true })),
    ...(s.map?.routes ?? []).map((r) => ({ id: r.id, label: r.label, arrives: true })),
    ...(s.timeline?.events ?? []).map((e) => ({ id: e.id, label: e.label, say: [e.when], arrives: true })),
    ...(s.chart?.series ?? []).map((x) => ({ id: x.id, label: x.label, arrives: false })),
  ];
}
/** The parts of a scene that take the board as a stage. */
export const stageKeys = ['graph', 'physics', 'space', 'orbits', 'model', 'map', 'timeline', 'chart'] as const;
export const hasStage = (s: Partial<Record<(typeof stageKeys)[number], unknown>> | undefined) => !!s && stageKeys.some((k) => !!s[k]);
/** Whether there is anything to look at in a scene. */
export const drawable = (s: Partial<BoardScene> | undefined) => !!s && (!!s.objects?.length || hasStage(s));

/**
 * Checks everything an object reads from the sliders: its bound properties and the `{expression}` parts of its text.
 * Throws with a readable reason. A point's x is not available; time t is.
 */
export function checkReferences(o: Pick<SceneObject, 'id' | 'bind' | 'text'>, names: ReadonlySet<string>) {
  for (const [property, source] of Object.entries(o.bind ?? {}))
    if (source != null) {
      try {
        readExpression(source, names, true);
      } catch (e) {
        throw Error(o.id + '.' + property + ': ' + (e as Error).message, { cause: e });
      }
    }
  for (const [, source] of (o.text ?? '').matchAll(PLACEHOLDER)) {
    try {
      readExpression(source, names, true);
    } catch (e) {
      throw Error(o.id + ' text: ' + (e as Error).message, { cause: e });
    }
  }
}
/** Whether an object reads any slider or time. */
export const reads = (o: Pick<SceneObject, 'bind' | 'text'>) =>
  Object.values(o.bind ?? {}).some((v) => v != null) || !!(o.text ?? '').match(PLACEHOLDER);

export const boardSceneSchema = z
  .object({
    objects: z.array(sceneObjectSchema).max(SCENE_LIMITS.objects).default([]),
    actions: z.array(sceneActionSchema).max(SCENE_LIMITS.actions).default([]),
    controls: z.array(sceneControlSchema).max(SCENE_LIMITS.controls).default([]),
    /** An explorable graph, run by the maths engine. */
    graph: sceneGraphSchema.nullish(),
    /** A mechanics experiment, run by the physics engine. */
    physics: scenePhysicsSchema.nullish(),
    /** A 3D scene of simple shapes. */
    space: sceneSpaceSchema.nullish(),
    /** Bodies orbiting a centre, flat or in 3D. */
    orbits: sceneOrbitsSchema.nullish(),
    /** A ready-made visual from the library, with its own sliders. */
    model: sceneModelSchema.nullish(),
    /** A relief map. It may have a timeline under it. */
    map: sceneMapSchema.nullish(),
    /** Events in order, alone or under a map. */
    timeline: sceneTimelineSchema.nullish(),
    /** Figures compared. */
    chart: sceneChartSchema.nullish(),
  })
  .strict()
  .superRefine((s, c) => {
    const ids = new Set<string>();
    for (const o of s.objects) {
      if (ids.has(o.id)) c.addIssue({ code: 'custom', message: 'Object IDs must be unique: ' + o.id });
      ids.add(o.id);
    }
    const controls = new Set(s.controls.map((k) => k.id));
    if (controls.size !== s.controls.length) c.addIssue({ code: 'custom', message: 'Control IDs must be unique.' });
    // A target may be a board object or anything named on the stage: a 3D shape, a body, a model's part, a place.
    for (const t of stageTargets(s)) {
      if (ids.has(t.id)) c.addIssue({ code: 'custom', message: 'IDs must be unique across the scene: ' + t.id });
      ids.add(t.id);
    }
    const solid = new Set(s.space?.nodes.map((n) => n.id));
    for (const a of s.actions) {
      if (a.do === 'set' ? !controls.has(a.target ?? '') : a.target && !ids.has(a.target))
        c.addIssue({ code: 'custom', message: a.do + ' refers to an unknown ' + (a.do === 'set' ? 'control' : 'object') + ': ' + a.target });
      if (a.do === 'move' && a.target && solid.has(a.target) !== !!a.xyz)
        c.addIssue({ code: 'custom', message: 'move: a 3D shape moves to xyz; a board object moves to to.' });
      if (a.do === 'view' && !s.space && !s.orbits) c.addIssue({ code: 'custom', message: 'view needs a 3D scene.' });
    }
    if ([s.graph, s.physics, s.space, s.orbits, s.model, s.map ?? s.timeline, s.chart].filter(Boolean).length > 1)
      c.addIssue({ code: 'custom', message: 'A scene has at most one stage (graph, physics, space, orbits, model, map or chart); only a timeline may stand under a map.' });
    const places = new Set(s.map?.places.map((p) => p.id));
    for (const e of s.timeline?.events ?? [])
      if (e.place && !places.has(e.place)) c.addIssue({ code: 'custom', message: e.id + ' names an unknown place: ' + e.place });
    try {
      if (s.model?.formula) readExpression(s.model.formula, new Set());
      for (const o of s.objects) checkReferences(o, controls);
      if (s.graph) graphModel(s.graph, s.controls);
      if (s.physics) checkPhysics(s.physics, s.controls);
    } catch (e) {
      c.addIssue({ code: 'custom', message: e instanceof z.ZodError ? 'Invalid graph: ' + e.issues[0]?.message : (e as Error).message });
    }
  });
export type BoardScene = z.infer<typeof boardSceneSchema>;
/** A scene as it may be written, before defaults are filled in. */
export type BoardSceneInput = z.input<typeof boardSceneSchema>;
