import { badge, DE, frame, INK, num, numbers, plain, r1, short, xml } from './figureKit.ts';

/*
 * Pictures for geometry and arithmetic in the tasks of «Aufgaben»: shapes with their measures, angles, solids,
 * a coordinate grid, the number wall, the field of dots, a thermometer, a ruler and money. As everywhere, the
 * AI only names the picture and its numbers; the app draws – and works out what can be worked out (the number
 * wall, areas, volumes), so the second check has the right results at hand.
 */

type P = [number, number];

export type ShapeName =
  | 'rectangle'
  | 'square'
  | 'triangle'
  | 'triangle_iso'
  | 'triangle_equi'
  | 'triangle_any'
  | 'parallelogram'
  | 'trapezoid'
  | 'rhombus'
  | 'circle'
  | 'circle_d'
  | 'lshape';

/**
 * A flat shape with its measures written on it. `values` are the measures as numbers, `labels` what stands at
 * them, in the same order – and then at the further sides:
 *   rectangle [width, height] · square [side] · triangle (right-angled) [base, height] + slanted side ·
 *   triangle_iso [base, height] + leg · triangle_equi [side] + height · triangle_any [base, height] + left
 *   and right side · parallelogram [base, height] + slanted side · trapezoid [lower side, upper side, height]
 *   + leg · rhombus [diagonal e, diagonal f] + side · circle [radius] · circle_d [diameter] · lshape [whole
 *   width, whole height, width of the cut, height of the cut]
 */
export interface ShapeFigure {
  kind: 'shape';
  shape: ShapeName;
  values: number[];
  labels: string[];
}

/**
 * Angles. single: one angle [degrees] with its label; protractor: an angle on a protractor to read off
 * [degrees]; adjacent: two angles on a straight line, [the given one] with the labels of the given and of the
 * other one; triangle: a triangle with the angles [α, β] (γ follows) and the labels of all three.
 */
export interface AngleFigure {
  kind: 'angle';
  shape: 'single' | 'protractor' | 'adjacent' | 'triangle';
  values: number[];
  labels: string[];
}

/**
 * A solid in oblique view. cube [edge] · cuboid [length, width, height] · cylinder [radius, height] ·
 * pyramid (square base) [base edge, height] · cone [radius, height] · sphere [radius] · prism (triangular)
 * [base of the triangle, height of the triangle, length]. `labels` in the same order.
 */
export interface SolidFigure {
  kind: 'solid';
  shape: 'cube' | 'cuboid' | 'cylinder' | 'pyramid' | 'cone' | 'sphere' | 'prism';
  values: number[];
  labels: string[];
}

/**
 * A coordinate grid. points: single points; polygon: the points joined to a closed shape; path: joined in
 * their order; line: the straight line through two points; cells: a shape on squared paper without numbers,
 * to count its area.
 */
export interface GridFigure {
  kind: 'grid';
  shape: 'points' | 'polygon' | 'path' | 'line' | 'cells';
  /** [x from, x to, y from, y to] */
  range: [number, number, number, number];
  points: P[];
  /** The names of the points. */
  labels: string[];
}

/** A number wall: every brick is the sum of the two below it. `hidden` are bricks to work out, counted row by row from the top (0 is the top brick). */
export interface WallFigure {
  kind: 'wall';
  base: number[];
  hidden: number[];
}

/** A field of dots for multiplication; `split` colours the first so many columns differently (0: one colour). */
export interface DotsFigure {
  kind: 'dots';
  rows: number;
  columns: number;
  split: number;
}

export interface ThermometerFigure {
  kind: 'thermometer';
  value: number;
  from: number;
  to: number;
  step: number;
}

/** A ruler in centimetres with a bar lying on it from `from` to `to`. */
export interface RulerFigure {
  kind: 'ruler';
  from: number;
  to: number;
}

/** Swiss coins and notes, each one by its value in francs. */
export interface MoneyFigure {
  kind: 'money';
  values: number[];
}

export type MathFigure = ShapeFigure | AngleFigure | SolidFigure | GridFigure | WallFigure | DotsFigure | ThermometerFigure | RulerFigure | MoneyFigure;
export type MathKind = MathFigure['kind'];

export const MATH_KINDS: readonly MathKind[] = ['shape', 'angle', 'solid', 'grid', 'wall', 'dots', 'thermometer', 'ruler', 'money'];

export const MATH_NAME: Record<MathKind, string> = {
  shape: 'Figuren mit Massen',
  angle: 'Winkel',
  solid: 'Körper',
  grid: 'Koordinatensystem',
  wall: 'Zahlenmauer',
  dots: 'Punktefeld',
  thermometer: 'Thermometer',
  ruler: 'Lineal',
  money: 'Geld',
};

/**
 * Words of a topic that call for one of these pictures – narrow, as for the diagrams: «Winkelried» is no
 * angle, the «menschliche Körper» no solid, the «Pyramiden von Gizeh» no geometry.
 */
export const MATH_WORDS: Record<MathKind, RegExp> = {
  shape:
    /geometr|flächeninhalt|flächen? (?:berechnen|messen|vergleichen|und umfang)|umfang und fläche|(?<![a-zäöü])umfang (?:berechnen|von|eines|des)|rechteck|(?<![a-zäöü])quadrat(?![a-zäöü])|(?<![a-zäöü])dreieck|viereck|parallelogramm|(?<![a-zäöü])trapez|(?<![a-zäöü])raute|rhombus|(?<![a-zäöü])kreis(?:e|es|fläche|umfang)?(?![a-zäöü])|pythagoras|(?<![a-zäöü])radius|durchmesser|zusammengesetzte[nr]? (?:fläche|figur)/,
  angle: /(?<![a-zäöü])winkel(?!ried)|geodreieck/,
  solid:
    /(?<![a-zäöü])quader|(?<![a-zäöü])zylinder|(?<![a-zäöü])prism(?:a|en)|volumen|rauminhalt|geometrische[nr]? körper|körpernetz|würfelnetz|ecken,? (?:und )?kanten|oberflächeninhalt|mantelfläche|schrägbild/,
  grid: /koordinatensystem|(?<![a-zäöü])koordinaten?(?![a-zäöü])|lineare[nr]? funktion|funktionsgraph|funktionsgleichung|steigungsdreieck|(?<![a-zäöü])proportionalität|häuschen ?(?:zählen|papier)|kästchen zählen|(?<![a-zäöü])gitternetz/,
  wall: /zahlenmauer|rechenmauer/,
  dots: /einmaleins|(?<![0-9a-z])1 ?[x×] ?1(?![0-9a-z])|punktefeld|punktfeld|malfeld|malreihe|(?:zweier|dreier|vierer|fünfer|sechser|siebner|siebener|achter|neuner|zehner)reihe|(?<![a-zäöü])malrechn/,
  thermometer: /thermometer|temperatur|minusgrad|(?<![a-zäöü])celsius|negative zahl/,
  ruler: /(?<![a-zäöü])lineal|längen? (?:messen|schätzen|vergleichen)|strecken? messen|(?<![a-zäöü])zentimeter|(?<![a-zäöü])millimeter|längenmass/,
  money: /franken und rappen|(?<![a-zäöü])rappen(?![a-zäöü])|rückgeld|wechselgeld|rechnen mit geld|geldbetr[aä]g/,
};

/* ------------------------------------------------------------ checking */

const SHAPES: Record<ShapeName, { need: number; labels: number; names: string[]; title: string }> = {
  rectangle: { need: 2, labels: 2, names: ['rechteck'], title: 'Rechteck' },
  square: { need: 1, labels: 1, names: ['quadrat'], title: 'Quadrat' },
  triangle: { need: 2, labels: 3, names: ['dreieck', 'rechtwinkliges_dreieck', 'right_triangle', 'triangle_right'], title: 'Rechtwinkliges Dreieck' },
  triangle_iso: { need: 2, labels: 3, names: ['gleichschenkliges_dreieck', 'isosceles', 'triangle_isosceles'], title: 'Gleichschenkliges Dreieck' },
  triangle_equi: { need: 1, labels: 2, names: ['gleichseitiges_dreieck', 'equilateral', 'triangle_equilateral'], title: 'Gleichseitiges Dreieck' },
  triangle_any: { need: 2, labels: 4, names: ['allgemeines_dreieck', 'triangle_general', 'triangle_height'], title: 'Dreieck mit eingezeichneter Höhe' },
  parallelogram: { need: 2, labels: 3, names: ['parallelogramm'], title: 'Parallelogramm' },
  trapezoid: { need: 3, labels: 4, names: ['trapez', 'trapezium'], title: 'Trapez' },
  rhombus: { need: 2, labels: 3, names: ['raute', 'rhombe'], title: 'Raute' },
  circle: { need: 1, labels: 1, names: ['kreis'], title: 'Kreis mit Radius' },
  circle_d: { need: 1, labels: 1, names: ['kreis_d', 'circle_diameter', 'durchmesser'], title: 'Kreis mit Durchmesser' },
  lshape: { need: 4, labels: 4, names: ['l_form', 'l_shape', 'zusammengesetzt', 'zusammengesetzte_fläche'], title: 'Zusammengesetzte Fläche (L-Form)' },
};

