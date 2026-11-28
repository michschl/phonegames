/*
 * What all labelled diagrams share: their shape, the outline, and small helpers to draw with.
 *
 * A diagram is drawn by hand as SVG (or, for maps, made from geodata) and checked for its subject. A part has
 * the point where its pointer ends (`at`, inside the part) and the place of its number (`tag`, beside the
 * drawing or on the part itself). Tags of one diagram never overlap, whichever parts are asked for.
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
   * Lower-case words of a topic this diagram belongs to: it is offered when one of them appears. A plain
   * word counts anywhere («gelenk» in «Kniegelenk»); with «=» only as a word of its own, with the usual
   * endings («=ohr»: Ohr, Ohren – not «Rohr» or «bohren»).
   */
  keywords: string[];
  width: number;
  height: number;
  /** The drawing as SVG markup, without numbers. */
  art: string;
  parts: DiagramPart[];
  /** What its parts are called, if «Teile» does not fit: «Kantone», «Länder» – for «Beschrifte die Kantone 1 bis 4.» */
  things?: string;
  /** Where the picture comes from, if it has to be said (maps). */
  source?: string;
}

export const INK = '#2b2540';
export const LINE = `stroke="${INK}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"`;

/**
 * A filled shape with the dark outline all drawings share. The outline always stays: an attribute in `more`
 * that the outline already sets is dropped (written twice it would not be valid XML, and browsers keep the
 * first one anyway) – for a shape without outline, write a plain `<path>`.
 */
export const shape = (d: string, fill: string, more = '') => {
  const extra = more.replace(/\bstroke(?:-width|-linejoin|-linecap)?="[^"]*"/g, '').trim();
  return `<path d="${d}" fill="${fill}" ${LINE}${extra ? ` ${extra}` : ''}/>`;
};
/** A band (ligament, tendon, vessel, cable, river): a coloured line with a dark edge. */
export const band = (d: string, color: string, width: number) =>
  `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${width + 3.6}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;
/** Thin lines inside a shape (muscle fibres, folds, veins of a leaf). */
export const hint = (d: string, color: string, width = 1.4) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round"/>`;
/** The same thing on both sides: mirrors x around the middle of a picture `width` wide. */
export const both = (width: number, draw: (x: (value: number) => number) => string) => draw((value) => value) + draw((value) => width - value);
