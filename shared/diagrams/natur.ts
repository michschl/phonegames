import { band, both, hint, INK, LINE, shape, type Diagram } from './base.ts';

/* Plants and animals: flowering plant, flower, insect, plant cell, fish. */

const round = (value: number) => Math.round(value * 10) / 10;

const STEM = '#a5d86e';
const LEAF = '#6fc264';
const LEAF_VEIN = '#3f8f46';
const PETAL = '#f9a8c8';
const POLLEN = '#ffd23f';
const ROOT = '#f6e7c6';
const ROOT_HAIR = '#8a6a45';
const SOIL = '#cfa57c';
const SOIL_DARK = '#b68a5e';

/** A leaf from its base to its tip, `half` wide at its widest place, with a midrib and side veins. */
const leaf = (bx: number, by: number, tx: number, ty: number, half: number) => {
  const dx = tx - bx;
  const dy = ty - by;
  const length = Math.hypot(dx, dy);
  const nx = -dy / length;
  const ny = dx / length;
  const p = (along: number, side: number) => `${round(bx + dx * along + nx * half * side)},${round(by + dy * along + ny * half * side)}`;
  const outline = `M${p(0, 0)} C${p(0.14, 1.3)} ${p(0.64, 1.2)} ${p(1, 0)} C${p(0.64, -1.2)} ${p(0.14, -1.3)} ${p(0, 0)} Z`;
  const veins = [
    [0.24, 0.6],
    [0.44, 0.58],
    [0.64, 0.42],
  ]
    .map(([along, side]) => `M${p(along!, 0)} L${p(along! + 0.12, side!)} M${p(along!, 0)} L${p(along! + 0.12, -side!)}`)
    .join(' ');
  return shape(outline, LEAF) + hint(`M${p(0, 0)} L${p(0.92, 0)} ${veins}`, LEAF_VEIN);
};

