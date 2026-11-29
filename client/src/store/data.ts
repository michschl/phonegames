import { useMemo } from 'react';
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { mergeRecords, pruneTombstones } from '../../../shared/sync.ts';
import { addActivity, addTally, balance, bookCoins, DEFAULT_REWARDS, earnedSince, emptyWallet, mergeWallet } from '../../../shared/coins.ts';
import {
  LIMITS,
  type CoinWallet,
  type DayActivity,
  type FamilyMember,
  type RewardSettings,
  type LearnCard,
  type LearnProgress,
  type LearnStack,
  type LearnTopic,
  type LibraryItem,
  type Player,
  type PlayerGroup,
  type SyncPayload,
} from '../../../shared/types.ts';
import { addLearningDay, kastenStatus, localDay, nextProgress, progressId } from '../lib/learn.ts';
import { createId, nextColor, pickRandom, GROUP_EMOJIS } from '../lib/util.ts';
import { deviceId } from '../lib/device.ts';
import { FAMILY_GROUP_ID, familyGroup, familyList, findMember, memberNameError } from '../lib/family.ts';
import { learnerId } from '../lib/learners.ts';
import { useSettings } from './settings.ts';

/** A stack as edited by the user – ids are added when saving. */
export interface StackInput {
  title: string;
  subject: string;
  languages: string[];
  cards: (Omit<LearnCard, 'id'> & { id?: string })[];
  suggestedModes: LearnStack['suggestedModes'];
  source: LearnStack['source'];
}

/** A topic as edited by the user – ids of new goals are added when saving. */
export interface TopicInput {
  title: string;
  subject: string;
  level: string;
  goals: { id?: string; text: string; content: string }[];
  notes: string;
  examDate: string | null;
  source: LearnTopic['source'];
}

/**
 * Offline-first user data: the game library, the player groups and the learning stacks.
 * Every change is stored locally first and synchronised in the background
 * (see lib/sync.ts). Deletions are kept as tombstones until synced.
 */
interface DataState {
  /** User the local data belongs to – prevents mixing data of different accounts. */
  ownerId: string | null;
  library: Record<string, LibraryItem>;
  groups: Record<string, PlayerGroup>;
  stacks: Record<string, LearnStack>;
  progress: Record<string, LearnProgress>;
  /** Topics of «Aufgaben». */
  topics: Record<string, LearnTopic>;
  /** Coins and records per person («Belohnungen», «Allein spielen»). */
  wallets: Record<string, CoinWallet>;
  /** Settings of «Belohnungen» – null until someone changes them. */
  rewards: RewardSettings | null;
  /** The people of the family, set up in «Einstellungen». */
  family: Record<string, FamilyMember>;
  /** Incremented on every local change. */
  revision: number;
  /** Revision that was last confirmed by the server. */
  syncedRevision: number;
  lastSyncAt: number | null;

