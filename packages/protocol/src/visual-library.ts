// The visual library: ready-made, accurate, moving visuals that the tutor directs by name instead of drawing from
// scratch. This file is the catalogue only (names, parts, sliders, facts). It is shared by the scene's checks, the
// tutor's instructions, the roadmap and the screens; the pictures themselves are built in
// apps/web/src/classroom/visuals. Everything the tutor may name is listed here, so nothing on screen can be invented.

export const areas = ['science', 'maths', 'social'] as const;
export type Area = (typeof areas)[number];
export const areaNames: Record<Area, string> = { science: 'Science', maths: 'Mathematics', social: 'Social studies' };

export type VisualPart = {
  id: string;
  label: string;
  /** One plain fact, shown when the student clicks the part. */
  note: string;
  /** Other words for it that light it up when spoken. */
  say?: string[];
};
export type VisualControl = {
  id: string;
  label: string;
  min: number;
  max: number;
  value: number;
  step: number;
  unit?: string;
  /** Only for these variants. */
  only?: string[];
};
export type VisualModel = {
  name: string;
  area: Area;
  title: string;
  /** One line: what it shows and does. */
  about: string;
  /** Topics it suits, matched against the student's words and a lesson goal. */
  words: RegExp;
  dimension: '3d' | '2d';
  parts: VisualPart[];
  controls: VisualControl[];
  variants?: { id: string; label: string }[];
};

const inside: VisualControl = { id: 'inside', label: 'Look inside', min: 0, max: 1, value: 0, step: 0.01 };
const explode: VisualControl = { id: 'explode', label: 'Pull apart', min: 0, max: 1, value: 0, step: 0.01 };

