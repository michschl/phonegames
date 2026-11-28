/*
 * The library of labelled diagrams for the tasks of «Aufgaben». Every diagram is drawn by hand as SVG and
 * checked for its subject – the AI only chooses a diagram and the parts to ask for; names, other accepted
 * spellings and the short explanations of the parts come from here.
 *
 * A part has the point where its pointer ends (`at`, inside the part) and the place of its number (`tag`,
 * beside the drawing). Tags of one diagram never overlap, whichever parts are asked for.
 */

export interface DiagramPart {
  id: string;
  /** The name a child should write. */
  name: string;
  /** Other names that count as right. */
  accepted: string[];
  /** One sentence about what the part is or does – the sample solution. */
  info: string;
  at: [number, number];
  tag: [number, number];
}

export interface Diagram {
  id: string;
  title: string;
  /**
   * Lower-case words of a topic this diagram belongs to: it is offered when one of them appears. A plain word counts anywhere («gelenk» in «Kniegelenk»); with
   * «=» only as a word of its own, with the usual endings («=ohr»: Ohr, Ohren – not «Rohr» or «bohren»).
   */
  keywords: string[];
  width: number;
  height: number;
  /** The drawing as SVG markup, without numbers. */
  art: string;
  parts: DiagramPart[];
}

const INK = '#2b2540';
const LINE = `stroke="${INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;

/** A filled shape with the dark outline all drawings share. */
const shape = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}" ${LINE} ${more}/>`;
/** A band (ligament, tendon, vessel): a coloured line with a dark edge. */
const band = (d: string, color: string, width: number) =>
  `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${width + 3.6}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;
/** Thin lines inside a shape (muscle fibres, folds). */
const hint = (d: string, color: string, width = 1.4) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;

const BONE = '#f6e9cc';
const BONE_SHADE = '#e3d2a9';
const CARTILAGE = '#8fd0f2';
const FLUID = '#fff1a3';
const CAPSULE = '#f29bb0';
const LIGAMENT = '#c4935f';
const MUSCLE = '#e8636f';
const MUSCLE_LIGHT = '#f6a3aa';
const TENDON = '#fbf4e2';

const GELENK: Diagram = {
  id: 'gelenk',
  title: 'Aufbau eines Gelenks',
  keywords: ['gelenk', 'knorpel', '=sehne', 'bewegungsapparat', 'stützapparat'],
  width: 400,
  height: 320,
  art: [
    // The joint cavity, filled with fluid.
    shape('M124,116 C90,138 92,196 152,216 L248,216 C308,196 310,138 276,116 Z', FLUID, 'stroke="none"'),
    // The upper bone ends in the socket, the lower one in the head.
    shape('M174,8 L174,86 C174,104 124,104 122,128 L122,140 Q200,96 278,140 L278,128 C276,104 226,104 226,86 L226,8 Z', BONE),
    shape('M142,188 Q200,128 258,188 C262,214 226,216 226,238 L226,312 L174,312 L174,238 C174,216 138,214 142,188 Z', BONE),
    hint('M186,20 L186,84 M214,300 L214,244', BONE_SHADE, 3),
    // Cartilage covers both ends.
    shape('M122,140 Q200,96 278,140 L270,147 Q200,112 130,147 Z', CARTILAGE),
    shape('M134,188 Q200,110 266,188 L258,188 Q200,128 142,188 Z', CARTILAGE),
    // The capsule closes the joint all around.
    band('M124,116 C90,138 92,196 152,216', CAPSULE, 5),
    band('M276,116 C310,138 308,196 248,216', CAPSULE, 5),
    // A ligament holds the bones together (left); a muscle pulls on the lower bone with its tendon (right).
    band('M150,108 C54,128 58,214 177,247', LIGAMENT, 7),
    shape('M262,6 C306,22 308,86 270,114 C250,92 248,34 262,6 Z', MUSCLE),
    hint('M266,18 C286,40 286,78 272,102 M262,26 C272,48 272,74 266,96', MUSCLE_LIGHT),
    band('M270,112 C346,140 344,218 228,254', TENDON, 5),
  ].join(''),
  parts: [
    { id: 'knochen', name: 'Knochen', accepted: [], info: 'Die Knochen geben dem Körper Halt. Im Gelenk treffen zwei Knochen aufeinander.', at: [200, 284], tag: [330, 300] },
    { id: 'gelenkpfanne', name: 'Gelenkpfanne', accepted: ['Pfanne'], info: 'Die Gelenkpfanne ist die Vertiefung des einen Knochens – der Gelenkkopf passt genau hinein.', at: [200, 110], tag: [46, 60] },
    { id: 'gelenkkopf', name: 'Gelenkkopf', accepted: ['Kopf'], info: 'Der Gelenkkopf ist das runde Ende des anderen Knochens. Er bewegt sich in der Gelenkpfanne.', at: [200, 186], tag: [70, 296] },
    { id: 'gelenkknorpel', name: 'Gelenkknorpel', accepted: ['Knorpel'], info: 'Der glatte Gelenkknorpel überzieht die Knochenenden. Er schützt sie und federt Stösse ab.', at: [150, 133], tag: [26, 118] },
    { id: 'gelenkspalt', name: 'Gelenkspalt mit Gelenkschmiere', accepted: ['Gelenkschmiere', 'Gelenkflüssigkeit', 'Gelenkspalt', 'Gelenkhöhle', 'Gelenkspalt mit Gelenkflüssigkeit'], info: 'Im Gelenkspalt liegt die Gelenkschmiere. Sie wirkt wie Öl: Die Knorpel gleiten fast ohne Reibung.', at: [114, 172], tag: [28, 226] },
    { id: 'gelenkkapsel', name: 'Gelenkkapsel', accepted: ['Kapsel'], info: 'Die Gelenkkapsel umschliesst das Gelenk und bildet die Gelenkschmiere.', at: [277, 200], tag: [372, 262] },
    { id: 'band', name: 'Band', accepted: ['Bänder', 'Gelenkband', 'Gelenkbänder'], info: 'Bänder verbinden Knochen mit Knochen. Sie halten das Gelenk zusammen und führen die Bewegung.', at: [80, 172], tag: [26, 172] },
    { id: 'muskel', name: 'Muskel', accepted: [], info: 'Der Muskel zieht sich zusammen und bewegt so den Knochen.', at: [278, 58], tag: [362, 34] },
    { id: 'sehne', name: 'Sehne', accepted: ['Sehnen'], info: 'Die Sehne verbindet den Muskel mit dem Knochen und überträgt seine Kraft.', at: [316, 148], tag: [374, 118] },
  ],
};

/** A long bone: a shaft with a knob at both ends. */
const bone = (x1: number, y1: number, x2: number, y2: number, width: number, knob = width * 0.72) =>
  band(`M${x1},${y1} L${x2},${y2}`, BONE, width) +
  `<circle cx="${x1}" cy="${y1}" r="${knob}" fill="${BONE}" ${LINE}/><circle cx="${x2}" cy="${y2}" r="${knob}" fill="${BONE}" ${LINE}/>` +
  `<path d="M${x1},${y1} L${x2},${y2}" fill="none" stroke="${BONE}" stroke-width="${width}" stroke-linecap="round"/>`;

const SKIN = '#fde6d6';
const SKIN_EDGE = '#e7b9a0';

const ARM: Diagram = {
  id: 'arm',
  title: 'Arm: Knochen, Muskeln und Sehnen',
  keywords: ['muskel', 'bizeps', 'trizeps', '=sehne', '=beuger', '=strecker', 'oberarm', 'unterarm', 'bewegungsapparat'],
  width: 400,
  height: 320,
  art: [
    // The outline of the bent arm.
    `<path d="M70,16 C40,70 30,170 62,236 C76,268 112,276 150,272 L318,270 C362,274 392,258 390,232 C388,206 356,196 318,198 L206,196 C214,140 196,66 156,16 Z" fill="${SKIN}" stroke="${SKIN_EDGE}" stroke-width="2" stroke-linejoin="round"/>`,
    // Shoulder blade, upper arm bone, the two bones of the forearm, the hand.
    shape('M52,26 L112,30 C116,44 108,56 98,60 L70,92 C60,74 52,50 52,26 Z', BONE),
    bone(112, 50, 126, 222, 15),
    bone(110, 246, 322, 248, 11, 8),
    bone(142, 222, 322, 222, 11, 8),
    shape('M326,212 C338,206 352,208 360,214 L384,218 C390,220 390,228 384,229 L364,229 L386,233 C392,235 391,243 385,243 L364,241 L382,247 C388,250 386,257 380,256 L360,252 C348,258 334,258 326,252 Z', BONE),
    shape('M338,210 C340,198 350,192 356,196 C360,200 354,206 350,212 Z', BONE),
    // The flexor in front (it bends the arm), the extensor behind (it stretches it), each with its tendons.
    band('M124,44 L136,66', TENDON, 4),
    band('M158,176 L168,216', TENDON, 4),
    shape('M134,60 C186,84 190,150 160,180 C136,160 122,100 134,60 Z', MUSCLE),
    hint('M142,74 C170,96 172,140 160,168 M138,86 C152,108 154,138 150,158', MUSCLE_LIGHT),
    band('M100,44 L96,64', TENDON, 4),
    band('M96,196 L108,240', TENDON, 4),
    shape('M98,60 C52,88 54,160 96,200 C108,160 108,100 98,60 Z', MUSCLE),
    hint('M92,76 C70,100 72,150 90,182 M98,90 C88,116 90,150 96,170', MUSCLE_LIGHT),
  ].join(''),
  parts: [
    { id: 'schulterblatt', name: 'Schulterblatt', accepted: [], info: 'Am Schulterblatt setzen die Muskeln des Oberarms an. Mit dem Oberarmknochen bildet es das Schultergelenk.', at: [74, 46], tag: [24, 22] },
    { id: 'oberarmknochen', name: 'Oberarmknochen', accepted: ['Oberarm', 'Humerus'], info: 'Der Oberarmknochen reicht von der Schulter bis zum Ellbogen.', at: [121, 150], tag: [250, 44] },
    { id: 'beuger', name: 'Beuger (Bizeps)', accepted: ['Beuger', 'Bizeps', 'Armbeuger', 'Beugemuskel'], info: 'Der Beuger (Bizeps) zieht sich zusammen und beugt den Arm. Sein Gegenspieler, der Strecker, wird dabei gedehnt.', at: [160, 118], tag: [258, 98] },
    { id: 'strecker', name: 'Strecker (Trizeps)', accepted: ['Strecker', 'Trizeps', 'Armstrecker', 'Streckmuskel'], info: 'Der Strecker (Trizeps) zieht sich zusammen und streckt den Arm. Beuger und Strecker arbeiten als Gegenspieler.', at: [76, 128], tag: [22, 118] },
    { id: 'sehne', name: 'Sehne', accepted: ['Sehnen'], info: 'Sehnen verbinden die Muskeln mit den Knochen und übertragen die Kraft.', at: [163, 196], tag: [262, 152] },
    { id: 'ellbogengelenk', name: 'Ellbogengelenk', accepted: ['Ellbogen', 'Ellenbogen', 'Ellenbogengelenk', 'Gelenk'], info: 'Im Ellbogengelenk treffen Oberarmknochen, Elle und Speiche aufeinander. Es lässt sich beugen und strecken.', at: [127, 228], tag: [40, 296] },
    { id: 'speiche', name: 'Speiche', accepted: [], info: 'Die Speiche liegt auf der Daumenseite des Unterarms.', at: [250, 222], tag: [300, 168] },
    { id: 'elle', name: 'Elle', accepted: [], info: 'Die Elle liegt auf der Seite des kleinen Fingers. Ihr oberes Ende ist die Spitze des Ellbogens.', at: [236, 248], tag: [236, 298] },
    { id: 'handknochen', name: 'Handknochen', accepted: ['Hand', 'Handwurzelknochen', 'Handwurzel'], info: 'Die Hand besteht aus vielen kleinen Knochen: Handwurzel, Mittelhand und Finger.', at: [344, 232], tag: [372, 296] },
  ],
};

/** The same thing on both sides of the body: mirrors x around the middle of a picture `width` wide. */
const both = (width: number, draw: (x: (value: number) => number) => string) => draw((value) => value) + draw((value) => width - value);

const SKELETT: Diagram = {
  id: 'skelett',
  title: 'Skelett des Menschen',
  keywords: ['skelett', 'knochen', 'wirbelsäule', 'schädel', 'stützapparat', 'bewegungsapparat'],
  width: 320,
  height: 476,
  art: [
    // Ribs first: spine, breastbone and arms lie over them.
    both(320, (x) =>
      [0, 1, 2, 3, 4, 5]
        .map((i) => {
          const y = 106 + i * 15;
          return band(`M${x(156)},${y} C${x(126 - i)},${y - 9} ${x(104 - i * 2)},${y + 4} ${x(112 - i)},${y + 19} C${x(118)},${y + 25} ${x(130)},${y + 24} ${x(138)},${y + 20}`, BONE, 3.4);
        })
        .join(''),
    ),
    // Spine: one vertebra over the other, from the skull to the pelvis.
    Array.from({ length: 15 }, (_, i) => `<rect x="153" y="${82 + i * 11.4}" width="14" height="9" rx="3" fill="${BONE}" ${LINE}/>`).join(''),
    shape('M154,104 L166,104 L165,158 C164,166 156,166 155,158 Z', BONE),
    // Pelvis.
    shape('M116,250 C106,228 142,226 160,244 C178,226 214,228 204,250 C212,280 182,292 160,278 C138,292 108,280 116,250 Z', BONE),
    `<ellipse cx="142" cy="266" rx="8" ry="7" fill="#ffffff" ${LINE}/><ellipse cx="178" cy="266" rx="8" ry="7" fill="#ffffff" ${LINE}/>`,
    // Skull.
    shape('M133,40 C133,6 187,6 187,40 C187,56 180,60 178,68 C176,82 144,82 142,68 C140,60 133,56 133,40 Z', BONE),
    `<ellipse cx="149" cy="42" rx="7" ry="8" fill="${INK}"/><ellipse cx="171" cy="42" rx="7" ry="8" fill="${INK}"/><path d="M160,52 l-4,9 h8 Z" fill="${INK}"/>`,
    hint('M148,70 H172 M152,66 V74 M156,66 V74 M160,66 V74 M164,66 V74 M168,66 V74', INK, 1.2),
    both(320, (x) =>
      [
        // Collarbone, upper arm, the two bones of the forearm, hand.
        bone(x(156), 97, x(112), 92, 5, 4),
        bone(x(106), 98, x(90), 186, 9),
        bone(x(84), 196, x(62), 262, 4.6, 4),
        bone(x(96), 196, x(80), 266, 4.6, 4),
        shape(`M${x(56)},270 L${x(84)},274 C${x(86)},292 ${x(80)},304 ${x(70)},304 C${x(58)},304 ${x(52)},290 ${x(56)},270 Z`, BONE),
        // Thigh bone, kneecap, shin (inside, strong) and calf bone (outside, thin), foot.
        bone(x(138), 282, x(132), 366, 11),
        bone(x(137), 384, x(139), 448, 8, 6.4),
        bone(x(123), 384, x(123), 446, 4, 3.6),
        `<circle cx="${x(132)}" cy="373" r="7" fill="${BONE}" ${LINE}/>`,
        shape(`M${x(120)},454 L${x(144)},454 C${x(148)},462 ${x(142)},468 ${x(134)},468 L${x(104)},468 C${x(98)},460 ${x(108)},454 ${x(120)},454 Z`, BONE),
      ].join(''),
    ),
  ].join(''),
  parts: [
    { id: 'schaedel', name: 'Schädel', accepted: ['Schädelknochen', 'Kopf'], info: 'Der Schädel schützt das Gehirn.', at: [172, 22], tag: [252, 22] },
    { id: 'schluesselbein', name: 'Schlüsselbein', accepted: [], info: 'Das Schlüsselbein verbindet das Brustbein mit der Schulter.', at: [132, 94], tag: [26, 62] },
    { id: 'brustbein', name: 'Brustbein', accepted: [], info: 'Am Brustbein sind die Rippen vorne befestigt.', at: [160, 130], tag: [282, 84] },
    { id: 'rippen', name: 'Rippen', accepted: ['Rippe', 'Brustkorb', 'Rippenbogen'], info: 'Die Rippen bilden den Brustkorb. Er schützt Herz und Lunge.', at: [118, 148], tag: [24, 142] },
    { id: 'wirbelsaeule', name: 'Wirbelsäule', accepted: ['Wirbel', 'Rückgrat'], info: 'Die Wirbelsäule trägt den Körper und schützt das Rückenmark. Sie besteht aus vielen Wirbeln.', at: [160, 222], tag: [298, 212] },
    { id: 'oberarmknochen', name: 'Oberarmknochen', accepted: ['Oberarm', 'Humerus'], info: 'Der Oberarmknochen reicht von der Schulter bis zum Ellbogen.', at: [221, 142], tag: [298, 148] },
    { id: 'speiche', name: 'Speiche', accepted: [], info: 'Die Speiche liegt auf der Daumenseite des Unterarms.', at: [73, 229], tag: [24, 214] },
    { id: 'elle', name: 'Elle', accepted: [], info: 'Die Elle liegt auf der Seite des kleinen Fingers.', at: [87, 236], tag: [104, 328] },
    { id: 'handknochen', name: 'Handknochen', accepted: ['Hand', 'Handwurzelknochen'], info: 'Die Hand besteht aus vielen kleinen Knochen: Handwurzel, Mittelhand und Finger.', at: [250, 288], tag: [298, 290] },
    { id: 'becken', name: 'Becken', accepted: ['Beckenknochen', 'Hüftknochen'], info: 'Das Becken trägt die Organe des Bauchs und verbindet die Wirbelsäule mit den Beinen.', at: [160, 262], tag: [160, 334] },
    { id: 'oberschenkelknochen', name: 'Oberschenkelknochen', accepted: ['Oberschenkel', 'Femur'], info: 'Der Oberschenkelknochen ist der längste und stärkste Knochen des Körpers.', at: [186, 322], tag: [268, 334] },
    { id: 'kniescheibe', name: 'Kniescheibe', accepted: [], info: 'Die Kniescheibe schützt das Kniegelenk von vorne.', at: [188, 373], tag: [268, 378] },
    { id: 'schienbein', name: 'Schienbein', accepted: [], info: 'Das Schienbein ist der kräftige Knochen innen am Unterschenkel. Es trägt das Gewicht.', at: [182, 418], tag: [160, 426] },
    { id: 'wadenbein', name: 'Wadenbein', accepted: [], info: 'Das Wadenbein ist der dünne Knochen aussen am Unterschenkel.', at: [123, 416], tag: [58, 420] },
    { id: 'fussknochen', name: 'Fussknochen', accepted: ['Fuss', 'Fusswurzelknochen'], info: 'Der Fuss besteht aus vielen kleinen Knochen: Fusswurzel, Mittelfuss und Zehen.', at: [200, 461], tag: [276, 448] },
  ],
};

const DENTIN = '#f6dc9a';
const PULP = '#f08a9c';
const GUM = '#f4a3b3';

const ZAHN: Diagram = {
  id: 'zahn',
  title: 'Aufbau eines Zahns',
  keywords: ['=zahn', 'zähne', 'gebiss', 'karies', 'zahnschmelz', 'milchzahn', 'zahnpflege', 'zahnarzt', 'backenzahn', 'schneidezahn'],
  width: 400,
  height: 320,
  art: [
    // Jaw bone with its pores, the gum over it.
    shape('M0,182 L400,182 L400,320 L0,320 Z', BONE, 'stroke="none"'),
    [
      [30, 214], [62, 250], [24, 286], [96, 228], [84, 296], [118, 262], [300, 226], [338, 258], [372, 220], [316, 296], [362, 292], [284, 270], [200, 300], [196, 244],
    ]
      .map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="7" ry="5" fill="${BONE_SHADE}"/>`)
      .join(''),
    shape('M0,160 C60,160 106,154 132,140 L142,186 C100,190 50,192 0,192 Z', GUM),
    shape('M400,160 C340,160 294,154 268,140 L258,186 C300,190 350,192 400,192 Z', GUM),
    // The tooth: dentin with two roots, the enamel as a cap, the pulp with nerves and vessels inside.
    shape('M128,150 C112,110 116,60 150,40 C170,30 186,50 200,48 C214,50 230,30 250,40 C284,60 288,110 272,150 L262,200 C262,250 250,290 240,292 C230,290 226,250 222,214 C214,196 186,196 178,214 C174,250 170,290 160,292 C150,290 138,250 138,200 Z', DENTIN),
    shape('M128,150 C112,110 116,60 150,40 C170,30 186,50 200,48 C214,50 230,30 250,40 C284,60 288,110 272,150 L257,150 C270,112 266,74 244,57 C230,49 216,65 200,63 C184,65 170,49 156,57 C134,74 130,112 143,150 Z', '#ffffff'),
    shape('M176,112 C176,90 224,90 224,112 C226,140 240,176 244,206 C248,240 246,268 240,280 C236,264 234,240 228,216 C220,186 180,186 172,216 C166,240 164,264 160,280 C154,268 152,240 156,206 C160,176 174,140 176,112 Z', PULP),
    hint('M192,110 C190,140 172,190 164,262', '#c9334a', 1.8),
    hint('M200,108 C200,150 200,170 200,184', '#f7d04a', 2.2),
    hint('M208,110 C210,140 228,190 236,262', '#4a7fd6', 1.8),
    // Crown, neck and root: brackets at the side.
    hint('M318,36 h10 v106 h-10 M318,146 h10 v36 h-10 M318,186 h10 v106 h-10', INK, 1.6),
  ].join(''),
  parts: [
    { id: 'zahnschmelz', name: 'Zahnschmelz', accepted: ['Schmelz'], info: 'Der Zahnschmelz überzieht die Krone. Er ist der härteste Stoff des Körpers und schützt den Zahn.', at: [126, 104], tag: [50, 60] },
    { id: 'zahnbein', name: 'Zahnbein', accepted: ['Dentin'], info: 'Das Zahnbein (Dentin) bildet den Hauptteil des Zahns. Es ist weicher als der Zahnschmelz.', at: [158, 130], tag: [40, 112] },
    { id: 'zahnmark', name: 'Zahnmark', accepted: ['Zahnhöhle', 'Pulpa', 'Zahnnerv'], info: 'Im Zahnmark liegen Nerven und Blutgefässe. Sie versorgen den Zahn und lassen uns Schmerz spüren.', at: [200, 132], tag: [200, 22] },
    { id: 'nerven', name: 'Nerven und Blutgefässe', accepted: ['Nerven', 'Nerv', 'Blutgefässe', 'Blutgefäss', 'Adern', 'Zahnnerv'], info: 'Nerven und Blutgefässe führen durch die Wurzelspitze in den Zahn.', at: [166, 250], tag: [100, 300] },
    { id: 'zahnfleisch', name: 'Zahnfleisch', accepted: [], info: 'Das Zahnfleisch umschliesst den Zahnhals und schützt den Kieferknochen.', at: [80, 172], tag: [30, 136] },
    { id: 'kieferknochen', name: 'Kieferknochen', accepted: ['Kiefer', 'Knochen'], info: 'Im Kieferknochen sitzt der Zahn mit seinen Wurzeln fest.', at: [60, 232], tag: [30, 280] },
    { id: 'zahnkrone', name: 'Zahnkrone', accepted: ['Krone'], info: 'Die Zahnkrone ist der Teil des Zahns, den man im Mund sieht.', at: [328, 90], tag: [372, 90] },
    { id: 'zahnhals', name: 'Zahnhals', accepted: ['Hals'], info: 'Der Zahnhals liegt zwischen Krone und Wurzel, dort wo das Zahnfleisch ansetzt.', at: [328, 164], tag: [372, 164] },
    { id: 'zahnwurzel', name: 'Zahnwurzel', accepted: ['Wurzel'], info: 'Die Zahnwurzel verankert den Zahn im Kieferknochen.', at: [328, 240], tag: [372, 240] },
  ],
};