  addGame(gameId: string): void;
  removeGame(gameId: string): void;
  /** `people` come with their colour (members of the family), `players` are names only. */
  createGroup(input?: { name?: string; emoji?: string; players?: string[]; people?: Pick<Player, 'name' | 'color'>[] }): PlayerGroup;
  updateGroup(id: string, patch: Partial<Pick<PlayerGroup, 'name' | 'emoji' | 'players'>>): void;
  deleteGroup(id: string): void;
  /** `color`: the person's own colour (a member of the family), else the next free one. */
  addPlayer(groupId: string, name: string, color?: string): Player | null;
  removePlayer(groupId: string, playerId: string): void;
  /** Creates a stack, or replaces the stack with `id`. */
  saveStack(input: StackInput, id?: string): LearnStack;
  deleteStack(id: string): void;
  /** Creates a topic, or replaces the topic with `id`. */
  saveTopic(input: TopicInput, id?: string): LearnTopic;
  deleteTopic(id: string): void;
  restoreTopic(topic: LearnTopic): void;
  /** Brings back a deleted group, stack or person (for «Rückgängig»). */
  restoreGroup(group: PlayerGroup): void;
  restoreStack(stack: LearnStack, progress: LearnProgress[]): void;
  restorePlayer(groupId: string, player: Player, index: number): void;
  /**
   * Moves a card in the person's Kartenkasten after an answer. `counted`: the answer also counts as a card
   * learned today (not where only the cards not known are recorded, e.g. after a duel).
   */
  recordAnswer(stackId: string, player: string, cardId: string, correct: boolean, counted?: boolean): void;
  /** Counts what a person did today – cards, tasks, rounds – for the family overview. */
  logActivity(learner: string, add: Partial<DayActivity>): void;
  /** Adds a person to the family; null when the name is taken or the family is full. */
  addMember(input: { name: string; avatar?: string; color?: string }): FamilyMember | null;
  updateMember(id: string, patch: Partial<Pick<FamilyMember, 'avatar' | 'color' | 'dailyMax'>>): void;
  /** Takes a person out of the family. Their Kartenkasten, coins and records stay with the name. */
  removeMember(id: string): void;
  restoreMember(member: FamilyMember): void;
  /**
   * Adds a person to «Wer lernt?» of a stack: an empty Kartenkasten, synchronised – so the name shows on
   * every device, together with what the person learns. Also brings back someone removed from the stack.
   */
  addLearner(stackId: string, player: string): void;
  /** Removes a person from «Wer lernt?» of a stack on every device – their Kartenkasten for it is emptied. */
  removeLearner(stackId: string, player: string): void;
  /** Offers a removed person again (added again or «Rückgängig»). */
  unhideLearner(stackId: string, player: string): void;
  /** Brings back a Kartenkasten after «Rückgängig». */
  restoreProgress(entry: LearnProgress): void;
  /**
   * Coins for learning – only while coins are on, at most up to the daily limit.
   * Returns the coins actually added.
   */
  earnCoins(learner: string, amount: number, reason: string): number;
  /** Pays for a round or a purchase; false when there are not enough coins. */
  spendCoins(learner: string, amount: number, reason: string): boolean;
  /** Parents add (positive) or take (negative) coins – not limited by the daily limit. */
  giftCoins(learner: string, amount: number): void;
  /** Buys a thing (e.g. a car) – free while coins are off. */
  unlock(learner: string, item: string, price: number, reason: string): boolean;
  /** Keeps a score when it is a new record; true when it is. */
  recordBest(learner: string, key: string, score: number): boolean;
  saveRewards(patch: Partial<Omit<RewardSettings, 'updatedAt'>>): void;
  /** A game played together has ended: points, a win and a game more for everybody who took part. */
  recordGame(gameId: string, results: { name: string; points: number; won: boolean }[]): void;
  applyRemote(payload: SyncPayload, sentRevision: number): void;
  resetFor(ownerId: string | null): void;
}

const empty = {
  library: {} as Record<string, LibraryItem>,
  groups: {} as Record<string, PlayerGroup>,
  stacks: {} as Record<string, LearnStack>,
  progress: {} as Record<string, LearnProgress>,
  topics: {} as Record<string, LearnTopic>,
  wallets: {} as Record<string, CoinWallet>,
  rewards: null as RewardSettings | null,
  family: {} as Record<string, FamilyMember>,
  revision: 0,
  syncedRevision: 0,
  lastSyncAt: null as number | null,
};

/** Monotonic timestamp so that two quick edits never share the same `updatedAt`. */
let lastStamp = 0;
function stamp(): number {
  lastStamp = Math.max(Date.now(), lastStamp + 1);
  return lastStamp;
}

export function makePlayer(name: string, usedColors: string[]): Player {
  return { id: createId(), name: name.trim().slice(0, LIMITS.nameMax), color: nextColor(usedColors) };
}

