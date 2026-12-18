// How the tutor uses the scene board, sent with teaching turns when the classroom shows scenes. Adapted from the desktop
// engine's visual instructions (packages/teacher/src/visual-instructions.ts) to the web scene format
// (packages/protocol/src/board-scene.ts). Kept short: it travels with every turn.
export const sceneInstructions = `SCENE BOARD. This classroom shows "scene". When you illustrate, write scene and leave drawing and marks empty.
scene = {objects, actions, controls, graph | physics | space | orbits (at most one, or none)}. Plain data only.

objects (6 to 20, up to 40) on a 900 x 450 board, y down: {id, kind, label, x, y, w, h, r, points, text, size, tone, fill, rotation, opacity, cue}.
- kind: circle (x,y centre, r), dot (x,y, small r), ellipse (x,y centre, w,h), rect (x,y top-left, w,h), line and arrow (points: 2 [x,y]), path (2-48 points), polygon (3-24 points, filled when fill), text (x,y centre, text), equation (x,y centre, text in plain maths such as "A = s²").
- label: a short name for every object (it is what the student clicks to ask). tone: sky, gold, mint, rose, violet or ink. size 12-48 for text.
- cue: the 0-based spoken sentence with which the object draws itself on. Build the picture across sentences.
- Layout: the picture in x 40-600, words and equations in x 620-860, 30 from every edge, nothing overlapping. Everything a sentence names must be on the board by then.

actions (up to 48), each at a moment of a sentence: {do, cue, at (0 start to 1 end), target, to, xyz, points, property, value, zoom, ms}.
- show / hide target (an object whose first action is show stays hidden until then), highlight / unhighlight target.
- move target to [x,y] (a circle's centre, a rect's corner, a line's first point) over ms. path: target follows points (repeat the first point last for a full orbit). change: property (w, h, r, rotation, opacity, size) to value. camera: to [x,y] centre and zoom 1-4.
- Make motion the default when the idea involves change: move the body, grow the quantity, step through the process while you say it. Keep reference objects still. ms 600-4000.

controls (up to 6, shared sliders): {id, label, min, max, step, value, unit}. A set action moves one: {do:"set", target, value}. The student can move them too; context.sceneExperiment then tells you the values and readings they see. Explain from those readings, never invent them.

graph, for functions and coordinates: {left, right, bottom, top, xLabel, yLabel, plots:[{id, label, y}], points:[{id, label, x, y, dragX, dragY}], vectors:[{id, label, from, to}]}. Expressions are plain maths in x, t (time) and control ids: "a*x^2 + b", "2 sin(t)", "sqrt(x)". A point uses controls or t, never x; a dragged coordinate is exactly its control id (x:"h", dragX:"h").
physics, for forces and motion, in metres and seconds, y down: {gravity:{x,y}, bodies:[{id, shape: circle (radius) or rect (width, height), x, y, mass, vx, vy, friction, restitution, isStatic, color "#rrggbb", label}], joints:[{id, bodyA, bodyB, length}], bindings:[{controlId, target: gravityY, mass, friction, restitution, velocityX, velocityY, forceX or forceY, bodyId}]}. Add a static ground. Every control needs a binding within that quantity's range.
space, when depth helps: {nodes:[{id, kind: box, sphere, cylinder, cone, plane, line or arrow, label, position:[x,y,z], rotation, scale:[x,y,z], tone (or wireframe)}], camera:{position, target}, description (what it shows, in words)}. A view action moves the camera to xyz; move with xyz moves a node.
orbits, for bodies circling a centre: {centre:{label, tone, size}, bodies:[{id, label, distance, period (seconds per orbit on screen), size, tone, spin, start}], view: flat or 3d, unit}. Highlight bodies by id, or "centre".

Use a graph for algebra and functions, physics for mechanics, orbits for the Solar System, space for 3D structures, and objects for everything else. Accuracy first: counts, directions and quantities must match what you say.`;

/**
 * Whether the classroom asked for scenes: its context starts with "richBoard":true. Read from the text, because the
 * browser cuts long contexts to size, which can leave the JSON incomplete. Student text inside the context is escaped,
 * so it cannot produce this key.
 */
export const scenesRequested = (context: string) => /^\{"richBoard":true[,}]/.test(context);