const library = [
  // ——— Science: the body ———
  {
    name: 'heart',
    area: 'science',
    title: 'The beating heart',
    about: 'A real anatomical heart that beats, opens up and shows blood moving through its four chambers.',
    words: /\bhearts?\b|\bcardiac\b|\bblood (?:circulation|flow)\b|\bcirculatory\b|\bventricles?\b|\batri(?:um|a)\b|\bpulse\b/i,
    dimension: '3d',
    parts: [
      { id: 'right-atrium', label: 'Right atrium', note: 'Receives oxygen-poor blood returning from the body.' },
      { id: 'right-ventricle', label: 'Right ventricle', note: 'Pumps oxygen-poor blood to the lungs.' },
      { id: 'left-atrium', label: 'Left atrium', note: 'Receives oxygen-rich blood returning from the lungs.' },
      { id: 'left-ventricle', label: 'Left ventricle', note: 'Has the thickest wall: it pumps blood around the whole body.' },
      { id: 'septum', label: 'Septum', note: 'The wall that keeps oxygen-rich and oxygen-poor blood apart.' },
      { id: 'valves', label: 'Valves', note: 'One-way doors that stop blood flowing backwards.', say: ['valve'] },
      { id: 'aorta', label: 'Aorta', note: 'The body’s largest artery. It carries blood from the left ventricle to the body.' },
      { id: 'pulmonary-artery', label: 'Pulmonary artery', note: 'Carries oxygen-poor blood from the right ventricle to the lungs.' },
      { id: 'pulmonary-veins', label: 'Pulmonary veins', note: 'Bring oxygen-rich blood from the lungs to the left atrium.', say: ['pulmonary vein'] },
      { id: 'vena-cava', label: 'Vena cava', note: 'The large veins that return blood from the body to the right atrium.', say: ['venae cavae'] },
    ],
    controls: [{ id: 'rate', label: 'Heart rate', min: 40, max: 180, value: 72, step: 1, unit: 'beats/min' }, inside, explode],
  },
  {
    name: 'lungs',
    area: 'science',
    title: 'Breathing lungs',
    about: 'Lungs that fill and empty as the diaphragm moves, with the airways and air sacs inside.',
    words: /\blungs?\b|\bbreath(?:e|es|ing)?\b|\brespirat(?:ion|ory)\b|\bdiaphragm\b|\balveol(?:i|us)\b|\bbronch\w+|\bwindpipe\b|\btrachea\b/i,
    dimension: '3d',
    parts: [
      { id: 'trachea', label: 'Windpipe (trachea)', note: 'The main airway, held open by rings of cartilage.', say: ['trachea', 'windpipe'] },
      { id: 'bronchi', label: 'Bronchi', note: 'Branches of the windpipe that lead into each lung.', say: ['bronchus', 'airways'] },
      { id: 'alveoli', label: 'Air sacs (alveoli)', note: 'Tiny sacs where oxygen enters the blood and carbon dioxide leaves it.', say: ['alveoli', 'air sacs', 'air sac'] },
      { id: 'right-lung', label: 'Right lung', note: 'Has three lobes.' },
      { id: 'left-lung', label: 'Left lung', note: 'Has two lobes, leaving room for the heart.' },
      { id: 'diaphragm', label: 'Diaphragm', note: 'The muscle under the lungs. It moves down to pull air in and up to push it out.' },
    ],
    controls: [{ id: 'rate', label: 'Breathing rate', min: 6, max: 40, value: 14, step: 1, unit: 'breaths/min' }, { ...inside, value: 0.55 }, explode],
  },
  {
    name: 'brain',
    area: 'science',
    title: 'The human brain',
    about: 'The brain with each lobe in its own colour. Pull it apart or open it to see the deep parts.',
    words: /\bbrains?\b|\bcerebr(?:um|al)\b|\bcerebellum\b|\b(?:frontal|parietal|temporal|occipital) lobes?\b|\bcortex\b/i,
    dimension: '3d',
    parts: [
      { id: 'frontal-lobe', label: 'Frontal lobe', note: 'Planning, decisions, speech and movement.' },
      { id: 'parietal-lobe', label: 'Parietal lobe', note: 'Touch, and the sense of where your body is.' },
      { id: 'temporal-lobe', label: 'Temporal lobe', note: 'Hearing, language and memory.' },
      { id: 'occipital-lobe', label: 'Occipital lobe', note: 'Makes sense of what your eyes see.' },
      { id: 'cerebellum', label: 'Cerebellum', note: 'Balance and smooth, well-timed movement.' },
      { id: 'brain-stem', label: 'Brain stem', note: 'Keeps you alive without thinking: breathing and heartbeat.', say: ['brainstem', 'medulla'] },
      { id: 'corpus-callosum', label: 'Corpus callosum', note: 'The bridge of nerve fibres between the two halves.' },
      { id: 'thalamus', label: 'Thalamus', note: 'Passes signals from the senses to the right part of the brain.' },
      { id: 'hippocampus', label: 'Hippocampus', note: 'Helps turn experiences into lasting memories.' },
    ],
    controls: [inside, explode],
  },
  {
    name: 'eye',
    area: 'science',
    title: 'How the eye sees',
    about: 'An eye opened to show light bending through the lens to an upside-down image on the retina. The pupil reacts to light.',
    words: /\beyes?\b|\bretina\b|\bpupils?\b|\bcornea\b|\bvision\b|\bsense of sight\b|\boptic nerve\b/i,
    dimension: '3d',
    parts: [
      { id: 'cornea', label: 'Cornea', note: 'The clear front window. It does most of the bending of light.' },
      { id: 'iris', label: 'Iris', note: 'The coloured ring of muscle that changes the size of the pupil.' },
      { id: 'pupil', label: 'Pupil', note: 'The opening that lets light in: small in bright light, wide in the dark.' },
      { id: 'lens', label: 'Lens', note: 'Changes shape to focus near and far objects.' },
      { id: 'retina', label: 'Retina', note: 'The light-sensitive layer. The image forms here upside down.' },
      { id: 'optic-nerve', label: 'Optic nerve', note: 'Carries signals from the retina to the brain.' },
      { id: 'sclera', label: 'Sclera', note: 'The tough white outer coat.', say: ['white of the eye'] },
      { id: 'light-rays', label: 'Light rays', note: 'Light from the object bends at the cornea and the lens and crosses over.', say: ['light', 'rays'] },
    ],
    controls: [
      { id: 'light', label: 'Brightness', min: 0, max: 100, value: 45, step: 1, unit: '%' },
      { ...inside, value: 1 },
    ],
  },
  {
    name: 'kidney',
    area: 'science',
    title: 'The kidney at work',
    about: 'A kidney cut open: blood comes in, clean blood goes out and urine drains down the ureter.',
    words: /\bkidneys?\b|\bexcret(?:ion|ory)\b|\burin(?:e|ary)\b|\bnephrons?\b|\brenal\b/i,
    dimension: '3d',
    parts: [
      { id: 'cortex', label: 'Cortex', note: 'The outer layer, where blood is first filtered.' },
      { id: 'pyramids', label: 'Medulla (pyramids)', note: 'Cone-shaped tissue that takes back water and collects urine.', say: ['medulla', 'pyramids', 'pyramid'] },
      { id: 'pelvis', label: 'Renal pelvis', note: 'The funnel that collects urine.' },
      { id: 'renal-artery', label: 'Renal artery', note: 'Brings blood that needs cleaning.' },
      { id: 'renal-vein', label: 'Renal vein', note: 'Takes the cleaned blood away.' },
      { id: 'ureter', label: 'Ureter', note: 'The tube that carries urine to the bladder.' },
    ],
    controls: [{ ...inside, value: 1 }],
  },
  {
    name: 'digestion',
    area: 'science',
    title: 'A meal’s journey',
    about: 'The digestive organs, with food travelling through them stage by stage.',
    words: /\bdigest(?:ion|ive|s)?\b|\bstomach\b|\bintestines?\b|\bliver\b|\bpancreas\b|\bgut\b|\bo?esophagus\b|\bfood pipe\b/i,
    dimension: '3d',
    parts: [
      { id: 'esophagus', label: 'Food pipe (oesophagus)', note: 'Squeezes food down to the stomach in waves.', say: ['oesophagus', 'esophagus', 'food pipe'] },
      { id: 'stomach', label: 'Stomach', note: 'Churns food with acid and enzymes.' },
      { id: 'liver', label: 'Liver', note: 'Makes bile, which helps digest fat, and processes nutrients.' },
      { id: 'pancreas', label: 'Pancreas', note: 'Adds enzymes that digest starch, protein and fat.' },
      { id: 'small-intestine', label: 'Small intestine', note: 'Most nutrients pass into the blood here. It is about 6 metres long.' },
      { id: 'large-intestine', label: 'Large intestine', note: 'Takes back water from what is left.' },
      { id: 'rectum', label: 'Rectum', note: 'Stores waste until it leaves the body.' },
    ],
    controls: [{ id: 'journey', label: 'Food’s journey', min: 0, max: 100, value: 0, step: 1, unit: '%' }, explode],
  },
  {
    name: 'body',
    area: 'science',
    title: 'Inside the human body',
    about: 'A see-through body with the main organs in their true places.',
    words: /\bhuman body\b|\borgans?\b|\borgan systems?\b|\banatomy\b|\binside (?:my|your|our|the) bod(?:y|ies)\b/i,
    dimension: '3d',
    parts: [
      { id: 'brain', label: 'Brain', note: 'Controls the body and makes sense of the world.' },
      { id: 'lungs', label: 'Lungs', note: 'Take in oxygen and give out carbon dioxide.', say: ['lung'] },
      { id: 'heart', label: 'Heart', note: 'Pumps blood around the body.' },
      { id: 'liver', label: 'Liver', note: 'The largest organ inside the body, with hundreds of jobs.' },
      { id: 'stomach', label: 'Stomach', note: 'Breaks food down with acid.' },
      { id: 'kidneys', label: 'Kidneys', note: 'Two filters that clean the blood and make urine.', say: ['kidney'] },
      { id: 'small-intestine', label: 'Small intestine', note: 'Absorbs nutrients from food.' },
      { id: 'large-intestine', label: 'Large intestine', note: 'Takes back water.' },
    ],
    controls: [explode],
  },
  // ——— Science: life ———
  {
    name: 'cell',
    area: 'science',
    title: 'Inside a living cell',
    about: 'A cell cut open to show its working parts. Choose an animal or a plant cell.',
    words: /\bcells?\b(?! phone)|\borganelles?\b|\bmitochondri(?:a|on)\b|\bnucleus of (?:a|the) cell\b|\bcytoplasm\b/i,
    dimension: '3d',
    variants: [
      { id: 'animal', label: 'Animal cell' },
      { id: 'plant', label: 'Plant cell' },
    ],
    parts: [
      { id: 'membrane', label: 'Cell membrane', note: 'A thin skin that controls what goes in and out.', say: ['membrane'] },
      { id: 'nucleus', label: 'Nucleus', note: 'Holds the DNA: the instructions for the cell.' },
      { id: 'mitochondria', label: 'Mitochondria', note: 'Release energy from food.', say: ['mitochondrion'] },
      { id: 'er', label: 'Endoplasmic reticulum', note: 'Folded sheets that make and move proteins.', say: ['reticulum'] },
      { id: 'golgi', label: 'Golgi body', note: 'Packs proteins and sends them where they are needed.', say: ['golgi apparatus', 'golgi'] },
      { id: 'ribosomes', label: 'Ribosomes', note: 'Tiny machines that build proteins.', say: ['ribosome'] },
      { id: 'lysosomes', label: 'Lysosomes', note: 'Break down waste. Mostly found in animal cells.', say: ['lysosome'] },
      { id: 'cell-wall', label: 'Cell wall', note: 'A stiff cellulose box that gives a plant cell its shape.' },
      { id: 'chloroplasts', label: 'Chloroplasts', note: 'Green discs that make food from sunlight. Only in plant cells here.', say: ['chloroplast'] },
      { id: 'vacuole', label: 'Large vacuole', note: 'A store of cell sap that keeps the plant cell firm.', say: ['vacuole'] },
    ],
    controls: [explode],
  },
  {
    name: 'neuron',
    area: 'science',
    title: 'A nerve cell firing',
    about: 'A nerve cell with an electrical signal running down it.',
    words: /\bneurons?\b|\bnerve cells?\b|\bnerv(?:es|ous system)\b|\bsynapses?\b|\bimpulses?\b|\breflex(?:es)?\b/i,
    dimension: '3d',
    parts: [
      { id: 'dendrites', label: 'Dendrites', note: 'Branches that receive signals from other nerve cells.', say: ['dendrite'] },
      { id: 'cell-body', label: 'Cell body', note: 'Holds the nucleus and keeps the cell alive.' },
      { id: 'axon', label: 'Axon', note: 'The long fibre that carries the signal away.' },
      { id: 'myelin', label: 'Myelin sheath', note: 'Fatty wrapping that makes the signal travel much faster.', say: ['myelin'] },
      { id: 'terminals', label: 'Axon terminals', note: 'Pass the signal on to the next cell.', say: ['terminals', 'nerve endings'] },
      { id: 'signal', label: 'Signal', note: 'An electrical impulse. The fastest travel at over 100 metres a second.', say: ['impulse'] },
    ],
    controls: [{ id: 'speed', label: 'Signals', min: 0, max: 3, value: 1, step: 0.1, unit: '×' }],
  },
  {
    name: 'dna',
    area: 'science',
    title: 'The DNA double helix',
    about: 'A turning double helix with matching bases. Unzip it to see how it copies.',
    words: /\bdna\b|\bgenes?\b|\bgenetics?\b|\bdouble helix\b|\bchromosomes?\b|\bheredity\b/i,
    dimension: '3d',
    parts: [
      { id: 'backbone', label: 'Sugar–phosphate backbone', note: 'The two twisted sides of the ladder.', say: ['backbone'] },
      { id: 'adenine', label: 'Adenine (A)', note: 'Always pairs with thymine.', say: ['adenine'] },
      { id: 'thymine', label: 'Thymine (T)', note: 'Always pairs with adenine.', say: ['thymine'] },
      { id: 'guanine', label: 'Guanine (G)', note: 'Always pairs with cytosine.', say: ['guanine'] },
      { id: 'cytosine', label: 'Cytosine (C)', note: 'Always pairs with guanine.', say: ['cytosine'] },
    ],
    controls: [{ id: 'unzip', label: 'Unzip', min: 0, max: 1, value: 0, step: 0.01 }],
  },
  {
    name: 'photosynthesis',
    area: 'science',
    title: 'How a plant makes food',
    about: 'A plant taking in light, water and carbon dioxide, and giving out oxygen and sugar.',
    words: /\bphotosynthesis\b|\bchlorophyll\b|\bplants? (?:make|get|eat)\b|\bstomata\b|\bleaf\b|\bleaves\b/i,
    dimension: '3d',
    parts: [
      { id: 'sunlight', label: 'Sunlight', note: 'Gives the energy. Chlorophyll in the leaf absorbs it.', say: ['light', 'sun'] },
      { id: 'water', label: 'Water', note: 'Enters at the roots and climbs the stem.' },
      { id: 'carbon-dioxide', label: 'Carbon dioxide', note: 'Enters the leaf through tiny pores called stomata.' },
      { id: 'oxygen', label: 'Oxygen', note: 'Leaves the leaf. It comes from the water.' },
      { id: 'glucose', label: 'Glucose', note: 'The sugar the plant makes for energy and growth.', say: ['sugar'] },
      { id: 'leaf', label: 'Leaf', note: 'Its green chlorophyll catches the light.', say: ['leaves', 'chlorophyll'] },
      { id: 'roots', label: 'Roots', note: 'Take water and minerals from the soil.', say: ['root'] },
    ],
    controls: [
      { id: 'light', label: 'Light', min: 0, max: 100, value: 80, step: 1, unit: '%' },
      { id: 'co2', label: 'Carbon dioxide', min: 0, max: 100, value: 70, step: 1, unit: '%' },
    ],
  },
  // ——— Science: matter and energy ———
  {
    name: 'atom',
    area: 'science',
    title: 'Build an atom',
    about: 'An atom with protons and neutrons in the middle and electrons in shells. Add protons to change the element.',
    words: /\batoms?\b|\batomic\b|\belectrons?\b(?! flow)|\bprotons?\b|\bneutrons?\b|\bperiodic table\b|\belements?\b/i,
    dimension: '3d',
    parts: [
      { id: 'nucleus', label: 'Nucleus', note: 'Tiny and heavy: it holds nearly all the mass of the atom.' },
      { id: 'protons', label: 'Protons', note: 'Positive charge. Their number decides which element it is.', say: ['proton'] },
      { id: 'neutrons', label: 'Neutrons', note: 'No charge. They help hold the nucleus together.', say: ['neutron'] },
      { id: 'electrons', label: 'Electrons', note: 'Negative charge, and very light.', say: ['electron'] },
      { id: 'shells', label: 'Electron shells', note: 'Energy levels. The first holds 2 electrons, the second 8.', say: ['shell', 'shells', 'energy levels'] },
    ],
    controls: [{ id: 'protons-count', label: 'Protons', min: 1, max: 20, value: 6, step: 1 }],
  },
  {
    name: 'molecule',
    area: 'science',
    title: 'Molecules in 3D',
    about: 'Ball-and-stick molecules with their true shapes.',
    words: /\bmolecul(?:e|es|ar)\b|\bcovalent\b|\bchemical bonds?\b|\bmethane\b|\bcompounds?\b|\bh2o\b|\bco2\b|\bionic\b/i,
    dimension: '3d',
    variants: [
      { id: 'water', label: 'Water H₂O' },
      { id: 'carbon-dioxide', label: 'Carbon dioxide CO₂' },
      { id: 'oxygen', label: 'Oxygen O₂' },
      { id: 'methane', label: 'Methane CH₄' },
      { id: 'ammonia', label: 'Ammonia NH₃' },
      { id: 'salt', label: 'Salt crystal NaCl' },
    ],
    parts: [
      { id: 'oxygen-atoms', label: 'Oxygen', note: 'Oxygen forms two bonds.' },
      { id: 'hydrogen-atoms', label: 'Hydrogen', note: 'The lightest atom. It forms one bond.' },
      { id: 'carbon-atoms', label: 'Carbon', note: 'Carbon forms four bonds, so it builds the molecules of life.' },
      { id: 'nitrogen-atoms', label: 'Nitrogen', note: 'Nitrogen forms three bonds.' },
      { id: 'sodium', label: 'Sodium ion', note: 'A sodium atom that has lost one electron: Na⁺.' },
      { id: 'chlorine', label: 'Chloride ion', note: 'A chlorine atom that has gained one electron: Cl⁻.', say: ['chloride', 'chlorine'] },
      { id: 'bonds', label: 'Bonds', note: 'Pairs of shared electrons hold the atoms together.', say: ['bond'] },
    ],
    controls: [{ id: 'fill', label: 'Atom size', min: 0.3, max: 1, value: 0.45, step: 0.01 }],
  },
  {
    name: 'matter',
    area: 'science',
    title: 'Solid, liquid, gas',
    about: 'Water particles that lock, slide or fly as you change the temperature.',
    words: /\bstates? of matter\b|\bsolids?,? (?:and )?liquids?\b|\bmelting\b|\bboiling\b|\bevaporation\b|\bparticles?\b|\bgas(?:es)?\b|\btemperature\b|\bheat\b/i,
    dimension: '3d',
    parts: [
      { id: 'particles', label: 'Particles', note: 'The particles themselves never change. Only their movement and spacing do.', say: ['particle'] },
      { id: 'container', label: 'Container', note: 'A solid keeps its own shape. A liquid takes the shape of its container. A gas fills all of it.' },
      { id: 'heater', label: 'Heater', note: 'Heat gives the particles more energy to move.', say: ['heat'] },
    ],
    controls: [{ id: 'temperature', label: 'Temperature', min: -60, max: 160, value: -30, step: 1, unit: '°C' }],
  },
  {
    name: 'circuit',
    area: 'science',
    title: 'An electric circuit',
    about: 'A battery, a switch and a bulb, with electrons moving round. Change the voltage and resistance.',
    words: /\bcircuits?\b|\belectric(?:ity|al)?\b|\bvoltage\b|\bohm'?s?\b|\bresistance\b|\bbatter(?:y|ies)\b/i,
    dimension: '3d',
    parts: [
      { id: 'battery', label: 'Battery', note: 'Pushes the electrons round. Its push is measured in volts.' },
      { id: 'bulb', label: 'Bulb', note: 'Resists the current and turns its energy into light and heat.', say: ['lamp'] },
      { id: 'switch', label: 'Switch', note: 'Opening it breaks the loop, and the current stops everywhere at once.' },
      { id: 'wire', label: 'Wire', note: 'A path that lets electrons move easily.', say: ['wires'] },
      { id: 'electrons', label: 'Electrons', note: 'They drift from the negative side to the positive side of the battery.', say: ['electron'] },
    ],
    controls: [
      { id: 'voltage', label: 'Voltage', min: 0, max: 12, value: 6, step: 0.5, unit: 'V' },
      { id: 'resistance', label: 'Resistance', min: 2, max: 24, value: 6, step: 1, unit: 'Ω' },
      { id: 'closed', label: 'Switch closed', min: 0, max: 1, value: 1, step: 1 },
    ],
  },
  {
    name: 'magnet',
    area: 'science',
    title: 'A magnet’s field',
    about: 'A bar magnet and its field lines in 3D, with compasses that turn to follow them.',
    words: /\bmagnet(?:s|ic|ism)?\b|\bmagnetic fields?\b|\bcompass(?:es)?\b/i,
    dimension: '3d',
    parts: [
      { id: 'north-pole', label: 'North pole', note: 'Field lines leave the magnet here.' },
      { id: 'south-pole', label: 'South pole', note: 'Field lines enter the magnet here.' },
      { id: 'field-lines', label: 'Field lines', note: 'They show the direction of the force. Where they crowd together, it is strongest.', say: ['magnetic field', 'field line'] },
      { id: 'compasses', label: 'Compasses', note: 'Each needle lines up with the field where it stands.', say: ['compass', 'needle'] },
    ],
    controls: [{ id: 'strength', label: 'Strength', min: 0.2, max: 2, value: 1, step: 0.1, unit: '×' }],
  },
  // ——— Science: Earth and space ———
  {
    name: 'solar-system',
    area: 'science',
    title: 'The Solar System',
    about: 'The Sun and eight planets in motion. Sizes and distances are not to scale; the order and the relative speeds are right.',
    words: /\bsolar system\b|\bplanets?\b|\bmercury\b|\bvenus\b|\bmars\b|\bjupiter\b|\bsaturn\b|\buranus\b|\bneptune\b/i,
    dimension: '3d',
    parts: [
      { id: 'sun', label: 'Sun', note: 'A star. It holds more than 99 percent of the Solar System’s mass.' },
      { id: 'mercury', label: 'Mercury', note: 'The smallest planet. One orbit takes 88 days.' },
      { id: 'venus', label: 'Venus', note: 'The hottest planet, wrapped in thick carbon dioxide.' },
      { id: 'earth', label: 'Earth', note: 'Our home. One orbit takes 365 and a quarter days.' },
      { id: 'mars', label: 'Mars', note: 'The red planet: its dust is rich in iron oxide.' },
      { id: 'jupiter', label: 'Jupiter', note: 'The largest planet, a gas giant.' },
      { id: 'saturn', label: 'Saturn', note: 'Its bright rings are mostly pieces of ice.' },
      { id: 'uranus', label: 'Uranus', note: 'An ice giant that spins on its side.' },
      { id: 'neptune', label: 'Neptune', note: 'The farthest planet. One orbit takes 165 years.' },
    ],
    controls: [{ id: 'speed', label: 'Speed', min: 0, max: 5, value: 1, step: 0.1, unit: '×' }],
  },
  {
    name: 'earth-layers',
    area: 'science',
    title: 'Inside the Earth',
    about: 'The Earth opened to show its layers, from the thin crust to the solid inner core.',
    words: /\blayers? of (?:the )?earth\b|\bearth'?s (?:layers?|interior|core|mantle|crust)\b|\binside (?:the )?earth\b|\bmantle\b|\b(?:inner|outer) core\b|\bcrust\b|\btectonic\w*\b|\bplates?\b/i,
    dimension: '3d',
    parts: [
      { id: 'crust', label: 'Crust', note: 'The thin rocky skin: about 5 km under oceans and up to 70 km under mountains.' },
      { id: 'mantle', label: 'Mantle', note: 'Hot solid rock, about 2,900 km thick, that creeps very slowly.' },
      { id: 'outer-core', label: 'Outer core', note: 'Liquid iron and nickel. Its movement makes Earth’s magnetic field.' },
      { id: 'inner-core', label: 'Inner core', note: 'A solid ball of iron and nickel, over 5,000 °C.' },
    ],
    controls: [explode],
  },
  {
    name: 'volcano',
    area: 'science',
    title: 'Inside a volcano',
    about: 'A volcano cut in half: magma rises, and it erupts as the pressure grows.',
    words: /\bvolcano(?:es|s)?\b|\bvolcanic\b|\berupt(?:ion|s)?\b|\bmagma\b|\blava\b/i,
    dimension: '3d',
    parts: [
      { id: 'magma-chamber', label: 'Magma chamber', note: 'A store of melted rock deep under the volcano.' },
      { id: 'vent', label: 'Main vent', note: 'The pipe that magma climbs.', say: ['vent'] },
      { id: 'crater', label: 'Crater', note: 'The bowl at the top.' },
      { id: 'lava', label: 'Lava', note: 'Magma is called lava once it reaches the surface.' },
      { id: 'ash-cloud', label: 'Ash cloud', note: 'Gas and tiny pieces of rock blasted into the air.', say: ['ash'] },
      { id: 'rock-layers', label: 'Layers of ash and lava', note: 'Each eruption adds another layer, so the cone grows.', say: ['layers'] },
    ],
    controls: [{ id: 'pressure', label: 'Pressure', min: 0, max: 100, value: 35, step: 1, unit: '%' }],
  },
  {
    name: 'water-cycle',
    area: 'science',
    title: 'The water cycle',
    about: 'A living landscape: water rises from the sea, forms clouds, rains and runs back.',
    words: /\bwater cycle\b|\bprecipitation\b|\bcondensation\b|\brain(?:fall)?\b|\bclouds?\b|\bhydrolog\w+/i,
    dimension: '3d',
    parts: [
      { id: 'sun', label: 'Sun', note: 'Its heat drives the whole cycle.' },
      { id: 'sea', label: 'Sea', note: 'Holds about 97 percent of Earth’s water.', say: ['ocean'] },
      { id: 'evaporation', label: 'Evaporation', note: 'Heat turns liquid water into invisible vapour that rises.', say: ['evaporates', 'vapour'] },
      { id: 'condensation', label: 'Condensation', note: 'High up it is cold, so vapour turns into tiny drops: a cloud.', say: ['cloud', 'clouds', 'condenses'] },
      { id: 'precipitation', label: 'Precipitation', note: 'Drops join, grow heavy and fall as rain, hail or snow.', say: ['rain', 'snow'] },
      { id: 'runoff', label: 'River (runoff)', note: 'Water runs downhill, back to the sea.', say: ['river', 'rivers', 'runoff'] },
      { id: 'groundwater', label: 'Groundwater', note: 'Some water soaks into the rock below.' },
    ],
    controls: [{ id: 'heat', label: 'Sun’s heat', min: 0, max: 100, value: 60, step: 1, unit: '%' }],
  },
  // ——— Mathematics ———
  {
    name: 'solid',
    area: 'maths',
    title: 'Solids you can unfold',
    about: 'A 3D shape with its volume and surface area. Stretch it, or unfold it into its net.',
    words: /\b(?:3d|solid) (?:shapes?|figures?|geometry)\b|\bvolumes?\b|\bsurface area\b|\bcubes?\b|\bcuboids?\b|\bcylinders?\b|\bcones?\b|\bspheres?\b|\bpyramids? (?:volume|net|shape)\b|\bnets?\b|\bmensuration\b/i,
    dimension: '3d',
    variants: [
      { id: 'cuboid', label: 'Cuboid' },
      { id: 'cube', label: 'Cube' },
      { id: 'cylinder', label: 'Cylinder' },
      { id: 'cone', label: 'Cone' },
      { id: 'sphere', label: 'Sphere' },
      { id: 'pyramid', label: 'Square pyramid' },
    ],
    parts: [
      { id: 'base', label: 'Base', note: 'The face it stands on.' },
      { id: 'faces', label: 'Faces', note: 'Surface area is the total area of all the faces.', say: ['face', 'surface'] },
      { id: 'height-line', label: 'Height', note: 'Measured straight up, at a right angle to the base.' },
      { id: 'width-line', label: 'Width or radius', note: 'The size across the base.', say: ['radius', 'width', 'side'] },
    ],
    controls: [
      { id: 'width', label: 'Width', min: 1, max: 6, value: 4, step: 0.1, unit: 'cm', only: ['cuboid', 'cube', 'pyramid'] },
      { id: 'depth', label: 'Depth', min: 1, max: 6, value: 3, step: 0.1, unit: 'cm', only: ['cuboid'] },
      { id: 'radius', label: 'Radius', min: 0.5, max: 3, value: 1.8, step: 0.1, unit: 'cm', only: ['cylinder', 'cone', 'sphere'] },
      { id: 'height', label: 'Height', min: 1, max: 6, value: 3.4, step: 0.1, unit: 'cm', only: ['cuboid', 'cylinder', 'cone', 'pyramid'] },
      { id: 'unfold', label: 'Unfold', min: 0, max: 1, value: 0, step: 0.01, only: ['cuboid', 'cube', 'cylinder', 'pyramid'] },
    ],
  },
  {
    name: 'derivative',
    area: 'maths',
    title: 'The slope of a curve',
    about: 'A tangent line that rides along a curve, with the slope traced as you move.',
    words: /\bderivatives?\b|\bdifferentia(?:tion|te|l)\b|\btangents?\b|\brate of change\b|\bslopes?\b|\bgradients?\b/i,
    dimension: '2d',
    parts: [
      { id: 'curve', label: 'Curve', note: 'The function f(x).', say: ['function'] },
      { id: 'tangent', label: 'Tangent line', note: 'It touches the curve and has the same slope at that point.', say: ['tangent'] },
      { id: 'secant', label: 'Second point', note: 'As the gap h shrinks to zero, the line through both points becomes the tangent.', say: ['secant', 'second point'] },
      { id: 'slope', label: 'Slope graph', note: 'The derivative: the slope of the curve at every x.', say: ['derivative', 'slope'] },
    ],
    controls: [
      { id: 'x', label: 'Point x', min: -3, max: 3, value: -1.5, step: 0.01 },
      { id: 'h', label: 'Gap h', min: 0, max: 2, value: 1.2, step: 0.01 },
    ],
  },
  {
    name: 'integral',
    area: 'maths',
    title: 'Area under a curve',
    about: 'Rectangles that fill the space under a curve. Use more of them and the total closes in on the exact area.',
    words: /\bintegra(?:l|ls|tion|te)\b|\barea under\b|\briemann\b|\bantiderivatives?\b/i,
    dimension: '2d',
    parts: [
      { id: 'curve', label: 'Curve', note: 'The function f(x).', say: ['function'] },
      { id: 'rectangles', label: 'Rectangles', note: 'Each has the width of one strip and the height of the curve at its middle.', say: ['rectangle', 'strips'] },
      { id: 'area', label: 'Exact area', note: 'What the total reaches when the strips become infinitely thin.', say: ['area'] },
    ],
    controls: [
      { id: 'n', label: 'Rectangles', min: 1, max: 60, value: 4, step: 1 },
      { id: 'from', label: 'From a', min: -3, max: 1, value: 0, step: 0.1 },
      { id: 'to', label: 'To b', min: 1.1, max: 4, value: 3, step: 0.1 },
    ],
  },
  {
    name: 'unit-circle',
    area: 'maths',
    title: 'Sine and cosine from a circle',
    about: 'A point going round a circle draws the sine wave as it turns.',
    words: /\btrigonometr\w+\b|\bsines?\b|\bcosines?\b|\bunit circle\b|\bsin\b|\bcos\b|\bradians?\b/i,
    dimension: '2d',
    parts: [
      { id: 'circle', label: 'Unit circle', note: 'A circle of radius 1.', say: ['circle'] },
      { id: 'angle', label: 'Angle', note: 'Measured anticlockwise from the right.' },
      { id: 'sine', label: 'Sine', note: 'The height of the point.', say: ['sin'] },
      { id: 'cosine', label: 'Cosine', note: 'How far across the point is.', say: ['cos'] },
      { id: 'wave', label: 'Sine wave', note: 'The heights, laid out in order as the angle grows.', say: ['wave'] },
    ],
    controls: [{ id: 'angle-value', label: 'Angle', min: 0, max: 360, value: 40, step: 1, unit: '°' }],
  },
  {
    name: 'pythagoras',
    area: 'maths',
    title: 'Pythagoras, proved by moving pieces',
    about: 'Four equal triangles slide inside one square, showing that a² + b² = c².',
    words: /\bpythagor\w+\b|\bright[- ]angled? triangles?\b|\bhypotenuse\b/i,
    dimension: '2d',
    parts: [
      { id: 'triangles', label: 'Four triangles', note: 'They never change size, only place.', say: ['triangle', 'triangles'] },
      { id: 'square-a', label: 'a²', note: 'The square on side a.', say: ['a squared'] },
      { id: 'square-b', label: 'b²', note: 'The square on side b.', say: ['b squared'] },
      { id: 'square-c', label: 'c²', note: 'The square on the longest side, the hypotenuse.', say: ['c squared', 'hypotenuse'] },
    ],
    controls: [
      { id: 'a', label: 'Side a', min: 1, max: 6, value: 3, step: 0.1 },
      { id: 'b', label: 'Side b', min: 1, max: 6, value: 4, step: 0.1 },
      { id: 'proof', label: 'Move the pieces', min: 0, max: 1, value: 0, step: 0.01 },
    ],
  },
  {
    name: 'fractions',
    area: 'maths',
    title: 'Fractions you can see',
    about: 'Two fractions as pies, bars and points on a number line, so they can be compared.',
    words: /\bfractions?\b|\bnumerators?\b|\bdenominators?\b|\bpercent(?:age|ages)?\b|\bratios?\b|\bdecimals?\b/i,
    dimension: '2d',
    parts: [
      { id: 'first', label: 'First fraction', note: 'The bottom number says how many equal parts. The top says how many you have.' },
      { id: 'second', label: 'Second fraction', note: 'Compare it with the first on the number line.' },
      { id: 'number-line', label: 'Number line', note: 'Equal fractions land on the same point.' },
    ],
    controls: [
      { id: 'top1', label: 'First: top', min: 0, max: 12, value: 1, step: 1 },
      { id: 'bottom1', label: 'First: bottom', min: 1, max: 12, value: 2, step: 1 },
      { id: 'top2', label: 'Second: top', min: 0, max: 12, value: 2, step: 1 },
      { id: 'bottom2', label: 'Second: bottom', min: 1, max: 12, value: 3, step: 1 },
    ],
  },
  // ——— Social studies: reconstructions ———
  {
    name: 'great-pyramid',
    area: 'social',
    title: 'Building the Great Pyramid',
    about: 'The Great Pyramid of Giza rising course by course beside the Nile. Open it to see the chambers.',
    words: /\begypt(?:ian|ians)?\b|\bpyramids? (?:of|at|were|was|built)\b|\bgreat pyramid\b|\bpharaohs?\b|\bgiza\b|\bkhufu\b/i,
    dimension: '3d',
    parts: [
      { id: 'pyramid', label: 'Great Pyramid', note: 'Built for King Khufu around 2560 BCE from about 2.3 million blocks. It was first 146.6 m tall.' },
      { id: 'kings-chamber', label: 'King’s Chamber', note: 'A granite room that held the king’s stone coffin.', say: ['chamber', 'burial chamber'] },
      { id: 'grand-gallery', label: 'Grand Gallery', note: 'A tall sloping passage that leads up to the King’s Chamber.', say: ['gallery'] },
      { id: 'ramp', label: 'Ramp', note: 'Ramps were used to raise the blocks. Their exact layout is still debated.' },
      { id: 'nile', label: 'River Nile', note: 'Boats brought stone, and its floods made the fields fertile.', say: ['nile', 'river'] },
      { id: 'workers', label: 'Workers’ village', note: 'Paid workers lived nearby. Their bakeries and tombs have been found.', say: ['workers', 'village'] },
    ],
    controls: [{ id: 'built', label: 'Built', min: 0, max: 100, value: 100, step: 1, unit: '%' }, inside],
  },
  {
    name: 'indus-city',
    area: 'social',
    title: 'A city of the Indus Valley',
    about: 'Mohenjo-daro, about 2500 BCE: straight streets, brick houses, covered drains and the Great Bath.',
    words: /\bindus\b|\bharappa\w*\b|\bmohenjo\W?daro\b|\bearly cit(?:y|ies)\b/i,
    dimension: '3d',
    parts: [
      { id: 'great-bath', label: 'Great Bath', note: 'A watertight brick pool, about 12 m long, perhaps used for ritual bathing.' },
      { id: 'citadel', label: 'Citadel', note: 'A raised platform with the important public buildings.' },
      { id: 'houses', label: 'Brick houses', note: 'Built of baked bricks in standard sizes, often round a courtyard.', say: ['houses', 'bricks'] },
      { id: 'streets', label: 'Straight streets', note: 'Main streets ran north–south and east–west, like a grid.', say: ['streets', 'grid'] },
      { id: 'drains', label: 'Covered drains', note: 'Brick drains ran along the streets and carried waste water away.', say: ['drains', 'drainage'] },
      { id: 'wells', label: 'Wells', note: 'Hundreds of brick-lined wells supplied clean water.', say: ['well'] },
    ],
    controls: [{ id: 'grow', label: 'City grows', min: 0, max: 100, value: 100, step: 1, unit: '%' }],
  },
  {
    name: 'steam-engine',
    area: 'social',
    title: 'The engine of the Industrial Revolution',
    about: 'A working steam engine with each part coloured by its job.',
    words: /\bsteam (?:engines?|power)\b|\bindustrial revolution\b|\bjames watt\b|\bfactor(?:y|ies)\b/i,
    dimension: '3d',
    parts: [
      { id: 'firebox', label: 'Firebox', note: 'Coal burns here and heats the water.', say: ['fire', 'coal'] },
      { id: 'boiler', label: 'Boiler', note: 'Water boils into steam, which pushes hard because it needs far more room.' },
      { id: 'cylinder', label: 'Cylinder', note: 'Steam enters on one side, then the other.' },
      { id: 'piston', label: 'Piston', note: 'Steam pushes it back and forth.' },
      { id: 'connecting-rod', label: 'Connecting rod', note: 'Turns the back-and-forth push into turning.', say: ['rod'] },
      { id: 'flywheel', label: 'Flywheel', note: 'Its weight keeps the engine turning smoothly.', say: ['wheel'] },
      { id: 'steam', label: 'Steam', note: 'Water vapour under pressure. It leaves in puffs after doing its work.' },
    ],
    controls: [{ id: 'pressure', label: 'Steam pressure', min: 0, max: 100, value: 45, step: 1, unit: '%' }],
  },
] satisfies VisualModel[];

