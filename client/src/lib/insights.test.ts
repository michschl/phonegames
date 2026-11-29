import { describe, expect, it } from 'vitest';
import { addActivity, addTally, bookCoins, emptyWallet } from '../../../shared/coins.ts';
import type { LearnCard, LearnProgress, LearnStack, LearnTopic, TaskDocument } from '../../../shared/types.ts';
import {
  activityRows,
  badgeFacts,
  badges,
  coinStatus,
  describeDay,
  docResults,
  isActive,
  learningDays,
  longestStreak,
  stackInsights,
  sumActivity,
  togetherRows,
} from './insights.ts';
import { localDay } from './learn.ts';

const DAY = 24 * 60 * 60 * 1000;
// A Sunday at noon (local time).
const NOW = new Date(2026, 10, 29, 12).getTime();
const day = (back: number) => localDay(NOW - back * DAY);

const card = (id: string): LearnCard => ({ id, kind: 'translation', prompt: id, answer: id, accepted: [], distractors: [] });
const stack = (id: string, cards: string[]): LearnStack => ({
  id,
  title: `Stapel ${id}`,
  subject: '',
  languages: [],
  cards: cards.map(card),
  suggestedModes: [],
  source: 'text',
  createdAt: 0,
  updatedAt: 0,
  deleted: false,
});
const progress = (stackId: string, player: string, patch: Partial<LearnProgress> = {}): LearnProgress => ({
  id: `p-${stackId}-${player}`,
  stackId,
  player,
  cards: {},
  days: [],
  updatedAt: 0,
  deleted: false,
  ...patch,
});

describe('what a person did', () => {
  it('lists the last days up to today with what was counted, and knows learning days of older versions', () => {
    let wallet = emptyWallet('lena', 'Lena', 0);
    wallet = addActivity(wallet, 'phone', day(0), { cards: 24, known: 20, solo: 3 }, 1);
    wallet = addActivity(wallet, 'tablet', day(0), { docs: 1, points: 12, maxPoints: 15 }, 2);
    wallet = addActivity(wallet, 'phone', day(2), { games: 1 }, 3);
    const learned = learningDays([progress('s1', 'lena', { days: [day(1), day(0)] }), progress('s1', 'Tim', { days: [day(5)] })], 'Lena');
    const rows = activityRows(wallet, learned, 14, NOW);
    expect(rows).toHaveLength(14);
    expect(rows.at(-1)).toMatchObject({ day: day(0), weekday: 'So', today: true, learned: true });
    expect(rows.at(-2)).toMatchObject({ weekday: 'Sa', today: false, learned: true });
    expect(rows[0]!.day).toBe(day(13));
    expect(describeDay(rows.at(-1)!)).toEqual(['24 Karten (20 gewusst)', '1 Aufgabenblatt (12 von 15 Punkten)', '3 Runden allein']);
    // Yesterday only the Kartenkasten knows of.
    expect(describeDay(rows.at(-2)!)).toEqual(['Karten gelernt']);
    expect(describeDay(rows.at(-3)!)).toEqual(['1 Spiel zusammen']);
    expect(rows.filter(isActive).map((r) => r.day)).toEqual([day(2), day(1), day(0)]);
    expect(describeDay(rows[0]!)).toEqual([]);

    const week = sumActivity(rows.slice(-7));
    expect(week).toMatchObject({ cards: 24, known: 20, docs: 1, solo: 3, games: 1, days: 3 });
    // Nobody yet: empty days.
    expect(sumActivity(activityRows(undefined, new Set(), 7, NOW)).days).toBe(0);
  });

  it('finds the longest run of days in a row', () => {
    expect(longestStreak(new Set())).toBe(0);
    expect(longestStreak(new Set([day(9), day(8), day(7), day(5), day(1), day(0)]))).toBe(3);
    expect(longestStreak(new Set([day(3)]))).toBe(1);
  });
});

