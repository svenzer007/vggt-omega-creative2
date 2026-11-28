import { Line, useFBO } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { DoubleSide, Group, LatheGeometry, Mesh, MeshBasicMaterial, PerspectiveCamera, SRGBColorSpace, Vector2, Vector3 } from 'three';
import type { Line2 } from 'three-stdlib';
import { FINGER_OPEN, PANDA_HOME, pandaFK, pandaIK } from '../../math/panda';
import { CloudBuilder, boxSurface, hex, plane, revolution, vary, type P3, type RGB } from '../../math/sampling';
import { approach, clamp, easeInOut, lerp, ramp, rng, sampleVector, windowed, type Keyframe } from '../../math/timing';
import { useStage, viewAt } from '../context';
import { createHand, curlHand, placeHand, sampleHand, type HandRig } from '../hand';
import { SceneLabel } from '../helpers';
import { LineBuilder, RevealLines } from '../Lines';
import { PointCloud } from '../PointCloud';
import { Panda } from '../robots';
import { fromMj, toMj, type PandaFrame } from '../rig';
import { Floor } from './common';

// ---------------------------------------------------------------- layout (counter top at y = 0)

const CUP0 = new Vector3(-0.05, 0, 0.12);
const CUP1 = new Vector3(0.48, 0, -0.08);
const CUP_PROFILE: [number, number][] = [[0.028, 0], [0.03, 0.005], [0.036, 0.1]];
const CUP_INNER: [number, number][] = [[0.033, 0.1], [0.026, 0.01], [0, 0.01]];
const BOWL = new Vector3(-0.34, 0, -0.2);
const BOWL_PROFILE: [number, number][] = [[0.045, 0], [0.07, 0.02], [0.095, 0.065]];
const JAR = new Vector3(0.66, 0, -0.3);
const BOARD = { c: new Vector3(0.1, 0.01, -0.25), sx: 0.34, sy: 0.02, sz: 0.22 };
const WALL_Z = -0.47;
const LOOK = new Vector3(0.22, 0.06, 0);
const ROBOT_BASE = new Vector3(0.2, 0, -0.43);
const ROBOT_YAW = -Math.PI / 2;
/** Length of the recorded demonstration, in demo seconds. */
const DEMO = 8;
const GRASP_OFFSET = new Vector3(0, 0.135, 0.05);

// ---------------------------------------------------------------- the demonstration (a function of demo time τ)

const W_REST = new Vector3(-0.34, 0.27, 0.47);
const graspWrist = (cup: Vector3) => cup.clone().add(GRASP_OFFSET);
const FINGER_DIR = new Vector3(0, -0.35, -1).normalize();
const PALM_DIR = new Vector3(0, -1, 0.2);

const WRIST_KEYS: Keyframe<readonly number[]>[] = [
  { t: 0, value: W_REST.toArray() },
  { t: 0.6, value: W_REST.toArray() },
  { t: 1.6, value: graspWrist(CUP0).add(new Vector3(0, 0.07, 0.03)).toArray() },
  { t: 2.1, value: graspWrist(CUP0).toArray() },
  { t: 2.4, value: graspWrist(CUP0).toArray() },
];
const RETURN_KEYS: Keyframe<readonly number[]>[] = [
  { t: 4.4, value: graspWrist(CUP1).toArray() },
  { t: 4.9, value: graspWrist(CUP1).toArray() },
  { t: 5.4, value: graspWrist(CUP1).add(new Vector3(0, 0.07, 0.04)).toArray() },
  { t: 6.7, value: W_REST.toArray() },
  { t: DEMO, value: W_REST.toArray() },
];

function wristAt(tau: number, out = new Vector3()): Vector3 {
  if (tau < 2.4) return out.fromArray(sampleVector(WRIST_KEYS, tau));
  if (tau < 4.4) {
    const e = easeInOut((tau - 2.4) / 2);
    return out.lerpVectors(graspWrist(CUP0), graspWrist(CUP1), e).add(new Vector3(0, 0.15 * Math.sin(Math.PI * e), 0));
  }
  return out.fromArray(sampleVector(RETURN_KEYS, tau));
}

function curlAt(tau: number): number {
  if (tau < 1.6) return 0.25;
  if (tau < 2.0) return lerp(0.25, 0.05, ramp(tau, 1.6, 1.9));
  if (tau < 4.6) return lerp(0.05, 1.05, ramp(tau, 2.0, 2.4));
  return lerp(1.05, 0.2, ramp(tau, 4.6, 5.0));
}

