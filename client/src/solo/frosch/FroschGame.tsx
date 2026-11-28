import { useEffect, useRef, useState, type CSSProperties } from 'react';
import * as THREE from 'three';
import { useArenaScene } from '../../arena/engine.ts';
import { Confetti, Particles, Shake } from '../../arena/fx.ts';
import { GameShell } from '../../games/shared/GameShell.tsx';
import { sound } from '../../lib/audio.ts';
import { haptic } from '../../lib/device.ts';
import { prefersReducedMotion } from '../../lib/util.ts';
import { CONCERT, CONCERT_HEARTS, concertBeat, concertFrogs, concertStars, firstMelody, growMelody, melodyPoints } from '../logic.ts';
import type { SoloPlayProps } from '../types.ts';
import { buildPond, DIVE, frogFactory } from './scene.ts';
import { chorus, oops, plip, quak, splash } from './sounds.ts';
import '../../arena/arena.css';
import '../solo.css';
import './frosch.css';

/*
 * Frosch-Konzert: glow frogs on a pond at night sing a melody, the player taps it back in the same order.
 * Every round the melody grows by one note and gets a little faster; the pond glows more and more. A wrong
 * frog jumps into the water and the melody is sung again – three mistakes end the concert.
 *
 * The frogs are drawn in 3D; over each of them lies an invisible button, so they can be tapped, reached
 * with the keyboard (Tab and Enter, or the digits 1–6) and read out. The rules are in ../logic.ts.
 */

type Phase = 'intro' | 'show' | 'input' | 'right' | 'wrong' | 'over';

