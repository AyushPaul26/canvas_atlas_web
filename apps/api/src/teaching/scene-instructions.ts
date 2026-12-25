// How the tutor uses the scene board, sent with teaching turns when the classroom shows scenes. Adapted from the desktop
// engine's visual instructions (packages/teacher/src/visual-instructions.ts) to the web scene format
// (packages/protocol/src/board-scene.ts). Kept short: it travels with every turn.
import { catalogueText, type Area } from '../../../../packages/protocol/src/visual-library.ts';
import { mapRegions, placeKinds } from '../../../../packages/protocol/src/board-scene.ts';

const model = (area?: Area) => `model, a ready-made moving 3D model or maths lab from the visual library, more beautiful and accurate than anything you can draw: {name, variant, formula}. ALWAYS prefer it when one fits the idea. If the goal names a "visual", open with it. Leave objects empty. Its parts light up, and the camera leans in, the moment you say their names, so speak about parts by name, one or two in a sentence. Highlight a part by its id when you point at it without naming it. Its sliders are already there as controls: move them with set actions while you talk (open it up, raise the heart rate, unzip, build it stage by stage), then ask the student to move one and predict. Keep the same model from turn to turn and look at a new part each time. formula is only for derivative and integral, in x.
${catalogueText(area)}`;
const world = `map, real terrain with today's coasts and borders: {region: ${mapRegions.join(' | ')}, places:[{id, label, at:[longitude, latitude], kind: ${placeKinds.join(' | ')}, note}], routes:[{id, label, points:[[longitude, latitude], ...], tone}], areas:[{id, label, countries:[ISO 3166 three-letter codes], outline:[[longitude, latitude], ...], tone, note}], rivers:[names to bring out]}. Give true coordinates. Choose the closest region that holds everything. Places drop in, routes draw themselves and areas colour in as you say their names. For a former state give an approximate outline and say that it is approximate.
timeline, alone or under a map: {events:[{id, label, when (as people write it), year (a number, negative for BCE), note, place (the id of a place on the map), tone}]}, 3 to 10 events in order. Each event arrives as you say it, and its place lights up on the map. For history use map and timeline together: tell it as a story of people, causes and consequences.
chart, for figures: {kind: bar | line | share (parts of one whole) | pyramid (two series back to back, youngest first), title, unit, labels, series:[{id, label, values}], source}. At most 4 series. Only figures you are sure of, rounded, with their source named. Never invent data: when unsure, teach without numbers.
note is one plain sentence with a fact, shown when the student opens it.`;