function cupAt(tau: number, out = new Vector3()): Vector3 {
  if (tau < 2.4) return out.copy(CUP0);
  if (tau >= 4.6) return out.copy(CUP1);
  return wristAt(tau, out).sub(GRASP_OFFSET);
}

function poseDemo(rig: HandRig, tau: number): void {
  placeHand(rig, wristAt(tau), FINGER_DIR, PALM_DIR);
  curlHand(rig, curlAt(tau));
}

/** The handheld phone: drifts along an arc to the right of the counter with hand shake. */
function phoneAt(tau: number): { eye: Vector3; target: Vector3 } {
  const a = 0.55 + 0.55 * (tau / DEMO) + 0.03 * Math.sin(1.3 * tau);
  const eye = new Vector3(LOOK.x + 0.95 * Math.sin(a), 0.4 + 0.015 * Math.sin(2.1 * tau), LOOK.z + 0.95 * Math.cos(a));
  const target = LOOK.clone().add(new Vector3(0.02 * Math.sin(0.9 * tau), 0.01 * Math.sin(1.7 * tau), 0));
  return { eye, target };
}

/** Story time → demo time for each phase of the showcase. */
const liveTau = (t: number) => clamp(t, 0, DEMO);
const replayTau = (t: number) => clamp((t - 13) * (DEMO / 7), 0, DEMO);
const smearTau = (t: number) => clamp((t - 8.2) * 5, 0, DEMO);

// ---------------------------------------------------------------- robot replay (inverse kinematics, solved once)

const toRobot = (w: Vector3): Vector3 => toMj(w.clone().sub(ROBOT_BASE).applyAxisAngle(new Vector3(0, 1, 0), -ROBOT_YAW));
const fromRobot = (mj: Vector3): Vector3 => fromMj(mj.x, mj.y, mj.z).applyAxisAngle(new Vector3(0, 1, 0), ROBOT_YAW).add(ROBOT_BASE);
const TCP_ABOVE_CUP = 0.065;

interface ReplayPlan { keys: Keyframe<readonly number[]>[]; carryStart: number; carryEnd: number }
let replayCache: ReplayPlan | null = null;
function replayPlan(): ReplayPlan {
  if (replayCache) return replayCache;
  const down = new Vector3(0, 0, -1);
  const side = new Vector3(1, 0, 0);
  const at = (w: Vector3, seed: readonly number[]) => pandaIK({ position: toRobot(w), approach: down, side }, seed).q;
  const lift = (v: Vector3, h: number) => v.clone().add(new Vector3(0, h, 0));
  const pre = at(lift(CUP0, 0.22), PANDA_HOME);
  const grasp = at(lift(CUP0, TCP_ABOVE_CUP), pre);
  const keys: Keyframe<readonly number[]>[] = [
    { t: 24, value: PANDA_HOME }, { t: 25, value: PANDA_HOME },
    { t: 25.9, value: pre }, { t: 26.6, value: grasp }, { t: 27.1, value: grasp },
  ];
  let seed = grasp;
  const carryStart = 27.1;
  const carryEnd = 29.5;
  for (let i = 1; i <= 6; i++) {
    const tau = 2.4 + (2.0 * i) / 6;
    seed = at(lift(cupAt(tau), TCP_ABOVE_CUP), seed);
    keys.push({ t: carryStart + ((carryEnd - carryStart) * i) / 6, value: seed });
  }
  keys.push({ t: 30.1, value: seed });
  keys.push({ t: 31.2, value: at(lift(CUP1, 0.22), seed) });
  keys.push({ t: 32, value: keys[keys.length - 1].value });
  replayCache = { keys, carryStart, carryEnd };
  return replayCache;
}

function robotPose(t: number): PandaFrame {
  const plan = replayPlan();
  const q = sampleVector(plan.keys, Math.max(24, t));
  const close = ramp(t, 26.6, 27.05) * (1 - ramp(t, 29.7, 30.1));
  return { q, finger: FINGER_OPEN - close * (FINGER_OPEN - 0.0315), opacity: ramp(t, 23.9, 25) };
}

function robotCup(t: number, out = new Vector3()): Vector3 {
  const plan = replayPlan();
  if (t < plan.carryStart) return out.copy(CUP0);
  if (t >= 29.7) return out.copy(CUP1);
  const tcp = new Vector3().setFromMatrixPosition(pandaFK(sampleVector(plan.keys, t)).tcp);
  return out.copy(fromRobot(tcp)).sub(new Vector3(0, TCP_ABOVE_CUP, 0));
}