const SOLIDS: Record<SolidFigure['shape'], { need: number; names: string[]; title: string }> = {
  cube: { need: 1, names: ['würfel'], title: 'Würfel' },
  cuboid: { need: 3, names: ['quader'], title: 'Quader' },
  cylinder: { need: 2, names: ['zylinder'], title: 'Zylinder' },
  pyramid: { need: 2, names: ['pyramide'], title: 'Pyramide mit quadratischer Grundfläche' },
  cone: { need: 2, names: ['kegel'], title: 'Kegel' },
  sphere: { need: 1, names: ['kugel'], title: 'Kugel' },
  prism: { need: 3, names: ['prisma', 'dreiecksprisma'], title: 'Dreiecksprisma' },
};

const ANGLES: Record<AngleFigure['shape'], string[]> = {
  single: ['winkel', 'einzeln'],
  protractor: ['winkelmesser', 'geodreieck'],
  adjacent: ['nebenwinkel'],
  triangle: ['dreieck', 'innenwinkel', 'winkelsumme'],
};

const GRIDS: Record<GridFigure['shape'], string[]> = {
  points: ['punkte', 'point'],
  polygon: ['vieleck', 'figur'],
  path: ['streckenzug', 'graph'],
  line: ['gerade', 'funktion'],
  cells: ['häuschen', 'raster', 'kästchen'],
};

/** The coins and notes of Switzerland, in francs. */
export const MONEY = [1000, 200, 100, 50, 20, 10, 5, 2, 1, 0.5, 0.2, 0.1, 0.05];

/** Finds a kind by its name or one of its German names. */
function named<K extends string>(table: Record<K, string[] | { names: string[] }>, raw: string): K | null {
  const name = plain(raw).replace(/[\s-]+/g, '_');
  for (const key of Object.keys(table) as K[]) {
    const entry = table[key];
    if (key === name || (Array.isArray(entry) ? entry : entry.names).includes(name)) return key;
  }
  return null;
}

const texts = (value: unknown, count: number, length = 16) => (Array.isArray(value) ? value : []).map((label) => short(label, length)).slice(0, count);

/** What stands at the measures: the labels of the AI, or – with a unit and no labels – the numbers themselves. */
function measureLabels(data: Record<string, unknown>, values: number[], count: number): string[] {
  const labels = texts(data.labels, count);
  const unit = short(data.unit, 8);
  if (labels.some(Boolean) || !unit) return labels;
  return values.map((value) => `${DE(value)} ${unit}`);
}

/** The value of every brick of a number wall, row by row from the top. */
export function wallBricks(base: readonly number[]): number[] {
  const rows: number[][] = [[...base]];
  while (rows[0]!.length > 1) rows.unshift(rows[0]!.slice(1).map((value, i) => Math.round((value + rows[0]![i]!) * 100) / 100));
  return rows.flat();
}

/** Whether the hidden bricks of a wall can be worked out from the visible ones, each from two neighbours. */
function wallSolvable(size: number, hidden: readonly number[]): boolean {
  const total = (size * (size + 1)) / 2;
  const known = Array.from({ length: total }, (_, i) => !hidden.includes(i));
  const at = (row: number, col: number) => (row * (row + 1)) / 2 + col;
  for (let changed = true; changed; ) {
    changed = false;
    for (let row = 0; row < size - 1; row++) {
      for (let col = 0; col <= row; col++) {
        const trio = [at(row, col), at(row + 1, col), at(row + 1, col + 1)];
        const open = trio.filter((index) => !known[index]);
        if (open.length === 1) {
          known[open[0]!] = true;
          changed = true;
        }
      }
    }
  }
  return known.every(Boolean);
}

/**
 * One of the pictures of this file, from the flat form of the AI (`name`, `values`, `labels`, `range`,
 * `unit`) or as it was stored – or null if it cannot be drawn.
 */
export function toMathFigure(kind: MathKind, data: Record<string, unknown>): MathFigure | null {
  const name = short(data.name ?? data.shape, 40);
  const values = numbers(data.values, 24);

  if (kind === 'shape') {
    const shape = named(SHAPES, name);
    if (!shape) return null;
    const { need, labels } = SHAPES[shape];
    const sizes = values.slice(0, need);
    if (sizes.length < need || sizes.some((v) => v <= 0 || v > 1e6)) return null;
    // A sketch does not have to be true to scale, but a needle-thin shape cannot be labelled.
    const [a, b = a, c = b, d = c] = sizes as [number, number?, number?, number?];
    if (shape === 'trapezoid') {
      if (Math.max(a, b) / c > 6 || c / Math.max(a, b) > 3 || Math.max(a, b) / Math.min(a, b) > 5) return null;
    } else if (shape === 'lshape') {
      if (c >= a * 0.85 || d >= b * 0.85 || c <= a * 0.15 || d <= b * 0.15 || Math.max(a, b) / Math.min(a, b) > 4) return null;
    } else if (need === 2 && Math.max(a, b) / Math.min(a, b) > 6) return null;
    return { kind, shape, values: sizes, labels: measureLabels(data, sizes, labels) };
  }

  if (kind === 'angle') {
    const shape = named(ANGLES, name) ?? 'single';
    const degrees = values.map((v) => Math.round(v));
    const [first, second] = degrees;
    if (first === undefined) return null;
    if (shape === 'single') return first >= 5 && first <= 355 ? { kind, shape, values: [first], labels: texts(data.labels, 1, 12) } : null;
    if (shape === 'protractor') return first >= 0 && first <= 180 ? { kind, shape, values: [first], labels: [] } : null;
    if (shape === 'adjacent') return first >= 10 && first <= 170 ? { kind, shape, values: [first], labels: texts(data.labels, 2, 12) } : null;
    if (second === undefined || first < 15 || second < 15 || first + second > 165) return null;
    return { kind, shape, values: [first, second], labels: texts(data.labels, 3, 12) };
  }

  if (kind === 'solid') {
    const shape = named(SOLIDS, name);
    if (!shape) return null;
    const { need } = SOLIDS[shape];
    const sizes = values.slice(0, need);
    if (sizes.length < need || sizes.some((v) => v <= 0 || v > 1e6)) return null;
    return { kind, shape, values: sizes, labels: measureLabels(data, sizes, need) };
  }

  if (kind === 'grid') {
    const shape = named(GRIDS, name) ?? 'points';
    const box = numbers(data.range, 4).map((v) => Math.round(v));
    const range: GridFigure['range'] = box.length === 4 ? [box[0]!, box[1]!, box[2]!, box[3]!] : [0, 10, 0, 10];
    const [x0, x1, y0, y1] = range;
    if (x1 - x0 < 2 || y1 - y0 < 2 || x1 - x0 > 20 || y1 - y0 > 20) return null;
    const stored = Array.isArray(data.points) ? (data.points as unknown[]).flatMap((point) => numbers(point, 2)) : values;
    const points: P[] = [];
    for (let i = 0; i + 1 < stored.length; i += 2) points.push([stored[i]!, stored[i + 1]!]);
    if (points.some(([x, y]) => x < x0 || x > x1 || y < y0 || y > y1)) return null;
    const [least, most] = shape === 'polygon' || shape === 'cells' ? [3, 10] : shape === 'line' ? [2, 2] : shape === 'path' ? [2, 12] : [1, 8];
    if (points.length < least || points.length > most) return null;
    if (shape === 'line' && points[0]![0] === points[1]![0] && points[0]![1] === points[1]![1]) return null;
    if (shape === 'cells' && points.some(([x, y]) => !Number.isInteger(x) || !Number.isInteger(y))) return null;
    return { kind, shape, range, points, labels: shape === 'cells' ? [] : texts(data.labels, points.length, 3) };
  }

  if (kind === 'wall') {
    const base = (Array.isArray(data.base) ? numbers(data.base, 5) : values.slice(0, 5)).map((v) => Math.round(v * 100) / 100);
    if (base.length < 2 || base.some((v) => v < 0 || v > 10000)) return null;
    const total = (base.length * (base.length + 1)) / 2;
    // Which bricks are asked for: stored indices, or «?» in the list of the AI (row by row from the top).
    const marks = Array.isArray(data.labels) ? data.labels.map((label) => String(label).trim()) : [];
    let hidden = Array.isArray(data.hidden)
      ? numbers(data.hidden, total).filter((index) => Number.isInteger(index) && index >= 0 && index < total)
      : marks.length === total
        ? marks.flatMap((mark, index) => (mark === '?' || mark === '' ? [index] : []))
        : [];
    hidden = [...new Set(hidden)].sort((x, y) => x - y);
    // Without a wall that can be worked out: the classic one – the bottom row is given.
    if (hidden.length === 0 || hidden.length === total || !wallSolvable(base.length, hidden)) hidden = Array.from({ length: total - base.length }, (_, i) => i);
    return { kind, base, hidden };
  }

  if (kind === 'dots') {
    const rows = Math.round(num(data.rows) ?? values[0] ?? 0);
    const columns = Math.round(num(data.columns) ?? values[1] ?? 0);
    const split = Math.round(num(data.split) ?? values[2] ?? 0);
    if (rows < 1 || rows > 10 || columns < 1 || columns > 10) return null;
    return { kind, rows, columns, split: split > 0 && split < columns ? split : 0 };
  }

  if (kind === 'thermometer') {
    const value = num(data.value) ?? values[0] ?? null;
    if (value === null) return null;
    const box = numbers(data.range, 3);
    let from = num(data.from) ?? box[0] ?? Math.floor((value - 20) / 10) * 10;
    let to = num(data.to) ?? box[1] ?? from + 50;
    let step = num(data.step) ?? box[2] ?? 1;
    if (to <= from || value < from || value > to) [from, to] = [Math.floor((value - 20) / 10) * 10, Math.floor((value - 20) / 10) * 10 + 50];
    if (step <= 0 || (to - from) / step > 60 || (to - from) / step < 4) step = (to - from) / 50 >= 1 ? Math.ceil((to - from) / 50) : 1;
    // The column has to end on a line, or halfway between two.
    const position = ((value - from) / step) * 2;
    if (Math.abs(position - Math.round(position)) > 1e-6) return null;
    return { kind, value, from, to, step };
  }

  if (kind === 'ruler') {
    const from = Math.round((num(data.from) ?? values[0] ?? -1) * 10) / 10;
    const to = Math.round((num(data.to) ?? values[1] ?? -1) * 10) / 10;
    if (from < 0 || to > 15 || to - from < 0.5) return null;
    return { kind, from, to };
  }

  // Money: only what exists, the largest first.
  const coins = values.map((value) => MONEY.find((unit) => Math.abs(unit - value) < 1e-9)).filter((value): value is number => value !== undefined);
  if (coins.length === 0 || coins.length !== values.length || coins.length > 12) return null;
  return { kind: 'money', values: coins.sort((x, y) => y - x) };
}

