/*
 * Geometry for the "Understanding the Outputs" inspector.
 *
 * A small synthetic room is ray-cast in the browser from three cameras, so every pixel has an
 * exact depth and 3D point. The scene stands in for real VGGT-Ω outputs: it uses the same output
 * format (per-frame camera = quaternion + translation + 2 FoV angles; per-pixel depth + confidence),
 * so the maths of unprojection and reprojection is identical.
 *
 * Conventions (the paper does not state them; we follow VGGT / OpenCV):
 *  - camera axes: x right, y down, z forward
 *  - extrinsics are world-to-camera: X_cam = R · X_world + t
 *  - the world frame is the reference camera (camera 1), as in the paper
 *  - depth is z-depth along the optical axis
 */

export type Vec3 = [number, number, number];
export type Mat3 = [Vec3, Vec3, Vec3]; // row-major

export const W = 320;
export const H = 200;
export const FOV_X_DEG = 70;

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);
export const normalize = (a: Vec3): Vec3 => scale(a, 1 / (norm(a) || 1));
export const matVec = (m: Mat3, v: Vec3): Vec3 => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
export const transpose = (m: Mat3): Mat3 => [[m[0][0], m[1][0], m[2][0]], [m[0][1], m[1][1], m[2][1]], [m[0][2], m[1][2], m[2][2]]];

export interface Intrinsics { fx: number; fy: number; cx: number; cy: number; fovX: number; fovY: number }

export function intrinsicsFromFov(fovXDeg: number, width = W, height = H): Intrinsics {
  const fovX = (fovXDeg * Math.PI) / 180;
  const fx = width / 2 / Math.tan(fovX / 2);
  const fy = fx; // square pixels
  const fovY = 2 * Math.atan(height / 2 / fy);
  return { fx, fy, cx: width / 2, cy: height / 2, fovX, fovY };
}

export interface Camera {
  name: string;
  R: Mat3; // world → camera rotation
  t: Vec3; // world → camera translation
  K: Intrinsics;
}

/** Builds a camera at `center` looking at `target`, with world +y as "down". */
export function lookAt(name: string, center: Vec3, target: Vec3, K: Intrinsics): Camera {
  const z = normalize(sub(target, center));
  const x = normalize(cross([0, 1, 0], z));
  const y = cross(z, x);
  const R: Mat3 = [x, y, z];
  const t = scale(matVec(R, center), -1);
  return { name, R, t, K };
}

export const cameraCenter = (c: Camera): Vec3 => scale(matVec(transpose(c.R), c.t), -1);
export const viewingDirection = (c: Camera): Vec3 => matVec(transpose(c.R), [0, 0, 1]);

/** Rotation matrix → unit quaternion (w, x, y, z). */
export function quaternion(R: Mat3): [number, number, number, number] {
  const tr = R[0][0] + R[1][1] + R[2][2];
  let w: number; let x: number; let y: number; let z: number;
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2;
    w = s / 4; x = (R[2][1] - R[1][2]) / s; y = (R[0][2] - R[2][0]) / s; z = (R[1][0] - R[0][1]) / s;
  } else if (R[0][0] > R[1][1] && R[0][0] > R[2][2]) {
    const s = Math.sqrt(1 + R[0][0] - R[1][1] - R[2][2]) * 2;
    w = (R[2][1] - R[1][2]) / s; x = s / 4; y = (R[0][1] + R[1][0]) / s; z = (R[0][2] + R[2][0]) / s;
  } else if (R[1][1] > R[2][2]) {
    const s = Math.sqrt(1 + R[1][1] - R[0][0] - R[2][2]) * 2;
    w = (R[0][2] - R[2][0]) / s; x = (R[0][1] + R[1][0]) / s; y = s / 4; z = (R[1][2] + R[2][1]) / s;
  } else {
    const s = Math.sqrt(1 + R[2][2] - R[0][0] - R[1][1]) * 2;
    w = (R[1][0] - R[0][1]) / s; x = (R[0][2] + R[2][0]) / s; y = (R[1][2] + R[2][1]) / s; z = s / 4;
  }
  return [w, x, y, z];
}

/** K⁻¹ [u, v, 1]ᵀ — the viewing ray in camera coordinates, scaled so its z-component is 1. */
export function pixelRay(K: Intrinsics, u: number, v: number): Vec3 {
  return [(u - K.cx) / K.fx, (v - K.cy) / K.fy, 1];
}

/** Unprojection: pixel + depth → camera point → world point. */
export function unproject(cam: Camera, u: number, v: number, depth: number) {
  const ray = pixelRay(cam.K, u, v);
  const Xc = scale(ray, depth);
  const Xw = matVec(transpose(cam.R), sub(Xc, cam.t));
  return { ray, Xc, Xw };
}

/** Projection: world point → camera point → pixel. */
export function project(cam: Camera, Xw: Vec3) {
  const Xc = add(matVec(cam.R, Xw), cam.t);
  const u = cam.K.fx * (Xc[0] / Xc[2]) + cam.K.cx;
  const v = cam.K.fy * (Xc[1] / Xc[2]) + cam.K.cy;
  return { Xc, u, v, inFront: Xc[2] > 1e-6 };
}