describe('where a person stands', () => {
  it('shows every stack the person learns: boxes, what sits, what is due – the one learned last first', () => {
    const stacks = [stack('a', ['1', '2', '3', '4']), stack('b', ['1', '2']), stack('c', ['1']), { ...stack('d', ['1']), deleted: true }];
    const all = [
      progress('a', 'Lena', { cards: { 1: { box: 5, due: NOW + DAY }, 2: { box: 4, due: NOW - 1 }, 3: { box: 1, due: NOW - 1 } }, days: [day(3)] }),
      progress('b', 'Lena', { cards: { 1: { box: 2, due: NOW + DAY } }, days: [day(1), day(0)] }),
      // Added in «Wer lernt?», never learned – and stacks of others, removed or deleted ones.
      progress('c', 'Lena'),
      progress('a', 'Tim', { cards: { 1: { box: 3, due: 0 } }, days: [day(0)] }),
      progress('d', 'Lena', { cards: { 1: { box: 3, due: 0 } }, days: [day(0)] }),
    ];
    const list = stackInsights(stacks, all, 'lena', NOW);
    expect(list.map((s) => s.stack.id)).toEqual(['b', 'a']);
    expect(list[1]).toMatchObject({ total: 4, fresh: 1, boxes: [1, 0, 0, 1, 1], safe: 2, due: 2, lastDay: day(3) });
    expect(list[1]!.share).toBeCloseTo((1 + 0.8 + 0.2) / 4);
    expect(list[0]).toMatchObject({ total: 2, fresh: 1, safe: 0, due: 0, lastDay: day(0) });
    expect(stackInsights(stacks, [progress('a', 'Lena', { removed: true, cards: { 1: { box: 2, due: 0 } } })], 'Lena', NOW)).toEqual([]);
  });

  it('collects the results of tests, the newest first', () => {
    const topic = (id: string, title: string, deleted = false) => ({ id, title, deleted }) as LearnTopic;
    const doc = (id: string, topicId: string, attempts: TaskDocument['attempts'], status: TaskDocument['status'] = 'ready') =>
      ({ id, topicId, kind: 'quiz', status, title: `Test ${id}`, tasks: [{ points: 4 }, { points: 6 }], attempts }) as unknown as TaskDocument;
    const results = docResults(
      [
        doc('d1', 't1', [
          { id: 'a1', at: 100, mode: 'app', learner: 'Lena', scores: { x: 4, y: 4 } },
          { id: 'a2', at: 300, mode: 'paper', learner: 'lena', scores: { x: 4, y: 6.5 } },
          { id: 'a3', at: 200, mode: 'app', learner: 'Tim', scores: { x: 1 } },
          { id: 'a4', at: 250, mode: 'app', learner: '', scores: { x: 1 } },
        ]),
        doc('d2', 'gone', [{ id: 'b1', at: 400, mode: 'app', learner: 'Lena', scores: { x: 1 } }]),
        doc('d3', 't1', [{ id: 'c1', at: 500, mode: 'app', learner: 'Lena', scores: { x: 1 } }], 'pending'),
      ],
      { t1: topic('t1', 'Die Römer'), gone: topic('gone', 'Weg', true) },
      'Lena',
    );
    expect(results.map((r) => r.id)).toEqual(['a2', 'a1']);
    expect(results[0]).toMatchObject({ topic: 'Die Römer', kind: 'quiz', mode: 'paper', points: 10.5, max: 10, share: 1 });
    expect(results[1]).toMatchObject({ points: 8, share: 0.8 });
  });

  it('adds up the games played together and the coins', () => {
    let wallet = emptyWallet('lena', 'Lena', 0);
    wallet = addTally(wallet, 'phone', { 'bombe:spiele': 2, 'bombe:siege': 1, 'spion:spiele': 5, 'spion:punkte': 12 }, 1);
    wallet = addTally(wallet, 'tablet', { 'bombe:spiele': 1 }, 2);
    expect(togetherRows(wallet)).toEqual([
      { gameId: 'spion', games: 5, wins: 0, points: 12 },
      { gameId: 'bombe', games: 3, wins: 1, points: 0 },
    ]);
    expect(togetherRows(undefined)).toEqual([]);

    const start = new Date(NOW);
    start.setHours(0, 0, 0, 0);
    wallet = bookCoins(wallet, 'phone', { id: 'e1', at: start.getTime() + 1000, amount: 12, reason: 'Kartenkasten «Unité 1»' });
    wallet = bookCoins(wallet, 'phone', { id: 'e2', at: start.getTime() + 2000, amount: 20, reason: 'Geschenk' });
    wallet = bookCoins(wallet, 'phone', { id: 'e3', at: start.getTime() - 5000, amount: 9, reason: 'Kartenkasten gestern' });
    wallet = bookCoins(wallet, 'tablet', { id: 'e4', at: start.getTime() + 3000, amount: -5, reason: 'Phoni-Rennen' });
    expect(coinStatus(wallet, 30, NOW)).toEqual({ balance: 36, today: 12, dailyMax: 30, earned: 41, spent: 5 });
    expect(coinStatus(undefined, 0, NOW)).toEqual({ balance: 0, today: 0, dailyMax: 0, earned: 0, spent: 0 });
  });

  it('hands out badges for what was achieved', () => {
    const none = badges(badgeFacts({ days: new Set(), stacks: [], results: [], wallet: undefined }));
    expect(none).toHaveLength(9);
    expect(none.some((b) => b.earned)).toBe(false);
    expect(none.find((b) => b.id === 'streak3')!.progress).toBe('0 von 3');

    const stacks = stackInsights(
      [stack('a', Array.from({ length: 12 }, (_, i) => String(i)))],
      [progress('a', 'Lena', { cards: Object.fromEntries(Array.from({ length: 11 }, (_, i) => [String(i), { box: 5, due: NOW + DAY }])), days: [day(0)] })],
      'Lena',
      NOW,
    );
    let wallet = emptyWallet('lena', 'Lena', 0);
    wallet = { ...wallet, best: { 'memo:1': 300, 'memo:2': 500, 'rennen:1': 90, piste: 1200, 'kugel:level': 0 } };
    wallet = addTally(wallet, 'phone', { 'bombe:spiele': 10, 'bombe:siege': 4 }, 1);
    const facts = badgeFacts({
      days: new Set([day(4), day(3), day(2), day(0)]),
      stacks,
      results: [{ share: 0.85 }, { share: 0.4 }] as never,
      wallet,
    });
    expect(facts).toEqual({ streak: 3, mastered: 11, bestResult: 0.85, results: 2, records: 3, games: 10, wins: 4 });
    const earned = badges(facts).filter((b) => b.earned).map((b) => b.id);
    expect(earned).toEqual(['streak3', 'cards10', 'test80', 'records', 'games']);
    expect(badges(facts).find((b) => b.id === 'wins')!.progress).toBe('4 von 5');
  });
});
