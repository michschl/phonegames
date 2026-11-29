import type { CSSProperties } from 'react';
import { Link } from 'react-router';
import type { PlayerGroup } from '../../../shared/types.ts';
import { haptic } from '../lib/device.ts';
import { normalize } from '../lib/util.ts';
import { useData, useFamily } from '../store/data.ts';
import { useSettings } from '../store/settings.ts';
import { Icon } from './Icon.tsx';
import { Avatar } from './ui.tsx';

/*
 * The family when a game starts. As a group («Familie»): everybody plays, a tap lets a person sit this one
 * out. One by one: in any other group the people of the family are offered to be added with a tap.
 */

/** «Familie» is chosen: who of the family plays along (kept on this device). */
export function FamilyRoster() {
  const family = useFamily();
  const away = useSettings((s) => s.familyAway) ?? [];
  const setAway = useSettings((s) => s.setFamilyAway);
  const playing = family.filter((m) => !away.includes(m.id)).length;
  return (
    <div className="family-roster">
      <ul className="family-chips">
        {family.map((member) => {
          const out = away.includes(member.id);
          return (
            <li key={member.id}>
              <button
                type="button"
                className={`family-chip${out ? ' is-away' : ''}`}
                style={{ '--c': member.color } as CSSProperties}
                aria-pressed={!out}
                aria-label={`${member.name} spielt mit`}
                onClick={() => {
                  haptic(8);
                  setAway(member.id, !out);
                }}
              >
                <Avatar name={member.name} color={member.color} emoji={member.avatar || undefined} size={32} />
                <span>{member.name}</span>
                <span className="family-chip__mark" aria-hidden="true">
                  {!out && <Icon name="check" size={13} strokeWidth={3.4} />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="family-roster__hint">
        Tippe eine Person an, wenn sie diesmal nicht mitspielt. Wer zur Familie gehört, legst du in den <Link to="/konto">Einstellungen</Link> fest.
      </p>
      <p className="player-editor__count">
        {playing} von {family.length} {family.length === 1 ? 'Person spielt' : 'Personen spielen'} mit
      </p>
    </div>
  );
}

/** In another group: the people of the family who are not in it yet – a tap adds one, «Alle» adds everybody. */
export function FamilyAdd({ group }: { group: PlayerGroup }) {
  const family = useFamily();
  const addPlayer = useData((s) => s.addPlayer);
  const missing = family.filter((m) => !group.players.some((p) => normalize(p.name) === normalize(m.name)));
  if (missing.length === 0) return null;
  return (
    <div className="family-add">
      <span className="family-add__label">Aus der Familie:</span>
      {missing.length > 1 && (
        <button
          type="button"
          className="family-add__chip family-add__chip--all"
          onClick={() => {
            haptic(10);
            for (const member of missing) addPlayer(group.id, member.name, member.color);
          }}
        >
          <Icon name="plus" size={16} strokeWidth={3} /> Alle
        </button>
      )}
      {missing.map((member) => (
        <button
          key={member.id}
          type="button"
          className="family-add__chip"
          aria-label={`${member.name} hinzufügen`}
          onClick={() => {
            haptic(8);
            addPlayer(group.id, member.name, member.color);
          }}
        >
          <Avatar name={member.name} color={member.color} emoji={member.avatar || undefined} size={28} />
          {member.name}
        </button>
      ))}
    </div>
  );
}