/* ---------------- the synthetic room ---------------- */
interface Hit { s: number; n: Vec3; color: Vec3; id: number }

const FLOOR_Y = 1.2;
const WALL_TOP = -2.2;
const ROOM_X = 3.6;
const BACK_Z = 7.5;
const SPHERE = { c: [1.35, 0.6, 3.7] as Vec3, r: 0.6 };
const BOXES: { min: Vec3; max: Vec3; color: Vec3; id: number }[] = [
  { min: [-1.7, 0.15, 3.4], max: [-0.6, FLOOR_Y, 4.5], color: [0.98, 0.52, 0.44], id: 5 },
  { min: [2.2, -1.1, 5.3], max: [2.7, FLOOR_Y, 5.8], color: [0.62, 0.56, 1.0], id: 6 },
];

function hitPlane(o: Vec3, d: Vec3, axis: 0 | 1 | 2, value: number): number {
  if (Math.abs(d[axis]) < 1e-9) return Infinity;
  const s = (value - o[axis]) / d[axis];
  return s > 1e-4 ? s : Infinity;
}

function hitBox(o: Vec3, d: Vec3, min: Vec3, max: Vec3): { s: number; n: Vec3 } | null {
  let tmin = -Infinity; let tmax = Infinity; let nAxis = 0; let nSign = 1;
  for (let a = 0; a < 3; a += 1) {
    if (Math.abs(d[a]) < 1e-9) { if (o[a] < min[a] || o[a] > max[a]) return null; continue; }
    let t1 = (min[a] - o[a]) / d[a]; let t2 = (max[a] - o[a]) / d[a];
    let sign = -1;
    if (t1 > t2) { [t1, t2] = [t2, t1]; sign = 1; }
    if (t1 > tmin) { tmin = t1; nAxis = a; nSign = sign; }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  if (tmin < 1e-4) return null;
  const n: Vec3 = [0, 0, 0]; n[nAxis] = nSign;
  return { s: tmin, n };
}

/** Ray-casts the scene. `d` is in world coordinates with its camera-z component = 1, so s = z-depth. */
function trace(o: Vec3, d: Vec3): Hit | null {
  let best: Hit | null = null;
  const consider = (h: Hit) => { if (!best || h.s < best.s) best = h; };

  const sf = hitPlane(o, d, 1, FLOOR_Y);
  if (sf < Infinity) {
    const p = add(o, scale(d, sf));
    if (Math.abs(p[0]) <= ROOM_X && p[2] <= BACK_Z) {
      const checker = (Math.floor(p[0] * 1.5) + Math.floor(p[2] * 1.5)) & 1;
      consider({ s: sf, n: [0, -1, 0], color: checker ? [0.36, 0.42, 0.58] : [0.25, 0.3, 0.44], id: 1 });
    }
  }
  const sb = hitPlane(o, d, 2, BACK_Z);
  if (sb < Infinity) {
    const p = add(o, scale(d, sb));
    if (Math.abs(p[0]) <= ROOM_X && p[1] >= WALL_TOP && p[1] <= FLOOR_Y) {
      const stripe = Math.floor((p[0] + 10) * 1.2) & 1;
      consider({ s: sb, n: [0, 0, -1], color: stripe ? [0.33, 0.62, 0.78] : [0.29, 0.56, 0.72], id: 2 });
    }
  }
  for (const [side, id] of [[-ROOM_X, 3], [ROOM_X, 4]] as const) {
    const sw = hitPlane(o, d, 0, side);
    if (sw < Infinity) {
      const p = add(o, scale(d, sw));
      if (p[1] >= WALL_TOP && p[1] <= FLOOR_Y && p[2] <= BACK_Z && p[2] >= -2) {
        consider({ s: sw, n: [side < 0 ? 1 : -1, 0, 0], color: id === 3 ? [0.4, 0.75, 0.66] : [0.52, 0.47, 0.7], id });
      }
    }
  }
  // sphere
  const oc = sub(o, SPHERE.c);
  const a = dot(d, d); const b = 2 * dot(oc, d); const c = dot(oc, oc) - SPHERE.r * SPHERE.r;
  const disc = b * b - 4 * a * c;
  if (disc >= 0) {
    const s = (-b - Math.sqrt(disc)) / (2 * a);
    if (s > 1e-4) {
      const p = add(o, scale(d, s));
      consider({ s, n: normalize(sub(p, SPHERE.c)), color: [0.51, 0.85, 1.0], id: 7 });
    }
  }
  for (const bx of BOXES) {
    const h = hitBox(o, d, bx.min, bx.max);
    if (h) consider({ s: h.s, n: h.n, color: bx.color, id: bx.id });
  }
  return best;
}

export const SURFACE_NAMES: Record<number, string> = {
  1: 'floor', 2: 'back wall', 3: 'left wall', 4: 'right wall', 5: 'coral box', 6: 'violet pillar', 7: 'blue sphere',
};

export interface Frame {
  cam: Camera;
  depth: Float32Array; // NaN = no surface (sky)
  conf: Float32Array; // 0..1, illustrative
  rgb: Uint8ClampedArray; // RGBA
  surface: Uint8Array;
}

const LIGHT = normalize([-0.4, -1, -0.35]);

export function renderFrame(cam: Camera): Frame {
  const depth = new Float32Array(W * H);
  const conf = new Float32Array(W * H);
  const rgb = new Uint8ClampedArray(W * H * 4);
  const surface = new Uint8Array(W * H);
  const C = cameraCenter(cam);
  const Rt = transpose(cam.R);
  const normals: Vec3[] = new Array(W * H);
  for (let v = 0; v < H; v += 1) {
    for (let u = 0; u < W; u += 1) {
      const i = v * W + u;
      const d = matVec(Rt, pixelRay(cam.K, u, v));
      const hit = trace(C, d);
      if (!hit) {
        depth[i] = NaN;
        const g = 0.06 + 0.05 * (1 - v / H);
        rgb.set([g * 255, (g + 0.02) * 255, (g + 0.07) * 255, 255], i * 4);
        normals[i] = [0, 0, 0];
        continue;
      }
      depth[i] = hit.s;
      surface[i] = hit.id;
      normals[i] = hit.n;
      const lambert = Math.max(0, dot(hit.n, scale(LIGHT, -1)));
      const fog = Math.exp(-hit.s * 0.05);
      const shade = (0.38 + 0.62 * lambert) * (0.55 + 0.45 * fog);
      rgb.set([hit.color[0] * shade * 255, hit.color[1] * shade * 255, hit.color[2] * shade * 255, 255], i * 4);
    }
  }
  // Illustrative confidence: lower at depth discontinuities, at grazing angles and far away; zero for sky.
  for (let v = 0; v < H; v += 1) {
    for (let u = 0; u < W; u += 1) {
      const i = v * W + u;
      const z = depth[i];
      if (Number.isNaN(z)) { conf[i] = 0; continue; }
      let edge = 0;
      for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) {
        const uu = u + du; const vv = v + dv;
        if (uu < 0 || vv < 0 || uu >= W || vv >= H) continue;
        const z2 = depth[vv * W + uu];
        edge = Math.max(edge, Number.isNaN(z2) ? 1 : Math.min(1, Math.abs(z2 - z) / z * 6));
      }
      const viewDir = normalize(matVec(Rt, pixelRay(cam.K, u, v)));
      const grazing = 1 - Math.abs(dot(viewDir, normals[i]));
      conf[i] = Math.max(0.04, Math.min(1, 1 - 0.75 * edge - 0.35 * grazing * grazing - 0.025 * z));
    }
  }
  return { cam, depth, conf, rgb, surface };
}

