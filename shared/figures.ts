import { DIAGRAMS, type Diagram, type DiagramPart } from './diagrams.ts';

/*
 * Pictures in the tasks of «Aufgaben». The AI never draws: it only says which picture belongs to a task –
 * a labelled diagram from the library (./diagrams.ts) with the parts to ask for, or a graphic drawn from
 * numbers (a chart, a number line, a fraction, a clock, a shape). The app draws the picture from this
 * description, as SVG: on the screen and in the PDF.
 *
 * Server and app share this file: the server offers the fitting pictures to the AI and checks what comes
 * back, the app draws and judges.
 */

/** A diagram of the library; the parts in `marks` carry the numbers 1, 2, 3 … in this order. */
export interface DiagramFigure {
  kind: 'diagram';
  id: string;
  marks: string[];
}

/** A chart of a few values: bars, a line or a pie. */
export interface ChartFigure {
  kind: 'bar' | 'line' | 'pie';
  title: string;
  /** What the values count, e.g. «Kinder», «mm», «°C». */
  unit: string;
  labels: string[];
  values: number[];
}

/** A number line with marks «A», «B», «C» … at the values in `marks`. */
export interface NumberLineFigure {
  kind: 'numberline';
  from: number;
  to: number;
  step: number;
  marks: number[];
}

/** A circle or a bar cut into equal parts, some of them coloured. */
export interface FractionFigure {
  kind: 'fraction';
  shape: 'circle' | 'bar';
  parts: number;
  filled: number;
}

export interface ClockFigure {
  kind: 'clock';
  hour: number;
  minute: number;
}

/**
 * A shape with its measures written on it. rectangle: values [width, height], labels [bottom, right];
 * triangle (right-angled): values [base, height], labels [base, height, slanted side]; circle: values
 * [radius], labels [radius].
 */
export interface ShapeFigure {
  kind: 'shape';
  shape: 'rectangle' | 'triangle' | 'circle';
  values: number[];
  labels: string[];
}

export type TaskFigure = DiagramFigure | ChartFigure | NumberLineFigure | FractionFigure | ClockFigure | ShapeFigure;

export type GraphicKind = Exclude<TaskFigure['kind'], 'diagram'>;

export function getDiagram(id: string): Diagram | undefined {
  return DIAGRAMS.find((diagram) => diagram.id === id);
}

/** The numbered parts of a diagram figure: number 1 is the first mark. Unknown parts are left out. */
export function markedParts(figure: DiagramFigure): { number: number; part: DiagramPart }[] {
  const diagram = getDiagram(figure.id);
  if (!diagram) return [];
  const parts: { number: number; part: DiagramPart }[] = [];
  for (const id of figure.marks) {
    const part = diagram.parts.find((p) => p.id === id);
    if (part) parts.push({ number: parts.length + 1, part });
  }
  return parts;
}

const plain = (value: string) => value.toLowerCase().replace(/\s+/g, ' ').trim();

/** Whether a keyword of a diagram is in the text: anywhere, or – written «=wort» – as a word of its own. */
function hasKeyword(haystack: string, keyword: string): boolean {
  if (!keyword.startsWith('=')) return haystack.includes(keyword);
  return new RegExp(`(?:^|[^a-zäöüß])${keyword.slice(1)}(?:e|en|es|s|n)?(?![a-zäöüß])`).test(haystack);
}

/**
 * The diagrams that belong to a topic: at least one of their keywords appears in the title, the subject
 * or the learning goals. Only these are offered to the AI. The keywords are chosen narrowly – «Wasserkreislauf»
 * must not bring the heart, «Zuhören» not the ear.
 */
