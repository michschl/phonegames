import { LIMITS, type CoinWallet, type FamilyMember, type Player, type PlayerGroup } from '../../../shared/types.ts';
import { normalize } from './util.ts';

/*
 * The family: the people set up in «Einstellungen». They are offered wherever the app asks who plays or
 * learns – as a group of their own («Familie») and one by one. Pure functions, see family.test.ts.
 */

/** The group «Familie» is not stored: it always is who is in the family (an id no stored group can have). */
export const FAMILY_GROUP_ID = '@familie';

/** The people of the family, in the order they were added. */
export function familyList(members: Iterable<FamilyMember>): FamilyMember[] {
  return [...members].filter((m) => !m.deleted).sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
}

export function findMember(members: Iterable<FamilyMember>, name: string | null | undefined): FamilyMember | undefined {
  const key = normalize(name ?? '');
  if (!key) return undefined;
  for (const member of members) if (!member.deleted && normalize(member.name) === key) return member;
  return undefined;
}

/** The picture a person of the family chose, or undefined (not in the family, or no picture). */
export function familyAvatar(family: Record<string, FamilyMember> | undefined, name: string): string | undefined {
  if (!family) return undefined;
  const key = normalize(name);
  for (const id in family) {
    const member = family[id]!;
    if (!member.deleted && member.avatar && normalize(member.name) === key) return member.avatar;
  }
  return undefined;
}

export const memberPlayer = (member: FamilyMember): Player => ({ id: member.id, name: member.name, color: member.color });

/**
 * The family as a group to play with: everybody, without who sits this one out (`away`, kept per device).
 * Undefined while the family is empty.
 */
export function familyGroup(members: Iterable<FamilyMember>, away: readonly string[] = []): PlayerGroup | undefined {
  const list = familyList(members);
  if (list.length === 0) return undefined;
  return {
    id: FAMILY_GROUP_ID,
    name: 'Familie',
    emoji: '🏡',
    players: list.filter((m) => !away.includes(m.id)).map(memberPlayer),
    createdAt: 0,
    updatedAt: Math.max(...list.map((m) => m.updatedAt)),
    deleted: false,
  };
}

/** Why a name cannot be added to the family, or null. */
export function memberNameError(members: Iterable<FamilyMember>, name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return 'Bitte gib einen Namen ein.';
  if (trimmed.length > LIMITS.nameMax) return `Der Name darf höchstens ${LIMITS.nameMax} Zeichen lang sein.`;
  const list = familyList(members);
  if (findMember(list, trimmed)) return `«${trimmed}» ist schon in der Familie.`;
  if (list.length >= LIMITS.family) return `Mehr als ${LIMITS.family} Personen haben in der Familie keinen Platz.`;
  return null;
}

/**
 * Names the app already knows that are not in the family yet – who learns, who has coins or records, and
 * the person the account belongs to. Offered when setting up the family, so nothing has to be typed twice.
 */
export function suggestMembers(sources: {
  family: Iterable<FamilyMember>;
  self?: string;
  learners: readonly string[];
  wallets: Iterable<Pick<CoinWallet, 'learner' | 'deleted'>>;
}): string[] {
  const taken = new Set(familyList(sources.family).map((m) => normalize(m.name)));
  const found: string[] = [];
  const add = (raw: string | undefined) => {
    const name = (raw ?? '').trim();
    const key = normalize(name);
    if (!key || taken.has(key)) return;
    taken.add(key);
    found.push(name);
  };
  add(sources.self);
  for (const name of sources.learners) add(name);
  for (const wallet of sources.wallets) if (!wallet.deleted) add(wallet.learner);
  return found.slice(0, 8);
}
