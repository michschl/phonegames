import { hint, INK, LINE, shape, type Diagram } from './base.ts';

/* Earth and space: water cycle, volcano, layers of the earth, solar system. */

const SKY = '#e4f3fd';
const SEA = '#7cc3ef';
const SEA_DEEP = '#4f9fde';
const FLOW = '#2f7fcf';
const GRASS = '#a9d977';
const ROCK = '#bcb7c6';
const SOIL = '#dab07a';
const SUN = '#ffd23f';
const SUN_RAY = '#f5a623';

const round = (value: number) => Math.round(value * 10) / 10;

/** A small arrow head with its tip at (x, y); `angle` in degrees: 0 points to the right, 90 down, -90 up. */
const head = (x: number, y: number, angle: number, color: string, size = 7) =>
  `<path d="M0,0 L${-size},${round(-size * 0.55)} L${-size},${round(size * 0.55)} Z" fill="${color}" stroke="${color}" stroke-width="1.6" stroke-linejoin="round" transform="translate(${x} ${y}) rotate(${angle})"/>`;

/** A wavy arrow straight up or down from (x, from) to (x, to): rising vapour, seeping water. */
const wavy = (x: number, from: number, to: number, color: string) => {
  const sign = to < from ? -1 : 1;
  const waves = Math.max(1, Math.round((Math.abs(to - from) - 8) / 14));
  const step = (Math.abs(to - from) - 8) / waves;
  let d = `M${x},${from}`;
  for (let i = 0; i < waves; i++) d += ` q${i % 2 === 0 ? -5 : 5},${round((sign * step) / 2)} 0,${round(sign * step)}`;
  return hint(`${d} L${x},${to - sign * 4}`, color, 2.4) + head(x, to, sign * 90, color);
};

/** A cloud around (cx, cy): about 104 wide and 42 high at size 1. */
const cloud = (cx: number, cy: number, size: number, fill: string) => {
  const p = (x: number, y: number) => `${round(cx + x * size)},${round(cy + y * size)}`;
  return shape(`M${p(-34, 14)} C${p(-52, 14)} ${p(-54, -8)} ${p(-36, -10)} C${p(-36, -28)} ${p(-8, -34)} ${p(2, -18)} C${p(12, -30)} ${p(38, -24)} ${p(36, -6)} C${p(54, -6)} ${p(54, 14)} ${p(36, 14)} Z`, fill);
};

/** The sun with its rays. */
const sun = (cx: number, cy: number, radius: number) =>
  hint(
    Array.from({ length: 8 }, (_, i) => {
      const a = (i * Math.PI) / 4;
      return `M${round(cx + Math.cos(a) * (radius + 6))},${round(cy + Math.sin(a) * (radius + 6))} L${round(cx + Math.cos(a) * (radius + 14))},${round(cy + Math.sin(a) * (radius + 14))}`;
    }).join(' '),
    SUN_RAY,
    3,
  ) + `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${SUN}" ${LINE}/>`;

const RIVER_HIGH = 'M300,128 C296,144 282,152 284,168 C286,184 262,190 256,204';
const RIVER_LOW = 'M256,204 C250,216 224,206 206,214 C190,221 172,212 152,214';

