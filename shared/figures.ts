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

/**
 * A graphic made of short texts the AI writes – for any topic: a timeline, the steps of a process, a cycle,
 * an overview (one term and what belongs to it) or a table. Some of the texts can be hidden behind the
 * numbers 1, 2, 3 … and asked for.
 */
export interface TextFigure {
  kind: 'timeline' | 'chain' | 'cycle' | 'tree' | 'table';
  /** A heading; for the overview the term everything belongs to. */
  title: string;
  /**
   * timeline: the events, earliest first; chain and cycle: the steps in their order; tree: what belongs to
   * the title; table: all cells row by row, the first row being the header.
   */
  items: string[];
  /** timeline: the year of every event (before Christ as a negative number). */
  values: number[];
  /** timeline: what the values count if they are not years («Uhr», «Mio. Jahre»). */
  unit: string;
  /** table: how many columns it has. */
  columns: number;
  /** The items shown as the numbers 1, 2, 3 … – indices into `items`, in the order of their numbers. */
  hidden: number[];
}

export type TaskFigure = DiagramFigure | ChartFigure | NumberLineFigure | FractionFigure | ClockFigure | ShapeFigure | TextFigure;

export type GraphicKind = Exclude<TaskFigure['kind'], 'diagram'>;

export function getDiagram(id: string): Diagram | undefined {
  return DIAGRAMS.find((diagram) => diagram.id === id);
}

/** Something to name in a picture: the part of a diagram or the hidden text of a graphic, behind its number. */
export interface FigureBlank {
  number: number;
  name: string;
  /** Other names that count as right. */
  accepted: string[];
  /** What the library says about a part – empty for texts the AI wrote. */
  info: string;
}

const TEXT_KINDS: readonly string[] = ['timeline', 'chain', 'cycle', 'tree', 'table'];

export function isTextFigure(figure: TaskFigure): figure is TextFigure {
  return TEXT_KINDS.includes(figure.kind);
}

/** What a picture asks to name, number by number – the parts of «Beschriften». Empty for pictures without numbers. */
export function figureBlanks(figure: TaskFigure | null | undefined): FigureBlank[] {
  if (!figure) return [];
  if (figure.kind === 'diagram') return markedParts(figure).map(({ number, part }) => ({ number, name: part.name, accepted: part.accepted, info: part.info }));
  if (isTextFigure(figure)) return figure.hidden.map((index, i) => ({ number: i + 1, name: figure.items[index] ?? '', accepted: [], info: '' }));
  return [];
}

/**
 * What a «Beschriften» or «Ergänzen» task asks for – always in the same words, so the task fits its
 * picture whatever the AI wrote.
 */
export function labelPrompt(figure: TaskFigure): string {
  const count = figureBlanks(figure).length;
  const numbers = count === 1 ? 'der Nummer 1' : count === 2 ? 'den Nummern 1 und 2' : `den Nummern 1 bis ${count}`;
  switch (figure.kind) {
    case 'diagram': {
      const things = getDiagram(figure.id)?.things ?? 'Teile';
      return count === 2 ? `Beschrifte die ${things} 1 und 2.` : `Beschrifte die ${things} 1 bis ${count}.`;
    }
    case 'timeline':
      return `Ergänze den Zeitstrahl: Welche Ereignisse gehören zu ${numbers}?`;
    case 'chain':
      return `Ergänze den Ablauf: Was gehört zu ${numbers}?`;
    case 'cycle':
      return `Ergänze den Kreislauf: Was gehört zu ${numbers}?`;
    case 'tree':
      return `Ergänze die Übersicht: Was gehört noch dazu (${count === 1 ? 'Nummer 1' : count === 2 ? 'Nummern 1 und 2' : `Nummern 1 bis ${count}`})?`;
    case 'table':
      return `Ergänze die Tabelle: Was gehört zu ${numbers}?`;
    default:
      return '';
  }
}