export const visualLibrary: readonly VisualModel[] = library;
export const visualNames = library.map((m) => m.name) as [string, ...string[]];
const byName = new Map<string, VisualModel>(library.map((m) => [m.name, m]));
export const visualModel = (name: string | null | undefined) => (name ? byName.get(name) : undefined);

/** The sliders of a model, for one of its variants (the first when none is named). */
export function modelControls(name: string, variant?: string | null) {
  const m = visualModel(name);
  if (!m) return [];
  const v = m.variants ? (m.variants.find((x) => x.id === variant) ?? m.variants[0]).id : undefined;
  return m.controls
    .filter((c) => !c.only || (v && c.only.includes(v)))
    .map(({ only: _only, ...c }) => {
      void _only;
      return c;
    });
}

/** What else a lesson step can be shown with, besides a library model. */
export const otherVisuals = ['map', 'timeline', 'chart', 'graph', 'physics', 'sketch'] as const;
export const visualKinds: string[] = [...visualNames, ...otherVisuals];

const maps =
  /\bmaps?\b|\bcountr(?:y|ies)\b|\bcontinents?\b|\brivers?\b|\btrade routes?\b|\bsilk road\b|\bempires?\b|\bborders?\b|\bvoyages?\b|\bexplorers?\b|\bcoloni\w+\b|\bmigration\b|\bwhere is\b|\bgeograph\w+\b|\bclimate zones?\b|\bstates of india\b|\bpartition\b/i;
