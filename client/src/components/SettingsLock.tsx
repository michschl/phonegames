import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { api, errorMessage } from '../lib/api.ts';
import { sound } from '../lib/audio.ts';
import { haptic } from '../lib/device.ts';
import {
  afterWrongPin,
  hashCode,
  hasPin,
  isUnlocked,
  loadPinAttempts,
  lockMethods,
  newSalt,
  OPEN_MS,
  pinMatches,
  pinWait,
  savePinAttempts,
  useLock,
  validPin,
  type LockMethod,
} from '../lib/lock.ts';
import { confirmWithPasskey, PasskeyCancelled, passkeysSupported, prepareConfirm } from '../lib/passkeys.ts';
import { useAuth } from '../store/auth.ts';
import { useData, useRewards } from '../store/data.ts';
import { toast, useUi } from '../store/ui.ts';
import { Mascot } from './Brand.tsx';
import { Icon } from './Icon.tsx';
import { Page, Section } from './Layout.tsx';
import { Button, Sheet, TextField } from './ui.tsx';

/*
 * «Einstellungen» are protected: the pages inside <Protected> open with a passkey (offered first when the
 * account has one), with the PIN or with the password of the account – see lib/lock.ts.
 */

/** A page of the settings: shown while they are open, else the lock. */
export function Protected({ title, back, children }: { title: string; back?: string; children: ReactNode }) {
  const openUntil = useLock((s) => s.openUntil);
  const { pathname } = useLocation();
  const [, setTick] = useState(0);
  const open = isUnlocked(openUntil);

  // Going from page to page inside the settings keeps them open.
  useEffect(() => useLock.getState().touch(), [pathname]);

  // Closes when the time is over – also while a page is open.
  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(
      () => {
        if (isUnlocked(useLock.getState().openUntil)) setTick((n) => n + 1);
        else useLock.getState().lock();
      },
      Math.max(0, openUntil - Date.now()) + 50,
    );
    return () => window.clearTimeout(timer);
  }, [open, openUntil]);

  if (!open) {
    return (
      <Page title={title} back={back} className="lock-page">
        <LockScreen />
      </Page>
    );
  }
  return (
    // Working in the settings keeps them open, too (the wrapper takes no place in the layout).
    <div
      style={{ display: 'contents' }}
      onPointerDownCapture={() => {
        if (useLock.getState().openUntil - Date.now() < OPEN_MS - 30_000) useLock.getState().touch();
      }}
    >
      {children}
    </div>
  );
}

const METHOD_LABEL: Record<LockMethod, string> = {
  passkey: 'Passkey verwenden',
  pin: 'PIN eingeben',
  password: 'Passwort des Kontos verwenden',
};

