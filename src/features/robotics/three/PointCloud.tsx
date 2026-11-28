import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, NormalBlending, PerspectiveCamera, ShaderMaterial } from 'three';
import type { CloudBuilder } from '../math/sampling';
import { useStage } from './context';

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uSize;
  uniform float uScale;
  uniform float uFade;
  uniform float uTransient;
  attribute float aReveal;
  attribute float aLife;
  attribute vec3 color;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vPop;
  void main() {
    float on = smoothstep(aReveal, aReveal + uFade, uTime);
    float off = 1.0 - uTransient * smoothstep(aReveal + aLife, aReveal + aLife + uFade, uTime);
    vAlpha = on * off;
    vPop = 1.0 - on;
    vColor = color;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float px = uSize * uScale / max(-mv.z, 0.001) * (1.0 + 1.4 * vPop);
    gl_PointSize = vAlpha > 0.002 ? clamp(px, 1.2, 28.0) : 0.0;
  }
`;

const fragmentShader = /* glsl */ `
  uniform float uOpacity;
  uniform vec3 uTint;
  uniform float uTintMix;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vPop;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = dot(c, c);
    if (d > 0.25) discard;
    float edge = smoothstep(0.25, 0.14, d);
    vec3 col = mix(vColor, uTint, uTintMix);
    col = col * (0.82 + 0.38 * (1.0 - d * 4.0)) + vPop * 0.6;
    gl_FragColor = vec4(col, vAlpha * uOpacity * edge);
  }
`;

export interface CloudUniforms {
  uTime: { value: number };
  uSize: { value: number };
  uScale: { value: number };
  uFade: { value: number };
  uTransient: { value: number };
  uOpacity: { value: number };
  uTint: { value: Color };
  uTintMix: { value: number };
}

interface PointCloudProps {
  cloud: CloudBuilder;
  /** Point diameter in metres. */
  size: number;
  opacity?: number;
  /** Seconds a point takes to fade in or out. */
  fade?: number;
  additive?: boolean;
  /** Maps the showcase clock to the cloud's own time (for replays). */
  time?: (t: number) => number;
  /** Called every frame so scenes can animate opacity, tint or transience. */
  update?: (u: CloudUniforms, t: number, dt: number) => void;
}

/**
 * Draws a CloudBuilder as round, depth-scaled points. Each point appears at its reveal
 * time and, when transient, disappears after its life. Size is in world units so a
 * reconstruction looks equally dense from any distance. Drawn on layer 1 so capture
 * cameras (layer 0) never see reconstructions.
 */
export function PointCloud({ cloud, size, opacity = 1, fade = 0.35, additive = false, time, update }: PointCloudProps) {
  const { clock } = useStage();
  const material = useRef<ShaderMaterial>(null);
  const geometry = useMemo(() => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(cloud.positions), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(cloud.colors), 3));
    g.setAttribute('aReveal', new BufferAttribute(new Float32Array(cloud.reveal), 1));
    g.setAttribute('aLife', new BufferAttribute(new Float32Array(cloud.life), 1));
    g.computeBoundingSphere();
    return g;
  }, [cloud]);
  const params = useMemo(() => ({
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: additive ? AdditiveBlending : NormalBlending,
    uniforms: {
      uTime: { value: 0 }, uSize: { value: size }, uScale: { value: 500 }, uFade: { value: fade },
      uTransient: { value: 0 }, uOpacity: { value: opacity }, uTint: { value: new Color('#ffffff') }, uTintMix: { value: 0 },
    },
  }), [additive, fade, opacity, size]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(({ camera, size: view, gl }, delta) => {
    const m = material.current;
    if (!m) return;
    const u = m.uniforms as unknown as CloudUniforms;
    const t = clock.t;
    u.uTime.value = time ? time(t) : t;
    const fov = (camera as PerspectiveCamera).fov ?? 40;
    u.uScale.value = ((view.height * 0.5) / Math.tan((fov * Math.PI) / 360)) * gl.getPixelRatio();
    update?.(u, t, Math.min(delta, 0.1));
  });

  return (
    <points geometry={geometry} layers={1} frustumCulled={false}>
      <shaderMaterial ref={material} args={[params]} />
    </points>
  );
}