export const useData = create<DataState>()(
  persist(
    (set, get) => ({
      ownerId: null,
      ...empty,

      addGame(gameId) {
        const existing = get().library[gameId];
        if (existing && !existing.deleted) return;
        const now = stamp();
        set((s) => ({
          library: { ...s.library, [gameId]: { gameId, addedAt: now, updatedAt: now, deleted: false } },
          revision: s.revision + 1,
        }));
      },

      removeGame(gameId) {
        const existing = get().library[gameId];
        if (!existing || existing.deleted) return;
        set((s) => ({
          library: { ...s.library, [gameId]: { ...existing, deleted: true, updatedAt: stamp() } },
          revision: s.revision + 1,
        }));
      },

      createGroup(input = {}) {
        const now = stamp();
        const players: Player[] = [];
        for (const person of (input.people ?? []).slice(0, LIMITS.playersPerGroup)) {
          if (person.name.trim()) players.push({ ...makePlayer(person.name, []), color: person.color });
        }
        for (const name of input.players ?? []) {
          if (name.trim()) players.push(makePlayer(name, players.map((p) => p.color)));
        }
        const count = Object.values(get().groups).filter((g) => !g.deleted).length;
        const group: PlayerGroup = {
          id: createId(),
          name: input.name?.trim() || `Spielgruppe ${count + 1}`,
          emoji: input.emoji ?? pickRandom(GROUP_EMOJIS),
          players,
          createdAt: now,
          updatedAt: now,
          deleted: false,
        };
        set((s) => ({ groups: { ...s.groups, [group.id]: group }, revision: s.revision + 1 }));
        return group;
      },

      updateGroup(id, patch) {
        const group = get().groups[id];
        if (!group || group.deleted) return;
        set((s) => ({
          groups: { ...s.groups, [id]: { ...group, ...patch, updatedAt: stamp() } },
          revision: s.revision + 1,
        }));
      },

      deleteGroup(id) {
        const group = get().groups[id];
        if (!group || group.deleted) return;
        set((s) => ({
          groups: { ...s.groups, [id]: { ...group, players: [], deleted: true, updatedAt: stamp() } },
          revision: s.revision + 1,
        }));
      },

      addPlayer(groupId, name, color) {
        const group = get().groups[groupId];
        const trimmed = name.trim();
        if (!group || !trimmed || group.players.length >= LIMITS.playersPerGroup) return null;
        const player = makePlayer(
          trimmed,
          group.players.map((p) => p.color),
        );
        if (color) player.color = color;
        get().updateGroup(groupId, { players: [...group.players, player] });
        return player;
      },

      removePlayer(groupId, playerId) {
        const group = get().groups[groupId];
        if (!group) return;
        get().updateGroup(groupId, { players: group.players.filter((p) => p.id !== playerId) });
      },

      saveStack(input, id) {
        const now = stamp();
        const existing = id ? get().stacks[id] : undefined;
        const stack: LearnStack = {
          id: existing?.id ?? createId(),
          title: input.title.trim().slice(0, LIMITS.stackTitleMax) || 'Neuer Stapel',
          subject: input.subject.trim().slice(0, 40),
          languages: input.languages,
          cards: input.cards.slice(0, LIMITS.cardsPerStack).map((card) => ({
            id: card.id ?? createId(),
            kind: card.kind,
            prompt: card.prompt.trim().slice(0, LIMITS.cardText),
            answer: card.answer.trim().slice(0, LIMITS.cardText),
            accepted: card.accepted.map((a) => a.trim()).filter(Boolean).slice(0, 10),
            distractors: card.distractors.map((d) => d.trim()).filter(Boolean).slice(0, 3),
          })),
          suggestedModes: input.suggestedModes,
          source: existing?.source ?? input.source,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
          deleted: false,
        };
        set((s) => ({ stacks: { ...s.stacks, [stack.id]: stack }, revision: s.revision + 1 }));
        return stack;
      },

      deleteStack(id) {
        const stack = get().stacks[id];
        if (!stack || stack.deleted) return;
        const now = stamp();
        // The progress of every person goes with the stack.
        const progress = { ...get().progress };
        for (const entry of Object.values(progress)) {
          if (entry.stackId === id && !entry.deleted) progress[entry.id] = { ...entry, cards: {}, deleted: true, updatedAt: now };
        }
        set((s) => ({
          stacks: { ...s.stacks, [id]: { ...stack, cards: [], deleted: true, updatedAt: now } },
          progress,
          revision: s.revision + 1,
        }));
      },

      recordAnswer(stackId, player, cardId, correct, counted = true) {
        if (counted) get().logActivity(player, { cards: 1, known: correct ? 1 : 0 });
        const id = progressId(stackId, player);
        const current = get().progress[id];
        const entry: LearnProgress = {
          id,
          stackId,
          player: player.trim().slice(0, LIMITS.nameMax),
          cards: { ...(current && !current.deleted ? current.cards : {}) },
          // Every answer marks today as a learning day – that makes the streak.
          days: addLearningDay(current && !current.deleted ? current.days : [], localDay()),
          updatedAt: stamp(),
          deleted: false,
        };
        entry.cards[cardId] = nextProgress(entry.cards[cardId], correct);
        set((s) => ({ progress: { ...s.progress, [id]: entry }, revision: s.revision + 1 }));
      },

      restoreGroup(group) {
        set((s) => ({
          groups: { ...s.groups, [group.id]: { ...group, deleted: false, updatedAt: stamp() } },
          revision: s.revision + 1,
        }));
      },

      saveTopic(input, id) {
        const now = stamp();
        const existing = id ? get().topics[id] : undefined;
        const topic: LearnTopic = {
          id: existing?.id ?? createId(),
          title: input.title.trim().slice(0, LIMITS.stackTitleMax) || 'Neues Thema',
          subject: input.subject.trim().slice(0, 40),
          level: input.level.trim().slice(0, 40),
          goals: input.goals
            .map((goal) => ({
              id: goal.id ?? createId(),
              text: goal.text.trim().slice(0, LIMITS.goalText),
              content: goal.content.trim().slice(0, LIMITS.goalContent),
            }))
            .filter((goal) => goal.text)
            .slice(0, LIMITS.goalsPerTopic),
          notes: input.notes.slice(0, LIMITS.topicNotes),
          examDate: input.examDate,
          source: existing?.source ?? input.source,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
          deleted: false,
        };
        set((s) => ({ topics: { ...s.topics, [topic.id]: topic }, revision: s.revision + 1 }));
        return topic;
      },

      deleteTopic(id) {
        const topic = get().topics[id];
        if (!topic || topic.deleted) return;
        set((s) => ({
          topics: { ...s.topics, [id]: { ...topic, goals: [], notes: '', deleted: true, updatedAt: stamp() } },
          revision: s.revision + 1,
        }));
      },

      restoreTopic(topic) {
        set((s) => ({
          topics: { ...s.topics, [topic.id]: { ...topic, deleted: false, updatedAt: stamp() } },
          revision: s.revision + 1,
        }));
      },

      restoreStack(stack, entries) {
        const now = stamp();
        const progress = { ...get().progress };
        for (const entry of entries) progress[entry.id] = { ...entry, deleted: false, updatedAt: now };
        set((s) => ({
          stacks: { ...s.stacks, [stack.id]: { ...stack, deleted: false, updatedAt: now } },
          progress,
          revision: s.revision + 1,
        }));
      },

      restorePlayer(groupId, player, index) {
        const group = get().groups[groupId];
        if (!group || group.deleted || group.players.some((p) => p.id === player.id)) return;
        if (group.players.length >= LIMITS.playersPerGroup) return;
        const players = [...group.players];
        players.splice(Math.min(index, players.length), 0, player);
        get().updateGroup(groupId, { players });
      },

      restoreProgress(entry) {
        const { removed: _removed, ...rest } = entry;
        set((s) => ({
          progress: { ...s.progress, [entry.id]: { ...rest, deleted: false, updatedAt: stamp() } },
          revision: s.revision + 1,
        }));
      },

      addLearner(stackId, player) {
        const id = progressId(stackId, player);
        const current = get().progress[id];
        if (current && !current.deleted && !current.removed) return;
        const entry: LearnProgress = {
          id,
          stackId,
          player: player.trim().slice(0, LIMITS.nameMax),
          cards: {},
          days: [],
          updatedAt: stamp(),
          deleted: false,
        };
        set((s) => ({ progress: { ...s.progress, [id]: entry }, revision: s.revision + 1 }));
      },

      removeLearner(stackId, player) {
        const id = progressId(stackId, player);
        // Not a tombstone: those are cleaned up after a while, the person would come back.
        const entry: LearnProgress = {
          id,
          stackId,
          player: player.trim().slice(0, LIMITS.nameMax),
          cards: {},
          days: [],
          removed: true,
          updatedAt: stamp(),
          deleted: false,
        };
        set((s) => ({ progress: { ...s.progress, [id]: entry }, revision: s.revision + 1 }));
      },

      unhideLearner(stackId, player) {
        const id = progressId(stackId, player);
        const current = get().progress[id];
        if (!current || current.deleted || !current.removed) return;
        set((s) => ({
          progress: { ...s.progress, [id]: { ...current, removed: false, deleted: true, updatedAt: stamp() } },
          revision: s.revision + 1,
        }));
      },

      logActivity(learner, add) {
        const name = learner.trim();
        if (!name) return;
        const id = learnerId(name);
        const wallet = get().wallets?.[id] ?? emptyWallet(id, name, stamp());
        const next = addActivity(wallet, deviceId(), localDay(), add, stamp());
        if (next === wallet) return;
        set((s) => ({ wallets: { ...s.wallets, [id]: next }, revision: s.revision + 1 }));
      },

      addMember(input) {
        const members = Object.values(get().family ?? {});
        if (memberNameError(members, input.name)) return null;
        const now = stamp();
        const member: FamilyMember = {
          id: createId(),
          name: input.name.trim().slice(0, LIMITS.nameMax),
          avatar: input.avatar ?? '',
          color: input.color ?? nextColor(familyList(members).map((m) => m.color)),
          dailyMax: null,
          createdAt: now,
          updatedAt: now,
          deleted: false,
        };
        set((s) => ({ family: { ...(s.family ?? {}), [member.id]: member }, revision: s.revision + 1 }));
        return member;
      },

      updateMember(id, patch) {
        const member = get().family?.[id];
        if (!member || member.deleted) return;
        set((s) => ({ family: { ...s.family, [id]: { ...member, ...patch, updatedAt: stamp() } }, revision: s.revision + 1 }));
      },

      removeMember(id) {
        const member = get().family?.[id];
        if (!member || member.deleted) return;
        set((s) => ({ family: { ...s.family, [id]: { ...member, deleted: true, updatedAt: stamp() } }, revision: s.revision + 1 }));
      },

      restoreMember(member) {
        set((s) => ({ family: { ...(s.family ?? {}), [member.id]: { ...member, deleted: false, updatedAt: stamp() } }, revision: s.revision + 1 }));
      },

      earnCoins(learner, amount, reason) {
        const rewards = get().rewards;
        if (!rewards?.enabled || amount <= 0 || !learner.trim()) return 0;
        const id = learnerId(learner);
        const wallet = get().wallets?.[id] ?? emptyWallet(id, learner.trim(), stamp());
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        // A person of the family can have a limit of their own.
        const dailyMax = findMember(Object.values(get().family ?? {}), learner)?.dailyMax ?? rewards.dailyMax;
        const left = dailyMax > 0 ? Math.max(0, dailyMax - earnedSince(wallet, today.getTime())) : amount;
        const credit = Math.min(Math.round(amount), left);
        if (credit <= 0) return 0;
        const next = bookCoins(wallet, deviceId(), { id: createId(), at: stamp(), amount: credit, reason: reason.slice(0, LIMITS.coinReason) });
        set((s) => ({ wallets: { ...s.wallets, [id]: next }, revision: s.revision + 1 }));
        return credit;
      },

      spendCoins(learner, amount, reason) {
        const id = learnerId(learner);
        const wallet = get().wallets?.[id] ?? emptyWallet(id, learner.trim(), stamp());
        if (amount <= 0) return true;
        if (balance(wallet) < amount) return false;
        const next = bookCoins(wallet, deviceId(), { id: createId(), at: stamp(), amount: -Math.round(amount), reason: reason.slice(0, LIMITS.coinReason) });
        set((s) => ({ wallets: { ...s.wallets, [id]: next }, revision: s.revision + 1 }));
        return true;
      },

      giftCoins(learner, amount) {
        const id = learnerId(learner);
        const wallet = get().wallets?.[id] ?? emptyWallet(id, learner.trim(), stamp());
        // Never below zero.
        const change = amount < 0 ? -Math.min(-amount, balance(wallet)) : amount;
        if (change === 0) return;
        const next = bookCoins(wallet, deviceId(), { id: createId(), at: stamp(), amount: change, reason: change > 0 ? 'Geschenk' : 'Abgezogen' });
        set((s) => ({ wallets: { ...s.wallets, [id]: next }, revision: s.revision + 1 }));
      },

      unlock(learner, item, price, reason) {
        const id = learnerId(learner);
        const wallet = get().wallets?.[id] ?? emptyWallet(id, learner.trim(), stamp());
        if (wallet.unlocks.includes(item)) return true;
        let next = wallet;
        if (get().rewards?.enabled && price > 0) {
          if (balance(wallet) < price) return false;
          next = bookCoins(wallet, deviceId(), { id: createId(), at: stamp(), amount: -price, reason: reason.slice(0, LIMITS.coinReason) });
        }
        next = { ...next, unlocks: [...next.unlocks, item].slice(0, LIMITS.walletUnlocks), updatedAt: stamp() };
        set((s) => ({ wallets: { ...s.wallets, [id]: next }, revision: s.revision + 1 }));
        return true;
      },

      recordBest(learner, key, score) {
        const id = learnerId(learner);
        const wallet = get().wallets?.[id] ?? emptyWallet(id, learner.trim(), stamp());
        const rounded = Math.max(0, Math.round(score));
        if ((wallet.best[key] ?? 0) >= rounded) return false;
        const next = { ...wallet, best: { ...wallet.best, [key]: rounded }, updatedAt: stamp() };
        set((s) => ({ wallets: { ...s.wallets, [id]: next }, revision: s.revision + 1 }));
        return true;
      },

      recordGame(gameId, results) {
        const now = stamp();
        set((s) => {
          const wallets = { ...s.wallets };
          for (const { name, points, won } of results) {
            const learner = name.trim();
            if (!learner) continue;
            const id = learnerId(learner);
            const wallet = wallets[id] ?? emptyWallet(id, learner, now);
            wallets[id] = addTally(wallet, deviceId(), { [`${gameId}:punkte`]: points, [`${gameId}:siege`]: won ? 1 : 0, [`${gameId}:spiele`]: 1 }, now);
          }
          return { wallets, revision: s.revision + 1 };
        });
      },

      saveRewards(patch) {
        const current = get().rewards ?? { ...DEFAULT_REWARDS, updatedAt: 0 };
        set((s) => ({ rewards: { ...current, ...patch, updatedAt: stamp() }, revision: s.revision + 1 }));
      },

      applyRemote(payload, sentRevision) {
        set((s) => ({
          wallets: (payload.wallets ?? []).reduce(
            (all, remote) => ({ ...all, [remote.id]: mergeWallet(all[remote.id], remote) }),
            s.wallets ?? {},
          ),
          rewards: payload.rewards && (!s.rewards || payload.rewards.updatedAt >= s.rewards.updatedAt) ? payload.rewards : (s.rewards ?? null),
          library: pruneTombstones(mergeRecords(s.library, payload.library, (i) => i.gameId)),
          groups: pruneTombstones(mergeRecords(s.groups, payload.groups, (g) => g.id)),
          stacks: pruneTombstones(mergeRecords(s.stacks, payload.stacks ?? [], (x) => x.id)),
          progress: pruneTombstones(mergeRecords(s.progress, payload.progress ?? [], (x) => x.id)),
          topics: pruneTombstones(mergeRecords(s.topics ?? {}, payload.topics ?? [], (x) => x.id)),
          family: pruneTombstones(mergeRecords(s.family ?? {}, payload.family ?? [], (x) => x.id)),
          syncedRevision: Math.max(s.syncedRevision, sentRevision),
          lastSyncAt: Date.now(),
        }));
      },

      resetFor(ownerId) {
        set({ ownerId, ...empty });
      },
    }),
    {
      name: 'phonegames-data',
      version: 1,
      partialize: (s) => ({
        ownerId: s.ownerId,
        library: s.library,
        groups: s.groups,
        stacks: s.stacks,
        progress: s.progress,
        topics: s.topics,
        wallets: s.wallets,
        rewards: s.rewards,
        family: s.family,
        revision: s.revision,
        syncedRevision: s.syncedRevision,
        lastSyncAt: s.lastSyncAt,
      }),
    },
  ),
);

