/*
 * What every drawing of «Aufgaben» is made with: the colours, the SVG frame, safe text, numbers written the
 * Swiss way, and the small helpers to read what the AI sent. Shared by figures.ts and mathFigures.ts.
 */

export const plain = (value: string) => value.toLowerCase().replace(/\s+/g, ' ').trim();

export const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

export const short = (value: unknown, max: number): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');

export const numbers = (value: unknown, max: number): number[] => (Array.isArray(value) ? value.map(num).filter((n): n is number => n !== null).slice(0, max) : []);

export const DE = (value: number) => (Number.isInteger(value) ? String(value) : String(Math.round(value * 1000) / 1000).replace('.', ','));

export const INK = '#2b2540';

export const FONT = `font-family="Outfit, Roboto, Arial, sans-serif"`;

export const PALETTE = ['#ff6b8b', '#2ec5ff', '#ffd23f', '#6fd96a', '#a46bff', '#ff9a4d', '#3ad1b5', '#9aa3b2'];

/** Text for SVG: nothing of it can be read as markup. */
export function xml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export const r1 = (value: number) => Math.round(value * 10) / 10;

export function frame(width: number, height: number, body: string): string {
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

export const TINTS = ['#ffe3ea', '#dff4ff', '#fff3c4', '#e2f8df', '#eee3ff', '#ffe9d6', '#dcf6f0'];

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
export function textLines(x: number, y: number, rows: string[], size: number, anchor: 'start' | 'middle' | 'end' = 'middle', weight = 500): string {
  const step = size * 1.22;
  const top = y - ((rows.length - 1) * step) / 2 + size * 0.36;
  return rows.map((row, i) => `<text x="${r1(x)}" y="${r1(top + i * step)}" text-anchor="${anchor}" font-size="${size}" font-weight="${weight}" fill="${INK}">${xml(row)}</text>`).join('');
}

/** The number a hidden text stands behind. */
export function badge(x: number, y: number, number: number): string {
  return (
    `<circle cx="${r1(x)}" cy="${r1(y)}" r="11" fill="#ffffff" stroke="${INK}" stroke-width="2"/>` +
    `<text x="${r1(x)}" y="${r1(y + 4.6)}" text-anchor="middle" font-size="13" font-weight="700" fill="${INK}">${number}</text>`
  );
}

export const heading = (title: string, width: number) => (title ? `<text x="${width / 2}" y="20" text-anchor="middle" font-size="14" font-weight="700" fill="${INK}">${xml(title)}</text>` : '');

export const arrowHead = (x: number, y: number, dx: number, dy: number, size = 6) => {
  const length = Math.hypot(dx, dy) || 1;
  const [ux, uy] = [dx / length, dy / length];
  return `<path d="M${r1(x + ux * size)},${r1(y + uy * size)} L${r1(x - ux * size * 0.7 - uy * size * 0.8)},${r1(y - uy * size * 0.7 + ux * size * 0.8)} L${r1(x - ux * size * 0.7 + uy * size * 0.8)},${r1(y - uy * size * 0.7 - ux * size * 0.8)} Z" fill="${INK}"/>`;
};
