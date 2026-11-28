import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { environmentFrom, grainTexture, hdr, Sky, softDot, type SkyLook } from '../../arena/fx.ts';
import { RINGS, SHEET, STONE_R, type Team } from '../curling.ts';

/*
 * What Polar-Curling shows: a sheet of ice on a frozen lake at night – northern lights above, pines and
 * mountains around, strings of lights along the sides, penguins watching. The ice mirrors the stones:
 * under the half-clear sheet lies a second, upside-down copy of each stone.
 *
 * The rules count in metres with y down the ice; the picture has the house far away: x stays, y becomes −z.
 */

export const TEAM_COLOR: Record<Team, string> = { 0: '#ff4f6d', 1: '#ffd23f' };

/** Where the sheet begins behind the hack and ends behind the house (in y of the rules). */
const NEAR = -5.4;
const FAR = SHEET.back + 1.6;
/** Where a stone waits before it is thrown. */
export const HACK = -2.6;

const SKY: SkyLook = { top: '#040a26', horizon: '#0f3a64', bottom: '#081a30', stars: 1, aurora: 0.8 };

function flat(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  return geometry.rotateX(-Math.PI / 2);
}

/** A copy of a shape, moved and painted in one colour – to melt many parts into one mesh. */
function tinted(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  const part = geometry.clone().translate(x, y, z);
  const { r, g, b } = new THREE.Color(color);
  const colors = new Float32Array(part.attributes.position!.count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i);
  part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return part;
}

