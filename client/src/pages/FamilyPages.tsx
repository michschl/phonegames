import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { balance } from '../../../shared/coins.ts';
import { LIMITS, type CoinWallet, type FamilyMember, type TaskDocKind } from '../../../shared/types.ts';
import { getArenaGame } from '../arena/registry.ts';
import { CoinHistory, coins, GiftSheet, Stepper } from '../components/CoinTools.tsx';
import { Fold } from '../components/Fold.tsx';
import { Icon } from '../components/Icon.tsx';
import { Page, Section } from '../components/Layout.tsx';
import { Avatar, Button, EmptyState, IconButton, Sheet, TextField, Toggle } from '../components/ui.tsx';
import { getGame } from '../games/registry.ts';
import { sound } from '../lib/audio.ts';
import { haptic } from '../lib/device.ts';
import { memberNameError, suggestMembers } from '../lib/family.ts';
import {
  activityRows,
  badgeFacts,
  badges,
  coinStatus,
  dayLabel,
  describeDay,
  docResults,
  isActive,
  learningDays,
  stackInsights,
  sumActivity,
  togetherRows,
  type ActivityRow,
} from '../lib/insights.ts';
import { learnStreak } from '../lib/learn.ts';
import { learnerId } from '../lib/learners.ts';
import { AVATAR_EMOJIS, PLAYER_COLORS } from '../lib/util.ts';
import { getSoloGame } from '../solo/registry.ts';
import { LEVEL_LABEL, type SoloLevel } from '../solo/types.ts';
import { useAuth } from '../store/auth.ts';
import { useData, useFamily, useMember, useRewards } from '../store/data.ts';
import { loadDocuments, useDocuments } from '../store/documents.ts';
import { useLearners } from '../store/learners.ts';
import { toast, useUi } from '../store/ui.ts';

/*
 * The family in the settings: who belongs to it (FamilySection, on «Einstellungen») and a page per person
 * (/familie/:memberId) where parents see what the person did, learned and achieved, and look after their
 * coins. Both are behind the lock of the settings.
 */

const KIND_LABEL: Record<TaskDocKind, string> = { quiz: 'Wissenstest', tasks: 'Übungsaufgaben', exam: 'Probeprüfung' };

/* ------------------------------------------------------------ the family */

/** «3 von 7 Tagen aktiv · 🔥 3» – what the list says about a person. */
function useWeekLine(member: FamilyMember): string {
  const wallet = useData((s) => s.wallets?.[learnerId(member.name)]);
  const progress = useData((s) => s.progress);
  return useMemo(() => {
    const all = Object.values(progress);
    const week = sumActivity(activityRows(wallet, learningDays(all, member.name), 7));
    const streak = learnStreak(all, member.name).days;
    if (week.days === 0) return 'Diese Woche noch nichts';
    return `Diese Woche an ${week.days} von 7 Tagen aktiv${streak > 1 ? ` · 🔥 ${streak}` : ''}`;
  }, [wallet, progress, member.name]);
}

function MemberRow({ member, coinsOn }: { member: FamilyMember; coinsOn: boolean }) {
  const line = useWeekLine(member);
  const wallet = useData((s) => s.wallets?.[learnerId(member.name)]);
  return (
    <Link to={`/familie/${member.id}`} className="list__item family-row" viewTransition>
      <Avatar name={member.name} color={member.color} emoji={member.avatar || undefined} size={38} />
      <span className="list__label">
        {member.name}
        <small className="list__sub">{line}</small>
      </span>
      {coinsOn && (
        <span className="coin-pill coin-pill--small" aria-label={`${coins(balance(wallet))}`}>
          <span aria-hidden="true">🪙</span> {balance(wallet)}
        </span>
      )}
      <Icon name="next" size={18} />
    </Link>
  );
}

