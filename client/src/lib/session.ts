import type { PublicUser } from '../../../shared/types.ts';
import { api, ApiError, onSubscriptionRequired } from './api.ts';
import { handleSessionExpired, syncNow } from './sync.ts';
import { useAuth } from '../store/auth.ts';
import { legalReady } from '../legal/operator.ts';
import { useData } from '../store/data.ts';
import { clearDocuments } from '../store/documents.ts';
import { useLock } from './lock.ts';
import { useLearnDraft } from '../store/learnDraft.ts';

/** Store the signed-in user and start syncing their data. */
export function signIn(user: PublicUser): void {
  const data = useData.getState();
  if (data.ownerId !== user.id) data.resetFor(user.id);
  useAuth.setState({ user });
  // Whoever just signed in showed the password or a passkey: the settings are open for a while.
  useLock.getState().unlock();
  void syncNow();
}

export async function register(input: {
  name: string;
  email: string;
  password: string;
  inviteCode?: string;
  /** Registering through a shared stack link. */
  shareId?: string;
  /** The version of the terms agreed to with the checkbox. */
  termsVersion?: string;
}): Promise<PublicUser> {
  const { user } = await api.register(input);
  signIn(user);
  return user;
}

export async function login(input: { email: string; password: string }): Promise<PublicUser> {
  const { user } = await api.login(input);
  signIn(user);
  return user;
}

export async function logout(): Promise<void> {
  await syncNow().catch(() => false);
  try {
    await api.logout();
  } catch {
    /* offline – the server session expires on its own */
  }
  useAuth.setState({ user: null });
  useLock.getState().lock();
  useData.getState().resetFor(null);
  clearDocuments();
  useLearnDraft.getState().setDraft(null);
}

/** The server says the subscription has ended: load the account again – the app then shows «Abo». */
onSubscriptionRequired(() => {
  const before = useAuth.getState().user;
  if (!before) return;
  api
    .me()
    .then(({ user }) => {
      if (useAuth.getState().user === before) keepUser(user);
    })
    .catch(() => undefined);
});

/**
 * Stores a fresh copy of the signed-in account – unless the person signed out (or switched accounts)
 * while the request was on its way; a late answer must not sign them in again.
 */
function keepUser(user: PublicUser): void {
  if (useAuth.getState().user?.id === user.id) useAuth.setState({ user });
}

/** Has the person agreed to the current terms? Accounts stored by older versions: yes until the server says. */
export function needsTerms(user: PublicUser | null, ready = legalReady()): boolean {
  return ready && !!user && user.termsAccepted === false;
}

/** May the person use the app? Accounts stored by older versions know nothing of the subscription. */
export function hasAccess(user: PublicUser | null): boolean {
  return !!user && user.access !== false;
}

/** Validate the stored session with the server (when online). */
export async function refreshSession(): Promise<void> {
  const before = useAuth.getState().user;
  if (!before || !navigator.onLine) return;
  try {
    const { user } = await api.me();
    // Changed meanwhile (e.g. the subscription was just confirmed): that answer is newer than this one.
    if (useAuth.getState().user !== before) return;
    keepUser(user);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) handleSessionExpired();
  }
}

export async function updateProfile(
  patch: Partial<{ name: string; email: string; avatar: string; color: string; password: string; passkeyHintDismissed: true }>,
): Promise<PublicUser> {
  const { user } = await api.updateAccount(patch);
  useAuth.setState({ user });
  return user;
}

export async function deleteAccount(password: string): Promise<void> {
  await api.deleteAccount({ password });
  useAuth.setState({ user: null });
  useLock.getState().lock();
  useData.getState().resetFor(null);
  clearDocuments();
  useLearnDraft.getState().setDraft(null);
}