/** Many copies of one shape in one draw call. */
function scatter(geometry: THREE.BufferGeometry, material: THREE.Material, spots: { x: number; y: number; z: number; scale: [number, number, number]; turn?: number }[]): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, spots.length);
  const place = new THREE.Object3D();
  spots.forEach((spot, i) => {
    place.position.set(spot.x, spot.y, spot.z);
    place.scale.set(...spot.scale);
    place.rotation.y = spot.turn ?? 0;
    place.updateMatrix();
    mesh.setMatrixAt(i, place.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  return mesh;
}

/** Soft green and violet patches: the northern lights mirrored on the ice. */
function shimmerTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, 64, 256);
  const blobs: [number, number, number, string][] = [
    [20, 40, 46, 'rgba(60,255,170,0.55)'],
    [44, 120, 52, 'rgba(120,90,255,0.45)'],
    [18, 190, 44, 'rgba(60,255,200,0.5)'],
    [48, 236, 38, 'rgba(70,200,255,0.4)'],
  ];
  for (const [x, y, r, color] of blobs) {
    for (const offset of [-256, 0, 256]) {
      const gradient = ctx.createRadialGradient(x, y + offset, 0, x, y + offset, r);
      gradient.addColorStop(0, color);
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, 64, 256);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export interface Rink {
  sky: Sky;
  moon: THREE.DirectionalLight;
  /** The lights along the boards: they flash in a colour and come back to their own. */
  flash(color: THREE.ColorRepresentation): void;
  tick(time: number, dt: number, camera: THREE.Camera): void;
}

/**
 * The lake, the sheet with its house and lines, the boards, the lights, trees and mountains.
 * `rich` is false on a device that draws without effects: it gets coarser shadows and plainer ice.
 */
export function buildRink(scene: THREE.Scene, renderer: THREE.WebGLRenderer, rich: boolean): Rink {
  scene.fog = new THREE.Fog('#0b2238', 34, 120);
  const sky = new Sky(SKY);
  scene.add(sky);
  // The ice mirrors a sky with a green glow at the horizon – the northern lights themselves are too fine for that.
  environmentFrom(renderer, scene, { top: '#0a1a44', horizon: '#1f7480', bottom: '#0a2238' }, 0.9);

  // The moon stands behind the camera: so the ice shows no blinding glare where it mirrors the light.
  const moon = new THREE.DirectionalLight('#d6e4ff', 1.9);
  moon.castShadow = true;
  moon.shadow.mapSize.set(rich ? 2048 : 1024, rich ? 2048 : 1024);
  moon.shadow.radius = 4;
  moon.shadow.bias = -0.0005;
  moon.shadow.normalBias = 0.02;
  Object.assign(moon.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 60 });
  moon.shadow.camera.updateProjectionMatrix();
  scene.add(new THREE.HemisphereLight(0xb4d3ff, 0x1a2c48, 1.15), moon, moon.target);

  const length = FAR - NEAR;
  const middle = -(NEAR + FAR) / 2;
  const width = SHEET.half * 2;

  // The lake around the sheet – with a gap where the sheet lies, so the mirror below it stays visible.
  const lakeShape = new THREE.Shape();
  lakeShape.moveTo(-160, -160);
  lakeShape.lineTo(160, -160);
  lakeShape.lineTo(160, 160);
  lakeShape.lineTo(-160, 160);
  lakeShape.closePath();
  const gap = new THREE.Path();
  gap.moveTo(-SHEET.half, NEAR);
  gap.lineTo(-SHEET.half, FAR);
  gap.lineTo(SHEET.half, FAR);
  gap.lineTo(SHEET.half, NEAR);
  gap.closePath();
  lakeShape.holes.push(gap);
  const lake = new THREE.Mesh(flat(new THREE.ShapeGeometry(lakeShape)), new THREE.MeshStandardMaterial({ color: '#0d2c4a', roughness: 0.32, metalness: 0.1 }));
  lake.position.y = -0.02;
  lake.receiveShadow = true;
  scene.add(lake);

  // Below the sheet: a dark trough in which the mirrored stones lie.
  const trough = new THREE.Mesh(new THREE.BoxGeometry(width, 1.2, length), new THREE.MeshBasicMaterial({ color: '#0a2440', side: THREE.BackSide }));
  trough.position.set(0, -0.6 - 0.021, middle);
  scene.add(trough);

  const grain = grainTexture(0.1, 128);
  grain.repeat.set(6, 36);
  const sheet = new THREE.Mesh(
    flat(new THREE.PlaneGeometry(width, length)),
    new THREE.MeshPhysicalMaterial({ color: '#c4e6f8', map: grain, roughness: 0.16, clearcoat: rich ? 1 : 0, clearcoatRoughness: 0.08, transparent: true, opacity: 0.7 }),
  );
  sheet.position.set(0, 0, middle);
  sheet.receiveShadow = true;
  sheet.renderOrder = -10;
  scene.add(sheet);

  const shimmerMap = shimmerTexture();
  shimmerMap.repeat.set(1, 2);
  const shimmer = new THREE.Mesh(
    flat(new THREE.PlaneGeometry(width, length)),
    new THREE.MeshBasicMaterial({ map: shimmerMap, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  shimmer.position.set(0, 0.003, middle);
  shimmer.renderOrder = -9;
  scene.add(shimmer);

  // The house: painted rings with bright edges, and the lines.
  const paint = (color: THREE.ColorRepresentation, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  const addFlat = (geometry: THREE.BufferGeometry, material: THREE.Material, y: number, z: number, x = 0) => {
    const mesh = new THREE.Mesh(flat(geometry), material);
    mesh.position.set(x, y, z);
    mesh.renderOrder = -8;
    scene.add(mesh);
    return mesh;
  };
  const teeZ = -SHEET.tee;
  addFlat(new THREE.RingGeometry(RINGS[2], RINGS[3], 72), paint('#2f7df6', 0.62), 0.004, teeZ);
  addFlat(new THREE.RingGeometry(RINGS[0], RINGS[1], 56), paint('#ff4f6d', 0.66), 0.004, teeZ);
  addFlat(new THREE.CircleGeometry(RINGS[0], 32), paint('#ffffff', 0.8), 0.004, teeZ);
  const edge = paint(hdr('#bfefff', 1.7), 0.9);
  for (const radius of RINGS) addFlat(new THREE.RingGeometry(radius - 0.018, radius + 0.018, 72), edge, 0.006, teeZ);
  const line = paint('#143a66', 0.55);
  addFlat(new THREE.PlaneGeometry(0.035, SHEET.back - NEAR), line, 0.005, -(NEAR + SHEET.back) / 2);
  addFlat(new THREE.PlaneGeometry(width, 0.035), line, 0.005, teeZ);
  addFlat(new THREE.PlaneGeometry(width, 0.035), line, 0.005, -SHEET.back);
  // The hog line glows red: a stone has to get past it. The line where the stone is let go glows white.
  addFlat(new THREE.PlaneGeometry(width, 0.09), paint(hdr('#ff5a7a', 1.5), 0.85), 0.005, -SHEET.hog);
  addFlat(new THREE.PlaneGeometry(width, 0.06), paint(hdr('#ffffff', 1.3), 0.7), 0.005, 0);
  // The hack: two blocks to push off from.
  const block = new THREE.MeshStandardMaterial({ color: '#1c2233', roughness: 0.7 });
  for (const x of [-0.14, 0.14]) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.24), block);
    foot.position.set(x, 0.035, -HACK + 0.9);
    foot.castShadow = true;
    scene.add(foot);
  }

  // Boards along the sides and behind the house, with a strip of light.
  const board = new THREE.MeshStandardMaterial({ color: '#16233d', roughness: 0.5, metalness: 0.2 });
  const led = new THREE.MeshBasicMaterial({ color: hdr('#39e6ff', 2.2) });
  const ledHome = led.color.clone();
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, length + 0.2), board);
    wall.position.set(side * (SHEET.half + 0.1), 0.08, middle);
    wall.castShadow = true;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.035, length), led);
    strip.position.set(side * (SHEET.half + 0.03), 0.195, middle);
    scene.add(wall, strip);
  }
  const back = new THREE.Mesh(new THREE.BoxGeometry(width + 0.4, 0.2, 0.2), board);
  back.position.set(0, 0.08, -FAR - 0.1);
  const backStrip = new THREE.Mesh(new THREE.BoxGeometry(width, 0.035, 0.05), led);
  backStrip.position.set(0, 0.195, -FAR - 0.03);
  scene.add(back, backStrip);

  // Strings of lights on poles.
  const bulbs: number[] = [];
  const posts: Parameters<typeof scatter>[2] = [];
  for (const side of [-1, 1]) {
    const x = side * (SHEET.half + 0.75);
    let before: number | null = null;
    for (let z = 3; z >= -FAR - 1; z -= 5.4) {
      posts.push({ x, y: 1.3, z, scale: [1, 1, 1] });
      if (before !== null) {
        for (let k = 1; k <= 5; k++) {
          const t = k / 6;
          bulbs.push(x, 2.55 - Math.sin(t * Math.PI) * 0.5, before + (z - before) * t);
        }
      }
      before = z;
    }
  }
  scene.add(scatter(new THREE.CylinderGeometry(0.035, 0.05, 2.6, 6), new THREE.MeshStandardMaterial({ color: '#2a3550', roughness: 0.6 }), posts));
  const string = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(bulbs, 3)),
    new THREE.PointsMaterial({ map: softDot(), color: hdr('#ffc76a', 2.4), size: 0.62, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
  );
  scene.add(string);

  // Snow at the sides, pines behind it, mountains far away.
  const heaps = scatter(
    new THREE.SphereGeometry(1, 14, 8),
    new THREE.MeshStandardMaterial({ color: '#e6f2ff', roughness: 1 }),
    Array.from({ length: 16 }, (_, i) => ({
      x: (i % 2 === 0 ? -1 : 1) * (5.6 + ((i * 7) % 5) * 0.5),
      y: -0.1,
      z: 6 - (i >> 1) * 4.6 - (i % 3),
      scale: [1.9 + (i % 3) * 0.5, 0.42 + (i % 4) * 0.1, 3 + (i % 2)] as [number, number, number],
    })),
  );
  heaps.receiveShadow = true;
  scene.add(heaps);
  const spots: [number, number, number][] = [];
  for (let i = 0; i < 34; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const far = i >= 28;
    const x = far ? ((i * 37) % 26) - 13 : side * (7.2 + ((i * 13) % 9));
    const z = far ? -FAR - 7 - ((i * 5) % 9) : 9 - (i >> 1) * 2.7 - ((i * 7) % 3);
    spots.push([x, z, 1.1 + ((i * 11) % 7) * 0.16]);
  }
  const layers: [THREE.BufferGeometry, THREE.Material, number][] = [
    [new THREE.CylinderGeometry(0.12, 0.16, 0.7, 6), new THREE.MeshStandardMaterial({ color: '#4a3524', roughness: 1 }), 0.35],
    [new THREE.ConeGeometry(0.95, 1.5, 7), new THREE.MeshStandardMaterial({ color: '#1d6a52', roughness: 0.9, flatShading: true }), 1.3],
    [new THREE.ConeGeometry(0.72, 1.25, 7), new THREE.MeshStandardMaterial({ color: '#24805f', roughness: 0.9, flatShading: true }), 2.05],
    [new THREE.ConeGeometry(0.5, 1.05, 7), new THREE.MeshStandardMaterial({ color: '#eaf6ff', roughness: 1, flatShading: true }), 2.75],
  ];
  for (const [geometry, material, height] of layers) {
    scene.add(
      scatter(
        geometry,
        material,
        spots.map(([x, z, size], i) => ({ x, y: height * size - 0.05, z, scale: [size, size, size], turn: i * 1.3 })),
      ),
    );
  }
  const peaks = Array.from({ length: 9 }, (_, i) => ({
    height: 16 + ((i * 7) % 5) * 5,
    radius: 15 + ((i * 3) % 4) * 4,
    x: -92 + i * 23 + ((i * 5) % 3) * 4,
    z: -74 - ((i * 11) % 4) * 9,
    turn: i,
  }));
  const cone = new THREE.ConeGeometry(1, 1, 6);
  scene.add(
    scatter(
      cone,
      new THREE.MeshStandardMaterial({ color: '#15304f', roughness: 1, flatShading: true }),
      peaks.map((p) => ({ x: p.x, y: p.height / 2 - 1, z: p.z, scale: [p.radius, p.height, p.radius], turn: p.turn })),
    ),
    scatter(
      cone,
      new THREE.MeshStandardMaterial({ color: '#dcecff', roughness: 1, flatShading: true }),
      peaks.map((p) => ({ x: p.x, y: p.height * 0.82 - 0.9, z: p.z, scale: [p.radius * 0.36, p.height * 0.36, p.radius * 0.36], turn: p.turn })),
    ),
  );

  // Snow falls around the camera.
  const FLAKES = rich ? 260 : 120;
  const flakes = new Float32Array(FLAKES * 3);
  for (let i = 0; i < FLAKES; i++) flakes.set([Math.random() * 18 - 9, Math.random() * 9, Math.random() * 22 - 16], i * 3);
  const snowfall = new THREE.Points(
    new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(flakes, 3)),
    new THREE.PointsMaterial({ map: softDot(), color: '#ffffff', size: 0.11, transparent: true, opacity: 0.75, depthWrite: false }),
  );
  snowfall.frustumCulled = false;
  scene.add(snowfall);

  let flashed = 0;
  const flashColor = new THREE.Color();
  return {
    sky,
    moon,
    flash(color) {
      flashColor.set(color).multiplyScalar(3.2);
      flashed = 1;
    },
    tick(time, dt, camera) {
      sky.tick(time);
      shimmerMap.offset.y = time * 0.012;
      shimmerMap.offset.x = Math.sin(time * 0.07) * 0.15;
      shimmer.material.opacity = 0.18 + Math.sin(time * 0.6) * 0.06;
      string.material.size = 0.6 + Math.sin(time * 2.3) * 0.04;
      if (flashed > 0) {
        flashed = Math.max(0, flashed - dt * 0.9);
        led.color.copy(ledHome).lerp(flashColor, flashed);
      }
      const position = snowfall.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < FLAKES; i++) {
        let y = flakes[i * 3 + 1]! - dt * (0.5 + (i % 5) * 0.12);
        flakes[i * 3] = flakes[i * 3]! + Math.sin(time * 0.8 + i) * dt * 0.18;
        if (y < 0) {
          // A flake that landed starts again above, somewhere around the camera.
          y = 8 + Math.random();
          flakes[i * 3] = camera.position.x + Math.random() * 18 - 9;
          flakes[i * 3 + 2] = camera.position.z + Math.random() * 22 - 17;
        }
        flakes[i * 3 + 1] = y;
      }
      position.needsUpdate = true;
    },
  };
}