// ---------------------------------------------------------------- reconstructions

const COL = {
  counter: hex(0x5b6888), board: hex(0xb48a5e), bowl: hex(0xd8e2f0), jar: hex(0x4fb8a6), wall: hex(0x3c4763), coaster: hex(0xc9a06a),
  hand: hex(0x67e2bd), cup: hex(0xffc46b), ghost: hex(0xff8270),
};

function staticPoints(r: () => number, scale: number): { p: P3; c: RGB }[] {
  const out: { p: P3; c: RGB }[] = [];
  const push = (pts: P3[], c: RGB, amount = 0.14) => pts.forEach((p) => out.push({ p, c: vary(r, c, amount) }));
  push(plane(r, 8000 * scale, { x: 0.2, y: 0, z: -0.02 }, 1.5, 0.9).filter((p) => !(Math.abs(p.x - BOARD.c.x) < 0.17 && Math.abs(p.z - BOARD.c.z) < 0.11)), COL.counter, 0.18);
  push(boxSurface(r, 900 * scale, BOARD.c, BOARD.sx, BOARD.sy, BOARD.sz, true), COL.board);
  push(revolution(r, 900 * scale, BOWL, BOWL_PROFILE), COL.bowl);
  push(revolution(r, 700 * scale, JAR, [[0.04, 0], [0.042, 0.16], [0.03, 0.17]]), COL.jar);
  push(plane(r, 160 * scale, { x: CUP1.x, y: 0.006, z: CUP1.z }, 0.11, 0.11).filter((p) => Math.hypot(p.x - CUP1.x, p.z - CUP1.z) < 0.055), COL.coaster);
  // Backsplash wall.
  for (let i = 0; i < 4200 * scale; i++) out.push({ p: { x: 0.2 + (r() - 0.5) * 1.5, y: r() * 0.55, z: WALL_Z }, c: vary(r, COL.wall, 0.2) });
  return out;
}

interface Clouds { vggtStatic: CloudBuilder; rigidStatic: CloudBuilder; dynamic: CloudBuilder }

function buildClouds(): Clouds {
  const r = rng(41);
  const vggtStatic = new CloudBuilder();
  const centre = new Vector3(0.2, 0.05, 0);
  staticPoints(r, 1).forEach(({ p, c }) => vggtStatic.add(p, c, 13.1 + new Vector3(p.x, p.y, p.z).distanceTo(centre) * 1.6 + r() * 0.3));
  // Rigid SfM: the static part is fine at first, then registration slips and edges double up.
  const rigidStatic = new CloudBuilder();
  const slip = (p: P3): P3 => {
    const v = new Vector3(p.x, p.y, p.z).sub(centre).applyAxisAngle(new Vector3(0, 1, 0), 0.07).add(new Vector3(0.035, 0.012, -0.025)).add(centre);
    return { x: v.x, y: v.y, z: v.z };
  };
  staticPoints(r, 0.7).forEach(({ p, c }) => {
    const t = 8.25 + r() * 1.3;
    rigidStatic.add(p, c, t);
    if (r() < 0.35) rigidStatic.add(slip(p), [c[0] * 0.6 + 0.4, c[1] * 0.6 + 0.2, c[2] * 0.6 + 0.18], t + 0.4);
  });
  // Hand and cup, snapshot every 0.2 s of demo time. Reveal and life are in demo time.
  const dynamic = new CloudBuilder();
  const rig = createHand();
  const cup = new Vector3();
  for (let k = 0; k <= DEMO / 0.2; k++) {
    const tau = k * 0.2;
    poseDemo(rig, tau);
    sampleHand(rig, r, 12).forEach((p) => dynamic.add(p, vary(r, COL.hand), tau, 0.26));
    cupAt(tau, cup);
    revolution(r, 140, cup, CUP_PROFILE).forEach((p) => dynamic.add(p, vary(r, COL.cup), tau, 0.26));
  }
  return { vggtStatic, rigidStatic, dynamic };
}