/* ----------------------------------------------------------- in words */

const n2 = (value: number) => DE(Math.round(value * 100) / 100);
const franc = (value: number) => (value >= 1 ? `${DE(value)} Fr.` : `${Math.round(value * 100)} Rp.`);

/** The bricks of a wall that are asked for, with their values, in the order of their numbers. */
export function wallBlanks(figure: WallFigure): { number: number; value: number }[] {
  const bricks = wallBricks(figure.base);
  return figure.hidden.map((index, i) => ({ number: i + 1, value: bricks[index]! }));
}

/** What the picture shows, in words that do not give the answer away – read out instead of the picture. */
export function mathAlt(figure: MathFigure): string {
  const said = (labels: string[]) => (labels.filter(Boolean).length ? ` mit den Angaben ${labels.filter(Boolean).join(', ')}` : '');
  switch (figure.kind) {
    case 'shape':
      return `${SHAPES[figure.shape].title}${said(figure.labels)}`;
    case 'angle':
      return figure.shape === 'protractor' ? 'Ein Winkel auf einem Winkelmesser' : `${figure.shape === 'single' ? 'Ein Winkel' : figure.shape === 'adjacent' ? 'Zwei Nebenwinkel an einer Geraden' : 'Dreieck mit seinen Innenwinkeln'}${said(figure.labels)}`;
    case 'solid':
      return `${SOLIDS[figure.shape].title} im Schrägbild${said(figure.labels)}`;
    case 'grid': {
      const points = figure.points.map(([x, y], i) => `${figure.labels[i] ? `${figure.labels[i]} ` : ''}(${DE(x)} | ${DE(y)})`).join(', ');
      if (figure.shape === 'cells') return `Figur auf Häuschenpapier mit den Ecken ${points}`;
      const what = figure.shape === 'polygon' ? 'Figur mit den Ecken' : figure.shape === 'line' ? 'Gerade durch die Punkte' : figure.shape === 'path' ? 'Streckenzug durch die Punkte' : 'Punkte';
      return `Koordinatensystem, x von ${figure.range[0]} bis ${figure.range[1]}, y von ${figure.range[2]} bis ${figure.range[3]}: ${what} ${points}`;
    }
    case 'wall': {
      const bricks = wallBricks(figure.base);
      const rows: string[] = [];
      for (let row = 0, index = 0; row < figure.base.length; row++) {
        const cells: string[] = [];
        for (let col = 0; col <= row; col++, index++) cells.push(figure.hidden.includes(index) ? `Nummer ${figure.hidden.indexOf(index) + 1}` : DE(bricks[index]!));
        rows.push(cells.join(', '));
      }
      return `Zahlenmauer, von oben nach unten: ${rows.join('; ')}`;
    }
    case 'dots':
      return `Punktefeld mit ${figure.rows} ${figure.rows === 1 ? 'Reihe' : 'Reihen'} zu je ${figure.columns} ${figure.columns === 1 ? 'Punkt' : 'Punkten'}${figure.split ? `, nach ${figure.split} Punkten in zwei Farben geteilt` : ''}`;
    case 'thermometer':
      return `Thermometer mit einer Skala von ${DE(figure.from)} bis ${DE(figure.to)} Grad Celsius`;
    case 'ruler':
      return 'Lineal in Zentimetern, darauf liegt ein Stift';
    case 'money':
      return `Geld: ${figure.values.map(franc).join(', ')}`;
  }
}