export function diagramsFor(text: string): Diagram[] {
  const haystack = plain(text);
  // The diagram with the most matching words comes first.
  const found = DIAGRAMS.map((diagram) => ({ diagram, hits: diagram.keywords.filter((word) => hasKeyword(haystack, word)).length }))
    .filter((entry) => entry.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .map((entry) => entry.diagram);
  if (found.length > 0 || !BODY.test(haystack)) return found;
  // «Der menschliche Körper» without anything more precise: the overview.
  return BODY_OVERVIEW.map((id) => DIAGRAMS.find((diagram) => diagram.id === id)).filter((diagram): diagram is Diagram => !!diagram);
}

const BODY = /menschliche[nr]? körper|körper des menschen|unser körper/;
const BODY_OVERVIEW = ['skelett', 'herz', 'atmung', 'verdauung', 'gelenk'];

/** Words that call for a graphic – narrow as well: an «Ausbruch» is no fraction, «Soldaten» are no data. */
const GRAPHIC_WORDS: Record<GraphicKind, RegExp> = {
  bar: /diagramm|statistik|häufigkeit|umfrage|strichliste|mittelwert|durchschnitt/,
  line: /diagramm|statistik|temperaturkurve|proportional/,
  pie: /diagramm|statistik|prozent|umfrage/,
  numberline: /zahlenstrahl|zahlenraum|negative zahl|ganze zahl|(?<![a-zäöü])(?:auf|ab)runden|zahlen (?:\S+ )?runden|runden auf|dezimal|stellenwert/,
  fraction: /(?<![a-zäöü])(?:bruch|brüche)|(?<![a-zäöü])zähler|(?<![a-zäöü])nenner(?![a-zäöü])/,
  clock: /(?<![a-zäöü])uhrzeit|(?<![a-zäöü])die uhr(?![a-zäöü])|analoge[nr]? uhr|uhr (?:lesen|ablesen)|zeit ablesen|(?<![a-zäöü])zeitangabe|(?<![a-zäöü])zeitspanne/,
  shape:
    /geometr|flächeninhalt|flächen? (?:berechnen|messen|vergleichen|und umfang)|umfang und fläche|rechteck|(?<![a-zäöü])quadrat(?![a-zäöü])|dreieck|(?<![a-zäöü])kreis(?:e|es|fläche|umfang)?(?![a-zäöü])|pythagoras|(?<![a-zäöü])radius|durchmesser/,
};

/** The graphics from numbers that fit a topic. */
export function graphicsFor(text: string): GraphicKind[] {
  const haystack = plain(text);
  return (Object.keys(GRAPHIC_WORDS) as GraphicKind[]).filter((kind) => GRAPHIC_WORDS[kind].test(haystack));
}

export const GRAPHIC_NAME: Record<GraphicKind, string> = {
  bar: 'Säulendiagramm',
  line: 'Liniendiagramm',
  pie: 'Kreisdiagramm',
  numberline: 'Zahlenstrahl',
  fraction: 'Bruchbild',
  clock: 'Uhr',
  shape: 'Figuren mit Massen',
};

/** The pictures a document can use. */
export interface PictureOffer {
  diagrams: Diagram[];
  graphics: GraphicKind[];
}

/**
 * The pictures on offer for a document: what fits the title, the subject and the chosen learning goals
 * (no chosen goals means all of them). The server offers exactly these to the AI; the app shows them
 * before a document is made.
 */
export function picturesFor(
  topic: { title: string; subject: string; goals: readonly { id: string; text: string; content: string }[] },
  goalIds: readonly string[],
): PictureOffer {
  const chosen = topic.goals.filter((goal) => goalIds.length === 0 || goalIds.includes(goal.id));
  const about = [topic.title, topic.subject, ...chosen.flatMap((goal) => [goal.text, goal.content])].join(' ');
  return { diagrams: diagramsFor(about).slice(0, 5), graphics: graphicsFor(about) };
}

/* ------------------------------------------------------------ checking */

const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const short = (value: unknown, max: number): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const numbers = (value: unknown, max: number): number[] => (Array.isArray(value) ? value.map(num).filter((n): n is number => n !== null).slice(0, max) : []);

/**
 * A figure as the AI described it (or as it was stored), made safe: unknown diagrams and parts, missing
 * or impossible numbers give null. `diagrams` limits the diagrams to those that were offered.
 */
export function toFigure(raw: unknown, diagrams?: readonly string[]): TaskFigure | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as Record<string, unknown>;
  const kind = data.kind;
  // The AI fills one flat form: `name` is the diagram, the kind of shape or of fraction.
  const name = short(data.name ?? data.id ?? data.shape, 40).toLowerCase();
  const values = numbers(data.values, 12);
  const labels = (Array.isArray(data.labels) ? data.labels : []).map((label) => short(label, 28)).slice(0, 12);

  if (kind === 'diagram') {
    const diagram = getDiagram(name);
    if (!diagram || (diagrams && !diagrams.includes(diagram.id))) return null;
    const marks: string[] = [];
    for (const mark of Array.isArray(data.marks) ? data.marks : []) {
      const wanted = plain(String(mark));
      const part = diagram.parts.find((p) => p.id === wanted || plain(p.name) === wanted);
      if (part && !marks.includes(part.id)) marks.push(part.id);
    }
    return marks.length > 0 ? { kind, id: diagram.id, marks: marks.slice(0, 8) } : null;
  }
  if (kind === 'bar' || kind === 'line' || kind === 'pie') {
    const count = Math.min(labels.length, values.length, kind === 'line' ? 12 : 8);
    const shown = values.slice(0, count);
    if (count < 2 || labels.slice(0, count).some((label) => !label) || shown.some((v) => v < 0) || Math.max(...shown) <= 0) return null;
    return { kind, title: short(data.title, 60), unit: short(data.unit, 20), labels: labels.slice(0, count), values: shown };
  }
  if (kind === 'numberline') {
    const range = numbers(data.range, 3);
    const from = num(data.from) ?? range[0] ?? null;
    const to = num(data.to) ?? range[1] ?? null;
    let step = num(data.step) ?? range[2] ?? null;
    if (from === null || to === null || to <= from) return null;
    if (step === null || step <= 0 || (to - from) / step > 40) step = niceStep(to - from, 10);
    // In the flat form of the AI the numbers of the marks stand in `values`.
    const own = numbers(data.marks, 6);
    const marks = (own.length > 0 ? own : values).filter((v) => v >= from && v <= to);
    return { kind, from, to, step, marks: [...new Set(marks)].slice(0, 5) };
  }
  if (kind === 'fraction') {
    const parts = Math.round(num(data.parts) ?? values[0] ?? 0);
    const filled = Math.round(num(data.filled) ?? values[1] ?? -1);
    if (parts < 2 || parts > 24 || filled < 0 || filled > parts) return null;
    return { kind, shape: name === 'bar' || name === 'balken' || name === 'rechteck' ? 'bar' : 'circle', parts, filled };
  }
  if (kind === 'clock') {
    const hour = Math.round(num(data.hour) ?? values[0] ?? -1);
    const minute = Math.round(num(data.minute) ?? values[1] ?? 0);
    if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
    return { kind, hour, minute };
  }
  if (kind === 'shape') {
    const shape = name === 'triangle' || name === 'dreieck' ? 'triangle' : name === 'circle' || name === 'kreis' ? 'circle' : name === 'rectangle' || name === 'rechteck' || name === 'quadrat' ? 'rectangle' : null;
    if (!shape) return null;
    const need = shape === 'circle' ? 1 : 2;
    const sizes = values.slice(0, need);
    if (sizes.length < need || sizes.some((v) => v <= 0)) return null;
    // A sketch does not have to be true to scale, but a needle-thin shape cannot be labelled.
    if (need === 2 && Math.max(...sizes) / Math.min(...sizes) > 6) return null;
    return { kind, shape, values: sizes, labels: labels.slice(0, shape === 'triangle' ? 3 : need) };
  }
  return null;
}

