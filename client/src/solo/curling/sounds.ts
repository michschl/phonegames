import { sound } from '../../lib/audio.ts';

/*
 * The sounds of the ice. The rumble of a gliding stone and the hiss of the broom run as long as the game
 * and only change their loudness; hits, squeaking penguins and fireworks come on top.
 */
export class IceSounds {
  private rumble: GainNode | null = null;
  private hiss: GainNode | null = null;
  private tone: BiquadFilterNode | null = null;
  private readonly nodes: AudioNode[] = [];
  private readonly sources: AudioBufferSourceNode[] = [];

  /** Every frame: how fast the stone glides (m/s) and how hard it is swept (0–1). */
  set(speed: number, sweep: number): void {
    const ctx = sound.context;
    const out = sound.output;
    if (!ctx || !out) return;
    if (!this.rumble && !this.start(ctx, out)) return;
    const t = ctx.currentTime;
    this.rumble!.gain.setTargetAtTime(Math.min(0.42, speed * 0.06), t, 0.08);
    this.tone!.frequency.setTargetAtTime(80 + speed * 26, t, 0.1);
    this.hiss!.gain.setTargetAtTime(sweep * 0.2, t, 0.04);
  }

  private start(ctx: AudioContext, out: AudioNode): boolean {
    const buffer = sound.noiseBuffer();
    if (!buffer) return false;
    const loop = (filter: BiquadFilterNode, offset: number): GainNode => {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(out);
      source.start(0, offset);
      this.sources.push(source);
      this.nodes.push(filter, gain);
      return gain;
    };
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 120;
    low.Q.value = 2.5;
    const high = ctx.createBiquadFilter();
    high.type = 'bandpass';
    high.frequency.value = 4200;
    high.Q.value = 0.7;
    this.tone = low;
    this.rumble = loop(low, 0);
    this.hiss = loop(high, 0.7);
    return true;
  }

  stop(): void {
    for (const source of this.sources) {
      try {
        source.stop();
      } catch {
        /* never started */
      }
      source.disconnect();
    }
    for (const node of this.nodes) node.disconnect();
    this.sources.length = 0;
    this.nodes.length = 0;
    this.rumble = null;
    this.hiss = null;
    this.tone = null;
  }
}

/** Granite on granite. */
export function clack(force: number): void {
  const gain = Math.min(0.5, 0.1 + force * 0.07);
  sound.tone({ freq: 640, freqEnd: 280, type: 'triangle', duration: 0.1, gain });
  sound.tone({ freq: 1500, freqEnd: 900, type: 'sine', duration: 0.045, gain: gain * 0.5 });
  sound.noiseBurst({ duration: 0.05, gain: Math.min(0.7, gain * 1.3), filter: 'bandpass', freq: 1900, q: 1.2 });
}

/** The penguins are happy: short squeaks all over the place. */
export function squeaks(count = 6): void {
  const t = sound.now;
  for (let i = 0; i < count; i++) {
    const start = t + Math.random() * 0.8;
    const freq = 850 + Math.random() * 750;
    sound.tone({ freq, freqEnd: freq * 1.55, type: 'square', lowpass: 2600, start, duration: 0.11, gain: 0.05 });
    sound.tone({ freq: freq * 1.55, freqEnd: freq * 1.05, type: 'square', lowpass: 2600, start: start + 0.1, duration: 0.1, gain: 0.04 });
  }
}

/** A rocket bursts in the sky. */
export function boom(): void {
  const t = sound.now;
  sound.noiseBurst({ start: t, duration: 0.5, gain: 0.3, attack: 0.002, filter: 'lowpass', freq: 700, freqEnd: 90 });
  sound.noiseBurst({ start: t + 0.08, duration: 0.7, gain: 0.07, attack: 0.05, filter: 'highpass', freq: 5000 });
}

/** One brush stroke – when the broom starts to work. */
export function brush(): void {
  sound.noiseBurst({ duration: 0.12, gain: 0.12, attack: 0.02, filter: 'bandpass', freq: 3600, q: 0.8 });
}
