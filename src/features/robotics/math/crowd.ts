/**
 * The concourse for the crowd showcase: static layout, people walking back and forth,
 * Spot's scripted route, and the two maps (rigid vs motion-aware) a planner would see.
 * Everything is a deterministic function of time. Coordinates: x along the hall,
 * z across it (three.js ground plane), metres.
 */
import { OccupancyGrid, aStar, smoothPath, type Cell } from './grid';
import { clamp, easeInOut } from './timing';

export interface Circle { x: number; z: number; r: number }
export interface Rect { x: number; z: number; w: number; d: number }

export const HALL = { x0: -13, x1: 13, z0: -8, z1: 8 };
export const PILLARS: Circle[] = [-7.5, -2.5, 2.5, 7.5].flatMap((x) => [-3.8, 3.8].map((z) => ({ x, z, r: 0.38 })));
export const BENCHES: Rect[] = [{ x: -5, z: -2, w: 2, d: 0.5 }, { x: 5.2, z: 2.3, w: 2, d: 0.5 }];
export const KIOSK: Rect = { x: -0.1, z: -1.75, w: 1.2, d: 1 };
export const PLANTERS: Circle[] = [{ x: 4.9, z: -1.4, r: 0.55 }, { x: -9.8, z: -3, r: 0.5 }];

const START = { x: -11, z: 0.6 };
const PAUSE = { x: -4.8, z: 0.6 };
export const JUNCTION = { x: 2, z: 0.8 };
export const TURN = 1.05;
export const GOAL = { x: JUNCTION.x + 5.2 * Math.cos(TURN), z: JUNCTION.z - 5.2 * Math.sin(TURN) };

// ---------------------------------------------------------------- people

export interface Walker { a: { x: number; z: number }; b: { x: number; z: number }; speed: number; phase: number; colour: number }

const lane = (x: number, from: number, dir: 1 | -1, speed: number, colour: number): Walker => {
  // Ping-pong between z = -7.6 and 7.6, starting at `from` heading `dir`.
  const L = 15.2;
  const s0 = dir > 0 ? from + 7.6 : L + (7.6 - from);
  return { a: { x, z: -7.6 }, b: { x, z: 7.6 }, speed, phase: s0, colour };
};

export const WALKERS: Walker[] = [
  lane(-1.2, 0.3, 1, 1.32, 0x8e9bb8), lane(-1.25, -0.3, -1, 1.3, 0xc58f6d),
  lane(0.9, 0.4, 1, 1.28, 0x6f8fb0), lane(0.95, -0.4, -1, 1.34, 0xa9b4c9),
  lane(3.6, 0.2, 1, 1.3, 0xb07a8a), lane(3.65, -0.2, -1, 1.27, 0x7aa39a),
  lane(-6.4, -5, 1, 1.15, 0x9c8fc4), lane(6.6, 4, -1, 1.2, 0xc4a36b), lane(9.2, -2, 1, 1.1, 0x7d8aa6),
  { a: { x: -12, z: -5.8 }, b: { x: 12, z: -5.8 }, speed: 1.2, phase: 6, colour: 0xb58c7c },
  { a: { x: -12, z: 6.0 }, b: { x: 12, z: 6.0 }, speed: 1.25, phase: 30, colour: 0x8fa7c2 },
  { a: { x: -12, z: 3.0 }, b: { x: 12, z: 3.0 }, speed: 1.05, phase: 40, colour: 0xa39bb5 },
];

export interface WalkerState { x: number; z: number; heading: number; distance: number }