/** Everything the picture shows, with what follows from it – for the second check by the AI and for the tests. */
export function mathFacts(figure: MathFigure): string {
  const alt = mathAlt(figure);
  switch (figure.kind) {
    case 'shape': {
      const [a, b = 0, c = 0, d = 0] = figure.values as [number, number?, number?, number?];
      const facts: Record<ShapeName, string> = {
        rectangle: `Seiten ${DE(a)} und ${DE(b)}: Umfang ${n2(2 * (a + b))}, Fläche ${n2(a * b)}`,
        square: `Seite ${DE(a)}: Umfang ${n2(4 * a)}, Fläche ${n2(a * a)}`,
        triangle: `Katheten ${DE(a)} und ${DE(b)}: Hypotenuse ${n2(Math.hypot(a, b))}, Fläche ${n2((a * b) / 2)}, Umfang ${n2(a + b + Math.hypot(a, b))}`,
        triangle_iso: `Grundseite ${DE(a)}, Höhe ${DE(b)}: Schenkel ${n2(Math.hypot(a / 2, b))}, Fläche ${n2((a * b) / 2)}`,
        triangle_equi: `Seite ${DE(a)}: Höhe ${n2((a * Math.sqrt(3)) / 2)}, Umfang ${n2(3 * a)}, Fläche ${n2((a * a * Math.sqrt(3)) / 4)}`,
        triangle_any: `Grundseite ${DE(a)}, Höhe ${DE(b)}: Fläche ${n2((a * b) / 2)}`,
        parallelogram: `Grundseite ${DE(a)}, Höhe ${DE(b)}: Fläche ${n2(a * b)}`,
        trapezoid: `parallele Seiten ${DE(a)} und ${DE(b)}, Höhe ${DE(c)}: Fläche ${n2(((a + b) / 2) * c)}`,
        rhombus: `Diagonalen ${DE(a)} und ${DE(b)}: Seite ${n2(Math.hypot(a / 2, b / 2))}, Fläche ${n2((a * b) / 2)}`,
        circle: `Radius ${DE(a)}: Durchmesser ${n2(2 * a)}, Umfang ${n2(2 * Math.PI * a)}, Fläche ${n2(Math.PI * a * a)}`,
        circle_d: `Durchmesser ${DE(a)}: Radius ${n2(a / 2)}, Umfang ${n2(Math.PI * a)}, Fläche ${n2((Math.PI * a * a) / 4)}`,
        lshape: `ganze Breite ${DE(a)}, ganze Höhe ${DE(b)}, Ausschnitt ${DE(c)} mal ${DE(d)}: Umfang ${n2(2 * (a + b))}, Fläche ${n2(a * b - c * d)}`,
      };
      return `${alt} – ${facts[figure.shape]}`;
    }
    case 'angle': {
      const [a, b = 0] = figure.values as [number, number?];
      if (figure.shape === 'adjacent') return `${alt} – gegeben ${a}°, der andere Winkel ${180 - a}°`;
      if (figure.shape === 'triangle') return `${alt} – α = ${a}°, β = ${b}°, γ = ${180 - a - b}°`;
      return `${alt} – der Winkel misst ${a}° (${a < 90 ? 'spitzer' : a === 90 ? 'rechter' : a < 180 ? 'stumpfer' : a === 180 ? 'gestreckter' : 'überstumpfer'} Winkel)`;
    }
    case 'solid': {
      const [a, b = 0, c = 0] = figure.values as [number, number?, number?];
      const facts: Record<SolidFigure['shape'], string> = {
        cube: `Kante ${DE(a)}: Volumen ${n2(a ** 3)}, Oberfläche ${n2(6 * a * a)}`,
        cuboid: `${DE(a)} mal ${DE(b)} mal ${DE(c)}: Volumen ${n2(a * b * c)}, Oberfläche ${n2(2 * (a * b + a * c + b * c))}`,
        cylinder: `Radius ${DE(a)}, Höhe ${DE(b)}: Volumen ${n2(Math.PI * a * a * b)}, Oberfläche ${n2(2 * Math.PI * a * (a + b))}`,
        pyramid: `Grundkante ${DE(a)}, Höhe ${DE(b)}: Volumen ${n2((a * a * b) / 3)}`,
        cone: `Radius ${DE(a)}, Höhe ${DE(b)}: Volumen ${n2((Math.PI * a * a * b) / 3)}`,
        sphere: `Radius ${DE(a)}: Volumen ${n2((4 / 3) * Math.PI * a ** 3)}, Oberfläche ${n2(4 * Math.PI * a * a)}`,
        prism: `Dreieck mit Grundseite ${DE(a)} und Höhe ${DE(b)}, Länge ${DE(c)}: Volumen ${n2(((a * b) / 2) * c)}`,
      };
      return `${alt} – ${facts[figure.shape]}`;
    }
    case 'grid': {
      const [p, q] = figure.points as [P, P?];
      if (figure.shape === 'line' && q) {
        if (q[0] === p[0]) return `${alt} – senkrechte Gerade x = ${DE(p[0])}`;
        const slope = (q[1] - p[1]) / (q[0] - p[0]);
        return `${alt} – Steigung ${n2(slope)}, y-Achsenabschnitt ${n2(p[1] - slope * p[0])}`;
      }
      if (figure.shape === 'polygon' || figure.shape === 'cells') {
        const area = Math.abs(figure.points.reduce((sum, [x, y], i) => sum + x * figure.points[(i + 1) % figure.points.length]![1] - figure.points[(i + 1) % figure.points.length]![0] * y, 0)) / 2;
        const around = figure.points.reduce((sum, [x, y], i) => sum + Math.hypot(figure.points[(i + 1) % figure.points.length]![0] - x, figure.points[(i + 1) % figure.points.length]![1] - y), 0);
        return `${alt} – Fläche ${n2(area)} Häuschen, Umfang ${n2(around)} Häuschenlängen`;
      }
      return alt;
    }
    case 'wall':
      return `${alt} – ${wallBlanks(figure)
        .map(({ number, value }) => `Nummer ${number} = ${DE(value)}`)
        .join(', ')}`;
    case 'dots':
      return `${alt} – ${figure.rows} · ${figure.columns} = ${figure.rows * figure.columns}${figure.split ? ` (${figure.rows} · ${figure.split} + ${figure.rows} · ${figure.columns - figure.split})` : ''}`;
    case 'thermometer':
      return `${alt} – es zeigt ${DE(figure.value)} °C`;
    case 'ruler':
      return `${alt} – von ${DE(figure.from)} cm bis ${DE(figure.to)} cm, also ${n2(figure.to - figure.from)} cm lang`;
    case 'money':
      return `${alt} – zusammen ${n2(figure.values.reduce((sum, value) => sum + value, 0))} Franken`;
  }
}

/* ------------------------------------------------------------- drawing */

const W = 400;
const FILL = '#fff3b0';
const FACE = ['#fff3b0', '#ffe07a', '#f3c948'];
const DASH = 'stroke-dasharray="5 4"';
const white = (height: number) => `<rect width="${W}" height="${Math.round(height)}" fill="#ffffff"/>`;
/** A label; with `halo` it is drawn on a rim of that colour, so lines behind it do not cross the letters. */
const tag = (x: number, y: number, label: string | undefined, anchor: 'start' | 'middle' | 'end' = 'middle', size = 14, halo = '') => {
  if (!label) return '';
  const at = `x="${r1(x)}" y="${r1(y)}" text-anchor="${anchor}" font-size="${size}" font-weight="700"`;
  return (halo ? `<text ${at} fill="${halo}" stroke="${halo}" stroke-width="5" stroke-linejoin="round">${xml(label)}</text>` : '') + `<text ${at} fill="${INK}">${xml(label)}</text>`;
};
const pts = (points: P[]) => points.map(([x, y]) => `${r1(x)},${r1(y)}`).join(' ');
const poly = (points: P[], fill: string, more = '') => `<polygon points="${pts(points)}" fill="${fill}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round" ${more}/>`;
const seg = (a: P, b: P, more = '', width = 2) => `<line x1="${r1(a[0])}" y1="${r1(a[1])}" x2="${r1(b[0])}" y2="${r1(b[1])}" stroke="${INK}" stroke-width="${width}" stroke-linecap="round" ${more}/>`;
const dot = (p: P, radius = 3.2) => `<circle cx="${r1(p[0])}" cy="${r1(p[1])}" r="${radius}" fill="${INK}"/>`;
const mid = (a: P, b: P): P => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** A label beside the middle of an edge, on the side away from `inside`. */
function edgeTag(a: P, b: P, label: string | undefined, inside: P, gap = 13): string {
  if (!label) return '';
  const m = mid(a, b);
  let normal: P = [-(b[1] - a[1]), b[0] - a[0]];
  const length = Math.hypot(normal[0], normal[1]) || 1;
  normal = [normal[0] / length, normal[1] / length];
  if ((m[0] - inside[0]) * normal[0] + (m[1] - inside[1]) * normal[1] < 0) normal = [-normal[0], -normal[1]];
  const anchor = normal[0] > 0.35 ? 'start' : normal[0] < -0.35 ? 'end' : 'middle';
  return tag(m[0] + normal[0] * gap, m[1] + normal[1] * gap + (normal[1] > 0.35 ? 10 : normal[1] < -0.35 ? -1 : 5), label, anchor);
}

