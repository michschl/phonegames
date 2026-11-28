import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { haptic } from '../lib/device.ts';
import { nextMove } from '../lib/transition.ts';
import { useSettings } from '../store/settings.ts';
import { Segmented } from './ui.tsx';

export const TASKS = '/lernen/aufgaben';

/**
 * «Karten | Aufgaben» at the top of the «Lernen» tab; the tab opens the area used last. In a file of its
 * own, so the cards do not have to load the pages of «Aufgaben» with their library of pictures.
 */
export function LearnAreaSwitch({ area }: { area: 'karten' | 'aufgaben' }) {
  const navigate = useNavigate();
  const setLearnArea = useSettings((s) => s.setLearnArea);
  useEffect(() => {
    if (useSettings.getState().learnArea !== area) setLearnArea(area);
  }, [area, setLearnArea]);
  return (
    <div className="learn-area">
      <Segmented
        label="Bereich"
        value={area}
        options={[
          { value: 'karten', label: 'Karten' },
          { value: 'aufgaben', label: 'Aufgaben' },
        ]}
        onChange={(value) => {
          haptic(6);
          if (value !== area) nextMove(value === 'aufgaben' ? 'right' : 'left');
          navigate(value === 'aufgaben' ? TASKS : '/lernen', { replace: true, viewTransition: true });
        }}
      />
    </div>
  );
}
