import { OrbitControls, PerformanceMonitor, useProgress } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { PCFShadowMap, PerspectiveCamera, Vector3 } from 'three';
import type { Shot, Showcase, ViewMode } from '../data/showcases';
import { easeInOut } from '../math/timing';
import type { PlaybackClock } from '../stage/playback';
import { StageContext } from './context';
import { LabelDriver, StudioLighting } from './helpers';
import { LabelRegistry } from './labels';
import { DroneScene } from './scenes/DroneScene';
import { CrowdScene } from './scenes/CrowdScene';
import { GraspScene } from './scenes/GraspScene';
import { HumanScene } from './scenes/HumanScene';

export interface StageCanvasProps {
  clock: PlaybackClock;
  showcase: Showcase;
  mode: ViewMode;
  shot: Shot;
  /** Changes when the viewer asks to re-centre the camera on the current shot. */
  recenter: number;
  active: boolean;
  reduced: boolean;
  onInteract: () => void;
}

/** The parts of drei's OrbitControls the director needs. */
interface Controls {
  target: Vector3;
  update(): void;
  addEventListener(type: 'start', fn: () => void): void;
  removeEventListener(type: 'start', fn: () => void): void;
}

const SCALE: Record<Showcase['id'], { near: number; far: number; min: number; max: number }> = {
  grasp: { near: 0.02, far: 40, min: 0.35, max: 4.5 },
  human: { near: 0.02, far: 40, min: 0.35, max: 4.5 },
  crowd: { near: 0.1, far: 200, min: 2.5, max: 45 },
  drone: { near: 0.2, far: 400, min: 4, max: 90 },
};

/**
 * Eases the camera to each step's shot. Any drag or zoom by the viewer cancels the
 * move, so the scene never fights the person holding the mouse.
 */
function CameraDirector({ shot, showcaseId, recenter, reduced }: { shot: Shot; showcaseId: string; recenter: number; reduced: boolean }) {
  const camera = useThree((s) => s.camera) as PerspectiveCamera;
  const controls = useThree((s) => s.controls) as unknown as Controls | null;
  const tween = useRef<{ p0: Vector3; t0: Vector3; p1: Vector3; t1: Vector3; start: number; dur: number } | null>(null);
  const lastShowcase = useRef<string | null>(null);

  useEffect(() => {
    if (!controls) return;
    const p1 = new Vector3(...shot.position);
    const t1 = new Vector3(...shot.target);
    const jump = reduced || lastShowcase.current !== showcaseId;
    lastShowcase.current = showcaseId;
    if (jump) {
      tween.current = null;
      camera.position.copy(p1);
      controls.target.copy(t1);
      controls.update();
      return;
    }
    tween.current = { p0: camera.position.clone(), t0: controls.target.clone(), p1, t1, start: performance.now(), dur: 1700 };
  }, [shot, showcaseId, recenter, reduced, camera, controls]);

  useEffect(() => {
    if (!controls) return undefined;
    const cancel = () => { tween.current = null; };
    controls.addEventListener('start', cancel);
    return () => controls.removeEventListener('start', cancel);
  }, [controls]);

  useFrame(() => {
    const tw = tween.current;
    if (!tw || !controls) return;
    const k = easeInOut((performance.now() - tw.start) / tw.dur);
    camera.position.lerpVectors(tw.p0, tw.p1, k);
    controls.target.lerpVectors(tw.t0, tw.t1, k);
    controls.update();
    if (k >= 1) tween.current = null;
  });
  return null;
}

/**
 * Shifts the projection centre right on wide screens so each shot is framed in the
 * open area beside the story panel instead of behind it.
 */
function PanelOffset() {
  const get = useThree((s) => s.get);
  const size = useThree((s) => s.size);
  useEffect(() => {
    const camera = get().camera as PerspectiveCamera;
    if (size.width > 900) camera.setViewOffset(size.width, size.height, -Math.min(210, size.width * 0.16), 0, size.width, size.height);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
  }, [get, size]);
  return null;
}

function NearFar({ showcaseId }: { showcaseId: Showcase['id'] }) {
  const get = useThree((s) => s.get);
  useEffect(() => {
    const camera = get().camera as PerspectiveCamera;
    camera.near = SCALE[showcaseId].near;
    camera.far = SCALE[showcaseId].far;
    camera.updateProjectionMatrix();
  }, [get, showcaseId]);
  return null;
}

/** The DOM side of the scene callouts; positions are written by LabelDriver each frame. */
function LabelLayer({ labels }: { labels: LabelRegistry }) {
  const list = useSyncExternalStore(labels.subscribe, labels.getSnapshot, labels.getSnapshot);
  return (
    <div className="label-layer" aria-hidden="true">
      {list.map((entry) => (
        <div
          key={entry.id}
          ref={(el) => { if (el) labels.elements.set(entry.id, el); else labels.elements.delete(entry.id); }}
          className={`scene-label tone-${entry.tone}`}
          style={{ opacity: 0, visibility: 'hidden' }}
        >
          <i />
          <span>{entry.content}</span>
        </div>
      ))}
    </div>
  );
}

/** Download progress for the robot models, shown over the stage until they arrive. */
function LoadProgress() {
  const { active, progress } = useProgress();
  return (
    <div className="stage-progress" style={{ opacity: active ? 1 : 0 }} role="status" aria-hidden={!active}>
      Loading robot models · {Math.round(progress)}%
      <span><i style={{ width: `${progress}%` }} /></span>
    </div>
  );
}

export default function StageCanvas({ clock, showcase, mode, shot, recenter, active, reduced, onInteract }: StageCanvasProps) {
  const scale = SCALE[showcase.id];
  // Start sharp, then drop resolution if the GPU can't keep up (integrated graphics).
  const [dpr, setDpr] = useState(1.5);
  const [labels] = useState(() => new LabelRegistry());
  return (
    <>
    <LoadProgress />
    <LabelLayer labels={labels} />
    <Canvas
      className="stage-canvas"
      shadows={{ type: PCFShadowMap }}
      dpr={dpr}
      frameloop={active ? 'always' : 'never'}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance' }}
      camera={{ fov: 38, position: shot.position, near: scale.near, far: scale.far }}
      onCreated={({ camera, gl }) => {
        camera.layers.enable(1);
        // Glass transmission renders the scene a second time; half resolution is plenty.
        gl.transmissionResolutionScale = 0.5;
      }}
    >
      <PerformanceMonitor onDecline={() => setDpr(1)} onIncline={() => setDpr(1.5)} flipflops={3} onFallback={() => setDpr(1)} />
      <StageContext.Provider value={{ clock, showcase, mode, reduced, labels }}>
        <LabelDriver />
        <StudioLighting intensity={0.55} />
        <NearFar showcaseId={showcase.id} />
        <PanelOffset />
        <Suspense fallback={null}>
          {showcase.id === 'grasp' && <GraspScene />}
          {showcase.id === 'human' && <HumanScene />}
          {showcase.id === 'crowd' && <CrowdScene />}
          {showcase.id === 'drone' && <DroneScene />}
        </Suspense>
        <OrbitControls
          makeDefault
          enableDamping
          dampingFactor={0.08}
          minDistance={scale.min}
          maxDistance={scale.max}
          maxPolarAngle={Math.PI * 0.49}
          onStart={onInteract}
        />
        <CameraDirector shot={shot} showcaseId={showcase.id} recenter={recenter} reduced={reduced} />
      </StageContext.Provider>
    </Canvas>
    </>
  );
}
