import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { OccupancyGrid, aStar, smoothPath } from './grid';
import { PANDA_HOME, PANDA_LIMITS, pandaFK, pandaIK, solveLinear } from './panda';
import { capsule, revolution } from './sampling';
import { SPOT_HOME, STAND_DEPTH, legFK, legIK, trotAngles } from './spot';
import { ramp, rng, sampleVector, windowed } from './timing';

describe('panda kinematics', () => {
  it('matches MuJoCo forward kinematics at the home keyframe', () => {
    // mj_forward on panda.xml with qpos = home gives the hand at (0.5545, 0, 0.6245), pointing down.
    const e = pandaFK(PANDA_HOME).hand.elements;
    expect(e[12]).toBeCloseTo(0.5545, 3);
    expect(e[13]).toBeCloseTo(0, 3);
    expect(e[14]).toBeCloseTo(0.6245, 3);
    expect(e[10]).toBeCloseTo(-1, 3); // hand z axis points straight down
  });

  it('reaches a top-down grasp and a tilted camera pose within 2 mm', () => {
    const down = new Vector3(0, 0, -1);
    const grasp = pandaIK({ position: new Vector3(0.55, 0.1, 0.12), approach: down, side: new Vector3(0, 1, 0) });
    const p = new Vector3().setFromMatrixPosition(pandaFK(grasp.q).tcp);
    expect(p.distanceTo(new Vector3(0.55, 0.1, 0.12))).toBeLessThan(0.002);

    const look = new Vector3(0.2, -0.3, -0.4).normalize();
    const cam = pandaIK({ position: new Vector3(0.38, 0.22, 0.42), approach: look, reach: 0 });
    const z = new Vector3().setFromMatrixColumn(pandaFK(cam.q).hand, 2);
    expect(z.angleTo(look)).toBeLessThan(0.02);
    cam.q.forEach((q, i) => {
      expect(q).toBeGreaterThanOrEqual(PANDA_LIMITS[i][0]);
      expect(q).toBeLessThanOrEqual(PANDA_LIMITS[i][1]);
    });
  });

  it('solves small linear systems', () => {
    expect(solveLinear([[2, 1], [1, 3]], [3, 5]).map((v) => +v.toFixed(6))).toEqual([0.8, 1.4]);
  });
});

describe('spot legs', () => {
  it('places the foot at standing depth in the home pose', () => {
    const f = legFK(SPOT_HOME.hy, SPOT_HOME.kn);
    expect(f.z).toBeCloseTo(-0.4275, 3);
    expect(f.x).toBeCloseTo(-0.031, 2);
  });

  it('inverts the leg and keeps the knee bending backward', () => {
    const target = { x: 0.08, z: -0.4 };
    const { hy, kn } = legIK(target.x, target.z);
    const f = legFK(hy, kn);
    expect(f.x).toBeCloseTo(target.x, 4);
    expect(f.z).toBeCloseTo(target.z, 4);
    expect(kn).toBeLessThan(0);
  });

  it('keeps stance feet on the ground during a trot', () => {
    const a = trotAngles(0.1, 0.24, 1);
    const stanceFoot = legFK(a.fl.hy, a.fl.kn);
    expect(stanceFoot.z).toBeCloseTo(-STAND_DEPTH, 3);
    const swingFoot = legFK(a.fr.hy, a.fr.kn);
    expect(swingFoot.z).toBeGreaterThan(-STAND_DEPTH + 0.01);
  });
});

describe('grid planning', () => {
  it('routes around a wall and refuses an enclosed goal', () => {
    const g = new OccupancyGrid(12, 8);
    for (let y = 0; y < 6; y++) g.set(6, y);
    const path = aStar(g, { x: 1, y: 1 }, { x: 10, y: 1 });
    expect(path).not.toBeNull();
    expect(path!.some((c) => c.y >= 6)).toBe(true);
    const smooth = smoothPath(g, path!);
    expect(smooth.length).toBeLessThan(path!.length);

    for (let x = 0; x < 12; x++) g.set(x, 6);
    g.set(6, 7);
    expect(aStar(g, { x: 1, y: 1 }, { x: 10, y: 1 })).toBeNull();
  });
});

describe('timing and sampling', () => {
  it('eases ramps and windows deterministically', () => {
    expect(ramp(0, 1, 2)).toBe(0);
    expect(ramp(3, 1, 2)).toBe(1);
    expect(windowed(5, 2, 8)).toBe(1);
    expect(windowed(20, 2, 8)).toBe(0);
    expect(sampleVector([{ t: 0, value: [0, 10] }, { t: 2, value: [2, 20] }], 1)).toEqual([1, 15]);
    const a = rng(7); const b = rng(7);
    expect(a()).toBe(b());
  });

  it('samples points on the requested surfaces', () => {
    const r = rng(3);
    const glass = revolution(r, 200, { x: 0, y: 0, z: 0 }, [[0.03, 0], [0.035, 0.12]]);
    glass.forEach((p) => {
      const rad = Math.hypot(p.x, p.z);
      expect(rad).toBeGreaterThan(0.0299);
      expect(rad).toBeLessThan(0.0351);
    });
    const cap = capsule(r, 300, { x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, 0.1);
    cap.forEach((p) => {
      const axial = Math.max(0, Math.min(1, p.y));
      expect(Math.hypot(p.x, p.y - axial, p.z)).toBeCloseTo(0.1, 5);
    });
  });
});

describe('crowd showcase world', () => {
  it('blocks the rigid planner while Spot waits, but not the motion-aware one', async () => {
    const { planAt } = await import('./crowd');
    expect(planAt(11, true).path).toBeNull();
    expect(planAt(11, false).path).not.toBeNull();
  });

  it('keeps people clear of pillars and Spot on its route', async () => {
    const { PILLARS, WALKERS, walkerAt, spotAt, GOAL } = await import('./crowd');
    for (let t = 0; t < 32; t += 0.5) {
      const spot = spotAt(t);
      for (const w of WALKERS) {
        const p = walkerAt(w, t, spot);
        for (const c of PILLARS) expect(Math.hypot(p.x - c.x, p.z - c.z)).toBeGreaterThan(c.r + 0.2);
        expect(Math.hypot(p.x - spot.x, p.z - spot.z)).toBeGreaterThan(0.9);
      }
    }
    const end = spotAt(32);
    expect(Math.hypot(end.x - GOAL.x, end.z - GOAL.z)).toBeLessThan(0.01);
  });
});
