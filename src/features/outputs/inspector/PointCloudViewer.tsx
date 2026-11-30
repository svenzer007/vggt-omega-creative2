import { Line, OrbitControls } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type { Mesh } from 'three';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Vector3 } from 'three';
import type { Vec3 } from '../geometry';
import { cameraCenter, unproject } from '../geometry';
import type { Sample } from '../data/types';
import type { ColorMode } from './colors';
import { FRAME_COLORS, pixelColor, validDepth } from './colors';

const MAX_POINTS = 220_000;

/** OpenCV (x right, y down, z forward) → three.js display (x right, y up, z toward viewer). */
const toDisplay = (X: Vec3) => new Vector3(X[0], -X[1], -X[2]);

interface Props {
  sample: Sample;
  mode: ColorMode;
  threshold: number; // hide points with confidence below this value
  frameIdx: number;
  selected: { frame: number; Xw: Vec3 } | null;
}

interface Cloud { pos: Float32Array; col: Float32Array; conf: Float32Array; center: Vector3; radius: number }

function buildCloud(sample: Sample, mode: ColorMode): Cloud {
  const { width: W, height: H, frames } = sample;
  const stride = Math.max(1, Math.ceil(Math.sqrt((W * H * frames.length) / MAX_POINTS)));
  const pos: number[] = []; const col: number[] = []; const conf: number[] = [];
  for (const f of frames) {
    for (let v = 0; v < H; v += stride) for (let u = 0; u < W; u += stride) {
      const i = v * W + u;
      const d = f.depth[i];
      if (!validDepth(d)) continue;
      const { Xw } = unproject({ name: '', R: f.R, t: f.t, K: f.K }, u, v, d);
      pos.push(Xw[0], -Xw[1], -Xw[2]);
      const c = pixelColor(sample, f, i, mode);
      col.push(c[0] / 255, c[1] / 255, c[2] / 255);
      conf.push(f.conf[i]);
    }
  }
  const n = pos.length / 3;
  const center = new Vector3();
  for (let k = 0; k < n; k += 1) center.add(new Vector3(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]));
  center.divideScalar(Math.max(1, n));
  const dists: number[] = [];
  for (let k = 0; k < n; k += 13) dists.push(center.distanceTo(new Vector3(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2])));
  dists.sort((a, b) => a - b);
  const radius = dists[Math.floor(dists.length * 0.9)] ?? 1;
  return { pos: Float32Array.from(pos), col: Float32Array.from(col), conf: Float32Array.from(conf), center, radius };
}

function Points({ cloud, threshold, size }: { cloud: Cloud; threshold: number; size: number }) {
  const geometry = useMemo(() => {
    const n = cloud.conf.length;
    let keep = 0;
    for (let k = 0; k < n; k += 1) if (cloud.conf[k] >= threshold) keep += 1;
    const p = new Float32Array(keep * 3); const c = new Float32Array(keep * 3);
    let j = 0;
    for (let k = 0; k < n; k += 1) {
      if (cloud.conf[k] < threshold) continue;
      p.set(cloud.pos.subarray(k * 3, k * 3 + 3), j * 3);
      c.set(cloud.col.subarray(k * 3, k * 3 + 3), j * 3);
      j += 1;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(p, 3));
    g.setAttribute('color', new BufferAttribute(c, 3));
    return g;
  }, [cloud, threshold]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <points geometry={geometry}>
      <pointsMaterial vertexColors size={size} sizeAttenuation transparent opacity={0.95} depthWrite />
    </points>
  );
}

function Frustums({ sample, frameIdx, scale }: { sample: Sample; frameIdx: number; scale: number }) {
  const { width: W, height: H } = sample;
  return (
    <>
      {sample.frames.map((f, j) => {
        const cam = { name: '', R: f.R, t: f.t, K: f.K };
        const C = toDisplay(cameraCenter(cam));
        const cs = [[0, 0], [W, 0], [W, H], [0, H]].map(([u, v]) => toDisplay(unproject(cam, u, v, scale).Xw));
        const up = toDisplay(unproject(cam, W / 2, -H * 0.35, scale).Xw);
        const pts = [C, cs[0], C, cs[1], C, cs[2], C, cs[3], cs[0], cs[1], cs[1], cs[2], cs[2], cs[3], cs[3], cs[0], cs[0], up, up, cs[1]];
        const isSel = j === frameIdx;
        return <Line key={f.label} points={pts} segments color={FRAME_COLORS[j % FRAME_COLORS.length]} lineWidth={isSel ? 2.6 : 1.3} transparent opacity={isSel ? 1 : 0.75} />;
      })}
    </>
  );
}

function Glow({ at, size }: { at: Vector3; size: number }) {
  const halo = useRef<Mesh>(null);
  useFrame(({ clock }) => {
    const s = 1 + 0.35 * Math.sin(clock.elapsedTime * 4);
    halo.current?.scale.setScalar(s);
  });
  return (
    <group position={at}>
      <mesh><sphereGeometry args={[size, 20, 20]} /><meshBasicMaterial color="#ffffff" /></mesh>
      <mesh ref={halo}><sphereGeometry args={[size * 2.6, 24, 24]} /><meshBasicMaterial color="#ff8270" transparent opacity={0.45} blending={AdditiveBlending} depthWrite={false} /></mesh>
      <mesh><sphereGeometry args={[size * 5, 24, 24]} /><meshBasicMaterial color="#ff8270" transparent opacity={0.12} blending={AdditiveBlending} depthWrite={false} /></mesh>
    </group>
  );
}

export default function PointCloudViewer({ sample, mode, threshold, frameIdx, selected }: Props) {
  const cloud = useMemo(() => buildCloud(sample, mode), [sample, mode]);
  const r = cloud.radius;
  const camPos: [number, number, number] = [r * 0.75, r * 0.85, r * 1.1];
  const selCam = selected ? sample.frames[selected.frame] : null;
  const rayFrom = selCam ? toDisplay(cameraCenter({ name: '', R: selCam.R, t: selCam.t, K: selCam.K })) : null;
  const rayTo = selected ? toDisplay(selected.Xw) : null;
  return (
    <Canvas camera={{ position: camPos, fov: 50, near: r * 0.005, far: r * 40 }} dpr={[1, 2]} gl={{ antialias: true }}>
      <color attach="background" args={['#080c17']} />
      <Points cloud={cloud} threshold={threshold} size={r * 0.011} />
      <Frustums sample={sample} frameIdx={frameIdx} scale={r * 0.13} />
      {rayFrom && rayTo && (
        <>
          <Line points={[rayFrom, rayTo]} color="#ff8270" lineWidth={3} />
          <Line points={[rayTo, rayTo.clone().add(rayTo.clone().sub(rayFrom).multiplyScalar(0.25))]} color="#ff8270" lineWidth={1} dashed dashSize={r * 0.02} gapSize={r * 0.015} transparent opacity={0.5} />
          <Glow at={rayTo} size={r * 0.012} />
        </>
      )}
      <gridHelper args={[r * 6, 24, '#1f2a46', '#141c30']} position={[cloud.center.x, cloud.center.y - r * 0.9, cloud.center.z]} />
      <OrbitControls makeDefault target={cloud.center} enableDamping dampingFactor={0.12} />
    </Canvas>
  );
}
