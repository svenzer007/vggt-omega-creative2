import { useGLTF } from '@react-three/drei';
import { useMemo } from 'react';
import { Mesh, MeshStandardMaterial, Object3D } from 'three';
import { modelUrl } from './context';
import type { LoadedModel } from './rig';

/**
 * Loads a robot GLB (meshopt-compressed) and returns a private clone, so each scene
 * can pose joints and fade materials without touching another scene's copy.
 */
export function useRobotModel(name: string): LoadedModel {
  const gltf = useGLTF(modelUrl(name), false, true);
  return useMemo(() => {
    const root = gltf.scene.clone(true);
    const nodes = new Map<string, Object3D>();
    const materials: MeshStandardMaterial[] = [];
    root.traverse((o) => {
      nodes.set(o.name, o);
      const mesh = o as Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const m = (mesh.material as MeshStandardMaterial).clone();
        m.envMapIntensity = 0.9;
        // The RealSense casing is pure white in the MJCF; real units are anodised aluminium.
        if (name === 'd435i' && m.color.r > 0.99 && m.color.g > 0.99) {
          m.color.set('#8d96a8');
          m.metalness = 0.7;
          m.roughness = 0.38;
        }
        mesh.material = m;
        materials.push(m);
      }
    });
    return { root, nodes, materials };
  }, [gltf, name]);
}

for (const name of ['panda', 'spot', 'x2', 'd435i']) useGLTF.preload(modelUrl(name), false, true);
