import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { BufferAttribute, BufferGeometry, Matrix4, ShaderMaterial, Vector3 } from 'three';
import type { RGB } from '../math/sampling';
import type { Vec3 } from '../data/showcases';
import { useStage } from './context';

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uFade;
  attribute float aReveal;
  attribute vec3 color;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = color;
    vAlpha = smoothstep(aReveal, aReveal + uFade, uTime);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const fragmentShader = /* glsl */ `
  uniform float uOpacity;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    if (vAlpha < 0.01) discard;
    gl_FragColor = vec4(vColor, vAlpha * uOpacity);
  }
`;

/** Line segments that appear vertex by vertex as the clock passes each vertex's reveal time. */
export class LineBuilder {
  readonly positions: number[] = [];
  readonly colors: number[] = [];
  readonly reveal: number[] = [];

  segment(a: Vector3 | Vec3, b: Vector3 | Vec3, color: RGB, revealA: number, revealB = revealA): this {
    const pa = Array.isArray(a) ? a : [a.x, a.y, a.z];
    const pb = Array.isArray(b) ? b : [b.x, b.y, b.z];
    this.positions.push(...pa, ...pb);
    this.colors.push(...color, ...color);
    this.reveal.push(revealA, revealB);
    return this;
  }

  /** A polyline whose vertices appear at the given times (a path that draws itself). */
  polyline(points: (Vector3 | Vec3)[], color: RGB, times: number[]): this {
    for (let i = 0; i < points.length - 1; i++) this.segment(points[i], points[i + 1], color, times[i], times[i + 1]);
    return this;
  }

  /**
   * A camera frustum at `eye` looking at `target`, `depth` metres deep, with an
   * aspect of 4:3 and roughly a 60° horizontal field of view.
   */
  frustum(eye: Vector3, target: Vector3, depth: number, color: RGB, reveal: number, up = new Vector3(0, 1, 0)): this {
    const m = new Matrix4().lookAt(eye, target, up);
    const w = depth * 0.58;
    const h = w * 0.75;
    const corners = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => new Vector3(x, y, -depth).applyMatrix4(m).add(eye));
    corners.forEach((c, i) => {
      this.segment(eye, c, color, reveal);
      this.segment(c, corners[(i + 1) % 4], color, reveal);
    });
    // Small "up" tick so the frustum's orientation reads at a glance.
    const tip = new Vector3(0, h * 1.45, -depth).applyMatrix4(m).add(eye);
    return this.segment(corners[3], tip, color, reveal).segment(tip, corners[2], color, reveal);
  }
}

interface RevealLinesProps {
  lines: LineBuilder;
  opacity?: number;
  fade?: number;
  update?: (material: ShaderMaterial, t: number) => void;
}

export function RevealLines({ lines, opacity = 1, fade = 0.3, update }: RevealLinesProps) {
  const { clock } = useStage();
  const material = useRef<ShaderMaterial>(null);
  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(lines.positions), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(lines.colors), 3));
    g.setAttribute('aReveal', new BufferAttribute(new Float32Array(lines.reveal), 1));
    return g;
  }, [lines]);
  const params = useMemo(() => ({
    vertexShader, fragmentShader, transparent: true, depthWrite: false, toneMapped: false,
    uniforms: { uTime: { value: 0 }, uFade: { value: fade }, uOpacity: { value: opacity } },
  }), [fade, opacity]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  useFrame(() => {
    const m = material.current;
    if (!m) return;
    m.uniforms.uTime.value = clock.t;
    update?.(m, clock.t);
  });
  return (
    <lineSegments geometry={geometry} layers={1} frustumCulled={false}>
      <shaderMaterial ref={material} args={[params]} />
    </lineSegments>
  );
}