/** In an overview the hidden terms have no order: any of them may stand behind any number. */
export function blanksUnordered(figure: TaskFigure | null | undefined): boolean {
  return figure?.kind === 'tree';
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

/** Graphics the AI can fill with the content of any topic. */
export const GENERAL_GRAPHICS: readonly GraphicKind[] = ['timeline', 'chain', 'cycle', 'tree', 'table', 'bar', 'line', 'pie'];

/** Words that call for a graphic of mathematics – narrow as well: an «Ausbruch» is no fraction. */
const MATH_WORDS: Partial<Record<GraphicKind, RegExp>> = {
  numberline: /zahlenstrahl|zahlenraum|negative zahl|ganze zahl|(?<![a-zäöü])(?:auf|ab)runden|zahlen (?:\S+ )?runden|runden auf|dezimal|stellenwert/,
  fraction: /(?<![a-zäöü])(?:bruch|brüche)|(?<![a-zäöü])zähler|(?<![a-zäöü])nenner(?![a-zäöü])/,
  clock: /(?<![a-zäöü])uhrzeit|(?<![a-zäöü])die uhr(?![a-zäöü])|analoge[nr]? uhr|uhr (?:lesen|ablesen)|zeit ablesen|(?<![a-zäöü])zeitangabe|(?<![a-zäöü])zeitspanne/,
  shape:
    /geometr|flächeninhalt|flächen? (?:berechnen|messen|vergleichen|und umfang)|umfang und fläche|rechteck|(?<![a-zäöü])quadrat(?![a-zäöü])|dreieck|(?<![a-zäöü])kreis(?:e|es|fläche|umfang)?(?![a-zäöü])|pythagoras|(?<![a-zäöü])radius|durchmesser/,
};

/** The graphics of mathematics that fit a topic: number line, fraction, clock, shapes. */
export function graphicsFor(text: string): GraphicKind[] {
  const haystack = plain(text);
  return (Object.keys(MATH_WORDS) as GraphicKind[]).filter((kind) => MATH_WORDS[kind]!.test(haystack));
}

export const GRAPHIC_NAME: Record<GraphicKind, string> = {
  timeline: 'Zeitstrahl',
  chain: 'Ablauf',
  cycle: 'Kreislauf',
  tree: 'Übersicht',
  table: 'Tabelle',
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
  /** Diagrams of the library that fit the topic. */
  diagrams: Diagram[];
  /** Every graphic on offer: those for any topic, and those of mathematics that fit this one. */
  graphics: GraphicKind[];
  /** The graphics of mathematics among them – what is special about this topic. */
  special: GraphicKind[];
}

export const NO_PICTURES: PictureOffer = { diagrams: [], graphics: [], special: [] };

/**
 * The pictures on offer for a document. Diagrams and the graphics of mathematics only where they fit the
 * title, the subject and the chosen learning goals (no chosen goals means all of them); timeline, process,
 * cycle, overview, table and charts for every topic. The server offers exactly these to the AI; the app
 * shows them before a document is made.
 */
export function picturesFor(
  topic: { title: string; subject: string; goals: readonly { id: string; text: string; content: string }[] },
  goalIds: readonly string[],
): PictureOffer {
  const chosen = topic.goals.filter((goal) => goalIds.length === 0 || goalIds.includes(goal.id));
  const about = [topic.title, topic.subject, ...chosen.flatMap((goal) => [goal.text, goal.content])].join(' ');
  const special = graphicsFor(about);
  return { diagrams: diagramsFor(about).slice(0, 5), graphics: [...GENERAL_GRAPHICS, ...special], special };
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
  if (kind === 'timeline' || kind === 'chain' || kind === 'cycle' || kind === 'tree' || kind === 'table') return toTextFigure(kind, data);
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

const TEXT_LIMIT: Record<TextFigure['kind'], [number, number]> = { timeline: [3, 7], chain: [3, 7], cycle: [3, 6], tree: [2, 7], table: [0, 0] };

/** A graphic of texts, from the flat form of the AI (`labels`, `values`, `rows`, `marks`) or as it was stored (`items`, `hidden`). */
function toTextFigure(kind: TextFigure['kind'], data: Record<string, unknown>): TextFigure | null {
  const cell = (value: unknown) => short(value, 60);
  const title = short(data.title, 60);
  const unit = short(data.unit, 16);
  const stored = Array.isArray(data.items);
  let items: string[];
  let values: number[] = [];
  let columns = 0;
  if (kind === 'table') {
    if (stored) {
      columns = Math.round(num(data.columns) ?? 0);
      items = (data.items as unknown[]).map(cell);
    } else {
      const header = (Array.isArray(data.labels) ? data.labels : []).map(cell).filter(Boolean).slice(0, 4);
      columns = header.length;
      const rows = (Array.isArray(data.rows) ? data.rows : [])
        .map((row) => String(row).split('|').map(cell))
        .filter((row) => row.some(Boolean))
        .slice(0, 7);
      items = [...header, ...rows.flatMap((row) => Array.from({ length: columns }, (_, i) => row[i] ?? ''))];
    }
    if (columns < 2 || columns > 4 || items.length < columns * 2 || items.length > columns * 8 || items.length % columns !== 0) return null;
    if (items.slice(0, columns).some((head) => !head)) return null;
  } else {
    const [least, most] = TEXT_LIMIT[kind];
    const texts = (stored ? (data.items as unknown[]) : Array.isArray(data.labels) ? data.labels : []).map(cell);
    if (kind === 'timeline') {
      // Every event needs its year; the earliest comes first.
      const years = numbers(data.values, 12);
      const events = texts
        .map((text, i) => ({ text, value: years[i] }))
        .filter((event): event is { text: string; value: number } => !!event.text && event.value !== undefined)
        .slice(0, most)
        .sort((a, b) => a.value - b.value);
      items = events.map((event) => event.text);
      values = events.map((event) => event.value);
    } else {
      items = texts.filter(Boolean).slice(0, most);
    }
    if (items.length < least || new Set(items.map(plain)).size !== items.length) return null;
    if (kind === 'tree' && !title) return null;
  }
  // What is asked for: the texts named in `marks` (the AI) or the stored indices – never a header of a table.
  const first = kind === 'table' ? columns : 0;
  const hidden: number[] = [];
  const add = (index: number) => {
    if (Number.isInteger(index) && index >= first && index < items.length && items[index] && !hidden.includes(index)) hidden.push(index);
  };
  if (Array.isArray(data.hidden)) for (const index of data.hidden) add(Number(index));
  else {
    for (const mark of Array.isArray(data.marks) ? data.marks : []) add(items.findIndex((item, i) => i >= first && !hidden.includes(i) && plain(item) === plain(String(mark))));
    // Numbered the way the graphic is read, whatever order the AI named them in.
    hidden.sort((a, b) => a - b);
  }
  // In a table a hidden cell needs a visible one in its row to tell what is asked for («tu | 1»): a row of
  // nothing but numbers is a row of loose examples nobody can guess.
  if (kind === 'table') {
    for (let row = 1; row * columns < items.length; row++) {
      const cells = Array.from({ length: columns }, (_, col) => row * columns + col);
      if (!cells.some((index) => items[index] && !hidden.includes(index))) for (const index of cells) if (hidden.includes(index)) hidden.splice(hidden.indexOf(index), 1);
    }
  }
  // Something has to stay to hold on to.
  const visible = items.filter((item, i) => i >= first && item && !hidden.includes(i)).length;
  if (hidden.length > 6 || (hidden.length > 0 && visible === 0 && kind !== 'tree')) return null;
  return { kind, title, items, values, unit, columns, hidden };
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
    default:
      return textFigureWords(figure, false);
  }
}

/** The year of an event on a timeline: «753 v. Chr.», «1291», «9 Uhr». */
export function timeLabel(value: number, unit: string): string {
  if (unit) return `${DE(value)} ${unit}`;
  return value < 0 ? `${DE(-value)} v. Chr.` : DE(value);
}

/** A graphic of texts in words; what is hidden is «Nummer 1» – or, for the check, «Nummer 1 = …». */
function textFigureWords(figure: TextFigure, solved: boolean): string {
  const item = (index: number) => {
    const number = figure.hidden.indexOf(index) + 1;
    return number > 0 ? `Nummer ${number}${solved ? ` = ${figure.items[index]}` : ''}` : figure.items[index] || '(leer)';
  };
  const title = figure.title ? ` «${figure.title}»` : '';
  switch (figure.kind) {
    case 'timeline':
      return `Zeitstrahl${title}: ${figure.items.map((_, i) => `${timeLabel(figure.values[i]!, figure.unit)} ${item(i)}`).join('; ')}`;
    case 'chain':
      return `Ablauf${title}: ${figure.items.map((_, i) => item(i)).join(' → ')}`;
    case 'cycle':
      return `Kreislauf${title}: ${figure.items.map((_, i) => item(i)).join(' → ')} → zurück zum Anfang`;
    case 'tree':
      return `Übersicht${title}: ${figure.items.map((_, i) => item(i)).join(', ')}`;
    case 'table': {
      const rows: string[] = [];
      for (let row = 1; row * figure.columns < figure.items.length; row++) rows.push(Array.from({ length: figure.columns }, (_, col) => item(row * figure.columns + col)).join(' | '));
      return `Tabelle${title} mit den Spalten ${figure.items.slice(0, figure.columns).join(' | ')}: ${rows.join('; ')}`;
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
    case 'timeline':
    case 'chain':
    case 'cycle':
    case 'tree':
    case 'table':
      return textFigureWords(figure, true);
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
  const h = Math.round(height);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${h}" width="${width}" height="${h}" ${FONT}>${body}</svg>`;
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
  // A map says where its shapes come from.
  const source = diagram.source ? `<text x="${diagram.width - 4}" y="${diagram.height - 4}" text-anchor="end" font-size="6.5" fill="#6b6480">${xml(diagram.source)}</text>` : '';
  return frame(diagram.width, diagram.height, `<rect width="${diagram.width}" height="${diagram.height}" fill="#ffffff"/>${diagram.art}${source}${lines}${marks}`);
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

/* ------------------------------------------------ graphics made of texts */

const TINTS = ['#ffe3ea', '#dff4ff', '#fff3c4', '#e2f8df', '#eee3ff', '#ffe9d6', '#dcf6f0'];

/** Breaks a text into at most `lines` lines of about `chars` characters; what does not fit ends with «…». */
export function wrapText(text: string, chars: number, lines: number): string[] {
  const words = text.split(/\s+|(?<=-)/).filter(Boolean);
  const result: string[] = [];
  let line = '';
  for (const word of words) {
    const joined = line ? (line.endsWith('-') ? line + word : `${line} ${word}`) : word;
    if (joined.length <= chars || !line) line = joined;
    else {
      result.push(line);
      line = word;
    }
  }
  if (line) result.push(line);
  const fitted = result.map((row) => (row.length > chars + 2 ? `${row.slice(0, chars)}…` : row));
  if (fitted.length <= lines) return fitted;
  const last = fitted[lines - 1]!;
  return [...fitted.slice(0, lines - 1), `${last.slice(0, Math.max(1, chars - 1))}…`];
}

/** Lines of text around the height `y`. */
function textLines(x: number, y: number, rows: string[], size: number, anchor: 'start' | 'middle' | 'end' = 'middle', weight = 500): string {
  const step = size * 1.22;
  const top = y - ((rows.length - 1) * step) / 2 + size * 0.36;
  return rows.map((row, i) => `<text x="${r1(x)}" y="${r1(top + i * step)}" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" fill="${INK}">${xml(row)}</text>`).join('');
}

/** The number a hidden text stands behind. */
function badge(x: number, y: number, number: number): string {
  return (
    `<circle cx="${r1(x)}" cy="${r1(y)}" r="11" fill="#ffffff" stroke="${INK}" stroke-width="2"/>` +
    `<text x="${r1(x)}" y="${r1(y + 4.6)}" text-anchor="middle" font-size="13" font-weight="700" fill="${INK}">${number}</text>`
  );
}

/** A box with a text – or, for a hidden one, an empty box with its number. */
function textBox(x: number, y: number, width: number, height: number, text: string, number: number, fill: string, chars: number, size = 12.5, weight = 500): string {
  const rect = `<rect x="${r1(x)}" y="${r1(y)}" width="${r1(width)}" height="${r1(height)}" rx="8" fill="${number > 0 ? '#ffffff' : fill}" stroke="${INK}" stroke-width="1.8"${number > 0 ? ' stroke-dasharray="5 4"' : ''}/>`;
  if (number > 0) return rect + badge(x + width / 2, y + height / 2, number);
  return rect + textLines(x + width / 2, y + height / 2, wrapText(text, chars, Math.max(1, Math.floor((height - 6) / (size * 1.22)))), size, 'middle', weight);
}

const heading = (title: string, width: number) => (title ? `<text x="${width / 2}" y="20" text-anchor="middle" font-size="14" font-weight="700" fill="${INK}">${xml(title)}</text>` : '');
const arrowHead = (x: number, y: number, dx: number, dy: number, size = 6) => {
  const length = Math.hypot(dx, dy) || 1;
  const [ux, uy] = [dx / length, dy / length];
  return `<path d="M${r1(x + ux * size)},${r1(y + uy * size)} L${r1(x - ux * size * 0.7 - uy * size * 0.8)},${r1(y - uy * size * 0.7 + ux * size * 0.8)} L${r1(x - ux * size * 0.7 + uy * size * 0.8)},${r1(y - uy * size * 0.7 - ux * size * 0.8)} Z" fill="${INK}"/>`;
};

function timelineSvg(figure: TextFigure): string {
  const W = 400;
  const top = figure.title ? 34 : 12;
  const row = 46;
  const axis = 96;
  const H = top + figure.items.length * row + 16;
  let body = `<line x1="${axis}" y1="${top}" x2="${axis}" y2="${H - 14}" stroke="${INK}" stroke-width="2.4"/>${arrowHead(axis, H - 10, 0, 1, 7)}`;
  figure.items.forEach((text, i) => {
    const y = top + row / 2 + i * row;
    const number = figure.hidden.indexOf(i) + 1;
    body +=
      `<text x="${axis - 14}" y="${y + 4.5}" text-anchor="end" font-size="12.5" font-weight="700" fill="${INK}">${xml(timeLabel(figure.values[i]!, figure.unit))}</text>` +
      `<circle cx="${axis}" cy="${y}" r="5.5" fill="#ff4f8d" stroke="${INK}" stroke-width="1.8"/>` +
      (number > 0
        ? badge(axis + 28, y, number) + `<line x1="${axis + 46}" y1="${y + 8}" x2="${W - 14}" y2="${y + 8}" stroke="${INK}" stroke-width="1.2" stroke-dasharray="4 4"/>`
        : textLines(axis + 16, y, wrapText(text, 40, 2), 12.5, 'start'));
  });
  return frame(W, H, `<rect width="${W}" height="${H}" fill="#ffffff"/>${heading(figure.title, W)}${body}`);
}

function chainSvg(figure: TextFigure): string {
  const W = 400;
  const top = figure.title ? 34 : 12;
  const count = figure.items.length;
  const number = (i: number) => figure.hidden.indexOf(i) + 1;
  // Short words stand side by side, like a food chain; longer steps one below the other.
  const gap = 26;
  const width = (W - 20 - gap * (count - 1)) / count;
  if (count <= 4 && figure.items.every((text) => text.length * 7.4 + 12 <= width)) {
    const height = 44;
    let body = '';
    figure.items.forEach((text, i) => {
      const x = 10 + i * (width + gap);
      body += textBox(x, top, width, height, text, number(i), TINTS[i % TINTS.length]!, 12);
      if (i < count - 1) body += `<line x1="${r1(x + width + 3)}" y1="${top + height / 2}" x2="${r1(x + width + gap - 9)}" y2="${top + height / 2}" stroke="${INK}" stroke-width="2"/>${arrowHead(x + width + gap - 8, top + height / 2, 1, 0)}`;
    });
    return frame(W, top + height + 12, `<rect width="${W}" height="${top + height + 12}" fill="#ffffff"/>${heading(figure.title, W)}${body}`);
  }
  const [x, wide, step] = [40, 320, 20];
  let y = top;
  let body = '';
  figure.items.forEach((text, i) => {
    const height = number(i) > 0 || wrapText(text, 42, 2).length === 1 ? 34 : 46;
    body += textBox(x, y, wide, height, text, number(i), TINTS[i % TINTS.length]!, 42);
    y += height;
    if (i < count - 1) {
      body += `<line x1="${W / 2}" y1="${y + 2}" x2="${W / 2}" y2="${y + step - 8}" stroke="${INK}" stroke-width="2"/>${arrowHead(W / 2, y + step - 7, 0, 1)}`;
      y += step;
    }
  });
  return frame(W, y + 12, `<rect width="${W}" height="${y + 12}" fill="#ffffff"/>${heading(figure.title, W)}${body}`);
}

function cycleSvg(figure: TextFigure): string {
  const W = 400;
  const top = figure.title ? 30 : 8;
  const count = figure.items.length;
  const [rx, ry] = [128, count <= 4 ? 98 : 112];
  const [width, height] = [count >= 6 ? 104 : 116, 42];
  const [cx, cy] = [W / 2, top + ry + height / 2 + 2];
  const H = cy + ry + height / 2 + 10;
  const angle = (i: number) => -Math.PI / 2 + (i / count) * Math.PI * 2;
  let body = `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="none" stroke="${INK}" stroke-width="2"/>`;
  // An arrow between every two stations, clockwise.
  for (let i = 0; i < count; i++) {
    const mid = angle(i + 0.5);
    body += arrowHead(cx + Math.cos(mid) * rx, cy + Math.sin(mid) * ry, -Math.sin(mid) * rx, Math.cos(mid) * ry, 7);
  }
  figure.items.forEach((text, i) => {
    const [x, y] = [cx + Math.cos(angle(i)) * rx, cy + Math.sin(angle(i)) * ry];
    body += textBox(x - width / 2, y - height / 2, width, height, text, figure.hidden.indexOf(i) + 1, TINTS[i % TINTS.length]!, count >= 6 ? 15 : 17, 11.5);
  });
  return frame(W, H, `<rect width="${W}" height="${r1(H)}" fill="#ffffff"/>${heading(figure.title, W)}${body}`);
}

function treeSvg(figure: TextFigure): string {
  const W = 400;
  const [rootX, rootWidth, trunk, x, width, gap] = [8, 122, 152, 176, 216, 9];
  const heights = figure.items.map((text, i) => (figure.hidden.includes(i) || wrapText(text, 30, 2).length === 1 ? 32 : 44));
  const total = heights.reduce((sum, value) => sum + value, 0) + gap * (figure.items.length - 1);
  const H = Math.max(total, 70) + 20;
  let y = (H - total) / 2;
  const centres: number[] = [];
  let body = '';
  figure.items.forEach((text, i) => {
    body += textBox(x, y, width, heights[i]!, text, figure.hidden.indexOf(i) + 1, TINTS[(i + 1) % TINTS.length]!, 30);
    centres.push(y + heights[i]! / 2);
    y += heights[i]! + gap;
  });
  const mid = H / 2;
  const lines =
    `<path d="M${rootX + rootWidth},${r1(mid)} H${trunk} M${trunk},${r1(centres[0]!)} V${r1(centres[centres.length - 1]!)}" fill="none" stroke="${INK}" stroke-width="2"/>` +
    centres.map((centre) => `<path d="M${trunk},${r1(centre)} H${x}" fill="none" stroke="${INK}" stroke-width="2"/>`).join('');
  const rootRows = wrapText(figure.title, 15, 3);
  const rootHeight = Math.max(44, rootRows.length * 16 + 18);
  const root =
    `<rect x="${rootX}" y="${r1(mid - rootHeight / 2)}" width="${rootWidth}" height="${rootHeight}" rx="10" fill="#ffd23f" stroke="${INK}" stroke-width="2"/>` + textLines(rootX + rootWidth / 2, mid, rootRows, 13, 'middle', 700);
  return frame(W, H, `<rect width="${W}" height="${r1(H)}" fill="#ffffff"/>${lines}${root}${body}`);
}

function tableSvg(figure: TextFigure): string {
  const W = 400;
  const top = figure.title ? 32 : 8;
  const [left, width] = [8, W - 16];
  const column = width / figure.columns;
  const chars = Math.max(6, Math.floor((column - 10) / 6.4));
  const rowCount = figure.items.length / figure.columns;
  let y = top;
  let body = '';
  for (let row = 0; row < rowCount; row++) {
    const cells = figure.items.slice(row * figure.columns, (row + 1) * figure.columns);
    const wrapped = cells.map((text, col) => (figure.hidden.includes(row * figure.columns + col) ? [''] : wrapText(text, chars, 3)));
    const height = Math.max(...wrapped.map((rows) => rows.length), figure.hidden.some((index) => Math.floor(index / figure.columns) === row) ? 2 : 1) * 14.6 + 14;
    if (row === 0) body += `<rect x="${left}" y="${r1(y)}" width="${width}" height="${r1(height)}" fill="#fff3c4"/>`;
    cells.forEach((_, col) => {
      const number = figure.hidden.indexOf(row * figure.columns + col) + 1;
      const x = left + column * (col + 0.5);
      body += number > 0 ? badge(x, y + height / 2, number) : textLines(x, y + height / 2, wrapped[col]!, 12, 'middle', row === 0 ? 700 : 500);
    });
    y += height;
    body += `<line x1="${left}" y1="${r1(y)}" x2="${left + width}" y2="${r1(y)}" stroke="${INK}" stroke-width="${row === 0 ? 1.8 : 1}"/>`;
  }
  for (let col = 1; col < figure.columns; col++) body += `<line x1="${r1(left + column * col)}" y1="${top}" x2="${r1(left + column * col)}" y2="${r1(y)}" stroke="${INK}" stroke-width="1"/>`;
  body += `<rect x="${left}" y="${top}" width="${width}" height="${r1(y - top)}" fill="none" stroke="${INK}" stroke-width="1.8"/>`;
  return frame(W, y + 8, `<rect width="${W}" height="${r1(y + 8)}" fill="#ffffff"/>${heading(figure.title, W)}${body}`);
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
    case 'timeline':
      return timelineSvg(figure);
    case 'chain':
      return chainSvg(figure);
    case 'cycle':
      return cycleSvg(figure);
    case 'tree':
      return treeSvg(figure);
    case 'table':
      return tableSvg(figure);
  }
}

/** Width and height of the picture, read from its viewBox. */
export function figureSize(svg: string): { width: number; height: number } {
  const match = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
  return { width: Number(match?.[1] ?? 400), height: Number(match?.[2] ?? 300) };
}