/** Part of a ring around (cx, cy): open towards the left, where the eye lets the light in. */
const backArc = (cx: number, cy: number, radius: number) => {
  const d = radius * Math.SQRT1_2;
  return `M${cx - d},${cy - d} A${radius},${radius} 0 1 1 ${cx - d},${cy + d}`;
};

const AUGE: Diagram = {
  id: 'auge',
  title: 'Aufbau des Auges',
  keywords: ['=auge', 'augapfel', 'sehsinn', 'sehnerv', 'netzhaut', 'hornhaut', 'pupille', 'sinnesorgan'],
  width: 400,
  height: 300,
  art: [
    // The optic nerve leaves at the back.
    band('M306,178 C340,196 366,214 396,226', '#f2c84b', 15),
    // Sclera, with the clear cornea in front; inside: choroid, retina and the vitreous body.
    `<circle cx="210" cy="150" r="110" fill="#ffffff" ${LINE}/>`,
    `<circle cx="210" cy="150" r="97" fill="#e2f4ff"/>`,
    `<path d="${backArc(210, 150, 103)}" fill="none" stroke="#9c4a3c" stroke-width="6"/>`,
    `<path d="${backArc(210, 150, 96.5)}" fill="none" stroke="#f5a623" stroke-width="5"/>`,
    shape('M132,72 C92,96 82,128 82,150 C82,172 92,204 132,228 C122,200 120,100 132,72 Z', '#eaf7ff', 'stroke="none"'),
    band('M132,73 C92,96 82,128 82,150 C82,172 92,204 132,227', '#a9dcf8', 4.4),
    // Iris above and below the pupil, the lens behind it, held by fine fibres.
    hint('M152,112 L142,84 M152,188 L142,216', '#8a8fa3', 2),
    band('M134,82 L130,126', '#3f8fd8', 8),
    band('M130,174 L134,218', '#3f8fd8', 8),
    `<ellipse cx="156" cy="150" rx="19" ry="41" fill="#f3fbff" ${LINE}/>`,
    hint('M150,128 C144,142 144,158 150,172', '#bfe2f7', 2),
    // Light comes in from the left.
    hint('M16,150 H62 M52,143 l10,7 l-10,7', '#f5a623', 2.2),
  ].join(''),
  parts: [
    { id: 'hornhaut', name: 'Hornhaut', accepted: [], info: 'Die durchsichtige Hornhaut schützt das Auge vorne und bricht das Licht.', at: [84, 134], tag: [40, 70] },
    { id: 'iris', name: 'Regenbogenhaut (Iris)', accepted: ['Regenbogenhaut', 'Iris'], info: 'Die Regenbogenhaut (Iris) gibt dem Auge seine Farbe. Sie macht die Pupille grösser oder kleiner.', at: [132, 104], tag: [96, 26] },
    { id: 'pupille', name: 'Pupille', accepted: ['Sehloch'], info: 'Die Pupille ist die Öffnung in der Regenbogenhaut. Durch sie fällt das Licht ins Auge.', at: [124, 150], tag: [40, 234] },
    { id: 'linse', name: 'Linse', accepted: ['Augenlinse'], info: 'Die Linse bündelt das Licht, so dass auf der Netzhaut ein scharfes Bild entsteht.', at: [158, 164], tag: [110, 276] },
    { id: 'glaskoerper', name: 'Glaskörper', accepted: [], info: 'Der durchsichtige Glaskörper füllt das Auge aus und gibt ihm seine Form.', at: [230, 140], tag: [200, 20] },
    { id: 'netzhaut', name: 'Netzhaut', accepted: ['Retina'], info: 'Auf der Netzhaut entsteht das Bild. Ihre Sinneszellen wandeln das Licht in Nervensignale um.', at: [278, 82], tag: [338, 26] },
    { id: 'aderhaut', name: 'Aderhaut', accepted: [], info: 'Die Aderhaut versorgt die Netzhaut über ihre vielen Blutgefässe mit Nährstoffen.', at: [296, 208], tag: [300, 278] },
    { id: 'lederhaut', name: 'Lederhaut', accepted: ['weisse Augenhaut', 'Augenweiss'], info: 'Die feste, weisse Lederhaut umhüllt und schützt den Augapfel.', at: [317, 126], tag: [374, 84] },
    { id: 'sehnerv', name: 'Sehnerv', accepted: [], info: 'Der Sehnerv leitet die Signale der Netzhaut zum Gehirn.', at: [360, 208], tag: [372, 266] },
  ],
};

