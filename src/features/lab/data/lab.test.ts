import { Matrix4, Quaternion, Vector3 } from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ceilingY } from '../viewer/ceiling';
import { FrameClock } from './clock';
import { pickPoint } from './pick';
import { camerasFrom, decodeDepth, fetchBytes, roomExtent, type LoadedScene, type SceneMeta } from './scene';
import { frameAt, framePosition, nearestFrame, poseAt } from './timeline';

function frame(t: number, c2w: Matrix4) {
  return {
    t, image: 'frames/00.jpg', depth: 'depth/00.png', conf: 'conf/00.png',
    c2w: c2w.toArray(), fovY: 64, fovX: 97, K: [300, 300, 344, 192] as [number, number, number, number], sharpness: 1,
  };
}

function meta(frames = [frame(0, new Matrix4())]): SceneMeta {
  return {
    id: 'test', title: 'Test', duration: 2, video: 'video.mp4', poster: 'poster.jpg', model: 'm',
    input: { width: 688, height: 384, frames: frames.length, mode: 'balanced', sampling: 's' },
    runtime: { seconds: 1, peakMemoryGB: 1, gpu: 'g' },
    points: { file: 'points.bin', count: 0, stride: 12, mid: [0, 0, 0], half: [4, 4, 4] },
    depthLog: [0, Math.log(4)],
    scale: 2,
    frames,
  };
}

describe('timeline', () => {
  const times = [0.5, 1.5, 2.5, 3.5];

  it('locates a time between sampled frames', () => {
    expect(frameAt(times, 0)).toEqual({ i: 0, k: 0 });
    expect(frameAt(times, 2)).toEqual({ i: 1, k: 0.5 });
    expect(frameAt(times, 9)).toEqual({ i: 3, k: 0 });
    expect(framePosition(times, 3)).toBeCloseTo(2.5);
  });

  it('snaps to the nearest frame', () => {
    expect(nearestFrame(times, 1.9)).toBe(1);
    expect(nearestFrame(times, 2.1)).toBe(2);
    expect(nearestFrame(times, 99)).toBe(3);
  });

  it('interpolates camera poses and clamps outside the clip', () => {
    const a = new Matrix4();
    const b = new Matrix4().makeRotationY(Math.PI / 2).setPosition(2, 0, 0);
    const cams = camerasFrom(meta([frame(0, a), frame(1, b)]));
    const p = new Vector3();
    const q = new Quaternion();
    poseAt(cams, 0.5, p, q);
    expect(p.x).toBeCloseTo(1);
    expect(q.angleTo(new Quaternion())).toBeCloseTo(Math.PI / 4);
    poseAt(cams, 7, p, q);
    expect(p.x).toBeCloseTo(2);
  });
});

describe('depth and picking', () => {
  it('decodes 8-bit log depth into scene units', () => {
    const m = meta();
    expect(decodeDepth(m, 0)).toBeCloseTo(2);
    expect(decodeDepth(m, 255)).toBeCloseTo(8);
  });

  it('back-projects the principal point straight ahead of the camera', () => {
    const c2w = new Matrix4().setPosition(1, 2, 3);
    const m = meta([frame(0, c2w)]);
    const [cam] = camerasFrom(m);
    // Pixel centre (344, 192) is at u = 344.5 / 688, v = 192.5 / 384.
    const { point, depth } = pickPoint(m, cam, 0, 344.5 / 688, 192.5 / 384, 255);
    expect(depth).toBeCloseTo(8);
    expect(point.x).toBeCloseTo(1);
    expect(point.y).toBeCloseTo(2);
    expect(point.z).toBeCloseTo(3 - 8);
  });

  it('puts pixels to the right and below the centre to the right and below in 3D', () => {
    const m = meta();
    const [cam] = camerasFrom(m);
    const { point } = pickPoint(m, cam, 0, 0.9, 0.9, 128);
    expect(point.x).toBeGreaterThan(0);
    expect(point.y).toBeLessThan(0);
    expect(point.z).toBeLessThan(0);
  });
});

describe('room extent', () => {
  it('ignores a few stray far points when measuring the room', () => {
    const count = 9000;
    const buffer = new ArrayBuffer(count * 12);
    const ints = new Int16Array(buffer);
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < count; i++) {
      // Room points between y = -2 and y = 2 within a 2-unit radius; 1 % are far away (a window).
      const far = i % 900 === 0;
      ints[i * 6] = Math.round(((far ? 3.9 : 2 * Math.cos(i)) / 4) * 32767);
      ints[i * 6 + 1] = Math.round(((far ? 3.9 : -2 + (4 * (i % 100)) / 99) / 4) * 32767);
      ints[i * 6 + 2] = Math.round(((far ? 0 : 2 * Math.sin(i)) / 4) * 32767);
      bytes[i * 12 + 9] = 200;
    }
    const m = meta();
    const extent = roomExtent(m, buffer, count);
    expect(extent.floorY).toBeLessThan(-1.7);
    expect(extent.topY).toBeLessThan(2.2);
    expect(extent.radius).toBeLessThan(2.2);
    const scene = { meta: m, ...extent } as LoadedScene;
    expect(ceilingY(scene, 0.5)).toBeCloseTo((extent.floorY + extent.topY) / 2);
  });
});

describe('frame clock', () => {
  it('notifies subscribers until they unsubscribe', () => {
    const clock = new FrameClock();
    const seen: number[] = [];
    const stop = clock.subscribe((p) => seen.push(p));
    clock.set(1.5, true);
    stop();
    clock.set(2);
    expect(seen).toEqual([1.5]);
    expect(clock.pos).toBe(2);
    expect(clock.playing).toBe(true);
  });
});

describe('fetching points.bin', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('reads a gzip-served file whose Content-Length is smaller than the decoded bytes', async () => {
    // GitHub Pages reports the compressed length; the stream then yields the full decoded data.
    const decoded = new Uint8Array(30 * 12).map((_, i) => i % 251);
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(decoded.slice(0, 200));
        controller.enqueue(decoded.slice(200));
        controller.close();
      },
    });
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(body, { headers: { 'content-length': '300', 'content-encoding': 'gzip' } }))));
    const progress: number[] = [];
    const buffer = await fetchBytes('points.bin', decoded.length, (k) => progress.push(k));
    expect(new Uint8Array(buffer)).toEqual(decoded);
    expect(progress.at(-1)).toBe(1);
  });
});
