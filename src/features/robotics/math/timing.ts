/** Small, deterministic helpers shared by every showcase. Time is always in seconds. */

export const clamp = (v: number, lo = 0, hi = 1): number => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
export const smooth = (k: number): number => {
  const x = clamp(k);
  return x * x * (3 - 2 * x);
};
export const easeInOut = (k: number): number => {
  const x = clamp(k);
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
};

/** Moves `current` a fraction of the way to `target` each frame (frame-rate independent). */
export function approach(current: number, target: number, dt: number, speed = 6): number {
  return current + (target - current) * (1 - Math.exp(-speed * dt));
}

/** 0 before `a`, 1 after `b`, eased in between. */
export const ramp = (t: number, a: number, b: number): number => (b <= a ? (t >= b ? 1 : 0) : smooth((t - a) / (b - a)));

/** 1 inside [a, b], fading in and out over `fade` seconds on each side. */
export const windowed = (t: number, a: number, b: number, fade = 0.4): number => Math.min(ramp(t, a - fade, a), 1 - ramp(t, b, b + fade));

/** Seeded pseudo-random numbers (mulberry32) so every scene looks the same on every load. */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Standard normal sample from a uniform generator (Box–Muller). */
export function gaussian(rand: () => number): number {
  const u = Math.max(rand(), 1e-9);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
}

export interface Keyframe<T> { t: number; value: T }

/** Index of the keyframe segment that contains `t` and the eased progress inside it. */
export function segmentAt<T>(keys: readonly Keyframe<T>[], t: number): { i: number; k: number } {
  if (t <= keys[0].t) return { i: 0, k: 0 };
  for (let i = 0; i < keys.length - 1; i++) {
    if (t < keys[i + 1].t) return { i, k: easeInOut((t - keys[i].t) / (keys[i + 1].t - keys[i].t)) };
  }
  return { i: keys.length - 2, k: 1 };
}

/** Interpolates number arrays (joint vectors, positions) between keyframes. */
export function sampleVector(keys: readonly Keyframe<readonly number[]>[], t: number): number[] {
  if (keys.length === 1) return [...keys[0].value];
  const { i, k } = segmentAt(keys, t);
  const a = keys[i].value;
  const b = keys[i + 1].value;
  return a.map((v, j) => lerp(v, b[j], k));
}