const PFLANZE: Diagram = {
  id: 'pflanze',
  title: 'Aufbau einer Blütenpflanze',
  keywords: ['blütenpflanze', 'samenpflanze', 'pflanzenteil', 'pflanzenorgan', 'pflanzenkunde', 'sprossachse', 'stängel', 'laubblatt', 'laubblätter', 'aufbau der pflanze', 'aufbau einer pflanze', 'aufbau von pflanzen', 'bau der pflanze', 'bau einer pflanze', 'teile der pflanze', 'teile einer pflanze'],
  width: 400,
  height: 400,
  art: [
    // The soil, cut open, with a few stones.
    shape('M52,292 C110,284 290,284 348,292 C354,328 334,362 292,366 L108,366 C66,362 46,328 52,292 Z', SOIL),
    [
      [84, 312], [112, 344], [146, 300], [300, 342], [322, 310], [236, 356], [168, 356], [262, 298],
    ]
      .map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="6" ry="4" fill="${SOIL_DARK}"/>`)
      .join(''),
    // The roots: side roots with their fine hairs branch off the main root.
    hint('M242,309 l10,-10 M258,316 l6,11 M230,333 l-3,11 M158,319 l-9,-9 M140,324 l-5,11 M172,343 l3,9', ROOT_HAIR, 1.8),
    band('M204,302 C226,304 250,316 276,314', ROOT, 3.4),
    band('M203,326 C222,330 238,342 258,344', ROOT, 3),
    band('M196,312 C174,312 150,326 124,322', ROOT, 3.4),
    band('M198,334 C182,338 166,348 146,348', ROOT, 3),
    shape('M192,288 C193,314 196,340 200,358 C204,340 207,314 208,288 Z', ROOT),
    // Side shoots and leaf stalks, then the leaves, then the stem in front of them.
    band('M201,164 C226,158 252,138 266,114', STEM, 4),
    band('M199,216 C172,214 140,196 124,176 C118,168 108,170 108,184', STEM, 4),
    band('M200,143 L186,136 M200,168 L214,171 M200,220 L186,225 M200,251 L214,253', STEM, 3),
    leaf(190, 138, 116, 100, 15),
    leaf(210, 170, 296, 192, 15),
    leaf(190, 223, 114, 264, 15),
    leaf(210, 252, 292, 264, 15),
    band('M200,290 C198,250 203,200 200,150 C199,125 200,108 200,90', STEM, 7),
    // The bud: still closed, wrapped in its green sepals.
    shape('M272,116 C255,108 256,84 272,66 C288,84 289,108 272,116 Z', PETAL, 'transform="rotate(18 268 114)"'),
    shape('M272,116 C255,108 255,90 262,78 C266,88 269,96 272,102 C275,96 278,88 282,78 C289,90 289,108 272,116 Z', LEAF, 'transform="rotate(18 268 114)"'),
    // The fruit, hanging where a flower was.
    `<circle cx="108" cy="200" r="16" fill="#e8504a" ${LINE}/>`,
    hint('M98,196 C99,190 103,187 108,186', '#f7a39f', 2.4),
    shape('M108,187 L97,182 L105,182 L108,174 L111,182 L119,182 Z', LEAF),
    // The flower on top.
    [0, 1, 2, 3, 4].map((i) => `<ellipse cx="200" cy="37" rx="14.5" ry="17" fill="${PETAL}" ${LINE} transform="rotate(${i * 72} 200 58)"/>`).join(''),
    `<circle cx="200" cy="58" r="10" fill="${POLLEN}" ${LINE}/>`,
  ].join(''),
  parts: [
    { id: 'bluete', name: 'Blüte', accepted: ['Blüten'], info: 'Die Blüte dient der Fortpflanzung: Nach der Bestäubung entsteht aus ihr eine Frucht mit Samen.', at: [222, 42], tag: [300, 30] },
    { id: 'knospe', name: 'Knospe', accepted: ['Blütenknospe', 'Knospen'], info: 'In der Knospe ist eine junge Blüte eingepackt. Später öffnet sie sich.', at: [283, 104], tag: [354, 92] },
    { id: 'frucht', name: 'Frucht', accepted: ['Früchte'], info: 'Die Frucht entsteht aus der Blüte. In ihr reifen die Samen heran.', at: [106, 204], tag: [34, 204] },
    { id: 'laubblatt', name: 'Laubblatt', accepted: ['Blatt', 'Blätter', 'Laubblätter'], info: 'In den grünen Laubblättern stellt die Pflanze mit Hilfe des Sonnenlichts Zucker her (Fotosynthese).', at: [266, 185], tag: [360, 166] },
    { id: 'sprossachse', name: 'Sprossachse', accepted: ['Stängel', 'Stengel', 'Stiel', 'Spross'], info: 'Die Sprossachse (der Stängel) trägt Blätter und Blüten. Sie leitet Wasser und Nährstoffe durch die Pflanze.', at: [200, 198], tag: [350, 238] },
    { id: 'hauptwurzel', name: 'Hauptwurzel', accepted: ['Wurzel', 'Pfahlwurzel'], info: 'Die Hauptwurzel wächst gerade nach unten und verankert die Pflanze im Boden.', at: [200, 320], tag: [200, 385] },
    { id: 'seitenwurzel', name: 'Seitenwurzel', accepted: ['Seitenwurzeln', 'Nebenwurzel', 'Nebenwurzeln', 'Wurzel', 'Wurzeln'], info: 'Die Seitenwurzeln zweigen von der Hauptwurzel ab. Mit feinen Wurzelhaaren nehmen sie Wasser und Mineralstoffe auf.', at: [261, 314], tag: [370, 328] },
  ],
};

const SEPAL = '#7cc66b';
const CUP = '#c3e596';
const OVARY = '#8fd07a';
const PETAL_PALE = '#fdeaf1';
const PETAL_SIDE = '#fbcfe0';

const BLUETE: Diagram = {
  id: 'bluete',
  title: 'Aufbau einer Blüte',
  keywords: ['=blüte', 'blütenpflanze', 'kirschblüte', 'blütenteile', 'blütenbau', 'bestäubung', 'staubblatt', 'staubblätter', 'fruchtknoten', 'kronblatt', 'kronblätter', 'kelchblatt', 'kelchblätter'],
  width: 400,
  height: 340,
  art: [
    // Two petals behind the cut.
    both(400, (x) => `<path d="M${x(184)},228 C${x(128)},196 ${x(96)},116 ${x(128)},62 C${x(148)},36 ${x(190)},44 ${x(202)},88 C${x(210)},138 ${x(202)},190 ${x(198)},228 Z" fill="${PETAL_PALE}" stroke="#eeb4c9" stroke-width="1.6" stroke-linejoin="round"/>`),
    both(400, (x) => hint(`M${x(186)},214 C${x(164)},170 ${x(150)},118 ${x(152)},72 M${x(178)},200 C${x(150)},166 ${x(130)},128 ${x(126)},96`, '#f6cddb')),
    // The stalk.
    band('M200,300 L200,346', STEM, 9),
    both(400, (x) =>
      [
        // Sepal, petal and three stamens on each side – all of them stand on the rim of the cup.
        shape(`M${x(142)},236 C${x(118)},238 ${x(96)},254 ${x(88)},280 C${x(112)},278 ${x(138)},268 ${x(150)},252 Z`, SEPAL),
        shape(`M${x(146)},238 C${x(108)},240 ${x(56)},230 ${x(30)},198 C${x(18)},174 ${x(36)},154 ${x(62)},156 C${x(100)},160 ${x(126)},190 ${x(144)},222 Z`, PETAL_SIDE),
        hint(`M${x(138)},226 C${x(108)},208 ${x(78)},188 ${x(50)},180 M${x(134)},232 C${x(108)},224 ${x(84)},214 ${x(60)},210`, '#f29bbd'),
        band(`M${x(143)},222 C${x(138)},190 ${x(124)},160 ${x(116)},130`, '#fdf6d8', 2.4),
        band(`M${x(150)},222 C${x(150)},180 ${x(144)},130 ${x(140)},100`, '#fdf6d8', 2.4),
        band(`M${x(157)},222 C${x(164)},190 ${x(168)},164 ${x(168)},140`, '#fdf6d8', 2.4),
        `<ellipse cx="${x(114)}" cy="123" rx="9" ry="6.5" fill="${POLLEN}" ${LINE} transform="rotate(${x(114) < 200 ? -30 : 30} ${x(114)} 123)"/>`,
        `<ellipse cx="${x(139)}" cy="93" rx="9" ry="6.5" fill="${POLLEN}" ${LINE} transform="rotate(${x(139) < 200 ? -12 : 12} ${x(139)} 93)"/>`,
        `<ellipse cx="${x(168)}" cy="133" rx="9" ry="6.5" fill="${POLLEN}" ${LINE}/>`,
        hint(`M${x(109)},120 L${x(119)},126 M${x(133)},92 L${x(145)},94 M${x(162)},133 H${x(174)}`, '#d99a1c', 1.6),
      ].join(''),
    ),
    // The receptacle, shaped like a cup; in it the ovary with the ovule, above it style and stigma.
    shape('M194,300 C160,296 138,264 138,222 L158,220 C160,248 174,270 200,270 C226,270 240,248 242,220 L262,222 C262,264 240,296 206,300 Z', CUP),
    band('M200,222 L200,102', '#d2ea9f', 5),
    `<ellipse cx="200" cy="244" rx="21" ry="26" fill="${OVARY}" ${LINE}/>`,
    `<ellipse cx="200" cy="252" rx="9" ry="12" fill="#fff5c2" ${LINE}/>`,
    `<ellipse cx="200" cy="95" rx="12" ry="7.5" fill="#e3ef9a" ${LINE}/>`,
    hint('M193,94 h0.1 M198,92 h0.1 M203,95 h0.1 M207,93 h0.1', '#8aa33a', 2),
  ].join(''),
  parts: [
    { id: 'kronblatt', name: 'Kronblatt', accepted: ['Kronblätter', 'Blütenblatt', 'Blütenblätter', 'Blütenkronblatt'], info: 'Die auffälligen Kronblätter locken mit ihrer Farbe Insekten an.', at: [74, 192], tag: [30, 112] },
    { id: 'kelchblatt', name: 'Kelchblatt', accepted: ['Kelchblätter', 'Kelch'], info: 'Die grünen Kelchblätter schützen die Blüte, solange sie noch eine Knospe ist.', at: [116, 262], tag: [32, 270] },
    { id: 'staubbeutel', name: 'Staubbeutel', accepted: ['Staubblatt', 'Staubblätter', 'Staubgefäss', 'Staubgefässe', 'Pollensack', 'Pollensäcke'], info: 'Im Staubbeutel entsteht der Blütenstaub (Pollen). Staubbeutel und Staubfaden bilden zusammen ein Staubblatt.', at: [261, 93], tag: [312, 34] },
    { id: 'staubfaden', name: 'Staubfaden', accepted: ['Staubfäden', 'Staubblatt', 'Staubblätter', 'Staubgefäss', 'Staubgefässe'], info: 'Der Staubfaden trägt den Staubbeutel. Zusammen bilden sie ein Staubblatt, einen männlichen Teil der Blüte.', at: [269.4, 175.2], tag: [364, 112] },
    { id: 'narbe', name: 'Narbe', accepted: [], info: 'Auf der klebrigen Narbe bleibt der Blütenstaub hängen – das ist die Bestäubung.', at: [203, 95], tag: [240, 26] },
    { id: 'griffel', name: 'Griffel', accepted: ['Stempel'], info: 'Der Griffel verbindet die Narbe mit dem Fruchtknoten. Alle drei zusammen bilden den Stempel, den weiblichen Teil der Blüte.', at: [200, 170], tag: [152, 26] },
    { id: 'fruchtknoten', name: 'Fruchtknoten', accepted: [], info: 'Im Fruchtknoten liegt die Samenanlage. Aus ihm entwickelt sich nach der Befruchtung die Frucht.', at: [190, 229], tag: [92, 318] },
    { id: 'samenanlage', name: 'Samenanlage', accepted: ['Samenanlagen', 'Samenanlage mit Eizelle'], info: 'In der Samenanlage liegt die Eizelle. Nach der Befruchtung entwickelt sich die Samenanlage zum Samen.', at: [203, 255], tag: [262, 322] },
    { id: 'bluetenboden', name: 'Blütenboden', accepted: ['Blütenbecher'], info: 'Auf dem Blütenboden sitzen alle Teile der Blüte. Bei der Kirschblüte hat er die Form eines Bechers.', at: [240, 264], tag: [340, 300] },
    { id: 'bluetenstiel', name: 'Blütenstiel', accepted: ['Stiel', 'Stängel'], info: 'Der Blütenstiel verbindet die Blüte mit dem Zweig.', at: [199, 322], tag: [148, 322] },
  ],
};

const CHITIN = '#8a5a3a';
const CHITIN_FAR = '#bfa594';
const WING = '#dff3fc';
const WING_VEIN = '#9fcbe6';

/** The striped abdomen of the insect: an egg shape with dark rings. */
const abdomen = (() => {
  const cx = 294;
  const cy = 162;
  const rx = 72;
  const ry = 34;
  const edge = (u: number) => round(ry * Math.sqrt(1 - (u / rx) ** 2));
  const ring = (from: number, to: number) =>
    `<path d="M${cx + from},${cy - edge(from)} A${rx},${ry} 0 0 1 ${cx + to},${cy - edge(to)} Q${cx + to + 7},${cy} ${cx + to},${cy + edge(to)} A${rx},${ry} 0 0 1 ${cx + from},${cy + edge(from)} Q${cx + from + 7},${cy} ${cx + from},${cy - edge(from)} Z" fill="${CHITIN}"/>`;
  return `<g transform="rotate(7 222 160)"><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#ffd75e"/>${ring(-46, -32)}${ring(-14, 0)}${ring(18, 32)}${ring(48, 58)}<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" ${LINE}/></g>`;
})();

