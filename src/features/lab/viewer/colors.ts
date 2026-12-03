import { CONF_STOPS, DEPTH_STOPS } from '../../outputs/geometry';

/** Colour scales shared with the Outputs page, plus a time scale for frame order. */
export const TIME_STOPS: [number, number, number][] = [[159, 140, 255], [131, 216, 255], [103, 226, 189], [255, 196, 107]];
export { CONF_STOPS, DEPTH_STOPS };

export function rampRGB(stops: readonly (readonly number[])[], x: number): [number, number, number] {
  const t = Math.min(0.9999, Math.max(0, x)) * (stops.length - 1);
  const i = Math.floor(t);
  const f = t - i;
  return [0, 1, 2].map((k) => Math.round(stops[i][k] + (stops[i + 1][k] - stops[i][k]) * f)) as [number, number, number];
}

export const rampCss = (stops: readonly (readonly number[])[]): string => `linear-gradient(90deg, ${stops.map((c) => `rgb(${c.join(',')})`).join(',')})`;

export const timeCss = (k: number): string => `rgb(${rampRGB(TIME_STOPS, k).join(',')})`;

/** GLSL source for a piecewise-linear colour ramp named `name`. */
export function glslRamp(name: string, stops: readonly (readonly number[])[]): string {
  const n = stops.length;
  const vecs = stops.map((c) => `vec3(${c.map((v) => (v / 255).toFixed(4)).join(', ')})`);
  let body = `  float t = clamp(x, 0.0, 0.9999) * ${(n - 1).toFixed(1)};\n  int i = int(floor(t));\n  float f = fract(t);\n`;
  for (let i = 0; i < n - 1; i++) body += `  if (i == ${i}) return mix(${vecs[i]}, ${vecs[i + 1]}, f);\n`;
  body += `  return ${vecs[n - 1]};\n`;
  return `vec3 ${name}(float x) {\n${body}}\n`;
}
