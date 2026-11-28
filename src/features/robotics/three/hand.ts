import { CapsuleGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { capsule, type P3 } from '../math/sampling';

/**
 * A simple procedural human forearm and hand built from capsules. Local frame:
 * y points along the fingers, z is the palm normal (fingers curl toward +z),
 * x runs across the palm toward the thumb.
 */
export interface HandRig {
  root: Group;
  joints: Group[];
  segments: { mesh: Mesh; radius: number; length: number }[];
  material: MeshStandardMaterial;
}

const FINGERS = [
  { x: 0.03, lengths: [0.042, 0.026, 0.02], r: 0.0085 },
  { x: 0.01, lengths: [0.046, 0.029, 0.021], r: 0.009 },
  { x: -0.01, lengths: [0.043, 0.027, 0.02], r: 0.0085 },
  { x: -0.029, lengths: [0.034, 0.021, 0.017], r: 0.0075 },
];

function seg(parent: Group, length: number, radius: number, material: MeshStandardMaterial, rig: HandRig): Group {
  const mesh = new Mesh(new CapsuleGeometry(radius, length, 4, 10), material);
  mesh.position.y = length / 2;
  mesh.castShadow = true;
  parent.add(mesh);
  rig.segments.push({ mesh, radius, length });
  const next = new Group();
  next.position.y = length;
  parent.add(next);
  return next;
}

export function createHand(): HandRig {
  const material = new MeshStandardMaterial({ color: '#d9a98e', roughness: 0.62, metalness: 0, transparent: true });
  const root = new Group();
  const rig: HandRig = { root, joints: [], segments: [], material };
  // Forearm, behind the wrist.
  const forearm = new Mesh(new CapsuleGeometry(0.03, 0.26, 4, 12), material);
  forearm.position.y = -0.15;
  forearm.castShadow = true;
  root.add(forearm);
  rig.segments.push({ mesh: forearm, radius: 0.03, length: 0.26 });
  // Palm: two flattened capsules side by side.
  for (const x of [-0.017, 0.017]) {
    const palm = new Mesh(new CapsuleGeometry(0.02, 0.06, 4, 10), material);
    palm.position.set(x, 0.045, 0);
    palm.scale.set(1, 1, 0.7);
    palm.castShadow = true;
    root.add(palm);
    rig.segments.push({ mesh: palm, radius: 0.02, length: 0.06 });
  }
  for (const f of FINGERS) {
    const base = new Group();
    base.position.set(f.x, 0.09, 0.002);
    root.add(base);
    let joint = base;
    rig.joints.push(base);
    f.lengths.forEach((len, i) => {
      joint = seg(joint, len, f.r * (1 - i * 0.08), material, rig);
      if (i < f.lengths.length - 1) rig.joints.push(joint);
    });
  }
  // Thumb: starts at the side of the palm, angled outward.
  const thumb = new Group();
  thumb.position.set(0.034, 0.022, 0.008);
  thumb.rotation.z = -0.75;
  root.add(thumb);
  rig.joints.push(thumb);
  let tj = seg(thumb, 0.036, 0.0105, material, rig);
  rig.joints.push(tj);
  tj = seg(tj, 0.028, 0.0095, material, rig);
  rig.joints.push(tj);
  seg(tj, 0.022, 0.009, material, rig);
  return rig;
}

/** Curls every finger joint toward the palm (radians per joint). */
export function curlHand(rig: HandRig, curl: number): void {
  rig.joints.forEach((j, i) => {
    // The thumb's base also swings across the palm as the hand closes.
    if (i === rig.joints.length - 3) { j.rotation.x = curl * 0.55; return; }
    j.rotation.x = curl;
  });
}

/** Wrist pose: position plus the hand's finger (y) and palm-normal (z) directions. */
export function placeHand(rig: HandRig, wrist: Vector3, fingers: Vector3, palm: Vector3): void {
  const y = fingers.clone().normalize();
  const z = palm.clone().sub(y.clone().multiplyScalar(palm.dot(y))).normalize();
  const x = new Vector3().crossVectors(y, z);
  rig.root.position.copy(wrist);
  rig.root.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
}

/** Samples points on every capsule of the posed hand, in world coordinates. */
export function sampleHand(rig: HandRig, rand: () => number, perSegment: number): P3[] {
  rig.root.updateMatrixWorld(true);
  const out: P3[] = [];
  const v = new Vector3();
  for (const s of rig.segments) {
    const half = s.length / 2;
    const n = s.mesh === rig.segments[0].mesh ? perSegment * 2 : perSegment;
    for (const p of capsule(rand, n, { x: 0, y: -half, z: 0 }, { x: 0, y: half, z: 0 }, s.radius)) {
      v.set(p.x, p.y, p.z).applyMatrix4(s.mesh.matrixWorld);
      out.push({ x: v.x, y: v.y, z: v.z });
    }
  }
  return out;
}