const INSEKT: Diagram = {
  id: 'insekt',
  title: 'Körperbau eines Insekts',
  keywords: ['insekt', 'biene', 'wespe', '=hummel', 'facettenauge', 'gliederfüsser'],
  width: 400,
  height: 320,
  art: [
    // The three legs of the far side.
    band('M150,180 L118,206 L100,240 L88,244', CHITIN_FAR, 3.4),
    band('M176,186 L196,220 L192,258 L204,264', CHITIN_FAR, 3.4),
    band('M196,178 L238,208 L254,252 L268,258', CHITIN_FAR, 3.4),
    // Wings: the fore wing and the smaller hind wing – behind them the two wings of the far side.
    `<path d="M164,120 C176,74 244,26 316,32 C338,38 334,60 308,74 C266,96 206,114 172,122 Z" fill="#eef8fd" stroke="#8d88a0" stroke-width="1.6" stroke-linejoin="round" transform="rotate(-9 166 121)"/>`,
    `<path d="M184,124 C214,104 268,88 318,92 C336,96 332,112 312,116 C272,124 222,128 188,128 Z" fill="#eef8fd" stroke="#8d88a0" stroke-width="1.6" stroke-linejoin="round" transform="rotate(5 186 126)"/>`,
    `<path d="M184,124 C214,104 268,88 318,92 C336,96 332,112 312,116 C272,124 222,128 188,128 Z" fill="${WING}" fill-opacity="0.85" ${LINE}/>`,
    hint('M190,124 C230,112 276,102 316,102 M240,112 C256,112 280,116 300,116', WING_VEIN),
    `<path d="M164,120 C176,74 244,26 316,32 C338,38 334,60 308,74 C266,96 206,114 172,122 Z" fill="${WING}" fill-opacity="0.85" ${LINE}/>`,
    hint('M170,116 C204,78 262,48 318,44 M214,84 C244,80 280,74 306,62 M246,62 C262,68 276,78 284,84', WING_VEIN),
    // Feelers and mouth parts.
    band('M70,128 C62,104 48,88 30,82', CHITIN, 3),
    band('M80,124 C78,98 68,78 54,62', CHITIN, 3),
    shape('M62,180 C54,190 54,202 62,210 C68,202 70,192 70,182 Z', CHITIN),
    shape('M73,184 C71,196 75,206 83,210 C85,200 83,190 81,182 Z', CHITIN),
    // Neck and waist, then head, thorax (three segments) and abdomen.
    band('M106,158 L126,158', CHITIN, 7),
    band('M206,160 L226,162', CHITIN, 6),
    abdomen,
    `<ellipse cx="166" cy="156" rx="44" ry="36" fill="#e9914f" ${LINE}/>`,
    hint('M152,123 C144,144 144,170 152,190 M182,123 C190,144 190,170 182,190', '#b9652c', 1.8),
    `<ellipse cx="82" cy="156" rx="30" ry="33" fill="#f6c453" ${LINE}/>`,
    // The compound eye with its many facets.
    `<ellipse cx="92" cy="146" rx="12" ry="17" fill="#a8483f" ${LINE} transform="rotate(8 92 146)"/>`,
    hint('M86,136 L98,152 M84,144 L94,158 M92,132 L100,144 M99,137 L86,152 M96,132 L84,146 M100,146 L90,158', '#d98a80', 1),
    // The three legs of the near side.
    band('M142,184 L124,214 L112,250 L98,256', CHITIN, 4),
    band('M166,190 L176,226 L170,264 L156,270', CHITIN, 4),
    band('M190,184 L216,216 L226,262 L242,270', CHITIN, 4),
  ].join(''),
  parts: [
    { id: 'kopf', name: 'Kopf', accepted: [], info: 'Am Kopf sitzen die Augen, die Fühler und die Mundwerkzeuge.', at: [65, 160], tag: [24, 160] },
    { id: 'brust', name: 'Brust', accepted: ['Bruststück', 'Brustabschnitt', 'Brustteil', 'Thorax'], info: 'Die Brust ist der mittlere Körperteil. An ihr sitzen die sechs Beine und die Flügel.', at: [146, 146], tag: [138, 30] },
    { id: 'hinterleib', name: 'Hinterleib', accepted: ['Abdomen', 'Hinterkörper'], info: 'Im Hinterleib liegen wichtige Organe, zum Beispiel der Darm und die Fortpflanzungsorgane.', at: [304, 178], tag: [370, 240] },
    { id: 'fuehler', name: 'Fühler', accepted: ['Antenne', 'Antennen', 'Fühlerpaar'], info: 'Mit den zwei Fühlern riecht und tastet das Insekt.', at: [43, 88], tag: [26, 40] },
    { id: 'facettenauge', name: 'Facettenauge', accepted: ['Facettenaugen', 'Auge', 'Augen', 'Komplexauge', 'Netzauge'], info: 'Das Facettenauge besteht aus sehr vielen winzigen Einzelaugen.', at: [93, 142], tag: [108, 52] },
    { id: 'mundwerkzeuge', name: 'Mundwerkzeuge', accepted: ['Mundwerkzeug', 'Mundteile', 'Mund', 'Kiefer'], info: 'Mit den Mundwerkzeugen nimmt das Insekt Nahrung auf: Je nach Art beisst, leckt, saugt oder sticht es damit.', at: [63, 196], tag: [28, 232] },
    { id: 'fluegel', name: 'Flügel', accepted: ['Flügelpaar', 'Flügelpaare', 'Vorderflügel'], info: 'Die meisten Insekten haben vier Flügel, also zwei Paare. Sie sitzen an der Brust.', at: [286, 54], tag: [366, 40] },
    { id: 'bein', name: 'Bein', accepted: ['Beine', 'Beinpaar', 'Beinpaare', 'Laufbein', 'Laufbeine'], info: 'Insekten haben sechs Beine, also drei Beinpaare. Alle sitzen an der Brust.', at: [222, 242], tag: [296, 288] },
  ],
};