export interface StoneView {
  id: number;
  team: Team;
  group: THREE.Group;
  mirror: THREE.Group;
  /** Sliding off the ice: 0 = still in play, else the seconds since it left. */
  leaving: number;
  vx: number;
  vz: number;
}

/** Builds stones that share their shapes and materials: granite with a band of light and a handle in the colour of the team. */
export function stoneFactory(): (team: Team, id: number) => StoneView {
  const speckle = grainTexture(0.42, 64);
  speckle.repeat.set(4, 1);
  const granite = new THREE.MeshStandardMaterial({ color: '#a3acbb', map: speckle, roughness: 0.3, metalness: 0.15 });
  const body = new THREE.LatheGeometry(
    [
      [0, 0],
      [0.17, 0],
      [0.232, 0.03],
      [STONE_R, 0.085],
      [STONE_R, 0.115],
      [0.232, 0.17],
      [0.17, 0.2],
      [0, 0.2],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    40,
  );
  const band = new THREE.CylinderGeometry(STONE_R + 0.004, STONE_R + 0.004, 0.03, 40, 1, true);
  // Plate, stem and handle are one piece.
  const top = mergeGeometries([
    new THREE.CylinderGeometry(0.15, 0.165, 0.03, 32).translate(0, 0.212, 0),
    new THREE.CylinderGeometry(0.026, 0.03, 0.08, 10).translate(-0.07, 0.262, 0),
    new THREE.CapsuleGeometry(0.03, 0.17, 4, 10).rotateZ(Math.PI / 2).translate(0.02, 0.3, 0),
  ]);
  const looks = ([0, 1] as Team[]).map((team) => ({
    light: new THREE.MeshBasicMaterial({ color: hdr(TEAM_COLOR[team], 2.5) }),
    paint: new THREE.MeshPhysicalMaterial({ color: TEAM_COLOR[team], roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1, emissive: TEAM_COLOR[team], emissiveIntensity: 0.35 }),
  }));
  return (team, id) => {
    const look = looks[team]!;
    const group = new THREE.Group();
    const rock = new THREE.Mesh(body, granite);
    rock.castShadow = true;
    const ring = new THREE.Mesh(band, look.light);
    ring.position.y = 0.1;
    const handle = new THREE.Mesh(top, look.paint);
    handle.castShadow = true;
    group.add(rock, ring, handle);
    const mirror = group.clone();
    mirror.scale.y = -1;
    mirror.traverse((part) => (part.castShadow = false));
    return { id, team, group, mirror, leaving: 0, vx: 0, vz: 0 };
  };
}

export interface Penguin {
  group: THREE.Group;
  /** Leans forward onto the belly: 0 = stands, 1 = lies. */
  lie: number;
  /** Jumps and flaps: 1 = wild, fades by itself. */
  cheer: number;
  tick(time: number, dt: number, lookAt?: { x: number; z: number }): void;
}

/** Builds penguins with a hat and a scarf. They sway, follow the stone with their eyes and jump for joy. */
export function penguinFactory(): (hat: string, size?: number) => Penguin {
  // All colours of a penguin are painted on its points, so the whole body is one mesh.
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  const DARK = '#1b2334';
  const WHITE = '#f6fbff';
  const ORANGE = '#ff9a2e';
  const bodyShape = new THREE.CapsuleGeometry(0.2, 0.3, 6, 14);
  const bellyShape = new THREE.SphereGeometry(0.17, 14, 10).scale(1, 1.45, 0.62);
  const headShape = new THREE.SphereGeometry(0.165, 16, 12);
  const eyeShape = new THREE.SphereGeometry(0.046, 10, 8);
  const pupilShape = new THREE.SphereGeometry(0.024, 8, 6);
  const beakShape = new THREE.ConeGeometry(0.05, 0.13, 8).rotateX(Math.PI / 2);
  const wingShape = tinted(new THREE.SphereGeometry(0.1, 10, 8).scale(0.42, 1.9, 0.95), DARK, 0, -0.17, 0);
  const footShape = new THREE.SphereGeometry(0.075, 10, 6).scale(1, 0.34, 1.5);
  const scarfShape = new THREE.TorusGeometry(0.155, 0.045, 8, 18).rotateX(Math.PI / 2);
  const capShape = new THREE.SphereGeometry(0.172, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.46);
  const bobbleShape = new THREE.SphereGeometry(0.055, 8, 6);
  let count = 0;
  return (hat, size = 1) => {
    const parts = [
      tinted(bodyShape, DARK, 0, 0.4, 0),
      tinted(bellyShape, WHITE, 0, 0.38, 0.1),
      tinted(headShape, DARK, 0, 0.8, 0),
      tinted(beakShape, ORANGE, 0, 0.775, 0.2),
      tinted(scarfShape, hat, 0, 0.635, 0),
      tinted(capShape, hat, 0, 0.83, 0),
      tinted(bobbleShape, WHITE, 0, 1.01, 0),
    ];
    for (const side of [-1, 1]) {
      parts.push(tinted(eyeShape, WHITE, side * 0.066, 0.835, 0.13), tinted(pupilShape, '#06080d', side * 0.066, 0.838, 0.168), tinted(footShape, ORANGE, side * 0.09, 0.03, 0.07));
    }
    const group = new THREE.Group();
    // `tilt` leans the whole penguin onto its belly, around its feet.
    const tilt = new THREE.Group();
    const body = new THREE.Mesh(mergeGeometries(parts), skin);
    body.castShadow = true;
    tilt.add(body);
    const wings = [-1, 1].map((side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.2, 0.62, 0);
      shoulder.add(new THREE.Mesh(wingShape, skin));
      tilt.add(shoulder);
      return shoulder;
    });
    group.add(tilt);
    group.scale.setScalar(size);
    const phase = count++ * 1.7;
    let turn = 0;
    const penguin: Penguin = {
      group,
      lie: 0,
      cheer: 0,
      tick(time, dt, lookAt) {
        const joy = penguin.cheer;
        penguin.cheer = Math.max(0, joy - dt * 0.55);
        const lying = penguin.lie;
        tilt.rotation.x = lying * (Math.PI / 2);
        tilt.rotation.z = (1 - lying) * Math.sin(time * 1.4 + phase) * 0.05;
        tilt.position.y = lying * 0.2 * 1 + (1 - lying) * Math.abs(Math.sin(time * 8.5 + phase)) * 0.3 * Math.min(1, joy);
        const flap = 0.22 + Math.abs(Math.sin(time * 15 + phase)) * (0.15 * lying + 1.5 * Math.min(1, joy)) + Math.sin(time * 2 + phase) * 0.04;
        wings[0]!.rotation.z = -flap;
        wings[1]!.rotation.z = flap;
        if (lookAt && lying < 0.5) {
          // Turn towards what happens on the ice, a little late.
          const wanted = Math.atan2(lookAt.x - group.position.x, lookAt.z - group.position.z);
          let delta = wanted - turn;
          while (delta > Math.PI) delta -= Math.PI * 2;
          while (delta < -Math.PI) delta += Math.PI * 2;
          turn += delta * Math.min(1, dt * 4);
          group.rotation.y = turn;
        } else if (lying >= 0.5) turn = group.rotation.y;
      },
    };
    return penguin;
  };
}

/** The broom that scrubs in front of the stone. */
export function makeBroom(): THREE.Group {
  const broom = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.25, 8).translate(0, 0.625, 0), new THREE.MeshStandardMaterial({ color: '#d9e2ec', roughness: 0.4, metalness: 0.6 }));
  stick.rotation.x = 0.75;
  stick.castShadow = true;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.12), new THREE.MeshStandardMaterial({ color: TEAM_COLOR[0], roughness: 0.6, emissive: TEAM_COLOR[0], emissiveIntensity: 0.5 }));
  head.position.y = 0.04;
  head.castShadow = true;
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.025, 0.14), new THREE.MeshStandardMaterial({ color: '#20283a', roughness: 1 }));
  pad.position.y = 0.012;
  broom.add(stick, head, pad);
  return broom;
}
