import type { Rng } from './logic.ts';
import type { SoloLevel } from './types.ts';

/*
 * Polar-Curling without a screen: the sheet, how a stone glides, curls and is swept, how stones knock
 * each other away, who scores an end, and how the penguins choose their shot. See curling.test.ts.
 *
 * Lengths are metres on a shortened sheet: x runs across (0 is the centre line, positive to the right),
 * y down the ice – 0 is where a stone is let go, the house lies around `SHEET.tee`.
 */

/** 0 = the player, 1 = the penguins. */
export type Team = 0 | 1;

export const SHEET = {
  /** The side lines are this far from the centre line. */
  half: 2.4,
  /** The hog line: a thrown stone has to cross it completely. */
  hog: 13.6,
  /** The middle of the house. */
  tee: 20,
  /** The back line – behind it a stone is gone. */
  back: 21.8,
} as const;

/** The rings of the house, from the button outwards. */
export const RINGS = [0.22, 0.6, 1.2, 1.8] as const;
export const HOUSE_R = RINGS[3];
export const STONE_R = 0.25;

/** How long a game is: fewer ends and stones for the younger ones. */
export const FORMAT: Record<SoloLevel, { ends: number; stones: number }> = {
  1: { ends: 2, stones: 3 },
  2: { ends: 3, stones: 4 },
};

/** The fixed step of the physics, in seconds. */
export const STEP = 1 / 120;
/** How much the ice brakes (m/s²). */
const FRICTION = 0.85;
/** Sweeping takes away this share of the braking … */
const SWEEP_GLIDE = 0.22;
/** … and this share of the curl: a swept stone runs further and straighter. */
const SWEEP_STRAIGHT = 0.65;
/** How strongly a turning stone bends its way; the slower it is, the more. */
const CURL = 0.105;
const CURL_SOFT = 0.55;
/** How much speed a stone keeps along the line of a hit. */
const BOUNCE = 0.9;

export interface Stone {
  id: number;
  team: Team;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** −1 curls to the left, 1 to the right, 0 runs straight. */
  spin: number;
  /** Still on the ice. */
  inPlay: boolean;
}

export interface Shot {
  /** Where a straight stone would cross the tee line (x in metres). */
  aim: number;
  /** 0–1: the first two thirds are for placing a stone, the rest is for knocking others away. */
  power: number;
  spin: -1 | 0 | 1;
}

export type StepEvent =
  | { kind: 'hit'; a: number; b: number; force: number; x: number; y: number }
  | { kind: 'out'; id: number; team: Team; why: 'seite' | 'hinten'; x: number; y: number; vx: number; vy: number };

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/** Up to here the power places a stone, above it throws hard. */
export const DRAW_POWER = 0.7;
const SPEED = { min: 4.7, draw: 6.3, max: 9.6 };
export const AIM_MAX = 2.2;

/** The speed of a stone when it is let go. */
export function speedOf(power: number): number {
  const p = clamp(power, 0, 1);
  return p <= DRAW_POWER ? SPEED.min + (p / DRAW_POWER) * (SPEED.draw - SPEED.min) : SPEED.draw + ((p - DRAW_POWER) / (1 - DRAW_POWER)) * (SPEED.max - SPEED.draw);
}

/** The power that lets an unswept, straight stone stop after `distance` metres. */
export function powerFor(distance: number): number {
  const speed = Math.sqrt(2 * FRICTION * Math.max(0, distance));
  if (speed <= SPEED.draw) return clamp(((speed - SPEED.min) / (SPEED.draw - SPEED.min)) * DRAW_POWER, 0, DRAW_POWER);
  return clamp(DRAW_POWER + ((speed - SPEED.draw) / (SPEED.max - SPEED.draw)) * (1 - DRAW_POWER), DRAW_POWER, 1);
}

/** A stone at the moment it is let go. */
export function launch(shot: Shot, team: Team, id: number): Stone {
  const aim = clamp(shot.aim, -AIM_MAX, AIM_MAX);
  const length = Math.hypot(aim, SHEET.tee);
  const speed = speedOf(shot.power);
  return { id, team, x: 0, y: 0, vx: (aim / length) * speed, vy: (SHEET.tee / length) * speed, spin: shot.spin, inPlay: true };
}

/**
 * Moves all stones on by `dt` seconds. Only the stone `thrown` feels the brooms (`sweep` 0–1).
 * Hits and stones leaving the ice are added to `events`. Returns whether anything still moves.
 */