const timelines =
  /\btimelines?\b|\bhistor(?:y|ical)\b|\bindependence\b|\bfreedom struggle\b|\bworld war\b|\bwars?\b|\bdynast(?:y|ies)\b|\brevolutions?\b|\bmovements?\b|\bcenturies\b|\bmughals?\b|\bgandhi\b/i;
const charts =
  /\bpopulation\b|\becono(?:my|mic|mics)\b|\bgdp\b|\bdemograph\w+\b|\bstatistics?\b|\bliteracy\b|\bimports?\b|\bexports?\b|\bresources?\b|\bdata\b/i;
const graphs = /\bfunctions?\b|\bquadratics?\b|\bparabolas?\b|\blinear equations?\b|\bgraphs?\b|\bcalculus\b|\blogarithms?\b|\bexponential\b|\bpolynomials?\b/i;
const mechanics =
  /\bgravity\b|\bforces?\b|\bmotion\b|\bnewton\w*\b|\bpendulums?\b|\bprojectiles?\b|\bcollisions?\b|\bfriction\b|\bmomentum\b|\bfree fall\b/i;

/**
 * The visual that suits some words, or undefined. The student's subject narrows it: "plates" under social studies is
 * not the Earth's crust. The longest matching words win, so "surface area of a cylinder" is a solid, not an area.
 */
