import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLSL_NOISE, glow } from '../../arena/fx.ts';

/*
 * What the Frosch-Konzert shows: a pond at night, seen from above. The water mirrors the stars and the moon,
 * rings run over it wherever a frog sings or dives, and the longer the melody gets, the more veils of colour
 * drift through it. On the lily pads sit the glow frogs – each in its colour, the low voices big, the high
 * ones small.
 */

/** A copy of a shape, moved and painted in one colour – to melt many parts into one mesh. */
function tinted(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation, x = 0, y = 0, z = 0): THREE.BufferGeometry {
  const part = geometry.clone().translate(x, y, z);
  const { r, g, b } = new THREE.Color(color);
  const colors = new Float32Array(part.attributes.position!.count * 3);
  for (let i = 0; i < colors.length; i += 3) colors.set([r, g, b], i);
  part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return part;
}

const RIPPLES = 8;
/** How far from the middle of its leaf a diving frog hits the water. */
export const DIVE = 1.45;

export interface Pond {
  /** A ring of waves runs outwards from here, lit in a colour. */
  ripple(x: number, z: number, color: THREE.ColorRepresentation, strength?: number): void;
  /** How much the pond glows, 0–1: it grows with the melody. */
  glow: number;
  /** Lays leaves, water lilies and reeds around the stage of the frogs (half as wide and as deep as given). */
  frame(halfX: number, halfZ: number): void;
  tick(time: number, dt: number): void;
}

