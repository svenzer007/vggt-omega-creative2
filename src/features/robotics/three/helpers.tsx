import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { PMREMGenerator, Vector3 } from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { useStage, viewAt } from './context';
import type { LabelBehaviour, LabelTone } from './labels';

interface SceneLabelProps extends LabelBehaviour {
  tone?: LabelTone;
  children: ReactNode;
}

/**
 * A small callout pinned to a 3D point, shown only when the script asks for it. It
 * renders nothing in the 3D scene: it registers itself with the stage's label layer.
 */
export function SceneLabel({ position, show, track, tone = 'blue', children }: SceneLabelProps) {
  const { labels } = useStage();
  const id = useId();
  const behaviour = useRef<LabelBehaviour>({ position, show, track });
  useLayoutEffect(() => { behaviour.current = { position, show, track }; });
  useEffect(() => {
    labels.upsert({ id, tone, content: children, behaviour: () => behaviour.current });
  }, [labels, id, tone, children]);
  useEffect(() => () => labels.remove(id), [labels, id]);
  return null;
}

/** Projects every registered label onto the screen once per frame. */
export function LabelDriver() {
  const { labels, clock, showcase, mode } = useStage();
  const v = useRef(new Vector3());
  const tmp = useRef<[number, number, number]>([0, 0, 0]);
  useFrame(({ camera, size }) => {
    const t = clock.t;
    const view = viewAt(showcase, mode, t);
    for (const entry of labels.all()) {
      const el = labels.elements.get(entry.id);
      if (!el) continue;
      const b = entry.behaviour();
      const o = b.show(t, view);
      let p = b.position;
      if (b.track) { b.track(t, tmp.current); p = tmp.current; }
      const ndc = v.current.set(p[0], p[1], p[2]).project(camera);
      const onScreen = ndc.z < 1 && Math.abs(ndc.x) < 1.15 && Math.abs(ndc.y) < 1.15;
      const visible = onScreen && o > 0.02;
      el.style.visibility = visible ? 'visible' : 'hidden';
      el.style.opacity = visible ? o.toFixed(3) : '0';
      if (visible) {
        const x = ((ndc.x + 1) / 2) * size.width;
        const y = ((1 - ndc.y) / 2) * size.height;
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, calc(-100% - 8px))`;
      }
    }
  });
  return null;
}

/** Image-based lighting from three's procedural studio room: soft reflections, no HDR download. */
export function StudioLighting({ intensity = 0.6 }: { intensity?: number }) {
  const get = useThree((s) => s.get);
  useEffect(() => {
    const { gl, scene } = get();
    const pmrem = new PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = intensity;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [get, intensity]);
  return null;
}
