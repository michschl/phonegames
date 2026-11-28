import { describe, expect, it } from 'vitest';
import {
  chooseShot,
  distanceToTee,
  FORMAT,
  glide,
  HOUSE_R,
  inHouse,
  launch,
  matchScore,
  matchStars,
  nextFirst,
  powerFor,
  previewPath,
  ringOf,
  scoreEnd,
  SHEET,
  simulate,
  speedOf,
  step,
  STEP,
  STONE_R,
  tooShort,
  type Skill,
  type StepEvent,
  type Stone,
  type Team,
} from './curling.ts';
import { seeded } from './logic.ts';

const stone = (id: number, team: Team, x: number, y: number): Stone => ({ id, team, x, y, vx: 0, vy: 0, spin: 0, inPlay: true });
const PERFECT: Skill = { blind: 0, aim: 0, power: 0, hits: true };

describe('Polar-Curling: der Stein auf dem Eis', () => {
  it('gleitet je nach Kraft bis vor das Haus, ins Haus oder hindurch', () => {
    const tee = simulate([], { aim: 0, power: powerFor(SHEET.tee), spin: 0 }, 0);
    expect(tee.thrown.inPlay).toBe(true);
    expect(distanceToTee(tee.thrown)).toBeLessThan(0.15);
    expect(ringOf(tee.thrown)).toBe(0);

    // Too little: the stone does not reach the hog line and is taken off.
    const weak = simulate([], { aim: 0, power: 0, spin: 0 }, 0);
    expect(weak.short).toBe(true);
    expect(weak.thrown.inPlay).toBe(false);

    // Too much: through the house and over the back line.
    const hard = simulate([], { aim: 0, power: 1, spin: 0 }, 0);
    expect(hard.thrown.inPlay).toBe(false);
    expect(hard.short).toBe(false);

    // More power is always more speed, and the power for a distance fits the speed.
    for (let p = 0.05; p <= 1; p += 0.05) expect(speedOf(p)).toBeGreaterThan(speedOf(p - 0.05));
    for (const distance of [15, 18, 20, 21.5]) {
      expect(previewPath({ aim: 0, power: powerFor(distance), spin: 0 }).stop[1]).toBeCloseTo(distance, 0);
    }
  });

  it('zielt dorthin, wo die Linie die Mitte des Hauses kreuzt', () => {
    const { stop } = previewPath({ aim: 1.2, power: powerFor(SHEET.tee), spin: 0 });
    expect(stop[0]).toBeGreaterThan(1.05);
    expect(stop[0]).toBeLessThan(1.3);
  });

  it('läuft mit Dreh eine Kurve – nach links oder rechts, gleich weit', () => {
    const power = powerFor(SHEET.tee);
    const right = previewPath({ aim: 0, power, spin: 1 });
    const left = previewPath({ aim: 0, power, spin: -1 });
    expect(right.stop[0]).toBeGreaterThan(0.7);
    expect(right.stop[0]).toBeLessThan(1.5);
    expect(left.stop[0]).toBeCloseTo(-right.stop[0], 5);
    expect(left.stop[1]).toBeCloseTo(right.stop[1], 5);
    // The bend comes late: half way down the ice the stone is still almost on its line.
    const half = right.points.findIndex((value, i) => i % 2 === 1 && value > SHEET.tee / 2);
    expect(Math.abs(right.points[half - 1]!)).toBeLessThan(0.25);
  });

  it('kommt mit Wischen weiter und läuft gerader', () => {
    const shot = { aim: 0, power: powerFor(16), spin: 1 } as const;
    const calm = previewPath(shot);
    const swept = previewPath(shot, 1);
    expect(swept.stop[1] - calm.stop[1]).toBeGreaterThan(2.5);
    expect(swept.stop[1] - calm.stop[1]).toBeLessThan(6);
    expect(Math.abs(swept.stop[0])).toBeLessThan(Math.abs(calm.stop[0]) * 0.7);
    // Sweeping only for the last metres helps a little.
    const late = launch(shot, 0, 0);
    const stones = [late];
    while (late.y < 13) step(stones, STEP, 0, 0);
    expect(glide(late, 1).stop[1]).toBeGreaterThan(glide(late, 0).stop[1] + 0.3);
    expect(glide(late, 1).stop[1]).toBeLessThan(swept.stop[1]);
  });

  it('stösst einen getroffenen Stein weg und bleibt selbst fast liegen', () => {
    const target = stone(0, 1, 0, SHEET.tee);
    const events: StepEvent[] = [];
    const stones = [target, launch({ aim: 0, power: 0.85, spin: 0 }, 0, 1)];
    let touched = false;
    for (let n = 0; n < 5000 && step(stones, STEP, 0, 1, events); n++) touched ||= events.some((e) => e.kind === 'hit');
    expect(touched).toBe(true);
    const hit = events.find((e) => e.kind === 'hit')!;
    expect(hit.kind === 'hit' && hit.force).toBeGreaterThan(3);
    // The stone of the penguins flies out at the back, mine stays in the house.
    expect(events.some((e) => e.kind === 'out' && e.id === 0 && e.why === 'hinten')).toBe(true);
    expect(target.inPlay).toBe(false);
    expect(inHouse(stones[1]!)).toBe(true);
    expect(scoreEnd(stones)).toEqual({ team: 0, points: 1, counting: [1] });
  });

  it('gibt beim schrägen Treffer beiden Steinen Schwung und verliert dabei keine Steine', () => {
    const outcome = simulate([stone(0, 1, 0.3, SHEET.tee - 1)], { aim: 0, power: 0.62, spin: 0 }, 0);
    expect(outcome.touched).toBe(true);
    const [target, thrown] = outcome.stones as [Stone, Stone];
    expect(target.x).toBeGreaterThan(0.4);
    expect(thrown.x).toBeLessThan(-0.05);
    // Stones never lie in each other.
    expect(Math.hypot(target.x - thrown.x, target.y - thrown.y)).toBeGreaterThanOrEqual(STONE_R * 2 - 1e-6);
  });

  it('nimmt Steine vom Eis, die die Seitenlinie berühren oder zu kurz sind', () => {
    const wide = simulate([], { aim: 2.2, power: 0.62, spin: 1 }, 0);
    expect(wide.thrown.inPlay).toBe(false);
    expect(tooShort(stone(0, 0, 0, SHEET.hog + STONE_R - 0.05), false)).toBe(true);
    expect(tooShort(stone(0, 0, 0, SHEET.hog + STONE_R + 0.05), false)).toBe(false);
    // A stone that hit another one may stay where it is.
    expect(tooShort(stone(0, 0, 0, SHEET.hog - 1), true)).toBe(false);
  });
});

