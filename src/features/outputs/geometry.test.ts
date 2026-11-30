import { describe, expect, it } from 'vitest';
import { H, W, cameraCenter, makeCameras, project, quaternion, renderFrame, unproject, viewingDirection } from './geometry';

describe('output geometry', () => {
  const cams = makeCameras();

  it('uses camera 1 as the world frame', () => {
    expect(cameraCenter(cams[0]).every((x) => Math.abs(x) < 1e-9)).toBe(true);
    expect(viewingDirection(cams[0])[2]).toBeCloseTo(1);
    const q = quaternion(cams[0].R);
    expect(q[0]).toBeCloseTo(1);
  });

  it('round-trips pixel → 3D → pixel for every camera', () => {
    for (const cam of cams) {
      const { Xw } = unproject(cam, 123.5, 77.5, 4.2);
      const p = project(cam, Xw);
      expect(p.u).toBeCloseTo(123.5, 6);
      expect(p.v).toBeCloseTo(77.5, 6);
      expect(p.Xc[2]).toBeCloseTo(4.2, 6);
    }
  });

  it('renders depth that is consistent across views', () => {
    const frames = cams.map(renderFrame);
    const u = 214; const v = 120; const z = frames[0].depth[v * W + u];
    expect(Number.isNaN(z)).toBe(false);
    const { Xw } = unproject(cams[0], u + 0.5, v + 0.5, z);
    const p = project(cams[1], Xw);
    expect(p.u).toBeGreaterThanOrEqual(0); expect(p.u).toBeLessThan(W);
    expect(p.v).toBeGreaterThanOrEqual(0); expect(p.v).toBeLessThan(H);
    const z2 = frames[1].depth[Math.floor(p.v) * W + Math.floor(p.u)];
    expect(Math.abs(z2 - p.Xc[2]) / p.Xc[2]).toBeLessThan(0.03);
  });
});
