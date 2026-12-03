import { Matrix4, Quaternion, Vector3 } from 'three';

/**
 * Precomputed VGGT-Ω scenes for the 3D Reconstruction Lab. Each folder under
 * public/lab/<id>/ is written by scripts/lab/build_lab_scene.py.
 */
export interface LabSceneInfo {
  id: string;
  title: string;
  blurb: string;
  /** Short observations about this capture, shown next to the viewer. */
  notes: string[];
}

export const LAB_SCENES: readonly LabSceneInfo[] = [
  {
    id: 'place-1',
    title: 'Home office',
    blurb: 'A slow turn around a small home office: desk, monitor, window blinds, and a lot of bare wall.',
    notes: [
      'Most of the motion is turning on the spot, so there is little parallax, yet the walls come out straight and square.',
      'Bare white walls give the model little texture to match: their confidence is visibly lower.',
      'The last seconds look down at the floor, which adds floorboards but few new walls.',
    ],
  },
  {
    id: 'place-2',
    title: 'Bedroom',
    blurb: 'A full turn in a bedroom with a bookshelf, wardrobe, bed, and a TV corner.',
    notes: [
      'The estimated field of view is about 64° wide, much narrower than the ≈98° of the other two clips: the model infers the lens from the pixels alone.',
      'Clothes, books, and shelves are richly textured and reconstruct densely.',
      'Several frames face plain wall; those regions sit at the bottom of the confidence scale.',
    ],
  },
  {
    id: 'place-3',
    title: 'Robotics lab',
    blurb: 'Walking through a lab with desks, robots, glass doors, and a whiteboard.',
    notes: [
      'This clip has the most texture and some real walking, so it is the most complete room of the three.',
      'Glass doors and windows reflect the room behind the camera, a classic failure case for depth.',
      'Around 18–22 s the camera looks down at the floor and the filmer’s legs; moving legs are part of the input.',
    ],
  },
];

export const sceneDir = (id: string): string => `${import.meta.env.BASE_URL}lab/${id}/`;

/* ------------------------------------------------------------------ scene.json */

export interface FrameMeta {
  t: number;
  image: string;
  depth: string;
  conf: string;
  /** Camera-to-world, column-major 4×4 in display space, three.js camera axes. */
  c2w: number[];
  fovY: number;
  fovX: number;
  /** fx, fy, cx, cy in model-input pixels. */
  K: [number, number, number, number];
  sharpness: number;
}

export interface SceneMeta {
  id: string;
  title: string;
  duration: number;
  video: string;
  poster: string;
  model: string;
  input: { width: number; height: number; frames: number; mode: string; sampling: string };
  runtime: { seconds: number; peakMemoryGB: number; gpu: string };
  points: { file: string; count: number; stride: number; mid: [number, number, number]; half: [number, number, number] };
  /** Scene-wide log-depth range that the 8-bit depth values span. */
  depthLog: [number, number];
  scale: number;
  frames: FrameMeta[];
}

export interface Camera {
  matrix: Matrix4;
  position: Vector3;
  quaternion: Quaternion;
  fovY: number;
  fovX: number;
}

export interface LoadedScene {
  meta: SceneMeta;
  base: string;
  /** The raw points.bin bytes: 12 bytes per point (see build_lab_scene.py). */
  buffer: ArrayBuffer;
  count: number;
  cameras: Camera[];
  /** Robust room extent from the confident points (the box can reach far through windows). */
  floorY: number;
  topY: number;
  /** Horizontal radius around the origin that holds most of the room. */
  radius: number;
}

export function camerasFrom(meta: SceneMeta): Camera[] {
  return meta.frames.map((f) => {
    const matrix = new Matrix4().fromArray(f.c2w);
    const position = new Vector3();
    const quaternion = new Quaternion();
    matrix.decompose(position, quaternion, new Vector3());
    return { matrix, position, quaternion, fovY: f.fovY, fovX: f.fovX };
  });
}

/** Depth stored as 8 bits of log-depth → depth in display units (the scene's arbitrary scale). */
export function decodeDepth(meta: SceneMeta, byte: number): number {
  const [lo, hi] = meta.depthLog;
  return Math.exp(lo + (byte / 255) * (hi - lo)) * meta.scale;
}

/**
 * Fetches bytes, reporting progress against `expectedBytes` (the decoded size from scene.json).
 * Content-Length can't size the buffer: hosts such as GitHub Pages gzip the file, so the header
 * gives the compressed size while the stream yields the larger decompressed bytes.
 */
export async function fetchBytes(url: string, expectedBytes: number, onProgress?: (k: number) => void): Promise<ArrayBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  if (!res.body || !onProgress) return res.arrayBuffer();
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    if (expectedBytes > 0) onProgress(Math.min(1, got / expectedBytes));
  }
  const out = new Uint8Array(got);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out.buffer;
}

export async function loadScene(id: string, onProgress?: (k: number) => void): Promise<LoadedScene> {
  const base = sceneDir(id);
  const res = await fetch(`${base}scene.json`);
  if (!res.ok) throw new Error(`scene.json: HTTP ${res.status}`);
  const meta = (await res.json()) as SceneMeta;
  const buffer = await fetchBytes(base + meta.points.file, meta.points.count * meta.points.stride, onProgress);
  const count = Math.floor(buffer.byteLength / meta.points.stride);
  const cameras = camerasFrom(meta);
  return { meta, base, buffer, count, cameras, ...roomExtent(meta, buffer, count) };
}

const quantile = (sorted: readonly number[], q: number, fallback: number) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] : fallback);

/**
 * Floor, top and horizontal radius of the room from the confident points (every 9th one):
 * low and high percentiles, so the stray points seen through a window don't count.
 */
export function roomExtent(meta: SceneMeta, buffer: ArrayBuffer, count: number): { floorY: number; topY: number; radius: number } {
  const ints = new Int16Array(buffer, 0, count * 6);
  const bytes = new Uint8Array(buffer);
  const { mid, half } = meta.points;
  const ys: number[] = [];
  const rs: number[] = [];
  for (let i = 0; i < count; i += 9) {
    if (bytes[i * 12 + 9] < 128) continue;
    const x = (ints[i * 6] / 32767) * half[0] + mid[0];
    const z = (ints[i * 6 + 2] / 32767) * half[2] + mid[2];
    ys.push((ints[i * 6 + 1] / 32767) * half[1] + mid[1]);
    rs.push(Math.hypot(x, z));
  }
  ys.sort((a, b) => a - b);
  rs.sort((a, b) => a - b);
  return { floorY: quantile(ys, 0.015, -2), topY: quantile(ys, 0.985, 2), radius: quantile(rs, 0.95, 4) };
}
