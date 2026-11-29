import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { buildApp } from '../src/app.ts';
import { openDatabase } from '../src/db.ts';
import { activityOn, addActivity, addTally, balance, cleanWallet, earnedSince, mergeWallet, tallyOf } from '../../shared/coins.ts';
import { LIMITS, type CoinWallet, type FamilyMember, type RewardSettings, type SyncResponse } from '../../shared/types.ts';

const HEADERS = { 'x-requested-with': 'phonegames' };
const T = Date.now() - 60_000;

let app: FastifyInstance;
let cookie: string;

function cookieFrom(res: LightMyRequestResponse): string {
  const c = res.cookies.find((x) => x.name === 'phonegames_session')!;
  return `phonegames_session=${c.value}`;
}

beforeEach(async () => {
  app = await buildApp({ db: openDatabase(':memory:'), rateLimit: false });
  const res = await app.inject({ method: 'POST', url: '/api/auth/register', headers: HEADERS, payload: { name: 'Anna', email: 'anna@example.ch', password: 'geheim123' } });
  cookie = cookieFrom(res);
});

afterEach(async () => {
  await app.close();
});

const wallet = (patch: Partial<CoinWallet> = {}): CoinWallet => ({
  id: 'lea',
  learner: 'Lea',
  earned: {},
  spent: {},
  history: [],
  unlocks: [],
  best: {},
  updatedAt: T,
  deleted: false,
  ...patch,
});

const rewards = (patch: Partial<RewardSettings> = {}): RewardSettings => ({
  enabled: true,
  codeHash: '',
  codeSalt: '',
  perCard: 1,
  perPoint: 1,
  dailyMax: 60,
  pricePerRound: 5,
  arena: true,
  updatedAt: T,
  ...patch,
});

const sync = async (payload: object): Promise<SyncResponse> => {
  const res = await app.inject({
    method: 'POST',
    url: '/api/sync',
    headers: { ...HEADERS, cookie },
    payload: { library: [], groups: [], ...payload },
  });
  expect(res.statusCode).toBe(200);
  return res.json() as SyncResponse;
};