describe('Polar-Curling: Wertung', () => {
  it('zählt die Steine, die näher an der Mitte liegen als der beste der anderen', () => {
    expect(scoreEnd([])).toEqual({ team: null, points: 0, counting: [] });
    // Outside the house nothing counts – a stone that just touches the outer ring does.
    expect(scoreEnd([stone(0, 0, 0, SHEET.tee - HOUSE_R - STONE_R - 0.05)]).team).toBeNull();
    expect(scoreEnd([stone(0, 1, 0, SHEET.tee - HOUSE_R - STONE_R + 0.05)])).toEqual({ team: 1, points: 1, counting: [0] });

    const stones = [stone(0, 0, 0.2, SHEET.tee), stone(1, 0, -0.6, SHEET.tee + 0.3), stone(2, 1, 1, SHEET.tee - 0.4), stone(3, 0, 1.5, SHEET.tee + 0.6), stone(4, 1, 0, SHEET.tee - 5)];
    expect(scoreEnd(stones)).toEqual({ team: 0, points: 2, counting: [0, 1] });
    // Their stone moves to the button: now they score one.
    stones[2]!.x = 0;
    stones[2]!.y = SHEET.tee;
    expect(scoreEnd(stones)).toEqual({ team: 1, points: 1, counting: [2] });
    // A stone taken off the ice does not count.
    stones[2]!.inPlay = false;
    expect(scoreEnd(stones)).toEqual({ team: 0, points: 3, counting: [0, 1, 3] });
  });

  it('kennt die Ringe', () => {
    expect(ringOf(stone(0, 0, 0, SHEET.tee + 0.4))).toBe(0);
    expect(ringOf(stone(0, 0, 0.7, SHEET.tee))).toBe(1);
    expect(ringOf(stone(0, 0, 0, SHEET.tee - 1.3))).toBe(2);
    expect(ringOf(stone(0, 0, 1.9, SHEET.tee))).toBe(3);
    expect(ringOf(stone(0, 0, 2.2, SHEET.tee))).toBe(-1);
  });

  it('rechnet Punkte und Sterne des Spiels', () => {
    expect(matchScore(3, 1, 80)).toBe(580);
    expect(matchScore(2, 2, 40)).toBe(290);
    expect(matchScore(0, 3, 10)).toBe(10);
    expect([matchStars(4, 1), matchStars(2, 1), matchStars(1, 1), matchStars(0, 2)]).toEqual([3, 2, 1, 0]);
    // Who scored throws first in the next end; after an empty house the order stays.
    expect(nextFirst(1, 0)).toBe(0);
    expect(nextFirst(1, null)).toBe(1);
  });
});