function cameraLines(): { vggt: LineBuilder; rigid: LineBuilder; lostAt: Vector3 } {
  const vggt = new LineBuilder();
  const rigid = new LineBuilder();
  const cam: RGB = [1, 0.51, 0.44];
  const steps = DEMO / 0.2;
  const eyes: Vector3[] = []; const times: number[] = [];
  for (let k = 0; k <= steps; k++) {
    const tau = k * 0.2;
    const { eye, target } = phoneAt(tau);
    eyes.push(eye); times.push(13 + tau * (7 / DEMO));
    if (k % 4 === 0) vggt.frustum(eye, target, 0.09, cam, 13 + tau * (7 / DEMO));
  }
  vggt.polyline(eyes, [1, 0.72, 0.6], times);
  // Rigid SfM: tracks well until the hand starts moving the cup, then drifts and breaks.
  let lostAt = eyes[0];
  for (let k = 0; k < steps; k++) {
    const tau = k * 0.2;
    const drift = (x: number) => (x < 2.4 ? 0 : (x - 2.4) * 0.05);
    const a = phoneAt(tau).eye.add(new Vector3(drift(tau), -drift(tau) * 0.6, drift(tau) * 0.8));
    const b = phoneAt(tau + 0.2).eye.add(new Vector3(drift(tau + 0.2), -drift(tau + 0.2) * 0.6, drift(tau + 0.2) * 0.8));
    if (tau > 3.0 && tau < 3.8) { if (tau < 3.2) lostAt = a; continue; }
    rigid.segment(a, b, tau < 2.4 ? [0.51, 0.85, 1] : [1, 0.45, 0.4], 8.25 + tau * 0.18, 8.25 + (tau + 0.2) * 0.18);
  }
  return { vggt, rigid, lostAt };
}

// ---------------------------------------------------------------- scene pieces

function useLathe(profile: [number, number][]): LatheGeometry {
  return useMemo(() => new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), 48), [profile]);
}

function Cup({ position }: { position: (t: number, out: Vector3) => Vector3 | null }) {
  const { clock } = useStage();
  const geo = useLathe([...CUP_PROFILE, ...CUP_INNER]);
  const ref = useRef<Mesh>(null);
  const tmp = useMemo(() => new Vector3(), []);
  useFrame(() => {
    const p = position(clock.t, tmp);
    if (!ref.current) return;
    ref.current.visible = p !== null;
    if (p) ref.current.position.copy(p);
  });
  return (
    <mesh ref={ref} geometry={geo} castShadow receiveShadow>
      <meshStandardMaterial color="#f0b54d" roughness={0.42} side={DoubleSide} />
    </mesh>
  );
}

function Kitchen() {
  const bowl = useLathe([...BOWL_PROFILE, [0.09, 0.065], [0.042, 0.008], [0, 0.008]]);
  return (
    <group>
      <mesh position={[0.2, -0.02, -0.02]} receiveShadow castShadow>
        <boxGeometry args={[1.56, 0.04, 0.96]} />
        <meshStandardMaterial color="#232c40" roughness={0.55} metalness={0.1} />
      </mesh>
      <mesh position={[0.2, -0.48, -0.04]} receiveShadow>
        <boxGeometry args={[1.5, 0.88, 0.88]} />
        <meshStandardMaterial color="#141a28" roughness={0.8} />
      </mesh>
      <mesh position={[0.2, 0.3, WALL_Z - 0.01]} receiveShadow>
        <boxGeometry args={[1.56, 0.62, 0.02]} />
        <meshStandardMaterial color="#1b2235" roughness={0.7} />
      </mesh>
      <mesh position={BOARD.c} castShadow receiveShadow>
        <boxGeometry args={[BOARD.sx, BOARD.sy, BOARD.sz]} />
        <meshStandardMaterial color="#8d6a48" roughness={0.75} />
      </mesh>
      <mesh geometry={bowl} position={BOWL} castShadow receiveShadow>
        <meshStandardMaterial color="#d7dfec" roughness={0.35} side={DoubleSide} />
      </mesh>
      <mesh position={[JAR.x, 0.08, JAR.z]} castShadow>
        <cylinderGeometry args={[0.04, 0.04, 0.16, 32]} />
        <meshStandardMaterial color="#3f9d8e" roughness={0.4} />
      </mesh>
      <mesh position={[CUP1.x, 0.003, CUP1.z]} receiveShadow>
        <cylinderGeometry args={[0.055, 0.055, 0.006, 32]} />
        <meshStandardMaterial color="#a9834f" roughness={0.9} />
      </mesh>
    </group>
  );
}

function fadeHand(rig: HandRig, target: number, dt: number): void {
  const m = rig.material;
  m.opacity = approach(m.opacity, target, dt, 8);
  m.depthWrite = m.opacity > 0.9;
  rig.root.visible = m.opacity > 0.01;
}