/* ----------------------------------------------------------- in words */

const DE = (value: number) => (Number.isInteger(value) ? String(value) : String(Math.round(value * 1000) / 1000).replace('.', ','));
const LETTERS = 'ABCDEFGH';

/** What a figure shows, in words that do not give the answer away – read out instead of the picture. */
export function figureAlt(figure: TaskFigure): string {
  switch (figure.kind) {
    case 'diagram': {
      const count = markedParts(figure).length;
      return `Schaubild «${getDiagram(figure.id)?.title ?? ''}» mit ${count === 1 ? 'der Nummer 1' : `den Nummern 1 bis ${count}`}`;
    }
    case 'pie': {
      // A pie shows shares, not values: read out is what can be seen – how large each slice is.
      const total = figure.values.reduce((sum, value) => sum + value, 0);
      const data = figure.labels.map((label, i) => `${label} (etwa ${Math.round((figure.values[i]! / total) * 100)} % des Kreises)`).join(', ');
      return `Kreisdiagramm${figure.title ? ` «${figure.title}»` : ''}: ${data}`;
    }
    case 'bar':
    case 'line': {
      const name = figure.kind === 'bar' ? 'Säulendiagramm' : 'Liniendiagramm';
      const data = figure.labels.map((label, i) => `${label} ${DE(figure.values[i]!)}`).join(', ');
      return `${name}${figure.title ? ` «${figure.title}»` : ''}${figure.unit ? ` in ${figure.unit}` : ''}: ${data}`;
    }
    case 'numberline':
      return `Zahlenstrahl von ${DE(figure.from)} bis ${DE(figure.to)} in Schritten von ${DE(figure.step)}${figure.marks.length ? `, mit ${figure.marks.length === 1 ? 'der Marke A' : `den Marken A bis ${LETTERS[figure.marks.length - 1]}`}` : ''}`;
    case 'fraction':
      return `${figure.shape === 'circle' ? 'Kreis' : 'Balken'} aus ${figure.parts} gleichen Teilen, einige davon gefärbt`;
    case 'clock':
      return 'Uhr mit Zeigern';
    case 'shape': {
      const name = figure.shape === 'rectangle' ? 'Rechteck' : figure.shape === 'triangle' ? 'Rechtwinkliges Dreieck' : 'Kreis';
      const labels = figure.labels.filter(Boolean);
      return `${name}${labels.length ? ` mit den Angaben ${labels.join(', ')}` : ''}`;
    }
  }
}