/* ------------------------------------------------------------- selectors */

/** Game ids in "Meine Spiele", oldest first. */
export function useLibraryIds(): string[] {
  const library = useData((s) => s.library);
  return useMemo(
    () =>
      Object.values(library)
        .filter((item) => !item.deleted)
        .sort((a, b) => a.addedAt - b.addedAt)
        .map((item) => item.gameId),
    [library],
  );
}

export function useGroups(): PlayerGroup[] {
  const groups = useData((s) => s.groups);
  return useMemo(
    () =>
      Object.values(groups)
        .filter((g) => !g.deleted)
        .sort((a, b) => a.createdAt - b.createdAt),
    [groups],
  );
}

/** A stored group – or «Familie», the people of the family who play along on this device. */
export function useGroup(id: string | undefined): PlayerGroup | undefined {
  const stored = useData((s) => {
    const group = id ? s.groups[id] : undefined;
    return group && !group.deleted ? group : undefined;
  });
  const family = useFamilyGroup();
  return id === FAMILY_GROUP_ID ? family : stored;
}

/** The people of the family, in the order they were added. */
export function useFamily(): FamilyMember[] {
  const family = useData((s) => s.family);
  return useMemo(() => familyList(Object.values(family ?? {})), [family]);
}

export function useMember(id: string | null | undefined): FamilyMember | undefined {
  return useData((s) => {
    const member = id ? s.family?.[id] : undefined;
    return member && !member.deleted ? member : undefined;
  });
}