/** The small square of a right angle at `corner`, between the directions to `p` and `q`. */
function rightAngle(corner: P, p: P, q: P, size = 11): string {
  const unit = (to: P): P => {
    const length = Math.hypot(to[0] - corner[0], to[1] - corner[1]) || 1;
    return [((to[0] - corner[0]) / length) * size, ((to[1] - corner[1]) / length) * size];
  };
  const [u, v] = [unit(p), unit(q)];
  return `<path d="M${r1(corner[0] + u[0])},${r1(corner[1] + u[1])} L${r1(corner[0] + u[0] + v[0])},${r1(corner[1] + u[1] + v[1])} L${r1(corner[0] + v[0])},${r1(corner[1] + v[1])}" fill="none" stroke="${INK}" stroke-width="1.5"/>`;
}

function shapeSvg(figure: ShapeFigure): string {
  const [a, b = a, c = 0, d = 0] = figure.values as [number, number?, number?, number?];
  const L = figure.labels;
  if (figure.shape === 'circle' || figure.shape === 'circle_d') {
    const [cx, cy, radius] = [200, 110, 86];
    const line = figure.shape === 'circle' ? seg([cx, cy], [cx + radius, cy]) : seg([cx - radius, cy], [cx + radius, cy]);
    return frame(W, 220, `${white(220)}<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${FILL}" stroke="${INK}" stroke-width="2.4"/>${line}${dot([cx, cy])}${tag(figure.shape === 'circle' ? cx + radius / 2 : cx, cy - 8, L[0])}`);
  }
  // The shape in its own measures (y upwards), then fitted into the picture – as true to scale as the space allows.
  let outline: P[];
  let extras: (to: (p: P) => P, centre: P) => string = () => '';
  let edges: [number, number, string | undefined][] = [];
  switch (figure.shape) {
    case 'square':
    case 'rectangle': {
      const height = figure.shape === 'square' ? a : b;
      outline = [[0, 0], [a, 0], [a, height], [0, height]];
      edges = [[0, 1, L[0]], [1, 2, figure.shape === 'square' ? undefined : L[1]]];
      break;
    }
    case 'triangle':
      outline = [[0, 0], [a, 0], [0, b]];
      edges = [[0, 1, L[0]], [2, 0, L[1]], [1, 2, L[2]]];
      extras = (to) => rightAngle(to([0, 0]), to([a, 0]), to([0, b]), 13);
      break;
    case 'triangle_iso':
    case 'triangle_equi':
    case 'triangle_any': {
      const height = figure.shape === 'triangle_equi' ? (a * Math.sqrt(3)) / 2 : b;
      const foot = figure.shape === 'triangle_any' ? a * 0.36 : a / 2;
      outline = [[0, 0], [a, 0], [foot, height]];
      const heightLabel = figure.shape === 'triangle_equi' ? L[1] : L[1];
      edges = figure.shape === 'triangle_iso' ? [[0, 1, L[0]], [1, 2, L[2]]] : figure.shape === 'triangle_equi' ? [[0, 1, L[0]]] : [[0, 1, L[0]], [2, 0, L[2]], [1, 2, L[3]]];
      // The height is drawn where it is given or asked for.
      if (figure.shape !== 'triangle_equi' || heightLabel) {
        extras = (to) => {
          const [top, base] = [to([foot, height]), to([foot, 0])];
          return seg(top, base, DASH, 1.6) + rightAngle(base, to([a, 0]), top, 9) + tag(base[0] + 7, (top[1] + base[1]) / 2 + 5, heightLabel, 'start', 13);
        };
      }
      break;
    }
    case 'parallelogram': {
      const shift = Math.min(a * 0.32, b * 0.7);
      outline = [[0, 0], [a, 0], [a + shift, b], [shift, b]];
      edges = [[0, 1, L[0]], [3, 0, L[2]]];
      extras = (to) => {
        const [top, base] = [to([shift, b]), to([shift, 0])];
        return seg(top, base, DASH, 1.6) + rightAngle(base, to([a, 0]), top, 9) + tag(base[0] + 7, (top[1] + base[1]) / 2 + 5, L[1], 'start', 13);
      };
      break;
    }
    case 'trapezoid': {
      const left = Math.max(0, (a - b) * 0.38);
      const inset = a >= b ? left : 0;
      const low = a >= b ? 0 : (b - a) * 0.38;
      outline = [[low, 0], [low + a, 0], [inset + b, c], [inset, c]];
      edges = [[0, 1, L[0]], [2, 3, L[1]], [1, 2, L[3]]];
      extras = (to) => {
        const x = Math.max(inset, low) + Math.min(a, b) * 0.25;
        const [top, base] = [to([x, c]), to([x, 0])];
        return seg(top, base, DASH, 1.6) + rightAngle(base, to([low + a, 0]), top, 9) + tag(base[0] + 7, (top[1] + base[1]) / 2 + 5, L[2], 'start', 13);
      };
      break;
    }
    case 'rhombus':
      outline = [[-a / 2, 0], [0, -b / 2], [a / 2, 0], [0, b / 2]];
      edges = [[2, 3, L[2]]];
      extras = (to) =>
        seg(to([-a / 2, 0]), to([a / 2, 0]), DASH, 1.6) +
        seg(to([0, -b / 2]), to([0, b / 2]), DASH, 1.6) +
        // The two diagonals are labelled in opposite corners, so the labels never meet.
        tag(to([-a / 4, 0])[0], to([-a / 4, 0])[1] + 15, L[0], 'middle', 12.5, FILL) +
        tag(to([0, b / 4])[0] + 7, to([0, b / 4])[1] + 6, L[1], 'start', 12.5, FILL);
      break;
    default:
      // An L: a rectangle with a corner cut out at the top right.
      outline = [[0, 0], [a, 0], [a, b - d], [a - c, b - d], [a - c, b], [0, b]];
      edges = [[0, 1, L[0]], [5, 0, L[1]], [2, 3, L[2]], [3, 4, L[3]]];
  }
  const xs = outline.map((p) => p[0]);
  const ys = outline.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const scale = Math.min(250 / (x1 - x0), 160 / (y1 - y0));
  const [left, top] = [(W - (x1 - x0) * scale) / 2 - 6, 30];
  const to = (p: P): P => [left + (p[0] - x0) * scale, top + (y1 - p[1]) * scale];
  const H = (y1 - y0) * scale + 78;
  const pixels = outline.map(to);
  const centre: P = [pixels.reduce((sum, p) => sum + p[0], 0) / pixels.length, pixels.reduce((sum, p) => sum + p[1], 0) / pixels.length];
  // The cut-out of an L is labelled on the inside of the shape: in a small notch two labels would meet.
  const notch: P = figure.shape === 'lshape' ? to([a - c / 2, b - d / 2]) : centre;
  const labels = edges.map(([i, j, label]) => edgeTag(pixels[i]!, pixels[j]!, label, figure.shape === 'lshape' && (i === 2 || i === 3) ? notch : centre)).join('');
  return frame(W, H, `${white(H)}${poly(pixels, FILL)}${extras(to, centre)}${labels}`);
}

/** An arc of the angle at `vertex`, from the direction `from` to `to` (degrees, counter-clockwise, as in school). */
function arc(vertex: P, radius: number, from: number, to: number, fill = 'none'): string {
  const at = (degrees: number): P => [vertex[0] + Math.cos(rad(degrees)) * radius, vertex[1] - Math.sin(rad(degrees)) * radius];
  const [start, end] = [at(from), at(to)];
  const body = `M${r1(start[0])},${r1(start[1])} A${radius},${radius} 0 ${to - from > 180 ? 1 : 0} 0 ${r1(end[0])},${r1(end[1])}`;
  return fill === 'none' ? `<path d="${body}" fill="none" stroke="${INK}" stroke-width="1.8"/>` : `<path d="M${r1(vertex[0])},${r1(vertex[1])} L${body.slice(1)} Z" fill="${fill}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`;
}

