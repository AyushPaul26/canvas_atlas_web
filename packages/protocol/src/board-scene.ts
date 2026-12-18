// The live board's scene: objects the tutor draws and the timed actions that move, reveal and emphasise them while
// it speaks. Adapted from the desktop engine's validated entities and visual cues (`visuals.ts`, `core.ts`), in a
// compact form the model can write in one teaching turn. Everything is data: no code, markup or URLs.
import { z } from 'zod';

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
export const sceneTones = ['sky', 'gold', 'mint', 'ink', 'rose', 'violet'] as const;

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
 * show, hide, highlight, unhighlight · move to `to` · path along `points` · change `property` to `value` ·
 * camera to centre `to` at `zoom` · set experiment control `target` to `value`. `ms` is how long a motion takes.
 */
export const sceneActionSchema = z
  .object({
    do: z.enum(['show', 'hide', 'highlight', 'unhighlight', 'move', 'path', 'change', 'camera', 'set']),
    cue: z.number().int().min(0).max(3),
    at: z.number().finite().min(0).max(1).default(0),
    target: id.nullish(),
    to: point.nullish(),
    points: z.array(point).min(2).max(SCENE_LIMITS.points).nullish(),
    property: z.enum(sceneProperties).nullish(),
    value: z.number().finite().min(-100000).max(100000).nullish(),
    zoom: z.number().finite().min(0.5).max(4).nullish(),
    ms: ms.default(900),
  })
  .strict()
  .superRefine((a, c) => {
    const issue = (message: string) => c.addIssue({ code: 'custom', message: a.do + ': ' + message });
    if (a.do !== 'camera' && !a.target) issue('needs a target.');
    if (a.do === 'move' && !a.to) issue('needs to.');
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
    step: z.number().finite().positive().max(10000).default(1),
    value: z.number().finite().min(-100000).max(100000),
    unit: z.string().max(12).nullish(),
  })
  .strict()
  .refine((c) => c.min < c.max && c.value >= c.min && c.value <= c.max, 'A control needs min < max and a value in range.');
export type SceneControl = z.infer<typeof sceneControlSchema>;

export const boardSceneSchema = z
  .object({
    objects: z.array(sceneObjectSchema).max(SCENE_LIMITS.objects).default([]),
    actions: z.array(sceneActionSchema).max(SCENE_LIMITS.actions).default([]),
    controls: z.array(sceneControlSchema).max(SCENE_LIMITS.controls).default([]),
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
    for (const a of s.actions) {
      if (a.do === 'set' ? !controls.has(a.target ?? '') : a.target && !ids.has(a.target))
        c.addIssue({ code: 'custom', message: a.do + ' refers to an unknown ' + (a.do === 'set' ? 'control' : 'object') + ': ' + a.target });
    }
  });
export type BoardScene = z.infer<typeof boardSceneSchema>;