/** Everything a figure shows, with what is asked for – for the second check by the AI and for the tests. */
export function figureFacts(figure: TaskFigure): string {
  switch (figure.kind) {
    case 'diagram':
      return `Schaubild «${getDiagram(figure.id)?.title ?? ''}»: ${markedParts(figure)
        .map(({ number, part }) => `Nummer ${number} = ${part.name}`)
        .join(', ')}`;
    case 'numberline':
      return `Zahlenstrahl von ${DE(figure.from)} bis ${DE(figure.to)}, Schritt ${DE(figure.step)}${figure.marks.length ? `: ${figure.marks.map((mark, i) => `${LETTERS[i]} = ${DE(mark)}`).join(', ')}` : ''}`;
    case 'fraction':
      return `${figure.shape === 'circle' ? 'Kreis' : 'Balken'} aus ${figure.parts} gleichen Teilen, ${figure.filled} davon gefärbt`;
    case 'clock':
      return `Uhr, sie zeigt ${figure.hour}:${String(figure.minute).padStart(2, '0')} Uhr`;
    case 'pie':
      return `Kreisdiagramm${figure.title ? ` «${figure.title}»` : ''}, im Bild stehen nur die Beschriftungen, nicht die Werte: ${figure.labels.map((label, i) => `«${label}» = ${DE(figure.values[i]!)}${figure.unit ? ` ${figure.unit}` : ''}`).join(', ')}`;
    default:
      return figureAlt(figure);
  }
}

