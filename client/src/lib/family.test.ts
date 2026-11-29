import { describe, expect, it } from 'vitest';
import type { FamilyMember, LearnProgress } from '../../../shared/types.ts';
import { LIMITS } from '../../../shared/types.ts';
import { FAMILY_GROUP_ID, familyAvatar, familyGroup, familyList, findMember, memberNameError, suggestMembers } from './family.ts';
import { collectLearners } from './learners.ts';

const member = (name: string, patch: Partial<FamilyMember> = {}): FamilyMember => ({
  id: `m-${name.toLowerCase()}`,
  name,
  avatar: '',
  color: '#ff4fa3',
  dailyMax: null,
  createdAt: 10,
  updatedAt: 10,
  deleted: false,
  ...patch,
});

describe('family', () => {
  const family = [member('Tim', { createdAt: 30, color: '#2ec5ff' }), member('Lena', { createdAt: 20 }), member('Opa', { createdAt: 25, deleted: true })];

  it('lists the people in the order they were added, without removed ones', () => {
    expect(familyList(family).map((m) => m.name)).toEqual(['Lena', 'Tim']);
    expect(findMember(family, ' lena ')?.id).toBe('m-lena');
    expect(findMember(family, 'Opa')).toBeUndefined();
    expect(findMember(family, '')).toBeUndefined();
  });

  it('gives a person their picture wherever the name appears', () => {
    const byId = { a: member('Lena', { avatar: '🦊' }), b: member('Tim'), c: member('Opa', { avatar: '🦉', deleted: true }) };
    expect(familyAvatar(byId, 'lena ')).toBe('🦊');
    // No picture chosen, not in the family (any more), no family at all: the initials stay.
    expect(familyAvatar(byId, 'Tim')).toBeUndefined();
    expect(familyAvatar(byId, 'Opa')).toBeUndefined();
    expect(familyAvatar(byId, 'Gast')).toBeUndefined();
    expect(familyAvatar(undefined, 'Lena')).toBeUndefined();
  });

  it('is a group to play with: everybody, without who sits this one out', () => {
    const all = familyGroup(family)!;
    expect(all.id).toBe(FAMILY_GROUP_ID);
    expect(all.players).toEqual([
      { id: 'm-lena', name: 'Lena', color: '#ff4fa3' },
      { id: 'm-tim', name: 'Tim', color: '#2ec5ff' },
    ]);
    expect(familyGroup(family, ['m-lena'])!.players.map((p) => p.name)).toEqual(['Tim']);
    // Nobody in the family: no such group. An id no stored group can have (the server only takes letters, digits, - and _).
    expect(familyGroup([member('Opa', { deleted: true })])).toBeUndefined();
    expect(FAMILY_GROUP_ID).not.toMatch(/^[A-Za-z0-9_-]{6,64}$/);
  });

  it('takes every name once and no more people than a family has', () => {
    expect(memberNameError(family, 'Mia')).toBeNull();
    expect(memberNameError(family, '  ')).toMatch(/Namen/);
    expect(memberNameError(family, 'LENA')).toMatch(/schon in der Familie/);
    // A removed person can be added again.
    expect(memberNameError(family, 'Opa')).toBeNull();
    const full = Array.from({ length: LIMITS.family }, (_, i) => member(`Kind ${i}`));
    expect(memberNameError(full, 'Mia')).toMatch(/keinen Platz/);
  });

  it('suggests the names the app already knows: the account, who learns, who has coins', () => {
    const names = suggestMembers({
      family,
      self: 'Mama',
      learners: ['lena', 'Noah'],
      wallets: [
        { learner: 'Noah', deleted: false },
        { learner: 'Mia', deleted: false },
        { learner: 'Alt', deleted: true },
      ],
    });
    expect(names).toEqual(['Mama', 'Noah', 'Mia']);
  });

  it('is offered wherever someone learns – in the colours of the family, instead of the account holder', () => {
    const progress: LearnProgress[] = [{ id: 'p1', stackId: 's1', player: 'Ben', cards: { c: { box: 1, due: 0 } }, updatedAt: 5, deleted: false }];
    const list = collectLearners({ stackId: 's1', progress, groups: [], family, self: 'Mama', extra: [] });
    expect(list.map((p) => p.name)).toEqual(['Ben', 'Lena', 'Tim']);
    expect(list.find((p) => p.name === 'Tim')!.color).toBe('#2ec5ff');
    // Without a family the account holder is offered as before.
    expect(collectLearners({ stackId: 's1', progress, groups: [], self: 'Mama', extra: [] }).map((p) => p.name)).toEqual(['Ben', 'Mama']);
    // Removed from this stack stays removed.
    const left: LearnProgress[] = [...progress, { id: 'p2', stackId: 's1', player: 'Tim', cards: {}, removed: true, updatedAt: 9, deleted: false }];
    expect(collectLearners({ stackId: 's1', progress: left, groups: [], family, extra: [] }).map((p) => p.name)).toEqual(['Ben', 'Lena']);
  });
});
