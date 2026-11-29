import { activityOn, balance, earnedSince, tallyOf } from '../../../shared/coins.ts';
import type { CoinWallet, DayActivity, DocAttempt, LearnProgress, LearnStack, LearnTopic, TaskDocument } from '../../../shared/types.ts';
import { BOXES, kastenStatus, localDay } from './learn.ts';
import { normalize } from './util.ts';

/*
 * What the family overview in the settings shows about one person: what they did day by day, where they
 * stand with every stack, the results of their tests and what they achieved. Everything is read from data
 * the app keeps anyway (Kartenkasten, wallet, results) – pure functions, see insights.test.ts.
 */

const DAY = 24 * 60 * 60 * 1000;
const WEEKDAYS = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

const sameName = (a: string, b: string) => normalize(a) === normalize(b);

function noon(now: number): number {
  const date = new Date(now);
  date.setHours(12, 0, 0, 0);
  return date.getTime();
}

const dateOf = (day: string): Date => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!, 12);
};

/** «Mo, 23. Nov.» */
export function dayLabel(day: string): string {
  return dateOf(day).toLocaleDateString('de-CH', { weekday: 'short', day: 'numeric', month: 'short' });
}

export interface ActivityRow {
  day: string;
  /** «Mo» */
  weekday: string;
  today: boolean;
  activity: DayActivity;
  /** The person learned cards that day (also known from the Kartenkasten of older versions). */
  learned: boolean;
}

/** All days on which the person learned cards (any stack). */
export function learningDays(progress: Iterable<LearnProgress>, name: string): Set<string> {
  const days = new Set<string>();
  for (const entry of progress) {
    if (entry.deleted || !sameName(entry.player, name)) continue;
    for (const day of entry.days ?? []) days.add(day);
  }
  return days;
}

/** The last `count` days up to today, oldest first, with what the person did on each. */
export function activityRows(wallet: Pick<CoinWallet, 'activity'> | undefined, learned: Set<string>, count = 14, now = Date.now()): ActivityRow[] {
  const today = localDay(now);
  return Array.from({ length: count }, (_, i) => {
    // Stepping at noon, so a change to or from summer time does not skip a day.
    const day = localDay(noon(now) - (count - 1 - i) * DAY);
    const activity = activityOn(wallet, day);
    return { day, weekday: WEEKDAYS[dateOf(day).getDay()]!, today: day === today, activity, learned: learned.has(day) || activity.cards > 0 };
  });
}

/** Did anything at all that day. */
export function isActive(row: ActivityRow): boolean {
  const a = row.activity;
  return row.learned || a.docs + a.solo + a.arena + a.games > 0;
}

