import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { CloudBuilder, boxSurface, hex, plane, revolution, sphere, vary, type P3, type RGB } from '../../math/sampling';
import { approach, clamp, easeInOut, rng, sampleVector, windowed, type Keyframe } from '../../math/timing';
import { useStage, viewAt } from '../context';
import { SceneLabel } from '../helpers';
import { LineBuilder, RevealLines } from '../Lines';
import { PointCloud } from '../PointCloud';
import { Z_UP } from '../rig';
import { useRobotModel } from '../useRobotModel';
import { Floor } from './common';

// ---------------------------------------------------------------- turbine (metres, y up; rotor faces +z)

const HUB = new Vector3(0, 22.9, 2.1);
const TOWER_H = 22;
const BLADE_LEN = 11.5;
const OMEGA = 0.85;
const DRONE_SCALE = 6;
const DEFECT = { blade: 0, span: 8.4 };
const SHED = { c: new Vector3(4.2, 0.7, -3.4), sx: 2.4, sy: 1.4, sz: 1.6 };

const rotorAngle = (t: number) => OMEGA * t + 0.4;

/** Chord and thickness along the blade (y from root to tip), with a little twist. */
function bladeSection(y: number): { chord: number; thick: number; twist: number } {
  const k = clamp(y / BLADE_LEN);
  const chord = k < 0.18 ? 0.55 + (k / 0.18) * 0.95 : 1.5 - ((k - 0.18) / 0.82) * 1.15;
  return { chord, thick: Math.max(0.06, 0.42 * (1 - k) ** 1.4), twist: 0.38 * (1 - k) };
}

