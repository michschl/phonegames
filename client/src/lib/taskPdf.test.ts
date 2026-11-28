import { describe, expect, it } from 'vitest';
import type { TaskDocument } from '../../../shared/types.ts';
import { buildPdf } from './taskPdf.ts';

const doc: TaskDocument = {
  id: 'doc-000000000001',
  topicId: 'topic-0001',
  kind: 'exam',
  status: 'ready',
  error: '',
  title: 'Probeprüfung: Brüche',
  intro: 'Du hast 30 Minuten Zeit.',
  durationMin: 30,
  difficulty: 'mixed',
  goalIds: [],
  tasks: [
    { id: 't1', type: 'choice', goalId: null, prompt: 'Welcher Bruch ist grösser?', options: ['½', '⅓'], answer: '½', accepted: [], solution: 'Halbe sind grösser als Drittel.', points: 1, lines: 0, doubt: '' },
    { id: 't2', type: 'open', goalId: null, prompt: 'Rechne ½ + ¼.', options: [], answer: '¾', accepted: [], solution: '½ = ²⁄₄, ²⁄₄ + ¼ = ¾', points: 3, lines: 6, doubt: 'Schreibweise prüfen' },
  ],
  attempts: [],
  createdAt: 0,
  updatedAt: 0,
};
const topic = { title: 'Brüche', subject: 'Mathematik', level: '5. Klasse' };
const text = (value: unknown) => JSON.stringify(value);

describe('PDF of a document', () => {
  it('has the task sheet with name, points and squared paper for mathematics – no solutions', () => {
    const pdf = buildPdf(doc, topic, 'tasks');
    const content = text(pdf.content);
    expect(content).toContain('Probeprüfung: Brüche');
    expect(content).toContain('Mathematik · 5. Klasse · 30 Minuten');
    expect(content).toContain('Punkte:      / 4');
    expect(content).toContain('Note:');
    expect(content).toContain('Rechne ½ + ¼.');
    expect(content).not.toContain('Musterlösung');
    // Squared paper: vertical lines too.
    expect(content).toMatch(/"x1":14\.17,"y1":0/);
  });

  it('puts the sample solution on pages of its own, with the grading scale', () => {
    const pdf = buildPdf(doc, topic, 'both');
    const content = pdf.content as { text?: string; pageBreak?: string }[];
    const heading = content.find((c) => c.text === 'Musterlösung – Probeprüfung: Brüche');
    expect(heading?.pageBreak).toBe('before');
    const all = text(content);
    expect(all).toContain('A – ½');
    expect(all).toContain('Bitte prüfen: Schreibweise prüfen');
    expect(all).toContain('Notenskala');
  });

  it('prints pictures on the task sheet, with numbered lines for the names', () => {
    const withPictures: TaskDocument = {
      ...doc,
      kind: 'tasks',
      tasks: [
        {
          id: 't1',
          type: 'label',
          goalId: null,
          prompt: 'Beschrifte die Teile 1 bis 3.',
          options: [],
          answer: '1 Sehne · 2 Muskel · 3 Band',
          accepted: [],
          solution: '1 Sehne: verbindet Muskel und Knochen.\n2 Muskel: bewegt den Knochen.\n3 Band: verbindet Knochen.',
          points: 3,
          lines: 3,
          doubt: '',
          figure: { kind: 'diagram', id: 'gelenk', marks: ['sehne', 'muskel', 'band'] },
        },
        { id: 't2', type: 'short', goalId: null, prompt: 'Welcher Bruch ist gefärbt?', options: [], answer: '3/8', accepted: [], solution: '', points: 1, lines: 1, doubt: '', figure: { kind: 'fraction', shape: 'circle', parts: 8, filled: 3 } },
        // A picture that cannot be drawn is left out.
        { id: 't3', type: 'short', goalId: null, prompt: 'Ohne Bild.', options: [], answer: 'x', accepted: [], solution: '', points: 1, lines: 1, doubt: '', figure: { kind: 'diagram', id: 'gibtsnicht', marks: ['a'] } },
      ],
    };
    const sheet = buildPdf(withPictures, { ...topic, subject: 'NMG' }, 'tasks').content as { stack: { svg?: string; width?: number; columns?: unknown[] }[] }[];
    const blocks = sheet.filter((block) => Array.isArray(block.stack));
    const pictures = blocks.map((block) => block.stack.filter((part) => typeof part.svg === 'string'));
    expect(pictures.map((p) => p.length)).toEqual([1, 1, 0]);
    expect(pictures[0]![0]!.svg).toContain('<svg');
    expect(pictures[0]![0]!.width).toBeLessThanOrEqual(300);
    expect(pictures[1]![0]!.width).toBeLessThan(200);
    // Three numbered lines for the names – and no name on the sheet.
    const first = text(blocks[0]);
    expect(first).toContain('"text":"1","bold":true');
    expect(first).toContain('"text":"3","bold":true');
    expect(text(sheet)).not.toContain('Sehne');
    const solutions = text(buildPdf(withPictures, topic, 'solutions').content);
    expect(solutions).toContain('1 Sehne · 2 Muskel · 3 Band');
    expect(solutions).toContain('2 Muskel: bewegt den Knochen.');
    expect(solutions).not.toContain('<svg');
  });

  it('can be the solutions only', () => {
    const content = text(buildPdf(doc, topic, 'solutions').content);
    expect(content).toContain('Musterlösung');
    expect(content).not.toContain('Name:');
  });
});
