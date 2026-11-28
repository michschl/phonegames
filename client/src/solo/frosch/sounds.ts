import { sound } from '../../lib/audio.ts';

/* The voices of the pond. Every note is made on the spot – a frog sings exactly when it is tapped. */

/** A frog sings its note: a soft, plucked tone with a short croak below it. */
export function quak(freq: number, seconds = 0.42, gain = 0.3): void {
  const t = sound.now;
  sound.tone({ freq, type: 'triangle', start: t, duration: seconds, gain, attack: 0.006, hold: seconds * 0.25 });
  sound.tone({ freq: freq * 2, type: 'sine', start: t, duration: seconds * 0.6, gain: gain * 0.22 });
  sound.tone({ freq: freq * 0.5, freqEnd: freq * 0.56, type: 'sawtooth', lowpass: 700, start: t, duration: 0.13, gain: gain * 0.3, vibrato: 14 });
}

/** All frogs together, one after the other from low to high: a melody was right. */
export function chorus(notes: readonly number[]): void {
  const t = sound.now;
  notes.forEach((freq, i) => {
    sound.tone({ freq, type: 'triangle', start: t + i * 0.07, duration: 0.5, gain: 0.16, attack: 0.005 });
    sound.tone({ freq: freq * 2, type: 'sine', start: t + i * 0.07, duration: 0.3, gain: 0.05 });
  });
  sound.noiseBurst({ start: t, duration: 0.5, gain: 0.05, attack: 0.05, filter: 'highpass', freq: 6000 });
}

/** A frog lands in the water. */
export function splash(): void {
  const t = sound.now;
  sound.noiseBurst({ start: t, duration: 0.32, gain: 0.34, attack: 0.004, filter: 'lowpass', freq: 2400, freqEnd: 300 });
  sound.noiseBurst({ start: t + 0.03, duration: 0.5, gain: 0.1, attack: 0.03, filter: 'highpass', freq: 3500 });
  sound.tone({ freq: 190, freqEnd: 70, type: 'sine', start: t, duration: 0.22, gain: 0.28 });
}

/** A wrong frog: a short, surprised «uäh». */
export function oops(): void {
  const t = sound.now;
  sound.tone({ freq: 300, freqEnd: 150, type: 'sawtooth', lowpass: 900, start: t, duration: 0.28, gain: 0.16, vibrato: 22 });
}

/** A finger dips into the water. */
export function plip(): void {
  const t = sound.now;
  sound.tone({ freq: 700, freqEnd: 1500, type: 'sine', start: t, duration: 0.09, gain: 0.12 });
  sound.noiseBurst({ start: t, duration: 0.05, gain: 0.05, filter: 'highpass', freq: 4000 });
}
