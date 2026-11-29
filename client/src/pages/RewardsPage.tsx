import { useMemo, useState } from 'react';
import { balance } from '../../../shared/coins.ts';
import type { CoinWallet } from '../../../shared/types.ts';
import { CoinHistory, coins, GiftSheet, Stepper } from '../components/CoinTools.tsx';
import { Fold } from '../components/Fold.tsx';
import { Icon } from '../components/Icon.tsx';
import { Page, Section } from '../components/Layout.tsx';
import { Avatar, Toggle } from '../components/ui.tsx';
import { learnerColor, learnerId } from '../lib/learners.ts';
import { useData, useRewards } from '../store/data.ts';
import { useLearners } from '../store/learners.ts';

/*
 * «Belohnungen» (/belohnungen): coins for learning, spent on «Allein spielen». Usually set up by parents
 * for younger children; older children with an account of their own leave it off – or use it as their own
 * incentive. Part of the protected settings (see components/SettingsLock.tsx).
 */

function WalletRow({ name, color, wallet, onGift }: { name: string; color: string; wallet: CoinWallet | undefined; onGift: () => void }) {
  const history = wallet?.history ?? [];
  return (
    <li className="wallet-row">
      <div className="wallet-row__head">
        <Avatar name={name} color={color} size={38} />
        <span className="wallet-row__name">{name}</span>
        <span className="coin-pill" aria-label={`${name} hat ${coins(balance(wallet))}`}>
          <span aria-hidden="true">🪙</span> {balance(wallet)}
        </span>
        <IconButtonSmall label={`Münzen für ${name} ändern`} onClick={onGift} />
      </div>
      {history.length > 0 && (
        <Fold title="Verlauf" icon="clock">
          <CoinHistory history={history} />
        </Fold>
      )}
    </li>
  );
}

function IconButtonSmall({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="icon-btn icon-btn--small" aria-label={label} title={label} onClick={onClick}>
      <Icon name="plus" size={18} />
    </button>
  );
}

export function RewardsPage() {
  const rewards = useRewards();
  const saveRewards = useData((s) => s.saveRewards);
  const wallets = useData((s) => s.wallets);
  const learners = useLearners();
  const [gift, setGift] = useState<string | null>(null);

  // Everybody of «Wer lernt?» and everybody who has coins.
  const people = useMemo(() => {
    const list = learners.map((l) => ({ name: l.name, color: l.color }));
    for (const wallet of Object.values(wallets ?? {})) {
      if (!wallet.deleted && !list.some((p) => learnerId(p.name) === wallet.id)) list.push({ name: wallet.learner, color: learnerColor(wallet.learner) });
    }
    return list;
  }, [learners, wallets]);

  return (
    <Page
      title="Belohnungen"
      subtitle="Münzen fürs Lernen"
      back="/konto"
      className="rewards-page"
    >
      <div className="reward-intro">
        <span className="reward-intro__coin" aria-hidden="true">
          🪙
        </span>
        <p>
          Wer lernt, verdient Münzen – im Kartenkasten, im Lückentext und mit Aufgaben. Mit den Münzen spielt man «Allein spielen»: Eine Runde
          kostet ein paar Münzen, ein schnelleres Auto mehr.
        </p>
      </div>

      <div className="list">
        <div className="list__item list__item--toggle">
          <Toggle
            label="Münzen fürs Lernen"
            description={rewards.enabled ? 'An – Spielen kostet Münzen.' : 'Aus – alle Spiele von «Allein spielen» sind frei.'}
            checked={rewards.enabled}
            onChange={(enabled) => saveRewards({ enabled })}
          />
        </div>
      </div>
      <p className="settings-panel__hint reward-who">
        Für jüngere Kinder schalten meist die Eltern die Münzen ein. Bei Jugendlichen bleiben sie oft aus – oder dienen als eigener
        Ansporn.
      </p>

      {rewards.enabled && (
        <>
          <Section title="Verdienen">
            <div className="settings-panel">
              <Stepper label="Pro gewusste Karte oder Lücke" value={rewards.perCard} max={5} onChange={(perCard) => saveRewards({ perCard })} format={coins} />
              <Stepper label="Pro Punkt in Aufgaben" value={rewards.perPoint} max={5} onChange={(perPoint) => saveRewards({ perPoint })} format={coins} />
              <Stepper
                label="Höchstens pro Tag"
                value={rewards.dailyMax}
                max={300}
                step={10}
                onChange={(dailyMax) => saveRewards({ dailyMax })}
                format={(n) => (n === 0 ? 'ohne Grenze' : coins(n))}
              />
            </div>
          </Section>
          <Section title="Ausgeben">
            <div className="settings-panel">
              <Stepper label="Eine Runde «Allein spielen»" value={rewards.pricePerRound} max={30} onChange={(pricePerRound) => saveRewards({ pricePerRound })} format={coins} />
              <p className="settings-panel__hint">Im Phoni-Rennen gibt es schnellere Autos zu kaufen (30, 60 und 120 Münzen).</p>
            </div>
          </Section>
        </>
      )}

      <Section title="Arena (ab 13)">
        <div className="list">
          <div className="list__item list__item--toggle">
            <Toggle
              label="Arena anzeigen"
              description={rewards.arena ? '3D-Spiele für Jugendliche – im Tab «Spiele» und unter «Entdecken».' : 'Ausgeblendet – auf allen Geräten dieses Kontos.'}
              checked={rewards.arena}
              onChange={(arena) => saveRewards({ arena })}
            />
          </div>
        </div>
      </Section>

      <Section title="Kontostand">
        {people.length === 0 ? (
          <p className="learn-hub__calm">Noch niemand. Wer im Lernen unter «Wer lernt?» steht, erscheint hier.</p>
        ) : (
          <ul className="wallet-list">
            {people.map((person) => (
              <WalletRow
                key={person.name}
                name={person.name}
                color={person.color}
                wallet={wallets?.[learnerId(person.name)]}
                onGift={() => setGift(person.name)}
              />
            ))}
          </ul>
        )}
      </Section>

      <GiftSheet learner={gift} onClose={() => setGift(null)} />
    </Page>
  );
}