export function step(stones: Stone[], dt: number, sweep = 0, thrown = -1, events?: StepEvent[]): boolean {
  let moving = false;
  for (const s of stones) {
    if (!s.inPlay) continue;
    const v = Math.hypot(s.vx, s.vy);
    if (v === 0) continue;
    const swept = s.id === thrown ? clamp(sweep, 0, 1) : 0;
    const drop = FRICTION * (1 - SWEEP_GLIDE * swept) * dt;
    if (v <= drop) {
      s.vx = 0;
      s.vy = 0;
      s.spin = 0;
      continue;
    }
    let ux = s.vx / v;
    let uy = s.vy / v;
    if (s.spin !== 0) {
      // The stone turns its way a little; the slower it gets, the more.
      const turn = (s.spin * CURL * (1 - SWEEP_STRAIGHT * swept) * dt) / (v + CURL_SOFT);
      const cos = Math.cos(turn);
      const sin = Math.sin(turn);
      [ux, uy] = [ux * cos + uy * sin, uy * cos - ux * sin];
    }
    const next = v - drop;
    s.vx = ux * next;
    s.vy = uy * next;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    moving = true;
  }

  // Stones that touch push each other apart and swap their speed along the line between them.
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i]!;
    if (!a.inPlay) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j]!;
      if (!b.inPlay) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distance = Math.hypot(dx, dy);
      if (distance >= STONE_R * 2 || distance === 0) continue;
      const nx = dx / distance;
      const ny = dy / distance;
      const overlap = STONE_R * 2 - distance;
      a.x -= (nx * overlap) / 2;
      a.y -= (ny * overlap) / 2;
      b.x += (nx * overlap) / 2;
      b.y += (ny * overlap) / 2;
      const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (closing <= 0) continue;
      const push = ((1 + BOUNCE) / 2) * closing;
      a.vx -= push * nx;
      a.vy -= push * ny;
      b.vx += push * nx;
      b.vy += push * ny;
      // A hit takes the turn out of both stones.
      a.spin *= 0.35;
      b.spin *= 0.35;
      moving = true;
      events?.push({ kind: 'hit', a: a.id, b: b.id, force: closing, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    }
  }

  for (const s of stones) {
    if (!s.inPlay) continue;
    const side = Math.abs(s.x) + STONE_R > SHEET.half;
    const behind = s.y - STONE_R > SHEET.back || s.y < -3;
    if (!side && !behind) continue;
    s.inPlay = false;
    events?.push({ kind: 'out', id: s.id, team: s.team, why: side ? 'seite' : 'hinten', x: s.x, y: s.y, vx: s.vx, vy: s.vy });
    s.vx = 0;
    s.vy = 0;
  }
  return moving;
}

/** A thrown stone that touched nothing has to lie completely behind the hog line – or it is taken off. */
export function tooShort(stone: Stone, touched: boolean): boolean {
  return stone.inPlay && !touched && stone.y - STONE_R < SHEET.hog;
}

export function distanceToTee(stone: { x: number; y: number }): number {
  return Math.hypot(stone.x, stone.y - SHEET.tee);
}

/** A stone counts as soon as it touches the outer ring. */
export function inHouse(stone: Stone): boolean {
  return stone.inPlay && distanceToTee(stone) <= HOUSE_R + STONE_R;
}

/** The innermost ring a stone touches: 0 = the button … 3 = the outer ring, −1 = outside the house. */
export function ringOf(stone: Stone): number {
  if (!stone.inPlay) return -1;
  const distance = distanceToTee(stone);
  return RINGS.findIndex((radius) => distance <= radius + STONE_R);
}

export interface EndScore {
  /** Who scores – nobody when the house is empty. */
  team: Team | null;
  points: number;
  /** The stones that count, the closest first. */
  counting: number[];
}

/** An end is scored: the team with the closest stone gets a point for each stone closer than the best of the others. */
export function scoreEnd(stones: Stone[]): EndScore {
  const lying = stones.filter(inHouse).sort((a, b) => distanceToTee(a) - distanceToTee(b));
  const first = lying[0];
  if (!first) return { team: null, points: 0, counting: [] };
  const counting: number[] = [];
  for (const stone of lying) {
    if (stone.team !== first.team) break;
    counting.push(stone.id);
  }
  return { team: first.team, points: counting.length, counting };
}

export interface Outcome {
  stones: Stone[];
  thrown: Stone;
  /** The thrown stone touched another one. */
  touched: boolean;
  /** Taken off because it did not reach the hog line. */
  short: boolean;
}

/** Plays a whole shot to the end, without drawing anything: for the penguins' thinking and the tests. */
export function simulate(stones: Stone[], shot: Shot, team: Team, { dt = STEP, sweep = 0 }: { dt?: number; sweep?: number } = {}): Outcome {
  const copy = stones.map((s) => ({ ...s }));
  const thrown = launch(shot, team, copy.reduce((max, s) => Math.max(max, s.id), -1) + 1);
  copy.push(thrown);
  const events: StepEvent[] = [];
  let touched = false;
  for (let t = 0; t < 40; t += dt) {
    events.length = 0;
    const moving = step(copy, dt, sweep, thrown.id, events);
    if (!touched) touched = events.some((e) => e.kind === 'hit' && (e.a === thrown.id || e.b === thrown.id));
    if (!moving) break;
  }
  const short = tooShort(thrown, touched);
  if (short) thrown.inPlay = false;
  return { stones: copy, thrown, touched, short };
}

