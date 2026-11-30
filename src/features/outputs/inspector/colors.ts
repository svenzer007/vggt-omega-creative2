import type { Vec3 } from '../geometry';
import { CONF_STOPS, DEPTH_STOPS } from '../geometry';
import { confPercentile } from '../data/loadSample';
import type { Sample, SampleFrame } from '../data/types';

export type ColorMode = 'rgb' | 'depth' | 'conf';

export const FRAME_COLORS = ['#83d8ff', '#9f8cff', '#67e2bd', '#f5c26b', '#ff8270', '#c3cbe0'];

export function ramp(stops: Vec3[], x: number): Vec3 {
  const t = Math.min(0.9999, Math.max(0, x)) * (stops.length - 1);
  const i = Math.floor(t); const f = t - i;
  return [0, 1, 2].map((k) => stops[i][k] + (stops[i + 1][k] - stops[i][k]) * f) as Vec3;
}

export const validDepth = (d: number) => Number.isFinite(d) && d > 0;

export function depthT(sample: Sample, d: number): number {
  const [a, b] = sample.depthRange;
  return (d - a) / ((b - a) || 1);
}

/** Pixel colour (0–255) for a frame pixel under a colour mode. Confidence is shown as its percentile in the sample. */
export function pixelColor(sample: Sample, f: SampleFrame, i: number, mode: ColorMode): Vec3 {
  if (mode === 'rgb') return [f.rgb[i * 4], f.rgb[i * 4 + 1], f.rgb[i * 4 + 2]];
  if (mode === 'depth') return validDepth(f.depth[i]) ? ramp(DEPTH_STOPS, depthT(sample, f.depth[i])) : [10, 12, 20];
  return ramp(CONF_STOPS, confPercentile(sample, f.conf[i]) / 100);
}

export function frameImage(sample: Sample, f: SampleFrame, mode: ColorMode): Uint8ClampedArray {
  if (mode === 'rgb') return f.rgb;
  const n = sample.width * sample.height;
  const out = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i += 1) {
    const c = pixelColor(sample, f, i, mode);
    out[i * 4] = c[0]; out[i * 4 + 1] = c[1]; out[i * 4 + 2] = c[2]; out[i * 4 + 3] = 255;
  }
  return out;
}

export const rampCss = (stops: Vec3[]) => `linear-gradient(90deg, ${stops.map((c) => `rgb(${c.join(',')})`).join(',')})`;
