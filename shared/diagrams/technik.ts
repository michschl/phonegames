import { band, hint, INK, LINE, shape, type Diagram } from './base.ts';

/* Things people build: electric circuit, castle, bicycle, lever – and the storeys of a forest. */

const METAL = '#cfd5e1';
const METAL_SHADE = '#8a93a8';
const BRASS = '#e8b84a';
const WOOD = '#e6c08a';
const WIRE = '#e2574c';
const DARK = '#59627a';

/** A box with the dark outline. */
const box = (x: number, y: number, width: number, height: number, fill: string, round = 0, more = '') =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="${round}" fill="${fill}" ${LINE} ${more}/>`;
/** A disc with the dark outline. */
const disc = (x: number, y: number, radius: number, fill: string, more = '') => `<circle cx="${x}" cy="${y}" r="${radius}" fill="${fill}" ${LINE} ${more}/>`;
/** The head of a screw that holds a wire. */
const screw = (x: number, y: number) => disc(x, y, 5, METAL) + hint(`M${x - 3},${y + 2} L${x + 3},${y - 2}`, INK, 1.4);

const STROMKREIS: Diagram = {
  id: 'stromkreis',
  title: 'Ein einfacher Stromkreis',
  keywords: ['stromkreis', 'elektrizität', 'glühlampe', 'glühbirne', '=batterie', 'stromquelle', 'nichtleiter'],
  width: 400,
  height: 330,
  art: [
    // Three wires make one loop: battery – lamp – switch – battery.
    band('M150,77 C74,69 32,150 36,226 C38,258 44,278 52,292', WIRE, 4),
    band('M148,293 C180,306 226,306 258,293', WIRE, 4),
    band('M250,71 C330,63 372,150 368,226 C366,258 364,278 362,292', WIRE, 4),
    // The flat battery: the short strip is the plus pole, the long one the minus pole.
    box(163, 56, 18, 44, BRASS, 2),
    box(219, 38, 18, 62, BRASS, 2),
    box(150, 92, 100, 98, '#4f86d9', 7),
    shape('M150,138 H250 V172 H150 Z', '#ffd45e'),
    hint('M165,118 H179 M172,111 V125 M221,118 H235', '#ffffff', 3.6),
    // Clips hold the wires on the poles.
    box(146, 71, 28, 12, DARK, 4),
    box(226, 65, 28, 12, DARK, 4),
    // The lamp: glass bulb with its wire, screwed into a holder on a small board. The switch is open, so the
    // glass is clear, not glowing yellow.
    box(40, 296, 120, 18, WOOD, 4),
    box(44, 288, 42, 8, BRASS, 2),
    box(114, 288, 42, 8, BRASS, 2),
    shape('M91,246 C91,234 72,228 72,208 C72,192 85,180 100,180 C115,180 128,192 128,208 C128,228 109,234 109,246 Z', '#eef3fa'),
    hint('M80,204 C81,196 87,189 95,187', '#ffffff', 3),
    hint('M96,246 L93,214 M104,246 L107,214', INK, 1.4),
    hint('M93,214 l2.3,-5 l2.3,5 l2.4,-5 l2.3,5 l2.4,-5 l2.3,5', INK, 1.4),
    box(89, 244, 22, 24, METAL, 2),
    hint('M90,250 L110,253 M90,256 L110,259 M90,262 L110,265', METAL_SHADE, 1.6),
    box(82, 266, 36, 30, '#9aa5bd', 3),
    screw(52, 292),
    screw(148, 292),
    // The switch: a lever that turns on the left post; pressed down it touches the right post.
    box(250, 296, 120, 18, WOOD, 4),
    box(252, 288, 40, 8, BRASS, 2),
    box(328, 288, 40, 8, BRASS, 2),
    box(272, 268, 14, 22, METAL, 2),
    box(334, 276, 14, 14, METAL, 2),
    hint('M341,276 V284', INK, 1.6),
    band('M279,274 L331,241', METAL, 6),
    disc(337, 237, 9, DARK),
    disc(279, 274, 3, INK),
    screw(258, 292),
    screw(362, 292),
  ].join(''),
  parts: [
    { id: 'batterie', name: 'Batterie', accepted: ['Stromquelle', 'Spannungsquelle', 'Flachbatterie'], info: 'Die Batterie ist die Stromquelle: Sie treibt den Strom durch den Stromkreis.', at: [202, 181], tag: [206, 240] },
    { id: 'pluspol', name: 'Pluspol', accepted: ['Plus', 'Plus-Pol', 'positiver Pol'], info: 'Der Pluspol ist einer der beiden Anschlüsse der Batterie, bezeichnet mit einem Plus (+). Bei der Flachbatterie ist es der kurze Metallstreifen.', at: [172, 63], tag: [128, 30] },
    { id: 'minuspol', name: 'Minuspol', accepted: ['Minus', 'Minus-Pol', 'negativer Pol'], info: 'Der Minuspol ist der andere Anschluss der Batterie, bezeichnet mit einem Minus (−). Bei der Flachbatterie ist es der lange Metallstreifen.', at: [228, 50], tag: [274, 28] },
    { id: 'schalter', name: 'Schalter', accepted: ['Hebelschalter'], info: 'Mit dem Schalter wird der Stromkreis geschlossen oder unterbrochen. Im Bild ist er offen: Es fliesst kein Strom, die Lampe leuchtet nicht.', at: [305, 258], tag: [300, 210] },
    { id: 'gluehlampe', name: 'Glühlampe', accepted: ['Lampe', 'Glühbirne', 'Birne', 'Lämpchen', 'Glühlämpchen', 'Glühbirnchen'], info: 'Fliesst Strom durch die Glühlampe, glüht ihr dünner Draht und sie leuchtet.', at: [118, 214], tag: [160, 214] },
    { id: 'leitung', name: 'Leitung', accepted: ['Kabel', 'Draht', 'Leiter', 'Leitungen', 'Stromkabel'], info: 'Die Leitungen verbinden die Teile. Ihr Metalldraht leitet den Strom, die Hülle aus Kunststoff isoliert.', at: [51, 141], tag: [104, 148] },
  ],
};

const STONE = '#d9dce5';
const STONE_SIDE = '#b4bac9';
const STONE_INSIDE = '#c6cbd7';
const ROOF = '#dc6a4f';
const ROOF_SIDE = '#b9523c';
const PLASTER = '#f6ead0';
const PLASTER_SIDE = '#dfcda6';
const GRASS = '#bfe09a';
const WATER = '#8fd0f2';
const YARD = '#eedfb6';
const EARTH = '#c9a877';
const EARTH_SIDE = '#ac8a5c';

/*
 * The castle is seen from the front right and from above. A point of it – x to the right, z into the
 * picture, h up – lands here on the page.
 */
const spot = (x: number, z: number, h: number): [number, number] => [Math.round((74 + x + 0.4 * z) * 10) / 10, Math.round((254 - h - 0.75 * z) * 10) / 10];
const corner = (x: number, z: number, h: number) => spot(x, z, h).join(',');
/** A flat face between points of the castle. */
const face = (points: [number, number, number][], fill: string, more = '') => shape(`M${points.map((p) => corner(...p)).join(' L')} Z`, fill, more);
/** A wall from the ground up, between two points of the ground plan, with merlons on top. */
const wall = (from: [number, number], to: [number, number], height: number, fill: string, merlons: number) => {
  const along = (t: number, h: number) => corner(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, h);
  const steps = merlons * 2 - 1;
  const top = Array.from({ length: steps }, (_, i) => {
    const h = i % 2 === 0 ? height + 9 : height;
    return `${along(i / steps, h)} L${along((i + 1) / steps, h)}`;
  });
  return shape(`M${along(0, 0)} L${top.join(' L')} L${along(1, 0)} Z`, fill);
};
/** A window or a door on a front face: from x1 to x2, from the height h1 up to h2, with a round top. */
const opening = (x1: number, x2: number, z: number, h1: number, h2: number, fill: string) => {
  const [left, bottom] = spot(x1, z, h1);
  const [right, top] = spot(x2, z, h2);
  const radius = (right - left) / 2;
  return shape(`M${left},${bottom} V${top + radius} A${radius},${radius} 0 0 1 ${right},${top + radius} V${bottom} Z`, fill);
};

const BURG: Diagram = {
  id: 'burg',
  title: 'Eine Burg im Mittelalter',
  keywords: ['=burg', 'ritterburg', 'burganlage', 'burgleben', 'burgenbau', 'bergfried', '=ritter', 'ritterzeit', 'rittertum'],
  width: 400,
  height: 340,
  art: [
    // The moat all around, the ground inside it, the courtyard.
    face([[-46, -58, 0], [216, -58, 0], [216, 186, 0], [-46, 186, 0]], GRASS),
    face([[-38, -50, 0], [208, -50, 0], [208, 178, 0], [-38, 178, 0]], WATER),
    hint(`M${corner(-20, -30, 0)} q5,-4 10,0 t10,0 M${corner(30, -36, 0)} q5,-4 10,0 t10,0 M${corner(120, -26, 0)} q5,-4 10,0 t10,0 M${corner(170, -38, 0)} q5,-4 10,0 t10,0 M${corner(188, 30, 0)} q5,-4 10,0 t10,0 M${corner(186, 100, 0)} q5,-4 10,0 t10,0 M${corner(-34, 40, 0)} q5,-4 10,0 t10,0 M${corner(-33, 110, 0)} q5,-4 10,0 t10,0`, '#d3eefc', 1.8),
    face([[-38, 178, 0], [208, 178, 0], [203.7, 178, -8], [-38, 178, -8]], EARTH),
    face([[-38, -50, 0], [-38, 178, 0], [-38, 178, -8], [-38, -39.3, -8]], EARTH),
    face([[182, -12, 0], [182, 152, 0], [182, 152, -8], [182, -12, -8]], EARTH_SIDE),
    face([[-12, -12, 0], [182, -12, 0], [182, -12, -8], [-12, -12, -8]], EARTH),
    face([[-12, -12, 0], [182, -12, 0], [182, 152, 0], [-12, 152, 0]], GRASS),
    face([[0, 0, 0], [170, 0, 0], [170, 140, 0], [0, 140, 0]], YARD),
    // The far wall and the left wall, seen from the inside.
    wall([0, 140], [170, 140], 24, STONE_INSIDE, 8),
    wall([0, 0], [0, 140], 24, STONE_INSIDE, 6),
    // The keep: the highest tower.
    wall([16, 134], [52, 134], 112, STONE_INSIDE, 3),
    wall([16, 100], [16, 134], 112, STONE_INSIDE, 3),
    face([[16, 100, 112], [52, 100, 112], [52, 134, 112], [16, 134, 112]], '#9aa1b3'),
    wall([52, 100], [52, 134], 112, STONE_SIDE, 3),
    wall([16, 100], [52, 100], 112, STONE, 3),
    opening(31, 37, 100, 76, 92, INK),
    opening(31, 37, 100, 40, 56, INK),
    hint(`M${corner(20, 100, 100)} h9 M${corner(40, 100, 64)} h9 M${corner(21, 100, 28)} h9 M${corner(41, 100, 14)} h8`, STONE_SIDE, 1.6),
    // The great hall with its roof.
    face([[162, 100, 0], [162, 136, 0], [162, 136, 42], [162, 118, 64], [162, 100, 42]], PLASTER_SIDE),
    face([[84, 100, 0], [162, 100, 0], [162, 100, 42], [84, 100, 42]], PLASTER),
    face([[82, 98, 42], [164, 98, 42], [164, 118, 65], [82, 118, 65]], ROOF),
    [94, 110, 126, 142].map((x) => opening(x, x + 8, 100, 20, 35, '#6d7fa3')).join(''),
    opening(117, 129, 100, 0, 15, '#8a5a3c'),
    // The wall on the right from outside, the wall in front, the gatehouse with the drawbridge.
    wall([170, 0], [170, 140], 24, STONE_SIDE, 7),
    wall([0, 0], [170, 0], 24, STONE, 7),
    hint(`M${corner(8, 0, 12)} h10 M${corner(26, 0, 6)} h10 M${corner(122, 0, 14)} h10 M${corner(140, 0, 7)} h10 M${corner(154, 0, 15)} h9`, STONE_SIDE, 1.6),
    face([[96, -8, 0], [96, 16, 0], [96, 16, 52], [96, -8, 52]], STONE_SIDE),
    face([[40, -8, 0], [96, -8, 0], [96, -8, 52], [40, -8, 52]], STONE),
    face([[98, -10, 52], [98, 18, 52], [68, 4, 74]], ROOF_SIDE),
    face([[38, -10, 52], [98, -10, 52], [68, 4, 74]], ROOF),
    opening(57, 79, -8, 0, 29, '#4d4038'),
    face([[57, -8, 0], [79, -8, 0], [79, -54, 0], [57, -54, 0]], '#c2935c'),
    hint(`M${corner(57, -20, 0)} L${corner(79, -20, 0)} M${corner(57, -31, 0)} L${corner(79, -31, 0)} M${corner(57, -42, 0)} L${corner(79, -42, 0)}`, '#8a6238', 1.4),
    hint(`M${corner(57, -8, 33)} L${corner(57, -52, 0)} M${corner(79, -8, 33)} L${corner(79, -52, 0)}`, INK, 1.6),
  ].join(''),
  parts: [
    { id: 'bergfried', name: 'Bergfried', accepted: ['Hauptturm', 'Turm', 'Burgturm', 'Wehrturm'], info: 'Der Bergfried ist der höchste und stärkste Turm der Burg. Von oben überblickten die Wächter das Land.', at: [154, 113], tag: [74, 60] },
    { id: 'palas', name: 'Palas', accepted: ['Wohngebäude', 'Wohnhaus', 'Wohnbau'], info: 'Der Palas ist das Wohngebäude des Burgherrn. Im grossen Saal wurde gegessen und gefeiert.', at: [283, 130], tag: [330, 50] },
    { id: 'ringmauer', name: 'Ringmauer', accepted: ['Burgmauer', 'Mauer', 'Wehrmauer'], info: 'Die dicke Ringmauer umgibt die ganze Burg und schützt sie vor Angreifern.', at: [266, 206], tag: [358, 238] },
    { id: 'zinnen', name: 'Zinnen', accepted: ['Zinne'], info: 'Hinter den Zinnen fanden die Verteidiger Deckung. Durch die Lücken dazwischen schossen sie auf die Angreifer.', at: [81, 226], tag: [32, 190] },
    { id: 'torhaus', name: 'Torhaus', accepted: ['Burgtor', 'Tor', 'Torturm'], info: 'Das Torhaus schützt den Eingang, die schwächste Stelle der Burg. Das Tor liess sich fest verschliessen.', at: [159, 220], tag: [172, 322] },
    { id: 'zugbruecke', name: 'Zugbrücke', accepted: ['Brücke'], info: 'Die Zugbrücke führt über den Graben zum Tor. Bei Gefahr wurde sie an Ketten hochgezogen.', at: [126, 284], tag: [96, 322] },
    { id: 'burggraben', name: 'Burggraben', accepted: ['Graben', 'Wassergraben'], info: 'Der Burggraben umgibt die Burg und hält Angreifer von der Mauer fern. Manche Gräben waren mit Wasser gefüllt, andere trocken.', at: [226, 281], tag: [252, 322] },
    { id: 'burghof', name: 'Burghof', accepted: ['Hof', 'Innenhof'], info: 'Im Burghof spielte sich der Alltag ab. Hier standen oft der Brunnen, Ställe und Werkstätten.', at: [188, 193], tag: [198, 46] },
  ],
};

const FRAME = '#3f8fd8';
const RED = '#e5484d';
const YELLOW = '#ffd23e';
const LEATHER = '#a06a44';
const GREY = '#9aa3b8';

/** A wheel: tyre, rim, spokes and hub. */
const wheel = (x: number, y: number) => {
  const spokes = Array.from({ length: 14 }, (_, i) => {
    const angle = (i * Math.PI) / 7 + 0.2;
    return `M${x},${y} L${(x + 47 * Math.cos(angle)).toFixed(1)},${(y + 47 * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');
  return (
    hint(spokes, '#a9b0c2', 1) +
    `<circle cx="${x}" cy="${y}" r="56" fill="none" stroke="#5d5872" stroke-width="8"/>` +
    `<circle cx="${x}" cy="${y}" r="60" fill="none" stroke="${INK}" stroke-width="2"/>` +
    `<circle cx="${x}" cy="${y}" r="49.5" fill="none" stroke="${METAL}" stroke-width="4"/>` +
    `<circle cx="${x}" cy="${y}" r="52" fill="none" stroke="${INK}" stroke-width="1.6"/>` +
    `<circle cx="${x}" cy="${y}" r="47.4" fill="none" stroke="${INK}" stroke-width="1.2"/>`
  );
};
/** A pedal seen from the side, with a yellow reflector in front and behind. */
const pedal = (x: number, y: number) => box(x - 11, y - 3.5, 22, 7, GREY, 2) + box(x - 13, y - 3.5, 5, 7, YELLOW, 1.5) + box(x + 8, y - 3.5, 5, 7, YELLOW, 1.5);
/** A rim brake: the body sits on the frame over the tyre, its pad presses on the rim. */
const brake = (x: number, y: number, turn: number, pad: string) =>
  band(pad, '#3d3850', 3.4) + `<rect x="-5.5" y="-11" width="11" height="22" rx="3.5" fill="${METAL}" ${LINE} transform="translate(${x} ${y}) rotate(${turn})"/>`;

const VELO: Diagram = {
  id: 'velo',
  title: 'Das verkehrssichere Velo',
  keywords: ['=velo', 'velofahr', 'veloprüfung', 'veloausrüstung', 'fahrrad', 'fahrräder', 'radfahr'],
  width: 400,
  height: 320,
  art: [
    wheel(106, 220),
    wheel(298, 220),
    // Mudguards.
    band('M164,193 A64,64 0 0 0 44.2,236.6', METAL, 2.4),
    band('M334.7,167.6 A64,64 0 0 0 240,247', METAL, 2.4),
    // The crank and the pedal of the far side.
    band('M178,226 L169,197', METAL_SHADE, 4),
    pedal(169, 197),
    // The frame: seat stays and chain stays, then the triangle of top tube, down tube and seat tube; the fork.
    band('M154,130 L106,220', FRAME, 4),
    band('M178,226 L106,220', FRAME, 4),
    band('M270,144 Q280,186 298,220', FRAME, 5),
    band('M149,107 L154,128', METAL, 4.4),
    band('M261,114 L257,95', METAL, 4.4),
    band('M154,128 L262,119', FRAME, 6),
    band('M268,141 L178,226', FRAME, 6),
    band('M178,226 L154,128', FRAME, 6),
    band('M262,116 L270,144', FRAME, 8.4),
    // Chain: from the chainring at the pedals back to the sprocket of the rear wheel.
    disc(106, 220, 7, METAL),
    disc(178, 226, 15, METAL),
    disc(178, 226, 9, '#ffffff'),
    `<path d="M177.3,209 L105.7,212 A8,8 0 0 0 104.3,227.8 L174.5,242.6 A17,17 0 1 0 177.3,209 Z" fill="none" stroke="${INK}" stroke-width="3.4" stroke-dasharray="3.6 2.2" stroke-linejoin="round"/>`,
    disc(106, 220, 3, INK),
    disc(298, 220, 4, METAL),
    band('M178,226 L187,255', METAL, 4),
    disc(178, 226, 3.4, INK),
    pedal(187, 255),
    // Brakes on both wheels, with their cables.
    hint('M236,91 C258,104 284,120 276,152', INK, 1.4),
    hint('M139,157 C141,146 147,137 156,132', INK, 1.4),
    brake(275.3, 163, -16, 'M271.8,175.9 L284.6,170.5'),
    brake(134.7, 166.2, 27.6, 'M123.9,172.9 L135.1,178.9'),
    // Saddle, with the red rear light on the seat post below it.
    shape('M118,96 C117,90 126,88 136,90 C150,92 166,93 180,96 C183,97 182,100 178,100 C168,100 158,100 150,101 C142,103 132,106 124,105 C120,104 118,100 118,96 Z', LEATHER),
    box(136, 109, 12, 13, GREY, 2),
    shape('M136,108 H131 C126,109 126,122 131,123 H136 Z', RED),
    hint('M122,109 l-8,-4 M121,115.5 h-10 M122,122 l-8,4', RED, 2.2),
    // The red reflector at the back, the white one in front.
    box(31, 205, 10, 19, RED, 3),
    hint('M34,210.5 h4 M34,214.5 h4 M34,218.5 h4', '#f7a3a5', 1.2),
    box(272, 123, 7, 13, '#ffffff', 2.5),
    // Handlebar with grip and brake lever, bell and the white front light.
    band('M257,95 L273,91', METAL, 2.6),
    band('M246,86 C240,92 230,92 222,89', METAL, 2.2),
    band('M257,95 C255,87 250,82 242,81', METAL, 4),
    band('M242,81 L220,80', LEATHER, 6.4),
    disc(250, 74, 7.5, '#e6eaf2'),
    hint('M245.5,72 a5,5 0 0 1 4.5,-3.6', '#ffffff', 1.8),
    hint('M257,73 l5,-3', INK, 2),
    box(273, 83, 16, 14, GREY, 3),
    shape('M289,82 C297,83 297,97 289,98 Z', '#fff3b0'),
    hint('M301,83 l8,-4 M302,90 h10 M301,97 l8,4', '#f2b134', 2.2),
  ].join(''),
  parts: [
    { id: 'lenker', name: 'Lenker', accepted: ['Lenkstange', 'Velolenker'], info: 'Mit dem Lenker steuerst du das Velo. An ihm sitzen die Bremshebel und die Glocke.', at: [231, 80], tag: [206, 40] },
    { id: 'sattel', name: 'Sattel', accepted: ['Velosattel'], info: 'Auf dem Sattel sitzt du. Seine Höhe lässt sich verstellen, damit das Velo zu deiner Grösse passt.', at: [146, 97], tag: [146, 40] },
    { id: 'vorderradbremse', name: 'Vorderradbremse', accepted: ['Vorderbremse', 'Bremse vorne', 'Bremse vorn', 'vordere Bremse'], info: 'Die Vorderradbremse bremst das Vorderrad. Ein Velo braucht zwei Bremsen: eine für das Vorderrad und eine für das Hinterrad.', at: [275, 163], tag: [346, 106] },
    { id: 'hinterradbremse', name: 'Hinterradbremse', accepted: ['Hinterbremse', 'Bremse hinten', 'hintere Bremse', 'Rücktrittbremse'], info: 'Die Hinterradbremse bremst das Hinterrad. Zusammen mit der Vorderradbremse bringt sie das Velo sicher zum Stehen.', at: [135, 166], tag: [84, 134] },
    { id: 'vorderlicht', name: 'Vorderlicht', accepted: ['Scheinwerfer', 'Lampe', 'weisses Licht', 'Licht vorne', 'Frontlicht', 'Velolampe'], info: 'Das Vorderlicht leuchtet weiss. Bei Dunkelheit, schlechter Sicht und im Tunnel muss es brennen.', at: [281, 90], tag: [334, 62] },
    { id: 'ruecklicht', name: 'Rücklicht', accepted: ['rotes Licht', 'Schlusslicht', 'Licht hinten', 'Hinterlicht'], info: 'Das Rücklicht leuchtet rot. Im Dunkeln sehen dich so alle, die von hinten kommen.', at: [132, 116], tag: [70, 78] },
    { id: 'rueckstrahler', name: 'Rückstrahler', accepted: ['Reflektor', 'Katzenauge', 'roter Rückstrahler', 'Rückstrahler hinten'], info: 'Der rote Rückstrahler leuchtet nicht selbst: Er wirft das Licht der Autoscheinwerfer zurück.', at: [36, 215], tag: [26, 160] },
    { id: 'pedal', name: 'Pedal', accepted: ['Pedale', 'Pedalen', 'Tretpedal'], info: 'Über die Pedale treibst du das Velo an. Ihre gelben Rückstrahler machen dich im Dunkeln sichtbar.', at: [187, 255], tag: [222, 302] },
    { id: 'kette', name: 'Kette', accepted: ['Velokette', 'Fahrradkette', 'Antriebskette'], info: 'Die Kette überträgt die Kraft vom Kettenblatt bei den Pedalen auf das Hinterrad.', at: [142, 236], tag: [150, 302] },
    { id: 'glocke', name: 'Glocke', accepted: ['Klingel', 'Veloglocke', 'Veloklingel'], info: 'Mit der Glocke machst du andere rechtzeitig auf dich aufmerksam.', at: [250, 74], tag: [264, 34] },
  ],
};

const SOIL = '#a98060';
const ROOT = '#f3e2c0';
const BARK = '#a8784f';
const BARK_DARK = '#7c5536';
const CROWN = '#5fae62';
const CROWN_LIGHT = '#8fcf8c';
const SPRUCE = '#3d8a63';
const SHRUB = '#9bd67e';
const FERN = '#4fae6a';
const MOSS = '#b5dc4e';

/** A frond of a fern: it rises from the foot of the plant and bends over to its tip; the edge is cut into leaflets. */
const frond = (x: number, y: number, tipX: number, tipY: number) => {
  const midX = x + (tipX - x) * 0.3;
  const midY = y + (tipY - y) * 0.95 - 8;
  const left: string[] = [];
  const right: string[] = [];
  for (let i = 0; i <= 14; i++) {
    const t = 0.08 + (0.9 * i) / 14;
    const px = (1 - t) * (1 - t) * x + 2 * (1 - t) * t * midX + t * t * tipX;
    const py = (1 - t) * (1 - t) * y + 2 * (1 - t) * t * midY + t * t * tipY;
    const dx = 2 * (1 - t) * (midX - x) + 2 * t * (tipX - midX);
    const dy = 2 * (1 - t) * (midY - y) + 2 * t * (tipY - midY);
    const length = Math.hypot(dx, dy);
    const reach = 6.4 * Math.sin(Math.PI * t) ** 0.6 * (1 - 0.3 * t) * (i % 2 === 0 ? 0.45 : 1);
    left.push(`${(px - (dy / length) * reach).toFixed(1)},${(py + (dx / length) * reach).toFixed(1)}`);
    right.unshift(`${(px + (dy / length) * reach).toFixed(1)},${(py - (dx / length) * reach).toFixed(1)}`);
  }
  return `<path d="M${x},${y} L${left.join(' L')} L${tipX},${tipY} L${right.join(' L')} Z" fill="${FERN}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>` + hint(`M${x},${y} Q${midX},${midY} ${tipX},${tipY}`, '#2f7a48', 1.2);
};
const fern = (x: number, y: number, tips: [number, number][]) => tips.map(([tipX, tipY]) => frond(x, y, tipX, tipY)).join('');
/** A flower on its stalk, with two leaves. */
const flower = (x: number, y: number, top: number, petals: string) =>
  hint(`M${x},${y} V${top}`, '#3f9d5a', 2) +
  `<path d="M${x},${y - 8} q-9,-1 -11,-8 q9,-1 11,8 Z M${x},${y - 12} q9,-1 11,-8 q-9,-1 -11,8 Z" fill="${FERN}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>` +
  [0, 72, 144, 216, 288].map((turn) => `<circle cx="${x}" cy="${top - 4.6}" r="3.4" fill="${petals}" stroke="${INK}" stroke-width="1.2" transform="rotate(${turn} ${x} ${top})"/>`).join('') +
  `<circle cx="${x}" cy="${top}" r="2.6" fill="#ffd23e" stroke="${INK}" stroke-width="1.2"/>`;
/** A cushion of moss on the ground. */
const moss = (x: number, y: number, width: number, height = 14) =>
  shape(`M${x},${y} C${x + 1},${y - height * 0.8} ${x + width * 0.4},${y - height} ${x + width * 0.5},${y - height * 0.6} C${x + width * 0.6},${y - height} ${x + width - 1},${y - height * 0.8} ${x + width},${y} Z`, MOSS);
/** A mushroom: stalk and cap. */
const mushroom = (x: number, y: number, cap: string, dots: boolean) =>
  shape(`M${x - 3},${y} L${x - 2.4},${y - 13} H${x + 2.4} L${x + 3},${y} Z`, '#fbf4e2') +
  shape(`M${x - 12},${y - 12} C${x - 10},${y - 25} ${x + 10},${y - 25} ${x + 12},${y - 12} Z`, cap) +
  (dots ? [[-6, -16], [0, -19.5], [6, -16], [-1, -14.6]].map(([dx, dy]) => `<circle cx="${x + dx!}" cy="${y + dy!}" r="1.5" fill="#ffffff"/>`).join('') : '');
/** A fallen leaf. */
const leaf = (x: number, y: number, turn: number, fill: string) =>
  `<ellipse cx="${x}" cy="${y}" rx="5.4" ry="2.5" fill="${fill}" stroke="${INK}" stroke-width="1.2" transform="rotate(${turn} ${x} ${y})"/>`;
/** The roots of a tree in the soil. */
const roots = (x: number, y: number, reach: number) =>
  band(`M${x - 2},${y} C${x - reach * 0.3},${y + 12} ${x - reach * 0.7},${y + 14} ${x - reach},${y + 22}`, ROOT, 3) +
  band(`M${x + 2},${y} C${x + reach * 0.3},${y + 12} ${x + reach * 0.7},${y + 16} ${x + reach},${y + 26}`, ROOT, 3) +
  band(`M${x},${y} C${x + 3},${y + 14} ${x - 3},${y + 26} ${x + 2},${y + 40}`, ROOT, 3) +
  hint(`M${x - reach * 0.6},${y + 14} l-4,10 M${x + reach * 0.6},${y + 15} l2,12 M${x - 1},${y + 22} l-9,8 M${x + 1},${y + 28} l8,7`, ROOT, 1.6);

const WALD: Diagram = {
  id: 'wald',
  title: 'Die Stockwerke des Waldes',
  things: 'Stockwerke',
  keywords: ['wald als lebensraum', 'tiere im wald', 'pflanzen im wald', 'tiere des waldes', 'waldboden', 'waldstockwerk', 'stockwerke des waldes', 'lebensraum wald', 'ökosystem wald', 'waldtier', 'mischwald', 'laubwald', 'nadelwald', 'krautschicht', 'strauchschicht', 'baumschicht', 'moosschicht'],
  width: 400,
  height: 360,
  art: [
    // The soil with the roots of the trees and shrubs.
    shape('M8,292 H346 V342 C290,350 70,350 8,342 Z', SOIL),
    `<ellipse cx="96" cy="330" rx="7" ry="4.4" fill="#cfc6bd" ${LINE}/><ellipse cx="226" cy="334" rx="6" ry="4" fill="#cfc6bd" ${LINE}/>`,
    roots(54, 294, 30),
    roots(166, 294, 40),
    roots(276, 294, 34),
    band('M328,294 C331,304 335,311 339,323', ROOT, 3),
    band('M214,294 C210,304 204,308 198,314', ROOT, 2.4),
    // The tall trees: their trunks, then their crowns.
    band('M54,296 V134', BARK, 7),
    band('M166,296 V110', BARK, 11),
    band('M276,296 V110', BARK, 11),
    hint('M163,270 v-14 M169,236 v-16 M164,190 v-12 M273,262 v-14 M279,226 v-14 M274,180 v-12', BARK_DARK, 1.6),
    shape('M222,102 C202,98 200,72 216,64 C210,42 232,24 252,32 C260,12 294,12 300,32 C322,26 338,46 328,66 C344,76 338,102 318,102 C306,118 282,114 274,106 C260,118 232,116 222,102 Z', '#4f9f58'),
    hint('M232,74 c6,-10 18,-12 26,-6 M276,52 c8,-8 20,-6 26,2 M290,88 c8,-6 18,-4 22,4 M246,96 c6,-4 12,-4 16,0', CROWN_LIGHT, 2),
    shape('M112,104 C92,100 90,74 106,66 C100,44 122,26 142,34 C150,14 184,14 190,34 C212,28 228,48 218,68 C234,78 228,104 208,104 C196,120 172,116 164,108 C150,120 122,118 112,104 Z', CROWN),
    hint('M120,78 c6,-10 18,-12 26,-6 M164,52 c8,-8 20,-6 26,2 M180,90 c8,-6 18,-4 22,4 M132,98 c6,-4 12,-4 16,0', CROWN_LIGHT, 2),
    shape('M54,14 L76,60 L66,57 L86,104 L74,101 L94,150 L54,142 L14,150 L34,101 L22,104 L42,57 L32,60 Z', SPRUCE),
    hint('M54,40 v14 M46,84 l-6,10 M62,84 l6,10 M44,128 l-8,12 M64,128 l8,12 M54,112 v18', '#2c6b4b', 1.6),
    // Shrubs and a young tree.
    hint('M214,292 L198,226 M214,292 L208,220 M215,292 L221,220 M216,292 L231,226', BARK_DARK, 2.4),
    shape('M188,224 C176,220 176,200 188,196 C184,180 200,166 214,174 C226,162 246,174 242,192 C254,200 250,222 238,224 C228,234 200,234 188,224 Z', SHRUB),
    hint('M196,202 c4,-6 12,-8 18,-4 M222,190 c6,-4 12,-2 14,4 M206,220 c6,-4 14,-4 20,0', '#c9ecb4', 2),
    hint('M327,292 L308,214 M328,292 L317,210 M329,292 L326,210 M330,292 L335,214', BARK_DARK, 2.4),
    shape('M296,210 C286,206 286,188 296,184 C292,168 306,156 318,164 C328,154 344,166 340,182 C348,190 344,208 334,210 C326,218 304,218 296,210 Z', SHRUB),
    [[304, 192], [316, 178], [330, 186], [322, 202], [308, 204], [334, 198]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6" fill="#e5484d" stroke="${INK}" stroke-width="1.2"/>`).join(''),
    box(109, 280, 6, 14, BARK, 1),
    shape('M112,196 L126,226 L119,224 L132,254 L124,252 L138,282 L86,282 L100,252 L92,254 L105,224 L98,226 Z', '#58a877'),
    // On the ground: fallen leaves, moss and fungi.
    leaf(40, 290, -12, '#d99a4e') + leaf(100, 290, 10, '#c9783a') + leaf(128, 291, -8, '#e0b060') + leaf(182, 290, 14, '#d99a4e') + leaf(266, 290, -10, '#c9783a') + leaf(306, 291, 8, '#e0b060'),
    moss(62, 292, 28),
    moss(220, 292, 28),
    moss(316, 292, 28, 18),
    mushroom(146, 292, '#e5484d', true),
    mushroom(238, 292, '#b9783f', false),
    // Herbs: ferns, grass and flowers.
    fern(29, 291, [[6, 262], [19, 239], [38, 239], [52, 262]]),
    fern(294, 291, [[271, 262], [284, 239], [303, 239], [317, 262]]),
    hint('M186,292 q-6,-14 -11,-22 M187,292 q-1,-16 -3,-30 M188,292 q4,-14 9,-24 M189,292 q8,-10 15,-14', '#3f9d5a', 2),
    flower(78, 292, 258, '#ffffff'),
    flower(92, 292, 266, '#ffffff'),
    flower(256, 292, 258, '#b79cf0'),
    // The storeys, from the roots up to the crowns.
    hint('M350,12 h8 v120 h-8 M350,138 h8 v82 h-8 M350,226 h8 v38 h-8 M350,270 h8 v20 h-8 M350,296 h8 v50 h-8', INK, 1.6),
  ].join(''),
  parts: [
    { id: 'wurzelschicht', name: 'Wurzelschicht', accepted: ['Wurzelstockwerk', 'Wurzeln', 'Wurzelbereich', 'Wurzelraum'], info: 'In der Wurzelschicht halten sich die Pflanzen fest und nehmen Wasser und Nährstoffe auf. Hier leben Regenwürmer und Mäuse.', at: [337, 317], tag: [382, 322] },
    { id: 'moosschicht', name: 'Moosschicht', accepted: ['Bodenschicht', 'Moos- und Pilzschicht', 'Moosstockwerk', 'Moose', 'Moos'], info: 'Die Moosschicht bedeckt den Waldboden: Moose, Pilze und abgefallenes Laub. Hier leben Schnecken, Käfer und Asseln.', at: [333, 284], tag: [382, 280] },
    { id: 'krautschicht', name: 'Krautschicht', accepted: ['Kräuter', 'Krautstockwerk', 'Kräuterschicht'], info: 'In der Krautschicht wachsen Farne, Gräser und Blumen. Sie werden etwa bis einen Meter hoch.', at: [298, 249], tag: [382, 244] },
    { id: 'strauchschicht', name: 'Strauchschicht', accepted: ['Sträucher', 'Strauchstockwerk', 'Büsche'], info: 'Die Strauchschicht reicht bis etwa fünf Meter hoch: Sträucher wie Hasel und Holunder und junge Bäume. Viele Vögel nisten hier.', at: [320, 190], tag: [382, 180] },
    { id: 'baumschicht', name: 'Baumschicht', accepted: ['Kronenschicht', 'Baumkronen', 'Kronen', 'Baumstockwerk', 'Kronendach'], info: 'Die Baumschicht ist das oberste Stockwerk: die Kronen der hohen Bäume. Sie fangen das meiste Licht ab.', at: [322, 74], tag: [382, 72] },
  ],
};

const LOAD_ARM = '#4a7fd6';
const FORCE_ARM = '#f2a23a';

const HEBEL: Diagram = {
  id: 'hebel',
  title: 'Der zweiseitige Hebel',
  keywords: ['der hebel', 'ein hebel', 'zweiseitige hebel', 'zweiseitiger hebel', 'einseitige hebel', 'hebelgesetz', 'hebelwirkung', 'hebelarm', 'kraftarm', 'lastarm', '=wippe', 'einfache maschine'],
  width: 400,
  height: 300,
  art: [
    // The ground and the stand that carries the lever.
    box(30, 206, 340, 8, '#cfe3b4', 3),
    shape('M126,206 L150,158 L174,206 Z', '#b4bac9'),
    // Thin lines down from the load, the pivot and the force: between them the two arms are measured.
    `<path d="M80,164 V254 M150,216 V254 M330,164 V254" fill="none" stroke="#8a8fa3" stroke-width="1.4" stroke-dasharray="3 3"/>`,
    band('M84,244 H146', LOAD_ARM, 4),
    band('M154,244 H326', FORCE_ARM, 4),
    // The lever with its pivot.
    box(46, 150, 308, 12, '#dcae6c', 3),
    disc(150, 156, 7.5, YELLOW),
    // The load on the short side, the force on the long side.
    band('M73,108 C73,96 87,96 87,108', '#8d96ad', 3),
    shape('M54,150 L63,108 H97 L106,150 Z', '#8d96ad'),
    hint('M66,118 H94', '#b9c0d2', 2),
    hint('M84,238 V250 M146,238 V250 M154,238 V250 M326,238 V250', INK, 2),
    shape('M324,70 H336 V122 H346 L330,148 L314,122 H324 Z', RED),
  ].join(''),
  parts: [
    { id: 'drehpunkt', name: 'Drehpunkt', accepted: ['Drehachse', 'Achse', 'Auflagepunkt', 'Stützpunkt', 'Auflage'], info: 'Um den Drehpunkt dreht sich der Hebel. Beim zweiseitigen Hebel liegt er zwischen Last und Kraft.', at: [150, 156], tag: [176, 84] },
    { id: 'lastarm', name: 'Lastarm', accepted: [], info: 'Der Lastarm reicht vom Drehpunkt bis zur Stelle, an der die Last angreift.', at: [114, 244], tag: [102, 278] },
    { id: 'kraftarm', name: 'Kraftarm', accepted: [], info: 'Der Kraftarm reicht vom Drehpunkt bis zur Stelle, an der die Kraft angreift. Je länger er ist, desto weniger Kraft braucht es.', at: [240, 244], tag: [252, 278] },
    { id: 'last', name: 'Last', accepted: ['Gewicht', 'Gewichtskraft', 'Lastkraft'], info: 'Die Last ist das Gewicht, das mit dem Hebel gehoben oder bewegt wird.', at: [80, 134], tag: [34, 66] },
    { id: 'kraft', name: 'Kraft', accepted: ['Kraftaufwand', 'Muskelkraft'], info: 'Die Kraft drückt den Hebel auf dieser Seite nach unten. Auf der anderen Seite hebt sich dadurch die Last.', at: [330, 104], tag: [370, 56] },
  ],
};

export const TECHNIK: Diagram[] = [STROMKREIS, BURG, VELO, WALD, HEBEL];