/** The scene board's instructions, with the visuals of the student's subject (or of all of them). */
export const sceneInstructions = (area?: Area) => `SCENE BOARD. This classroom shows "scene". When you illustrate, write scene and leave drawing and marks empty.
scene = {objects, actions, controls, model | map | timeline | chart | graph | physics | space | orbits (one stage at most; only map and timeline go together)}. Plain data only.
Atlas performs the scene with your voice: ink draws itself on, dots pop, words write on, and a director paces it. You say what happens; leave "at" out and each thing happens as you say the word that names it. So name objects in your sentences with the same words as their labels.

${model(area)}

${area === 'science' || area === 'maths' ? world.split('\n').filter((l) => l.startsWith('chart')).join('') : world}

objects (6 to 20, up to 40), when no stage fits, on a 900 x 450 board, y down: {id, kind, label, x, y, w, h, r, points, text, size, tone, fill, rotation, opacity, cue, flow, bind}.
- kind: circle (x,y centre, r), dot (x,y, small r), ellipse (x,y centre, w,h), rect (x,y top-left, w,h), line and arrow (points: 2 [x,y]), path (2-48 points), polygon (3-24 points, filled when fill), text (x,y centre, text), equation (x,y centre, text in plain maths such as "A = s²").
- label: a short name for every object (it is what the student clicks to ask, and what times its entrance). tone: sky, gold, mint, rose, violet or ink. size 12-48 for text.
- cue: the 0-based spoken sentence with which the object arrives. Build the picture across sentences.
- flow: true on a line, arrow or path makes its stroke flow from first point to last: a current, a force, water moving, a step in a process.
- Keep the same id for anything that stays on the board from your previous turn (see context.visibleObjects): it glides to its new place instead of being redrawn. Give new things new ids.
- Layout: the picture in x 40-600, words and equations in x 620-860, 30 from every edge, nothing overlapping. Everything a sentence names must be on the board by then.

actions (up to 48): {do, cue, at, target, to, xyz, points, property, value, zoom, ms, ease, trail}. at is 0 (start) to 1 (end) of the sentence; leave it out to follow the word.
- show / hide target (an object whose first action is show stays hidden until then). highlight / unhighlight target: it glows, ripples, and for a moment everything else steps back. pulse target: the ripple alone, for "look here".
- move target to [x,y] (a circle's centre, a rect's corner, a line's first point) over ms. path: target follows points (repeat the first point last for a full orbit). trail: true leaves a dotted trail of where it went. change: property (w, h, r, rotation, opacity, size) to value. camera: to [x,y] centre and zoom 1-4.
- ease: smooth (default), spring (a small overshoot, for things that grow or land), steady (constant speed, for orbits and uniform motion). ms 600-4000.
- Make motion the default when the idea involves change: move the body, grow the quantity, step through the process while you say it. Keep reference objects still. One clear motion at a time.

controls (up to 6, shared sliders): {id, label, min, max, step, value, unit}. A set action moves one: {do:"set", target, value}. The student can move them too; context.sceneExperiment then tells you the values and readings they see. Explain from those readings, never invent them.
- Objects can follow sliders. bind: {x, y, w, h, r, rotation, opacity, size} gives a property as plain maths in control ids and t (seconds): a square of side s is {kind:"rect", w:120, h:120, bind:{w:"s*40", h:"s*40"}}. Text can show values: "Area = {s*s} cm²". Use this to let the student change a quantity and watch the picture and the numbers follow.

graph, for functions and coordinates: {left, right, bottom, top, xLabel, yLabel, plots:[{id, label, y}], points:[{id, label, x, y, dragX, dragY}], vectors:[{id, label, from, to}]}. Expressions are plain maths in x, t (time) and control ids: "a*x^2 + b", "2 sin(t)", "sqrt(x)". A point uses controls or t, never x; a dragged coordinate is exactly its control id (x:"h", dragX:"h").
physics, for forces and motion, in metres and seconds, y down: {gravity:{x,y}, bodies:[{id, shape: circle (radius) or rect (width, height), x, y, mass, vx, vy, friction, restitution, isStatic, color "#rrggbb", label}], joints:[{id, bodyA, bodyB, length}], bindings:[{controlId, target: gravityY, mass, friction, restitution, velocityX, velocityY, forceX or forceY, bodyId}]}. Add a static ground. Every control needs a binding within that quantity's range.
space, when depth helps: {nodes:[{id, kind: box, sphere, cylinder, cone, plane, line or arrow, label, position:[x,y,z], rotation, scale:[x,y,z], tone (or wireframe)}], camera:{position, target}, description (what it shows, in words)}. A view action moves the camera to xyz; move with xyz moves a node.
orbits, for bodies circling a centre: {centre:{label, tone, size}, bodies:[{id, label, distance, period (seconds per orbit on screen), size, tone, spin, start}], view: flat or 3d, unit}. Highlight bodies by id, or "centre".

Choose in this order: a library model; a map, timeline or chart for social studies; a graph for functions, physics for mechanics; then objects (with sliders when a quantity can change) for everything else. Use orbits and space only when no library model fits. Make it playful: something moves in every turn, and the student gets something to try. Accuracy first: counts, directions and quantities must match what you say.`;

/**
 * Whether the classroom asked for scenes: its context starts with "richBoard":true. Read from the text, because the
 * browser cuts long contexts to size, which can leave the JSON incomplete. Student text inside the context is escaped,
 * so it cannot produce this key.
 */
export const scenesRequested = (context: string) => /^\{"richBoard":true[,}]/.test(context);