/** A box with round corners. */
const box = (x: number, y: number, width: number, height: number, radius: number) =>
  `M${x + radius},${y} H${x + width - radius} Q${x + width},${y} ${x + width},${y + radius} V${y + height - radius} Q${x + width},${y + height} ${x + width - radius},${y + height} H${x + radius} Q${x},${y + height} ${x},${y + height - radius} V${y + radius} Q${x},${y} ${x + radius},${y} Z`;

/** A chloroplast: a green lens with its stacks of membranes. */
const chloroplast = (x: number, y: number, angle: number) =>
  `<g transform="translate(${x} ${y}) rotate(${angle})"><ellipse cx="0" cy="0" rx="16" ry="9.5" fill="#6cc04a" ${LINE}/>${hint('M-9,-3 h6 M1,-3 h7 M-7,2.5 h7 M3,2.5 h5', '#2f7d2a', 2.2)}</g>`;

/** A mitochondrion: a small bean with its folded inner membrane. */
const mitochondrion = (x: number, y: number, angle: number) =>
  `<g transform="translate(${x} ${y}) rotate(${angle})"><ellipse cx="0" cy="0" rx="13" ry="7.5" fill="#f7a48f" ${LINE}/>${hint('M-8,0 l2.6,-3.6 l2.8,7.2 l2.8,-7.2 l2.8,7.2 l2.6,-3.6', '#c2452f', 1.4)}</g>`;