const INNER_EAR = '#7fc8f0';
const AIR = '#fff5c9';

const OHR: Diagram = {
  id: 'ohr',
  title: 'Aufbau des Ohrs',
  keywords: ['=ohr', 'innenohr', 'mittelohr', 'ohrmuschel', 'gehörgang', 'hörsinn', 'hörschnecke', 'trommelfell', '=schall', 'schallwelle', 'gleichgewichtsorgan', 'gleichgewichtssinn', 'sinnesorgan'],
  width: 400,
  height: 300,
  art: [
    // The side of the head, cut open; the auricle outside.
    shape('M96,8 H400 V292 H96 Z', '#fbe7da', 'stroke="none"'),
    shape('M96,34 C40,14 8,66 14,130 C18,184 40,244 78,270 C98,282 108,262 100,244 C94,226 100,206 104,196 L104,108 C100,86 102,58 96,34 Z', SKIN),
    hint('M80,62 C46,62 34,116 44,168 C50,200 64,226 80,240', SKIN_EDGE, 2.4),
    // Ear canal up to the eardrum, the middle ear behind it, the tube down to the throat.
    band('M240,190 C262,224 282,262 300,296', AIR, 9),
    shape('M58,132 C100,126 150,128 206,130 L202,174 C150,176 100,178 58,170 Z', '#fffaf2'),
    shape('M207,110 C238,98 266,112 268,142 C270,172 250,198 222,198 C210,198 204,188 202,176 Z', AIR),
    band('M208,126 L202,178', '#b78be3', 3.4),
    // Three tiny bones carry the sound on.
    band('M212,152 L228,128', BONE, 4.4),
    band('M228,128 L244,150', BONE, 4.4),
    band('M244,150 L262,146', BONE, 4.4),
    // The inner ear: three arches for balance, the cochlea for hearing, the nerve to the brain.
    band('M352,196 C372,204 386,212 400,218', '#f2c84b', 10),
    band('M280,136 C252,84 296,52 312,106', INNER_EAR, 6.4),
    band('M292,128 C298,62 366,72 340,128', INNER_EAR, 6.4),
    band('M304,134 C340,98 384,128 334,146', INNER_EAR, 6.4),
    shape('M268,130 C290,118 330,124 342,146 C330,160 286,160 268,150 Z', INNER_EAR),
    band('M276,154 C304,150 356,158 356,190 C356,218 318,226 302,208 C290,194 302,176 320,178 C334,180 336,196 324,200', INNER_EAR, 10),
  ].join(''),
  parts: [
    { id: 'ohrmuschel', name: 'Ohrmuschel', accepted: ['äusseres Ohr', 'Ohr'], info: 'Die Ohrmuschel fängt den Schall auf und leitet ihn in den Gehörgang.', at: [42, 110], tag: [56, 22] },
    { id: 'gehoergang', name: 'Gehörgang', accepted: ['Ohrkanal'], info: 'Der Gehörgang leitet den Schall zum Trommelfell.', at: [140, 152], tag: [130, 246] },
    { id: 'trommelfell', name: 'Trommelfell', accepted: [], info: 'Das Trommelfell ist ein dünnes Häutchen. Der Schall bringt es zum Schwingen.', at: [205, 162], tag: [178, 276] },
    { id: 'gehoerknoechelchen', name: 'Gehörknöchelchen', accepted: ['Hammer, Amboss und Steigbügel', 'Hammer, Amboss, Steigbügel', 'Hammer Amboss Steigbügel'], info: 'Die drei Gehörknöchelchen – Hammer, Amboss und Steigbügel – verstärken die Schwingungen und geben sie ans Innenohr weiter.', at: [236, 139], tag: [186, 58] },
    { id: 'bogengaenge', name: 'Bogengänge (Gleichgewichtsorgan)', accepted: ['Bogengänge', 'Gleichgewichtsorgan'], info: 'Die Bogengänge sind das Gleichgewichtsorgan: Sie melden dem Gehirn jede Drehung des Kopfes.', at: [330, 78], tag: [374, 28] },
    { id: 'schnecke', name: 'Hörschnecke', accepted: ['Schnecke', 'Ohrschnecke'], info: 'In der Hörschnecke wandeln feine Sinneszellen die Schwingungen in Nervensignale um.', at: [356, 180], tag: [372, 126] },
    { id: 'hoernerv', name: 'Hörnerv', accepted: [], info: 'Der Hörnerv leitet die Signale zum Gehirn – erst dort hören wir.', at: [384, 211], tag: [364, 266] },
    { id: 'ohrtrompete', name: 'Ohrtrompete', accepted: ['Eustachische Röhre', 'Ohrtube', 'Tube'], info: 'Die Ohrtrompete verbindet das Mittelohr mit dem Rachen. Sie gleicht den Luftdruck aus.', at: [272, 246], tag: [302, 268] },
  ],
};

