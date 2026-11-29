import { z } from 'zod';
import { LIMITS } from '../../shared/types.ts';

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Ungültige Farbe.');
const timestamp = z.number().int().nonnegative();
const id = z.string().regex(/^[A-Za-z0-9_-]{6,64}$/, 'Ungültige ID.');

export const nameSchema = z
  .string()
  .trim()
  .min(1, 'Bitte gib einen Namen ein.')
  .max(LIMITS.nameMax, `Der Name darf höchstens ${LIMITS.nameMax} Zeichen lang sein.`);

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Die E-Mail-Adresse ist zu lang.')
  .pipe(z.email('Bitte gib eine gültige E-Mail-Adresse ein.'));

export const passwordSchema = z
  .string()
  .min(LIMITS.passwordMin, `Das Passwort muss mindestens ${LIMITS.passwordMin} Zeichen lang sein.`)
  .max(LIMITS.passwordMax, 'Das Passwort ist zu lang.');

const avatarSchema = z.string().min(1).max(16);

export const registerSchema = z.object({
  name: nameSchema,
  email: emailSchema,
  password: passwordSchema,
  inviteCode: z.string().max(64, 'Der Einladungscode ist zu lang.').optional(),
  /** Registering through a shared stack link (counted for its owner). */
  shareId: z.string().regex(/^[A-Za-z0-9_-]{10,64}$/).optional(),
  /** The version of the terms of use and privacy notice agreed to (shared/legal.ts). Older apps send none. */
  termsVersion: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ungültige Version.').optional(),
});

export const acceptTermsSchema = z.object({
  version: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ungültige Version.'),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Bitte gib dein Passwort ein.').max(LIMITS.passwordMax),
});

export const updateAccountSchema = z.object({
  name: nameSchema.optional(),
  email: emailSchema.optional(),
  avatar: avatarSchema.optional(),
  color: hexColor.optional(),
  /** Hide the passkey hint on the home screen for good. */
  passkeyHintDismissed: z.literal(true).optional(),
  /** Required when the e-mail address changes. */
  password: z.string().max(LIMITS.passwordMax).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Bitte gib dein aktuelles Passwort ein.').max(LIMITS.passwordMax),
  newPassword: passwordSchema,
});

export const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Bitte bestätige mit deinem Passwort.').max(LIMITS.passwordMax),
});

const playerSchema = z.object({
  id,
  name: nameSchema,
  color: hexColor,
});

const groupSchema = z.object({
  id,
  name: z.string().trim().min(1, 'Die Gruppe braucht einen Namen.').max(LIMITS.groupNameMax),
  emoji: avatarSchema,
  players: z.array(playerSchema).max(LIMITS.playersPerGroup),
  createdAt: timestamp,
  updatedAt: timestamp,
  deleted: z.boolean(),
});

const libraryItemSchema = z.object({
  gameId: z.string().regex(/^[a-z0-9-]{1,40}$/, 'Ungültige Spiel-ID.'),
  addedAt: timestamp,
  updatedAt: timestamp,
  deleted: z.boolean(),
});

const cardText = z.string().trim().min(1).max(LIMITS.cardText);

const learnCardSchema = z.object({
  id,
  kind: z.enum(['translation', 'definition', 'qa', 'number', 'cloze']),
  prompt: cardText,
  answer: cardText,
  accepted: z.array(cardText).max(10),
  distractors: z.array(cardText).max(3),
});

const learnModeSchema = z.enum(['blitz', 'duell', 'kasten', 'schaetzen', 'luecke']);

const learnStackSchema = z.object({
  id,
  title: z.string().trim().min(1, 'Der Stapel braucht einen Titel.').max(LIMITS.stackTitleMax),
  subject: z.string().trim().max(40),
  languages: z.array(z.string().regex(/^[a-z]{2,3}$/)).max(2),
  cards: z.array(learnCardSchema).max(LIMITS.cardsPerStack),
  suggestedModes: z.array(learnModeSchema).max(5),
  source: z.enum(['photo', 'text', 'shared']),
  createdAt: timestamp,
  updatedAt: timestamp,
  deleted: z.boolean(),
});

const learnProgressSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{6,100}$/, 'Ungültige ID.'),
  stackId: id,
  player: nameSchema,
  cards: z
    .record(id, z.object({ box: z.number().int().min(1).max(5), due: timestamp }))
    .refine((cards) => Object.keys(cards).length <= LIMITS.cardsPerStack, 'Zu viele Karten.'),
  // Older app versions do not send learning days yet.
  days: z
    .array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ungültiges Datum.'))
    .max(LIMITS.learnDays)
    .default([]),
  removed: z.boolean().optional(),
  updatedAt: timestamp,
  deleted: z.boolean(),
});

