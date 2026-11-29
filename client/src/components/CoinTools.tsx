import { useEffect, useState } from 'react';
import type { CoinEvent } from '../../../shared/types.ts';
import { sound } from '../lib/audio.ts';
import { haptic } from '../lib/device.ts';
import { useData } from '../store/data.ts';
import { toast } from '../store/ui.ts';
import { Button, Sheet } from './ui.tsx';

/* Pieces of «Belohnungen» used on its page and on the page of a family member. */

export const coins = (n: number) => `${n.toLocaleString('de-CH')} ${n === 1 ? 'Münze' : 'Münzen'}`;

export function Stepper({ label, value, onChange, min = 0, max, step = 1, format }: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max: number;
  step?: number;
  format?: (value: number) => string;
}) {
  return (
    <div className="stepper-row">
      <span className="stepper-row__label">{label}</span>
      <div className="stepper" role="group" aria-label={label}>
        <button type="button" className="stepper__btn" aria-label={`${label}: weniger`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>
          −
        </button>
        <output className="stepper__value" aria-live="polite">
          {format ? format(value) : value}
        </output>
        <button type="button" className="stepper__btn" aria-label={`${label}: mehr`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>
          +
        </button>
      </div>
    </div>
  );
}

/** The latest coins earned and spent, newest first. */
export function CoinHistory({ history, limit = 12 }: { history: CoinEvent[]; limit?: number }) {
  const shown = [...history].reverse().slice(0, limit);
  return (
    <ul className="coin-history">
      {shown.map((event) => (
        <li key={event.id}>
          <span className={event.amount > 0 ? 'is-plus' : 'is-minus'}>
            {event.amount > 0 ? '+' : '−'}
            {Math.abs(event.amount)}
          </span>
          <span>{event.reason}</span>
          <small>{new Date(event.at).toLocaleDateString('de-CH', { day: 'numeric', month: 'short' })}</small>
        </li>
      ))}
    </ul>
  );
}

/** Parents give or take coins: quick amounts, or any amount typed in. */
export function GiftSheet({ learner, onClose }: { learner: string | null; onClose: () => void }) {
  const giftCoins = useData((s) => s.giftCoins);
  const [amount, setAmount] = useState('');
  useEffect(() => setAmount(''), [learner]);
  const custom = Math.min(10_000, Number.parseInt(amount, 10) || 0);

  const give = (n: number) => {
    if (!learner || n === 0) return;
    giftCoins(learner, n);
    if (n > 0) sound.coin();
    haptic(10);
    toast(n > 0 ? `${coins(n)} für ${learner} 🎁` : `${coins(-n)} von ${learner} abgezogen`);
    onClose();
  };

  return (
    <Sheet open={learner !== null} onClose={onClose} title={learner ? `Münzen für ${learner}` : ''}>
      <p className="sheet__text">Zum Beispiel als Belohnung für etwas, das nicht in der App passiert ist.</p>
      <div className="gift-grid">
        {[5, 10, 20, 50].map((n) => (
          <button key={n} type="button" className="gift-btn" onClick={() => give(n)}>
            +{n}
          </button>
        ))}
        {[5, 10].map((n) => (
          <button key={-n} type="button" className="gift-btn is-minus" onClick={() => give(-n)}>
            −{n}
          </button>
        ))}
      </div>
      <div className="gift-custom">
        <label className="gift-custom__field">
          <span>Anderer Betrag</span>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={amount}
            placeholder="z. B. 15"
            onChange={(e) => setAmount(e.target.value.replace(/\D/g, '').slice(0, 5))}
          />
        </label>
        <Button size="sm" disabled={custom === 0} onClick={() => give(custom)}>
          Geben
        </Button>
        <Button size="sm" variant="secondary" disabled={custom === 0} onClick={() => give(-custom)}>
          Abziehen
        </Button>
      </div>
    </Sheet>
  );
}
