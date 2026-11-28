import { describe, expect, it } from 'vitest';
import type { DocTask, TaskDocument } from '../../../shared/types.ts';
import { typeLabel } from './taskDocs.ts';
import { attemptSummary, autoScore, goalStatus, labelChecks, labelLines, latestAttempt, weakGoals } from './taskResults.ts';

const task = (patch: Partial<DocTask>): DocTask => ({
  id: 't1',
  type: 'short',
  goalId: 'g1',
  prompt: 'Frage',
  options: [],
  answer: 'Augusta Raurica',
  accepted: ['Augusta Rauracorum'],
  solution: '',
  points: 1,
  lines: 1,
  doubt: '',
  ...patch,
});

const doc = (tasks: DocTask[], attempts: TaskDocument['attempts'], kind: TaskDocument['kind'] = 'quiz'): TaskDocument => ({
  id: 'd1',
  topicId: 'topic',
  kind,
  status: 'ready',
  error: '',
  title: 'Test',
  intro: '',
  durationMin: 15,
  difficulty: 'mixed',
  goalIds: [],
  tasks,
  attempts,
  createdAt: 1,
  updatedAt: 1,
});

describe('results of «Aufgaben»', () => {
  it('judges choice, richtig/falsch and short answers kindly; open tasks are judged by hand', () => {
    expect(autoScore(task({ type: 'choice', options: ['A', 'B'], answer: 'B', points: 2 }), 'B')).toBe(2);
    expect(autoScore(task({ type: 'choice', options: ['A', 'B'], answer: 'B' }), 'A')).toBe(0);
    expect(autoScore(task({ type: 'truefalse', answer: 'richtig' }), 'richtig')).toBe(1);
    expect(autoScore(task({}), 'augusta rauraca')).toBe(1); // a small typo counts
    expect(autoScore(task({}), 'Augusta Rauracorum')).toBe(1);
    expect(autoScore(task({}), 'Aventicum')).toBe(0);
    expect(autoScore(task({}), '  ')).toBe(0);
    expect(autoScore(task({ type: 'open' }), 'egal')).toBeNull();
  });

  it('judges every part of a labelled picture for itself', () => {
    const label = task({
      type: 'label',
      prompt: 'Beschrifte die Teile 1 bis 4.',
      answer: '1 Sehne · 2 Muskel · 3 Gelenkknorpel · 4 Band',
      accepted: [],
      points: 4,
      lines: 4,
      figure: { kind: 'diagram', id: 'gelenk', marks: ['sehne', 'muskel', 'gelenkknorpel', 'band'] },
    });
    // One line per number: a small typo and another usual name count, a wrong part does not.
    const answer = 'sehne\nMuskle\nKnorpel\nSehne';
    expect(labelChecks(label, answer).map((c) => [c.number, c.name, c.given, c.right])).toEqual([
      [1, 'Sehne', 'sehne', true],
      [2, 'Muskel', 'Muskle', true],
      [3, 'Gelenkknorpel', 'Knorpel', true],
      [4, 'Band', 'Sehne', false],
    ]);
    expect(autoScore(label, answer)).toBe(3);
    expect(autoScore(label, 'Sehne')).toBe(1);
    expect(autoScore(label, '\n\n\n')).toBe(0);
    expect(autoScore(label, undefined)).toBe(0);
    expect(autoScore(label, 'Sehne\nMuskel\nGelenkknorpel\nBänder')).toBe(4);
    // Points that are not the number of parts are shared out, in halves.
    expect(autoScore({ ...label, points: 2 }, answer)).toBe(1.5);
    expect(labelLines('a\nb', 4)).toEqual(['a', 'b', '', '']);
    // Other tasks have no labels; a picture that cannot be drawn is judged by hand.
    expect(labelChecks(task({}), 'x')).toEqual([]);
    expect(autoScore({ ...label, figure: null }, answer)).toBeNull();
    // A short question on a picture is judged like any short answer.
    expect(autoScore(task({ answer: 'Sehne', accepted: ['Sehnen'], figure: { kind: 'diagram', id: 'gelenk', marks: ['sehne'] } }), 'die Sehnen')).toBe(1);
  });

  it('judges the hidden texts of a graphic like the parts of a diagram', () => {
    const chain = task({
      type: 'label',
      prompt: 'Ergänze die Nummern 1 bis 2.',
      answer: '1 Luftröhre · 2 Bronchien',
      accepted: [],
      points: 2,
      lines: 2,
      figure: { kind: 'chain', title: 'Der Weg der Atemluft', items: ['Nase', 'Rachen', 'Luftröhre', 'Bronchien', 'Lungenbläschen'], values: [], unit: '', columns: 0, hidden: [2, 3] },
    });
    expect(labelChecks(chain, 'luftröre\nNase').map((c) => [c.number, c.name, c.right])).toEqual([
      [1, 'Luftröhre', true],
      [2, 'Bronchien', false],
    ]);
    expect(autoScore(chain, 'Luftröhre\nBronchien')).toBe(2);
    expect(autoScore(chain, 'Bronchien\nLuftröhre')).toBe(0);
    // Two words that are equally good: either counts.
    const table = task({ type: 'label', points: 1, lines: 1, figure: { kind: 'table', title: '', items: ['Teil', 'Aufgabe', 'Sehne / Sehnen', 'verbindet Muskel und Knochen'], values: [], unit: '', columns: 2, hidden: [2] } });
    expect(autoScore(table, 'Sehnen')).toBe(1);
    // The terms of an overview may come in any order – but each only once.
    const tree = task({ type: 'label', points: 2, lines: 2, figure: { kind: 'tree', title: 'Römische Städte', items: ['Augusta Raurica', 'Vindonissa', 'Aventicum'], values: [], unit: '', columns: 0, hidden: [1, 2] } });
    expect(autoScore(tree, 'Aventicum\nVindonissa')).toBe(2);
    expect(labelChecks(tree, 'Aventicum\nRom').map((c) => [c.number, c.name, c.given, c.right])).toEqual([
      [1, 'Aventicum', 'Aventicum', true],
      [2, 'Vindonissa', 'Rom', false],
    ]);
    expect(autoScore(tree, 'Aventicum\nAventicum')).toBe(1);
    // Numbers count however their thousands are written – but not another number.
    const numbers = task({ type: 'label', points: 2, lines: 2, figure: { kind: 'table', title: '', items: ['Instrument', 'Unterschriften', 'Initiative', '100 000', 'Referendum', '50 000'], values: [], unit: '', columns: 2, hidden: [3, 5] } });
    expect(autoScore(numbers, "100'000\n50000")).toBe(2);
    expect(autoScore(numbers, '10 000\n50 000')).toBe(1);
    // A number wall: the app knows every brick; decimals count with comma or point.
    const wall = task({ type: 'label', points: 3, lines: 3, figure: { kind: 'wall', base: [1.5, 2.5, 4], hidden: [0, 1, 2] } });
    expect(labelChecks(wall, '10.5\n4\n6,5').map((c) => [c.name, c.right])).toEqual([
      ['10,5', true],
      ['4', true],
      ['6,5', true],
    ]);
    expect(autoScore(wall, '10\n4,0\n7')).toBe(1);
    expect(typeLabel(wall)).toBe('Ergänzen');
    expect(typeLabel(chain)).toBe('Ergänzen');
    expect(typeLabel(task({ type: 'label', figure: { kind: 'diagram', id: 'gelenk', marks: ['sehne', 'muskel'] } }))).toBe('Beschriften');
    expect(typeLabel(task({}))).toBe('Kurzantwort');
  });

  it('sums the points and gives the grade of a practice exam', () => {
    const tasks = [task({ id: 'a', points: 4 }), task({ id: 'b', points: 6 })];
    expect(attemptSummary(doc(tasks, [], 'quiz'), { scores: { a: 4, b: 2.5 } })).toBe('6.5 von 10 Punkten');
    expect(attemptSummary(doc(tasks, [], 'exam'), { scores: { a: 4, b: 4 } })).toBe('8 von 10 Punkten · Note 5');
  });

  it('knows per learning goal what sits, from the latest result of each document', () => {
    const tasks = [task({ id: 'a', goalId: 'g1', points: 2 }), task({ id: 'b', goalId: 'g2', points: 2 }), task({ id: 'c', goalId: 'g2', points: 2 })];
    const attempts = [
      { id: 'old', at: 1, mode: 'app' as const, learner: 'Lea', scores: { a: 0, b: 0, c: 0 } },
      { id: 'new', at: 2, mode: 'paper' as const, learner: 'Lea', scores: { a: 2, b: 1, c: 0 } },
      { id: 'tim', at: 3, mode: 'app' as const, learner: 'Tim', scores: { a: 0, b: 2, c: 2 } },
    ];
    const topic = { goals: [{ id: 'g1', text: '', content: '' }, { id: 'g2', text: '', content: '' }, { id: 'g3', text: '', content: '' }] };
    expect(latestAttempt(doc(tasks, attempts))!.id).toBe('tim');
    const lea = goalStatus(topic, [doc(tasks, attempts)], 'Lea');
    expect(lea).toEqual({
      g1: { level: 'sicher', points: 2, max: 2 },
      g2: { level: 'ueben', points: 1, max: 4 },
      g3: { level: 'offen', points: 0, max: 0 },
    });
    expect(weakGoals(topic, lea)).toEqual(['g2']);
    expect(goalStatus(topic, [doc(tasks, attempts)]).g2!.level).toBe('sicher');
  });
});
