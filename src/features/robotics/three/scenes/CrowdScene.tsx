import { Line } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { AdditiveBlending, Color, Group, InstancedMesh, Object3D, Vector3 } from 'three';
import type { Line2 } from 'three-stdlib';
import {
  BENCHES, CELL, GOAL, GRID_H, GRID_W, HALL, JUNCTION, KIOSK, PILLARS, PLANTERS, SENSE_RANGE, WALKERS,
  cellCentre, ghostCells, planAt, spotAt, staticMap, walkerAt, type Walker,
} from '../../math/crowd';
import { CloudBuilder, boxSurface, capsule, hex, plane, revolution, sphere, vary, type P3, type RGB } from '../../math/sampling';
import { SPOT_BODY_HEIGHT, trotAngles, trotBob } from '../../math/spot';
import { approach, rng, windowed } from '../../math/timing';
import { useStage, viewAt } from '../context';
import { SceneLabel } from '../helpers';
import { LineBuilder, RevealLines } from '../Lines';
import { PointCloud } from '../PointCloud';
import { Spot } from '../robots';
import type { SpotFrame } from '../rig';
import { Floor } from './common';

const COL = { pillar: hex(0x6d7ea6), bench: hex(0x8c7a68), kiosk: hex(0x5e9fc2), planter: hex(0x4f9a74), floor: hex(0x3a4562), wall: hex(0x404b68), person: hex(0x67e2bd), ghost: hex(0xff8270) };
const SAMPLE = 0.25;

function spotFrame(t: number): SpotFrame {
  const s = spotAt(t);
  return {
    position: new Vector3(s.x, 0, s.z),
    yaw: s.yaw,
    height: SPOT_BODY_HEIGHT + trotBob(s.cycle, s.step),
    legs: trotAngles(s.cycle, s.stride, s.step),
  };
}

/** Is world point p within Spot's camera field of view (±60°) and range at time t? */
function sees(t: number, p: { x: number; z: number }): boolean {
  const s = spotAt(t);
  const dx = p.x - s.x; const dz = p.z - s.z;
  const d = Math.hypot(dx, dz);
  if (d > SENSE_RANGE) return false;
  if (d < 1.2) return true;
  const fx = Math.cos(s.yaw); const fz = -Math.sin(s.yaw);
  return (dx * fx + dz * fz) / d > Math.cos(Math.PI / 3);
}

function personPoints(r: () => number, x: number, z: number): P3[] {
  return [
    ...capsule(r, 22, { x, y: 0.15, z }, { x, y: 1.35, z }, 0.19),
    ...sphere(r, 8, { x, y: 1.6, z }, 0.11),
  ];
}

function buildClouds(): { structure: CloudBuilder; people: CloudBuilder } {
  const r = rng(77);
  const raw: { p: P3; c: RGB }[] = [];
  const push = (pts: P3[], c: RGB, amount = 0.14) => pts.forEach((p) => raw.push({ p, c: vary(r, c, amount) }));
  PILLARS.forEach((c) => push(revolution(r, 520, { x: c.x, y: 0, z: c.z }, [[c.r, 0], [c.r, 3.5]]), COL.pillar));
  PLANTERS.forEach((c) => push(revolution(r, 260, { x: c.x, y: 0, z: c.z }, [[c.r, 0], [c.r, 0.45], [0, 0.45]]), COL.planter));
  BENCHES.forEach((b) => push(boxSurface(r, 380, { x: b.x, y: 0.22, z: b.z }, b.w, 0.44, b.d, true), COL.bench));
  push(boxSurface(r, 700, { x: KIOSK.x, y: 1.1, z: KIOSK.z }, KIOSK.w, 2.2, KIOSK.d, true), COL.kiosk);
  push(plane(r, 7000, { x: 0, y: 0, z: 0 }, HALL.x1 - HALL.x0, HALL.z1 - HALL.z0), COL.floor, 0.25);
  for (const z of [HALL.z0, HALL.z1]) {
    for (let i = 0; i < 2600; i++) raw.push({ p: { x: HALL.x0 + r() * (HALL.x1 - HALL.x0), y: r() * 3.6, z }, c: vary(r, COL.wall, 0.2) });
  }
  // A point appears the first time Spot's cameras see it.
  const structure = new CloudBuilder();
  for (const { p, c } of raw) {
    for (let t = 0; t <= 32; t += SAMPLE) {
      if (sees(t, p)) { structure.add(p, c, t + r() * 0.3); break; }
    }
  }
  const people = new CloudBuilder();
  for (let t = 0; t <= 32; t += SAMPLE) {
    const spot = spotAt(t);
    for (const w of WALKERS) {
      const p = walkerAt(w, t, spot);
      if (!sees(t, p)) continue;
      personPoints(r, p.x, p.z).forEach((q) => people.add(q, vary(r, COL.person), t, SAMPLE * 1.2));
    }
  }
  return { structure, people };
}

