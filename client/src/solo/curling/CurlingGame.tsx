import { useEffect, useRef, useState, type CSSProperties } from 'react';
import * as THREE from 'three';
import { useArenaScene } from '../../arena/engine.ts';
import { Confetti, hdr, Particles, Shake, Trail } from '../../arena/fx.ts';
import { Segmented } from '../../components/ui.tsx';
import { GameShell } from '../../games/shared/GameShell.tsx';
import { sound } from '../../lib/audio.ts';
import { haptic } from '../../lib/device.ts';
import { prefersReducedMotion } from '../../lib/util.ts';
import {
  AIM_MAX,
  chooseShot,
  distanceToTee,
  DRAW_POWER,
  FORMAT,
  glide,
  HOUSE_R,
  launch,
  matchScore,
  matchStars,
  nextFirst,
  previewPath,
  RING_POINTS,
  RINGS,
  ringOf,
  scoreEnd,
  SHEET,
  speedOf,
  step,
  STEP,
  STONE_R,
  TAKEOUT_POINTS,
  tooShort,
  type EndScore,
  type Shot,
  type StepEvent,
  type Stone,
  type Team,
} from '../curling.ts';
import type { SoloPlayProps } from '../types.ts';
import { buildRink, HACK, makeBroom, penguinFactory, stoneFactory, TEAM_COLOR, type Penguin, type StoneView } from './scene.ts';
import { boom, brush, clack, IceSounds, squeaks } from './sounds.ts';
import '../../arena/arena.css';
import './curling.css';

/*
 * Polar-Curling: a game of curling against a team of penguins, at night on a frozen lake.
 *
 * Throwing: touch anywhere, pull back (further = harder) and sideways (the line swings the other way, like a
 * slingshot), let go. A dotted line shows the way of the stone, a ring where it stops by itself and a band
 * how much further sweeping can carry it. While the stone glides, rub the ice: swept, it runs further and
 * straighter. Keyboard: arrows aim, space throws and sweeps, D changes the turn of the stone.
 *
 * The rules, the physics and the penguins' thinking are in ../curling.ts; this file draws and listens.
 */

type HudPhase = 'intro' | 'aim' | 'sweep' | 'watch' | 'score' | 'over';

interface Hud {
  end: number;
  score: [number, number];
  /** Stones each team still has to throw in this end. */
  left: [number, number];
  turn: Team;
  phase: HudPhase;
  /** Who would score if the end were over now. */
  lying: { team: Team; points: number } | null;
}

type Tone = 'good' | 'bad' | 'ok';

const RING_TEXT = ['Volltreffer!', 'Super Stein!', 'Im Haus!', 'Knapp drin!'];
const HATS = ['#ff4f6d', '#2ec5ff', '#9be15d', '#a46bff', '#ff8a3d', '#ffd23f', '#ff7ad9', '#39e6ff', '#ffffff'];
/** The half width the little map of the house shows, in metres. */
const MAP = 2.7;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const smooth = (from: number, to: number, value: number) => {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
};
const points = (n: number) => (n === 1 ? '1 Punkt' : `${n} Punkte`);