function angleSvg(figure: AngleFigure): string {
  const [first, second = 0] = figure.values as [number, number?];
  const L = figure.labels;
  const ray = (vertex: P, degrees: number, length: number): P => [vertex[0] + Math.cos(rad(degrees)) * length, vertex[1] - Math.sin(rad(degrees)) * length];
  if (figure.shape === 'single') {
    const length = 150;
    // Room above for angles up to 180°, below for larger ones.
    const up = first <= 180 ? Math.max(Math.sin(rad(Math.min(first, 90))), first > 90 ? 1 : 0) * length : length;
    const down = first > 180 ? (first < 270 ? length : -Math.sin(rad(first)) * length) : 0;
    const vertex: P = [first > 90 && first < 270 ? 210 : 130, 24 + up];
    const H = vertex[1] + down + 34;
    const bisector = ray(vertex, first / 2, first < 40 ? 78 : 56);
    return frame(
      W,
      H,
      `${white(H)}${arc(vertex, 34, 0, first, '#ffd9e6')}${first === 90 ? dot(ray(vertex, 45, 17), 2.4) : ''}${seg(vertex, ray(vertex, 0, length), '', 2.4)}${seg(vertex, ray(vertex, first, length), '', 2.4)}${dot(vertex, 3.6)}${tag(bisector[0], bisector[1] + 5, L[0])}`,
    );
  }
  if (figure.shape === 'protractor') {
    const [centre, radius, H]: [P, number, number] = [[200, 196], 150, 232];
    let scale = `<path d="M${centre[0] - radius},${centre[1]} A${radius},${radius} 0 0 1 ${centre[0] + radius},${centre[1]} Z" fill="#eef6ff" stroke="${INK}" stroke-width="1.8"/>`;
    for (let degrees = 0; degrees <= 180; degrees += 5) {
      const long = degrees % 10 === 0;
      scale += seg(ray(centre, degrees, radius - (long ? 12 : 7)), ray(centre, degrees, radius), '', long ? 1.4 : 0.9);
      if (degrees % 10 === 0) {
        const at = ray(centre, degrees, radius - 23);
        // 0 and 180 would sit on the base line: they stand just above it.
        const lift = degrees === 0 || degrees === 180 ? -7 : 3.5;
        scale += `<text x="${r1(at[0])}" y="${r1(at[1] + lift)}" text-anchor="middle" font-size="${degrees % 30 === 0 ? 10.5 : 8.5}" font-weight="${degrees % 30 === 0 ? 700 : 500}" fill="${INK}">${degrees}</text>`;
      }
    }
    return frame(W, H, `${white(H)}${scale}${seg(centre, ray(centre, 0, radius + 30), '', 2.6)}${seg(centre, ray(centre, first, radius + 30), 'stroke="#e0115f"', 2.6).replace(`stroke="${INK}" `, '')}${dot(centre, 4)}`);
  }
  if (figure.shape === 'adjacent') {
    const [vertex, H]: [P, number] = [[200, 150], 184];
    const [given, other] = [ray(vertex, first / 2, 62), ray(vertex, first + (180 - first) / 2, 62)];
    return frame(
      W,
      H,
      `${white(H)}${arc(vertex, 36, 0, first, '#ffd9e6')}${arc(vertex, 36, first, 180, '#d6ecff')}${seg([40, vertex[1]], [360, vertex[1]], '', 2.4)}${seg(vertex, ray(vertex, first, 132), '', 2.4)}${dot(vertex, 3.6)}${tag(given[0], given[1] + 5, L[0])}${tag(other[0], other[1] + 5, L[1])}`,
    );
  }
  // A triangle with the angles α at the left, β at the right and γ at the top.
  const third = 180 - first - second;
  let base = 260;
  let height = (base * Math.sin(rad(first)) * Math.sin(rad(second))) / Math.sin(rad(third));
  if (height > 190) [base, height] = [(base * 190) / height, 190];
  const A: P = [(W - base) / 2, 30 + height];
  const B: P = [A[0] + base, A[1]];
  const C: P = [A[0] + height / Math.tan(rad(first)), 30];
  const H = A[1] + 30;
  const inside = (vertex: P, from: number, size: number) => ray(vertex, from + size / 2, size < 35 ? 58 : 44);
  const [la, lb, lc] = [inside(A, 0, first), inside(B, 180 - second, second), inside(C, 180 + first, third)];
  return frame(
    W,
    H,
    `${white(H)}${poly([A, B, C], FILL)}${arc(A, 26, 0, first)}${arc(B, 26, 180 - second, 180)}${arc(C, 26, 180 + first, 360 - second)}${tag(la[0], la[1] + 5, L[0], 'middle', 13)}${tag(lb[0], lb[1] + 5, L[1], 'middle', 13)}${tag(lc[0], lc[1] + 5, L[2], 'middle', 13)}`,
  );
}

/** Half of an ellipse: the front one is drawn through, the back one dashed. */
const halfEllipse = (cx: number, cy: number, rx: number, ry: number, front: boolean) =>
  `<path d="M${r1(cx - rx)},${r1(cy)} A${r1(rx)},${r1(ry)} 0 0 ${front ? 0 : 1} ${r1(cx + rx)},${r1(cy)}" fill="none" stroke="${INK}" stroke-width="${front ? 2.2 : 1.5}" ${front ? '' : DASH}/>`;

