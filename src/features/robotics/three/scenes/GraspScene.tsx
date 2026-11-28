import { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { DoubleSide, Group, LatheGeometry, Mesh, MeshStandardMaterial, Vector2, Vector3 } from 'three';
import { FINGER_OPEN, PANDA_HOME, pandaFK, pandaIK } from '../../math/panda';
import { CloudBuilder, hex, jitter, plane, revolution, vary, type P3, type RGB } from '../../math/sampling';
import { approach, rng, sampleVector, windowed, type Keyframe } from '../../math/timing';
import { useStage, viewAt } from '../context';
import { SceneLabel } from '../helpers';
import { LineBuilder, RevealLines } from '../Lines';
import { PointCloud } from '../PointCloud';
import { Panda } from '../robots';
import { fromMj, toMj, type PandaFrame } from '../rig';
import { useRobotModel } from '../useRobotModel';
import { CaptureFrames, Floor, type Capture } from './common';

// ---------------------------------------------------------------- layout (metres, three.js y-up; table top at y = 0)

const GLASS = fromMj(0.55, -0.03, 0);
const MUG = fromMj(0.44, 0.22, 0);
const CAN = fromMj(0.68, -0.22, 0);
const BOTTLE = fromMj(0.76, 0.1, 0);
const DEPTH_CAM = new Vector3(0.98, 0.5, -0.5);
const DEPTH_LOOK = new Vector3(0.58, 0.04, 0.02);
const SCENE_CENTRE_MJ = new Vector3(0.6, 0, 0.07);

const GLASS_PROFILE: [number, number][] = [[0.029, 0], [0.031, 0.004], [0.036, 0.118]];
const GLASS_INNER: [number, number][] = [[0.033, 0.118], [0.028, 0.012], [0, 0.012]];
const MUG_PROFILE: [number, number][] = [[0.038, 0], [0.041, 0.006], [0.042, 0.096]];
const BOTTLE_PROFILE: [number, number][] = [[0.034, 0], [0.036, 0.005], [0.036, 0.16], [0.03, 0.19], [0.014, 0.22], [0.013, 0.27]];
const CAN_R = 0.033;
const CAN_H = 0.122;

/** Wrist camera mount on the Panda hand, in hand coordinates (z = approach). */
const WRIST_MOUNT = new Vector3(0.07, 0, 0.04);
const CAPTURE_TIMES = [6.65, 8.15, 9.65, 11.15];
const GRASP_TIME = 26.4;

// ---------------------------------------------------------------- arm plan (inverse kinematics, solved once)

interface GraspPlan {
  keys: Keyframe<readonly number[]>[];
  captures: Capture[];
  glassOffset: Vector3;
}

let planCache: GraspPlan | null = null;
function plan(): GraspPlan {
  if (planCache) return planCache;
  const centre = SCENE_CENTRE_MJ;
  const look = (eye: Vector3) => centre.clone().sub(eye).normalize();
  const solveEye = (eye: Vector3, seed: readonly number[]) => pandaIK({ position: eye, approach: look(eye), reach: 0 }, seed).q;
  const ready = solveEye(new Vector3(0.33, 0.02, 0.55), PANDA_HOME);
  const eyes = [new Vector3(0.3, 0.3, 0.46), new Vector3(0.25, 0.09, 0.53), new Vector3(0.27, -0.15, 0.51), new Vector3(0.37, -0.33, 0.43)];
  const capQ: number[][] = [];
  let seed = ready;
  for (const e of eyes) { seed = solveEye(e, seed); capQ.push(seed); }
  const glassMj = toMj(GLASS);
  const down = new Vector3(0, 0, -1);
  const side = new Vector3(1, 0, 0);
  const pre = pandaIK({ position: new Vector3(glassMj.x, glassMj.y, 0.27), approach: down, side }, ready).q;
  const grasp = pandaIK({ position: new Vector3(glassMj.x, glassMj.y, 0.078), approach: down, side }, pre).q;
  const lift = pandaIK({ position: new Vector3(glassMj.x - 0.04, glassMj.y + 0.02, 0.25), approach: down, side }, grasp).q;
  const keys: Keyframe<readonly number[]>[] = [
    { t: 0, value: ready }, { t: 5.5, value: ready },
    { t: 6.4, value: capQ[0] }, { t: 6.9, value: capQ[0] },
    { t: 7.9, value: capQ[1] }, { t: 8.4, value: capQ[1] },
    { t: 9.4, value: capQ[2] }, { t: 9.9, value: capQ[2] },
    { t: 10.9, value: capQ[3] }, { t: 11.4, value: capQ[3] },
    { t: 13.2, value: ready }, { t: 22.5, value: ready },
    { t: 24.3, value: pre }, { t: 25.7, value: grasp }, { t: 26.6, value: grasp },
    { t: 28.4, value: lift }, { t: 30, value: lift },
  ];
  const captures = capQ.map((q, i) => {
    const hand = pandaFK(q).hand;
    const eyeMj = WRIST_MOUNT.clone().applyMatrix4(hand);
    const eye = fromMj(eyeMj.x, eyeMj.y, eyeMj.z);
    const c = fromMj(centre.x, centre.y, centre.z);
    return { eye, target: c, time: CAPTURE_TIMES[i] };
  });
  const tcp = new Vector3().setFromMatrixPosition(pandaFK(grasp).tcp);
  const glassOffset = fromMj(tcp.x, tcp.y, tcp.z).sub(GLASS);
  planCache = { keys, captures, glassOffset };
  return planCache;
}

function armPose(t: number): PandaFrame {
  const q = sampleVector(plan().keys, t);
  const close = Math.max(0, Math.min(1, (t - (GRASP_TIME - 0.5)) / 0.5));
  return { q, finger: FINGER_OPEN - close * (FINGER_OPEN - 0.0335) };
}

function glassPosition(t: number, out: Vector3): Vector3 {
  if (t < GRASP_TIME) return out.copy(GLASS);
  const tcp = new Vector3().setFromMatrixPosition(pandaFK(sampleVector(plan().keys, t)).tcp);
  return out.copy(fromMj(tcp.x, tcp.y, tcp.z)).sub(plan().glassOffset);
}

/** Keeps a label just above the wrist camera as the arm moves. */
function wristLabel(t: number, out: [number, number, number]): void {
  const eye = WRIST_MOUNT.clone().applyMatrix4(pandaFK(sampleVector(plan().keys, t)).hand);
  const w = fromMj(eye.x, eye.y, eye.z);
  out[0] = w.x; out[1] = w.y + 0.09; out[2] = w.z;
}

// ---------------------------------------------------------------- reconstructions

const C = {
  table: hex(0x55617d), mug: hex(0xff8270), can: hex(0xc9d3e2), glass: hex(0xbff0ff), bottle: hex(0x8fe8c3), lowConf: hex(0xa48dff),
};

/** Depth colour map for the sensor cloud: near amber → teal → blue → violet far. */
function depthColour(d: number): RGB {
  const stops: RGB[] = [[1, 0.66, 0.32], [0.4, 0.88, 0.74], [0.42, 0.66, 1], [0.62, 0.52, 1]];
  const k = Math.max(0, Math.min(0.999, (d - 0.45) / 0.85)) * (stops.length - 1);
  const i = Math.floor(k); const f = k - i;
  return [stops[i][0] + (stops[i + 1][0] - stops[i][0]) * f, stops[i][1] + (stops[i + 1][1] - stops[i][1]) * f, stops[i][2] + (stops[i + 1][2] - stops[i][2]) * f];
}

const radialNormal = (p: P3, c: Vector3): Vector3 => new Vector3(p.x - c.x, 0, p.z - c.z).normalize();
const facing = (p: P3, n: Vector3, eye: Vector3) => n.dot(new Vector3(eye.x - p.x, eye.y - p.y, eye.z - p.z)) > 0;

function sensorCloud(): CloudBuilder {
  const r = rng(11);
  const b = new CloudBuilder();
  const reveal = (p: P3) => 0.35 + ((p.x + 0.3) / 1.4) * 2.1 + r() * 0.25;
  const add = (pts: P3[], keep: (p: P3) => boolean) => pts.forEach((p) => {
    if (!keep(p)) return;
    b.add(p, depthColour(DEPTH_CAM.distanceTo(new Vector3(p.x, p.y, p.z))), reveal(p));
  });
  // Table: visible everywhere, including straight through the glass and bottle.
  add(jitter(r, plane(r, 8000, { x: 0.38, y: 0, z: 0.02 }, 1.36, 1.12), 0.0015), (p) => {
    const inMug = Math.hypot(p.x - MUG.x, p.z - MUG.z) < 0.043;
    const inCan = Math.hypot(p.x - CAN.x, p.z - CAN.z) < CAN_R;
    return !inMug && !inCan;
  });
  // Mug: opaque and matte, so the sensor sees its camera-facing side cleanly.
  add(jitter(r, revolution(r, 1700, MUG, MUG_PROFILE), 0.0012), (p) => facing(p, radialNormal(p, MUG), DEPTH_CAM));
  // Polished can: specular dropouts leave most of it missing, plus a few flying pixels.
  revolution(r, 1400, CAN, [[CAN_R, 0], [CAN_R, CAN_H]]).forEach((p) => {
    const n = radialNormal(p, CAN);
    if (!facing(p, n, DEPTH_CAM) || r() > 0.32) return;
    const toCam = DEPTH_CAM.clone().sub(new Vector3(p.x, p.y, p.z)).normalize();
    const fly = r() < 0.18 ? (r() - 0.3) * 0.12 : 0;
    const q = { x: p.x + toCam.x * fly, y: p.y + toCam.y * fly, z: p.z + toCam.z * fly };
    b.add(q, depthColour(DEPTH_CAM.distanceTo(new Vector3(q.x, q.y, q.z))), reveal(p));
  });
  // Glass: a handful of rim glints and nothing else.
  revolution(r, 60, GLASS, [[0.036, 0.116], [0.036, 0.118]]).forEach((p) => {
    if (r() < 0.5) b.add(p, depthColour(DEPTH_CAM.distanceTo(new Vector3(p.x, p.y, p.z))), reveal(p));
  });
  return b;
}

interface VggtClouds { scene: CloudBuilder; glass: CloudBuilder }

function vggtClouds(): VggtClouds {
  const r = rng(23);
  const origin = new Vector3(0.45, 0.25, -0.05);
  const reveal = (p: P3) => 13.15 + new Vector3(p.x, p.y, p.z).distanceTo(origin) * 2.2 + r() * 0.35;
  const scene = new CloudBuilder();
  scene.addAll(jitter(r, plane(r, 9000, { x: 0.38, y: 0, z: 0.02 }, 1.36, 1.12), 0.0008), () => vary(r, C.table, 0.18), reveal);
  scene.addAll(revolution(r, 1900, MUG, MUG_PROFILE), () => vary(r, C.mug), reveal);
  scene.addAll(plane(r, 120, { x: MUG.x, y: 0.096, z: MUG.z }, 0.07, 0.07).filter((p) => Math.hypot(p.x - MUG.x, p.z - MUG.z) < 0.042), () => vary(r, [0.45, 0.22, 0.2]), reveal);
  scene.addAll(revolution(r, 1500, CAN, [[CAN_R, 0], [CAN_R, CAN_H], [0.026, CAN_H + 0.004], [0, CAN_H + 0.004]]), () => vary(r, C.can, 0.2), reveal);
  scene.addAll(revolution(r, 2100, BOTTLE, BOTTLE_PROFILE), (p) => {
    // Lower confidence near the silhouette and the neck.
    const k = p.y > BOTTLE.y + 0.18 ? 0.75 : 0.35;
    return r() < k ? vary(r, C.lowConf) : vary(r, C.bottle);
  }, reveal);
  const glass = new CloudBuilder();
  const local = { x: 0, y: 0, z: 0 };
  glass.addAll(revolution(r, 2000, local, GLASS_PROFILE), (p) => (p.y > 0.1 || r() < 0.3 ? vary(r, C.lowConf) : vary(r, C.glass)), (p) => reveal({ x: p.x + GLASS.x, y: p.y, z: p.z + GLASS.z }));
  return { scene, glass };
}

// ---------------------------------------------------------------- props

function useLathe(profile: [number, number][], segments = 56): LatheGeometry {
  return useMemo(() => new LatheGeometry(profile.map(([x, y]) => new Vector2(x, y)), segments), [profile, segments]);
}

function Glassware({ glassRef }: { glassRef: React.RefObject<Group | null> }) {
  const glassGeo = useLathe([...GLASS_PROFILE, ...GLASS_INNER]);
  const bottleGeo = useLathe(BOTTLE_PROFILE);
  const mugGeo = useLathe([...MUG_PROFILE, [0.037, 0.096], [0.036, 0.012], [0, 0.012]]);
  const glassMat = (
    <meshPhysicalMaterial color="#e8f6ff" transmission={1} thickness={0.004} roughness={0.03} ior={1.5} metalness={0} clearcoat={1} attenuationColor="#cfefff" attenuationDistance={0.6} side={DoubleSide} envMapIntensity={1.4} />
  );
  return (
    <>
      <group ref={glassRef} position={GLASS}>
        <mesh geometry={glassGeo} castShadow>{glassMat}</mesh>
      </group>
      <mesh geometry={bottleGeo} position={BOTTLE} castShadow>
        <meshPhysicalMaterial color="#c9f5dd" transmission={1} thickness={0.006} roughness={0.05} ior={1.5} attenuationColor="#7fe0b0" attenuationDistance={0.25} side={DoubleSide} envMapIntensity={1.3} />
      </mesh>
      <group position={MUG}>
        <mesh geometry={mugGeo} castShadow receiveShadow>
          <meshStandardMaterial color="#e2705f" roughness={0.45} side={DoubleSide} />
        </mesh>
        <mesh position={[0, 0.05, -0.045]} rotation={[0, Math.PI / 2, 0]} castShadow>
          <torusGeometry args={[0.024, 0.006, 12, 28, Math.PI]} />
          <meshStandardMaterial color="#e2705f" roughness={0.45} />
        </mesh>
      </group>
      <mesh position={[CAN.x, CAN_H / 2, CAN.z]} castShadow>
        <cylinderGeometry args={[CAN_R, CAN_R, CAN_H, 48]} />
        <meshStandardMaterial color="#dfe6ef" metalness={1} roughness={0.12} envMapIntensity={1.6} />
      </mesh>
    </>
  );
}

function Bench() {
  return (
    <group>
      <mesh position={[0.38, -0.025, 0.02]} receiveShadow castShadow>
        <boxGeometry args={[1.42, 0.05, 1.16]} />
        <meshStandardMaterial color="#1a2234" roughness={0.82} metalness={0.05} />
      </mesh>
      {[[-0.28, -0.52], [1.04, -0.52], [-0.28, 0.56], [1.04, 0.56]].map(([x, z]) => (
        <mesh key={`${x}${z}`} position={[x, -0.4, z]} castShadow>
          <boxGeometry args={[0.05, 0.72, 0.05]} />
          <meshStandardMaterial color="#121826" roughness={0.7} />
        </mesh>
      ))}
      {/* Mast for the fixed depth camera */}
      <mesh position={[DEPTH_CAM.x, DEPTH_CAM.y / 2 - 0.01, DEPTH_CAM.z]} castShadow>
        <cylinderGeometry args={[0.008, 0.008, DEPTH_CAM.y - 0.02, 16]} />
        <meshStandardMaterial color="#2b3447" metalness={0.6} roughness={0.35} />
      </mesh>
      <mesh position={[DEPTH_CAM.x, 0.006, DEPTH_CAM.z]} receiveShadow>
        <cylinderGeometry args={[0.05, 0.05, 0.012, 32]} />
        <meshStandardMaterial color="#2b3447" metalness={0.6} roughness={0.35} />
      </mesh>
    </group>
  );
}

function FixedDepthCamera() {
  const cam = useRobotModel('d435i');
  return (
    <group position={DEPTH_CAM} ref={(g) => { if (g) g.lookAt(DEPTH_LOOK); }}>
      <primitive object={cam.root} />
    </group>
  );
}

function WristCamera() {
  const cam = useRobotModel('d435i');
  // Hand frame is z-up MuJoCo; the D435i looks along its own +z, i.e. along the approach.
  return <primitive object={cam.root} position={WRIST_MOUNT.toArray()} rotation={[0, 0, Math.PI / 2]} />;
}

// ---------------------------------------------------------------- scene

export function GraspScene() {
  const { clock, showcase, mode } = useStage();
  const p = plan();
  const sensor = useMemo(() => sensorCloud(), []);
  const vggt = useMemo(() => vggtClouds(), []);
  const glassRef = useRef<Group>(null);
  const tmp = useMemo(() => new Vector3(), []);
  const frusta = useMemo(() => {
    const l = new LineBuilder();
    p.captures.forEach((c) => l.frustum(c.eye, c.target, 0.1, [1, 0.51, 0.44], c.time));
    // The wrist camera's path between captures.
    const path = p.captures.map((c) => c.eye);
    l.polyline(path, [1, 0.72, 0.6], CAPTURE_TIMES);
    return l;
  }, [p]);
  const ring = useRef<Mesh>(null);
  const scaleLine = useMemo(() => [p.captures[1].eye, p.captures[2].eye], [p]);
  const scaleMetres = scaleLine[0].distanceTo(scaleLine[1]);
  const scaleGroup = useRef<Group>(null);

  useFrame((_, dt) => {
    const t = clock.t;
    glassPosition(t, tmp);
    glassRef.current?.position.copy(tmp);
    if (ring.current) {
      const k = windowed(t, 22.6, 25.6, 0.4);
      ring.current.visible = k > 0.01;
      ring.current.scale.setScalar(1 + 0.08 * Math.sin(t * 6));
      (ring.current.material as MeshStandardMaterial).opacity = 0.85 * k;
    }
    if (scaleGroup.current) {
      const k = windowed(t, 18.7, 22.4, 0.4);
      scaleGroup.current.visible = k > 0.01;
    }
    void dt;
  });

  const view = (t: number) => viewAt(showcase, mode, t);
  return (
    <group>
      <hemisphereLight args={['#b8ccff', '#151a26', 0.55]} />
      <directionalLight
        position={[1.6, 2.6, 1.4]}
        intensity={2.1}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-camera-left={-1.3}
        shadow-camera-right={1.3}
        shadow-camera-top={1.3}
        shadow-camera-bottom={-1.3}
        shadow-camera-near={0.5}
        shadow-camera-far={6}
      />
      <directionalLight position={[-1.4, 1.4, -1.6]} intensity={0.7} color="#8f8cff" />
      <fog attach="fog" args={['#070b14', 3.2, 9]} />

      <Floor y={-0.76} cell={0.25} section={1} fade={9} />
      <Bench />
      <Glassware glassRef={glassRef} />
      <FixedDepthCamera />
      <Panda pose={armPose} hand={<WristCamera />} />

      {/* Depth-sensor cloud (shown in the baseline view) */}
      <PointCloud
        cloud={sensor}
        size={0.0052}
        update={(u, t, dt) => { u.uOpacity.value = approach(u.uOpacity.value, view(t) === 'baseline' ? 1 : 0.06, dt); }}
      />
      {/* VGGT-Ω reconstruction from the wrist camera's RGB frames */}
      <PointCloud
        cloud={vggt.scene}
        size={0.0048}
        update={(u, t, dt) => { u.uOpacity.value = approach(u.uOpacity.value, view(t) === 'vggt' ? 1 : 0, dt); }}
      />
      <GlassPoints glassRef={glassRef} cloud={vggt.glass} view={view} />

      <RevealLines lines={frusta} update={(m, t) => { m.uniforms.uOpacity.value = t < 22.5 ? 1 : Math.max(0.25, 1 - (t - 22.5) / 2); }} />
      <CaptureFrames captures={p.captures} depth={0.1} fov={48} />

      <mesh ref={ring} position={[GLASS.x, 0.003, GLASS.z]} rotation={[-Math.PI / 2, 0, 0]} visible={false} layers={1}>
        <ringGeometry args={[0.048, 0.056, 64]} />
        <meshStandardMaterial color="#67e2bd" emissive="#67e2bd" emissiveIntensity={1.2} transparent opacity={0} toneMapped={false} />
      </mesh>

      <group ref={scaleGroup} visible={false}>
        <Line points={scaleLine} color="#ffc46b" lineWidth={2.2} dashed dashSize={0.012} gapSize={0.008} layers={1} />
        {scaleLine.map((pt, i) => (
          <mesh key={i} position={pt} layers={1}>
            <sphereGeometry args={[0.008, 16, 16]} />
            <meshBasicMaterial color="#ffc46b" toneMapped={false} />
          </mesh>
        ))}
      </group>

      <SceneLabel position={[GLASS.x - 0.02, 0.23, GLASS.z - 0.04]} tone="coral" show={(t, v) => (v === 'baseline' ? windowed(t, 2.4, 30, 0.4) : 0)}>Glass: no depth returned</SceneLabel>
      <SceneLabel position={[CAN.x + 0.05, 0.13, CAN.z + 0.04]} tone="amber" show={(t, v) => (v === 'baseline' ? windowed(t, 2.9, 30, 0.4) : 0)}>Polished can: dropouts</SceneLabel>
      <SceneLabel position={[BOTTLE.x, 0.31, BOTTLE.z]} tone="coral" show={(t, v) => (v === 'baseline' ? windowed(t, 3.4, 30, 0.4) : 0)}>Bottle: missing</SceneLabel>
      <SceneLabel position={[GLASS.x, 0.17, GLASS.z]} tone="violet" show={(t, v) => (v === 'vggt' ? windowed(t, 14.6, 22.2, 0.4) : 0)}>Glass recovered · lower confidence</SceneLabel>
      <SceneLabel position={scaleLine[0].clone().add(scaleLine[1]).multiplyScalar(0.5).add(new Vector3(0, 0.05, 0)).toArray()} tone="amber" show={(t) => windowed(t, 18.9, 22.3, 0.4)}>
        {`${(scaleMetres * 100).toFixed(1)} cm, known from the joint encoders`}
      </SceneLabel>
      <SceneLabel position={[GLASS.x, 0.2, GLASS.z]} tone="green" show={(t) => windowed(t, 22.8, 25.4, 0.4)}>Grasp target</SceneLabel>
      <SceneLabel position={[DEPTH_CAM.x, DEPTH_CAM.y + 0.07, DEPTH_CAM.z]} tone="blue" show={(t) => windowed(t, 0.6, 4.6, 0.4)}>Depth camera</SceneLabel>
      <SceneLabel position={[0, 0, 0]} tone="blue" track={wristLabel} show={(t) => windowed(t, 5.9, 9, 0.4)}>Wrist camera · RGB only</SceneLabel>
    </group>
  );
}

function GlassPoints({ glassRef, cloud, view }: { glassRef: React.RefObject<Group | null>; cloud: CloudBuilder; view: (t: number) => 'baseline' | 'vggt' }) {
  const group = useRef<Group>(null);
  useFrame(() => {
    if (group.current && glassRef.current) group.current.position.copy(glassRef.current.position);
  });
  return (
    <group ref={group}>
      <PointCloud cloud={cloud} size={0.0046} update={(u, t, dt) => { u.uOpacity.value = approach(u.uOpacity.value, view(t) === 'vggt' ? 1 : 0, dt); }} />
    </group>
  );
}