/** Intrinsics from a 3×3 matrix (as exported by the model's encoding_to_camera). */
export function intrinsicsFromMatrix(K: number[][], width: number, height: number): Intrinsics {
  const fx = K[0][0];
  const fy = K[1][1];
  return { fx, fy, cx: K[0][2], cy: K[1][2], fovX: 2 * Math.atan(width / 2 / fx), fovY: 2 * Math.atan(height / 2 / fy) };
}

/* Default cameras: world = camera 1 frame */
export function makeCameras(): Camera[] {
  const K = intrinsicsFromFov(FOV_X_DEG);
  const target: Vec3 = [0.2, 0.45, 4.6];
  return [
    lookAt('Camera 1 (reference)', [0, 0, 0], [0, 0, 1], K),
    lookAt('Camera 2', [1.7, -0.45, 0.7], target, K),
    lookAt('Camera 3', [-1.9, -0.7, 1.2], target, K),
  ];
}

/** Colour maps: turbo-like for depth, viridis-like for confidence. */
const ramp = (stops: Vec3[], x: number): Vec3 => {
  const t = Math.min(0.9999, Math.max(0, x)) * (stops.length - 1);
  const i = Math.floor(t); const f = t - i;
  return [0, 1, 2].map((k) => stops[i][k] + (stops[i + 1][k] - stops[i][k]) * f) as Vec3;
};
export const DEPTH_STOPS: Vec3[] = [[255, 173, 122], [255, 130, 112], [159, 140, 255], [74, 194, 211], [27, 48, 92]];
export const CONF_STOPS: Vec3[] = [[40, 20, 60], [96, 60, 160], [66, 150, 200], [103, 226, 189], [240, 250, 200]];
export const DEPTH_RANGE: [number, number] = [0.5, 9];

export function colorize(frame: Frame, layer: 'rgb' | 'depth' | 'conf'): Uint8ClampedArray {
  if (layer === 'rgb') return frame.rgb;
  const out = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i += 1) {
    let c: Vec3;
    if (layer === 'depth') {
      const z = frame.depth[i];
      c = Number.isNaN(z) ? [10, 12, 20] : ramp(DEPTH_STOPS, (z - DEPTH_RANGE[0]) / (DEPTH_RANGE[1] - DEPTH_RANGE[0]));
    } else {
      c = ramp(CONF_STOPS, frame.conf[i]);
    }
    out.set([c[0], c[1], c[2], 255], i * 4);
  }
  return out;
}