export function walkerAt(w: Walker, t: number, spot?: { x: number; z: number }): WalkerState {
  const dx = w.b.x - w.a.x; const dz = w.b.z - w.a.z;
  const L = Math.hypot(dx, dz);
  const ux = dx / L; const uz = dz / L;
  const s = (((w.speed * t + w.phase) % (2 * L)) + 2 * L) % (2 * L);
  const forward = s < L;
  const along = forward ? s : 2 * L - s;
  let x = w.a.x + ux * along;
  let z = w.a.z + uz * along;
  // Step aside for the robot so nobody walks through it.
  if (spot) {
    const rx = x - spot.x; const rz = z - spot.z;
    const d = Math.hypot(rx, rz) || 1e-6;
    const push = Math.max(0, 1.15 - d);
    x += (rx / d) * push; z += (rz / d) * push;
  }
  const heading = Math.atan2(-(forward ? uz : -uz), forward ? ux : -ux);
  return { x, z, heading, distance: w.speed * t + w.phase };
}

// ---------------------------------------------------------------- Spot's scripted route

export interface SpotState { x: number; z: number; yaw: number; speed: number; cycle: number; stride: number; step: number }

/** Trapezoid-ish distance profile: smooth start and stop over `ramp` seconds. */
function travel(t: number, t0: number, t1: number): number {
  const k = clamp((t - t0) / (t1 - t0));
  const r = 0.16;
  if (k < r) return (0.5 * k * k) / r / (1 - r);
  if (k > 1 - r) return 1 - (0.5 * (1 - k) * (1 - k)) / r / (1 - r);
  return (k - r / 2) / (1 - r);
}

const LEG2_YAW = Math.atan2(-(JUNCTION.z - PAUSE.z), JUNCTION.x - PAUSE.x);
const lerp2 = (a: { x: number; z: number }, b: { x: number; z: number }, k: number) => ({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k });

function routePose(t: number): { x: number; z: number; yaw: number; turning: boolean } {
  if (t < 6.6) { const p = lerp2(START, PAUSE, travel(t, 0, 6.6)); return { ...p, yaw: 0, turning: false }; }
  if (t < 13.4) return { ...PAUSE, yaw: 0, turning: false };
  if (t < 19.2) { const p = lerp2(PAUSE, JUNCTION, travel(t, 13.4, 19.2)); return { ...p, yaw: LEG2_YAW, turning: false }; }
  if (t < 24.4) return { ...JUNCTION, yaw: LEG2_YAW + (TURN - LEG2_YAW) * easeInOut((t - 19.4) / 4.8), turning: t > 19.4 };
  if (t < 31) { const p = lerp2(JUNCTION, GOAL, travel(t, 24.4, 31)); return { ...p, yaw: TURN, turning: false }; }
  return { ...GOAL, yaw: TURN, turning: false };
}

export const SPOT_DURATION = 32;
const DT = 1 / 60;
let table: SpotState[] | null = null;

/** Integrates the gait phase along the route once, so poses can be sampled at any time. */
function spotTable(): SpotState[] {
  if (table) return table;
  const out: SpotState[] = [];
  let cycle = 0;
  let prev = routePose(0);
  const period = 0.6;
  for (let i = 0; i <= SPOT_DURATION / DT; i++) {
    const t = i * DT;
    const p = routePose(t);
    const speed = i ? Math.hypot(p.x - prev.x, p.z - prev.z) / DT : 0;
    const moving = speed > 0.04 || p.turning;
    const step = moving ? clamp(Math.max(speed / 0.6, p.turning ? 0.7 : 0)) : 0;
    if (moving) cycle += DT / period;
    out.push({ x: p.x, z: p.z, yaw: p.yaw, speed, cycle, stride: (speed * period) / 2, step });
    prev = p;
  }
  table = out;
  return out;
}

export function spotAt(t: number): SpotState {
  const tb = spotTable();
  const f = clamp(t, 0, SPOT_DURATION) / DT;
  const i = Math.min(tb.length - 2, Math.floor(f));
  const k = f - i;
  const a = tb[i]; const b = tb[i + 1];
  const mix = (u: number, v: number) => u + (v - u) * k;
  return { x: mix(a.x, b.x), z: mix(a.z, b.z), yaw: mix(a.yaw, b.yaw), speed: mix(a.speed, b.speed), cycle: mix(a.cycle, b.cycle), stride: mix(a.stride, b.stride), step: mix(a.step, b.step) };
}