const WASSERKREISLAUF: Diagram = {
  id: 'wasserkreislauf',
  title: 'Der Wasserkreislauf',
  keywords: ['wasserkreislauf', 'kreislauf des wassers', 'grundwasser'],
  width: 400,
  height: 350,
  art: [
    `<rect width="400" height="240" fill="${SKY}"/>`,
    sun(46, 44, 20),
    // Clouds: a light one over the coast, a rain cloud at the mountains.
    cloud(156, 58, 0.72, '#ffffff'),
    cloud(262, 42, 1, '#c9d3e3'),
    hint(
      [
        [232, 66], [248, 66], [264, 66], [280, 66], [296, 66],
        [226, 86], [242, 86], [258, 86], [274, 86], [290, 86],
        [232, 106], [248, 106], [264, 106], [280, 106],
        [226, 126], [242, 126], [258, 124],
      ]
        .map(([x, y]) => `M${x},${y} l-4,11`)
        .join(' '),
      FLOW,
      2.4,
    ),
    // The sea, the lowland in front, the mountains with their snow behind.
    shape('M0,190 L150,190 L164,240 L0,240 Z', SEA),
    hint('M14,204 q6,-5 12,0 t12,0 M96,226 q6,-5 12,0 t12,0 M34,228 q6,-5 12,0 t12,0', '#d3ecfb', 2),
    shape('M146,190 C168,178 192,188 214,190 L400,190 L400,240 L160,240 C162,222 150,206 146,190 Z', GRASS),
    shape('M210,192 L258,138 L270,148 L316,80 L342,122 L364,100 L400,136 L400,206 C350,214 270,208 210,192 Z', ROCK),
    shape('M316,80 L300,104 L307,101 L312,110 L318,102 L324,109 L330.5,104 Z', '#ffffff'),
    shape('M364,100 L352,111 L358,110 L363,117 L369,110 L375,111.5 Z', '#ffffff'),
    hint('M250,160 L262,146 M330,150 L344,128 M352,170 L372,140 M378,176 L392,152', '#9d97ab', 2),
    // The river runs from the mountains to the sea.
    `<path d="${RIVER_HIGH}" fill="none" stroke="${INK}" stroke-width="6.6" stroke-linecap="round"/><path d="${RIVER_LOW}" fill="none" stroke="${INK}" stroke-width="9.6" stroke-linecap="round"/>`,
    `<path d="${RIVER_HIGH}" fill="none" stroke="${SEA}" stroke-width="3" stroke-linecap="round"/><path d="${RIVER_LOW}" fill="none" stroke="${SEA}" stroke-width="6" stroke-linecap="round"/>`,
    `<circle cx="150.6" cy="214" r="5.8" fill="${SEA}"/>`,
    // The ground cut open: soil, groundwater on a layer that lets no water through, the sea.
    `<rect x="0" y="240" width="400" height="110" fill="${SOIL}"/>`,
    `<rect x="0" y="284" width="400" height="28" fill="#9dd5f5"/>`,
    `<rect x="0" y="312" width="400" height="38" fill="#a99c94"/>`,
    [[84, 304], [112, 291], [176, 291], [190, 304], [214, 293], [262, 304], [288, 292], [316, 304], [346, 294], [376, 302]]
      .map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="5" ry="3.4" fill="#e9dcbc"/>`)
      .join(''),
    hint('M0,284 H400', FLOW, 2),
    hint('M0,312 H400 M0,240 H400', INK, 2),
    hint('M20,334 h26 M84,326 h30 M150,338 h24 M268,326 h30 M312,338 h26 M364,328 h22', '#8f827a', 2),
    shape('M0,240 L160,240 C120,262 60,300 0,322 Z', SEA_DEEP),
    // Arrows: vapour rises from the sea, rain water seeps into the ground.
    wavy(60, 208, 112, FLOW),
    wavy(90, 212, 104, FLOW),
    wavy(120, 208, 98, FLOW),
    wavy(206, 247, 280, FLOW),
    wavy(236, 247, 280, FLOW),
    wavy(266, 247, 280, FLOW),
    hint('M164,298 H128', FLOW, 2.4),
    head(122, 298, 180, FLOW),
  ].join(''),
  parts: [
    { id: 'sonne', name: 'Sonne', accepted: ['Sonnenwärme', 'Sonnenstrahlen', 'Sonnenenergie'], info: 'Die Sonne treibt den Wasserkreislauf an: Ihre Wärme lässt Wasser verdunsten.', at: [46, 44], tag: [98, 22] },
    { id: 'verdunstung', name: 'Verdunstung', accepted: ['Verdunsten', 'Wasserdampf'], info: 'Bei der Verdunstung wird flüssiges Wasser zu unsichtbarem Wasserdampf. Er steigt mit der warmen Luft auf.', at: [60, 150], tag: [24, 140] },
    { id: 'wolken', name: 'Wolken', accepted: ['Wolke', 'Wolkenbildung', 'Kondensation', 'Kondensieren', 'Regenwolke', 'Regenwolken'], info: 'In der Höhe kühlt der Wasserdampf ab und wird wieder zu winzigen Tröpfchen (Kondensation): Es bilden sich Wolken.', at: [290, 40], tag: [356, 30] },
    { id: 'niederschlag', name: 'Niederschlag', accepted: ['Niederschläge', 'Regen', 'Schnee'], info: 'Werden die Tröpfchen in den Wolken zu schwer, fallen sie als Niederschlag zur Erde: als Regen, Schnee oder Hagel.', at: [240, 92], tag: [190, 108] },
    { id: 'fluss', name: 'Fluss', accepted: ['Flüsse', 'Bach', 'Bäche', 'Abfluss'], info: 'Bäche und Flüsse sammeln das Wasser an der Oberfläche und führen es zurück ins Meer.', at: [200, 214], tag: [184, 158] },
    { id: 'versickerung', name: 'Versickerung', accepted: ['Versickern', 'Sickerwasser'], info: 'Ein Teil des Regenwassers versickert: Es dringt durch den Boden in die Tiefe.', at: [266, 262], tag: [330, 262] },
    { id: 'grundwasser', name: 'Grundwasser', accepted: ['Grundwasserstrom'], info: 'Das versickerte Wasser sammelt sich über einer wasserundurchlässigen Schicht als Grundwasser. Es fliesst langsam weiter – zu Quellen, Flüssen oder ins Meer.', at: [236, 298], tag: [236, 331] },
    { id: 'meer', name: 'Meer', accepted: ['Ozean', 'See'], info: 'Im Meer sammelt sich das meiste Wasser der Erde. Hier verdunstet besonders viel Wasser – der Kreislauf beginnt von vorn.', at: [36, 266], tag: [36, 266] },
  ],
};

const MAGMA = '#f4722b';
const MAGMA_GLOW = '#ffb347';
const ASH_LAYER = '#d3cac0';
const LAVA_LAYER = '#9c6b57';
const ASH = '#aaa5b1';
const BOWL = '#6b4d44';

/** Round puffs that melt into one cloud: all outlines first, the fillings over them. */
const puffs = (circles: number[][], fill: string, more = '') =>
  circles.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${INK}" stroke-width="4"/>`).join('') +
  more +
  circles.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`).join('');

const VULKAN: Diagram = {
  id: 'vulkan',
  title: 'Aufbau eines Vulkans',
  keywords: ['vulkan', 'magma', '=lava'],
  width: 400,
  height: 360,
  art: [
    // The crust of the earth under the volcano, in layers of rock.
    `<rect x="0" y="252" width="400" height="108" fill="#dcba8b"/>`,
    shape('M0,288 C60,282 120,294 200,288 C280,282 340,294 400,288 L400,360 L0,360 Z', '#caa274', 'stroke="none"'),
    shape('M0,326 C80,320 140,332 200,326 C260,320 330,332 400,326 L400,360 L0,360 Z', '#b68d61', 'stroke="none"'),
    hint('M0,288 C60,282 120,294 200,288 C280,282 340,294 400,288 M0,326 C80,320 140,332 200,326 C260,320 330,332 400,326', '#a57e55', 2),
    // The cone: layers of ash and of lava, one over the other; on the right flank a small side cone.
    shape('M36,252 C95.4,242 141.6,176.5 168,98 L193.5,126 L206.5,126 L232,98 C239,118.8 247.4,138.7 257,156.9 L266,147 L273,162 L279,162 L286,151 C293,170 301,208 314.3,229.2 C329.5,241 346.2,249 364,252 Z', ASH_LAYER),
    shape('M60,252 C120.8,244.7 168,197.1 195,140 L205,140 C232,197.1 279.2,244.7 340,252 Z', LAVA_LAYER),
    shape('M84,252 C133.9,245.9 172.8,205.9 195,158 L205,158 C227.2,205.9 266.1,245.9 316,252 Z', ASH_LAYER),
    shape('M108,252 C147.2,247.1 177.6,214.8 195,176 L205,176 C222.4,214.8 252.8,247.1 292,252 Z', LAVA_LAYER),
    shape('M132,252 C160.3,248.2 182.4,223.6 195,194 L205,194 C217.6,223.6 239.7,248.2 268,252 Z', ASH_LAYER),
    shape('M156,252 C173.6,249.4 187.2,232.4 195,212 L205,212 C212.8,232.4 226.4,249.4 244,252 Z', LAVA_LAYER),
    hint('M0,252 H400', INK, 2),
    // Magma rises from the chamber through the vent; a side vent branches off.
    `<path d="M203,246 L275,164" fill="none" stroke="${INK}" stroke-width="9.6" stroke-linecap="round"/>`,
    shape('M193.5,126 L206.5,126 L208,252 L211,306 L189,306 L192,252 Z', MAGMA),
    shape('M104,328 C102,304 150,297 200,298 C250,297 298,304 296,328 C294,350 246,354 200,354 C154,354 106,350 104,328 Z', MAGMA),
    `<rect x="191.2" y="293" width="17.6" height="10" fill="${MAGMA}"/>`,
    `<path d="M201,248 L276.5,162" fill="none" stroke="${MAGMA}" stroke-width="6" stroke-linecap="round"/>`,
    // The craters, seen from the cut into their far walls.
    shape('M168,98 Q200,87 232,98 L206.5,126 L193.5,126 Z', BOWL),
    shape('M266,147 Q276,140 286,151 L279,162 L273,162 Z', BOWL),
    hint('M214,318 C236,308 262,312 278,324 M226,340 C244,332 262,334 274,340 M122,336 C128,344 140,346 150,346', MAGMA_GLOW, 2.6),
    // Lava runs over the rim of the crater and down the flank.
    shape('M181,112 C177,100 172,93 165,90 C148,127 131,164 107,191 C101,199 107,208 114.4,200.7 C136.7,173.3 154.8,137.3 168,98 Z', MAGMA),
    // Ash and gases shoot out of the crater.
    puffs(
      [[140, 56, 13], [164, 44, 20], [196, 34, 24], [232, 38, 22], [262, 50, 17], [212, 62, 20], [186, 64, 18], [200, 76, 11]],
      ASH,
      `<path d="M196.5,125 L203.5,125 L210,84 L190,84 Z" fill="${ASH}" stroke="${INK}" stroke-width="4" stroke-linejoin="round"/>`,
    ),
    `<path d="M196.5,125 L203.5,125 L210,84 L190,84 Z" fill="${ASH}"/>`,
    puffs([[280, 138, 6], [287, 129, 4.5]], ASH),
    hint('M152,40 C156,30 168,26 176,30 M218,24 C230,18 244,24 248,34 M190,58 C198,52 210,52 216,58', '#c9c5cf', 2.4),
  ].join(''),
  parts: [
    { id: 'magmakammer', name: 'Magmakammer', accepted: ['Magmaherd', 'Magma'], info: 'In der Magmakammer sammelt sich das Magma: glutflüssiges, geschmolzenes Gestein aus der Tiefe.', at: [150, 324], tag: [150, 324] },
    { id: 'schlot', name: 'Schlot', accepted: ['Förderschlot', 'Vulkanschlot', 'Hauptschlot'], info: 'Durch den Schlot steigt das Magma aus der Magmakammer nach oben bis zum Krater.', at: [200, 136], tag: [340, 104] },
    { id: 'krater', name: 'Krater', accepted: ['Hauptkrater', 'Vulkankrater'], info: 'Der Krater ist die trichterförmige Öffnung am Gipfel. Hier treten Lava, Asche und Gase aus.', at: [217, 106], tag: [282, 86] },
    { id: 'lavastrom', name: 'Lavastrom', accepted: ['Lava', 'Lavafluss'], info: 'Magma, das an die Oberfläche tritt, heisst Lava. Sie fliesst als glühender Lavastrom den Hang hinunter und erstarrt zu Gestein.', at: [135, 160], tag: [64, 124] },
    { id: 'aschewolke', name: 'Aschewolke', accepted: ['Asche', 'Aschenwolke', 'Eruptionswolke', 'Asche und Gase'], info: 'Bei einem Ausbruch schleudert der Vulkan Asche und Gase hoch in die Luft: Es entsteht eine Aschewolke.', at: [158, 42], tag: [60, 36] },
    { id: 'nebenkrater', name: 'Nebenkrater', accepted: ['Nebenschlot', 'Seitenkrater'], info: 'Manchmal bahnt sich das Magma einen Weg zur Seite. Dort entsteht am Hang ein kleiner Nebenkrater.', at: [276.5, 153], tag: [344, 178] },
    { id: 'schichten', name: 'Asche- und Lavaschichten', accepted: ['Schichten', 'Lavaschichten', 'Ascheschichten', 'Lava- und Ascheschichten', 'Gesteinsschichten'], info: 'Jeder Ausbruch hinterlässt eine Schicht aus Asche oder erstarrter Lava. So wächst der Schichtvulkan zu einem Kegel.', at: [124, 228], tag: [38, 198] },
    { id: 'erdkruste', name: 'Erdkruste', accepted: ['Kruste', 'Gestein', 'Gesteinsschichten'], info: 'Die Erdkruste ist die feste Gesteinshülle der Erde. Durch Risse und Spalten dringt das Magma in ihr nach oben.', at: [346, 306], tag: [346, 306] },
  ],
};

/*
 * The globe with an eighth cut out, seen from the front and a little from above (12°): the cut face at the
 * back stands upright (almost round), the one below lies flat (a narrow quarter of an ellipse).
 */
const wall = (radius: number, fill: string) => shape(`M168,162 L${168 + radius},162 A${radius},${round(radius * 0.978)} 0 0 0 168,${round(162 - radius * 0.978)} Z`, fill);
const floor = (radius: number, fill: string) => shape(`M168,162 L${168 + radius},162 A${radius},${round(radius * 0.208)} 0 0 1 168,${round(162 + radius * 0.208)} Z`, fill);

const ERDAUFBAU: Diagram = {
  id: 'erdaufbau',
  title: 'Schalenbau der Erde',
  keywords: ['erdaufbau', 'schalenbau der erde', 'schalenaufbau der erde', 'erdkern', 'erdmantel', 'erdkruste', 'erdinner', 'aufbau der erde', 'plattentektonik'],
  width: 400,
  height: 324,
  art: [
    // The globe: oceans, continents, the ice of the south.
    `<circle cx="168" cy="162" r="140" fill="#62aee8"/>`,
    shape('M70,92 C84,70 118,56 146,58 C150,72 138,84 128,92 C140,96 142,108 132,116 C122,122 118,134 124,146 C112,140 104,128 100,116 C88,112 74,106 70,92 Z', '#93cf6c'),
    shape('M112,180 C126,170 148,178 152,194 C154,210 142,222 136,240 C132,254 128,266 122,272 C114,258 112,238 110,224 C102,210 100,190 112,180 Z', '#93cf6c'),
    shape('M186,180 L254,180 C262,204 248,220 242,234 C238,250 232,264 222,270 C212,258 212,240 208,228 C198,220 184,204 186,186 Z', '#93cf6c'),
    shape('M108.8,288.9 A140,140 0 0 0 227.2,288.9 C210,280 190,286 168,282 C146,278 126,284 108.8,288.9 Z', '#ffffff'),
    `<circle cx="168" cy="162" r="140" fill="none" ${LINE}/>`,
    // The cut faces down to the centre: crust, mantle, outer and inner core.
    floor(140, '#77543a'),
    floor(131, '#d76a32'),
    floor(77, '#e6a630'),
    floor(31, '#efdc8a'),
    wall(140, '#8a6246'),
    wall(131, '#ee7b3d'),
    wall(77, '#f9bb3d'),
    wall(31, '#fff2ad'),
    hint('M176,114 q5,-5 10,0 t10,0 M178,98 q5,-5 10,0 t10,0 M214,128 q4,-4 8,0 t8,0', '#fde08a', 2.2),
  ].join(''),
  parts: [
    { id: 'erdkruste', name: 'Erdkruste', accepted: ['Kruste'], info: 'Die Erdkruste ist die dünne, feste Gesteinsschale ganz aussen. Auf ihr leben wir.', at: [287.6, 100.5], tag: [358, 92] },
    { id: 'erdmantel', name: 'Erdmantel', accepted: ['Mantel'], info: 'Der Erdmantel ist die dickste Schale der Erde. Sein heisses Gestein ist fest, fliesst aber ganz langsam wie eine zähe Masse.', at: [207, 69], tag: [207, 69] },
    { id: 'aeusserer_erdkern', name: 'äusserer Erdkern', accepted: ['äusserer Kern', 'flüssiger Erdkern', 'flüssiger Kern'], info: 'Der äussere Erdkern ist flüssig. Er besteht vor allem aus Eisen und Nickel.', at: [220.5, 145.5], tag: [220.5, 145.5] },
    { id: 'innerer_erdkern', name: 'innerer Erdkern', accepted: ['innerer Kern', 'fester Erdkern', 'fester Kern'], info: 'Der innere Erdkern besteht vor allem aus Eisen und Nickel. Er ist rund 5000 bis 6000 °C heiss – und wegen des riesigen Drucks trotzdem fest.', at: [179.5, 152.5], tag: [302, 24] },
  ],
};

/** The path of a planet: part of a circle around the sun, which lies left of the picture at (-150, 140). */
const orbit = (x: number) => {
  const radius = x + 150;
  const reach = round(Math.sqrt(radius * radius - 132 * 132) - 150);
  return `M${reach},8 A${radius},${radius} 0 0 1 ${reach},272`;
};
const planet = (x: number, radius: number, fill: string) => `<circle cx="${x}" cy="140" r="${radius}" fill="${fill}" ${LINE}/>`;
/** Stripes across a planet at (x, 140): each one as long as the disc is wide there. */
const stripes = (x: number, radius: number, offsets: number[], color: string, width: number) =>
  hint(
    offsets
      .map((dy) => {
        const half = round(Math.sqrt(radius * radius - dy * dy) - 2.4);
        return `M${x - half},${140 + dy} H${x + half}`;
      })
      .join(' '),
    color,
    width,
  );

const PLANETS = [64, 91, 121.5, 151, 195, 262, 320, 363];
const RING = 'transform="rotate(-14 262 140)"';
const ring = (d: string) => `<g ${RING}><path d="${d}" fill="none" stroke="${INK}" stroke-width="7.6"/><path d="${d}" fill="none" stroke="#c8a66c" stroke-width="4"/></g>`;

const SONNENSYSTEM: Diagram = {
  id: 'sonnensystem',
  title: 'Unser Sonnensystem',
  things: 'Himmelskörper',
  keywords: ['sonnensystem', 'planet', 'weltall', 'weltraum', '=astronomie'],
  width: 400,
  height: 280,
  art: [
    hint(PLANETS.map(orbit).join(' '), '#c9cfe2', 1.4),
    // The sun, far bigger than any planet: only its edge fits into the picture.
    `<path d="M0,6.4 A200,200 0 0 1 0,273.6 Z" fill="#ffe7a0"/>`,
    shape('M0,18.5 A192,192 0 0 1 0,261.5 Z', SUN),
    hint('M12,96 q8,-6 16,0 M8,188 q8,6 16,0', SUN_RAY, 2.4),
    // The four small planets of rock.
    planet(64, 7.5, '#b9b2aa'),
    hint('M61,142.5 q3,1.6 6,0', '#958d85', 1.6),
    planet(91, 10, '#f2d391'),
    hint('M84.5,136 q6.5,-3.4 13,0 M85.5,142 q5.5,2.8 11,0', '#dcae62', 1.8),
    planet(121.5, 10.5, '#4f9be6'),
    `<path d="M114.5,139 q5,-2.4 7.4,1.2 q2.4,3.6 -1.2,6 q-3.6,1.2 -6,-1.2 q-2.4,-3.6 -0.2,-6 Z M124,135 q3.4,-1 4.4,1.8 q0,3.2 -3.2,3.6 q-2.4,-1.6 -1.2,-5.4 Z" fill="#84cc6a"/>`,
    planet(151, 8.5, '#e2683f'),
    hint('M147,137 q4,-2.4 8,0', '#c24f2c', 1.8),
    // The four giants: Jupiter with its stripes and the red spot, Saturn with its rings, Uranus, Neptune.
    planet(195, 23, '#f0d3aa'),
    stripes(195, 23, [-12.5, -4.5, 5], '#d39a69', 3.4),
    `<ellipse cx="203" cy="151" rx="6" ry="3.6" fill="#d9603a"/>`,
    `<circle cx="195" cy="140" r="23" fill="none" ${LINE}/>`,
    ring('M231,140 A31,8.5 0 0 1 293,140'),
    planet(262, 18, '#f1dca4'),
    stripes(262, 18, [-8.5], '#dcc07e', 2.6),
    ring('M231,140 A31,8.5 0 0 0 293,140'),
    planet(320, 13.5, '#a8e2e4'),
    planet(363, 13, '#4c6fe0'),
    hint('M355.5,144 q7.5,4 15,0', '#86a2f2', 2),
  ].join(''),
  parts: [
    { id: 'sonne', name: 'Sonne', accepted: [], info: 'Die Sonne ist ein Stern: eine riesige, glühend heisse Gaskugel. Sie spendet Licht und Wärme, und alle Planeten kreisen um sie.', at: [22, 140], tag: [22, 140] },
    { id: 'merkur', name: 'Merkur', accepted: [], info: 'Der Merkur ist der kleinste Planet und der Sonne am nächsten. Für eine Runde um die Sonne braucht er nur 88 Tage.', at: [64, 136.5], tag: [64, 74] },
    { id: 'venus', name: 'Venus', accepted: [], info: 'Die Venus ist fast so gross wie die Erde. Unter ihrer dichten Wolkendecke ist sie der heisseste Planet.', at: [91, 145.5], tag: [91, 206] },
    { id: 'erde', name: 'Erde', accepted: ['Planet Erde'], info: 'Die Erde ist unser Heimatplanet – der einzige, auf dem wir Leben kennen. Für eine Runde um die Sonne braucht sie ein Jahr.', at: [121.5, 134], tag: [121.5, 74] },
    { id: 'mars', name: 'Mars', accepted: [], info: 'Der Mars heisst auch der Rote Planet: Rostiger Staub färbt seine Oberfläche rötlich.', at: [151, 144], tag: [151, 206] },
    { id: 'jupiter', name: 'Jupiter', accepted: [], info: 'Der Jupiter ist der grösste Planet, ein Gasriese. Sein Grosser Roter Fleck ist ein riesiger Wirbelsturm.', at: [195, 155], tag: [195, 214] },
    { id: 'saturn', name: 'Saturn', accepted: [], info: 'Der Saturn ist ein Gasriese mit auffälligen Ringen. Sie bestehen aus unzähligen Brocken aus Eis und Gestein.', at: [262, 129], tag: [262, 70] },
    { id: 'uranus', name: 'Uranus', accepted: [], info: 'Der Uranus ist ein kalter Eisriese. Seine Achse ist so stark geneigt, dass er auf der Seite liegend um die Sonne kreist.', at: [320, 147], tag: [320, 206] },
    { id: 'neptun', name: 'Neptun', accepted: [], info: 'Der Neptun ist der äusserste Planet. Für eine Runde um die Sonne braucht er rund 165 Jahre.', at: [363, 133], tag: [363, 74] },
  ],
};

export const ERDE: Diagram[] = [WASSERKREISLAUF, VULKAN, ERDAUFBAU, SONNENSYSTEM];