function bladeGeometry(): BufferGeometry {
  const rings = 22; const around = 14;
  const pos: number[] = []; const idx: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const y = 0.7 + (BLADE_LEN - 0.7) * (i / rings);
    const s = bladeSection(y);
    for (let j = 0; j < around; j++) {
      const a = (j / around) * Math.PI * 2;
      // Leading edge at +x: blunter at the front, thinner toward the trailing edge.
      const x0 = Math.cos(a) * s.chord * 0.5 * (Math.cos(a) > 0 ? 0.75 : 1.25) + s.chord * 0.12;
      const z0 = Math.sin(a) * s.thick * 0.5;
      pos.push(x0 * Math.cos(s.twist) - z0 * Math.sin(s.twist), y, x0 * Math.sin(s.twist) + z0 * Math.cos(s.twist));
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < around; j++) {
      const a = i * around + j; const b = i * around + ((j + 1) % around);
      const c = a + around; const d = b + around;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Point on blade `b` (rotor-local, before the rotor's spin), at span y and chord fraction u. */
function bladePoint(b: number, y: number, u: number, side: number): Vector3 {
  const s = bladeSection(y);
  const x = (u - 0.5) * s.chord + s.chord * 0.1;
  const z = side * s.thick * 0.35 * Math.sin(Math.PI * clamp(u));
  return new Vector3(x * Math.cos(s.twist) - z * Math.sin(s.twist), y, x * Math.sin(s.twist) + z * Math.cos(s.twist)).applyAxisAngle(new Vector3(0, 0, 1), (b * 2 * Math.PI) / 3);
}

function defectLocal(): Vector3 {
  return bladePoint(DEFECT.blade, DEFECT.span, 0.98, 1);
}

// ---------------------------------------------------------------- drone path

interface DronePose { eye: Vector3; look: Vector3 }

const HOVER = new Vector3(7.5, 25.6, 9.4);
const INSPECT = new Vector3(10.8, 18.6, 8.8);
const AWAY = new Vector3(19, 16, 21);
const LOOK_KEYS: Keyframe<readonly number[]>[] = [
  { t: 7, value: [0, 20, 0] }, { t: 8.8, value: HUB.toArray() }, { t: 17, value: HUB.toArray() },
  { t: 19.2, value: [4.4, 18.4, 2.1] }, { t: 24, value: [4.4, 18.4, 2.1] }, { t: 26.5, value: [0, 13, 0] }, { t: 32, value: [0, 13, 0] },
];

function orbit(t: number): Vector3 {
  const k = clamp(t / 7);
  const a = -0.25 + Math.PI * 2 * 0.86 * (1 - (1 - k) ** 1.6);
  return new Vector3(13 * Math.sin(a), 5 + 15 * k, 13 * Math.cos(a));
}

function droneAt(t: number): DronePose {
  if (t < 7) { const eye = orbit(t); return { eye, look: new Vector3(0, eye.y + 1, 0) }; }
  const look = new Vector3().fromArray(sampleVector(LOOK_KEYS, t));
  const wobble = new Vector3(Math.sin(t * 1.7) * 0.12, Math.sin(t * 2.3) * 0.1, Math.cos(t * 1.3) * 0.12);
  let eye: Vector3;
  if (t < 9.5) eye = orbit(7).lerp(HOVER, easeInOut((t - 7) / 2.5));
  else if (t < 17.4) eye = HOVER.clone();
  else if (t < 19.6) eye = HOVER.clone().lerp(INSPECT, easeInOut((t - 17.4) / 2.2));
  else if (t < 24.6) eye = INSPECT.clone();
  else eye = INSPECT.clone().lerp(AWAY, easeInOut((t - 24.6) / 5.5));
  return { eye: eye.add(wobble), look };
}

function droneSees(t: number, p: Vector3, half = 0.62, range = 42): boolean {
  const { eye, look } = droneAt(t);
  const d = p.clone().sub(eye);
  const dist = d.length();
  if (dist > range) return false;
  return d.normalize().dot(look.clone().sub(eye).normalize()) > Math.cos(half);
}

const CAPTURES = [...Array.from({ length: 14 }, (_, i) => 0.3 + i * 0.5), 9.6, 11, 19.8, 21.4, 23];

// ---------------------------------------------------------------- reconstructions

const COL = { tower: hex(0xc8d2e2), nacelle: hex(0xdfe6f0), ground: hex(0x3d5a4a), shed: hex(0x8a94a8), blade: hex(0x67e2bd), ghost: hex(0xff8270), depth: hex(0x83d8ff) };

function buildClouds() {
  const r = rng(91);
  const raw: { p: P3; c: RGB }[] = [];
  const push = (pts: P3[], c: RGB, amt = 0.12) => pts.forEach((p) => raw.push({ p, c: vary(r, c, amt) }));
  push(revolution(r, 5200, { x: 0, y: 0, z: 0 }, [[0.95, 0], [0.55, TOWER_H]]), COL.tower);
  push(boxSurface(r, 1500, { x: 0, y: 22.9, z: -0.6 }, 1.9, 1.9, 4.6), COL.nacelle);
  push(sphere(r, 500, { x: HUB.x, y: HUB.y, z: HUB.z }, 0.85), COL.nacelle);
  push(plane(r, 6000, { x: 0, y: 0, z: 0 }, 22, 22).filter((p) => Math.hypot(p.x, p.z) > 1.1 && Math.hypot(p.x, p.z) < 11), COL.ground, 0.3);
  push(boxSurface(r, 700, SHED.c, SHED.sx, SHED.sy, SHED.sz, true), COL.shed);
  const structure = new CloudBuilder();
  const v = new Vector3();
  for (const { p, c } of raw) {
    v.set(p.x, p.y, p.z);
    for (let t = 0; t <= 32; t += 0.25) {
      if (droneSees(t, v)) { structure.add(p, c, t + r() * 0.35); break; }
    }
  }
  // VGGT-Ω: the blades are reconstructed in every frame, so their points ride with the rotor.
  const blades = new CloudBuilder();
  for (let b = 0; b < 3; b++) {
    for (let i = 0; i < 900; i++) {
      const y = 0.8 + r() * (BLADE_LEN - 0.9);
      const p = bladePoint(b, y, r(), r() < 0.5 ? 1 : -1);
      blades.add(p, vary(r, COL.blade), 2 + r() * 2.5);
    }
  }
  // Rigid SfM: every frame's blades land in one static map, so they smear into a disc.
  const smear = new CloudBuilder();
  for (let k = 0; k < 90; k++) {
    const t = 12.1 + k * 0.05;
    const ang = rotorAngle(t + k * 0.9);
    for (let b = 0; b < 3; b++) {
      for (let i = 0; i < 40; i++) {
        const y = 0.8 + r() * (BLADE_LEN - 0.9);
        const p = bladePoint(b, y, r(), 1).applyAxisAngle(new Vector3(0, 0, 1), ang).add(HUB);
        smear.add({ x: p.x + (r() - 0.5) * 0.4, y: p.y + (r() - 0.5) * 0.4, z: p.z + (r() - 0.5) * 0.6 }, vary(r, COL.ghost), t);
      }
    }
  }
  // Hover: depth predicted from single views (a burst of rays onto the nacelle and tower top).
  const depth = new CloudBuilder();
  const rays = new LineBuilder();
  const eye = droneAt(9.6).eye;
  const targets = [...boxSurface(r, 900, { x: 0, y: 22.9, z: -0.6 }, 1.9, 1.9, 4.6), ...sphere(r, 300, { x: HUB.x, y: HUB.y, z: HUB.z }, 0.85), ...revolution(r, 600, { x: 0, y: 17, z: 0 }, [[0.68, 0], [0.55, 5]])];
  targets.forEach((p, i) => {
    const toEye = eye.clone().sub(new Vector3(p.x, p.y, p.z));
    // Keep only surfaces facing the drone.
    const n = new Vector3(p.x - 0, 0, p.z - (p.y > 21.8 ? -0.6 : 0)).normalize();
    if (n.dot(toEye.normalize()) < 0.1) return;
    const reveal = 7.9 + r() * 1.6;
    depth.add(p, vary(r, COL.depth), reveal);
    if (i % 26 === 0) rays.segment(eye, [p.x, p.y, p.z], [0.51, 0.85, 1], reveal - 0.3, reveal);
  });
  return { structure, blades, smear, depth, rays };
}

function captureLines(): LineBuilder {
  const l = new LineBuilder();
  const path: Vector3[] = []; const times: number[] = [];
  for (let t = 0.3; t <= 7; t += 0.25) { path.push(droneAt(t).eye); times.push(t); }
  l.polyline(path, [1, 0.72, 0.6], times);
  CAPTURES.forEach((t) => {
    const { eye, look } = droneAt(t);
    l.frustum(eye, look, 2.4, [1, 0.51, 0.44], t);
  });
  return l;
}

// ---------------------------------------------------------------- pieces

function Turbine({ rotor, defectRef }: { rotor: React.RefObject<Group | null>; defectRef?: React.RefObject<Mesh | null> }) {
  const blade = useMemo(() => bladeGeometry(), []);
  const white = <meshStandardMaterial color="#e6ebf2" roughness={0.45} metalness={0.05} />;
  return (
    <group>
      <mesh position={[0, TOWER_H / 2, 0]} castShadow receiveShadow>
        <cylinderGeometry args={[0.55, 0.95, TOWER_H, 40]} />
        {white}
      </mesh>
      <mesh position={[0, 22.9, -0.6]} castShadow>
        <boxGeometry args={[1.9, 1.9, 4.6]} />
        {white}
      </mesh>
      <group ref={rotor} position={HUB}>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0.35]} castShadow>
          <coneGeometry args={[0.85, 1.6, 32]} />
          {white}
        </mesh>
        {[0, 1, 2].map((b) => (
          <mesh key={b} geometry={blade} rotation={[0, 0, (b * 2 * Math.PI) / 3]} castShadow>
            <meshStandardMaterial color="#eef2f7" roughness={0.4} side={DoubleSide} />
          </mesh>
        ))}
        {defectRef && (
          <mesh ref={defectRef} position={defectLocal()} layers={1}>
            <sphereGeometry args={[0.32, 16, 16]} />
            <meshStandardMaterial color="#ff5a4a" emissive="#ff5a4a" emissiveIntensity={2} transparent opacity={0} toneMapped={false} />
          </mesh>
        )}
      </group>
    </group>
  );
}

/** A far-away turbine for depth and scale; it spins but is never reconstructed. */
function DistantTurbine({ position, scale, phase }: { position: [number, number, number]; scale: number; phase: number }) {
  const { clock } = useStage();
  const rotor = useRef<Group>(null);
  useFrame(() => { if (rotor.current) rotor.current.rotation.z = rotorAngle(clock.t) + phase; });
  return (
    <group position={position} scale={scale} rotation={[0, 0.5, 0]}>
      <Turbine rotor={rotor} />
    </group>
  );
}

function Drone() {
  const { clock } = useStage();
  const model = useRobotModel('x2');
  const group = useRef<Group>(null);
  const tmp = useMemo(() => new Vector3(), []);
  useFrame(() => {
    const t = clock.t;
    const { eye, look } = droneAt(t);
    if (!group.current) return;
    group.current.position.copy(eye);
    // Yaw toward the look direction; pitch forward in proportion to speed.
    const next = droneAt(t + 0.1).eye;
    const vel = tmp.copy(next).sub(eye).multiplyScalar(10);
    const dir = look.clone().sub(eye);
    const yaw = Math.atan2(-dir.z, dir.x);
    const fwd = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const side = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    group.current.rotation.set(0, 0, 0);
    group.current.rotateY(yaw);
    group.current.rotateZ(-clamp(vel.dot(fwd) * 0.035, -0.3, 0.3));
    group.current.rotateX(clamp(vel.dot(side) * 0.035, -0.3, 0.3));
  });
  return (
    <group ref={group}>
      <group rotation={Z_UP} scale={DRONE_SCALE}>
        <primitive object={model.root} />
      </group>
      <mesh layers={1} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.4, 0]}>
        <ringGeometry args={[2.5, 2.7, 48]} />
        <meshBasicMaterial color="#83d8ff" transparent opacity={0.55} toneMapped={false} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------- scene

export function DroneScene() {
  const { clock, showcase, mode } = useStage();
  const clouds = useMemo(() => buildClouds(), []);
  const lines = useMemo(() => captureLines(), []);
  const rotor = useRef<Group>(null);
  const defect = useRef<Mesh>(null);
  const view = (t: number) => viewAt(showcase, mode, t);
  const defectWorld = (t: number, o: [number, number, number]) => {
    const p = defectLocal().applyAxisAngle(new Vector3(0, 0, 1), rotorAngle(t)).add(HUB);
    o[0] = p.x; o[1] = p.y + 0.9; o[2] = p.z + 0.4;
  };
  useFrame(() => {
    const t = clock.t;
    if (rotor.current) rotor.current.rotation.z = rotorAngle(t);
    if (defect.current) {
      const k = view(t) === 'vggt' ? windowed(t, 17.4, 24, 0.5) : 0;
      (defect.current.material as MeshStandardMaterial).opacity = k * (0.7 + 0.3 * Math.sin(t * 6));
      defect.current.visible = k > 0.01;
    }
  });

  return (
    <group>
      <hemisphereLight args={['#c3d3ff', '#18241e', 0.85]} />
      <directionalLight
        position={[30, 45, 25]}
        intensity={2.2}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0006}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
        shadow-camera-near={5}
        shadow-camera-far={120}
      />
      <directionalLight position={[-20, 10, -25]} intensity={0.6} color="#9f8cff" />
      <fog attach="fog" args={['#0a1020', 70, 190]} />

      <Floor y={0} size={320} cell={2} section={10} fade={150} color="#0c1712" />
      <Turbine rotor={rotor} defectRef={defect} />
      <mesh position={SHED.c} castShadow receiveShadow>
        <boxGeometry args={[SHED.sx, SHED.sy, SHED.sz]} />
        <meshStandardMaterial color="#3a4458" roughness={0.7} />
      </mesh>
      <DistantTurbine position={[-110, 0, -140]} scale={0.9} phase={1.3} />
      <DistantTurbine position={[135, 0, -115]} scale={0.9} phase={2.4} />
      <DistantTurbine position={[-170, 0, 10]} scale={0.9} phase={0.4} />
      <Drone />

      <PointCloud cloud={clouds.structure} size={0.11} />
      <group ref={(g) => { if (g) g.position.copy(HUB); }}>
        <BladePoints rotor={rotor} cloud={clouds.blades} show={(t) => (view(t) === 'vggt' ? 1 : 0)} />
      </group>
      <PointCloud
        cloud={clouds.smear}
        size={0.095}
        update={(u, t, dt) => { u.uOpacity.value = approach(u.uOpacity.value, view(t) === 'baseline' ? 0.9 : 0, dt); }}
      />
      <PointCloud cloud={clouds.depth} size={0.1} update={(u, t) => { u.uOpacity.value = windowed(t, 7.8, 12.2, 0.6); }} />
      <RevealLines lines={clouds.rays} update={(m, t) => { m.uniforms.uOpacity.value = 0.7 * windowed(t, 7.8, 11.8, 0.5); }} />
      <RevealLines lines={lines} update={(m, t) => { m.uniforms.uOpacity.value = t < 24 ? 0.95 : 0.4; }} />

      <SceneLabel position={[0, 0, 0]} track={(t, o) => { const e = droneAt(t).eye; o[0] = e.x; o[1] = e.y + 2.8; o[2] = e.z; }} show={(t) => windowed(t, 0.6, 6.4, 0.4)}>Skydio X2 · camera frames only</SceneLabel>
      <SceneLabel position={[0, 0, 0]} tone="violet" track={(t, o) => { const e = droneAt(t).eye; o[0] = e.x; o[1] = e.y + 2.8; o[2] = e.z; }} show={(t) => windowed(t, 9.2, 11.8, 0.4)}>Hovering: almost no baseline</SceneLabel>
      <SceneLabel position={[0, 25.2, -0.6]} tone="blue" show={(t) => windowed(t, 8.6, 11.8, 0.4)}>Depth from each single view</SceneLabel>
      <SceneLabel position={[HUB.x - 7, HUB.y + 6, HUB.z + 1]} tone="coral" show={(t, v) => (v === 'baseline' ? windowed(t, 12.8, 32, 0.4) : 0)}>Rotor smeared into a disc</SceneLabel>
      <SceneLabel position={[0, 0, 0]} tone="coral" track={defectWorld} show={(t, v) => (v === 'vggt' ? windowed(t, 18, 24, 0.4) : 0)}>Leading-edge erosion (simulated)</SceneLabel>
      <SceneLabel position={[-1.6, 9, 0.8]} tone="blue" show={(t, v) => (v === 'vggt' ? windowed(t, 17.8, 23.8, 0.4) : 0)}>Tower: static</SceneLabel>
      <SceneLabel position={[AWAY.x - 2, AWAY.y - 4.5, AWAY.z - 2]} tone="amber" show={(t) => windowed(t, 26, 31.6, 0.4)}>Register-only variant: 11.7 s vs 240.2 s per 1,000 frames</SceneLabel>
    </group>
  );
}

function BladePoints({ rotor, cloud, show }: { rotor: React.RefObject<Group | null>; cloud: CloudBuilder; show: (t: number) => number }) {
  const group = useRef<Group>(null);
  useFrame(() => { if (group.current && rotor.current) group.current.rotation.z = rotor.current.rotation.z; });
  return (
    <group ref={group}>
      <PointCloud cloud={cloud} size={0.1} update={(u, t, dt) => { u.uOpacity.value = approach(u.uOpacity.value, show(t), dt); }} />
    </group>
  );
}
