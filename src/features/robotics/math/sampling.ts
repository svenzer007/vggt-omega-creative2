/**
 * Surface samplers that turn simple shapes into point clouds. They stand in for the depth
 * and point maps VGGT-Ω would predict: the page never runs the model, it draws what its
 * outputs would look like for a known synthetic scene.
 */
import { gaussian } from './timing';

export interface P3 { x: number; y: number; z: number }
export type RGB = readonly [number, number, number];
type Rand = () => number;

export const add = (a: P3, b: P3): P3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
export const scale = (a: P3, k: number): P3 => ({ x: a.x * k, y: a.y * k, z: a.z * k });

/** Points on a box surface centred at `c` with full sizes (sx, sy, sz), area-weighted. */
export function boxSurface(rand: Rand, n: number, c: P3, sx: number, sy: number, sz: number, skipBottom = false): P3[] {
  const faces = [
    { area: sx * sz, f: (u: number, v: number) => ({ x: u * sx, y: sy / 2, z: v * sz }) },
    { area: skipBottom ? 0 : sx * sz, f: (u: number, v: number) => ({ x: u * sx, y: -sy / 2, z: v * sz }) },
    { area: sy * sz, f: (u: number, v: number) => ({ x: sx / 2, y: u * sy, z: v * sz }) },
    { area: sy * sz, f: (u: number, v: number) => ({ x: -sx / 2, y: u * sy, z: v * sz }) },
    { area: sx * sy, f: (u: number, v: number) => ({ x: u * sx, y: v * sy, z: sz / 2 }) },
    { area: sx * sy, f: (u: number, v: number) => ({ x: u * sx, y: v * sy, z: -sz / 2 }) },
  ];
  const total = faces.reduce((s, f) => s + f.area, 0);
  const out: P3[] = [];
  for (let i = 0; i < n; i++) {
    let pick = rand() * total;
    let face = faces[0];
    for (const f of faces) { if (pick < f.area) { face = f; break; } pick -= f.area; }
    out.push(add(c, face.f(rand() - 0.5, rand() - 0.5)));
  }
  return out;
}

/**
 * Points on a surface of revolution about the y axis. `profile` lists [radius, height]
 * pairs from bottom to top; segments are sampled in proportion to their area.
 */
export function revolution(rand: Rand, n: number, c: P3, profile: readonly (readonly [number, number])[], arc = [0, Math.PI * 2]): P3[] {
  const segs = profile.slice(1).map((p, i) => {
    const a = profile[i];
    const len = Math.hypot(p[0] - a[0], p[1] - a[1]);
    return { a, b: p, area: len * (a[0] + p[0]) * 0.5 };
  });
  const total = segs.reduce((s, x) => s + x.area, 0) || 1;
  const out: P3[] = [];
  for (let i = 0; i < n; i++) {
    let pick = rand() * total;
    let seg = segs[0];
    for (const s of segs) { if (pick < s.area) { seg = s; break; } pick -= s.area; }
    const k = rand();
    const r = seg.a[0] + (seg.b[0] - seg.a[0]) * k;
    const y = seg.a[1] + (seg.b[1] - seg.a[1]) * k;
    const th = arc[0] + rand() * (arc[1] - arc[0]);
    out.push({ x: c.x + r * Math.cos(th), y: c.y + y, z: c.z + r * Math.sin(th) });
  }
  return out;
}

/** Points on a horizontal rectangle (sx by sz) at height c.y. */
export function plane(rand: Rand, n: number, c: P3, sx: number, sz: number): P3[] {
  return Array.from({ length: n }, () => ({ x: c.x + (rand() - 0.5) * sx, y: c.y, z: c.z + (rand() - 0.5) * sz }));
}

/** Points on a capsule (cylinder with round ends) from a to b. */
export function capsule(rand: Rand, n: number, a: P3, b: P3, r: number): P3[] {
  const d = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z };
  const len = Math.hypot(d.x, d.y, d.z) || 1e-6;
  const u = scale(d, 1 / len);
  // Two unit vectors perpendicular to the axis.
  const ref = Math.abs(u.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
  const v1 = normalize(cross(u, ref));
  const v2 = cross(u, v1);
  const out: P3[] = [];
  for (let i = 0; i < n; i++) {
    const th = rand() * Math.PI * 2;
    const ring = add(scale(v1, Math.cos(th) * r), scale(v2, Math.sin(th) * r));
    const t = rand() * (len + 2 * r) - r;
    if (t < 0 || t > len) {
      // Hemispherical caps.
      const s = sphereDir(rand);
      const end = t < 0 ? a : b;
      const sign = t < 0 ? -1 : 1;
      const dot = s.x * u.x + s.y * u.y + s.z * u.z;
      const flip = dot * sign < 0 ? -1 : 1;
      out.push(add(end, scale(s, r * flip)));
    } else {
      out.push(add(add(a, scale(u, t)), ring));
    }
  }
  return out;
}

export function sphere(rand: Rand, n: number, c: P3, r: number): P3[] {
  return Array.from({ length: n }, () => add(c, scale(sphereDir(rand), r)));
}

export function sphereDir(rand: Rand): P3 {
  const z = rand() * 2 - 1;
  const th = rand() * Math.PI * 2;
  const s = Math.sqrt(1 - z * z);
  return { x: s * Math.cos(th), y: z, z: s * Math.sin(th) };
}

export function cross(a: P3, b: P3): P3 {
  return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
}

export function normalize(a: P3): P3 {
  const l = Math.hypot(a.x, a.y, a.z) || 1;
  return scale(a, 1 / l);
}

/** Adds isotropic Gaussian noise (sensor-like jitter) to every point. */
export function jitter(rand: Rand, pts: P3[], sigma: number): P3[] {
  return pts.map((p) => ({ x: p.x + gaussian(rand) * sigma, y: p.y + gaussian(rand) * sigma, z: p.z + gaussian(rand) * sigma }));
}

/** Slight per-point brightness variation so clouds read as surfaces, not flat paint. */
export function vary(rand: Rand, c: RGB, amount = 0.12): RGB {
  const k = 1 + (rand() - 0.5) * 2 * amount;
  return [c[0] * k, c[1] * k, c[2] * k];
}

/**
 * Accumulates points with their colour, the time they appear (`reveal`) and how long
 * they stay when transient (`life`). `PointCloud` turns this into a GPU buffer.
 */
export class CloudBuilder {
  readonly positions: number[] = [];
  readonly colors: number[] = [];
  readonly reveal: number[] = [];
  readonly life: number[] = [];

  add(p: P3, color: RGB, reveal = 0, life = 1e6): this {
    this.positions.push(p.x, p.y, p.z);
    this.colors.push(color[0], color[1], color[2]);
    this.reveal.push(reveal);
    this.life.push(life);
    return this;
  }

  addAll(points: P3[], color: RGB | ((p: P3, i: number) => RGB), reveal: number | ((p: P3, i: number) => number) = 0, life = 1e6): this {
    points.forEach((p, i) => this.add(p, typeof color === 'function' ? color(p, i) : color, typeof reveal === 'function' ? reveal(p, i) : reveal, life));
    return this;
  }

  get count(): number { return this.reveal.length; }
}

/** Hex colour (0xRRGGBB) to linear-ish 0..1 RGB used by the point shader. */
export function hex(h: number): RGB {
  return [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
}
