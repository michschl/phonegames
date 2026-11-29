import { beforeEach, describe, expect, it, vi } from 'vitest';
import { activityOn, balance } from '../../../shared/coins.ts';
import { LIMITS } from '../../../shared/types.ts';
import { familyGroup, familyList } from '../lib/family.ts';
import { localDay } from '../lib/learn.ts';
import { learnerId } from '../lib/learners.ts';
import { useData } from './data.ts';

/*
 * The family, the activity of a day and the coins in the store (without a browser: nothing is kept on
 * disk, every test starts with an empty account).
 */

const data = () => useData.getState();
const wallet = (name: string) => data().wallets[learnerId(name)];

beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  // Ids are made with the browser's crypto – it asks the window whether the page is served securely.
  vi.stubGlobal('window', { isSecureContext: true });
  data().resetFor('user-1');
});

describe('family in the store', () => {
  it('adds people once, in their own colours, and takes them out with a way back', () => {
    const lena = data().addMember({ name: ' Lena ', avatar: '🦊' })!;
    const tim = data().addMember({ name: 'Tim', color: '#2ec5ff' })!;
    expect(lena).toMatchObject({ name: 'Lena', avatar: '🦊', dailyMax: null, deleted: false });
    expect(tim.color).toBe('#2ec5ff');
    expect(lena.color).not.toBe(tim.color);
    expect(data().addMember({ name: 'LENA' })).toBeNull();
    expect(familyList(Object.values(data().family)).map((m) => m.name)).toEqual(['Lena', 'Tim']);
    const revision = data().revision;

    data().updateMember(lena.id, { avatar: '🐼', dailyMax: 20 });
    expect(data().family[lena.id]).toMatchObject({ avatar: '🐼', dailyMax: 20, name: 'Lena' });
    expect(data().revision).toBe(revision + 1);

    data().removeMember(tim.id);
    expect(data().family[tim.id]!.deleted).toBe(true);
    expect(familyGroup(Object.values(data().family))!.players.map((p) => p.name)).toEqual(['Lena']);
    // The same name can come back, and «Rückgängig» restores the person as they were.
    data().restoreMember(tim);
    expect(data().family[tim.id]).toMatchObject({ deleted: false, color: '#2ec5ff' });
    expect(data().family[tim.id]!.updatedAt).toBeGreaterThan(tim.updatedAt);

    for (let i = 0; i < LIMITS.family; i++) data().addMember({ name: `Kind ${i}` });
    expect(familyList(Object.values(data().family))).toHaveLength(LIMITS.family);
  });

  it('puts people of the family into a group with their colour – one by one or all at once', () => {
    const lena = data().addMember({ name: 'Lena', color: '#ff4fa3' })!;
    const group = data().createGroup({ name: 'Familie & Gäste', people: [{ name: lena.name, color: lena.color }], players: ['Oma'] });
    expect(group.players.map((p) => [p.name, p.color])).toEqual([
      ['Lena', '#ff4fa3'],
      ['Oma', expect.stringMatching(/^#/)],
    ]);
    const added = data().addPlayer(group.id, 'Tim', '#2ec5ff')!;
    expect(added.color).toBe('#2ec5ff');
    expect(data().groups[group.id]!.players).toHaveLength(3);
  });

  it('counts what a person did today – answers, rounds, tasks', () => {
    const today = localDay();
    data().recordAnswer('stack-1', 'Lena', 'card-1', true);
    data().recordAnswer('stack-1', 'Lena', 'card-2', false);
    // After a duel only the cards not known go back – that is no card learned.
    data().recordAnswer('stack-1', 'Lena', 'card-3', false, false);
    data().logActivity('Lena', { solo: 1 });
    data().logActivity('lena', { docs: 1, points: 7.6, maxPoints: 10 });
    data().logActivity(' ', { games: 1 });
    data().recordGame('bombe', [{ name: 'Lena', points: 0, won: true }]);
    expect(activityOn(wallet('Lena'), today)).toEqual({ cards: 2, known: 1, docs: 1, points: 8, maxPoints: 10, solo: 1, arena: 0, games: 0 });
    // The Kartenkasten moved all three cards.
    expect(Object.keys(Object.values(data().progress)[0]!.cards)).toHaveLength(3);
    expect(Object.keys(data().wallets)).toEqual([learnerId('Lena')]);
  });

  it('earns coins up to the limit of the day – the person\'s own, if they have one', () => {
    data().saveRewards({ enabled: true, dailyMax: 30 });
    const lena = data().addMember({ name: 'Lena' })!;
    expect(data().earnCoins('Lena', 25, 'Kartenkasten')).toBe(25);
    expect(data().earnCoins('Lena', 25, 'Kartenkasten')).toBe(5);
    expect(data().earnCoins('Lena', 5, 'Kartenkasten')).toBe(0);

    // A higher limit of her own lets her go on, a gift never counts towards it.
    data().updateMember(lena.id, { dailyMax: 40 });
    data().giftCoins('Lena', 100);
    expect(data().earnCoins('Lena', 25, 'Lückentext')).toBe(10);
    expect(balance(wallet('Lena'))).toBe(140);
    // Without a limit: everything. Somebody outside the family keeps the limit of «Belohnungen».
    data().updateMember(lena.id, { dailyMax: 0 });
    expect(data().earnCoins('Lena', 500, 'Aufgaben')).toBe(500);
    expect(data().earnCoins('Gast', 50, 'Kartenkasten')).toBe(30);
    data().updateMember(lena.id, { dailyMax: null });
    expect(data().earnCoins('Lena', 5, 'Kartenkasten')).toBe(0);
  });

  it('merges the family of another device: the newer state of a person wins', () => {
    const lena = data().addMember({ name: 'Lena' })!;
    data().applyRemote(
      {
        library: [],
        groups: [],
        stacks: [],
        progress: [],
        family: [
          { ...lena, avatar: '🦄', updatedAt: lena.updatedAt + 10 },
          { id: 'member-tim', name: 'Tim', avatar: '', color: '#2ec5ff', dailyMax: null, createdAt: 1, updatedAt: 1, deleted: false },
        ],
      },
      data().revision,
    );
    expect(data().family[lena.id]!.avatar).toBe('🦄');
    expect(familyList(Object.values(data().family)).map((m) => m.name)).toEqual(['Tim', 'Lena']);
    // An answer of an older app without a family changes nothing.
    data().applyRemote({ library: [], groups: [], stacks: [], progress: [] }, data().revision);
    expect(Object.keys(data().family)).toHaveLength(2);
  });
});
