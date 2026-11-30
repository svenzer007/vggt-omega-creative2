import type { Mat3, Vec3 } from '../geometry';
import { intrinsicsFromMatrix, makeCameras, quaternion, renderFrame, H as PH, W as PW } from '../geometry';
import type { Manifest, Sample, SampleFrame } from './types';

/** Where the real VGGT-Ω sample lives. Drop the exported folder here and the page picks it up. */
export const SAMPLE_DIR = `${import.meta.env.BASE_URL}samples/vggt-omega/`;

function finish(name: string, placeholder: boolean, source: string, width: number, height: number, frames: SampleFrame[]): Sample {
  const confAll: number[] = [];
  const depthAll: number[] = [];
  for (const f of frames) {
    for (let i = 0; i < f.conf.length; i += 7) {
      if (Number.isFinite(f.conf[i])) confAll.push(f.conf[i]);
      const d = f.depth[i];
      if (Number.isFinite(d) && d > 0) depthAll.push(d);
    }
  }
  const confSorted = Float32Array.from(confAll).sort();
  depthAll.sort((a, b) => a - b);
  const q = (p: number) => depthAll[Math.min(depthAll.length - 1, Math.floor(p * depthAll.length))] ?? 1;
  return { name, placeholder, source, width, height, frames, confSorted, depthRange: [q(0.02), q(0.98)] };
}

/** Percentile (0–100) of a confidence value within the whole sample. */
export function confPercentile(sample: Sample, c: number): number {
  const a = sample.confSorted;
  let lo = 0; let hi = a.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < c) lo = m + 1; else hi = m; }
  return a.length ? (lo / a.length) * 100 : 0;
}

/** Confidence value at a given percentile (0–100). */
export function confAtPercentile(sample: Sample, p: number): number {
  const a = sample.confSorted;
  if (!a.length || p <= 0) return -Infinity;
  return a[Math.min(a.length - 1, Math.floor((p / 100) * a.length))];
}

/* ---------------- placeholder ---------------- */
export function makePlaceholderSample(): Sample {
  const frames = makeCameras().map((cam, index) => {
    const fr = renderFrame(cam);
    const [w, x, y, z] = quaternion(cam.R);
    return {
      index,
      label: index === 0 ? 'Frame 0 (reference)' : `Frame ${index}`,
      rgb: fr.rgb,
      depth: fr.depth,
      conf: fr.conf,
      R: cam.R,
      t: cam.t,
      K: cam.K,
      poseEnc: [...cam.t, x, y, z, w, cam.K.fovY, cam.K.fovX],
    } satisfies SampleFrame;
  });
  return finish('Synthetic room', true, 'A small room drawn in your browser, so the true depth of every pixel is known. It uses exactly the same file format as a real VGGT-Ω output, so the maths below is identical; only the confidence values are simulated rather than predicted.', PW, PH, frames);
}

/* ---------------- real sample ---------------- */
async function fetchFloat32(url: string, expected: number): Promise<Float32Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  const arr = new Float32Array(await res.arrayBuffer());
  if (arr.length !== expected) throw new Error(`${url}: expected ${expected} float32 values, got ${arr.length}`);
  return arr;
}

async function fetchRGBA(url: string, width: number, height: number): Promise<Uint8ClampedArray> {
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  ctx.drawImage(img, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height).data;
}

export async function loadSample(dir = SAMPLE_DIR): Promise<Sample> {
  const res = await fetch(`${dir}manifest.json`);
  if (!res.ok) throw new Error(`manifest.json: HTTP ${res.status}`);
  const type = res.headers.get('content-type') ?? '';
  if (!type.includes('json')) throw new Error('manifest.json not found');
  const m = (await res.json()) as Manifest;
  const { width, height } = m;
  const n = width * height;
  const frames = await Promise.all(m.frames.map(async (f, index): Promise<SampleFrame> => {
    const [rgb, depth, conf, points] = await Promise.all([
      fetchRGBA(dir + f.image, width, height),
      fetchFloat32(dir + f.depth, n),
      fetchFloat32(dir + f.conf, n),
      f.points ? fetchFloat32(dir + f.points, n * 3) : Promise.resolve(undefined),
    ]);
    const E = f.extrinsic;
    const R: Mat3 = [[E[0][0], E[0][1], E[0][2]], [E[1][0], E[1][1], E[1][2]], [E[2][0], E[2][1], E[2][2]]];
    const t: Vec3 = [E[0][3], E[1][3], E[2][3]];
    return {
      index, label: f.label ?? (index === 0 ? 'Frame 0 (reference)' : `Frame ${index}`),
      rgb, depth, conf, points, R, t, K: intrinsicsFromMatrix(f.intrinsic, width, height), poseEnc: f.pose_enc,
    };
  }));
  return finish(m.name, Boolean(m.placeholder), m.source ?? 'VGGT-Ω output', width, height, frames);
}
