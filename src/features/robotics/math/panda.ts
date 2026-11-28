import { Matrix4, Quaternion, Vector3 } from 'three';

/**
 * Franka Emika Panda kinematics, copied from MuJoCo Menagerie's panda.xml
 * (body poses in the parent frame, MuJoCo quaternions as w, x, y, z).
 * Every arm joint rotates about its body's local z axis.
 * All positions here are in the robot base frame: x forward, y left, z up (metres).
 */
const LINKS: readonly { name: string; pos: [number, number, number]; quat: [number, number, number, number] }[] = [
  { name: 'link1', pos: [0, 0, 0.333], quat: [1, 0, 0, 0] },
  { name: 'link2', pos: [0, 0, 0], quat: [0.707107, -0.707107, 0, 0] },
  { name: 'link3', pos: [0, -0.316, 0], quat: [0.707107, 0.707107, 0, 0] },
  { name: 'link4', pos: [0.0825, 0, 0], quat: [0.707107, 0.707107, 0, 0] },
  { name: 'link5', pos: [-0.0825, 0.384, 0], quat: [0.707107, -0.707107, 0, 0] },
  { name: 'link6', pos: [0, 0, 0], quat: [0.707107, 0.707107, 0, 0] },
  { name: 'link7', pos: [0.088, 0, 0], quat: [0.707107, 0.707107, 0, 0] },
];
const HAND = { pos: [0, 0, 0.107] as const, quat: [0.92388, 0, 0, -0.382683] as const };

export const PANDA_JOINTS = LINKS.map((l) => l.name);
/** Distance from the hand frame to the point between the fingertip pads. */
export const TCP_OFFSET = 0.1034;
/** Maximum travel of each finger (fully open). */
export const FINGER_OPEN = 0.04;
export const PANDA_LIMITS: readonly [number, number][] = [
  [-2.8973, 2.8973], [-1.7628, 1.7628], [-2.8973, 2.8973], [-3.0718, -0.0698],
  [-2.8973, 2.8973], [-0.0175, 3.7525], [-2.8973, 2.8973],
];
export const PANDA_HOME: readonly number[] = [0, 0, 0, -1.57079, 0, 1.57079, -0.7853];

const mjQuat = (q: readonly number[]): Quaternion => new Quaternion(q[1], q[2], q[3], q[0]);
const LINK_POSE = LINKS.map((l) => new Matrix4().compose(new Vector3(...l.pos), mjQuat(l.quat), new Vector3(1, 1, 1)));
const HAND_POSE = new Matrix4().compose(new Vector3(...HAND.pos), mjQuat(HAND.quat), new Vector3(1, 1, 1));
const TCP_POSE = new Matrix4().makeTranslation(0, 0, TCP_OFFSET);
const Z = new Vector3(0, 0, 1);

export interface PandaPose {
  hand: Matrix4;
  tcp: Matrix4;
}

/** Forward kinematics: hand and tool-centre-point poses for 7 joint angles. */
export function pandaFK(q: readonly number[]): PandaPose {
  const m = new Matrix4();
  const rot = new Matrix4();
  const quat = new Quaternion();
  for (let i = 0; i < 7; i++) {
    m.multiply(LINK_POSE[i]);
    m.multiply(rot.makeRotationFromQuaternion(quat.setFromAxisAngle(Z, q[i])));
  }
  const hand = m.clone().multiply(HAND_POSE);
  return { hand, tcp: hand.clone().multiply(TCP_POSE) };
}

/** Local rotation for a body node: its fixed pose rotation followed by the joint angle. */
export function pandaJointQuaternion(index: number, angle: number, out = new Quaternion()): Quaternion {
  return out.copy(mjQuat(LINKS[index].quat)).multiply(new Quaternion().setFromAxisAngle(Z, angle));
}

export interface IkTarget {
  /** Where the point `point` of the hand should go. */
  position: Vector3;
  /** Desired direction of the hand's z axis (the approach direction). */
  approach?: Vector3;
  /** Desired direction of the hand's x axis (fixes roll about the approach). */
  side?: Vector3;
  /** Which point of the hand to place: the TCP (default) or an offset along hand z. */
  reach?: number;
}

function residual(q: readonly number[], target: IkTarget, wRot: number): number[] {
  const { hand } = pandaFK(q);
  const e = hand.elements;
  const reach = target.reach ?? TCP_OFFSET;
  const z = new Vector3(e[8], e[9], e[10]);
  const p = new Vector3(e[12], e[13], e[14]).addScaledVector(z, reach);
  const r = [p.x - target.position.x, p.y - target.position.y, p.z - target.position.z];
  if (target.approach) r.push(wRot * (z.x - target.approach.x), wRot * (z.y - target.approach.y), wRot * (z.z - target.approach.z));
  if (target.side) {
    const x = new Vector3(e[0], e[1], e[2]);
    r.push(wRot * (x.x - target.side.x), wRot * (x.y - target.side.y), wRot * (x.z - target.side.z));
  }
  return r;
}

/** Solves A x = b for a small dense system (Gaussian elimination with pivoting). */
export function solveLinear(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    [M[c], M[piv]] = [M[piv], M[c]];
    const d = M[c][c] || 1e-12;
    for (let r = c + 1; r < n; r++) {
      const f = M[r][c] / d;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k];
    x[r] = s / (M[r][r] || 1e-12);
  }
  return x;
}

export interface IkResult { q: number[]; error: number; iterations: number }

/**
 * Damped least-squares IK with a weak pull toward a rest posture (so the redundant
 * seventh joint stays natural). Uses a finite-difference Jacobian: 7 joints is cheap.
 */
export function pandaIK(target: IkTarget, seed: readonly number[] = PANDA_HOME, rest: readonly number[] = PANDA_HOME): IkResult {
  const q = [...seed];
  const wRot = 0.35;
  const lambda = 1e-4;
  let err = Infinity;
  let it = 0;
  for (; it < 200; it++) {
    // The posture pull shapes the early iterations, then fades so the target wins.
    const mu = 2e-3 * 0.93 ** it;
    const r = residual(q, target, wRot);
    err = Math.hypot(...r);
    if (err < 2e-5) break;
    const J: number[][] = r.map(() => new Array<number>(7).fill(0));
    for (let j = 0; j < 7; j++) {
      const dq = [...q];
      dq[j] += 1e-5;
      const rj = residual(dq, target, wRot);
      for (let i = 0; i < r.length; i++) J[i][j] = (rj[i] - r[i]) / 1e-5;
    }
    const A: number[][] = [];
    const g: number[] = [];
    for (let a = 0; a < 7; a++) {
      A.push([]);
      let s = 0;
      for (let i = 0; i < r.length; i++) s += J[i][a] * r[i];
      g.push(-(s + mu * (q[a] - rest[a])));
      for (let b = 0; b < 7; b++) {
        let v = 0;
        for (let i = 0; i < r.length; i++) v += J[i][a] * J[i][b];
        A[a].push(v + (a === b ? lambda + mu : 0));
      }
    }
    const step = solveLinear(A, g);
    for (let j = 0; j < 7; j++) {
      const s = Math.max(-0.25, Math.min(0.25, step[j]));
      q[j] = Math.max(PANDA_LIMITS[j][0], Math.min(PANDA_LIMITS[j][1], q[j] + s));
    }
  }
  return { q, error: err, iterations: it };
}

/** Hand x axis that points a top-down grasp's fingers across a given world yaw. */
export function topDownSide(yaw: number): Vector3 {
  return new Vector3(Math.cos(yaw), Math.sin(yaw), 0);
}