// ---------------------------------------------------------------- hall

function Hall() {
  return (
    <group>
      {PILLARS.map((c) => (
        <mesh key={`${c.x},${c.z}`} position={[c.x, 1.8, c.z]} castShadow receiveShadow>
          <cylinderGeometry args={[c.r, c.r, 3.6, 32]} />
          <meshStandardMaterial color="#2a3550" roughness={0.6} metalness={0.1} />
        </mesh>
      ))}
      {PLANTERS.map((c) => (
        <group key={`${c.x},${c.z}`} position={[c.x, 0, c.z]}>
          <mesh position={[0, 0.22, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[c.r, c.r * 0.9, 0.45, 28]} />
            <meshStandardMaterial color="#2e3a52" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0.75, 0]} castShadow>
            <icosahedronGeometry args={[c.r * 0.95, 1]} />
            <meshStandardMaterial color="#2f7a5a" roughness={0.9} flatShading />
          </mesh>
        </group>
      ))}
      {BENCHES.map((b) => (
        <mesh key={`${b.x},${b.z}`} position={[b.x, 0.22, b.z]} castShadow receiveShadow>
          <boxGeometry args={[b.w, 0.44, b.d]} />
          <meshStandardMaterial color="#5a4a3c" roughness={0.75} />
        </mesh>
      ))}
      <mesh position={[KIOSK.x, 1.1, KIOSK.z]} castShadow receiveShadow>
        <boxGeometry args={[KIOSK.w, 2.2, KIOSK.d]} />
        <meshStandardMaterial color="#1d3550" roughness={0.4} metalness={0.2} emissive="#123a5a" emissiveIntensity={0.35} />
      </mesh>
      {[HALL.z0, HALL.z1].map((z) => (
        <mesh key={z} position={[0, 2, z]} receiveShadow>
          <boxGeometry args={[HALL.x1 - HALL.x0, 4, 0.2]} />
          <meshStandardMaterial color="#161d2d" roughness={0.85} />
        </mesh>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------- people

function Person({ walker }: { walker: Walker }) {
  const { clock } = useStage();
  const group = useRef<Group>(null);
  const legs = useRef<(Group | null)[]>([]);
  const arms = useRef<(Group | null)[]>([]);
  const colour = useMemo(() => new Color(walker.colour), [walker.colour]);
  useFrame(() => {
    const t = clock.t;
    const s = spotAt(t);
    const p = walkerAt(walker, t, s);
    if (!group.current) return;
    group.current.position.set(p.x, 0, p.z);
    group.current.rotation.y = p.heading;
    const swing = Math.sin(p.distance * 2.2);
    legs.current.forEach((l, i) => { if (l) l.rotation.z = (i ? -1 : 1) * swing * 0.42; });
    arms.current.forEach((a, i) => { if (a) a.rotation.z = (i ? 1 : -1) * swing * 0.35; });
    group.current.position.y = Math.abs(Math.cos(p.distance * 2.2)) * 0.03;
  });
  return (
    <group ref={group}>
      <mesh position={[0, 1.08, 0]} castShadow>
        <capsuleGeometry args={[0.17, 0.42, 4, 12]} />
        <meshStandardMaterial color={colour} roughness={0.8} />
      </mesh>
      <mesh position={[0, 1.58, 0]} castShadow>
        <sphereGeometry args={[0.105, 16, 16]} />
        <meshStandardMaterial color="#c9a089" roughness={0.7} />
      </mesh>
      {[-0.09, 0.09].map((z, i) => (
        <group key={z} position={[0, 0.82, z]} ref={(g) => { legs.current[i] = g; }}>
          <mesh position={[0, -0.39, 0]} castShadow>
            <capsuleGeometry args={[0.068, 0.64, 4, 10]} />
            <meshStandardMaterial color="#232a3a" roughness={0.85} />
          </mesh>
        </group>
      ))}
      {[-0.23, 0.23].map((z, i) => (
        <group key={z} position={[0, 1.34, z]} ref={(g) => { arms.current[i] = g; }}>
          <mesh position={[0, -0.27, 0]} castShadow>
            <capsuleGeometry args={[0.05, 0.48, 4, 10]} />
            <meshStandardMaterial color={colour} roughness={0.8} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

// ---------------------------------------------------------------- maps and plan

const BLUE = new Color('#83d8ff');
const CORAL = new Color('#ff8270');
const STATIC_CELLS = (() => {
  const g = staticMap();
  const out: number[] = [];
  for (let i = 0; i < g.blocked.length; i++) if (g.blocked[i]) out.push(i);
  return out;
})();

/** Occupancy cells (structure, and ghosts in the rigid view) plus the planner's path. */
function MapOverlay({ onPlan }: { onPlan: (blocked: boolean) => void }) {
  const { clock, showcase, mode } = useStage();
  const cells = useRef<InstancedMesh>(null);
  const line = useRef<Line2>(null);
  const lineGroup = useRef<Group>(null);
  const last = useRef('');

  useFrame(() => {
    const t = clock.t;
    const view = viewAt(showcase, mode, t);
    const key = `${Math.floor(t / SAMPLE)}|${view}`;
    if (key === last.current || !cells.current) return;
    last.current = key;
    const rigid = view === 'baseline';
    const ghosts = rigid ? [...ghostCells(t)].filter((i) => !staticMap().blocked[i]) : [];
    let n = 0;
    const dummy = new Object3D();
    const put = (i: number, colour: Color) => {
      const c = cellCentre({ x: i % GRID_W, y: Math.floor(i / GRID_W) });
      dummy.position.set(c.x, 0.012, c.z);
      dummy.rotation.set(-Math.PI / 2, 0, 0);
      dummy.updateMatrix();
      cells.current!.setMatrixAt(n, dummy.matrix);
      cells.current!.setColorAt(n, colour);
      n++;
    };
    STATIC_CELLS.forEach((i) => put(i, BLUE));
    ghosts.forEach((i) => put(i, CORAL));
    cells.current.count = n;
    cells.current.instanceMatrix.needsUpdate = true;
    if (cells.current.instanceColor) cells.current.instanceColor.needsUpdate = true;

    const plan = planAt(t, rigid);
    onPlan(plan.path === null);
    const s = spotAt(t);
    if (plan.path && line.current) {
      const pts = [{ x: s.x, z: s.z }, ...plan.path.slice(1)];
      line.current.geometry.setPositions(pts.flatMap((p) => [p.x, 0.05, p.z]));
      line.current.computeLineDistances();
      line.current.material.color.set(rigid ? '#ff8270' : '#67e2bd');
    }
    if (lineGroup.current) lineGroup.current.visible = plan.path !== null;
  });

  return (
    <group>
      <instancedMesh ref={cells} args={[undefined, undefined, GRID_W * GRID_H]} layers={1} frustumCulled={false}>
        <planeGeometry args={[CELL * 0.9, CELL * 0.9]} />
        <meshBasicMaterial transparent opacity={0.3} depthWrite={false} toneMapped={false} />
      </instancedMesh>
      <group ref={lineGroup}>
        <Line ref={line} points={[[0, 0.05, 0], [1, 0.05, 0]]} color="#67e2bd" lineWidth={5} layers={1} />
      </group>
      <mesh position={[GOAL.x, 0.02, GOAL.z]} rotation={[-Math.PI / 2, 0, 0]} layers={1}>
        <ringGeometry args={[0.32, 0.42, 48]} />
        <meshBasicMaterial color="#67e2bd" toneMapped={false} />
      </mesh>
    </group>
  );
}

/** A faint wedge on the floor showing what Spot's cameras cover. */
function SensingCone() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.03, 0]} layers={1}>
      <circleGeometry args={[6, 48, -Math.PI / 3, (2 * Math.PI) / 3]} />
      <meshBasicMaterial color="#83d8ff" transparent opacity={0.07} depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
    </mesh>
  );
}

function turnFrusta(): LineBuilder {
  const l = new LineBuilder();
  for (let t = 19.6; t <= 24.3; t += 0.55) {
    const s = spotAt(t);
    const f = new Vector3(Math.cos(s.yaw), 0, -Math.sin(s.yaw));
    const eye = new Vector3(s.x, 0.62, s.z).addScaledVector(f, 0.45);
    l.frustum(eye, eye.clone().addScaledVector(f, 1).add(new Vector3(0, -0.12, 0)), 0.42, [1, 0.51, 0.44], t);
  }
  return l;
}

// ---------------------------------------------------------------- scene

export function CrowdScene() {
  const { showcase, mode } = useStage();
  const clouds = useMemo(() => buildClouds(), []);
  const frusta = useMemo(() => turnFrusta(), []);
  const planner = useRef({ blocked: false });
  const view = (t: number) => viewAt(showcase, mode, t);
  const nearWalker = WALKERS[1];
  const ghostLabel = useMemo(() => cellCentre({ x: Math.floor((-1.2 - HALL.x0) / CELL), y: Math.floor((2.6 - HALL.z0) / CELL) }), []);

  return (
    <group>
      <hemisphereLight args={['#b9c8ff', '#141a26', 0.7]} />
      <directionalLight
        position={[-8, 16, 10]}
        intensity={1.8}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={12}
        shadow-camera-bottom={-12}
        shadow-camera-near={1}
        shadow-camera-far={50}
      />
      <directionalLight position={[10, 6, -10]} intensity={0.5} color="#9f8cff" />
      <fog attach="fog" args={['#070b14', 22, 52]} />

      <Floor y={0} size={60} cell={CELL} section={5} fade={40} color="#0c111d" />
      <Hall />
      {WALKERS.map((w, i) => <Person key={i} walker={w} />)}
      <Spot pose={spotFrame}>
        <SensingCone />
      </Spot>
      <MapOverlay onPlan={(blocked) => { planner.current.blocked = blocked; }} />

      <PointCloud cloud={clouds.structure} size={0.055} update={(u) => { u.uOpacity.value = 0.95; }} />
      {/* Rigid map: people are mapped and never leave */}
      <PointCloud
        cloud={clouds.people}
        size={0.06}
        update={(u, t, dt) => {
          u.uOpacity.value = approach(u.uOpacity.value, view(t) === 'baseline' ? 0.85 : 0, dt);
          u.uTintMix.value = 0.9;
          u.uTint.value.setRGB(...COL.ghost);
        }}
      />
      {/* VGGT-Ω: moving points are flagged and only live for their frame */}
      <PointCloud
        cloud={clouds.people}
        size={0.06}
        fade={0.12}
        update={(u, t, dt) => {
          u.uTransient.value = 1;
          u.uOpacity.value = approach(u.uOpacity.value, view(t) === 'vggt' ? 1 : 0, dt);
        }}
      />
      <RevealLines lines={frusta} update={(m, t) => { m.uniforms.uOpacity.value = windowed(t, 19.5, 25, 0.6); }} />

      <SceneLabel position={[0, 0, 0]} track={(t, o) => { const s = spotAt(t); o[0] = s.x; o[1] = 1.3; o[2] = s.z; }} show={(t) => windowed(t, 0.6, 5.4, 0.4)}>Spot · cameras only</SceneLabel>
      <SceneLabel position={[ghostLabel.x, 0.4, ghostLabel.z]} tone="coral" show={(t, v) => (v === 'baseline' ? windowed(t, 7.4, 32, 0.4) : 0)}>Ghost cells: passers-by mapped as walls</SceneLabel>
      <SceneLabel position={[0, 0, 0]} tone="coral" track={(t, o) => { const s = spotAt(t); o[0] = s.x; o[1] = 1.3; o[2] = s.z; }} show={(t, v) => (v === 'baseline' && planner.current.blocked ? windowed(t, 7.8, 32, 0.4) : 0)}>Planner: no free path</SceneLabel>
      <SceneLabel position={[0, 0, 0]} tone="green" track={(t, o) => { const p = walkerAt(nearWalker, t, spotAt(t)); o[0] = p.x; o[1] = 2.1; o[2] = p.z; }} show={(t, v) => (v === 'vggt' ? windowed(t, 13.8, 18.8, 0.4) : 0)}>Moving: flagged, not mapped</SceneLabel>
      <SceneLabel position={[PILLARS[3].x, 3.9, PILLARS[3].z]} tone="blue" show={(t, v) => (v === 'vggt' ? windowed(t, 14.2, 18.8, 0.4) : 0)}>Structure: mapped</SceneLabel>
      <SceneLabel position={[JUNCTION.x, 1.45, JUNCTION.z]} tone="violet" show={(t) => windowed(t, 19.6, 24.4, 0.4)}>Turning in place · little parallax</SceneLabel>
      <SceneLabel position={[GOAL.x, 0.6, GOAL.z]} tone="green" show={(t, v) => (v === 'vggt' ? windowed(t, 24.6, 32, 0.4) : 0)}>Goal</SceneLabel>
    </group>
  );
}