/** The family as a group to play with (see familyGroup) – undefined while nobody is in the family. */
export function useFamilyGroup(): PlayerGroup | undefined {
  const family = useData((s) => s.family);
  const away = useSettings((s) => s.familyAway);
  return useMemo(() => familyGroup(Object.values(family ?? {}), away), [family, away]);
}

/** The groups to choose from when a game starts: «Familie» first, then the stored groups. */
export function usePlayGroups(): PlayerGroup[] {
  const groups = useGroups();
  const family = useFamilyGroup();
  return useMemo(() => (family ? [family, ...groups] : groups), [family, groups]);
}

export function useStacks(): LearnStack[] {
  const stacks = useData((s) => s.stacks);
  return useMemo(
    () =>
      Object.values(stacks)
        .filter((x) => !x.deleted)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [stacks],
  );
}

export function useTopics(): LearnTopic[] {
  const topics = useData((s) => s.topics);
  return useMemo(
    () =>
      Object.values(topics ?? {})
        .filter((x) => !x.deleted)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [topics],
  );
}

export function useTopic(id: string | null | undefined): LearnTopic | undefined {
  return useData((s) => {
    const topic = id ? s.topics?.[id] : undefined;
    return topic && !topic.deleted ? topic : undefined;
  });
}

export function useStack(id: string | null | undefined): LearnStack | undefined {
  return useData((s) => {
    const stack = id ? s.stacks[id] : undefined;
    return stack && !stack.deleted ? stack : undefined;
  });
}