export function sumActivity(rows: ActivityRow[]): DayActivity & { days: number } {
  const total = { cards: 0, known: 0, docs: 0, points: 0, maxPoints: 0, solo: 0, arena: 0, games: 0, days: 0 };
  for (const row of rows) {
    for (const key of ['cards', 'known', 'docs', 'points', 'maxPoints', 'solo', 'arena', 'games'] as const) total[key] += row.activity[key];
    if (isActive(row)) total.days += 1;
  }
  return total;
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('de-CH')} ${n === 1 ? one : many}`;

/** What happened on a day, in words: «24 Karten (20 gewusst) · 1 Aufgabenblatt (12 von 15 Punkten) · 3 Runden allein». */
export function describeDay(row: ActivityRow): string[] {
  const a = row.activity;
  const parts: string[] = [];
  if (a.cards > 0) parts.push(`${plural(a.cards, 'Karte', 'Karten')} (${a.known} gewusst)`);
  else if (row.learned) parts.push('Karten gelernt');
  if (a.docs > 0) parts.push(`${plural(a.docs, 'Aufgabenblatt', 'Aufgabenblätter')}${a.maxPoints > 0 ? ` (${a.points} von ${a.maxPoints} Punkten)` : ''}`);
  if (a.solo > 0) parts.push(`${plural(a.solo, 'Runde', 'Runden')} allein`);
  if (a.arena > 0) parts.push(`${plural(a.arena, 'Runde', 'Runden')} in der Arena`);
  if (a.games > 0) parts.push(`${plural(a.games, 'Spiel', 'Spiele')} zusammen`);
  return parts;
}

/** The longest run of days in a row within the days known (about two months back). */
export function longestStreak(days: Set<string>): number {
  let best = 0;
  for (const day of days) {
    // Only count from the first day of a run.
    if (days.has(localDay(dateOf(day).getTime() - DAY))) continue;
    let length = 1;
    let cursor = dateOf(day).getTime() + DAY;
    while (days.has(localDay(cursor))) {
      length += 1;
      cursor += DAY;
    }
    best = Math.max(best, length);
  }
  return best;
}

/* ----------------------------------------------------------------- stacks */

export interface StackInsight {
  stack: LearnStack;
  total: number;
  /** Cards never asked yet. */
  fresh: number;
  /** Cards per box, index 0 = box 1. */
  boxes: number[];
  /** Cards in the two last boxes – they sit. */
  safe: number;
  /** Cards to repeat now. */
  due: number;
  /** The share of the way to the last box (0–1). */
  share: number;
  /** The last day the person learned this stack, or null. */
  lastDay: string | null;
}

/** Where a person stands with every stack they learn – the one learned last first. */
export function stackInsights(stacks: Iterable<LearnStack>, progress: Iterable<LearnProgress>, name: string, now = Date.now()): StackInsight[] {
  const byStack = new Map<string, LearnProgress>();
  for (const entry of progress) {
    if (!entry.deleted && !entry.removed && sameName(entry.player, name)) byStack.set(entry.stackId, entry);
  }
  const list: StackInsight[] = [];
  for (const stack of stacks) {
    const entry = byStack.get(stack.id);
    if (stack.deleted || !entry || stack.cards.length === 0) continue;
    const boxes = new Array<number>(BOXES).fill(0);
    let fresh = 0;
    let points = 0;
    for (const card of stack.cards) {
      const box = entry.cards[card.id]?.box;
      if (!box) fresh += 1;
      else {
        const clamped = Math.min(BOXES, Math.max(1, box));
        boxes[clamped - 1]! += 1;
        points += clamped / BOXES;
      }
    }
    // Added in «Wer lernt?» but never learned: nothing to show yet.
    if (fresh === stack.cards.length && (entry.days?.length ?? 0) === 0) continue;
    list.push({
      stack,
      total: stack.cards.length,
      fresh,
      boxes,
      safe: boxes[BOXES - 1]! + boxes[BOXES - 2]!,
      due: kastenStatus(stack, entry, now).due,
      share: points / stack.cards.length,
      lastDay: [...(entry.days ?? [])].sort().at(-1) ?? null,
    });
  }
  return list.sort((a, b) => (b.lastDay ?? '').localeCompare(a.lastDay ?? '') || a.stack.title.localeCompare(b.stack.title, 'de-CH'));
}

/* ---------------------------------------------------------------- results */

export interface DocResult {
  id: string;
  docId: string;
  topicId: string;
  /** «Die Römer» */
  topic: string;
  kind: TaskDocument['kind'];
  title: string;
  at: number;
  mode: DocAttempt['mode'];
  points: number;
  max: number;
  /** 0–1 */
  share: number;
}

/** The results of a person in tests, task sheets and practice exams – the newest first. */
export function docResults(docs: Iterable<TaskDocument>, topics: Record<string, LearnTopic | undefined>, name: string): DocResult[] {
  const list: DocResult[] = [];
  for (const doc of docs) {
    const topic = topics[doc.topicId];
    if (doc.status !== 'ready' || !topic || topic.deleted) continue;
    const max = doc.tasks.reduce((sum, task) => sum + task.points, 0);
    for (const attempt of doc.attempts) {
      if (!attempt.learner || !sameName(attempt.learner, name)) continue;
      const points = Object.values(attempt.scores).reduce((sum, value) => sum + value, 0);
      list.push({ id: attempt.id, docId: doc.id, topicId: doc.topicId, topic: topic.title, kind: doc.kind, title: doc.title, at: attempt.at, mode: attempt.mode, points, max, share: max > 0 ? Math.min(1, points / max) : 0 });
    }
  }
  return list.sort((a, b) => b.at - a.at);
}

/* --------------------------------------------------------- games together */

export interface TogetherRow {
  gameId: string;
  games: number;
  wins: number;
  points: number;
}

/** The games played together a person has totals for – the most played first. */
export function togetherRows(wallet: Pick<CoinWallet, 'tally'> | undefined): TogetherRow[] {
  const ids = new Set<string>();
  for (const key of Object.keys(wallet?.tally ?? {})) {
    if (key.endsWith(':spiele')) ids.add(key.slice(0, -':spiele'.length));
  }
  return [...ids]
    .map((gameId) => ({ gameId, games: tallyOf(wallet, `${gameId}:spiele`), wins: tallyOf(wallet, `${gameId}:siege`), points: tallyOf(wallet, `${gameId}:punkte`) }))
    .filter((row) => row.games > 0)
    .sort((a, b) => b.games - a.games || b.wins - a.wins || a.gameId.localeCompare(b.gameId));
}

/* ------------------------------------------------------------------ coins */

export interface CoinStatus {
  balance: number;
  /** Earned by learning today. */
  today: number;
  /** The limit per day that holds for the person (0 = none). */
  dailyMax: number;
  /** Earned by learning and given, ever (all devices). */
  earned: number;
  spent: number;
}

export function coinStatus(wallet: CoinWallet | undefined, dailyMax: number, now = Date.now()): CoinStatus {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const sum = (values: Record<string, number> | undefined) => Object.values(values ?? {}).reduce((a, b) => a + b, 0);
  return { balance: balance(wallet), today: earnedSince(wallet, start.getTime()), dailyMax, earned: sum(wallet?.earned), spent: sum(wallet?.spent) };
}

/* ----------------------------------------------------------- achievements */

export interface Badge {
  id: string;
  emoji: string;
  title: string;
  /** What it is for. */
  text: string;
  earned: boolean;
  /** How far the person is: «4 von 7». */
  progress: string;
}

export interface BadgeFacts {
  /** The longest run of learning days. */
  streak: number;
  /** Cards in the last box, over all stacks. */
  mastered: number;
  /** Best share of points in a test (0–1), and how many were solved. */
  bestResult: number;
  results: number;
  /** Games with a record (alone or arena). */
  records: number;
  /** Games played together, and wins. */
  games: number;
  wins: number;
}

const step = (value: number, goal: number) => `${Math.min(value, goal).toLocaleString('de-CH')} von ${goal.toLocaleString('de-CH')}`;

/** What a person achieved – earned ones first is up to the page; the order here is fixed. */
export function badges(f: BadgeFacts): Badge[] {
  return [
    { id: 'streak3', emoji: '🔥', title: 'Dranbleiber', text: '3 Tage in Folge gelernt', earned: f.streak >= 3, progress: step(f.streak, 3) },
    { id: 'streak7', emoji: '🚀', title: 'Wochenheld', text: '7 Tage in Folge gelernt', earned: f.streak >= 7, progress: step(f.streak, 7) },
    { id: 'cards10', emoji: '🧠', title: 'Sattelfest', text: '10 Karten sitzen (Fach 5)', earned: f.mastered >= 10, progress: step(f.mastered, 10) },
    { id: 'cards50', emoji: '🎓', title: 'Kartenprofi', text: '50 Karten sitzen (Fach 5)', earned: f.mastered >= 50, progress: step(f.mastered, 50) },
    { id: 'test', emoji: '📝', title: 'Testlöser', text: '3 Tests oder Aufgabenblätter gelöst', earned: f.results >= 3, progress: step(f.results, 3) },
    { id: 'test80', emoji: '🎯', title: 'Treffsicher', text: 'Ein Test mit mindestens 80 % der Punkte', earned: f.bestResult >= 0.8, progress: `Bestes Ergebnis: ${Math.round(f.bestResult * 100)} %` },
    { id: 'records', emoji: '🏆', title: 'Rekordjäger', text: 'Rekorde in 3 Spielen', earned: f.records >= 3, progress: step(f.records, 3) },
    { id: 'games', emoji: '🎲', title: 'Spielrunde', text: '10 Spiele zusammen gespielt', earned: f.games >= 10, progress: step(f.games, 10) },
    { id: 'wins', emoji: '🥇', title: 'Siegertyp', text: '5 Siege in gemeinsamen Spielen', earned: f.wins >= 5, progress: step(f.wins, 5) },
  ];
}

/** The facts for the badges, from what the app knows about the person. */
export function badgeFacts(input: {
  days: Set<string>;
  stacks: StackInsight[];
  results: DocResult[];
  wallet: Pick<CoinWallet, 'best' | 'tally'> | undefined;
}): BadgeFacts {
  const together = togetherRows(input.wallet);
  // «memo:1» and «memo:2» are the same game.
  const recordGames = new Set(Object.entries(input.wallet?.best ?? {}).filter(([, score]) => score > 0).map(([key]) => key.split(':')[0]!));
  return {
    streak: longestStreak(input.days),
    mastered: input.stacks.reduce((sum, s) => sum + s.boxes[BOXES - 1]!, 0),
    bestResult: Math.max(0, ...input.results.map((r) => r.share)),
    results: input.results.length,
    records: recordGames.size,
    games: together.reduce((sum, row) => sum + row.games, 0),
    wins: together.reduce((sum, row) => sum + row.wins, 0),
  };
}