/* ------------------------------------------------------------- drawing */

const INK = '#2b2540';
const FONT = `font-family="Outfit, Roboto, Arial, sans-serif"`;
const PALETTE = ['#ff6b8b', '#2ec5ff', '#ffd23f', '#6fd96a', '#a46bff', '#ff9a4d', '#3ad1b5', '#9aa3b2'];

/** Text for SVG: nothing of it can be read as markup. */
export function xml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const r1 = (value: number) => Math.round(value * 10) / 10;

function frame(width: number, height: number, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" ${FONT}>${body}</svg>`;
}

/** A step for an axis: 1, 2, 2.5 or 5 times a power of ten, giving at most about `lines` lines. */
export function niceStep(span: number, lines: number): number {
  const rough = span / Math.max(1, lines);
  const power = 10 ** Math.floor(Math.log10(rough));
  const unit = rough / power;
  return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 2.5 ? 2.5 : unit <= 5 ? 5 : 10) * power;
}

function diagramSvg(figure: DiagramFigure): string {
  const diagram = getDiagram(figure.id);
  if (!diagram) return frame(10, 10, '');
  // Lines first, then the dots and numbers: a number is never crossed by a line.
  const parts = markedParts(figure);
  const lines = parts.map(({ part }) => `<line x1="${part.tag[0]}" y1="${part.tag[1]}" x2="${part.at[0]}" y2="${part.at[1]}" stroke="${INK}" stroke-width="1.4"/>`).join('');
  const marks = parts
    .map(
      ({ number, part }) =>
        `<circle cx="${part.at[0]}" cy="${part.at[1]}" r="3" fill="${INK}"/>` +
        `<circle cx="${part.tag[0]}" cy="${part.tag[1]}" r="12" fill="#ffffff" stroke="${INK}" stroke-width="2"/>` +
        `<text x="${part.tag[0]}" y="${part.tag[1] + 4.6}" text-anchor="middle" font-size="13" font-weight="700" fill="${INK}">${number}</text>`,
    )
    .join('');
  return frame(diagram.width, diagram.height, `<rect width="${diagram.width}" height="${diagram.height}" fill="#ffffff"/>${diagram.art}${lines}${marks}`);
}