/** The demonstrator's hand: live in step 1, a faint ghost while the rigid result is shown. */
function DemoHand() {
  const { clock } = useStage();
  const rig = useMemo(() => createHand(), []);
  useEffect(() => () => { rig.material.dispose(); }, [rig]);
  useFrame((_, delta) => {
    const t = clock.t;
    poseDemo(rig, t < DEMO ? t : DEMO);
    fadeHand(rig, t < DEMO ? 1 : t < 13 ? 0.22 : 0, Math.min(delta, 0.1));
  });
  return <primitive object={rig.root} />;
}

/** The phone that films the demo, showing its own live view on the screen. */
function Phone() {
  const { clock } = useStage();
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const fbo = useFBO(320, 180, { samples: 2, colorSpace: SRGBColorSpace });
  const cam = useMemo(() => {
    const c = new PerspectiveCamera(52, 16 / 9, 0.02, 20);
    c.layers.set(0);
    return c;
  }, []);
  const group = useRef<Group>(null);
  const screen = useRef<MeshBasicMaterial>(null);
  useFrame(() => {
    const t = clock.t;
    const live = t < DEMO + 0.3;
    if (group.current) group.current.visible = live;
    if (!live || !group.current) return;
    const { eye, target } = phoneAt(liveTau(t));
    cam.position.copy(eye);
    cam.lookAt(target);
    cam.updateMatrixWorld();
    group.current.position.copy(eye);
    group.current.quaternion.copy(cam.quaternion);
    group.current.visible = false;
    const prev = gl.getRenderTarget();
    gl.setRenderTarget(fbo);
    gl.render(scene, cam);
    gl.setRenderTarget(prev);
    group.current.visible = true;
    if (screen.current) screen.current.map = fbo.texture;
  });
  return (
    <group ref={group}>
      <mesh position={[0, 0, 0.006]}>
        <boxGeometry args={[0.16, 0.082, 0.009]} />
        <meshStandardMaterial color="#10141d" metalness={0.6} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0, 0.0112]}>
        <planeGeometry args={[0.15, 0.0745]} />
        <meshBasicMaterial ref={screen} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** The extracted cup trajectory: a thick line that draws itself, plus grasp and release marks. */