const POOR = '#6fa8e8';
const RICH = '#ee6f6f';
const HEART = '#d8687a';

const HERZ: Diagram = {
  id: 'herz',
  title: 'Aufbau des Herzens',
  keywords: ['=herz', 'herzkammer', 'herzschlag', 'herzklappe', 'herzmuskel', 'vorhof', 'blutkreislauf', 'kreislaufsystem', '=blut', 'blutgefäss', '=puls', 'pulsschlag', 'arterie', '=vene', 'innere organe', 'inneren organe'],
  width: 400,
  height: 340,
  art: [
    // The big vessels: blue carries blood poor in oxygen, red blood rich in oxygen.
    band('M250,196 C236,120 200,36 268,30 C318,26 338,80 306,196', RICH, 22),
    band('M252,40 L246,10 M276,34 L278,8 M300,40 L310,14', RICH, 9),
    band('M132,14 L140,120', POOR, 22),
    band('M176,196 C168,120 174,90 196,74', POOR, 20),
    band('M196,74 L96,56 M196,74 L224,66', POOR, 14),
    band('M372,138 L296,146 M372,172 L298,166', RICH, 12),
    // The heart muscle with its four chambers.
    shape('M200,104 C150,70 84,100 90,176 C96,240 158,292 200,326 C242,292 312,240 314,172 C318,98 250,70 200,104 Z', HEART),
    shape('M112,150 C108,118 152,112 176,130 L178,170 C152,174 122,176 112,150 Z', POOR),
    shape('M116,192 C140,186 162,186 182,190 L192,292 C152,266 122,232 116,192 Z', POOR),
    shape('M226,130 C250,112 294,118 292,150 C282,176 250,174 224,170 Z', RICH),
    shape('M220,190 C244,186 268,186 288,192 C284,236 240,280 208,304 Z', RICH),
    // Valves between atria and ventricles.
    hint('M120,182 L146,192 M176,182 L150,192 M226,182 L250,192 M284,184 L258,192', '#ffffff', 3),
    // Which side of the body is where.
    `<text x="14" y="330" font-size="12" fill="${INK}">rechte Körperseite</text><text x="386" y="330" font-size="12" text-anchor="end" fill="${INK}">linke Körperseite</text>`,
  ].join(''),
  parts: [
    { id: 'rechter_vorhof', name: 'rechter Vorhof', accepted: ['rechte Vorkammer', 'Vorhof rechts'], info: 'Im rechten Vorhof kommt das sauerstoffarme Blut aus dem Körper an.', at: [142, 146], tag: [32, 120] },
    { id: 'rechte_kammer', name: 'rechte Herzkammer', accepted: ['rechte Kammer', 'Kammer rechts', 'Herzkammer rechts'], info: 'Die rechte Herzkammer pumpt das Blut in die Lunge.', at: [150, 226], tag: [36, 236] },
    { id: 'linker_vorhof', name: 'linker Vorhof', accepted: ['linke Vorkammer', 'Vorhof links'], info: 'Im linken Vorhof kommt das sauerstoffreiche Blut aus der Lunge an.', at: [262, 146], tag: [372, 216] },
    { id: 'linke_kammer', name: 'linke Herzkammer', accepted: ['linke Kammer', 'Kammer links', 'Herzkammer links'], info: 'Die linke Herzkammer pumpt das Blut in den ganzen Körper – ihre Wand ist darum besonders dick.', at: [248, 226], tag: [364, 270] },
    { id: 'herzscheidewand', name: 'Herzscheidewand', accepted: ['Scheidewand', 'Herzwand'], info: 'Die Herzscheidewand trennt die rechte von der linken Herzhälfte.', at: [201, 240], tag: [118, 308] },
    { id: 'herzklappe', name: 'Herzklappe', accepted: ['Herzklappen', 'Segelklappe', 'Klappe'], info: 'Die Herzklappen wirken wie Ventile: Das Blut fliesst nur in eine Richtung.', at: [258, 191], tag: [344, 310] },
    { id: 'aorta', name: 'Aorta (Körperschlagader)', accepted: ['Aorta', 'Körperschlagader', 'Hauptschlagader', 'Körperarterie'], info: 'Die Aorta führt das sauerstoffreiche Blut vom Herzen in den Körper.', at: [316, 56], tag: [370, 30] },
    { id: 'lungenarterie', name: 'Lungenarterie', accepted: ['Lungenschlagader'], info: 'Die Lungenarterie führt das sauerstoffarme Blut vom Herzen zur Lunge.', at: [126, 61], tag: [40, 66] },
    { id: 'lungenvene', name: 'Lungenvene', accepted: ['Lungenvenen'], info: 'Die Lungenvenen bringen das sauerstoffreiche Blut von der Lunge zurück zum Herzen.', at: [346, 141], tag: [374, 96] },
    { id: 'hohlvene', name: 'Hohlvene (Körpervene)', accepted: ['Hohlvene', 'Körpervene', 'obere Hohlvene'], info: 'Die Hohlvene bringt das sauerstoffarme Blut aus dem Körper zurück zum Herzen.', at: [134, 34], tag: [60, 18] },
  ],
};