export function suggestVisual(text: string, area?: Area): string | undefined {
  let best: { name: string; size: number } | undefined;
  const offer = (name: string, words: RegExp, weight = 0) => {
    const hit = [...text.matchAll(new RegExp(words.source, 'gi'))];
    if (!hit.length) return;
    const size = Math.max(...hit.map((h) => h[0].length)) + weight;
    if (!best || size > best.size) best = { name, size };
  };
  for (const m of library) if (!area || m.area === area) offer(m.name, m.words, 1);
  if (area !== 'maths' && area !== 'social') offer('physics', mechanics);
  if (area !== 'science' && area !== 'social') offer('graph', graphs);
  if (area !== 'science' && area !== 'maths') {
    offer('map', maps);
    offer('timeline', timelines);
    offer('chart', charts);
  }
  return best?.name;
}

const mathsWords =
  /\bmath(?:s|ematics)?\b|\balgebra\b|\bgeometr\w+\b|\bcalculus\b|\bequations?\b|\bsquare roots?\b|\btriangles?\b|\bprobabilit\w+\b|\bstatistics\b|\bmultipl\w+\b|\bdivision\b|\badd(?:ing|ition)\b|\bnumbers?\b|\bangles?\b|\bprime\b|\bmatri(?:x|ces)\b|\bvectors?\b|[=√]|\d\s*[+×÷*/]\s*\d/i;
