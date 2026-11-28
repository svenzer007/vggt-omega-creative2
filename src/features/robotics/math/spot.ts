/**
 * Boston Dynamics Spot leg kinematics (MuJoCo Menagerie spot.xml) and a simple trot.
 * Each leg: hip abduction `hx` about x, then hip `hy` and knee `kn` about y.
 * In the leg's sagittal plane (x forward, z up) the thigh is the vector (0.025, -0.32)
 * and the shin reaches the foot centre at (0, -0.3365).
 */
import { clamp, smooth } from './timing';

export const SPOT_LEGS = ['fl', 'fr', 'hl', 'hr'] as const;
export type SpotLeg = (typeof SPOT_LEGS)[number];

const THIGH = { x: 0.025, z: -0.32 };
const SHIN = { x: 0, z: -0.3365 };
/** Foot-centre height below the hip joint when Spot stands at its home height (0.46 m). */
export const STAND_DEPTH = 0.424;
export const SPOT_HOME = { hy: 1.04, kn: -1.8 };
export const SPOT_BODY_HEIGHT = 0.46;
/** Hip joints in the body frame (x forward, y left), used to place feet in the world. */
export const SPOT_HIPS: Record<SpotLeg, { x: number; y: number }> = {
  fl: { x: 0.29785, y: 0.1658 }, fr: { x: 0.29785, y: -0.1658 },
  hl: { x: -0.29785, y: 0.1658 }, hr: { x: -0.29785, y: -0.1658 },
};

const rotY = (x: number, z: number, a: number) => ({ x: x * Math.cos(a) + z * Math.sin(a), z: -x * Math.sin(a) + z * Math.cos(a) });

/** Foot centre relative to the hip joint for hip angle `hy` and knee angle `kn`. */
export function legFK(hy: number, kn: number): { x: number; z: number } {
  const knee = rotY(THIGH.x, THIGH.z, hy);
  const shin = rotY(SHIN.x, SHIN.z, hy + kn);
  return { x: knee.x + shin.x, z: knee.z + shin.z };
}

/** Newton iterations on the 2-link leg; starts from the home pose so the knee bends backward. */
export function legIK(x: number, z: number, seed = SPOT_HOME): { hy: number; kn: number } {
  let { hy, kn } = seed;
  for (let i = 0; i < 30; i++) {
    const f = legFK(hy, kn);
    const ex = f.x - x;
    const ez = f.z - z;
    if (ex * ex + ez * ez < 1e-12) break;
    const h = 1e-6;
    const a = legFK(hy + h, kn);
    const b = legFK(hy, kn + h);
    const j11 = (a.x - f.x) / h; const j12 = (b.x - f.x) / h;
    const j21 = (a.z - f.z) / h; const j22 = (b.z - f.z) / h;
    const det = j11 * j22 - j12 * j21 || 1e-9;
    hy -= (j22 * ex - j12 * ez) / det;
    kn -= (-j21 * ex + j11 * ez) / det;
    kn = clamp(kn, -2.79, -0.26);
  }
  return { hy, kn };
}

export type LegAngles = Record<SpotLeg, { hx: number; hy: number; kn: number }>;

/** Trot phases: diagonal pairs move together. */
const PHASE: Record<SpotLeg, number> = { fl: 0, hr: 0, fr: 0.5, hl: 0.5 };

/**
 * Joint angles for a trot. `cycle` counts gait cycles (advance it by speed × dt / stride),
 * `stride` is the foot travel per stance in metres, `lift` the swing height and `step`
 * (0..1) blends between standing still and stepping.
 */
export function trotAngles(cycle: number, stride: number, step: number, lift = 0.08): LegAngles {
  const out = {} as LegAngles;
  for (const leg of SPOT_LEGS) {
    const p = (((cycle + PHASE[leg]) % 1) + 1) % 1;
    let x: number;
    let z = -STAND_DEPTH;
    if (p < 0.5) {
      x = stride / 2 - (p / 0.5) * stride;
    } else {
      const u = (p - 0.5) / 0.5;
      x = -stride / 2 + smooth(u) * stride;
      z += lift * step * Math.sin(Math.PI * u);
    }
    // Centre the stride 3 cm behind the hip, where the foot sits in Spot's home pose.
    const { hy, kn } = legIK(x * step - 0.031, z);
    out[leg] = { hx: 0, hy, kn };
  }
  return out;
}

/** Small vertical bob of the body during a trot (two bumps per cycle). */
export function trotBob(cycle: number, step: number): number {
  return -0.012 * step * Math.abs(Math.sin(2 * Math.PI * cycle));
}