/** What `player` knows of the stack (undefined = nothing learned yet). */
export function useProgress(stackId: string | null | undefined, player: string | null | undefined): LearnProgress | undefined {
  return useData((s) => {
    if (!stackId || !player) return undefined;
    const entry = s.progress[progressId(stackId, player)];
    return entry && !entry.deleted ? entry : undefined;
  });
}

/** Cards due again per stack, summed over everyone learning it – new cards do not count. */
export function useDueByStack(): Record<string, number> {
  const stacks = useData((s) => s.stacks);
  const progress = useData((s) => s.progress);
  return useMemo(() => {
    const now = Date.now();
    const due: Record<string, number> = {};
    for (const entry of Object.values(progress)) {
      const stack = stacks[entry.stackId];
      if (entry.deleted || !stack || stack.deleted) continue;
      due[stack.id] = (due[stack.id] ?? 0) + kastenStatus(stack, entry, now).due;
    }
    return due;
  }, [stacks, progress]);
}

export const useHasPendingChanges = (): boolean => useData((s) => s.revision !== s.syncedRevision);

/* ------------------------------------------------------------------ coins */

/** The settings of «Belohnungen» (defaults until someone changes them). */
export function useRewards(): RewardSettings {
  const rewards = useData((s) => s.rewards);
  return useMemo(() => rewards ?? { ...DEFAULT_REWARDS, updatedAt: 0 }, [rewards]);
}

/** The wallet of a person (or an empty one). */
export function useWallet(learner: string | null | undefined): CoinWallet {
  const wallet = useData((s) => (learner ? s.wallets?.[learnerId(learner)] : undefined));
  return useMemo(() => wallet ?? emptyWallet(learner ? learnerId(learner) : '', learner ?? '', 0), [wallet, learner]);
}