export default function CurlingGame({ level, onFinish, onQuit }: SoloPlayProps) {
  const format = FORMAT[level];
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<SVGGElement>(null);
  const mapAimRef = useRef<SVGGElement>(null);
  const powerRef = useRef<HTMLDivElement>(null);
  const [hud, setHud] = useState<Hud>({ end: 0, score: [0, 0], left: [format.stones, format.stones], turn: 1, phase: 'intro', lying: null });
  const [flash, setFlash] = useState<{ text: string; tone: Tone; id: number } | null>(null);
  const [banner, setBanner] = useState<{ title: string; text: string; id: number } | null>(null);
  const [call, setCall] = useState(false);
  const [spin, setSpin] = useState<-1 | 1>(1);
  /** What the player has already done once: until then a finger shows how. */
  const [done, setDone] = useState({ pull: false, rub: false });
  const finish = useRef(onFinish);
  finish.current = onFinish;
  /** What the finger and the keys do; the game reads it every frame. */
  const input = useRef({
    held: false,
    /** A finger that was already down when the turn began does not throw. */
    ignore: false,
    id: null as number | null,
    dx: 0,
    dy: 0,
    range: 200,
    half: 180,
    /** Pixels the finger moved since the last frame. */
    scrub: 0,
    keys: new Set<string>(),
    fire: false,
    spin: 1 as -1 | 1,
  });

  const turnSpin = (next: -1 | 1) => {
    input.current.spin = next;
    setSpin(next);
  };

  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    const io = input.current;
    let start = { x: 0, y: 0 };
    let last = { x: 0, y: 0 };
    const down = (e: PointerEvent) => {
      if (io.id !== null) return;
      const rect = area.getBoundingClientRect();
      io.id = e.pointerId;
      io.held = true;
      io.dx = 0;
      io.dy = 0;
      io.range = Math.min(260, rect.height * 0.45);
      io.half = rect.width / 2;
      start = { x: e.clientX, y: e.clientY };
      last = start;
      area.setPointerCapture?.(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== io.id) return;
      io.dx = e.clientX - start.x;
      io.dy = e.clientY - start.y;
      io.scrub += Math.hypot(e.clientX - last.x, e.clientY - last.y);
      last = { x: e.clientX, y: e.clientY };
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== io.id) return;
      io.id = null;
      io.held = false;
    };
    const keydown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (!e.repeat) io.fire = true;
        io.keys.add(' ');
      } else if (e.key.startsWith('Arrow')) {
        e.preventDefault();
        io.keys.add(e.key);
      } else if ((e.key === 'd' || e.key === 'D') && level === 2) turnSpin(io.spin === 1 ? -1 : 1);
    };
    const keyup = (e: KeyboardEvent) => {
      io.keys.delete(e.key === 'Enter' ? ' ' : e.key);
    };
    const blur = () => io.keys.clear();
    area.addEventListener('pointerdown', down);
    area.addEventListener('pointermove', move);
    area.addEventListener('pointerup', up);
    area.addEventListener('pointercancel', up);
    area.addEventListener('keydown', keydown);
    area.addEventListener('keyup', keyup);
    area.addEventListener('blur', blur);
    area.focus({ preventScroll: true });
    return () => {
      area.removeEventListener('pointerdown', down);
      area.removeEventListener('pointermove', move);
      area.removeEventListener('pointerup', up);
      area.removeEventListener('pointercancel', up);
      area.removeEventListener('keydown', keydown);
      area.removeEventListener('keyup', keyup);
      area.removeEventListener('blur', blur);
    };
  }, [level]);

  useArenaScene(canvasRef, (renderer, info) => {
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 400);
    const rink = buildRink(scene, renderer, info.effects);
    const makeStone = stoneFactory();
    const makePenguin = penguinFactory();
    const calm = prefersReducedMotion();
    const io = input.current;
    const ice = new IceSounds();
    const tee = SHEET.tee;

    // The penguins watching: a row behind the house and a few at the sides.
    const crowd: Penguin[] = [];
    const seats: [number, number, number][] = [
      [-2.05, 24.5, 0.95],
      [-1.0, 24.7, 1.05],
      [0.05, 24.5, 0.9],
      [1.05, 24.8, 1.1],
      [2.1, 24.5, 0.95],
      [-3.75, 21.4, 1],
      [3.75, 20.9, 0.9],
      [-3.8, 17.3, 0.92],
      [3.8, 16.6, 1.04],
    ];
    seats.forEach(([x, y, size], i) => {
      const penguin = makePenguin(HATS[i % HATS.length]!, size);
      penguin.group.position.set(x, 0, -y);
      scene.add(penguin.group);
      crowd.push(penguin);
    });
    // The one who throws for the penguins.
    const thrower = makePenguin(TEAM_COLOR[1], 1.12);
    thrower.group.visible = false;
    scene.add(thrower.group);
    const cheer = (amount: number) => {
      for (const penguin of crowd) penguin.cheer = Math.max(penguin.cheer, amount * (0.65 + Math.random() * 0.35));
    };

    // What flies: chips of ice (glowing), snow dust, rockets, a trail of frost, paper snippets.
    const sparks = new Particles(420);
    const dust = new Particles(320, { additive: false, sharp: 1 });
    const rockets = new Particles(520);
    const trail = new Trail(26, 0.12, '#bfefff', { additive: true, opacity: 0.26, intensity: 1 });
    const confetti = new Confetti();
    const shake = new Shake();
    const broom = makeBroom();
    broom.visible = false;
    scene.add(sparks, dust, rockets, trail, confetti, broom);

    // Aiming: dots along the way, a ring and a beam of light where the stone stops, a band for the sweeping.
    const DOTS = 96;
    const dots = new THREE.InstancedMesh(
      new THREE.CircleGeometry(0.06, 12).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: hdr('#ffffff', 1.5), transparent: true, opacity: 0.9, depthWrite: false }),
      DOTS,
    );
    dots.frustumCulled = false;
    dots.count = 0;
    const markColor = new THREE.Color();
    const markLook = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide });
    const beamLook = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const softLook = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide });
    const marker = new THREE.Group();
    const markRing = new THREE.Mesh(new THREE.RingGeometry(STONE_R + 0.03, STONE_R + 0.1, 40).rotateX(-Math.PI / 2), markLook);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.16, 2.6, 14, 1, true).translate(0, 1.3, 0), beamLook);
    marker.add(markRing, beam);
    const reach = new THREE.Mesh(new THREE.RingGeometry(STONE_R - 0.02, STONE_R + 0.04, 40).rotateX(-Math.PI / 2), softLook);
    const band = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), softLook);
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(STONE_R + 0.05, STONE_R + 0.16, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }),
    );
    for (const aid of [dots, marker, reach, band, halo]) aid.visible = false;
    marker.position.y = 0.012;
    reach.position.y = 0.011;
    band.position.y = 0.01;
    halo.position.y = 0.014;
    scene.add(dots, marker, reach, band, halo);
    const dummy = new THREE.Object3D();

    const views = new Map<number, StoneView>();
    const gone: StoneView[] = [];
    const addView = (team: Team, id: number) => {
      const view = makeStone(team, id);
      scene.add(view.group, view.mirror);
      views.set(id, view);
      return view;
    };
    const setView = (view: StoneView, x: number, y: number) => {
      view.group.position.set(x, 0, -y);
      view.mirror.position.set(x, -0.002, -y);
    };

    type Phase = 'intro' | 'aim' | 'think' | 'deliver' | 'slide' | 'rest' | 'score' | 'over' | 'done';
    const g = {
      phase: 'intro' as Phase,
      hud: 'intro' as HudPhase,
      /** Seconds in this phase, and since the game began. */
      t: 0,
      time: 0,
      end: 0,
      first: 1 as Team,
      /** Stones thrown in this end. */
      thrown: 0,
      turn: 1 as Team,
      score: [0, 0] as [number, number],
      bonus: 0,
      stones: [] as Stone[],
      /** The stone waiting at the hack, and the one gliding. */
      wait: null as StoneView | null,
      rock: null as Stone | null,
      shot: { aim: 0, power: 0.42, spin: 0 } as Shot,
      touched: false,
      takeouts: 0,
      outWhy: '' as '' | 'seite' | 'hinten',
      moving: false,
      /** Aim and power set with the keys (and shown before the finger pulls). */
      keyAim: 0,
      keyPower: 0.42,
      pulling: false,
      pullAim: 0,
      pullPower: 0,
      shown: '',
      path: [] as number[],
      sweep: 0,
      swept: false,
      broom: 0,
      slow: 0,
      houseCam: 0,
      acc: 0,
      dir: [0, 1] as [number, number],
      run: 2.6,
      runTime: 0.9,
      /** Seconds since the push-off began. */
      go: 0,
      /** The thrower of the penguins glides on after letting go. */
      slide: 0,
      result: { team: null, points: 0, counting: [] } as EndScore,
      counted: 0,
      announced: false,
      hold: 0,
      haloAge: 1,
      fire: 0,
      bannerOff: Infinity,
      call: false,
      mapDirty: true,
    };
    let ids = 0;

    const leftFor = (team: Team) => format.stones - (team === g.first ? Math.ceil(g.thrown / 2) : Math.floor(g.thrown / 2));
    const pushHud = (phase: HudPhase = g.hud) => {
      g.hud = phase;
      const lying = scoreEnd(g.stones);
      setHud({ end: g.end, score: [g.score[0], g.score[1]], left: [leftFor(0), leftFor(1)], turn: g.turn, phase, lying: lying.team === null ? null : { team: lying.team, points: lying.points } });
    };
    const say = (text: string, tone: Tone) => setFlash({ text, tone, id: ++ids });
    const show = (title: string, text: string, seconds: number) => {
      setBanner({ title, text, id: ++ids });
      g.bannerOff = g.time + seconds;
    };
    const shout = (on: boolean) => {
      if (g.call === on) return;
      g.call = on;
      setCall(on);
    };

    const startEnd = () => {
      for (const view of views.values()) scene.remove(view.group, view.mirror);
      views.clear();
      gone.length = 0;
      g.stones = [];
      g.thrown = 0;
      g.mapDirty = true;
      show(`End ${g.end + 1} von ${format.ends}`, g.first === 1 ? 'Die Pinguine beginnen – du hast den letzten Stein.' : 'Du beginnst.', 3.2);
    };

    const hideAids = () => {
      dots.visible = false;
      marker.visible = false;
      reach.visible = false;
      band.visible = false;
      powerRef.current?.classList.remove('is-on');
      if (mapAimRef.current) mapAimRef.current.style.display = 'none';
      g.shown = '';
    };

    const beginTurn = () => {
      g.turn = ((g.first + g.thrown) % 2) as Team;
      g.wait = addView(g.turn, g.thrown);
      g.rock = null;
      g.touched = false;
      g.takeouts = 0;
      g.outWhy = '';
      g.sweep = 0;
      g.swept = false;
      g.houseCam = 0;
      g.t = 0;
      trail.reset();
      thrower.group.visible = false;
      if (g.turn === 0) {
        g.phase = 'aim';
        g.pulling = false;
        g.keyAim = 0;
        g.keyPower = 0.42;
        io.ignore = io.held;
        io.fire = false;
        setView(g.wait, 0, HACK);
        pushHud('aim');
      } else {
        g.phase = 'think';
        g.shot = chooseShot(g.stones, 1, level);
        setView(g.wait, (HACK * g.shot.aim) / tee, HACK);
        thrower.group.visible = true;
        thrower.lie = 0;
        thrower.group.position.set(1.05, 0, -(HACK - 0.5));
        thrower.group.rotation.y = -Math.PI / 2;
        squeaks(2);
        pushHud('watch');
      }
    };

    const throwStone = (shot: Shot) => {
      const aim = clamp(shot.aim, -AIM_MAX, AIM_MAX);
      const length = Math.hypot(aim, tee);
      g.shot = { ...shot, aim };
      g.dir = [aim / length, tee / length];
      g.run = -HACK / g.dir[1];
      g.runTime = (2 * g.run) / speedOf(shot.power);
      g.phase = 'deliver';
      g.t = 0;
      g.go = 0;
      io.fire = false;
      hideAids();
      sound.whoosh();
      haptic(12);
      if (g.turn === 0) setDone((d) => (d.pull ? d : { ...d, pull: true }));
      pushHud(g.turn === 0 ? 'sweep' : 'watch');
    };

    const onEvent = (event: StepEvent) => {
      const rock = g.rock;
      if (event.kind === 'hit') {
        if (rock && (event.a === rock.id || event.b === rock.id)) g.touched = true;
        clack(event.force);
        const at = { x: event.x, y: 0.14, z: -event.y };
        sparks.burst(at, Math.min(60, 10 + Math.round(event.force * 9)), ['#ffffff', '#bfefff', TEAM_COLOR[g.turn]], {
          speed: [0.6, 1.4 + event.force * 0.7],
          up: 1.6,
          life: [0.25, 0.75],
          size: [0.04, 0.12],
          gravity: 7,
          intensity: 2.6,
        });
        dust.burst(at, 14, ['#ffffff', '#dff3ff'], { speed: [0.3, 1.6], up: 0.8, life: [0.4, 0.9], size: [0.1, 0.24], gravity: 2.5, alpha: 0.55 });
        if (!calm) shake.kick(Math.min(0.6, event.force * 0.1));
        haptic(event.force > 3 ? [30, 30, 40] : 14);
        if (event.force > 2.2) cheer(0.5);
        // A hard hit plays for a moment in slow motion.
        if (event.force > 3.2 && !calm && g.slow <= -1) g.slow = 0.5;
        return;
      }
      const view = views.get(event.id);
      if (view) {
        view.leaving = 0.001;
        view.vx = event.vx;
        view.vz = -event.vy;
        gone.push(view);
      }
      g.mapDirty = true;
      sound.pop();
      dust.burst({ x: event.x, y: 0.1, z: -event.y }, 12, ['#ffffff'], { speed: [0.4, 1.8], up: 1, life: [0.3, 0.7], size: [0.1, 0.22], gravity: 3, alpha: 0.6 });
      if (rock && event.id === rock.id) {
        g.outWhy = event.why;
        return;
      }
      if (event.team !== g.turn) {
        g.takeouts++;
        if (g.turn === 0) {
          g.bonus += TAKEOUT_POINTS;
          say(`${g.takeouts > 1 ? 'Doppelt rausgekickt!' : 'Rausgekickt!'} +${TAKEOUT_POINTS}`, 'good');
          sound.coin();
          cheer(1);
          rink.flash(TEAM_COLOR[0]);
        } else {
          say('Dein Stein ist raus!', 'bad');
          rink.flash(TEAM_COLOR[1]);
        }
      }
    };

    /** All stones lie still: what did the shot bring? */
    const rest = () => {
      const rock = g.rock!;
      const mine = g.turn === 0;
      shout(false);
      broom.visible = false;
      marker.visible = false;
      reach.visible = false;
      band.visible = false;
      if (tooShort(rock, g.touched)) {
        rock.inPlay = false;
        const view = views.get(rock.id);
        if (view) {
          view.leaving = 0.001;
          view.vx = 0;
          view.vz = 0;
          gone.push(view);
        }
        dust.burst({ x: rock.x, y: 0.1, z: -rock.y }, 16, ['#ffffff'], { speed: [0.3, 1.4], up: 1.2, life: [0.4, 0.8], size: [0.1, 0.24], gravity: 3, alpha: 0.6 });
        say(mine ? 'Zu kurz!' : 'Zu kurz – Glück gehabt!', mine ? 'bad' : 'good');
        if (mine) sound.wrong();
      } else if (!rock.inPlay) {
        if (g.takeouts === 0) {
          say(mine ? (g.outWhy === 'seite' ? 'An die Bande!' : 'Zu weit!') : 'Daneben!', mine ? 'bad' : 'good');
          if (mine) sound.wrong();
        }
      } else {
        const ring = ringOf(rock);
        if (ring >= 0 && mine) {
          g.bonus += RING_POINTS[ring]!;
          say(`${RING_TEXT[ring]} +${RING_POINTS[ring]}`, 'good');
          cheer(ring === 0 ? 1.5 : 0.8);
          rink.flash(TEAM_COLOR[0]);
          if (ring === 0) {
            sound.sparkle();
            squeaks();
            confetti.burst(camera, scene);
          } else sound.ding();
        } else if (ring >= 0) {
          if (ring === 0) say('Die Pinguine treffen die Mitte!', 'bad');
          thrower.cheer = 1.2;
          rink.flash(TEAM_COLOR[1]);
        } else if (mine && g.takeouts === 0) say(rock.y < tee ? 'Davor – ein Wächter' : 'Knapp vorbei', 'ok');
      }
      g.phase = 'rest';
      g.t = 0;
      g.thrown++;
      g.mapDirty = true;
      pushHud();
    };

    const endGame = () => {
      const [own, other] = g.score;
      g.phase = 'over';
      g.t = 0;
      g.fire = own > other ? 0.3 : Infinity;
      show(own > other ? 'Gewonnen! 🏆' : own === other ? 'Unentschieden!' : 'Die Pinguine gewinnen', `${own} : ${other}`, Infinity);
      if (own > other) {
        sound.reveal();
        confetti.burst(camera, scene);
        cheer(2);
        squeaks(9);
      } else if (own === other) sound.ding();
      else sound.fail();
      rink.flash(own >= other ? TEAM_COLOR[0] : TEAM_COLOR[1]);
      pushHud('over');
    };

    const camPos = new THREE.Vector3(0, 8.5, 10);
    const camLook = new THREE.Vector3(0, 5, -40);
    const wantPos = new THREE.Vector3();
    const wantLook = new THREE.Vector3();
    const introPos = camPos.clone();
    const introLook = camLook.clone();
    const follow = new THREE.Vector3();
    const followLook = new THREE.Vector3();
    const focus = { x: 0, z: -HACK };

    /** The preview while aiming: the way, where the stone stops by itself and how far sweeping can carry it. */
    const preview = (aim: number, power: number, spinNow: Shot['spin']) => {
      const key = `${aim.toFixed(3)}|${power.toFixed(3)}|${spinNow}`;
      const stoneX = (HACK * aim) / tee;
      if (g.wait) setView(g.wait, stoneX, HACK);
      if (key !== g.shown) {
        g.shown = key;
        const shot: Shot = { aim, power, spin: spinNow };
        const calmWay = previewPath(shot);
        const far = previewPath(shot, 1).stop;
        g.path = [stoneX, HACK, ...calmWay.points];
        place(calmWay.stop, far);
        powerRef.current?.style.setProperty('--p', power.toFixed(3));
      }
      // The dots wander along the way.
      const flow = calm ? 0 : (g.time * 1.5) % 1;
      const n = Math.min(DOTS, g.path.length / 2 - 1);
      for (let i = 0; i < n; i++) {
        const x = g.path[i * 2]! + (g.path[i * 2 + 2]! - g.path[i * 2]!) * flow;
        const y = g.path[i * 2 + 1]! + (g.path[i * 2 + 3]! - g.path[i * 2 + 1]!) * flow;
        dummy.position.set(x, 0.012, -y);
        dummy.scale.setScalar(i === 0 ? flow : 1 - (i / n) * 0.35);
        dummy.updateMatrix();
        dots.setMatrixAt(i, dummy.matrix);
      }
      dots.count = Math.max(0, n);
      dots.instanceMatrix.needsUpdate = true;
      dots.visible = true;
      powerRef.current?.classList.add('is-on');
    };

    /** The ring where the stone stops by itself, the ring where it stops when swept all the way, the band between. */
    const place = (stop: [number, number], far: [number, number]) => {
      const inside = distanceToTee({ x: stop[0], y: stop[1] }) <= HOUSE_R + STONE_R;
      const short = far[1] - STONE_R < SHEET.hog;
      const through = stop[1] - STONE_R > SHEET.back || Math.abs(stop[0]) + STONE_R > SHEET.half;
      markColor.set(inside ? '#9be15d' : short || through ? '#ff6b84' : '#ffffff');
      markLook.color.copy(markColor).multiplyScalar(1.8);
      beamLook.color.copy(markColor).multiplyScalar(1.4);
      softLook.color.copy(markColor).multiplyScalar(1.3);
      marker.position.set(stop[0], 0.012, -stop[1]);
      reach.position.set(far[0], 0.011, -far[1]);
      const dx = far[0] - stop[0];
      const dz = -(far[1] - stop[1]);
      const length = Math.hypot(dx, dz);
      band.position.set((stop[0] + far[0]) / 2, 0.01, -(stop[1] + far[1]) / 2);
      band.rotation.y = Math.atan2(dx, dz);
      band.scale.set(0.09, 1, Math.max(0.001, length));
      marker.visible = true;
      reach.visible = length > 0.08;
      band.visible = length > 0.08;
      // The same on the little map of the house.
      const aimMap = mapAimRef.current;
      if (aimMap) {
        const [ring, line, end] = aimMap.children as unknown as [SVGCircleElement, SVGLineElement, SVGCircleElement];
        const near = Math.abs(stop[0]) < MAP + 0.4 && Math.abs(stop[1] - tee) < MAP + 0.4;
        const farNear = Math.abs(far[0]) < MAP + 0.4 && Math.abs(far[1] - tee) < MAP + 0.4;
        aimMap.style.display = near || farNear ? '' : 'none';
        aimMap.style.color = `#${markColor.getHexString()}`;
        ring.setAttribute('cx', stop[0].toFixed(2));
        ring.setAttribute('cy', (tee - stop[1]).toFixed(2));
        end.setAttribute('cx', far[0].toFixed(2));
        end.setAttribute('cy', (tee - far[1]).toFixed(2));
        line.setAttribute('x1', stop[0].toFixed(2));
        line.setAttribute('y1', (tee - stop[1]).toFixed(2));
        line.setAttribute('x2', far[0].toFixed(2));
        line.setAttribute('y2', (tee - far[1]).toFixed(2));
      }
    };

    const events: StepEvent[] = [];
    startEnd();
    let clock = performance.now();

    const update = (frame: number) => {
      // The engine never passes more than 0.05 s, so a slow phone would play in slow motion. The stones move
      // in fixed steps anyway: take up to a tenth of a second, and the game keeps its pace down to ten pictures a second.
      const now = performance.now();
      const dt = Math.min(0.1, Math.max(frame, (now - clock) / 1000));
      clock = now;
      g.time += dt;
      const hurry = g.turn === 1 && io.held ? 2.6 : 1;
      // Slow motion runs out, then it pauses for a second before the next hit may trigger it again.
      if (g.slow > -1) g.slow -= dt;
      const pace = (g.slow > 0 ? 0.28 : 1) * (g.turn === 1 ? 1.25 * hurry : 1);
      g.t += dt * (g.phase === 'score' || g.phase === 'over' || g.phase === 'intro' ? 1 : hurry);
      if (g.time > g.bannerOff) {
        g.bannerOff = Infinity;
        setBanner(null);
      }

      // How hard the ice is rubbed: from the way of the finger, or the space bar.
      const rate = io.scrub / Math.max(dt, 0.008);
      const wanted = g.phase === 'slide' && g.turn === 0 ? Math.max(clamp(rate / 1100, 0, 1), io.keys.has(' ') ? 1 : 0) : 0;
      g.sweep += (wanted - g.sweep) * Math.min(1, dt * (wanted > g.sweep ? 14 : 5));
      g.broom += io.scrub * 0.035 + (io.keys.has(' ') ? dt * 22 : 0);
      io.scrub = 0;

      if (g.phase === 'intro') {
        if (g.t > (calm ? 1.2 : 3.4)) beginTurn();
      } else if (g.phase === 'aim') {
        const keys = io.keys;
        const turn = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
        const push = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
        g.keyAim = clamp(g.keyAim + turn * dt * 1.1, -AIM_MAX, AIM_MAX);
        g.keyPower = clamp(g.keyPower + push * dt * 0.35, 0.06, 1);
        const spinNow: Shot['spin'] = level === 1 ? 0 : io.spin;
        let thrown = false;
        if (io.held && !io.ignore) {
          g.pulling = true;
          g.pullPower = clamp(io.dy / io.range, 0, 1);
          g.pullAim = clamp((-io.dx / io.half) * 2.6, -AIM_MAX, AIM_MAX);
        } else {
          if (!io.held) io.ignore = false;
          if (g.pulling) {
            g.pulling = false;
            // A tiny pull is taken back.
            if (g.pullPower >= 0.06) {
              throwStone({ aim: g.pullAim, power: g.pullPower, spin: spinNow });
              thrown = true;
            }
          }
        }
        if (!thrown && io.fire) {
          throwStone({ aim: g.keyAim, power: g.keyPower, spin: spinNow });
          thrown = true;
        }
        if (!thrown) preview(g.pulling ? g.pullAim : g.keyAim, g.pulling ? g.pullPower : g.keyPower, spinNow);
      } else if (g.phase === 'think') {
        // The thrower waddles behind the stone and lies down on its belly.
        const walk = smooth(0.1, 0.8, g.t);
        const stoneX = g.wait ? g.wait.group.position.x : 0;
        thrower.group.position.set(1.05 + (stoneX - 1.05) * walk, 0, -(HACK - 0.5 - walk));
        thrower.group.rotation.y = -Math.PI / 2 - (Math.PI / 2) * walk;
        thrower.lie = smooth(0.85, 1.2, g.t);
        if (g.t > 1.5) throwStone(g.shot);
      } else if (g.phase === 'deliver') {
        // Pushed off: faster and faster up to the line, there the stone is let go.
        g.go = Math.min(g.runTime, g.go + dt * pace);
        const t = g.go;
        const s = -g.run + (speedOf(g.shot.power) * t * t) / (2 * g.runTime);
        const x = g.dir[0] * s;
        const y = g.dir[1] * s;
        if (g.wait) setView(g.wait, x, y);
        if (g.turn === 1) {
          thrower.lie = 1;
          thrower.group.rotation.y = Math.atan2(g.dir[0], -g.dir[1]);
          thrower.group.position.set(x - g.dir[0] * 1.5, 0, -(y - g.dir[1] * 1.5));
        }
        trail.follow(x, 0.07, -y, dt, camera);
        ice.set((speedOf(g.shot.power) * t) / g.runTime, 0);
        if (t >= g.runTime && g.wait) {
          const rock = launch(g.shot, g.turn, g.wait.id);
          g.stones.push(rock);
          g.rock = rock;
          g.phase = 'slide';
          g.t = 0;
          g.acc = 0;
          g.moving = true;
          g.slide = speedOf(g.shot.power) * 0.55;
          g.slow = -1;
          if (g.turn === 1) sound.click(0.7);
        }
      } else if (g.phase === 'slide') {
        const rock = g.rock!;
        g.acc += dt * pace;
        while (g.acc >= STEP && g.moving) {
          g.acc -= STEP;
          events.length = 0;
          g.moving = step(g.stones, STEP, g.sweep, g.turn === 0 ? rock.id : -1, events);
          for (const event of events) onEvent(event);
        }
        const speed = rock.inPlay ? Math.hypot(rock.vx, rock.vy) : 0;
        ice.set(speed, g.sweep);
        if (g.turn === 1 && g.slide > 0) {
          // The thrower glides on a little, then gets up.
          g.slide = Math.max(0, g.slide - dt * pace * 4.5);
          thrower.group.position.x += g.dir[0] * g.slide * dt * pace;
          thrower.group.position.z -= g.dir[1] * g.slide * dt * pace;
        } else if (g.turn === 1) thrower.lie = Math.max(0, thrower.lie - dt * 2.5);
        if (rock.inPlay) trail.follow(rock.x, 0.07, -rock.y, dt, camera);
        else trail.reset();
        if (g.turn === 0 && rock.inPlay && speed > 0.05 && !g.touched) {
          const near = glide(rock, 0).stop;
          const far = glide(rock, 1).stop;
          place(near, far);
          // The call of the skip: sweep while the stone would not reach the house by itself.
          shout(near[1] < tee - HOUSE_R - STONE_R && far[1] > tee - HOUSE_R);
          if (g.sweep > 0.05) {
            if (!g.swept) {
              brush();
              setDone((d) => (d.rub ? d : { ...d, rub: true }));
            }
            g.swept = true;
            const ux = rock.vx / speed;
            const uy = rock.vy / speed;
            const swing = Math.sin(g.broom) * 0.2;
            const bx = rock.x + ux * 0.62 + uy * swing;
            const by = rock.y + uy * 0.62 - ux * swing;
            broom.visible = true;
            broom.position.set(bx, 0, -by);
            broom.rotation.y = Math.atan2(-ux, uy);
            if (Math.random() < dt * 46 * g.sweep) {
              dust.emit(bx + (Math.random() - 0.5) * 0.3, 0.05, -by, (Math.random() - 0.5) * 1.6, 0.5 + Math.random() * 0.9, (Math.random() - 0.5) * 1.2, 0.5, 0.13, '#ffffff', { gravity: 2.4, alpha: 0.6 });
              sparks.emit(bx, 0.04, -by, (Math.random() - 0.5) * 2, 0.6 + Math.random(), (Math.random() - 0.5) * 2, 0.35, 0.05, '#bfefff', { gravity: 5, intensity: 2.2 });
            }
            if (g.sweep > 0.6 && Math.random() < dt * 9) haptic(4);
          } else broom.visible = false;
        } else if (g.turn === 0) {
          marker.visible = false;
          reach.visible = false;
          band.visible = false;
          broom.visible = false;
          shout(false);
        }
        if (!g.moving) {
          ice.set(0, 0);
          rest();
        }
      } else if (g.phase === 'rest') {
        ice.set(0, 0);
        if (g.rock?.inPlay) trail.follow(g.rock.x, 0.07, -g.rock.y, dt, camera);
        if (g.turn === 1) thrower.lie = Math.max(0, thrower.lie - dt * 2.5);
        if (g.t > 1.25) {
          if (g.thrown >= format.stones * 2) {
            g.phase = 'score';
            g.t = 0;
            g.result = scoreEnd(g.stones);
            g.counted = 0;
            g.announced = false;
            thrower.group.visible = false;
            pushHud('score');
          } else beginTurn();
        }
      } else if (g.phase === 'score') {
        const { counting, team } = g.result;
        // One after the other, the stones that count light up.
        while (g.counted < counting.length && g.t > 1.2 + g.counted * 0.75) {
          const stone = g.stones.find((s) => s.id === counting[g.counted]);
          if (stone) {
            halo.position.set(stone.x, 0.014, -stone.y);
            halo.material.color.set(TEAM_COLOR[stone.team]).multiplyScalar(2.2);
            halo.visible = true;
            g.haloAge = 0;
            sparks.burst({ x: stone.x, y: 0.3, z: -stone.y }, 26, [TEAM_COLOR[stone.team], '#ffffff'], { speed: [0.6, 2.4], up: 2, life: [0.4, 0.9], size: [0.05, 0.13], gravity: 5, intensity: 2.8 });
          }
          sound.pluck(g.counted * 2 + 2);
          say(String(g.counted + 1), team === 0 ? 'good' : 'ok');
          g.counted++;
        }
        if (!g.announced && g.t > 1.2 + counting.length * 0.75 + 0.45) {
          g.announced = true;
          g.hold = g.t + 3;
          if (team !== null) g.score[team] += g.result.points;
          const text = team === 0 ? `Du holst ${points(g.result.points)}!` : team === 1 ? `Die Pinguine holen ${points(g.result.points)}.` : 'Kein Stein im Haus – niemand punktet.';
          show(`End ${g.end + 1}`, text, Infinity);
          if (team === 0) {
            sound.coin();
            squeaks();
            cheer(1.2);
            rink.flash(TEAM_COLOR[0]);
            if (g.result.points >= 2) confetti.burst(camera, scene);
          } else {
            sound.unpluck();
            if (team === 1) rink.flash(TEAM_COLOR[1]);
          }
          pushHud('score');
        }
        if (g.announced && g.t > g.hold) {
          halo.visible = false;
          if (g.end + 1 < format.ends) {
            g.first = nextFirst(g.first, team);
            g.end++;
            startEnd();
            beginTurn();
          } else endGame();
        }
      } else if (g.phase === 'over') {
        if (g.t > g.fire) {
          // Rockets over the lake.
          g.fire = g.t + 0.35 + Math.random() * 0.4;
          const colors = [HATS[Math.floor(Math.random() * 7)]!, '#ffffff'];
          rockets.burst({ x: Math.random() * 16 - 8, y: 6.5 + Math.random() * 5, z: -tee - 5 - Math.random() * 12 }, 80, colors, { speed: [1.5, 5.5], life: [0.8, 1.7], size: [0.16, 0.4], gravity: 2, drag: 1.3, intensity: 3.2 });
          boom();
          cheer(1.4);
        }
        if (g.t > (g.score[0] > g.score[1] ? 4.2 : 3)) {
          g.phase = 'done';
          const [own, other] = g.score;
          finish.current({
            score: matchScore(own, other, g.bonus),
            stars: matchStars(own, other),
            summary: `${own} : ${other} gegen die Pinguine ${own > other ? 'gewonnen' : own === other ? '– unentschieden' : 'verloren'}`,
          });
        }
      }

      // The stones follow the rules; turning ones show their turn.
      for (const stone of g.stones) {
        const view = views.get(stone.id);
        if (!view || view.leaving > 0) continue;
        setView(view, stone.x, stone.y);
        const speed = Math.hypot(stone.vx, stone.vy);
        if (speed > 0) {
          const way = stone.spin !== 0 ? stone.spin : stone.id % 2 === 0 ? 0.4 : -0.4;
          view.group.rotation.y -= way * (0.9 + speed * 0.3) * dt * pace;
          view.mirror.rotation.y = view.group.rotation.y;
        }
      }
      // Stones that left the ice slide on for a moment and shrink away.
      for (let i = gone.length - 1; i >= 0; i--) {
        const view = gone[i]!;
        view.leaving += dt;
        view.group.position.x += view.vx * dt * 0.6;
        view.group.position.z += view.vz * dt * 0.6;
        const size = Math.max(0, 1 - view.leaving / 0.5);
        view.group.scale.setScalar(size);
        view.mirror.position.set(view.group.position.x, -0.002, view.group.position.z);
        view.mirror.scale.set(size, -size, size);
        if (size === 0) {
          scene.remove(view.group, view.mirror);
          views.delete(view.id);
          gone.splice(i, 1);
        }
      }
      if (g.haloAge < 1) {
        g.haloAge = Math.min(1, g.haloAge + dt * 1.3);
        halo.scale.setScalar(1 + g.haloAge * 1.6);
        halo.material.opacity = 1 - g.haloAge;
      }
      if (marker.visible) {
        const pulse = 1 + Math.sin(g.time * 6) * 0.07;
        markRing.scale.set(pulse, 1, pulse);
        beamLook.opacity = 0.24 + Math.sin(g.time * 4) * 0.08;
        // Seen from above, a tall beam would lie across the house.
        beam.scale.y = g.phase === 'aim' ? 1 : 1 - g.houseCam * 0.8;
      }

      // The little map of the house.
      if (g.moving || g.mapDirty) {
        g.mapDirty = false;
        const marks = mapRef.current?.children;
        if (marks) {
          const lying = g.moving ? [] : scoreEnd(g.stones).counting;
          for (let i = 0; i < marks.length; i++) {
            const mark = marks[i] as SVGCircleElement;
            const stone = g.stones[i];
            if (!stone || !stone.inPlay || Math.abs(stone.x) > MAP + STONE_R || Math.abs(stone.y - tee) > MAP + STONE_R) {
              mark.style.display = 'none';
              continue;
            }
            mark.style.display = '';
            mark.setAttribute('cx', stone.x.toFixed(2));
            mark.setAttribute('cy', (tee - stone.y).toFixed(2));
            mark.setAttribute('fill', TEAM_COLOR[stone.team]);
            mark.setAttribute('stroke', lying.includes(stone.id) ? '#ffffff' : '#10192c');
          }
        }
      }

      // Penguins: they look at what happens, the thrower too.
      const rock = g.rock && g.rock.inPlay ? g.rock : null;
      if (rock && (g.phase === 'slide' || g.phase === 'rest')) {
        focus.x = rock.x;
        focus.z = -rock.y;
      } else if (g.phase === 'deliver' && g.wait) {
        focus.x = g.wait.group.position.x;
        focus.z = g.wait.group.position.z;
      } else if (g.phase === 'score' || g.phase === 'over') {
        focus.x = 0;
        focus.z = -tee;
      } else if (g.phase === 'aim' || g.phase === 'think') {
        focus.x = 0;
        focus.z = -HACK;
      }
      for (const penguin of crowd) penguin.tick(g.time, dt, g.phase === 'over' ? { x: camera.position.x, z: camera.position.z } : focus);
      if (thrower.group.visible) thrower.tick(g.time, dt, g.phase === 'think' ? undefined : focus);

      // The camera.
      const k = clamp(0.66 / camera.aspect, 1, 1.9);
      const aimNow = g.phase === 'aim' ? (g.pulling ? g.pullAim : g.keyAim) : 0;
      let quick = 3.2;
      if (g.phase === 'intro') {
        const e = smooth(0.4, calm ? 1.2 : 3.2, g.t);
        wantPos.set(0, 2.1, -HACK + 4);
        wantLook.set(0, 0.3, -7);
        camPos.lerpVectors(introPos, wantPos, e);
        camLook.lerpVectors(introLook, wantLook, e);
        quick = 0;
      } else if (g.phase === 'think') {
        // From the side, so the penguin does not stand in the way of the view.
        wantPos.set(-1.1, 3.1, -HACK + 5.2);
        wantLook.set(0.1, 0.2, 0.5);
        quick = 2.4;
      } else if (g.phase === 'aim') {
        wantPos.set(aimNow * 0.12, 2.1, -HACK + 4);
        wantLook.set(aimNow * 0.5, 0.3, -7);
        quick = 2.4;
      } else if (g.phase === 'deliver' || g.phase === 'slide' || g.phase === 'rest') {
        const sx = rock ? rock.x : g.phase === 'deliver' && g.wait ? g.wait.group.position.x : 0;
        const sz = rock ? -rock.y : g.phase === 'deliver' && g.wait ? g.wait.group.position.z : -tee;
        if (g.phase !== 'deliver') g.houseCam = rock ? Math.max(g.houseCam, smooth(10.5, 14.5, rock.y)) : Math.min(1, g.houseCam + dt * 2.2);
        follow.set(sx * 0.7, 1.55 + 0.25 * k, sz + 3.3);
        followLook.set(sx * 0.9, 0.25, sz - 4.5);
        wantPos.set(0, 6.6 * k, -tee + 6 * k).lerp(follow, 1 - g.houseCam);
        wantLook.set(0, 0, -tee - 0.2).lerp(followLook, 1 - g.houseCam);
        quick = 4;
      } else if (g.phase === 'score') {
        wantPos.set(0, 9.4 * k, -tee + 2.4);
        wantLook.set(0, 0, -tee - 0.05);
        quick = 2.2;
      } else {
        const angle = Math.sin(g.t * 0.35) * 0.7;
        wantPos.set(Math.sin(angle) * 7 * k, 3.6 * k, -tee + Math.cos(angle) * 7.5 * k);
        wantLook.set(0, 1.6, -tee - 2);
        quick = 1.6;
      }
      if (quick > 0) {
        const ease = 1 - Math.exp(-dt * quick);
        camPos.lerp(wantPos, ease);
        camLook.lerp(wantLook, ease);
      }
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      shake.apply(camera, dt, 0.3);
      rink.moon.position.set(camLook.x - 7, 16, clamp(camLook.z, -tee, 2) + 9);
      rink.moon.target.position.set(camLook.x, 0, clamp(camLook.z, -tee, 2));

      rink.tick(g.time, dt, camera);
      sparks.update(dt);
      dust.update(dt);
      rockets.update(dt);
      confetti.update(dt);
    };

    return {
      scene,
      camera,
      update,
      dispose: () => ice.stop(),
      fx: { bloom: { strength: 0.45, radius: 0.55, threshold: 1.1 }, vignette: 0.42, exposure: 1.08 },
    };
  });

  useEffect(() => {
    if (!flash) return;
    const timer = window.setTimeout(() => setFlash(null), 1300);
    return () => window.clearTimeout(timer);
  }, [flash]);

  const status =
    hud.phase === 'aim'
      ? level === 2
        ? 'Du bist dran: zurückziehen, zielen, loslassen – und den Dreh wählen'
        : 'Du bist dran: zurückziehen, zielen, loslassen'
      : hud.phase === 'sweep'
        ? 'Reib schnell übers Eis: Gewischt gleitet der Stein weiter'
        : hud.phase === 'watch'
          ? 'Die Pinguine sind dran · gedrückt halten = schneller'
          : hud.phase === 'score'
            ? 'Wertung: Wer liegt näher an der Mitte?'
            : hud.phase === 'over'
              ? 'Das Spiel ist aus.'
              : 'Bring deine Steine näher an die Mitte als die Pinguine.';
  const dotsFor = (team: Team) => (
    <span className="curl-dots" aria-hidden="true">
      {Array.from({ length: format.stones }, (_, i) => (
        <span key={i} className={`curl-dot ${i < hud.left[team] ? 'is-left' : ''}`} />
      ))}
    </span>
  );

  return (
    <GameShell label={`🥌 End ${hud.end + 1} / ${format.ends}`} onExit={onQuit} accent="#2ec5ff" night className="arena-shell curl-shell">
      <div
        className="curl-score"
        role="group"
        aria-label={`Spielstand: du ${hud.score[0]}, Pinguine ${hud.score[1]}. Noch ${hud.left[0]} ${hud.left[0] === 1 ? 'Stein' : 'Steine'} für dich, ${hud.left[1]} für die Pinguine.`}
      >
        <span className={`curl-team is-me ${hud.turn === 0 && hud.phase !== 'score' && hud.phase !== 'over' ? 'is-on' : ''}`} style={{ '--team': TEAM_COLOR[0] } as CSSProperties}>
          <b>Du</b>
          {dotsFor(0)}
        </span>
        <span className="curl-points" aria-hidden="true">
          <strong>{hud.score[0]}</strong> : <strong>{hud.score[1]}</strong>
        </span>
        <span className={`curl-team is-them ${hud.turn === 1 && hud.phase !== 'score' && hud.phase !== 'over' ? 'is-on' : ''}`} style={{ '--team': TEAM_COLOR[1] } as CSSProperties}>
          {dotsFor(1)}
          <b aria-hidden="true">🐧</b>
        </span>
      </div>
      <div
        ref={areaRef}
        className={`arena-stage curl-stage is-${hud.phase}`}
        tabIndex={0}
        role="application"
        aria-label="Eisbahn. Zum Werfen zurückziehen und loslassen, zum Wischen über das Eis reiben. Mit Tasten: Pfeile zielen, Leertaste wirft und wischt."
      >
        <canvas ref={canvasRef} className="arena-canvas" role="img" aria-label="Die Eisbahn mit dem Haus und den Steinen" />
        <div className="curl-mapbox" aria-hidden="true">
          <svg className="curl-map" viewBox={`${-MAP} ${-MAP} ${MAP * 2} ${MAP * 2}`}>
            <circle r={RINGS[3]} fill="#2f7df6" opacity="0.75" />
            <circle r={RINGS[2]} fill="#dff3ff" />
            <circle r={RINGS[1]} fill="#ff4f6d" opacity="0.85" />
            <circle r={RINGS[0]} fill="#ffffff" />
            <g ref={mapAimRef} style={{ display: 'none' }}>
              <circle r={STONE_R + 0.06} fill="none" stroke="currentColor" strokeWidth="0.12" />
              <line stroke="currentColor" strokeWidth="0.12" strokeLinecap="round" strokeDasharray="0.02 0.24" />
              <circle r={0.1} fill="currentColor" />
            </g>
            <g ref={mapRef}>
              {Array.from({ length: format.stones * 2 }, (_, i) => (
                <circle key={i} r={STONE_R} strokeWidth="0.07" style={{ display: 'none' }} />
              ))}
            </g>
          </svg>
          {hud.lying && hud.phase !== 'intro' && (
            <span className="curl-lying" style={{ '--team': TEAM_COLOR[hud.lying.team] } as CSSProperties}>
              {hud.lying.team === 0 ? 'Du' : '🐧'} +{hud.lying.points}
            </span>
          )}
        </div>
        <div ref={powerRef} className="curl-power" aria-hidden="true">
          <span className="curl-power__fill" />
          <span className="curl-power__mark" style={{ bottom: `${DRAW_POWER * 100}%` }} />
          <span className="curl-power__hard">💥</span>
        </div>
        {call && <p className="curl-call">Wischen!</p>}
        {hud.phase === 'aim' && !done.pull && (
          <span className="curl-finger is-pull" aria-hidden="true">
            👆
          </span>
        )}
        {hud.phase === 'sweep' && !done.rub && (
          <span className="curl-finger is-rub" aria-hidden="true">
            👆
          </span>
        )}
        {flash && (
          <p key={flash.id} className={`arena-flash is-${flash.tone}`}>
            {flash.text}
          </p>
        )}
        {banner && (
          <div key={banner.id} className="curl-banner">
            <strong>{banner.title}</strong>
            <span>{banner.text}</span>
          </div>
        )}
      </div>
      <div className="curl-bar">
        <p className="curl-status" role="status">
          {status}
        </p>
        {level === 2 && (
          <Segmented
            label="Dreh"
            value={spin === 1 ? 'rechts' : 'links'}
            options={[
              { value: 'links', label: '↺ Linkskurve' },
              { value: 'rechts', label: 'Rechtskurve ↻' },
            ]}
            onChange={(value) => turnSpin(value === 'rechts' ? 1 : -1)}
          />
        )}
      </div>
    </GameShell>
  );
}
