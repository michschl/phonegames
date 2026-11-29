import { create } from 'zustand';
import type { RewardSettings } from '../../../shared/types.ts';

/*
 * The lock of «Einstellungen»: family, coins, account and app settings open with a passkey, with the PIN
 * or with the password of the account – so children do not change them or give themselves coins. It is a
 * lock on the device, not a second password: the PIN is short and checked on the device (also offline),
 * with a hash so it is not readable in the data. The PIN is stored with «Belohnungen» (RewardSettings),
 * where it once only protected the coins – so it is the same on every device.
 */

/** Hash of a PIN with its salt (FNV-1a, many rounds – deterministic on every device). */
export function hashCode(code: string, salt: string): string {
  const text = `${salt}:${code.trim()}`;
  let a = 0x811c9dc5;
  let b = 0x9747b28c;
  for (let round = 0; round < 3000; round++) {
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      a = Math.imul(a ^ c, 16777619);
      b = Math.imul(b ^ (c + round), 0x5bd1e995);
      b ^= b >>> 15;
    }
  }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}

export function newSalt(): string {
  return Math.random().toString(36).slice(2, 12);
}

export function hasPin(rewards: Pick<RewardSettings, 'codeHash'>): boolean {
  return rewards.codeHash !== '';
}

export function pinMatches(rewards: Pick<RewardSettings, 'codeHash' | 'codeSalt'>, pin: string): boolean {
  return hasPin(rewards) && hashCode(pin, rewards.codeSalt) === rewards.codeHash;
}

/** A PIN: 4 to 8 digits. */
export function validPin(pin: string): boolean {
  return /^\d{4,8}$/.test(pin.trim());
}

/* ------------------------------------------------------------ open or not */

/** Opened – for 10 minutes; every protected page visited meanwhile starts the time anew. */
export const OPEN_MS = 10 * 60 * 1000;
/** Away from the app for longer than this (the phone was handed on): locked again. */
export const AWAY_MS = 60 * 1000;

const STORE_KEY = 'phonegames-settings-open';

/** Kept for the tab only: reloading the page does not lock, closing the app does. */
function stored(): number {
  try {
    const value = Number(window.sessionStorage.getItem(STORE_KEY));
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
}

function store(openUntil: number): void {
  try {
    if (openUntil > 0) window.sessionStorage.setItem(STORE_KEY, String(openUntil));
    else window.sessionStorage.removeItem(STORE_KEY);
  } catch {
    /* private mode – the lock then closes on every reload */
  }
}

interface LockState {
  openUntil: number;
  /** Locked by hand or by the clock while the page was open – then no passkey dialog pops up by itself. */
  quiet: boolean;
  unlock(): void;
  /** Still in the settings: the time starts anew. */
  touch(): void;
  lock(): void;
}

export const useLock = create<LockState>()((set, get) => ({
  openUntil: typeof window === 'undefined' ? 0 : stored(),
  quiet: false,
  unlock: () => {
    const openUntil = Date.now() + OPEN_MS;
    store(openUntil);
    set({ openUntil, quiet: false });
  },
  touch: () => {
    if (!isUnlocked(get().openUntil)) return;
    const openUntil = Date.now() + OPEN_MS;
    store(openUntil);
    set({ openUntil });
  },
  lock: () => {
    store(0);
    set({ openUntil: 0, quiet: true });
  },
}));

export function isUnlocked(openUntil: number, now = Date.now()): boolean {
  return openUntil > now;
}

let watching = false;

/** Locks again when the app was in the background for a while. Called once when the app starts. */
export function watchLock(): void {
  if (watching || typeof document === 'undefined') return;
  watching = true;
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hiddenAt = Date.now();
    else if (hiddenAt > 0 && Date.now() - hiddenAt > AWAY_MS && isUnlocked(useLock.getState().openUntil)) useLock.getState().lock();
  });
}

/* ------------------------------------------------------------------- ways */

export type LockMethod = 'passkey' | 'pin' | 'password';

/**
 * The ways to open the settings; the first is the one offered: a passkey when the account has one (and
 * this browser can use it), else the PIN, else the password of the account.
 */
export function lockMethods(input: { passkeys: number; passkeySupport: boolean; pin: boolean }): LockMethod[] {
  const list: LockMethod[] = [];
  if (input.passkeys > 0 && input.passkeySupport) list.push('passkey');
  if (input.pin) list.push('pin');
  list.push('password');
  return list;
}

/* ----------------------------------------------------------- wrong PINs */

export interface PinAttempts {
  fails: number;
  /** No further try before this time. */
  until: number;
}

const FREE_TRIES = 5;

/** After five wrong PINs every further one costs a wait: 30 seconds, then a minute, two … up to 15 minutes. */
export function afterWrongPin(state: PinAttempts, now = Date.now()): PinAttempts {
  const fails = state.fails + 1;
  const wait = fails < FREE_TRIES ? 0 : Math.min(15 * 60_000, 30_000 * 2 ** (fails - FREE_TRIES));
  return { fails, until: wait > 0 ? now + wait : 0 };
}

/** Seconds until the PIN can be tried again (0 = now). */
export function pinWait(state: PinAttempts, now = Date.now()): number {
  return Math.max(0, Math.ceil((state.until - now) / 1000));
}

const ATTEMPTS_KEY = 'phonegames-pin-attempts';

export function loadPinAttempts(): PinAttempts {
  try {
    const raw = JSON.parse(window.localStorage.getItem(ATTEMPTS_KEY) ?? 'null') as Partial<PinAttempts> | null;
    if (raw && typeof raw.fails === 'number' && typeof raw.until === 'number') return { fails: raw.fails, until: raw.until };
  } catch {
    /* nothing stored */
  }
  return { fails: 0, until: 0 };
}

export function savePinAttempts(state: PinAttempts | null): void {
  try {
    if (state) window.localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(state));
    else window.localStorage.removeItem(ATTEMPTS_KEY);
  } catch {
    /* not kept – the wait then only holds until the page is loaded again */
  }
}