// ---------------------------------------------------------------- maps and planning

export const CELL = 0.5;
export const GRID_W = Math.round((HALL.x1 - HALL.x0) / CELL);
export const GRID_H = Math.round((HALL.z1 - HALL.z0) / CELL);
const ROBOT_R = 0.45;
export const SENSE_RANGE = 14;

export const toCell = (x: number, z: number): Cell => ({ x: Math.floor((x - HALL.x0) / CELL), y: Math.floor((z - HALL.z0) / CELL) });
export const cellCentre = (c: Cell) => ({ x: HALL.x0 + (c.x + 0.5) * CELL, z: HALL.z0 + (c.y + 0.5) * CELL });

let staticGrid: OccupancyGrid | null = null;
/** Structure only (pillars, benches, kiosk, planters), inflated by the robot's radius. */
export function staticMap(): OccupancyGrid {
  if (staticGrid) return staticGrid;
  const g = new OccupancyGrid(GRID_W, GRID_H);
  const circle = (c: Circle) => { const p = toCell(c.x, c.z); g.stamp(p.x + 0.5, p.y + 0.5, (c.r + ROBOT_R) / CELL); };
  const rect = (r: Rect) => {
    for (let x = r.x - r.w / 2 - ROBOT_R; x <= r.x + r.w / 2 + ROBOT_R; x += CELL / 2) {
      for (let z = r.z - r.d / 2 - ROBOT_R; z <= r.z + r.d / 2 + ROBOT_R; z += CELL / 2) {
        const c = toCell(x, z); g.set(c.x, c.y);
      }
    }
  };
  PILLARS.forEach(circle); PLANTERS.forEach(circle); BENCHES.forEach(rect); rect(KIOSK);
  staticGrid = g;
  return g;
}

/**
 * The rigid map: every cell a person occupied while within sensing range, from the
 * start until `t`, stays marked as an obstacle ("ghost" cells).
 */
export function ghostCells(t: number, every = 0.25): Set<number> {
  const set = new Set<number>();
  const g = staticMap();
  for (let s = 0; s <= t; s += every) {
    const spot = spotAt(s);
    for (const w of WALKERS) {
      const p = walkerAt(w, s, spot);
      if (Math.hypot(p.x - spot.x, p.z - spot.z) > SENSE_RANGE) continue;
      const c = toCell(p.x, p.z);
      const r = Math.ceil((0.25 + ROBOT_R) / CELL);
      for (let y = c.y - r; y <= c.y + r; y++) {
        for (let x = c.x - r; x <= c.x + r; x++) {
          if (!g.inside(x, y)) continue;
          if ((x - c.x) ** 2 + (y - c.y) ** 2 <= ((0.25 + ROBOT_R) / CELL) ** 2) set.add(g.index(x, y));
        }
      }
    }
  }
  return set;
}

export interface Plan { path: { x: number; z: number }[] | null }

/** A* from the robot to the goal on either map, smoothed to straight segments. */
export function planAt(t: number, rigid: boolean): Plan {
  const base = staticMap();
  const grid = base.clone();
  const spot = spotAt(t);
  const start = toCell(spot.x, spot.z);
  if (rigid) ghostCells(t).forEach((i) => { grid.blocked[i] = 1; });
  // The robot's own cell and its neighbours are free by definition.
  for (let y = start.y - 1; y <= start.y + 1; y++) for (let x = start.x - 1; x <= start.x + 1; x++) if (grid.inside(x, y) && !base.isBlocked(x, y)) grid.blocked[grid.index(x, y)] = 0;
  const path = aStar(grid, start, toCell(GOAL.x, GOAL.z));
  if (!path) return { path: null };
  return { path: smoothPath(grid, path).map(cellCentre) };
}