function solidSvg(figure: SolidFigure): string {
  const L = figure.labels;
  const [v0, v1 = v0, v2 = v1] = figure.values as [number, number?, number?];
  // A sketch: proportions are kept within what can still be read.
  const fit = (sizes: number[], least = 0.35) => {
    const most = Math.max(...sizes);
    return sizes.map((size) => Math.max(least, size / most));
  };
  const [cos, sin] = [Math.cos(rad(35)) * 0.5, Math.sin(rad(35)) * 0.5];
  if (figure.shape === 'cube' || figure.shape === 'cuboid') {
    const [l, w, h] = fit(figure.shape === 'cube' ? [1, 1, 1] : [v0, v1, v2]) as [number, number, number];
    const scale = Math.min(250 / (l + w * cos), 165 / (h + w * sin));
    const [fw, fh, dx, dy] = [l * scale, h * scale, w * scale * cos, w * scale * sin];
    const [x, y] = [(W - fw - dx) / 2, 26 + dy];
    const H = y + fh + 38;
    const front: P[] = [[x, y], [x + fw, y], [x + fw, y + fh], [x, y + fh]];
    const back = front.map(([px, py]) => [px + dx, py - dy] as P);
    return frame(
      W,
      H,
      white(H) +
        poly([front[0]!, front[1]!, back[1]!, back[0]!], FACE[0]!) +
        poly([front[1]!, back[1]!, back[2]!, front[2]!], FACE[2]!) +
        poly(front, FACE[1]!) +
        seg(front[3]!, back[3]!, DASH, 1.5) +
        seg(back[3]!, back[2]!, DASH, 1.5) +
        seg(back[3]!, back[0]!, DASH, 1.5) +
        tag(x + fw / 2, y + fh + 22, L[0]) +
        (figure.shape === 'cuboid' ? tag(x + fw + dx / 2 + 12, y + fh - dy / 2 + 14, L[1], 'start') + tag(x - 10, y + fh / 2 + 5, L[2], 'end') : ''),
    );
  }
  if (figure.shape === 'cylinder' || figure.shape === 'cone') {
    const [r, h] = fit([v0 * 2, v1], 0.4) as [number, number];
    const scale = Math.min(190 / r, 150 / h);
    const [rx, height] = [(r * scale) / 2, h * scale];
    const ry = rx * 0.3;
    const [cx, top] = [200, 26 + ry];
    const bottom = top + height;
    const H = bottom + ry + 34;
    if (figure.shape === 'cylinder') {
      const body = `<path d="M${r1(cx - rx)},${r1(top)} V${r1(bottom)} A${r1(rx)},${r1(ry)} 0 0 0 ${r1(cx + rx)},${r1(bottom)} V${r1(top)} Z" fill="${FACE[1]}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`;
      const lid = `<ellipse cx="${cx}" cy="${r1(top)}" rx="${r1(rx)}" ry="${r1(ry)}" fill="${FACE[0]}" stroke="${INK}" stroke-width="2.2"/>`;
      return frame(W, H, white(H) + body + halfEllipse(cx, bottom, rx, ry, false) + lid + seg([cx, top], [cx + rx, top], '', 1.8) + dot([cx, top], 2.8) + tag(cx, top - ry - 7, L[0], 'middle', 13) + tag(cx + rx + 10, (top + bottom) / 2 + 5, L[1], 'start'));
    }
    const apex: P = [cx, top - ry];
    const body = `<path d="M${r1(cx - rx)},${r1(bottom)} L${r1(apex[0])},${r1(apex[1])} L${r1(cx + rx)},${r1(bottom)} A${r1(rx)},${r1(ry)} 0 0 1 ${r1(cx - rx)},${r1(bottom)} Z" fill="${FACE[1]}" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`;
    return frame(
      W,
      H,
      white(H) + body + halfEllipse(cx, bottom, rx, ry, false) + seg(apex, [cx, bottom], DASH, 1.6) + rightAngle([cx, bottom], [cx + rx, bottom], apex, 9) + seg([cx, bottom], [cx + rx, bottom], '', 1.8) + dot([cx, bottom], 2.8) + tag(cx + rx / 2, bottom + 15, L[0], 'middle', 13, FACE[1]) + tag(cx - 8, (apex[1] + bottom) / 2 + 5, L[1], 'end', 13, FACE[1]),
    );
  }
  if (figure.shape === 'sphere') {
    const [cx, cy, radius] = [200, 112, 88];
    return frame(
      W,
      224,
      `${white(224)}<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${FACE[1]}" stroke="${INK}" stroke-width="2.2"/>${halfEllipse(cx, cy, radius, radius * 0.3, false)}${halfEllipse(cx, cy, radius, radius * 0.3, true).replace('stroke-width="2.2"', 'stroke-width="1.6"')}${seg([cx, cy], [cx + radius, cy], '', 1.8)}${dot([cx, cy], 3)}${tag(cx + radius / 2, cy - 8, L[0], 'middle', 13, FACE[1])}`,
    );
  }
  if (figure.shape === 'pyramid') {
    const [a, h] = fit([v0, v1], 0.45) as [number, number];
    const scale = Math.min(230 / (a * (1 + cos)), 170 / (h + a * sin));
    const [aw, dx, dy, height] = [a * scale, a * scale * cos, a * scale * sin, h * scale];
    const [x, bottom] = [(W - aw - dx) / 2, 26 + height + dy / 2 + dy / 2];
    const base: P[] = [[x, bottom], [x + aw, bottom], [x + aw + dx, bottom - dy], [x + dx, bottom - dy]];
    const centre: P = [x + aw / 2 + dx / 2, bottom - dy / 2];
    const apex: P = [centre[0], centre[1] - height];
    const H = bottom + 36;
    return frame(
      W,
      H,
      white(H) +
        poly([base[1]!, base[2]!, apex], FACE[2]!) +
        poly([base[0]!, base[1]!, apex], FACE[1]!) +
        seg(base[0]!, base[3]!, DASH, 1.5) +
        seg(base[3]!, base[2]!, DASH, 1.5) +
        seg(base[3]!, apex, DASH, 1.5) +
        seg(apex, centre, DASH, 1.6) +
        rightAngle(centre, [centre[0] + 10, centre[1]], apex, 8) +
        tag(x + aw / 2, bottom + 20, L[0]) +
        tag(centre[0] - 8, (apex[1] + centre[1]) / 2 + 12, L[1], 'end', 13, FACE[1]),
    );
  }
  // A triangular prism lying on one of its rectangles.
  const [a, t, l] = fit([v0, v1, v2]) as [number, number, number];
  const scale = Math.min(250 / (a + l * cos), 165 / (t + l * sin));
  const [aw, th, dx, dy] = [a * scale, t * scale, l * scale * cos, l * scale * sin];
  const [x, bottom] = [(W - aw - dx) / 2, 26 + dy + th];
  const front: P[] = [[x, bottom], [x + aw, bottom], [x + aw / 2, bottom - th]];
  const back = front.map(([px, py]) => [px + dx, py - dy] as P);
  const H = bottom + 38;
  const foot: P = [x + aw / 2, bottom];
  return frame(
    W,
    H,
    white(H) +
      poly([front[1]!, back[1]!, back[2]!, front[2]!], FACE[2]!) +
      poly(front, FACE[1]!) +
      seg(front[0]!, back[0]!, DASH, 1.5) +
      seg(back[0]!, back[1]!, DASH, 1.5) +
      seg(back[0]!, back[2]!, DASH, 1.5) +
      seg(front[2]!, foot, DASH, 1.6) +
      rightAngle(foot, front[1]!, front[2]!, 8) +
      tag(x + aw / 2, bottom + 22, L[0]) +
      tag(foot[0] - 7, bottom - th / 2 + 6, L[1], 'end', 13, FACE[1]) +
      tag(x + aw + dx / 2 + 12, bottom - dy / 2 + 14, L[2], 'start'),
  );
}

function gridSvg(figure: GridFigure): string {
  const [x0, x1, y0, y1] = figure.range;
  const cells = figure.shape === 'cells';
  const cell = Math.min(320 / (x1 - x0), 250 / (y1 - y0), 30);
  const [left, top] = [(W - (x1 - x0) * cell) / 2 + (cells ? 0 : 6), cells ? 14 : 24];
  const to = ([x, y]: P): P => [left + (x - x0) * cell, top + (y1 - y) * cell];
  const H = top + (y1 - y0) * cell + (cells ? 14 : 30);
  let body = '';
  for (let x = x0; x <= x1; x++) body += seg(to([x, y0]), to([x, y1]), `stroke="#cfc9dd"`, 1).replace(`stroke="${INK}" `, '');
  for (let y = y0; y <= y1; y++) body += seg(to([x0, y]), to([x1, y]), `stroke="#cfc9dd"`, 1).replace(`stroke="${INK}" `, '');
  if (!cells) {
    // The axes run through zero where it is in view, else along the edge.
    const [ax, ay] = [Math.min(Math.max(0, x0), x1), Math.min(Math.max(0, y0), y1)];
    const every = cell >= 18 ? 1 : cell >= 10 ? 2 : 5;
    const [right, up] = [to([x1, ay]), to([ax, y1])];
    body += seg(to([x0, ay]), [right[0] + 10, right[1]], '', 1.8) + `<path d="M${r1(right[0] + 16)},${r1(right[1])} l-8,-4 v8 Z" fill="${INK}"/>`;
    body += seg(to([ax, y0]), [up[0], up[1] - 10], '', 1.8) + `<path d="M${r1(up[0])},${r1(up[1] - 16)} l-4,8 h8 Z" fill="${INK}"/>`;
    body += tag(right[0] + 12, right[1] + 15, 'x', 'middle', 11) + tag(up[0] - 10, up[1] - 9, 'y', 'middle', 11);
    for (let x = x0; x <= x1; x++) if (x % every === 0 && x !== ax) body += `<text x="${r1(to([x, ay])[0])}" y="${r1(to([x, ay])[1] + 13)}" text-anchor="middle" font-size="10" fill="${INK}">${x}</text>`;
    for (let y = y0; y <= y1; y++) if (y % every === 0 && y !== ay) body += `<text x="${r1(to([ax, y])[0] - 5)}" y="${r1(to([ax, y])[1] + 3.5)}" text-anchor="end" font-size="10" fill="${INK}">${y}</text>`;
    body += `<text x="${r1(to([ax, ay])[0] - 5)}" y="${r1(to([ax, ay])[1] + 13)}" text-anchor="end" font-size="10" fill="${INK}">${ax === 0 && ay === 0 ? 0 : ''}</text>`;
  }
  const pixels = figure.points.map(to);
  if (figure.shape === 'polygon' || cells) body += `<polygon points="${pts(pixels)}" fill="#ffd23f" fill-opacity="0.55" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`;
  if (figure.shape === 'path') body += `<polyline points="${pts(pixels)}" fill="none" stroke="#e0115f" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`;
  if (figure.shape === 'line') {
    // The line runs from edge to edge of the grid.
    const [[px, py], [qx, qy]] = figure.points as [P, P];
    const ends: P[] = [];
    if (px === qx) ends.push([px, y0], [px, y1]);
    else {
      const slope = (qy - py) / (qx - px);
      const at = (x: number) => py + slope * (x - px);
      const candidates: P[] = [[x0, at(x0)], [x1, at(x1)]];
      if (slope !== 0) candidates.push([px + (y0 - py) / slope, y0], [px + (y1 - py) / slope, y1]);
      for (const point of candidates) if (point[0] >= x0 - 1e-9 && point[0] <= x1 + 1e-9 && point[1] >= y0 - 1e-9 && point[1] <= y1 + 1e-9) ends.push(point);
      ends.sort((m, n) => m[0] - n[0]);
    }
    if (ends.length >= 2) body += seg(to(ends[0]!), to(ends[ends.length - 1]!), 'stroke="#e0115f"', 2.4).replace(`stroke="${INK}" `, '');
  }
  if (!cells) {
    pixels.forEach((point, i) => {
      body += `<circle cx="${r1(point[0])}" cy="${r1(point[1])}" r="4" fill="#ffffff" stroke="${INK}" stroke-width="2"/>`;
      body += tag(point[0] + 8, point[1] - 7, figure.labels[i], 'start', 12);
    });
  }
  return frame(W, H, white(H) + body);
}