const socialWords =
  /\bsocial\b|\bcivics?\b|\bdemocra\w+\b|\bconstitution\b|\bgovernments?\b|\bparliament\b|\bcivili[sz]ations?\b|\bancient\b|\bmedieval\b|\bkings?\b|\bqueens?\b|\btrade\b|\bcultures?\b|\bsociet(?:y|ies)\b|\bcapital of\b|\bindia\b|\bagricultur\w+\b/i;
const scienceWords =
  /\bscience\b|\bphysics\b|\bchemi\w+\b|\bbiolog\w+\b|\benergy\b|\blight\b|\bsound\b|\bwaves?\b|\becosystems?\b|\bfood chains?\b|\bplants?\b|\banimals?\b|\bacids?\b|\bmetals?\b|\bmoon\b|\bstars?\b|\bspace\b|\bevolution\b|\bweather\b|\bspeed\b|\bpressure\b/i;

/** Which subject some words belong to, or undefined when it is not clear. */
export function areaFor(text: string): Area | undefined {
  const score = { science: 0, maths: 0, social: 0 };
  for (const m of library) if (m.words.test(text)) score[m.area] += 2;
  if (scienceWords.test(text)) score.science += 2;
  if (mechanics.test(text)) score.science += 2;
  if (mathsWords.test(text)) score.maths += 2;
  if (graphs.test(text)) score.maths += 1;
  if (socialWords.test(text)) score.social += 2;
  if (maps.test(text)) score.social += 1;
  if (timelines.test(text)) score.social += 2;
  if (charts.test(text)) score.social += 1;
  const order = areas.toSorted((a, b) => score[b] - score[a]);
  return score[order[0]] > score[order[1]] ? order[0] : undefined;
}

/** The catalogue as the tutor reads it: each model on one line, for one subject or all of them. */
export function catalogueText(area?: Area, only?: string) {
  return library
    .filter((m) => (!area || m.area === area) && (!only || m.name === only))
    .map((m) => {
      const model: VisualModel = m;
      return (
        '- ' +
        m.name +
        (model.variants ? ' (variant ' + model.variants.map((v) => v.id).join(' | ') + ')' : '') +
        ': ' +
        m.about +
        ' parts: ' +
        m.parts.map((p) => p.id).join(', ') +
        '. sliders: ' +
        m.controls
          .map((c) => c.id + ' ' + c.min + '–' + c.max + ((c as VisualControl).unit ? ' ' + (c as VisualControl).unit : ''))
          .join(', ') +
        '.'
      );
    })
    .join('\n');
}