function chartSvg(figure: ChartFigure): string {
  const W = 400;
  const H = 260;
  const title = figure.title ? `<text x="${W / 2}" y="20" text-anchor="middle" font-size="14" font-weight="700" fill="${INK}">${xml(figure.title)}</text>` : '';
  if (figure.kind === 'pie') {
    const total = figure.values.reduce((sum, value) => sum + value, 0);
    const [cx, cy, radius] = [112, 148, 92];
    let angle = -Math.PI / 2;
    let slices = '';
    figure.values.forEach((value, i) => {
      const sweep = (value / total) * Math.PI * 2;
      const [x1, y1] = [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius];
      angle += sweep;
      const [x2, y2] = [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius];
      slices +=
        value >= total
          ? `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="${PALETTE[i % PALETTE.length]}" stroke="${INK}" stroke-width="1.6"/>`
          : value > 0
            ? `<path d="M${cx},${cy} L${r1(x1)},${r1(y1)} A${radius},${radius} 0 ${sweep > Math.PI ? 1 : 0} 1 ${r1(x2)},${r1(y2)} Z" fill="${PALETTE[i % PALETTE.length]}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`
            : '';
    });
    const row = Math.min(24, 190 / figure.labels.length);
    const top = cy - (row * figure.labels.length) / 2 + row / 2;
    const legend = figure.labels
      .map(
        (label, i) =>
          `<rect x="226" y="${r1(top + i * row - 7)}" width="14" height="14" rx="3" fill="${PALETTE[i % PALETTE.length]}" stroke="${INK}" stroke-width="1.2"/>` +
          // Only the label: the values decide the size of the slices – what is asked for is not given away.
          `<text x="246" y="${r1(top + i * row + 4.5)}" font-size="12.5" fill="${INK}">${xml(label.length > 24 ? `${label.slice(0, 23)}…` : label)}</text>`,
      )
      .join('');
    return frame(W, H, `<rect width="${W}" height="${H}" fill="#ffffff"/>${title}${slices}${legend}`);
  }
  const [left, right, top, bottom] = [46, 388, figure.title ? 52 : 30, figure.title ? 222 : 200];
  const max = Math.max(...figure.values);
  const step = niceStep(max, 6);
  const peak = Math.ceil(max / step - 1e-9) * step;
  const y = (value: number) => bottom - (value / peak) * (bottom - top);
  let grid = '';
  for (let value = 0; value <= peak + step / 2; value += step) {
    grid +=
      `<line x1="${left}" y1="${r1(y(value))}" x2="${right}" y2="${r1(y(value))}" stroke="${value === 0 ? INK : '#cfc9dd'}" stroke-width="${value === 0 ? 1.6 : 1}"/>` +
      `<text x="${left - 6}" y="${r1(y(value) + 4)}" text-anchor="end" font-size="11" fill="${INK}">${DE(Math.round(value * 1000) / 1000)}</text>`;
  }
  const slot = (right - left) / figure.values.length;
  const size = figure.labels.some((label) => label.length > 9) || figure.values.length > 6 ? 9.5 : 11.5;
  const names = figure.labels
    .map((label, i) => `<text x="${r1(left + slot * (i + 0.5))}" y="${bottom + 16}" text-anchor="middle" font-size="${size}" fill="${INK}">${xml(label.length > 13 ? `${label.slice(0, 12)}…` : label)}</text>`)
    .join('');
  const unit = figure.unit ? `<text x="${left - 36}" y="${top - 14}" font-size="11" font-weight="700" fill="${INK}">${xml(figure.unit)}</text>` : '';
  const axis = `<line x1="${left}" y1="${top}" x2="${left}" y2="${bottom}" stroke="${INK}" stroke-width="1.6"/>`;
  let data = '';
  if (figure.kind === 'bar') {
    const width = Math.min(46, slot * 0.62);
    data = figure.values
      .map((value, i) => `<rect x="${r1(left + slot * (i + 0.5) - width / 2)}" y="${r1(y(value))}" width="${r1(width)}" height="${r1(bottom - y(value))}" fill="${PALETTE[i % PALETTE.length]}" stroke="${INK}" stroke-width="1.6"/>`)
      .join('');
  } else {
    const points = figure.values.map((value, i) => `${r1(left + slot * (i + 0.5))},${r1(y(value))}`);
    data =
      `<polyline points="${points.join(' ')}" fill="none" stroke="#ff4f8d" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>` +
      points.map((point) => `<circle cx="${point.split(',')[0]}" cy="${point.split(',')[1]}" r="4.2" fill="#ffffff" stroke="${INK}" stroke-width="2"/>`).join('');
  }
  const height = figure.title ? H : H - 22;
  return frame(W, height, `<rect width="${W}" height="${height}" fill="#ffffff"/>${title}${unit}${grid}${axis}${data}${names}`);
}