function wallSvg(figure: WallFigure): string {
  const size = figure.base.length;
  const bricks = wallBricks(figure.base);
  const [width, height] = [Math.min(84, 340 / size), 38];
  const H = size * height + 28;
  let body = '';
  for (let row = 0, index = 0; row < size; row++) {
    for (let col = 0; col <= row; col++, index++) {
      const [x, y] = [W / 2 - ((row + 1) * width) / 2 + col * width, 14 + row * height];
      const number = figure.hidden.indexOf(index) + 1;
      body += `<rect x="${r1(x)}" y="${y}" width="${r1(width)}" height="${height}" rx="4" fill="${number > 0 ? '#ffffff' : '#ffe9d6'}" stroke="${INK}" stroke-width="2"/>`;
      body += number > 0 ? badge(x + width / 2, y + height / 2, number) : tag(x + width / 2, y + height / 2 + 5.5, DE(bricks[index]!), 'middle', 15);
    }
  }
  return frame(W, H, white(H) + body);
}

function dotsSvg(figure: DotsFigure): string {
  const step = Math.min(30, 330 / (figure.columns + (figure.columns > 5 ? 0.4 : 0)));
  const radius = step * 0.36;
  // A little more room after five, so the field can be taken in at a glance.
  const x = (col: number) => col * step + (col >= 5 ? step * 0.4 : 0);
  const y = (row: number) => row * step + (row >= 5 ? step * 0.4 : 0);
  const [width, height] = [x(figure.columns - 1) + step, y(figure.rows - 1) + step];
  const [left, top] = [(W - width) / 2, 12];
  let body = '';
  for (let row = 0; row < figure.rows; row++) {
    for (let col = 0; col < figure.columns; col++) {
      body += `<circle cx="${r1(left + x(col) + step / 2)}" cy="${r1(top + y(row) + step / 2)}" r="${r1(radius)}" fill="${figure.split > 0 && col >= figure.split ? '#ff6b8b' : '#2ec5ff'}" stroke="${INK}" stroke-width="1.4"/>`;
    }
  }
  return frame(W, top + height + 12, white(top + height + 12) + body);
}

function thermometerSvg(figure: ThermometerFigure): string {
  const [width, H, x, top, bottom] = [220, 330, 92, 26, 262];
  const y = (value: number) => bottom - ((value - figure.from) / (figure.to - figure.from)) * (bottom - top);
  const count = Math.round((figure.to - figure.from) / figure.step);
  // Numbers at so many lines that they do not touch.
  const every = [1, 2, 5, 10].find((n) => count / n <= 12) ?? 10;
  let scale = '';
  for (let i = 0; i <= count; i++) {
    const value = figure.from + i * figure.step;
    const long = i % every === 0;
    scale += seg([x + 12, y(value)], [x + (long ? 30 : 22), y(value)], '', long ? 1.6 : 1);
    if (long) scale += `<text x="${x + 36}" y="${r1(y(value) + 4)}" font-size="12" font-weight="${value === 0 ? 700 : 500}" fill="${INK}">${xml(DE(Math.round(value * 1000) / 1000))}</text>`;
  }
  const tube =
    `<path d="M${x - 8},${top - 10} a8,8 0 0 1 16,0 V${bottom + 14} a19,19 0 1 1 -16,0 Z" fill="#ffffff" stroke="${INK}" stroke-width="2.2"/>` +
    `<circle cx="${x}" cy="${bottom + 31}" r="13" fill="#ff4f5e"/>` +
    `<rect x="${x - 4}" y="${r1(y(figure.value))}" width="8" height="${r1(bottom + 24 - y(figure.value))}" fill="#ff4f5e"/>`;
  return frame(width, H, `<rect width="${width}" height="${H}" fill="#ffffff"/>${tube}${scale}${`<text x="${x + 36}" y="16" font-size="12" font-weight="700" fill="${INK}">°C</text>`}`);
}

function rulerSvg(figure: RulerFigure): string {
  const length = Math.min(15, Math.max(6, Math.ceil(figure.to) + 1));
  const [left, cm, top, H] = [22, 356 / length, 62, 124];
  const x = (value: number) => left + value * cm;
  let body = `<rect x="${left - 12}" y="${top}" width="${r1(length * cm + 24)}" height="44" rx="4" fill="#ffe89a" stroke="${INK}" stroke-width="2"/>`;
  for (let mm = 0; mm <= length * 10; mm++) {
    const size = mm % 10 === 0 ? 14 : mm % 5 === 0 ? 10 : 6;
    body += seg([x(mm / 10), top], [x(mm / 10), top + size], '', mm % 10 === 0 ? 1.4 : 0.8);
    if (mm % 10 === 0) body += `<text x="${r1(x(mm / 10))}" y="${top + 28}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${INK}">${mm / 10}</text>`;
  }
  body += `<text x="${r1(x(length) + 4)}" y="${top + 40}" text-anchor="end" font-size="9" fill="${INK}">cm</text>`;
  // The thing to measure lies right on the edge of the ruler.
  const [a, b] = [x(figure.from), x(figure.to)];
  body += `<rect x="${r1(a)}" y="${top - 26}" width="${r1(b - a)}" height="16" rx="3" fill="#2ec5ff" stroke="${INK}" stroke-width="2"/>`;
  body += seg([a, top - 10], [a, top], DASH, 1.2) + seg([b, top - 10], [b, top], DASH, 1.2);
  return frame(W, H, white(H) + body);
}

const NOTES: Record<number, string> = { 10: '#f7d560', 20: '#f08a8a', 50: '#8fd49a', 100: '#8ab8f0', 200: '#d2a679', 1000: '#c3a1e8' };

function moneySvg(figure: MoneyFigure): string {
  let [x, y, row] = [12, 12, 0];
  let body = '';
  for (const value of figure.values) {
    const note = value >= 10;
    const radius = value >= 5 ? 22 : value >= 2 ? 20 : value >= 1 ? 18 : value === 0.5 ? 15 : value === 0.2 ? 17 : value === 0.1 ? 15.5 : 14;
    const [width, height] = note ? [92, 46] : [radius * 2, radius * 2];
    if (x + width > W - 12) [x, y, row] = [12, y + row + 10, 0];
    if (note) {
      body += `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="5" fill="${NOTES[value]}" stroke="${INK}" stroke-width="2"/>`;
      body += tag(x + width / 2, y + 27, String(value), 'middle', 19) + `<text x="${x + width / 2}" y="${y + 40}" text-anchor="middle" font-size="8.5" font-weight="700" fill="${INK}">FRANKEN</text>`;
    } else {
      const [cx, cy] = [x + radius, y + 24];
      body += `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${value === 0.05 ? '#e9c46a' : '#dfe3ea'}" stroke="${INK}" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="${radius - 3.5}" fill="none" stroke="${INK}" stroke-width="0.8"/>`;
      body += tag(cx, cy + 1, value >= 1 ? String(value) : value === 0.5 ? '½' : String(Math.round(value * 100)), 'middle', value >= 1 ? 15 : 12.5) + `<text x="${cx}" y="${cy + 10}" text-anchor="middle" font-size="7" font-weight="700" fill="${INK}">${value >= 0.5 ? 'Fr.' : 'Rp.'}</text>`;
    }
    x += width + 10;
    row = Math.max(row, note ? height : 48);
  }
  const H = y + row + 12;
  return frame(W, H, white(H) + body);
}

/** The picture as a complete SVG document. */
export function mathSvg(figure: MathFigure): string {
  switch (figure.kind) {
    case 'shape':
      return shapeSvg(figure);
    case 'angle':
      return angleSvg(figure);
    case 'solid':
      return solidSvg(figure);
    case 'grid':
      return gridSvg(figure);
    case 'wall':
      return wallSvg(figure);
    case 'dots':
      return dotsSvg(figure);
    case 'thermometer':
      return thermometerSvg(figure);
    case 'ruler':
      return rulerSvg(figure);
    case 'money':
      return moneySvg(figure);
  }
}