/** The way of a stone alone on the ice: points every tenth of a second (x, y, x, y …) and where it comes to rest. */
export function previewPath(shot: Shot, sweep = 0): { points: number[]; stop: [number, number] } {
  return glide(launch(shot, 0, 0), sweep);
}

/** Where a gliding stone comes to rest if nothing is in its way. */
export function glide(stone: Stone, sweep = 0): { points: number[]; stop: [number, number] } {
  const lone = [{ ...stone, id: 0 }];
  const points: number[] = [lone[0]!.x, lone[0]!.y];
  for (let n = 1; n < 6000; n++) {
    const moving = step(lone, STEP, sweep, 0);
    if (n % 12 === 0 || !moving) points.push(lone[0]!.x, lone[0]!.y);
    if (!moving || !lone[0]!.inPlay) break;
  }
  return { points, stop: [lone[0]!.x, lone[0]!.y] };
}

/** How good the ice looks for a team – what the penguins compare their shots by. */
function evaluate(stones: Stone[], team: Team): number {
  const end = scoreEnd(stones);
  let value = end.team === null ? 0 : (end.team === team ? 1 : -1) * end.points * 10;
  let closest = HOUSE_R + STONE_R + 1;
  for (const stone of stones) {
    if (!inHouse(stone)) continue;
    value += stone.team === team ? 0.6 : -0.6;
    if (stone.team === team) closest = Math.min(closest, distanceToTee(stone));
  }
  return value - closest * 0.8;
}

const DRAWS = [0.26, 0.32, 0.37, 0.41, 0.45, 0.49, 0.53, 0.57, 0.62];
const HITS = [0.8, 0.95];

/** How well a team plays: how often it does not look at the ice at all, and how much its aim and its power shake. */
export interface Skill {
  blind: number;
  aim: number;
  power: number;
  /** Does it also throw hard to knock stones away? */
  hits: boolean;
}

/** The penguins: clumsy for the younger ones, quite good for the older ones. */
export const PENGUINS: Record<SoloLevel, Skill> = {
  1: { blind: 0.5, aim: 0.75, power: 0.12, hits: false },
  2: { blind: 0.25, aim: 0.36, power: 0.05, hits: true },
};

/**
 * The shot of the penguins: they try out many, keep the best – and then their flipper shakes a little.
 * Now and then they just slide a stone towards the house without looking.
 */
export function chooseShot(stones: Stone[], team: Team, level: SoloLevel, rng: Rng = Math.random, skill: Skill = PENGUINS[level]): Shot {
  const spins: Shot['spin'][] = level === 1 ? [0] : [-1, 1];
  const blind = rng() < skill.blind;
  const ice = blind ? [] : stones.filter((s) => s.inPlay);
  let best: Shot = { aim: 0, power: 0.49, spin: spins[0]! };
  let bestValue = -Infinity;
  for (const spin of spins) {
    for (let a = -7; a <= 7; a++) {
      for (const power of ice.length > 0 && skill.hits ? [...DRAWS, ...HITS] : DRAWS) {
        const shot: Shot = { aim: a * 0.3, power, spin };
        const value = evaluate(simulate(ice, shot, team, { dt: 1 / 60 }).stones, team) + rng() * 0.05;
        if (value > bestValue) {
          bestValue = value;
          best = shot;
        }
      }
    }
  }
  return {
    aim: clamp(best.aim + (rng() + rng() - 1) * skill.aim, -AIM_MAX, AIM_MAX),
    power: clamp(best.power + (rng() + rng() - 1) * skill.power, 0.05, 1),
    spin: best.spin,
  };
}

/** Who throws first in the next end: the team that scored (the others then have the last stone). */
export function nextFirst(first: Team, scored: Team | null): Team {
  return scored ?? first;
}

/** Points for a stone the player brings to rest in the house, by the ring it touches. */
export const RING_POINTS = [50, 30, 20, 10] as const;
/** Points for every stone of the penguins the player knocks off the ice. */
export const TAKEOUT_POINTS = 25;

/** The score of a game for the records: the points of the ends count most, good stones and take-outs come on top. */
export function matchScore(own: number, other: number, bonus: number): number {
  return own * 100 + bonus + (own > other ? 200 : own === other ? 50 : 0);
}

/** Three stars for a clear win, two for a win, one for a draw. */
export function matchStars(own: number, other: number): number {
  return own - other >= 2 ? 3 : own > other ? 2 : own === other ? 1 : 0;
}
