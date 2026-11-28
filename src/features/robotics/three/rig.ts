import { Euler, MeshStandardMaterial, Object3D, Vector3 } from 'three';
import { PANDA_JOINTS, pandaJointQuaternion } from '../math/panda';
import { SPOT_LEGS, type LegAngles } from '../math/spot';

/** MuJoCo models are z-up; three.js is y-up. This rotation maps one onto the other. */
export const Z_UP: [number, number, number] = [-Math.PI / 2, 0, 0];
/** MuJoCo (x forward, y left, z up) → three.js world (x, z up → y, y → −z). */
export const fromMj = (x: number, y: number, z: number): Vector3 => new Vector3(x, z, -y);
/** three.js world → MuJoCo frame. */
export const toMj = (v: Vector3): Vector3 => new Vector3(v.x, -v.z, v.y);

export interface LoadedModel {
  root: Object3D;
  nodes: Map<string, Object3D>;
  materials: MeshStandardMaterial[];
}

/** Fades every material of a model (used when a robot enters a scene). */
export function setModelOpacity(model: LoadedModel, opacity: number): void {
  const transparent = opacity < 0.999;
  for (const m of model.materials) {
    if (m.transparent !== transparent) { m.transparent = transparent; m.needsUpdate = true; }
    m.opacity = opacity;
    m.depthWrite = !transparent || opacity > 0.6;
  }
  model.root.visible = opacity > 0.01;
}

export interface PandaFrame {
  q: number[];
  /** Finger opening per finger, 0 (closed) to 0.04 m (open). */
  finger: number;
  opacity?: number;
}

export function posePanda(model: LoadedModel, frame: PandaFrame): void {
  PANDA_JOINTS.forEach((name, i) => {
    const node = model.nodes.get(name);
    if (node) pandaJointQuaternion(i, frame.q[i], node.quaternion);
  });
  model.nodes.get('left_finger')?.position.set(0, frame.finger, 0.0584);
  model.nodes.get('right_finger')?.position.set(0, -frame.finger, 0.0584);
  if (frame.opacity !== undefined) setModelOpacity(model, frame.opacity);
}

export interface SpotFrame {
  position: Vector3;
  yaw: number;
  height: number;
  pitch?: number;
  legs: LegAngles;
}

const xAxis = new Vector3(1, 0, 0);
const yAxis = new Vector3(0, 1, 0);

export function poseSpot(model: LoadedModel, frame: SpotFrame): void {
  for (const leg of SPOT_LEGS) {
    const a = frame.legs[leg];
    model.nodes.get(`${leg}_hip`)?.quaternion.setFromAxisAngle(xAxis, a.hx);
    model.nodes.get(`${leg}_uleg`)?.quaternion.setFromAxisAngle(yAxis, a.hy);
    model.nodes.get(`${leg}_lleg`)?.quaternion.setFromAxisAngle(yAxis, a.kn);
  }
  const body = model.nodes.get('body');
  if (body) {
    body.position.set(0, 0, frame.height);
    body.quaternion.setFromEuler(new Euler(0, frame.pitch ?? 0, 0));
  }
}