function Trajectory() {
  const { clock } = useStage();
  const pts = useMemo(() => {
    const out: Vector3[] = [];
    for (let tau = 2.4; tau <= 4.6001; tau += 0.05) out.push(cupAt(tau).add(new Vector3(0, 0.05, 0)));
    return out;
  }, []);
  const length = useMemo(() => pts.reduce((s, p, i) => (i ? s + p.distanceTo(pts[i - 1]) : 0), 0), [pts]);
  const line = useRef<Line2>(null);
  const group = useRef<Group>(null);
  useFrame(() => {
    const t = clock.t;
    const k = ramp(t, 20.2, 22);
    const vis = windowed(t, 20.1, 31.5, 0.5);
    if (group.current) group.current.visible = vis > 0.01;
    const m = line.current?.material;
    if (m) {
      m.dashSize = Math.max(1e-4, length * k);
      m.gapSize = length * 2;
      m.opacity = vis;
    }
  });
  return (
    <group ref={group} visible={false}>
      <Line ref={line} points={pts} color="#ffc46b" lineWidth={3.2} dashed dashSize={0.0001} gapSize={10} transparent layers={1} />
      {[CUP0, CUP1].map((c, i) => (
        <mesh key={i} position={c.clone().add(new Vector3(0, 0.05, 0))} layers={1}>
          <sphereGeometry args={[0.012, 18, 18]} />
          <meshBasicMaterial color={i ? '#67e2bd' : '#ffc46b'} toneMapped={false} />
        </mesh>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------- scene

export function HumanScene() {
  const { showcase, mode } = useStage();
  const clouds = useMemo(() => buildClouds(), []);
  const cams = useMemo(() => cameraLines(), []);
  const view = (t: number) => viewAt(showcase, mode, t);
  const show = (t: number, which: 'baseline' | 'vggt') => view(t) === which;
  const smearMid = cupAt(3.4).add(new Vector3(0, 0.2, 0));

  return (
    <group>
      <hemisphereLight args={['#c9d6ff', '#161b27', 0.55]} />
      <directionalLight
        position={[-1.2, 2.6, 1.6]}
        intensity={2}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-camera-left={-1.4}
        shadow-camera-right={1.4}
        shadow-camera-top={1.4}
        shadow-camera-bottom={-1.4}
        shadow-camera-near={0.5}
        shadow-camera-far={7}
      />
      <directionalLight position={[1.6, 1.2, -1.4]} intensity={0.6} color="#9f8cff" />
      <fog attach="fog" args={['#070b14', 3.4, 9]} />

      <Floor y={-0.92} cell={0.25} section={1} fade={9} />
      <Kitchen />
      <DemoHand />
      <Phone />
      <Cup position={(t, out) => (t < DEMO + 0.2 ? cupAt(liveTau(t), out) : t >= 23.9 ? robotCup(t, out) : null)} />
      <Panda pose={robotPose} position={ROBOT_BASE.toArray()} yaw={ROBOT_YAW} />

      <PointCloud cloud={clouds.rigidStatic} size={0.0052} update={(u, t, dt) => { u.uOpacity.value = approach(u.uOpacity.value, show(t, 'baseline') && t > 8 ? 1 : 0, dt); }} />
      <PointCloud
        cloud={clouds.dynamic}
        size={0.0048}
        time={smearTau}
        update={(u, t, dt) => {
          u.uOpacity.value = approach(u.uOpacity.value, show(t, 'baseline') && t > 8 ? 0.9 : 0, dt);
          u.uTintMix.value = 0.85;
          u.uTint.value.setRGB(...COL.ghost);
        }}
      />
      <PointCloud cloud={clouds.vggtStatic} size={0.0048} update={(u, t, dt) => { u.uOpacity.value = approach(u.uOpacity.value, show(t, 'vggt') ? 1 : 0, dt); }} />
      <PointCloud
        cloud={clouds.dynamic}
        size={0.005}
        fade={0.06}
        time={replayTau}
        update={(u, t, dt) => {
          u.uTransient.value = 1;
          u.uOpacity.value = approach(u.uOpacity.value, show(t, 'vggt') && t > 12.9 && t < 20.4 ? 1 : 0, dt, 10);
        }}
      />
      <RevealLines lines={cams.rigid} update={(m, t) => { m.uniforms.uOpacity.value = show(t, 'baseline') ? 1 : 0; }} />
      <RevealLines lines={cams.vggt} update={(m, t) => { m.uniforms.uOpacity.value = show(t, 'vggt') ? (t < 20.5 ? 1 : 0.35) : 0; }} />
      <Trajectory />

      <SceneLabel position={[0, 0, 0]} track={(t, o) => { const { eye } = phoneAt(liveTau(t)); o[0] = eye.x; o[1] = eye.y + 0.08; o[2] = eye.z; }} show={(t) => windowed(t, 0.5, 7.6, 0.4)}>Handheld phone · video only</SceneLabel>
      <SceneLabel position={smearMid.toArray()} tone="coral" show={(t, v) => (v === 'baseline' ? windowed(t, 9.4, 32, 0.4) : 0)}>Hand and cup smeared into ghosts</SceneLabel>
      <SceneLabel position={cams.lostAt.clone().add(new Vector3(0, 0.06, 0)).toArray()} tone="coral" show={(t, v) => (v === 'baseline' ? windowed(t, 9.6, 32, 0.4) : 0)}>Camera track lost</SceneLabel>
      <SceneLabel position={[0, 0, 0]} tone="green" track={(t, o) => { const c = cupAt(replayTau(t)); o[0] = c.x; o[1] = c.y + 0.2; o[2] = c.z; }} show={(t, v) => (v === 'vggt' ? windowed(t, 14.4, 19.8, 0.4) : 0)}>Moving: reconstructed frame by frame</SceneLabel>
      <SceneLabel position={[0.86, 0.04, 0.36]} tone="blue" show={(t, v) => (v === 'vggt' ? windowed(t, 14.8, 19.8, 0.4) : 0)}>Static counter</SceneLabel>
      <SceneLabel position={CUP0.clone().add(new Vector3(0, 0.1, 0)).toArray()} tone="amber" show={(t) => windowed(t, 20.6, 24, 0.4)}>Grasp</SceneLabel>
      <SceneLabel position={CUP1.clone().add(new Vector3(0, 0.1, 0)).toArray()} tone="green" show={(t) => windowed(t, 21.6, 24, 0.4)}>Release</SceneLabel>
      <SceneLabel position={[0, 0, 0]} tone="green" track={(t, o) => { const c = robotCup(t); o[0] = c.x; o[1] = c.y + 0.2; o[2] = c.z; }} show={(t) => windowed(t, 26.8, 30.6, 0.4)}>Same path, now the robot</SceneLabel>
    </group>
  );
}