const ZELLE: Diagram = {
  id: 'zelle',
  title: 'Aufbau einer Pflanzenzelle',
  keywords: ['aufbau der zelle', 'aufbau einer zelle', 'aufbau von zellen', 'bau der zelle', 'pflanzenzelle', 'zellkern', 'zellwand', 'zellmembran', 'zellplasma', 'chloroplast', 'vakuole', 'zellbiologie', 'zellaufbau', 'zellorganell', 'zellbestandteil', 'zwiebelhaut'],
  width: 400,
  height: 320,
  art: [
    // The firm cell wall, the thin cell membrane right inside it, the cytoplasm.
    shape(box(62, 44, 276, 232, 30), '#b7d98b'),
    shape(box(76, 58, 248, 204, 18), '#fdf6d0'),
    band(box(78.6, 60.6, 242.8, 198.8, 16), '#f0883e', 3.6),
    // The large vacuole, filled with cell sap.
    shape('M176,102 C214,92 266,96 282,120 C296,150 292,204 274,226 C246,240 196,238 174,224 C156,208 172,188 170,164 C168,140 152,112 176,102 Z', '#cdeafd'),
    hint('M262,118 C276,138 278,170 272,196', '#ffffff', 3),
    // The nucleus.
    `<circle cx="118" cy="110" r="26" fill="#c9aee9" ${LINE}/>`,
    `<circle cx="124" cy="106" r="8" fill="#8f67c7"/>`,
    chloroplast(206, 80, -6),
    chloroplast(268, 80, 8),
    chloroplast(308, 152, 90),
    chloroplast(296, 240, -32),
    chloroplast(190, 247, 4),
    chloroplast(106, 240, 20),
    mitochondrion(160, 74, 12),
    mitochondrion(130, 164, 28),
    mitochondrion(240, 248, -8),
  ].join(''),
  parts: [
    { id: 'zellwand', name: 'Zellwand', accepted: [], info: 'Die feste Zellwand gibt der Pflanzenzelle Form und Halt. Tierzellen haben keine Zellwand.', at: [331, 112], tag: [374, 96] },
    { id: 'zellmembran', name: 'Zellmembran', accepted: ['Membran', 'Plasmamembran', 'Zellhaut', 'Zellhäutchen'], info: 'Die dünne Zellmembran umschliesst die Zelle. Sie regelt, welche Stoffe hinein- und hinausgelangen.', at: [78.6, 182], tag: [28, 176] },
    { id: 'zellkern', name: 'Zellkern', accepted: ['Kern', 'Nukleus', 'Nucleus'], info: 'Der Zellkern steuert die Vorgänge in der Zelle. Er enthält das Erbgut.', at: [108, 118], tag: [28, 84] },
    { id: 'zellplasma', name: 'Zellplasma', accepted: ['Zytoplasma', 'Cytoplasma', 'Plasma'], info: 'Das Zellplasma füllt die Zelle aus. Darin liegen der Zellkern und alle anderen Zellbestandteile.', at: [102, 200], tag: [28, 248] },
    { id: 'vakuole', name: 'Vakuole', accepted: ['Zellsaftvakuole', 'Zellsaftraum', 'Vakuolen'], info: 'Die Vakuole ist mit Zellsaft gefüllt: Wasser mit gelösten Stoffen. Prall gefüllt hält sie die Zelle straff.', at: [200, 146], tag: [234, 178] },
    { id: 'chloroplast', name: 'Chloroplast', accepted: ['Chloroplasten', 'Blattgrünkorn', 'Blattgrünkörner', 'Blattgrünkörperchen'], info: 'In den Chloroplasten (Blattgrünkörnern) läuft die Fotosynthese ab: Mit Licht stellt die Pflanze Zucker her.', at: [268, 80], tag: [296, 22] },
    { id: 'mitochondrium', name: 'Mitochondrium', accepted: ['Mitochondrien', 'Mitochondrie', 'Mitochondrion'], info: 'Die Mitochondrien sind die Kraftwerke der Zelle: Sie stellen aus Zucker Energie bereit.', at: [240, 248], tag: [266, 298] },
  ],
};

