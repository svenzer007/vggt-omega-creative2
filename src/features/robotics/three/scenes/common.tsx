import { Grid } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { DoubleSide, Mesh, MeshBasicMaterial, PerspectiveCamera, Vector3, WebGLRenderTarget, SRGBColorSpace } from 'three';
import { useStage } from '../context';

interface FloorProps {
  y: number;
  size?: number;
  cell: number;
  section: number;
  color?: string;
  fade?: number;
}

/** A dark floor with a fading engineering grid. */
export function Floor({ y, size = 60, cell, section, color = '#0a0f1a', fade = 30 }: FloorProps) {
  return (
    <group position={[0, y, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[size, size]} />
        <meshStandardMaterial color={color} roughness={0.95} metalness={0} />
      </mesh>
      <Grid
        position={[0, 0.002, 0]}
        args={[size, size]}
        cellSize={cell}
        sectionSize={section}
        cellThickness={0.6}
        sectionThickness={1}
        cellColor="#1d2942"
        sectionColor="#2b3d63"
        fadeDistance={fade}
        fadeStrength={1.4}
        infiniteGrid={false}
      />
    </group>
  );
}

export interface Capture {
  eye: Vector3;
  target: Vector3;
  time: number;
  up?: Vector3;
}

/**
 * Renders what each capture camera saw (layer 0 only, so no overlays) into a small
 * texture the moment the clock passes its capture time, and shows it on the
 * frustum's image plane. Scrubbing backward hides the frame again.
 */
export function CaptureFrames({ captures, depth, fov = 50, width = 240 }: { captures: Capture[]; depth: number; fov?: number; width?: number }) {
  const { clock } = useStage();
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const height = Math.round(width * 0.75);
  const targets = useMemo(() => captures.map(() => {
    const rt = new WebGLRenderTarget(width, height, { samples: 2 });
    rt.texture.colorSpace = SRGBColorSpace;
    return rt;
  }), [captures, width, height]);
  const cams = useMemo(() => captures.map((c) => {
    const cam = new PerspectiveCamera(fov, 4 / 3, 0.02, 60);
    cam.position.copy(c.eye);
    cam.up.copy(c.up ?? new Vector3(0, 1, 0));
    cam.lookAt(c.target);
    cam.layers.set(0);
    cam.updateMatrixWorld();
    return cam;
  }), [captures, fov]);
  const done = useRef<boolean[]>(captures.map(() => false));
  const meshes = useRef<(Mesh | null)[]>([]);
  useEffect(() => () => targets.forEach((t) => t.dispose()), [targets]);

  useFrame(() => {
    const t = clock.t;
    captures.forEach((c, i) => {
      if (t < c.time) { done.current[i] = false; }
      else if (!done.current[i]) {
        const prev = gl.getRenderTarget();
        gl.setRenderTarget(targets[i]);
        gl.render(scene, cams[i]);
        gl.setRenderTarget(prev);
        done.current[i] = true;
      }
      const mesh = meshes.current[i];
      if (mesh) {
        const k = Math.max(0, Math.min(1, (t - c.time) / 0.35));
        (mesh.material as MeshBasicMaterial).opacity = 0.92 * k;
        mesh.visible = k > 0;
      }
    });
  });

  const w = depth * 0.58 * 2;
  const h = w * 0.75;
  return (
    <>
      {captures.map((c, i) => {
        const dir = c.target.clone().sub(c.eye).normalize();
        const center = c.eye.clone().addScaledVector(dir, depth);
        return (
          <mesh
            key={i}
            ref={(m) => {
              meshes.current[i] = m;
              if (m) { m.up.copy(c.up ?? new Vector3(0, 1, 0)); m.lookAt(c.eye); }
            }}
            position={center}
            layers={1}
            visible={false}
          >
            <planeGeometry args={[w, h]} />
            <meshBasicMaterial map={targets[i].texture} transparent opacity={0} side={DoubleSide} toneMapped={false} depthWrite={false} />
          </mesh>
        );
      })}
    </>
  );
}