const LUNG = '#f7a9b9';
const AIRWAY = '#fdf3dc';

/** Head, neck and trunk from the front, as the frame for the organs inside. */
const torso = (bottom: number) =>
  `<path d="M150,96 L150,124 C108,128 70,142 62,192 L56,${bottom} L304,${bottom} L298,192 C290,142 252,128 210,124 L210,96 Z" fill="${SKIN}" stroke="${SKIN_EDGE}" stroke-width="2" stroke-linejoin="round"/>` +
  `<circle cx="180" cy="58" r="46" fill="${SKIN}" stroke="${SKIN_EDGE}" stroke-width="2"/>`;

const ATMUNG: Diagram = {
  id: 'atmung',
  title: 'Atmungsorgane',
  keywords: ['atmung', 'atmen', 'lunge', 'luftröhre', 'bronchien', 'zwerchfell', 'atemweg', 'atemluft', 'innere organe', 'inneren organe'],
  width: 360,
  height: 420,
  art: [
    torso(412),
    // Nose and mouth lead into the throat; below it the larynx and the windpipe with its rings.
    shape('M166,44 C166,30 194,30 194,44 L190,66 H170 Z', '#ffd0cf'),
    shape('M160,76 C168,70 192,70 200,76 C196,88 164,88 160,76 Z', '#f8a7a7'),
    band('M180,66 L180,118', AIRWAY, 9),
    // The two lungs, the right one of the picture a little smaller: there the heart has its place.
    shape('M170,176 C140,150 96,178 86,248 C80,300 88,344 104,362 C136,368 166,356 170,338 Z', LUNG),
    shape('M190,176 C220,150 264,178 274,248 C280,300 272,344 256,362 C236,366 222,360 214,348 C196,332 200,300 190,286 Z', LUNG),
    band('M180,136 L180,206', AIRWAY, 13),
    hint('M172,150 H188 M172,162 H188 M172,174 H188 M172,186 H188', '#d9c7a0', 2),
    band('M180,204 C160,214 146,226 134,246 M180,204 C204,214 218,226 232,246', AIRWAY, 8),
    band('M134,246 C124,262 116,282 112,304 M134,246 C142,268 144,290 142,316 M150,228 C140,220 128,214 116,214', AIRWAY, 4.6),
    band('M232,246 C242,262 250,282 254,304 M232,246 C226,268 224,290 228,316 M214,228 C224,220 238,214 250,214', AIRWAY, 4.6),
    shape('M166,118 H194 L190,140 H170 Z', '#e9d39b'),
    // The diaphragm under the lungs.
    band('M68,384 C120,352 240,352 292,384', '#c9495a', 5),
    // Magnified: the air sacs at the end of the finest branches.
    hint('M254,306 L296,318', INK, 1.4),
    `<circle cx="310" cy="352" r="38" fill="#ffffff" ${LINE}/>`,
    band('M310,318 L310,336', AIRWAY, 4.4),
    [[296, 346], [312, 342], [326, 350], [300, 362], [316, 360], [308, 374], [326, 368], [292, 374]]
      .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9.5" fill="${LUNG}" ${LINE}/>`)
      .join(''),
  ].join(''),
  parts: [
    { id: 'nasenhoehle', name: 'Nasenhöhle', accepted: ['Nase'], info: 'In der Nasenhöhle wird die Atemluft gereinigt, angefeuchtet und erwärmt.', at: [180, 48], tag: [72, 26] },
    { id: 'mundhoehle', name: 'Mundhöhle', accepted: ['Mund'], info: 'Auch durch die Mundhöhle kann Luft in den Rachen strömen.', at: [180, 80], tag: [72, 86] },
    { id: 'rachen', name: 'Rachen', accepted: [], info: 'Im Rachen kreuzen sich Luftweg und Speiseweg.', at: [180, 104], tag: [286, 62] },
    { id: 'kehlkopf', name: 'Kehlkopf', accepted: [], info: 'Der Kehlkopf verschliesst beim Schlucken die Luftröhre. Mit den Stimmbändern erzeugt er die Stimme.', at: [180, 128], tag: [292, 110] },
    { id: 'luftroehre', name: 'Luftröhre', accepted: [], info: 'Die Luftröhre leitet die Luft zur Lunge. Knorpelspangen halten sie offen.', at: [180, 168], tag: [30, 160] },
    { id: 'bronchien', name: 'Bronchien', accepted: ['Bronchie', 'Bronchus'], info: 'Die Luftröhre teilt sich in zwei Bronchien, die sich in der Lunge immer feiner verzweigen.', at: [210, 216], tag: [330, 196] },
    { id: 'lungenfluegel', name: 'Lungenflügel', accepted: ['Lunge', 'Lungen'], info: 'Die Lunge besteht aus zwei Lungenflügeln. Hier gelangt der Sauerstoff ins Blut.', at: [106, 290], tag: [28, 256] },
    { id: 'lungenblaeschen', name: 'Lungenbläschen', accepted: ['Alveolen', 'Lungenbläschen (Alveolen)'], info: 'In den Lungenbläschen geht der Sauerstoff ins Blut über, Kohlenstoffdioxid wird abgegeben.', at: [316, 360], tag: [336, 290] },
    { id: 'zwerchfell', name: 'Zwerchfell', accepted: [], info: 'Das Zwerchfell ist ein Muskel. Zieht es sich zusammen, strömt Luft in die Lunge.', at: [110, 364], tag: [34, 392] },
  ],
};