function numberLineSvg(figure: NumberLineFigure): string {
  const [W, H, left, right, y] = [400, 96, 24, 376, 58];
  const x = (value: number) => left + ((value - figure.from) / (figure.to - figure.from)) * (right - left);
  const count = Math.round((figure.to - figure.from) / figure.step);
  // Every tick is drawn; numbers stand at so many of them that they do not touch.
  const every = count <= 12 ? 1 : count <= 24 ? 2 : 5;
  let ticks = '';
  for (let i = 0; i <= count; i++) {
    const value = figure.from + i * figure.step;
    const big = i % every === 0;
    ticks += `<line x1="${r1(x(value))}" y1="${y - (big ? 9 : 5)}" x2="${r1(x(value))}" y2="${y + (big ? 9 : 5)}" stroke="${INK}" stroke-width="${big ? 1.8 : 1.2}"/>`;
    if (big) ticks += `<text x="${r1(x(value))}" y="${y + 25}" text-anchor="middle" font-size="12" fill="${INK}">${DE(Math.round(value * 1000) / 1000)}</text>`;
  }
  const marks = figure.marks
    .map(
      (value, i) =>
        `<path d="M${r1(x(value))},${y - 3} l-6,-13 h12 Z" fill="#ff4f8d" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/>` +
        `<text x="${r1(x(value))}" y="${y - 22}" text-anchor="middle" font-size="14" font-weight="700" fill="${INK}">${LETTERS[i]}</text>`,
    )
    .join('');
  const line = `<line x1="${left - 12}" y1="${y}" x2="${right + 10}" y2="${y}" stroke="${INK}" stroke-width="2"/><path d="M${right + 18},${y} l-10,-5 v10 Z" fill="${INK}"/>`;
  return frame(W, H, `<rect width="${W}" height="${H}" fill="#ffffff"/>${line}${ticks}${marks}`);
}

function fractionSvg(figure: FractionFigure): string {
  const fill = '#2ec5ff';
  if (figure.shape === 'bar') {
    const [W, H, left, top, width, height] = [400, 90, 20, 20, 360, 50];
    const slot = width / figure.parts;
    let cells = '';
    for (let i = 0; i < figure.parts; i++) cells += `<rect x="${r1(left + i * slot)}" y="${top}" width="${r1(slot)}" height="${height}" fill="${i < figure.filled ? fill : '#ffffff'}" stroke="${INK}" stroke-width="1.8"/>`;
    return frame(W, H, `<rect width="${W}" height="${H}" fill="#ffffff"/>${cells}`);
  }
  const [W, H, cx, cy, radius] = [220, 220, 110, 110, 96];
  let slices = '';
  for (let i = 0; i < figure.parts; i++) {
    const a = -Math.PI / 2 + (i / figure.parts) * Math.PI * 2;
    const b = -Math.PI / 2 + ((i + 1) / figure.parts) * Math.PI * 2;
    slices += `<path d="M${cx},${cy} L${r1(cx + Math.cos(a) * radius)},${r1(cy + Math.sin(a) * radius)} A${radius},${radius} 0 0 1 ${r1(cx + Math.cos(b) * radius)},${r1(cy + Math.sin(b) * radius)} Z" fill="${i < figure.filled ? fill : '#ffffff'}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`;
  }
  return frame(W, H, `<rect width="${W}" height="${H}" fill="#ffffff"/>${slices}`);
}