/** «Familie» on the settings page: the people, a way to add one, and the coins. */
export function FamilySection() {
  const family = useFamily();
  const rewards = useRewards();
  const [adding, setAdding] = useState(false);
  return (
    <Section title="Familie">
      <p className="section-note">
        {family.length === 0
          ? 'Erfasse, wer zur Familie gehört. Bei jedem Spiel wählst du dann die ganze Familie oder einzelne Personen – und siehst hier, was jede Person gelernt und gespielt hat.'
          : 'Tippe eine Person an: Aktivität, Erfolge, Lernfortschritt und Münzen.'}
      </p>
      <div className="list">
        {family.map((member) => (
          <MemberRow key={member.id} member={member} coinsOn={rewards.enabled} />
        ))}
        {family.length < LIMITS.family && (
          <button type="button" className="list__item" onClick={() => setAdding(true)}>
            <Icon name="plus" />
            <span className="list__label">Person hinzufügen</span>
          </button>
        )}
        <Link to="/belohnungen" className="list__item" viewTransition>
          <span className="list__coin" aria-hidden="true">
            🪙
          </span>
          <span className="list__label">
            Belohnungen
            <small className="list__sub">{rewards.enabled ? `Münzen fürs Lernen: an · ${rewards.pricePerRound} pro Runde` : 'Münzen fürs Lernen: aus'}</small>
          </span>
          <Icon name="next" size={18} />
        </Link>
      </div>
      <MemberSheet open={adding} onClose={() => setAdding(false)} />
    </Section>
  );
}

function Looks({ avatar, color, onAvatar, onColor }: { avatar: string; color: string; onAvatar: (emoji: string) => void; onColor: (color: string) => void }) {
  return (
    <>
      <div className="emoji-grid" role="radiogroup" aria-label="Bild">
        <button type="button" role="radio" aria-checked={avatar === ''} className={`emoji-btn emoji-btn--text ${avatar === '' ? 'is-active' : ''}`} onClick={() => onAvatar('')}>
          Aa
        </button>
        {AVATAR_EMOJIS.map((emoji) => (
          <button key={emoji} type="button" role="radio" aria-checked={avatar === emoji} className={`emoji-btn ${avatar === emoji ? 'is-active' : ''}`} onClick={() => onAvatar(emoji)}>
            {emoji}
          </button>
        ))}
      </div>
      <div className="color-row" role="radiogroup" aria-label="Farbe">
        {PLAYER_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={color === c}
            className={`color-dot ${color === c ? 'is-active' : ''}`}
            style={{ '--c': c } as CSSProperties}
            aria-label={`Farbe ${c}`}
            onClick={() => onColor(c)}
          />
        ))}
      </div>
    </>
  );
}

/** Adds a person – or, with `member`, changes how they look and takes them out of the family. */
function MemberSheet({ open, onClose, member }: { open: boolean; onClose: () => void; member?: FamilyMember }) {
  const family = useFamily();
  const addMember = useData((s) => s.addMember);
  const updateMember = useData((s) => s.updateMember);
  const removeMember = useData((s) => s.removeMember);
  const wallets = useData((s) => s.wallets);
  const learners = useLearners();
  const self = useAuth((s) => s.user?.name);
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [avatar, setAvatar] = useState('');
  const [color, setColor] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName('');
    setAvatar('');
    setColor(null);
    setError(null);
  }, [open]);

  const suggestions = useMemo(
    () => (member ? [] : suggestMembers({ family, self, learners: learners.map((l) => l.name), wallets: Object.values(wallets ?? {}) })),
    [member, family, self, learners, wallets],
  );
  // The colour the person already has in the app, else the next free one.
  const known = learners.find((l) => l.name.toLowerCase() === name.trim().toLowerCase())?.color;
  const free = PLAYER_COLORS.find((c) => !family.some((m) => m.color === c)) ?? PLAYER_COLORS[family.length % PLAYER_COLORS.length]!;
  const shownColor = color ?? known ?? free;

  if (member) {
    return (
      <Sheet open={open} onClose={onClose} title={member.name}>
        <div className="avatar-preview">
          <Avatar name={member.name} color={member.color} emoji={member.avatar || undefined} size={96} />
        </div>
        <Looks avatar={member.avatar} color={member.color} onAvatar={(a) => updateMember(member.id, { avatar: a })} onColor={(c) => updateMember(member.id, { color: c })} />
        <p className="sheet__text family-sheet__note">
          Am Namen hängen Kartenkasten, Münzen und Rekorde – er lässt sich darum nicht ändern.
        </p>
        <div className="sheet__actions">
          <Button block onClick={onClose}>
            Fertig
          </Button>
          <Button
            block
            variant="ghost"
            icon="trash"
            onClick={() => {
              removeMember(member.id);
              onClose();
              navigate('/konto', { replace: true, viewTransition: true });
              toast(`${member.name} gehört nicht mehr zur Familie.`, {
                duration: 6500,
                action: { label: 'Rückgängig', onClick: () => useData.getState().restoreMember(member) },
              });
            }}
          >
            Aus der Familie entfernen
          </Button>
        </div>
      </Sheet>
    );
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const problem = memberNameError(family, name);
    if (problem) return setError(problem);
    const added = addMember({ name, avatar, color: shownColor });
    if (!added) return;
    sound.pop();
    haptic(10);
    toast(`${added.name} gehört jetzt zur Familie.`, { tone: 'success' });
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Person hinzufügen">
      <form className="form" onSubmit={submit}>
        <TextField
          label="Name"
          icon="user"
          value={name}
          maxLength={LIMITS.nameMax}
          autoCapitalize="words"
          autoComplete="off"
          enterKeyHint="done"
          error={error}
          onChange={(e) => {
            setError(null);
            setName(e.target.value);
          }}
        />
        {suggestions.length > 0 && (
          <div className="family-suggest">
            <span className="family-suggest__label">Schon bekannt:</span>
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                className={`family-suggest__chip ${name.trim() === s ? 'is-active' : ''}`}
                onClick={() => {
                  setError(null);
                  setName(s);
                }}
              >
                {s}
              </button>
            ))}
          </div>
        )}
        <div className="avatar-preview avatar-preview--small">
          <Avatar name={name.trim() || '?'} color={shownColor} emoji={avatar || undefined} size={72} />
        </div>
        <Looks avatar={avatar} color={shownColor} onAvatar={setAvatar} onColor={setColor} />
        <Button type="submit" size="lg" block disabled={!name.trim()}>
          Hinzufügen
        </Button>
      </form>
    </Sheet>
  );
}