export const shareSchema = z.object({
  stackId: id,
  title: learnStackSchema.shape.title,
  subject: learnStackSchema.shape.subject,
  languages: learnStackSchema.shape.languages,
  cards: z.array(learnCardSchema).min(1, 'Der Stapel hat keine Karten.').max(LIMITS.cardsPerStack),
  suggestedModes: learnStackSchema.shape.suggestedModes,
});

export const shareIdSchema = z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{10,64}$/, 'Ungültiger Link.') });

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ungültiges Datum.');

export const topicGoalSchema = z.object({
  id,
  text: z.string().trim().min(1, 'Ein Lernziel ist leer.').max(LIMITS.goalText),
  content: z.string().trim().max(LIMITS.goalContent),
});

const learnTopicSchema = z.object({
  id,
  title: z.string().trim().min(1, 'Das Thema braucht einen Titel.').max(LIMITS.stackTitleMax),
  subject: z.string().trim().max(40),
  level: z.string().trim().max(40),
  goals: z.array(topicGoalSchema).max(LIMITS.goalsPerTopic),
  notes: z.string().max(LIMITS.topicNotes),
  examDate: isoDay.nullable(),
  source: z.enum(['photo', 'text']),
  createdAt: timestamp,
  updatedAt: timestamp,
  deleted: z.boolean(),
});

const familyMemberSchema = z.object({
  id,
  name: nameSchema,
  avatar: z.string().max(16),
  color: hexColor,
  dailyMax: z.number().int().min(0).max(1000).nullable().default(null),
  createdAt: timestamp,
  updatedAt: timestamp,
  deleted: z.boolean(),
});

export const syncSchema = z.object({
  library: z.array(libraryItemSchema).max(LIMITS.library * 2),
  groups: z.array(groupSchema).max(LIMITS.groups * 2),
  // Older app versions do not send learning stacks yet.
  stacks: z.array(learnStackSchema).max(LIMITS.stacks * 2).default([]),
  progress: z.array(learnProgressSchema).max(LIMITS.stacks * 2 * LIMITS.playersPerGroup).default([]),
  topics: z.array(learnTopicSchema).max(LIMITS.topics * 2).default([]),
  // Checked loosely here and cleaned in shared/coins.ts (cleanWallet, cleanRewards).
  wallets: z
    .array(
      z.object({
        id: z.string().min(1).max(64),
        learner: z.string().max(LIMITS.nameMax),
        earned: z.record(z.string().max(64), z.number()),
        spent: z.record(z.string().max(64), z.number()),
        history: z.array(z.object({ id: z.string().max(64), at: z.number(), amount: z.number(), reason: z.string().max(200) })).max(LIMITS.walletHistory * 2),
        unlocks: z.array(z.string().max(40)).max(LIMITS.walletUnlocks * 2),
        best: z.record(z.string().max(40), z.number()),
        tally: z.record(z.string().max(40), z.record(z.string().max(64), z.number())).optional(),
        activity: z.record(z.string().max(10), z.record(z.string().max(64), z.record(z.string().max(12), z.number()))).optional(),
        updatedAt: timestamp,
        deleted: z.boolean(),
      }),
    )
    .max(LIMITS.wallets * 2)
    .default([]),
  rewards: z
    .object({
      enabled: z.boolean(),
      codeHash: z.string().max(128),
      codeSalt: z.string().max(64),
      perCard: z.number(),
      perPoint: z.number(),
      dailyMax: z.number(),
      pricePerRound: z.number(),
      arena: z.boolean().default(true),
      updatedAt: timestamp,
    })
    .nullable()
    .default(null),
  // Older app versions know no family.
  family: z.array(familyMemberSchema).max(LIMITS.family * 4).default([]),
});

/* ---------------------------------------------------------------- passkeys */

const base64url = z.string().regex(/^[A-Za-z0-9_-]+$/, 'Ungültige Daten.').max(4096);

/** Shape of a WebAuthn credential (JSON) – the details are verified by SimpleWebAuthn. */
const credentialSchema = z
  .object({
    id: base64url,
    rawId: base64url,
    type: z.literal('public-key'),
    response: z.record(z.string(), z.unknown()),
    clientExtensionResults: z.record(z.string(), z.unknown()).default({}),
    authenticatorAttachment: z.string().max(40).optional(),
  })
  .loose();

export const passkeyResponseSchema = z.object({ response: credentialSchema });