function clockSvg(figure: ClockFigure): string {
  const [W, cx, cy, radius] = [220, 110, 110, 98];
  let face = `<circle cx="${cx}" cy="${cy}" r="${radius}" fill="#ffffff" stroke="${INK}" stroke-width="4"/>`;
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const inner = radius - (i % 5 === 0 ? 12 : 6);
    face += `<line x1="${r1(cx + Math.sin(a) * inner)}" y1="${r1(cy - Math.cos(a) * inner)}" x2="${r1(cx + Math.sin(a) * (radius - 2))}" y2="${r1(cy - Math.cos(a) * (radius - 2))}" stroke="${INK}" stroke-width="${i % 5 === 0 ? 2.4 : 1}"/>`;
  }
  for (let n = 1; n <= 12; n++) {
    const a = (n / 12) * Math.PI * 2;
    face += `<text x="${r1(cx + Math.sin(a) * (radius - 25))}" y="${r1(cy - Math.cos(a) * (radius - 25) + 5.5)}" text-anchor="middle" font-size="16" font-weight="700" fill="${INK}">${n}</text>`;
  }
  const minute = (figure.minute / 60) * Math.PI * 2;
  const hour = (((figure.hour % 12) + figure.minute / 60) / 12) * Math.PI * 2;
  const hand = (angle: number, length: number, width: number, color: string) =>
    `<line x1="${cx}" y1="${cy}" x2="${r1(cx + Math.sin(angle) * length)}" y2="${r1(cy - Math.cos(angle) * length)}" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;
  return frame(W, W, `<rect width="${W}" height="${W}" fill="#ffffff"/>${face}${hand(hour, 40, 7, INK)}${hand(minute, 60, 4.5, '#ff4f8d')}<circle cx="${cx}" cy="${cy}" r="6" fill="${INK}"/>`);
}

function shapeSvg(figure: ShapeFigure): string {
  const W = 400;
  const fill = '#fff3b0';
  const text = (x: number, y: number, label: string | undefined, anchor = 'middle') =>
    label ? `<text x="${r1(x)}" y="${r1(y)}" text-anchor="${anchor}" font-size="14" font-weight="700" fill="${INK}">${xml(label)}</text>` : '';
  if (figure.shape === 'circle') {
    const [cx, cy, radius] = [200, 110, 86];
    return frame(
      W,
      220,
      `<rect width="${W}" height="220" fill="#ffffff"/><circle cx="${cx}" cy="${cy}" r="${radius}" fill="${fill}" stroke="${INK}" stroke-width="2.4"/>` +
        `<line x1="${cx}" y1="${cy}" x2="${cx + radius}" y2="${cy}" stroke="${INK}" stroke-width="2"/><circle cx="${cx}" cy="${cy}" r="3.4" fill="${INK}"/>` +
        text(cx + radius / 2, cy - 8, figure.labels[0]),
    );
  }
  // As true to scale as the space allows.
  const [a, b] = figure.values as [number, number];
  const scale = Math.min(250 / a, 150 / b);
  const [w, h] = [a * scale, b * scale];
  const [x0, y0] = [(W - w) / 2 - 10, 28];
  const H = Math.round(h + 78);
  const body =
    figure.shape === 'rectangle'
      ? `<rect x="${r1(x0)}" y="${y0}" width="${r1(w)}" height="${r1(h)}" fill="${fill}" stroke="${INK}" stroke-width="2.4"/>` + text(x0 + w / 2, y0 + h + 22, figure.labels[0]) + text(x0 + w + 10, y0 + h / 2 + 5, figure.labels[1], 'start')
      : `<path d="M${r1(x0)},${r1(y0 + h)} L${r1(x0 + w)},${r1(y0 + h)} L${r1(x0)},${y0} Z" fill="${fill}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>` +
        `<path d="M${r1(x0)},${r1(y0 + h - 16)} h16 v16" fill="none" stroke="${INK}" stroke-width="1.6"/>` +
        text(x0 + w / 2, y0 + h + 22, figure.labels[0]) +
        text(x0 - 10, y0 + h / 2 + 5, figure.labels[1], 'end') +
        text(x0 + w / 2 + 12, y0 + h / 2 - 6, figure.labels[2], 'start');
  return frame(W, H, `<rect width="${W}" height="${H}" fill="#ffffff"/>${body}`);
}

/** The picture as a complete SVG document. */
export function figureSvg(figure: TaskFigure): string {
  switch (figure.kind) {
    case 'diagram':
      return diagramSvg(figure);
    case 'bar':
    case 'line':
    case 'pie':
      return chartSvg(figure);
    case 'numberline':
      return numberLineSvg(figure);
    case 'fraction':
      return fractionSvg(figure);
    case 'clock':
      return clockSvg(figure);
    case 'shape':
      return shapeSvg(figure);
  }
}

/** Width and height of the picture, read from its viewBox. */
export function figureSize(svg: string): { width: number; height: number } {
  const match = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
  return { width: Number(match?.[1] ?? 400), height: Number(match?.[2] ?? 300) };
}