describe('coins of «Belohnungen»', () => {
  it('merges two phones without losing a coin, a purchase or a record', () => {
    const phone = wallet({ earned: { phone: 12 }, spent: { phone: 5 }, unlocks: ['auto:blitz'], best: { 'memo:1': 300 }, history: [{ id: 'a', at: 1, amount: 12, reason: 'Kartenkasten' }] });
    const tablet = wallet({ earned: { phone: 7, tablet: 4 }, spent: {}, best: { 'memo:1': 450, 'rennen:2': 90 }, history: [{ id: 'b', at: 2, amount: 4, reason: 'Aufgaben' }], updatedAt: T + 5 });
    const merged = mergeWallet(phone, tablet);
    expect(balance(merged)).toBe(12 + 4 - 5);
    expect(merged.unlocks).toEqual(['auto:blitz']);
    expect(merged.best).toEqual({ 'memo:1': 450, 'rennen:2': 90 });
    expect(merged.history.map((e) => e.id)).toEqual(['a', 'b']);
    // Merging again changes nothing.
    expect(mergeWallet(merged, phone)).toEqual(merged);
  });

  it('adds the games played together per device, so two phones never lose a game', () => {
    const phone = addTally(wallet(), 'phone', { 'spion:punkte': 4, 'spion:spiele': 1 }, T);
    const tablet = addTally(addTally(wallet(), 'tablet', { 'spion:punkte': 2, 'spion:spiele': 1, 'spion:siege': 1 }, T), 'tablet', { 'spion:spiele': 1 }, T + 1);
    const merged = mergeWallet(phone, tablet);
    expect([tallyOf(merged, 'spion:punkte'), tallyOf(merged, 'spion:spiele'), tallyOf(merged, 'spion:siege')]).toEqual([6, 3, 1]);
    // Old wallets without totals still merge.
    expect(tallyOf(mergeWallet(wallet(), phone), 'spion:punkte')).toBe(4);
    expect(cleanWallet({ ...phone, tally: { 'x:punkte': { a: -2 } } }).tally).toEqual({ 'x:punkte': { a: 0 } });
  });

  it('cleans what a device sends and counts only coins from learning towards the daily limit', () => {
    const clean = cleanWallet(wallet({ earned: { phone: -3, tablet: 2.7 }, spent: { x: Number.NaN } as Record<string, number> }));
    expect(clean.earned).toEqual({ phone: 0, tablet: 2 });
    expect(clean.spent).toEqual({ x: 0 });
    const day = wallet({
      history: [
        { id: 'a', at: 100, amount: 10, reason: 'Kartenkasten' },
        { id: 'b', at: 200, amount: 20, reason: 'Geschenk' },
        { id: 'c', at: 300, amount: -5, reason: 'Phoni-Rennen' },
        { id: 'd', at: 50, amount: 7, reason: 'Gestern' },
      ],
    });
    expect(earnedSince(day, 100)).toBe(10);
  });

  it('keeps wallets and settings on the server; older settings do not overwrite newer ones', async () => {
    await sync({ wallets: [wallet({ earned: { phone: 10 } })], rewards: rewards({ pricePerRound: 3, updatedAt: T + 10 }) });
    const res = await sync({ wallets: [wallet({ earned: { tablet: 5 }, spent: { tablet: 2 } })], rewards: rewards({ enabled: false, updatedAt: T }) });
    expect(res.wallets).toHaveLength(1);
    expect(balance(res.wallets![0])).toBe(13);
    expect(res.rewards).toMatchObject({ enabled: true, pricePerRound: 3 });
    // Values out of range are cut.
    const later = await sync({ rewards: rewards({ perCard: 500, pricePerRound: -4, updatedAt: T + 20 }) });
    expect(later.rewards).toMatchObject({ perCard: 10, pricePerRound: 0, arena: true });
    // Parents hide the «Arena».
    expect((await sync({ rewards: rewards({ arena: false, updatedAt: T + 30 }) })).rewards).toMatchObject({ arena: false });
    // Older apps send neither.
    const old = await sync({});
    expect(old.wallets).toHaveLength(1);
  });

  it('counts what a person did per day and device, so two phones never lose an answer', async () => {
    const phone = addActivity(addActivity(wallet(), 'phone', '2026-11-28', { cards: 10, known: 7 }, T), 'phone', '2026-11-28', { cards: 2, known: 2, solo: 1 }, T + 1);
    const tablet = addActivity(wallet(), 'tablet', '2026-11-28', { cards: 5, known: 1, docs: 1, points: 8, maxPoints: 10 }, T);
    const merged = mergeWallet(phone, tablet);
    expect(activityOn(merged, '2026-11-28')).toEqual({ cards: 17, known: 10, docs: 1, points: 8, maxPoints: 10, solo: 1, arena: 0, games: 0 });
    expect(activityOn(merged, '2026-11-27').cards).toBe(0);
    expect(mergeWallet(merged, tablet)).toEqual(merged);
    // Nothing to count changes nothing; wallets of older versions have no days.
    expect(addActivity(phone, 'phone', '2026-11-28', { cards: 0 }, T + 9)).toBe(phone);
    expect(activityOn(mergeWallet(wallet(), wallet({ updatedAt: T + 1 })), '2026-11-28').cards).toBe(0);

    // Only the newest days are kept, and what a device sends is cleaned.
    let long = wallet();
    for (let day = 1; day <= 60; day++) long = addActivity(long, 'phone', `2026-${day <= 30 ? '09' : '10'}-${String(((day - 1) % 30) + 1).padStart(2, '0')}`, { cards: 1 }, T + day);
    expect(Object.keys(long.activity!)).toHaveLength(LIMITS.activityDays);
    expect(Object.keys(long.activity!).sort()[0]).toBe('2026-09-19');
    const dirty = cleanWallet({ ...wallet(), activity: { '2026-11-28': { phone: { cards: 3.9, known: -2, hack: 5 } }, gestern: { phone: { cards: 1 } } } } as unknown as CoinWallet);
    expect(dirty.activity).toEqual({ '2026-11-28': { phone: { cards: 3 } } });

    const res = await sync({ wallets: [phone] });
    const again = await sync({ wallets: [tablet] });
    expect(activityOn(res.wallets![0], '2026-11-28').cards).toBe(12);
    expect(activityOn(again.wallets![0], '2026-11-28')).toMatchObject({ cards: 17, docs: 1, points: 8 });
  });

  it('keeps the family on the server: the newer state of a person wins, a removed person stays removed', async () => {
    const member = (patch: Partial<FamilyMember> = {}): FamilyMember => ({
      id: 'member-lea',
      name: 'Lea',
      avatar: '🦊',
      color: '#ff4fa3',
      dailyMax: null,
      createdAt: T,
      updatedAt: T,
      deleted: false,
      ...patch,
    });
    const first = await sync({ family: [member(), member({ id: 'member-tim', name: 'Tim', avatar: '', createdAt: T + 1 })] });
    expect(first.family!.map((m) => m.name)).toEqual(['Lea', 'Tim']);
    // An older state does not overwrite, a newer one does.
    await sync({ family: [member({ dailyMax: 20, updatedAt: T - 5 })] });
    const newer = await sync({ family: [member({ dailyMax: 30, color: '#2ec5ff', updatedAt: T + 5 })] });
    expect(newer.family!.find((m) => m.id === 'member-lea')).toMatchObject({ dailyMax: 30, color: '#2ec5ff', avatar: '🦊' });
    const removed = await sync({ family: [member({ id: 'member-tim', name: 'Tim', deleted: true, updatedAt: T + 9 })] });
    expect(removed.family!.find((m) => m.id === 'member-tim')!.deleted).toBe(true);
    // Older apps send no family and lose none; the export lists who is there.
    expect((await sync({})).family).toHaveLength(2);
    const exported = await app.inject({ method: 'GET', url: '/api/account/export', headers: { ...HEADERS, cookie } });
    expect(exported.json().family.map((m: FamilyMember) => m.name)).toEqual(['Lea']);
    // No more people than a family has.
    const crowd = Array.from({ length: LIMITS.family + 3 }, (_, i) => member({ id: `member-x${i}`, name: `Kind ${i}`, createdAt: T + 20 + i }));
    expect((await sync({ family: crowd })).family!.filter((m) => !m.deleted)).toHaveLength(LIMITS.family);
    // Nonsense is refused.
    const bad = await app.inject({ method: 'POST', url: '/api/sync', headers: { ...HEADERS, cookie }, payload: { library: [], groups: [], family: [member({ color: 'rot' })] } });
    expect(bad.statusCode).toBe(400);
  });

  it('confirms the password for a forgotten code', async () => {
    const check = (password: string) => app.inject({ method: 'POST', url: '/api/account/check-password', headers: { ...HEADERS, cookie }, payload: { password } });
    expect((await check('geheim123')).statusCode).toBe(204);
    expect((await check('falsch!!')).statusCode).toBe(403);
  });
});
