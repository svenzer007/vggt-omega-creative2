import { Quaternion, Vector3 } from 'three';
import type { Camera } from './scene';

/**
 * Where video time `t` falls between the sampled frames: segment index `i` and progress
 * `k` (0–1) toward frame i + 1. Before the first frame k is 0; after the last, i is the
 * last frame and k is 0.
 */
export function frameAt(times: readonly number[], t: number): { i: number; k: number } {
  const n = times.length;
  if (n === 0) return { i: 0, k: 0 };
  if (t <= times[0]) return { i: 0, k: 0 };
  if (t >= times[n - 1]) return { i: n - 1, k: 0 };
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (times[m] <= t) lo = m; else hi = m;
  }
  return { i: lo, k: (t - times[lo]) / (times[hi] - times[lo]) };
}

/** Fractional frame position at time t (e.g. 12.4 = 40 % of the way from frame 12 to 13). */
export function framePosition(times: readonly number[], t: number): number {
  const { i, k } = frameAt(times, t);
  return i + k;
}

/** The nearest sampled frame to time t. */
export function nearestFrame(times: readonly number[], t: number): number {
  const { i, k } = frameAt(times, t);
  return k > 0.5 && i + 1 < times.length ? i + 1 : i;
}

/** Camera pose at a fractional frame position: positions lerp, rotations slerp. */
export function poseAt(cameras: readonly Camera[], pos: number, outPosition: Vector3, outQuaternion: Quaternion): { fovY: number } {
  const n = cameras.length;
  const p = Math.max(0, Math.min(n - 1, pos));
  const i = Math.min(n - 1, Math.floor(p));
  const j = Math.min(n - 1, i + 1);
  const k = p - i;
  const a = cameras[i];
  const b = cameras[j];
  outPosition.lerpVectors(a.position, b.position, k);
  outQuaternion.slerpQuaternions(a.quaternion, b.quaternion, k);
  return { fovY: a.fovY + (b.fovY - a.fovY) * k };
}