/** The water with its reflections and rings, the moonlight, reeds, flowers and loose leaves around. */
export function buildPond(scene: THREE.Scene, rich: boolean): Pond {
  scene.background = new THREE.Color('#020810');
  const ripples = Array.from({ length: RIPPLES }, () => new THREE.Vector4(0, 0, -100, 0));
  const colors = Array.from({ length: RIPPLES }, () => new THREE.Color());
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 90).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      fog: false,
      uniforms: {
        uTime: { value: 0 },
        uGlow: { value: 0 },
        uRipples: { value: ripples },
        uRippleColors: { value: colors },
        uMoon: { value: new THREE.Vector2(-2.3, -5.4) },
      },
      vertexShader: /* glsl */ `
        varying vec3 vWorld;
        void main() {
          vec4 world = modelMatrix * vec4(position, 1.0);
          vWorld = world.xyz;
          gl_Position = projectionMatrix * viewMatrix * world;
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uGlow;
        uniform vec4 uRipples[${RIPPLES}];
        uniform vec3 uRippleColors[${RIPPLES}];
        uniform vec2 uMoon;
        varying vec3 vWorld;
        ${GLSL_NOISE}
        void main() {
          vec2 p = vWorld.xz;
          // Rings of waves: each lifts the water in a band around its front and lights it in its colour.
          float lift = 0.0;
          vec3 light = vec3(0.0);
          for (int i = 0; i < ${RIPPLES}; i++) {
            vec4 ring = uRipples[i];
            float age = uTime - ring.z;
            if (ring.w > 0.0 && age > 0.0 && age < 2.6) {
              float d = distance(p, ring.xy);
              float front = 0.6 + age * 2.3;
              float band = exp(-pow((d - front) * 2.6, 2.0));
              float fade = pow(1.0 - age / 2.6, 2.0) * ring.w;
              lift += sin((d - front) * 10.0) * band * fade;
              light += uRippleColors[i] * band * fade;
            }
          }
          // The water is never quite still: what it mirrors wobbles.
          vec2 sway = vec2(noise(p * 1.3 + uTime * 0.22), noise(p * 1.3 - uTime * 0.19 + 7.0)) - 0.5;
          vec2 q = p + sway * 0.22 + lift * 0.3;
          float far = smoothstep(4.0, 16.0, length(p));
          vec3 col = mix(vec3(0.016, 0.085, 0.14), vec3(0.006, 0.026, 0.06), far);
          col += vec3(0.01, 0.045, 0.055) * noise(p * 0.7 + uTime * 0.1);
          // Stars.
          vec2 cell = q * 2.1;
          vec2 id = floor(cell);
          float n = hash12(id);
          vec2 spot = fract(cell) - 0.5 - (vec2(hash12(id + 3.1), hash12(id + 7.7)) - 0.5) * 0.6;
          float twinkle = 0.55 + 0.45 * sin(uTime * (1.0 + n * 3.0) + n * 40.0);
          col += smoothstep(0.085, 0.0, length(spot)) * step(0.7, n) * twinkle * vec3(0.8, 0.9, 1.0) * 1.5;
          // The moon, with a soft halo.
          float m = length(q - uMoon);
          col += vec3(1.0, 0.95, 0.8) * (smoothstep(0.86, 0.74, m) * 0.8 + exp(-m * 0.7) * 0.16);
          // With the melody the pond begins to glow: veils of colour drift through it.
          float veil = fbm(q * 0.34 + vec2(uTime * 0.05, -uTime * 0.03));
          vec3 hue = mix(vec3(0.1, 0.95, 0.7), vec3(0.8, 0.3, 1.0), smoothstep(0.3, 0.7, fbm(q * 0.2 - uTime * 0.04)));
          col += hue * smoothstep(0.42, 0.8, veil) * uGlow * 0.2;
          col += min(light, vec3(1.0)) * 0.5 + vec3(0.55, 0.8, 0.9) * max(lift, 0.0) * 0.12;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  water.frustumCulled = false;
  scene.add(water);

  // Moonlight from the front left, so the frogs throw soft shadows onto their leaves.
  const moon = new THREE.DirectionalLight('#dfe8ff', 1.9);
  moon.position.set(-5, 11, 6);
  moon.castShadow = true;
  moon.shadow.mapSize.set(rich ? 2048 : 1024, rich ? 2048 : 1024);
  moon.shadow.radius = 4;
  moon.shadow.bias = -0.0006;
  moon.shadow.normalBias = 0.02;
  Object.assign(moon.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 40 });
  moon.shadow.camera.updateProjectionMatrix();
  scene.add(new THREE.HemisphereLight(0xa9c8ff, 0x10302c, 1.05), moon);

  // Around the stage: loose leaves, water lilies and reeds, on rings around the frogs.
  const place = new THREE.Object3D();
  const rings: { mesh: THREE.InstancedMesh; from: number; to: number; seed: number; y: number; every: number }[] = [];
  const around = (geometry: THREE.BufferGeometry, material: THREE.Material, count: number, from: number, to: number, seed: number, y = 0, every = 1) => {
    const mesh = new THREE.InstancedMesh(geometry, material, Math.ceil(count / every));
    mesh.frustumCulled = false;
    scene.add(mesh);
    rings.push({ mesh, from, to, seed, y, every });
  };
  around(new THREE.CylinderGeometry(0.7, 0.7, 0.04, 20, 1, false, 0.3, Math.PI * 2 - 0.6), new THREE.MeshStandardMaterial({ color: '#1c7a4e', roughness: 0.7 }), 21, 1.1, 4.2, 0.4, 0.02);
  // A water lily: two rings of petals around a glowing heart. One sits beside every third leaf.
  const petal = new THREE.ConeGeometry(0.1, 0.42, 5).translate(0, 0.21, 0);
  const petals: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 14; k++) {
    const inner = k >= 8;
    const angle = (k / (inner ? 6 : 8)) * Math.PI * 2 + (inner ? 0.3 : 0);
    petals.push(tinted(petal.clone().rotateZ(inner ? -0.5 : -1.05).rotateY(angle), inner ? '#ffd9ec' : '#ff8fc0', 0, 0.05, 0));
  }
  petals.push(tinted(new THREE.SphereGeometry(0.09, 8, 6), '#ffe27a', 0, 0.14, 0));
  around(mergeGeometries(petals), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: '#ff5fa2', emissiveIntensity: 0.35 }), 21, 1.1, 4.2, 0.4, 0.05, 3);
  const stalk = new THREE.MeshStandardMaterial({ color: '#2f7a4a', roughness: 0.9 });
  const head = new THREE.MeshStandardMaterial({ color: '#6b4226', roughness: 1 });
  around(new THREE.CylinderGeometry(0.03, 0.045, 2.2, 5).translate(0, 1.1, 0), stalk, 46, 1.9, 5.6, 1.7);
  around(new THREE.CapsuleGeometry(0.075, 0.34, 3, 8).translate(0, 2.3, 0), head, 46, 1.9, 5.6, 1.7);

  const pond: Pond = {
    glow: 0,
    ripple(x, z, color, strength = 1) {
      // The oldest ring makes room.
      let oldest = 0;
      for (let i = 1; i < RIPPLES; i++) if (ripples[i]!.z < ripples[oldest]!.z) oldest = i;
      ripples[oldest]!.set(x, z, water.material.uniforms.uTime!.value as number, strength);
      colors[oldest]!.set(color);
    },
    frame(halfX, halfZ) {
      for (const { mesh, from, to, seed, y, every } of rings) {
        for (let n = 0; n < mesh.count; n++) {
          const i = n * every;
          const total = mesh.count * every;
          const angle = (i / total) * Math.PI * 2 + seed + ((i * 7) % 5) * 0.09;
          const out = from + (((i * 37 + Math.round(seed * 100)) % 17) / 17) * (to - from);
          place.position.set(Math.cos(angle) * (halfX + out), y, Math.sin(angle) * (halfZ + out));
          place.rotation.set(0, i * 2.4 + seed, 0);
          place.scale.setScalar(0.65 + ((i * 13) % 7) * 0.09);
          place.updateMatrix();
          mesh.setMatrixAt(n, place.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    tick(time, dt) {
      water.material.uniforms.uTime!.value = time;
      const shown = water.material.uniforms.uGlow!;
      shown.value += (pond.glow - (shown.value as number)) * Math.min(1, dt * 1.5);
    },
  };
  return pond;
}

export interface FrogView {
  group: THREE.Group;
  /** Singing: the frog swells and glows, 0–1. */
  sing: number;
  /** Hopping for joy: 1 = wild, fades by itself. */
  joy: number;
  /** Diving: 0 = sits on its leaf; else the seconds since it jumped. */
  dive: number;
  readonly color: THREE.Color;
  /** Where it sits, and in which direction the open water lies (where it dives to). */
  x: number;
  z: number;
  outX: number;
  outZ: number;
  /** Returns true in the moment the frog hits the water. */
  tick(time: number, dt: number): boolean;
}

/** Builds glow frogs on lily pads. */
export function frogFactory(scene: THREE.Scene): (color: string, size: number, index: number) => FrogView {
  const body = new THREE.SphereGeometry(0.42, 18, 12).scale(1, 0.72, 1.12);
  const belly = new THREE.SphereGeometry(0.34, 14, 10).scale(0.92, 0.6, 0.95);
  const bump = new THREE.SphereGeometry(0.15, 12, 9);
  const eye = new THREE.SphereGeometry(0.115, 12, 9);
  const pupil = new THREE.SphereGeometry(0.058, 8, 6);
  const thigh = new THREE.SphereGeometry(0.2, 10, 8).scale(0.8, 0.55, 1.3);
  const foot = new THREE.SphereGeometry(0.1, 8, 6).scale(1.1, 0.45, 1.5);
  const spot = new THREE.SphereGeometry(0.075, 8, 6).scale(1, 0.4, 1);
  // The mouth: a line around the front of the body.
  const smile = new THREE.TorusGeometry(0.432, 0.014, 5, 20, (Math.PI * 2) / 3).rotateX(Math.PI / 2).rotateY(-Math.PI / 6).scale(1, 1, 1.1);
  const sac = new THREE.SphereGeometry(0.17, 14, 10);
  const leaf = new THREE.CylinderGeometry(1, 1, 0.07, 30, 1, false, Math.PI / 2 + 0.26, Math.PI * 2 - 0.52);
  const rim = new THREE.RingGeometry(0.8, 0.93, 44, 1, 0.26, Math.PI * 2 - 0.52).rotateX(-Math.PI / 2);
  const face = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 });
  const green = new THREE.MeshStandardMaterial({ color: '#1f8f58', roughness: 0.65 });
  const pale = new THREE.MeshStandardMaterial({ color: '#fff3f8', roughness: 0.3 });
  return (hex, size, index) => {
    const color = new THREE.Color(hex);
    const dark = color.clone().multiplyScalar(0.72);
    const bright = color.clone().lerp(new THREE.Color('#ffffff'), 0.55);
    const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, emissive: color, emissiveIntensity: 0.1 });
    const parts = [tinted(body, color, 0, 0.32, 0)];
    for (const side of [-1, 1]) {
      parts.push(tinted(bump, color, side * 0.2, 0.58, 0.2), tinted(thigh, dark, side * 0.37, 0.15, -0.2), tinted(foot, dark, side * 0.27, 0.06, 0.36));
    }
    parts.push(tinted(spot, bright, 0.13, 0.615, -0.08), tinted(spot, bright, -0.16, 0.59, -0.2), tinted(spot, bright, 0.02, 0.56, -0.34));
    const looks = [tinted(belly, bright, 0, 0.2, 0.14), tinted(smile, '#3a1630', 0, 0.27, 0)];
    // The eyes are a piece of their own, so they can blink.
    const lids: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1]) lids.push(tinted(eye, '#ffffff', side * 0.2, 0, 0.27), tinted(pupil, '#0b0d14', side * 0.2, 0.03, 0.355));
    const group = new THREE.Group();
    // The leaf lies on the water; the frog on it hops, swells and dives on its own.
    const pad = new THREE.Mesh(leaf, green);
    pad.receiveShadow = true;
    const light = new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(0.5), transparent: true, opacity: 0.9, depthWrite: false });
    const ring = new THREE.Mesh(rim, light);
    ring.position.y = 0.04;
    const frog = new THREE.Group();
    const skinMesh = new THREE.Mesh(mergeGeometries(parts), skin);
    skinMesh.castShadow = true;
    const throat = new THREE.Mesh(sac, pale);
    throat.position.set(0, 0.2, 0.36);
    const eyes = new THREE.Mesh(mergeGeometries(lids), face);
    eyes.position.y = 0.63;
    frog.add(skinMesh, new THREE.Mesh(mergeGeometries(looks), face), eyes, throat);
    frog.position.y = 0.035;
    // The frogs look up to whoever plays. Turning comes first, so a diving frog tips over its nose.
    frog.rotation.order = 'YXZ';
    frog.rotation.x = -0.32;
    const halo = glow(color, 3.6, 0);
    halo.position.y = 0.5;
    group.add(pad, ring, frog, halo);
    scene.add(group);
    const phase = index * 1.9;
    let blink = 1 + index * 0.7;
    let wet = false;
    const view: FrogView = {
      group,
      sing: 0,
      joy: 0,
      dive: 0,
      color,
      x: 0,
      z: 0,
      outX: 0,
      outZ: 1,
      tick(time, dt) {
        const sing = view.sing;
        const joy = Math.min(1, view.joy);
        view.joy = Math.max(0, view.joy - dt * 0.7);
        let splash = false;
        // The leaf bobs on the water, and dips when the frog sings.
        group.position.set(view.x, Math.sin(time * 1.3 + phase) * 0.015 - sing * 0.03, view.z);
        pad.rotation.y = phase;
        ring.rotation.y = phase;
        // Bright enough to glow, not so bright that the frog loses its colour.
        light.color.copy(color).multiplyScalar(0.45 + sing * 2.4 + joy * 0.6);
        skin.emissiveIntensity = 0.1 + sing * 0.55 + joy * 0.3;
        halo.material.color.copy(color).multiplyScalar(sing * 0.22 + joy * 0.07);
        // Breathing, swelling with the note, hopping for joy.
        const breath = Math.sin(time * 2.2 + phase) * 0.025;
        const hop = Math.abs(Math.sin(time * 9 + phase)) * 0.45 * joy;
        let y = 0.035 + hop;
        let squash = 1 + breath + sing * 0.16;
        frog.visible = true;
        if (view.dive > 0) {
          // Off the leaf in a high arc, under water for a moment, then back up with a hop.
          view.dive += dt;
          const t = view.dive;
          if (t < 0.55) {
            const k = t / 0.55;
            y += Math.sin(k * Math.PI) * 1.5 - k * 0.5;
            frog.position.x = view.outX * k * DIVE;
            frog.position.z = view.outZ * k * DIVE;
            frog.rotation.y = Math.atan2(view.outX, view.outZ) * Math.min(1, k * 4);
            frog.rotation.x = -0.32 + k * 1.9;
          } else if (t < 1.25) {
            if (!wet) splash = true;
            wet = true;
            frog.visible = false;
          } else if (t < 1.7) {
            const k = (t - 1.25) / 0.45;
            y += Math.sin(k * Math.PI) * 0.7;
            frog.position.x = 0;
            frog.position.z = 0;
            frog.rotation.y = 0;
            frog.rotation.x = -0.32;
            squash *= 0.8 + k * 0.2;
          } else {
            view.dive = 0;
            wet = false;
          }
        } else {
          frog.position.x = 0;
          frog.position.z = 0;
          frog.rotation.y = 0;
          frog.rotation.x = -0.32;
        }
        frog.position.y = y;
        frog.scale.set(size * (2 - squash), size * squash, size * (2 - squash));
        throat.scale.setScalar(0.55 + sing * 1.25);
        blink -= dt;
        if (blink < 0) blink = 2.5 + ((index * 1.3 + time) % 3);
        eyes.scale.y = blink < 0.12 ? 0.12 : 1;
        frog.rotation.z = Math.sin(time * 0.9 + phase) * 0.03;
        return splash;
      },
    };
    return view;
  };
}