function LockScreen() {
  const user = useAuth((s) => s.user);
  const rewards = useRewards();
  const online = useUi((s) => s.online);
  const unlock = useLock((s) => s.unlock);
  const pin = hasPin(rewards);
  const passkeys = user?.passkeys ?? 0;
  const methods = useMemo(() => lockMethods({ passkeys, passkeySupport: passkeysSupported(), pin }), [passkeys, pin]);
  const [chosen, setChosen] = useState<LockMethod | null>(null);
  const method = chosen && methods.includes(chosen) ? chosen : methods[0]!;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [attempts, setAttempts] = useState(loadPinAttempts);
  const [now, setNow] = useState(Date.now);
  const wait = pinWait(attempts, now);

  const opened = () => {
    sound.pop();
    haptic(12);
    unlock();
  };

  const withPasskey = async () => {
    setBusy(true);
    setError(null);
    try {
      await confirmWithPasskey();
      opened();
    } catch (err) {
      if (!(err instanceof PasskeyCancelled)) setError(err instanceof Error ? err.message : errorMessage(err));
    } finally {
      setBusy(false);
      prepareConfirm();
    }
  };

  // A passkey is the way in by default: its dialog opens right away – unless the settings were just locked.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (method === 'passkey' && !useLock.getState().quiet) void withPasskey();
    else prepareConfirm();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // Leaving the lock screen: the next visit may ask for the passkey by itself again.
  useEffect(() => () => useLock.setState({ quiet: false }), []);

  // Counts down the wait after too many wrong PINs.
  useEffect(() => {
    if (wait === 0) return;
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, [wait > 0]); // eslint-disable-line react-hooks/exhaustive-deps

  const tryPin = () => {
    if (wait > 0) return;
    if (pinMatches(rewards, code)) {
      savePinAttempts(null);
      opened();
      return;
    }
    const next = afterWrongPin(attempts);
    savePinAttempts(next);
    setAttempts(next);
    setNow(Date.now());
    sound.fail();
    haptic([30, 40, 30]);
    setError('Der PIN stimmt nicht.');
    setCode('');
  };

  const tryPassword = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.checkPassword(password);
      opened();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const choose = (next: LockMethod) => {
    setChosen(next);
    setError(null);
    setCode('');
    setPassword('');
  };

  return (
    <div className="reward-lock settings-lock">
      <Mascot size={110} mood="wink" />
      <p className="reward-lock__title">Geschützt</p>
      <p className="reward-lock__text">Familie, Münzen und Konto sind geschützt – damit Kinder nichts verstellen.</p>

      {method === 'passkey' && (
        <div className="reward-lock__form">
          <Button size="lg" block icon="key" loading={busy} onClick={() => void withPasskey()}>
            Mit Passkey öffnen
          </Button>
          <p className="settings-lock__hint">Face ID, Fingerabdruck oder der Code deines Geräts.</p>
          {error && <p className="notice notice--error">{error}</p>}
        </div>
      )}

      {method === 'pin' && (
        <form
          className="reward-lock__form"
          onSubmit={(e) => {
            e.preventDefault();
            tryPin();
          }}
        >
          <TextField
            label="PIN"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            value={code}
            onChange={(e) => {
              setError(null);
              setCode(e.target.value.replace(/\D/g, '').slice(0, 8));
            }}
            error={wait > 0 ? null : error}
            autoFocus
          />
          {wait > 0 && (
            <p className="notice notice--warn" role="status">
              Zu viele Versuche. Warte {wait >= 90 ? `${Math.ceil(wait / 60)} Minuten` : `${wait} Sekunden`} – oder öffne mit dem Passwort des Kontos.
            </p>
          )}
          <Button type="submit" size="lg" block icon="lock" disabled={code.length < 4 || wait > 0}>
            Öffnen
          </Button>
        </form>
      )}

      {method === 'password' && (
        <form
          className="reward-lock__form"
          onSubmit={(e) => {
            e.preventDefault();
            void tryPassword();
          }}
        >
          <TextField
            label="Passwort des Kontos"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => {
              setError(null);
              setPassword(e.target.value);
            }}
            error={error}
            autoFocus={chosen === 'password'}
          />
          {!online && <p className="notice notice--warn">Das Passwort prüft der Server – dafür brauchst du Internet.</p>}
          <Button type="submit" size="lg" block icon="lock" loading={busy} disabled={!password || !online}>
            Öffnen
          </Button>
        </form>
      )}

      {methods.length > 1 && (
        <div className="settings-lock__others">
          {methods
            .filter((m) => m !== method)
            .map((m) => (
              <button key={m} type="button" className="link-btn" onClick={() => choose(m)}>
                {METHOD_LABEL[m]}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

/** Sets or changes the PIN. */
function PinSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const saveRewards = useData((s) => s.saveRewards);
  const [first, setFirst] = useState('');
  const [second, setSecond] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setFirst('');
    setSecond('');
    setError(null);
  }, [open]);

  const save = () => {
    if (!validPin(first)) return setError('Der PIN braucht 4 bis 8 Ziffern.');
    if (first !== second) return setError('Die beiden PINs sind nicht gleich.');
    const salt = newSalt();
    saveRewards({ codeHash: hashCode(first, salt), codeSalt: salt });
    savePinAttempts(null);
    sound.pop();
    toast('PIN gespeichert – er gilt auf allen Geräten.', { tone: 'success' });
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="PIN festlegen">
      <form
        className="reward-lock__form"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <p className="sheet__text">4 bis 8 Ziffern. Der PIN öffnet die Einstellungen auf allen Geräten – auch ohne Internet.</p>
        <TextField
          label="Neuer PIN"
          type="password"
          inputMode="numeric"
          autoComplete="new-password"
          value={first}
          onChange={(e) => {
            setError(null);
            setFirst(e.target.value.replace(/\D/g, '').slice(0, 8));
          }}
        />
        <TextField
          label="PIN wiederholen"
          type="password"
          inputMode="numeric"
          autoComplete="new-password"
          value={second}
          onChange={(e) => {
            setError(null);
            setSecond(e.target.value.replace(/\D/g, '').slice(0, 8));
          }}
          error={error}
        />
        <Button type="submit" block icon="lock">
          PIN speichern
        </Button>
      </form>
    </Sheet>
  );
}

/** «Schutz» in the settings: how they open, the PIN, and locking them right now. */
export function ProtectionSettings() {
  const user = useAuth((s) => s.user);
  const rewards = useRewards();
  const saveRewards = useData((s) => s.saveRewards);
  const lock = useLock((s) => s.lock);
  const [sheet, setSheet] = useState(false);
  const pin = hasPin(rewards);
  const passkeys = user?.passkeys ?? 0;

  return (
    <Section title="Schutz">
      <p className="section-note">
        {passkeys > 0
          ? `Die Einstellungen öffnen sich mit deinem Passkey${pin ? ' – oder mit dem PIN' : ''}. Das Passwort des Kontos geht immer.`
          : pin
            ? 'Die Einstellungen öffnen sich mit dem PIN – oder mit dem Passwort des Kontos.'
            : 'Die Einstellungen öffnen sich mit dem Passwort des Kontos. Schneller geht es mit einem Passkey oder einem PIN.'}
      </p>
      <div className="list">
        <button type="button" className="list__item" onClick={() => setSheet(true)}>
          <Icon name="shield" />
          <span className="list__label">
            {pin ? 'PIN ändern' : 'PIN festlegen'}
            <small className="list__sub">{pin ? 'Gilt auf allen Geräten, auch ohne Internet.' : '4 bis 8 Ziffern – öffnet auch ohne Internet.'}</small>
          </span>
          <Icon name="next" size={18} />
        </button>
        {pin && (
          <button
            type="button"
            className="list__item"
            onClick={() => {
              saveRewards({ codeHash: '', codeSalt: '' });
              toast('PIN entfernt.');
            }}
          >
            <Icon name="x" />
            <span className="list__label">PIN entfernen</span>
          </button>
        )}
        <button type="button" className="list__item" onClick={lock}>
          <Icon name="lock" />
          <span className="list__label">
            Jetzt sperren
            <small className="list__sub">Sonst nach 10 Minuten – oder wenn die App eine Weile im Hintergrund war.</small>
          </span>
        </button>
      </div>
      <PinSheet open={sheet} onClose={() => setSheet(false)} />
    </Section>
  );
}