const FIN = '#f6a04d';
const FIN_RAY = '#c9702a';
const SCALE = '#6da9cf';

const FISCH: Diagram = {
  id: 'fisch',
  title: 'Körperbau eines Fisches',
  keywords: ['=fisch', 'knochenfisch', 'süsswasserfisch', 'raubfisch', 'friedfisch', 'fischart', 'rückenflosse', 'schwanzflosse', 'kiemendeckel', 'kiemenatmung', 'seitenlinienorgan'],
  width: 400,
  height: 300,
  art: [
    // Fins that grow out of the body: dorsal, tail, anal and pelvic fin.
    shape('M158,95 C166,58 204,46 232,54 C226,72 228,90 236,104 Z', FIN),
    hint('M172,92 C176,74 186,62 198,56 M190,94 C192,78 202,66 214,58 M210,96 C210,82 216,70 226,62', FIN_RAY),
    shape('M308,140 C330,126 352,106 374,90 C366,116 354,140 346,154 C354,168 366,192 374,218 C352,202 330,182 308,168 Z', FIN),
    hint('M318,148 C334,138 350,124 364,108 M320,154 H340 M318,160 C334,170 350,184 364,200', FIN_RAY),
    shape('M232,200 C238,232 264,240 282,230 C276,214 276,198 280,183 Z', FIN),
    hint('M244,204 C248,218 258,228 270,230 M258,198 C260,210 266,220 274,224', FIN_RAY),
    shape('M176,210 C172,236 190,250 206,244 C202,232 204,220 210,208 Z', FIN),
    hint('M186,214 C186,228 192,238 200,242', FIN_RAY),
    // The body.
    shape('M36,152 C54,118 104,92 168,92 C228,92 276,118 312,142 L312,166 C276,188 226,212 166,212 C104,212 56,188 36,152 Z', '#a9d6ee'),
    // The back is darker, the belly light.
    `<path d="M44,160 C68,180 120,194 170,194 C230,194 280,174 311,158 L311,166 C276,187 226,211 166,211 C108,211 62,190 44,160 Z" fill="#eaf6fb"/>`,
    `<path d="M43,143 C62,115 108,93 168,93 C228,93 276,118 311,142 L311,148 C274,128 226,108 168,108 C114,108 72,122 47,145 Z" fill="#8cc3e4"/>`,
    `<path d="M36,152 C54,118 104,92 168,92 C228,92 276,118 312,142 L312,166 C276,188 226,212 166,212 C104,212 56,188 36,152 Z" fill="none" ${LINE}/>`,
    // Scales, and the lateral line from the gill cover to the tail.
    hint('M132,120 q8,6 0,14 M152,114 q8,6 0,14 M172,112 q8,6 0,14 M192,112 q8,6 0,14 M212,114 q8,6 0,14 M232,118 q8,6 0,14 M252,124 q8,6 0,14 M142,164 q8,6 0,14 M162,166 q8,6 0,14 M182,168 q8,6 0,14 M202,168 q8,6 0,14 M222,166 q8,6 0,14 M242,162 q8,6 0,14 M262,158 q8,6 0,14', SCALE),
    `<path d="M112,148 C160,140 240,144 306,154" fill="none" stroke="${INK}" stroke-width="2" stroke-dasharray="6 4" stroke-linecap="round"/>`,
    // Gill cover, pectoral fin, eye and mouth.
    shape('M86,118 C104,114 120,134 120,154 C120,174 108,188 93,192 C98,172 97,144 86,118 Z', '#86bfdf'),
    shape('M110,170 C128,174 146,186 152,202 C134,204 116,196 108,184 Z', FIN),
    hint('M116,178 C128,184 138,192 144,198', FIN_RAY),
    `<circle cx="66" cy="138" r="10" fill="#ffffff" ${LINE}/><circle cx="65" cy="138" r="4.6" fill="${INK}"/>`,
    hint('M38,156 C46,161 55,161 62,157', INK, 2),
    `<circle cx="50" cy="143" r="1.6" fill="${INK}"/>`,
  ].join(''),
  parts: [
    { id: 'rueckenflosse', name: 'Rückenflosse', accepted: [], info: 'Die Rückenflosse hält den Fisch aufrecht, damit er nicht zur Seite kippt.', at: [204, 74], tag: [190, 24] },
    { id: 'schwanzflosse', name: 'Schwanzflosse', accepted: ['Schwanz'], info: 'Die Schwanzflosse treibt den Fisch an: Mit kräftigen Schlägen schwimmt er vorwärts.', at: [332, 154], tag: [372, 50] },
    { id: 'afterflosse', name: 'Afterflosse', accepted: [], info: 'Die Afterflosse sitzt hinter dem After. Wie die Rückenflosse hält sie den Fisch stabil.', at: [260, 220], tag: [292, 272] },
    { id: 'bauchflosse', name: 'Bauchflosse', accepted: ['Bauchflossen'], info: 'Mit den zwei Bauchflossen hält der Fisch das Gleichgewicht und steuert.', at: [190, 230], tag: [196, 278] },
    { id: 'brustflosse', name: 'Brustflosse', accepted: ['Brustflossen'], info: 'Mit den zwei Brustflossen steuert und bremst der Fisch.', at: [130, 188], tag: [112, 268] },
    { id: 'kiemendeckel', name: 'Kiemendeckel', accepted: ['Kiemen', 'Kieme'], info: 'Der Kiemendeckel schützt die Kiemen. Mit den Kiemen nimmt der Fisch Sauerstoff aus dem Wasser auf.', at: [107, 156], tag: [108, 36] },
    { id: 'seitenlinie', name: 'Seitenlinie', accepted: ['Seitenlinienorgan', 'Seitenorgan'], info: 'Mit dem Seitenlinienorgan spürt der Fisch Strömungen und Bewegungen im Wasser.', at: [261, 148.3], tag: [292, 48] },
    { id: 'maul', name: 'Maul', accepted: ['Mund', 'Fischmaul'], info: 'Mit dem Maul nimmt der Fisch Nahrung und Atemwasser auf.', at: [48, 160], tag: [28, 220] },
    { id: 'auge', name: 'Auge', accepted: ['Augen'], info: 'Die Augen sitzen seitlich am Kopf. Die meisten Fische haben keine Augenlider.', at: [65, 138], tag: [30, 76] },
  ],
};

export const NATUR: Diagram[] = [PFLANZE, BLUETE, INSEKT, ZELLE, FISCH];