interface Hud {
  phase: Phase;
  /** Notes of the melody, and how many of them are sung (while listening) or tapped (while playing). */
  length: number;
  at: number;
  hearts: number;
  score: number;
  stars: number;
  won: boolean;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
const tones = (n: number) => (n === 1 ? '1 Ton' : `${n} Töne`);

export default function FroschGame({ level, onFinish, onQuit }: SoloPlayProps) {
  const rules = CONCERT[level];
  const frogs = concertFrogs(level);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const pads = useRef<(HTMLButtonElement | null)[]>([]);
  const [hud, setHud] = useState<Hud>({ phase: 'intro', length: rules.first, at: 0, hearts: CONCERT_HEARTS, score: 0, stars: 0, won: false });
  const [flash, setFlash] = useState<{ text: string; tone: 'good' | 'bad'; id: number } | null>(null);
  const finish = useRef(onFinish);
  finish.current = onFinish;
  /** Set by the scene: a frog was tapped. */
  const tap = useRef<(frog: number) => void>(() => undefined);
  /** A finger already played the frog when it went down – the click that follows when it lifts is not a second tap. */
  const fingered = useRef(0);
  /** Set by the scene: the water was touched (at this place of the window). */
  const poke = useRef<(x: number, y: number) => void>(() => undefined);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const digit = Number(event.key);
      if (!Number.isInteger(digit) || digit < 1 || digit > frogs.length || event.repeat) return;
      if ((event.target as HTMLElement | null)?.closest?.('.sheet')) return;
      tap.current(digit - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [frogs.length]);

  useArenaScene(canvasRef, (_renderer, info) => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 200);
    const pond = buildPond(scene, info.effects);
    const makeFrog = frogFactory(scene);
    // Low voices are big frogs, high voices small ones.
    const views = frogs.map((frog, i) => makeFrog(frog.color, 1.55 - (i / (frogs.length - 1)) * 0.45, i));
    const fireflies = new Particles(info.effects ? 260 : 140);
    const sparkles = new Particles(220);
    const spray = new Particles(240, { additive: false, sharp: 1 });
    const confetti = new Confetti();
    const shake = new Shake();
    scene.add(fireflies, sparkles, spray, confetti);
    const calm = prefersReducedMotion();
    const count = frogs.length;

    const g = {
      phase: 'intro' as Phase | 'done',
      /** Seconds in this phase, and since the concert began. */
      t: 0,
      time: 0,
      melody: firstMelody(level),
      /** While listening: the note being sung. While playing: the next one to tap. */
      at: 0,
      step: -1,
      beat: concertBeat(level, rules.first),
      hearts: CONCERT_HEARTS,
      /** No mistake in this melody so far. */
      clean: true,
      longest: 0,
      score: 0,
      won: false,
      /** Per frog: the seconds it still sings. */
      lit: frogs.map(() => 0),
      shown: frogs.map(() => false),
      sung: 0,
      cheered: false,
      /** This melody brought a new star. */
      starred: false,
      hint: -1,
      hinted: 0,
      dived: 0,
      flies: 0,
    };
    let ids = 0;

    const pushHud = (phase: Phase = g.phase === 'done' ? 'over' : g.phase) =>
      setHud({ phase, length: g.melody.length, at: phase === 'show' ? g.step + 1 : phase === 'input' ? g.at : phase === 'right' ? g.melody.length : 0, hearts: g.hearts, score: g.score, stars: concertStars(level, g.longest), won: g.won });
    const say = (text: string, tone: 'good' | 'bad') => setFlash({ text, tone, id: ++ids });

    /** A frog sings: it swells and glows, rings run over the water, sparks rise. */
    const sing = (i: number, seconds: number, gain = 0.3) => {
      const view = views[i]!;
      // Sung again while it still glows: it dims for a moment, so the second note can be seen too.
      if (g.lit[i]! > 0) view.sing = 0.3;
      g.lit[i] = seconds;
      quak(frogs[i]!.note, Math.max(0.34, seconds + 0.12), gain);
      pond.ripple(view.x, view.z, view.color, 1);
      sparkles.burst({ x: view.x, y: 0.9, z: view.z }, 9, [frogs[i]!.color, '#ffffff'], { speed: [0.3, 1.3], up: 1.5, life: [0.5, 1.1], size: [0.06, 0.15], gravity: -0.5, intensity: 2.6 });
    };

    const startShow = () => {
      g.phase = 'show';
      g.t = 0;
      g.step = -1;
      g.at = 0;
      g.beat = concertBeat(level, g.melody.length);
      pushHud();
    };

    const right = () => {
      const length = g.melody.length;
      const points = melodyPoints(length, g.clean);
      g.phase = 'right';
      g.t = 0;
      g.cheered = false;
      g.score += points;
      g.starred = concertStars(level, length) > concertStars(level, g.longest);
      g.longest = Math.max(g.longest, length);
      g.won = length >= rules.goal;
      // The pond glows fully once the melody is worth three stars.
      pond.glow = clamp((g.longest - rules.first + 1) / (rules.stars[2] - rules.first + 1), 0, 1);
      say(g.clean ? `Perfekt! +${points}` : `Richtig! +${points}`, 'good');
      pushHud();
    };

    const wrong = (i: number) => {
      g.phase = 'wrong';
      g.t = 0;
      g.hearts--;
      g.clean = false;
      g.hint = g.melody[g.at]!;
      g.hinted = 0;
      views[i]!.dive = 0.001;
      oops();
      if (!calm) shake.kick(0.4);
      haptic([40, 40, 40]);
      say('Ups!', 'bad');
      pushHud();
    };

    const endGame = () => {
      g.phase = 'over';
      g.t = 0;
      g.dived = 0;
      if (g.won) {
        sound.reveal();
        confetti.burst(camera, scene);
        for (const view of views) view.joy = 2.2;
      }
      pushHud();
    };

    tap.current = (i) => {
      if (g.phase !== 'input' || i < 0 || i >= count) return;
      if (i !== g.melody[g.at]) {
        wrong(i);
        return;
      }
      sing(i, 0.3);
      haptic(8);
      g.at++;
      if (g.at === g.melody.length) right();
      else pushHud();
    };

    // Where the frogs sit and where the camera stands: two frogs side by side on a tall screen, more on a wide one.
    const look = new THREE.Vector3();
    const finalPos = new THREE.Vector3(0, 12, 8);
    const corner = new THREE.Vector3();
    let aspect = 0;
    let width = 0;
    const fit = () => {
      aspect = camera.aspect;
      width = canvasRef.current?.clientWidth ?? 0;
      const wide = aspect > 1.05;
      const cols = wide ? count / 2 : 2;
      const rows = count / cols;
      const gapX = 2.45;
      const gapZ = 2.3;
      views.forEach((view, i) => {
        const row = Math.floor(i / cols);
        view.x = ((i % cols) - (cols - 1) / 2) * gapX + (row % 2 === 0 ? -0.12 : 0.12);
        view.z = (row - (rows - 1) / 2) * gapZ;
        // It dives away from the others: outwards, where the water is open.
        const out = Math.hypot(view.x, view.z * 0.6) || 1;
        view.outX = view.x / out;
        view.outZ = (view.z * 0.6) / out;
        const norm = Math.hypot(view.outX, view.outZ) || 1;
        view.outX /= norm;
        view.outZ /= norm;
      });
      const halfX = ((cols - 1) / 2) * gapX + 1.2;
      const halfZ = ((rows - 1) / 2) * gapZ + 1.1;
      pond.frame(halfX, halfZ);
      // The nearest camera from which all frogs fit below the writing at the top.
      const tilt = wide ? 0.88 : 0.98;
      const top = wide ? 0.6 : 0.66;
      const inside = () => {
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            for (const y of [0, 1.15]) {
              corner.set(sx * halfX, y, sz * halfZ).project(camera);
              if (Math.abs(corner.x) > 0.95 || corner.y > top || corner.y < -0.93) return false;
            }
          }
        }
        return true;
      };
      const aim = (dist: number, shift: number) => {
        look.set(0, 0, -shift * dist);
        camera.position.set(0, Math.sin(tilt) * dist, look.z + Math.cos(tilt) * dist);
        camera.lookAt(look);
        camera.updateMatrixWorld();
      };
      // The nearest view that shows everything with the frogs in the middle of the free part of the picture.
      const middle = (top - 0.93) / 2;
      let best = { dist: 60, shift: 0, off: Infinity };
      for (let dist = 5; dist < 60 && best.off > 0.04; dist += 0.25) {
        for (let shift = -0.1; shift <= 0.3; shift += 0.01) {
          aim(dist, shift);
          if (!inside()) continue;
          const off = Math.abs(corner.set(0, 0.4, 0).project(camera).y - middle);
          if (off < best.off) best = { dist, shift, off };
        }
      }
      aim(best.dist, best.shift);
      finalPos.copy(camera.position);
      // The buttons lie exactly over the frogs.
      const canvas = canvasRef.current;
      if (!canvas) return;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      views.forEach((view, i) => {
        const pad = pads.current[i];
        if (!pad) return;
        const centre = corner.set(view.x, 0.35, view.z).project(camera);
        const cx = ((centre.x + 1) / 2) * w;
        const cy = ((1 - centre.y) / 2) * h;
        const radius = Math.abs(((corner.set(view.x + 1.08, 0.35, view.z).project(camera).x + 1) / 2) * w - cx);
        pad.style.left = `${(cx - radius).toFixed(1)}px`;
        pad.style.top = `${(cy - radius * 0.92).toFixed(1)}px`;
        pad.style.width = `${(radius * 2).toFixed(1)}px`;
        pad.style.height = `${(radius * 1.76).toFixed(1)}px`;
      });
    };

    // A finger on the open water: rings, and a little «plip».
    const ray = new THREE.Raycaster();
    const water = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const hit = new THREE.Vector3();
    const finger = new THREE.Vector2();
    poke.current = (x, y) => {
      const canvas = canvasRef.current;
      if (!canvas || g.phase === 'done') return;
      const box = canvas.getBoundingClientRect();
      finger.set(((x - box.left) / box.width) * 2 - 1, 1 - ((y - box.top) / box.height) * 2);
      ray.setFromCamera(finger, camera);
      if (!ray.ray.intersectPlane(water, hit)) return;
      pond.ripple(hit.x, hit.z, '#5fb8e0', 0.8);
      spray.burst({ x: hit.x, y: 0.05, z: hit.z }, 5, ['#dff6ff'], { speed: [0.3, 1], up: 1.6, life: [0.3, 0.6], size: [0.05, 0.11], gravity: 8, alpha: 0.8 });
      plip();
    };

    const camPos = new THREE.Vector3();
    let clock = performance.now();

    const update = (frame: number) => {
      // Like in Polar-Curling: keep the pace on a slow phone, the melody must not drag.
      const now = performance.now();
      const dt = Math.min(0.1, Math.max(frame, (now - clock) / 1000));
      clock = now;
      g.time += dt;
      g.t += dt;
      if (camera.aspect !== aspect || canvasRef.current?.clientWidth !== width) fit();

      if (g.phase === 'intro') {
        // The frogs sing themselves in, from the lowest to the highest.
        while (g.sung < count && g.t > 1 + g.sung * 0.28) {
          sing(g.sung, 0.22, 0.22);
          g.sung++;
        }
        if (g.t > 1 + count * 0.28 + 0.9) startShow();
      } else if (g.phase === 'show') {
        const index = Math.floor((g.t - 0.6) / g.beat);
        if (index > g.step && index < g.melody.length) {
          g.step = index;
          sing(g.melody[index]!, g.beat * 0.68);
          pushHud();
        }
        if (g.t > 0.6 + g.melody.length * g.beat + 0.1) {
          g.phase = 'input';
          g.t = 0;
          g.at = 0;
          pushHud();
        }
      } else if (g.phase === 'right') {
        if (!g.cheered && g.t > 0.34) {
          g.cheered = true;
          chorus(frogs.map((frog) => frog.note));
          if (g.starred) {
            say(`⭐ ${concertStars(level, g.longest)}. Stern!`, 'good');
            sound.sparkle();
          }
          for (const view of views) {
            view.joy = 1;
            pond.ripple(view.x, view.z, view.color, 0.7);
          }
          for (let n = 0; n < 16; n++) {
            fireflies.emit((Math.random() - 0.5) * 7, 0.4, (Math.random() - 0.5) * 7, (Math.random() - 0.5) * 0.8, 1 + Math.random() * 1.4, (Math.random() - 0.5) * 0.8, 2 + Math.random() * 1.5, 0.11, '#ffe27a', { intensity: 2.6, drag: 0.8 });
          }
        }
        if (g.t > 1.5) {
          if (g.won) endGame();
          else {
            g.melody = growMelody(g.melody, count);
            g.clean = true;
            startShow();
          }
        }
      } else if (g.phase === 'wrong') {
        // The frog that would have been right shows itself, twice.
        if (g.hinted < 2 && g.t > 0.85 + g.hinted * 0.42) {
          g.hinted++;
          sing(g.hint, 0.2, 0.18);
        }
        if (g.t > 2.3) {
          if (g.hearts > 0) startShow();
          else endGame();
        }
      } else if (g.phase === 'over') {
        if (g.won) {
          // A fountain of fireflies.
          for (let n = 0; n < 3; n++) {
            fireflies.emit((Math.random() - 0.5) * 2, 0.3, (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 3, 3 + Math.random() * 3, (Math.random() - 0.5) * 3, 1.6 + Math.random(), 0.13, n === 0 ? '#ffffff' : '#ffe27a', { intensity: 3, gravity: 2.2 });
          }
        } else {
          // The concert is over: one after the other, the frogs dive.
          while (g.dived < count && g.t > 0.5 + g.dived * 0.24) {
            if (views[g.dived]!.dive === 0) views[g.dived]!.dive = 0.001;
            g.dived++;
          }
        }
        if (g.t > (g.won ? 4 : 3.2)) {
          g.phase = 'done';
          finish.current({
            score: g.score,
            stars: concertStars(level, g.longest),
            summary: g.longest > 0 ? `Längste Melodie: ${tones(g.longest)}${g.won ? ' – das ganze Konzert!' : ''}` : 'Noch keine Melodie geschafft',
          });
        }
      }

      // Frogs, their buttons, the water.
      const ended = g.phase === 'over' || g.phase === 'done';
      views.forEach((view, i) => {
        const on = g.lit[i]! > 0;
        g.lit[i] = Math.max(0, g.lit[i]! - dt);
        view.sing += ((on ? 1 : 0) - view.sing) * Math.min(1, dt * (on ? 22 : 9));
        if (on !== g.shown[i]) {
          g.shown[i] = on;
          const pad = pads.current[i];
          if (pad) pad.dataset.lit = String(on);
        }
        // After the last dive of a lost concert the frogs stay under water.
        if (ended && !g.won && view.dive > 0.6) view.dive = 0.6;
        if (view.tick(g.time, dt)) {
          const at = { x: view.x + view.outX * DIVE, y: 0.12, z: view.z + view.outZ * DIVE };
          spray.burst(at, 26, ['#ffffff', '#bfe9ff', '#dff6ff'], { speed: [0.6, 2.8], up: 3, life: [0.4, 0.9], size: [0.08, 0.2], gravity: 9, alpha: 0.85 });
          pond.ripple(at.x, at.z, '#6fc4e8', 1.5);
          splash();
        }
      });
      // Fireflies: a few at first, more and more as the pond begins to glow.
      g.flies += dt * (1.5 + pond.glow * 9);
      while (g.flies >= 1) {
        g.flies--;
        fireflies.emit((Math.random() - 0.5) * 11, 0.3 + Math.random() * 2.2, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 0.35, (Math.random() - 0.3) * 0.25, (Math.random() - 0.5) * 0.35, 4 + Math.random() * 3, 0.1 + Math.random() * 0.07, '#d2f25a', { intensity: 1.7 });
      }
      pond.tick(g.time, dt);
      fireflies.update(dt);
      sparkles.update(dt);
      spray.update(dt);
      confetti.update(dt);

      // The camera sinks down to the pond at the beginning, then it stands still – the buttons lie over the frogs.
      const arrive = calm ? 1 : smooth(0, 2, g.phase === 'intro' ? g.t : 9);
      camPos.set(finalPos.x, finalPos.y + (1 - arrive) * 9, finalPos.z + (1 - arrive) * 5);
      camera.position.copy(camPos);
      camera.lookAt(look);
      shake.apply(camera, dt, 0.25);
    };

    return { scene, camera, update, fx: { bloom: { strength: 0.45, radius: 0.55, threshold: 1.05 }, vignette: 0.5, exposure: 1.08 } };
  });

  useEffect(() => {
    if (!flash) return;
    const timer = window.setTimeout(() => setFlash(null), 1300);
    return () => window.clearTimeout(timer);
  }, [flash]);

  const status =
    hud.phase === 'intro'
      ? 'Einsingen …'
      : hud.phase === 'show'
        ? `Hör gut zu: ${tones(hud.length)}`
        : hud.phase === 'input'
          ? 'Du bist dran!'
          : hud.phase === 'right'
            ? 'Richtig!'
            : hud.phase === 'wrong'
              ? 'Falscher Frosch!'
              : hud.won
                ? 'Konzertmeister! 🏆'
                : 'Das Konzert ist aus.';
  const play = (i: number) => tap.current(i);

  return (
    <GameShell label="🐸 Frosch-Konzert" onExit={onQuit} accent="#22c58b" night className="arena-shell frosch-shell">
      <div className="solo-hud">
        <span aria-label={`${hud.hearts} von ${CONCERT_HEARTS} Herzen`}>
          {'❤️'.repeat(Math.max(0, hud.hearts))}
          <span className="frosch-lost">{'🤍'.repeat(Math.max(0, CONCERT_HEARTS - hud.hearts))}</span>
        </span>
        <span className="frosch-stars" aria-label={`${hud.stars} von 3 Sternen`}>
          {[0, 1, 2].map((i) => (
            <span key={i} className={i < hud.stars ? 'is-on' : ''}>
              ★
            </span>
          ))}
        </span>
        <span>
          <strong>{hud.score}</strong> Punkte
        </span>
      </div>
      <div className={`arena-stage frosch-stage is-${hud.phase}`}>
        <canvas ref={canvasRef} className="arena-canvas" role="img" aria-label="Ein Teich bei Nacht: Leuchtfrösche sitzen auf Seerosenblättern" />
        <div className="frosch-top">
          <p className="frosch-status" role="status">
            {status}
          </p>
          <ol className="frosch-dots" aria-label={hud.phase === 'input' ? `${hud.at} von ${hud.length} Tönen gespielt` : tones(hud.length)}>
            {Array.from({ length: hud.length }, (_, i) => (
              <li key={i} className={i < hud.at ? 'is-done' : ''} />
            ))}
          </ol>
        </div>
        <div
          className="frosch-pads"
          role="group"
          aria-label="Frösche"
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) poke.current(event.clientX, event.clientY);
          }}
        >
          {frogs.map((frog, i) => (
            <button
              key={frog.id}
              ref={(element) => {
                pads.current[i] = element;
              }}
              type="button"
              className="frosch-pad"
              data-pad={i}
              data-lit="false"
              aria-label={`Frosch ${i + 1}: ${frog.name}`}
              aria-disabled={hud.phase !== 'input'}
              style={{ '--c': frog.color } as CSSProperties}
              onPointerDown={() => {
                fingered.current = performance.now();
                play(i);
              }}
              onPointerUp={() => {
                fingered.current = performance.now();
              }}
              onClick={() => {
                // A click without a finger before it comes from the keyboard or a screen reader.
                if (performance.now() - fingered.current > 700) play(i);
              }}
            />
          ))}
        </div>
        {flash && (
          <p key={flash.id} className={`arena-flash is-${flash.tone}`}>
            {flash.text}
          </p>
        )}
      </div>
    </GameShell>
  );
}