/* ------------------------------------------------------------ one person */

/**
 * Cards per day, the last 14 days: one column per day (one series, so no legend – the title says what the
 * columns are). A dot under a day marks other activity (tasks, games). Tapping a day shows it in words.
 */
/** Height of the tallest column in px – the plot leaves room above it for its value. */
const BAR_MAX = 76;

function ActivityChart({ rows, selected, onSelect }: { rows: ActivityRow[]; selected: string; onSelect: (day: string) => void }) {
  const max = Math.max(1, ...rows.map((r) => r.activity.cards));
  const peak = rows.reduce((best, r) => (r.activity.cards > best.activity.cards ? r : best), rows[0]!);
  return (
    <div className="act-chart" role="group" aria-label="Karten pro Tag, die letzten 14 Tage">
      {rows.map((row) => {
        const { cards, docs, solo, arena, games } = row.activity;
        const other = docs + solo + arena + games > 0;
        const words = describeDay(row);
        const label = row === peak || row.day === selected;
        return (
          <button
            key={row.day}
            type="button"
            className={`act-chart__col${row.day === selected ? ' is-selected' : ''}${row.today ? ' is-today' : ''}`}
            aria-pressed={row.day === selected}
            aria-label={`${dayLabel(row.day)}: ${words.length > 0 ? words.join(', ') : 'nichts'}`}
            title={`${dayLabel(row.day)}: ${words.length > 0 ? words.join(' · ') : 'nichts'}`}
            onClick={() => {
              haptic(5);
              onSelect(row.day);
            }}
          >
            <span className="act-chart__plot" aria-hidden="true">
              {cards > 0 && label && <span className="act-chart__value">{cards}</span>}
              {cards > 0 && <span className="act-chart__bar" style={{ height: Math.max(4, Math.round((cards / max) * BAR_MAX)) }} />}
            </span>
            <span className="act-chart__day" aria-hidden="true">
              {row.weekday}
            </span>
            <span className={`act-chart__dot${other ? ' is-on' : ''}`} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

interface RecordRow {
  key: string;
  emoji: string;
  name: string;
  detail: string;
  score: number;
  unit: string;
}

/** The records of «Allein spielen» and the «Arena» with the names of their games. */
function recordRows(best: CoinWallet['best'] | undefined): RecordRow[] {
  const rows: RecordRow[] = [];
  for (const [key, score] of Object.entries(best ?? {})) {
    if (score <= 0) continue;
    const [id, suffix] = key.split(':');
    const solo = getSoloGame(id);
    const arena = getArenaGame(id);
    if (solo && (suffix === '1' || suffix === '2')) {
      rows.push({ key, emoji: solo.emoji, name: solo.name, detail: LEVEL_LABEL[Number(suffix) as SoloLevel], score, unit: 'Punkte' });
    } else if (arena && suffix === undefined && !arena.options && !arena.levels) {
      rows.push({ key, emoji: arena.emoji, name: arena.name, detail: '', score, unit: arena.unit });
    } else if (arena && suffix === 'level' && arena.levels) {
      rows.push({ key, emoji: arena.emoji, name: arena.name, detail: '', score, unit: arena.unit });
    } else if (arena?.options && suffix !== undefined && /^\d+$/.test(suffix) && arena.options.values[Number(suffix)]) {
      rows.push({ key, emoji: arena.emoji, name: arena.name, detail: arena.options.values[Number(suffix)]!, score, unit: arena.unit });
    }
  }
  return rows.sort((a, b) => a.name.localeCompare(b.name, 'de-CH') || a.detail.localeCompare(b.detail, 'de-CH'));
}

/** /familie/:memberId */
export function FamilyMemberPage() {
  const { memberId } = useParams();
  const member = useMember(memberId);
  if (!member) {
    return (
      <Page title="Familie" back="/konto">
        <EmptyState emoji="🤷" title="Person nicht gefunden" text="Vielleicht wurde sie aus der Familie entfernt." />
      </Page>
    );
  }
  return <MemberOverview key={member.id} member={member} />;
}

function MemberOverview({ member }: { member: FamilyMember }) {
  const wallet = useData((s) => s.wallets?.[learnerId(member.name)]);
  const progress = useData((s) => s.progress);
  const stacks = useData((s) => s.stacks);
  const topics = useData((s) => s.topics);
  const updateMember = useData((s) => s.updateMember);
  const docs = useDocuments((s) => s.docs);
  const rewards = useRewards();
  const online = useUi((s) => s.online);
  const [editing, setEditing] = useState(false);
  const [gift, setGift] = useState(false);

  // The results of tests live on the server, per topic: fetch what this device has not seen yet.
  useEffect(() => {
    if (!online) return;
    let active = true;
    void (async () => {
      for (const topic of Object.values(useData.getState().topics ?? {})) {
        if (!active) return;
        if (!topic.deleted) await loadDocuments(topic.id).catch(() => undefined);
      }
    })();
    return () => {
      active = false;
    };
  }, [online]);

  const all = useMemo(() => Object.values(progress), [progress]);
  const days = useMemo(() => learningDays(all, member.name), [all, member.name]);
  const rows = useMemo(() => activityRows(wallet, days, 14), [wallet, days]);
  const week = useMemo(() => sumActivity(rows.slice(-7)), [rows]);
  const streak = useMemo(() => learnStreak(all, member.name).days, [all, member.name]);
  const stackList = useMemo(() => stackInsights(Object.values(stacks), all, member.name), [stacks, all, member.name]);
  const results = useMemo(() => docResults(Object.values(docs), topics ?? {}, member.name), [docs, topics, member.name]);
  const badgeList = useMemo(() => badges(badgeFacts({ days, stacks: stackList, results, wallet })), [days, stackList, results, wallet]);
  const records = useMemo(() => recordRows(wallet?.best), [wallet?.best]);
  const together = useMemo(() => togetherRows(wallet), [wallet]);
  const coin = coinStatus(wallet, member.dailyMax ?? rewards.dailyMax);
  const activeRows = useMemo(() => [...rows].reverse().filter(isActive), [rows]);
  const [selected, setSelected] = useState(() => activeRows[0]?.day ?? rows.at(-1)!.day);
  const selectedRow = rows.find((r) => r.day === selected) ?? rows.at(-1)!;
  const selectedWords = describeDay(selectedRow);
  const earned = badgeList.filter((b) => b.earned).length;

  return (
    <Page
      title={member.name}
      back="/konto"
      className="family-page"
      actions={<IconButton icon="edit" label={`${member.name} bearbeiten`} onClick={() => setEditing(true)} />}
    >
      <div className="member-hero" style={{ '--c': member.color } as CSSProperties}>
        <Avatar name={member.name} color={member.color} emoji={member.avatar || undefined} size={72} />
        <p className="member-hero__line">
          {week.days === 0 ? 'In den letzten 7 Tagen noch nichts gelernt oder gespielt.' : `In den letzten 7 Tagen an ${week.days} ${week.days === 1 ? 'Tag' : 'Tagen'} aktiv.`}
        </p>
      </div>

      <dl className="stat-tiles">
        <div className="stat-tile">
          <dt>Karten gelernt</dt>
          <dd>
            <span className="stat-tile__value">{week.cards.toLocaleString('de-CH')}</span>
            <small>in 7 Tagen</small>
          </dd>
        </div>
        <div className="stat-tile">
          <dt>Davon gewusst</dt>
          <dd>
            <span className="stat-tile__value">{week.cards > 0 ? `${Math.round((week.known / week.cards) * 100)} %` : '–'}</span>
            <small>{week.cards > 0 ? `${week.known} von ${week.cards}` : 'noch keine Karten'}</small>
          </dd>
        </div>
        <div className="stat-tile">
          <dt>Lernserie</dt>
          <dd>
            <span className="stat-tile__value">
              {streak} {streak === 1 ? 'Tag' : 'Tage'}
            </span>
            <small>{streak > 1 ? 'in Folge 🔥' : 'in Folge'}</small>
          </dd>
        </div>
        <div className="stat-tile">
          <dt>Gespielt</dt>
          <dd>
            <span className="stat-tile__value">{(week.solo + week.arena + week.games).toLocaleString('de-CH')}</span>
            <small>Runden in 7 Tagen</small>
          </dd>
        </div>
      </dl>

      <Section title="Aktivität">
        <div className="insight-card">
          <p className="insight-card__title">Karten pro Tag · letzte 14 Tage</p>
          <ActivityChart rows={rows} selected={selected} onSelect={setSelected} />
          <p className="act-chart__detail" role="status">
            <strong>{selectedRow.today ? 'Heute' : dayLabel(selectedRow.day)}:</strong> {selectedWords.length > 0 ? selectedWords.join(' · ') : 'nichts gelernt oder gespielt'}
          </p>
          <p className="act-chart__key">
            <span className="act-chart__dot is-on" aria-hidden="true" /> Punkt unter dem Tag: Aufgaben gelöst oder gespielt
          </p>
        </div>
        {activeRows.length > 0 && (
          <Fold title="Tag für Tag" icon="clock" meta={`${activeRows.length} ${activeRows.length === 1 ? 'Tag' : 'Tage'}`}>
            <ul className="day-list">
              {activeRows.map((row) => (
                <li key={row.day}>
                  <strong>{row.today ? 'Heute' : dayLabel(row.day)}</strong>
                  <span>{describeDay(row).join(' · ')}</span>
                </li>
              ))}
            </ul>
          </Fold>
        )}
      </Section>

      <Section title="Lernfortschritt">
        {stackList.length === 0 ? (
          <p className="learn-hub__calm">Noch kein Stapel gelernt. Sobald {member.name} Karten lernt, steht hier, wie gut sie sitzen.</p>
        ) : (
          <ul className="insight-list">
            {stackList.map((s) => (
              <li key={s.stack.id} className="insight-stack">
                <div className="insight-stack__head">
                  <Link to={`/lernen/${s.stack.id}`} viewTransition>
                    {s.stack.title}
                  </Link>
                  <span>{Math.round(s.share * 100)} %</span>
                </div>
                <span className="mastery__bar" role="img" aria-label={`Lernstand ${Math.round(s.share * 100)} Prozent`}>
                  {s.boxes.map((count, i) => (count > 0 ? <span key={i} className={`mastery__part is-box${i + 1}`} style={{ width: `${(count / s.total) * 100}%` }} /> : null))}
                </span>
                <small>
                  {s.safe} von {s.total} Karten sitzen
                  {s.due > 0 ? ` · ${s.due} zum Wiederholen` : ''}
                  {s.fresh > 0 ? ` · ${s.fresh} neu` : ''}
                  {s.lastDay ? ` · zuletzt ${dayLabel(s.lastDay)}` : ''}
                </small>
              </li>
            ))}
          </ul>
        )}
        <h3 className="insight-sub">Tests und Aufgaben</h3>
        {results.length === 0 ? (
          <p className="learn-hub__calm">Noch kein Ergebnis. Tests, Aufgabenblätter und Probeprüfungen aus «Lernen → Aufgaben» erscheinen hier.</p>
        ) : (
          <ul className="insight-list">
            {results.slice(0, 8).map((r) => (
              <li key={r.id} className="insight-result">
                <span className="insight-result__share">{Math.round(r.share * 100)} %</span>
                <span className="insight-result__text">
                  <Link to={`/aufgaben/${r.topicId}/${r.docId}`} viewTransition>
                    {r.topic}
                  </Link>
                  <small>
                    {KIND_LABEL[r.kind]} · {r.points.toLocaleString('de-CH')} von {r.max.toLocaleString('de-CH')} Punkten ·{' '}
                    {new Date(r.at).toLocaleDateString('de-CH', { day: 'numeric', month: 'short' })}
                    {r.mode === 'paper' ? ' · auf Papier' : ''}
                  </small>
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section title="Erfolge">
        <ul className="award-grid" aria-label={`${earned} von ${badgeList.length} Abzeichen`}>
          {badgeList.map((badge) => (
            <li key={badge.id} className={`award${badge.earned ? ' is-earned' : ''}`}>
              <span className="award__emoji" aria-hidden="true">
                {badge.emoji}
              </span>
              <strong>{badge.title}</strong>
              <small>{badge.text}</small>
              <small className="award__state">{badge.earned ? 'Geschafft ✓' : badge.progress}</small>
            </li>
          ))}
        </ul>
        {records.length > 0 && (
          <Fold title="Rekorde" icon="trophy" meta={`${records.length}`}>
            <ul className="day-list">
              {records.map((r) => (
                <li key={r.key}>
                  <strong>
                    <span aria-hidden="true">{r.emoji}</span> {r.name}
                    {r.detail ? ` · ${r.detail}` : ''}
                  </strong>
                  <span>
                    {r.score.toLocaleString('de-CH')} {r.unit}
                  </span>
                </li>
              ))}
            </ul>
          </Fold>
        )}
        {together.length > 0 && (
          <Fold title="Gemeinsame Spiele" icon="users" meta={`${together.reduce((sum, t) => sum + t.games, 0)} Partien`}>
            <ul className="day-list">
              {together.map((t) => {
                const game = getGame(t.gameId);
                return (
                  <li key={t.gameId}>
                    <strong>
                      <span aria-hidden="true">{game?.emoji ?? '🎲'}</span> {game?.name ?? t.gameId}
                    </strong>
                    <span>
                      {t.games} {t.games === 1 ? 'Partie' : 'Partien'} · {t.wins} {t.wins === 1 ? 'Sieg' : 'Siege'}
                      {t.points > 0 ? ` · ${t.points.toLocaleString('de-CH')} Punkte` : ''}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Fold>
        )}
      </Section>

      <Section title="Münzen">
        {!rewards.enabled && (
          <p className="notice notice--info">
            Münzen fürs Lernen sind aus – {member.name} verdient keine und spielt frei. <Link to="/belohnungen">Belohnungen einstellen</Link>
          </p>
        )}
        <div className="coin-card">
          <span className="coin-card__coin" aria-hidden="true">
            🪙
          </span>
          <span className="coin-card__text">
            <strong>
              {member.name} hat {coins(coin.balance)}
            </strong>
            <small>
              Heute mit Lernen verdient: {coin.today}
              {coin.dailyMax > 0 ? ` von ${coin.dailyMax}` : ''} · bisher {coin.earned.toLocaleString('de-CH')} erhalten, {coin.spent.toLocaleString('de-CH')} ausgegeben
            </small>
          </span>
        </div>
        <Button variant="secondary" icon="coin" block onClick={() => setGift(true)}>
          Münzen geben oder abziehen
        </Button>
        <div className="settings-panel member-limit">
          <Toggle
            label="Eigene Tagesgrenze"
            description={
              member.dailyMax !== null
                ? 'Gilt nur für diese Person.'
                : `Aus – es gilt wie für alle: ${rewards.dailyMax === 0 ? 'ohne Grenze' : `höchstens ${coins(rewards.dailyMax)} pro Tag`}.`
            }
            checked={member.dailyMax !== null}
            onChange={(on) => updateMember(member.id, { dailyMax: on ? rewards.dailyMax : null })}
          />
          {member.dailyMax !== null && (
            <Stepper
              label="Höchstens pro Tag"
              value={member.dailyMax}
              max={300}
              step={10}
              onChange={(dailyMax) => updateMember(member.id, { dailyMax })}
              format={(n) => (n === 0 ? 'ohne Grenze' : coins(n))}
            />
          )}
        </div>
        {(wallet?.history.length ?? 0) > 0 && (
          <Fold title="Verlauf" icon="clock">
            <CoinHistory history={wallet!.history} limit={20} />
          </Fold>
        )}
      </Section>

      <MemberSheet open={editing} onClose={() => setEditing(false)} member={member} />
      <GiftSheet learner={gift ? member.name : null} onClose={() => setGift(false)} />
    </Page>
  );
}
