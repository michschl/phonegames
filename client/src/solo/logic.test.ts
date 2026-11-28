import { describe, expect, it } from 'vitest';
import {
  CONCERT,
  concertBeat,
  concertFrogs,
  concertStars,
  firstMelody,
  growMelody,
  makePuzzle,
  melodyPoints,
  memoDeck,
  memoScore,
  memoStars,
  puzzlePoints,
  seeded,
  slideSeconds,
  SORT_SETS,
  sortRound,
  starsFor,
} from './logic.ts';

describe('Memo-Blitz', () => {
  it('lays out pairs and rewards few moves', () => {
    const deck = memoDeck(1, seeded(1));
    expect(deck).toHaveLength(12);
    for (const symbol of deck) expect(deck.filter((x) => x === symbol)).toHaveLength(2);
    expect(memoDeck(2, seeded(2))).toHaveLength(20);
    expect(memoScore(6, 6, 10)).toBe(580);
    expect(memoScore(6, 30, 200)).toBe(60);
    expect(memoStars(6, 8)).toBe(3);
    expect(memoStars(10, 40)).toBe(0);
  });
});

describe('Muster-Meister', () => {
  it('always has the answer among four different options', () => {
    for (const level of [1, 2] as const) {
      for (let seed = 0; seed < 200; seed++) {
        const rng = seeded(seed);
        for (let i = 0; i < 10; i++) {
          const puzzle = makePuzzle(level, i, rng);
          expect(puzzle.options).toHaveLength(4);
          expect(new Set(puzzle.options).size).toBe(4);
          expect(puzzle.options).toContain(puzzle.answer);
          expect(puzzle.items.filter((x) => x === null)).toHaveLength(1);
        }
      }
    }
  });

  it('continues a number row by its rule', () => {
    let found = false;
    for (let seed = 0; seed < 50 && !found; seed++) {
      const puzzle = makePuzzle(1, 8, seeded(seed));
      if (!puzzle.numbers) continue;
      const row = puzzle.items.slice(0, 4).map(Number);
      const step = row[1]! - row[0]!;
      if (row.every((n, i) => i === 0 || n - row[i - 1]! === step)) {
        expect(Number(puzzle.answer)).toBe(row[3]! + step);
        found = true;
      }
    }
    expect(found).toBe(true);
    expect(puzzlePoints(0)).toBe(150);
    expect(puzzlePoints(20)).toBe(100);
  });
});

describe('Sortier-Rutsche', () => {
  it('has as many things for each side, without doubles, and gets faster', () => {
    for (const level of [1, 2] as const) {
      for (const set of SORT_SETS[level]) {
        expect(set.items.filter((i) => i.right)).toHaveLength(10);
        expect(new Set(set.items.map((i) => i.text)).size).toBe(20);
      }
    }
    const round = sortRound(2, seeded(3));
    expect(round.queue).toHaveLength(20);
    expect(slideSeconds(1, 0)).toBeGreaterThan(slideSeconds(1, 10));
    expect(slideSeconds(2, 100)).toBe(1.4);
  });

  it('gives stars for a share of the best result', () => {
    expect([starsFor(1), starsFor(0.7), starsFor(0.4), starsFor(0.1)]).toEqual([3, 2, 1, 0]);
  });
});

describe('Frosch-Konzert', () => {
  it('lets the melody grow note by note, never three times the same frog in a row', () => {
    for (const level of [1, 2] as const) {
      const { frogs, first, goal } = CONCERT[level];
      expect(concertFrogs(level)).toHaveLength(frogs);
      for (let seed = 0; seed < 60; seed++) {
        const rng = seeded(seed);
        let melody = firstMelody(level, rng);
        expect(melody).toHaveLength(first);
        while (melody.length < goal) {
          const longer = growMelody(melody, frogs, rng);
          // What was sung so far stays as it is.
          expect(longer.slice(0, melody.length)).toEqual(melody);
          expect(longer).toHaveLength(melody.length + 1);
          melody = longer;
        }
        for (const [i, frog] of melody.entries()) {
          expect(frog).toBeGreaterThanOrEqual(0);
          expect(frog).toBeLessThan(frogs);
          if (i >= 2) expect(melody[i - 1] === frog && melody[i - 2] === frog).toBe(false);
        }
      }
    }
    // After two notes of one frog, another one has to follow.
    expect(growMelody([3, 1, 1], 2, seeded(1))).toEqual([3, 1, 1, 0]);
  });

  it('gives every frog its own voice, from low to high', () => {
    for (const level of [1, 2] as const) {
      const notes = concertFrogs(level).map((frog) => frog.note);
      expect([...notes].sort((a, b) => a - b)).toEqual(notes);
      expect(new Set(concertFrogs(level).map((frog) => frog.color)).size).toBe(notes.length);
    }
  });

  it('sings faster as the melody grows, counts points and stars', () => {
    for (const level of [1, 2] as const) {
      const { first, slow, fast, goal } = CONCERT[level];
      expect(concertBeat(level, first)).toBe(slow);
      for (let n = first + 1; n <= goal; n++) expect(concertBeat(level, n)).toBeLessThanOrEqual(concertBeat(level, n - 1));
      expect(concertBeat(level, 60)).toBe(fast);
    }
    expect(melodyPoints(6, true)).toBe(90);
    expect(melodyPoints(6, false)).toBe(60);
    expect([4, 5, 7, 9, 12].map((n) => concertStars(1, n))).toEqual([0, 1, 2, 3, 3]);
    expect([5, 6, 9, 12].map((n) => concertStars(2, n))).toEqual([0, 1, 2, 3]);
  });
});
