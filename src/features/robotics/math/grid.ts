/** A small occupancy grid with 8-connected A* and line-of-sight path smoothing. */

export interface Cell { x: number; y: number }

export class OccupancyGrid {
  readonly blocked: Uint8Array;

  constructor(readonly width: number, readonly height: number) {
    this.blocked = new Uint8Array(width * height);
  }

  index(x: number, y: number): number { return y * this.width + x; }
  inside(x: number, y: number): boolean { return x >= 0 && y >= 0 && x < this.width && y < this.height; }
  isBlocked(x: number, y: number): boolean { return !this.inside(x, y) || this.blocked[this.index(x, y)] > 0; }
  set(x: number, y: number, value = 1): void { if (this.inside(x, y)) this.blocked[this.index(x, y)] = value; }

  /** Marks every cell within `radius` cells of (cx, cy). */
  stamp(cx: number, cy: number, radius: number, value = 1): void {
    const r = Math.ceil(radius);
    for (let y = Math.floor(cy) - r; y <= Math.floor(cy) + r; y++) {
      for (let x = Math.floor(cx) - r; x <= Math.floor(cx) + r; x++) {
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= radius * radius) this.set(x, y, value);
      }
    }
  }

  clone(): OccupancyGrid {
    const g = new OccupancyGrid(this.width, this.height);
    g.blocked.set(this.blocked);
    return g;
  }
}

/** Shortest 8-connected path from start to goal, or null when the goal is unreachable. */
export function aStar(grid: OccupancyGrid, start: Cell, goal: Cell): Cell[] | null {
  if (grid.isBlocked(goal.x, goal.y)) return null;
  const n = grid.width * grid.height;
  const g = new Float32Array(n).fill(Infinity);
  const came = new Int32Array(n).fill(-1);
  const closed = new Uint8Array(n);
  const s = grid.index(start.x, start.y);
  const goalIndex = grid.index(goal.x, goal.y);
  const h = (x: number, y: number): number => {
    const dx = Math.abs(x - goal.x); const dy = Math.abs(y - goal.y);
    return dx + dy + (Math.SQRT2 - 2) * Math.min(dx, dy);
  };
  // Binary heap of [f, index].
  const heap: [number, number][] = [];
  const push = (item: [number, number]) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]]; i = p;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1; const r = l + 1; let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
      }
    }
    return top;
  };
  g[s] = 0;
  push([h(start.x, start.y), s]);
  while (heap.length) {
    const [, cur] = pop();
    if (closed[cur]) continue;
    closed[cur] = 1;
    if (cur === goalIndex) break;
    const cx = cur % grid.width; const cy = (cur / grid.width) | 0;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = cx + dx; const ny = cy + dy;
        if (grid.isBlocked(nx, ny)) continue;
        // No corner cutting between two blocked cells.
        if (dx && dy && (grid.isBlocked(cx + dx, cy) || grid.isBlocked(cx, cy + dy))) continue;
        const ni = grid.index(nx, ny);
        const cost = g[cur] + (dx && dy ? Math.SQRT2 : 1);
        if (cost < g[ni]) {
          g[ni] = cost; came[ni] = cur;
          push([cost + h(nx, ny), ni]);
        }
      }
    }
  }
  if (!closed[goalIndex]) return null;
  const path: Cell[] = [];
  for (let c = goalIndex; c !== -1; c = came[c]) path.push({ x: c % grid.width, y: (c / grid.width) | 0 });
  return path.reverse();
}

/** True when the straight segment between two cell centres crosses no blocked cell. */
export function lineOfSight(grid: OccupancyGrid, a: Cell, b: Cell): boolean {
  const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 3) + 1;
  for (let i = 0; i <= steps; i++) {
    const k = i / steps;
    if (grid.isBlocked(Math.round(a.x + (b.x - a.x) * k), Math.round(a.y + (b.y - a.y) * k))) return false;
  }
  return true;
}

/** Removes waypoints that a straight line can skip. */
export function smoothPath(grid: OccupancyGrid, path: Cell[]): Cell[] {
  if (path.length < 3) return path;
  const out = [path[0]];
  let anchor = 0;
  for (let i = 2; i < path.length; i++) {
    if (!lineOfSight(grid, path[anchor], path[i])) {
      out.push(path[i - 1]);
      anchor = i - 1;
    }
  }
  out.push(path[path.length - 1]);
  return out;
}