const VERDAUUNG: Diagram = {
  id: 'verdauung',
  title: 'Verdauungsorgane',
  keywords: ['verdauung', '=magen', '=darm', 'dünndarm', 'dickdarm', 'speiseröhre', '=leber', 'gesunde ernährung', 'innere organe', 'inneren organe'],
  width: 360,
  height: 440,
  art: [
    torso(434),
    shape('M160,76 C168,70 192,70 200,76 C196,88 164,88 160,76 Z', '#f8a7a7'),
    // The large intestine frames the belly; the small intestine lies coiled inside it.
    band('M106,392 L106,300 C106,286 118,284 132,286 L232,286 C250,284 258,292 258,306 L258,372 C258,398 220,396 196,404 C184,408 180,416 180,428', '#d7996b', 18),
    band('M106,394 C104,406 100,414 96,424', '#d7996b', 5),
    band('M140,312 C170,302 226,304 232,318 C236,332 150,328 142,342 C136,356 228,348 232,362 C236,376 160,372 146,380', '#f8b9a6', 12),
    // Gullet, stomach, liver with the gall bladder, pancreas.
    band('M180,86 C180,130 184,166 200,196', '#f2a58f', 8),
    shape('M176,262 C204,252 240,256 258,268 C240,280 200,282 176,274 Z', '#f5d76e'),
    shape('M198,192 C232,184 270,204 264,240 C258,270 218,276 198,256 C212,244 216,218 198,192 Z', '#f58fa0'),
    `<ellipse cx="150" cy="246" rx="9" ry="13" fill="#67b96f" ${LINE} transform="rotate(20 150 246)"/>`,
    shape('M90,200 C118,178 190,182 214,200 C198,226 150,244 104,240 C86,230 84,212 90,200 Z', '#b9573f'),
  ].join(''),
  parts: [
    { id: 'mundhoehle', name: 'Mundhöhle', accepted: ['Mund'], info: 'In der Mundhöhle wird die Nahrung zerkleinert und mit Speichel vermischt – die Verdauung beginnt.', at: [180, 78], tag: [72, 44] },
    { id: 'speiseroehre', name: 'Speiseröhre', accepted: [], info: 'Die Speiseröhre befördert den Nahrungsbrei mit Muskelbewegungen in den Magen.', at: [181, 140], tag: [292, 110] },
    { id: 'leber', name: 'Leber', accepted: [], info: 'Die Leber bildet Galle für die Fettverdauung, speichert Nährstoffe und entgiftet das Blut.', at: [128, 212], tag: [30, 196] },
    { id: 'gallenblase', name: 'Gallenblase', accepted: ['Galle'], info: 'Die Gallenblase speichert die Galle der Leber und gibt sie in den Dünndarm ab.', at: [150, 250], tag: [30, 262] },
    { id: 'magen', name: 'Magen', accepted: [], info: 'Im Magen wird die Nahrung durchgeknetet. Der Magensaft tötet Keime ab und beginnt, Eiweisse zu zerlegen.', at: [240, 226], tag: [330, 196] },
    { id: 'bauchspeicheldruese', name: 'Bauchspeicheldrüse', accepted: ['Pankreas'], info: 'Die Bauchspeicheldrüse bildet Verdauungssäfte für den Dünndarm.', at: [232, 270], tag: [332, 262] },
    { id: 'duenndarm', name: 'Dünndarm', accepted: [], info: 'Im Dünndarm wird die Nahrung fertig verdaut. Die Nährstoffe gehen durch die Darmwand ins Blut.', at: [190, 344], tag: [332, 334] },
    { id: 'dickdarm', name: 'Dickdarm', accepted: [], info: 'Der Dickdarm entzieht dem Nahrungsbrei das Wasser. Zurück bleibt der Kot.', at: [106, 334], tag: [28, 334] },
    { id: 'blinddarm', name: 'Blinddarm', accepted: ['Wurmfortsatz', 'Blinddarm mit Wurmfortsatz'], info: 'Der Blinddarm ist der Anfang des Dickdarms; an ihm hängt der Wurmfortsatz.', at: [100, 412], tag: [30, 404] },
    { id: 'enddarm', name: 'Enddarm', accepted: ['Mastdarm', 'After'], info: 'Im Enddarm sammelt sich der Kot, bis er durch den After ausgeschieden wird.', at: [181, 420], tag: [300, 410] },
  ],
};

export const DIAGRAMS: readonly Diagram[] = [GELENK, ARM, SKELETT, ZAHN, AUGE, OHR, HERZ, ATMUNG, VERDAUUNG];