describe('Polar-Curling: die Pinguine', () => {
  it('legen einen Stein ins leere Haus', () => {
    const shot = chooseShot([], 1, 2, seeded(3), PERFECT);
    const outcome = simulate([], shot, 1);
    expect(inHouse(outcome.thrown)).toBe(true);
    expect(distanceToTee(outcome.thrown)).toBeLessThan(0.8);
  });

  it('holen sich den Punkt zurück, wenn mein Stein in der Mitte liegt', () => {
    const ice = [stone(0, 0, 0, SHEET.tee)];
    for (const level of [1, 2] as const) {
      const shot = chooseShot(ice, 1, level, seeded(5), PERFECT);
      expect(scoreEnd(simulate(ice, shot, 1).stones).team).toBe(1);
    }
  });

  it('werfen für die Jüngeren ohne Dreh und zittern stärker', () => {
    const spread = { 1: 0, 2: 0 };
    for (let seed = 1; seed <= 40; seed++) {
      for (const level of [1, 2] as const) {
        const shot = chooseShot([], 1, level, seeded(seed));
        expect(shot.spin === 0).toBe(level === 1);
        expect(shot.power).toBeGreaterThan(0);
        expect(shot.power).toBeLessThanOrEqual(1);
        const { thrown } = simulate([], shot, 1);
        spread[level] += (thrown.inPlay ? Math.min(3, distanceToTee(thrown)) : 3) / 40;
      }
    }
    // Clumsy, but not hopeless – and clearly worse than the penguins of the older ones.
    expect(spread[1]).toBeGreaterThan(0.6);
    expect(spread[1]).toBeLessThan(1.8);
    expect(spread[2]).toBeLessThan(spread[1] * 0.8);
  });

  it('spielen ganze Partien zu Ende', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const rng = seeded(seed);
      let first: Team = 1;
      const total = [0, 0];
      for (let end = 0; end < FORMAT[1].ends; end++) {
        let stones: Stone[] = [];
        for (let n = 0; n < FORMAT[1].stones * 2; n++) {
          const team = ((first + n) % 2) as Team;
          stones = simulate(stones, chooseShot(stones, team, 1, rng), team).stones;
          for (const s of stones.filter((x) => x.inPlay)) {
            expect(Math.abs(s.x) + STONE_R).toBeLessThanOrEqual(SHEET.half + 1e-9);
            expect(s.y - STONE_R).toBeLessThanOrEqual(SHEET.back + 1e-9);
            expect(Math.hypot(s.vx, s.vy)).toBe(0);
          }
        }
        expect(stones).toHaveLength(FORMAT[1].stones * 2);
        const score = scoreEnd(stones);
        expect(score.points).toBeLessThanOrEqual(FORMAT[1].stones);
        if (score.team !== null) total[score.team]! += score.points;
        first = nextFirst(first, score.team);
      }
      expect(total[0]! + total[1]!).toBeLessThanOrEqual(FORMAT[1].ends * FORMAT[1].stones);
    }
  });
});
