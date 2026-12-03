import { Grid, Line, OrbitControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BufferAttribute, BufferGeometry, DoubleSide, Group, InterleavedBuffer, InterleavedBufferAttribute, MeshBasicMaterial,
  PerspectiveCamera, Quaternion, SRGBColorSpace, ShaderMaterial, Texture, TextureLoader, Vector3, VideoTexture,
} from 'three';
import type { FrameClock } from '../data/clock';
import type { LoadedScene } from '../data/scene';
import { poseAt } from '../data/timeline';
import { ceilingY } from './ceiling';
import { CONF_STOPS, DEPTH_STOPS, TIME_STOPS, glslRamp, rampRGB } from './colors';

export type ColorMode = 'rgb' | 'depth' | 'conf' | 'time';

export interface ViewSettings {
  colorMode: ColorMode;
  /** Fraction of points kept, ranked by the model's confidence (1 = all). */
  keepTop: number;
  hideEdges: boolean;
  /** Depth window, as fractions of the scene's log-depth range. */
  depthMin: number;
  depthMax: number;
  frameMin: number;
  frameMax: number;
  /** Hide points above this fraction of the room's height (1 = keep the ceiling). */
  ceiling: number;
  pointSize: number;
  density: number;
  showCameras: boolean;
  showPhotos: boolean;
  showPath: boolean;
  showGrid: boolean;
  autoRotate: boolean;
}

/** Play-through cameras: through the phone's own lens, or trailing it from behind and above. */
export type FollowView = 'phone' | 'chase';

export type CameraMode =
  | { kind: 'orbit'; preset: 'default' | 'top' | 'free'; token: number }
  | { kind: 'frame'; index: number; token: number }
  | { kind: 'follow'; view: FollowView };

export interface PickedPoint {
  frame: number;
  point: Vector3;
}

interface LabCanvasProps {
  scene: LoadedScene;
  settings: ViewSettings;
  cameraMode: CameraMode;
  /** When set, the play-through position drives build-up, highlighting and follow mode. */
  clock?: FrameClock;
  buildUp?: boolean;
  /** Frame whose camera and points are highlighted (selected frame in the explorer). */
  highlight: number | null;
  /** The input video, shown on the moving camera's image plane during play-through. */
  video?: React.RefObject<HTMLVideoElement | null>;
  picked: PickedPoint | null;
  active: boolean;
  /** Called when the person starts dragging, so the page can leave a fixed viewpoint. */
  onUserMove: () => void;
}

/* ------------------------------------------------------------------ points */

const vertexShader = /* glsl */ `
  uniform vec3 uMid;
  uniform vec3 uHalf;
  uniform float uConfMin;
  uniform float uFrameMin;
  uniform float uFrameMax;
  uniform float uDepthMin;
  uniform float uDepthMax;
  uniform float uHideEdges;
  uniform float uSize;
  uniform float uScale;
  uniform float uFrames;
  uniform float uHighlight;
  uniform float uMode;
  uniform float uCutY;
  uniform float uNear;
  uniform float uLens;
  attribute float aConf;
  attribute float aFrame;
  attribute float aDepth;
  varying vec3 vColor;
  varying float vHi;
  ${glslRamp('depthRamp', DEPTH_STOPS)}
  ${glslRamp('confRamp', CONF_STOPS)}
  ${glslRamp('timeRamp', TIME_STOPS)}
  void main() {
    float edge = step(127.5, aFrame);
    float frame = aFrame - edge * 128.0;
    // Frames past the end of the window shrink away; the frame being added grows in.
    float grow = clamp(uFrameMax + 1.0 - frame, 0.0, 1.0);
    vec3 world = uMid + position * uHalf;
    // Seen through camera i, frame i's own points land on their pixels whatever their depth
    // error, so the frames around the lens skip the confidence filter.
    bool atLens = uLens >= 0.0 && abs(frame - uLens) < 2.5;
    bool hidden = (aConf < uConfMin && !atLens) || frame < uFrameMin - 0.5 || grow <= 0.001 || world.y > uCutY
      || aDepth > uDepthMax || aDepth < uDepthMin || (uHideEdges > 0.5 && edge > 0.5);
    if (hidden) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }
    vec4 mv = modelViewMatrix * vec4(world, 1.0);
    // Chase view: cut away everything between the viewer and the phone (walls behind it).
    if (-mv.z < uNear) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      return;
    }
    gl_Position = projectionMatrix * mv;
    vHi = (uHighlight >= 0.0 && abs(frame - uHighlight) < 0.5) ? 1.0 : 0.0;
    gl_PointSize = clamp(uSize * uScale / max(-mv.z, 0.02) * grow * (1.0 + 0.5 * vHi), 1.0, 9.0);
    if (uMode < 0.5) vColor = color;
    else if (uMode < 1.5) vColor = depthRamp(aDepth);
    else if (uMode < 2.5) vColor = confRamp(aConf);
    else vColor = timeRamp(frame / max(uFrames - 1.0, 1.0));
  }
`;

const fragmentShader = /* glsl */ `
  varying vec3 vColor;
  varying float vHi;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = dot(c, c);
    if (d > 0.25) discard;
    vec3 col = vColor * (0.88 + 0.24 * (1.0 - d * 4.0));
    col = mix(col, vec3(1.0, 0.86, 0.55), 0.35 * vHi);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const MODE_INDEX: Record<ColorMode, number> = { rgb: 0, depth: 1, conf: 2, time: 3 };

/**
 * Seen through a camera, one frame's 22K points are spread thinly over the view, so points
 * are drawn larger there (`lens`); `chase` cuts away points nearer to the viewer than the phone.
 */
interface PointLook { lens: 'none' | 'frame' | 'clock'; lensFrame: number; chase: boolean }

function Points({ scene, settings, clock, buildUp, highlight, look }: Pick<LabCanvasProps, 'scene' | 'settings' | 'clock' | 'buildUp' | 'highlight'> & { look: PointLook }) {
  const material = useRef<ShaderMaterial>(null);
  const geometry = useMemo(() => {
    const { buffer, count } = scene;
    const g = new BufferGeometry();
    const ints = new InterleavedBuffer(new Int16Array(buffer, 0, count * 6), 6);
    const bytes = new InterleavedBuffer(new Uint8Array(buffer, 0, count * 12), 12);
    g.setAttribute('position', new InterleavedBufferAttribute(ints, 3, 0, true));
    g.setAttribute('color', new InterleavedBufferAttribute(bytes, 3, 6, true));
    g.setAttribute('aConf', new InterleavedBufferAttribute(bytes, 1, 9, true));
    g.setAttribute('aFrame', new InterleavedBufferAttribute(bytes, 1, 10, false));
    g.setAttribute('aDepth', new InterleavedBufferAttribute(bytes, 1, 11, true));
    return g;
  }, [scene]);
  const params = useMemo(() => ({
    vertexShader,
    fragmentShader,
    toneMapped: false,
    vertexColors: true,
    uniforms: {
      uMid: { value: new Vector3(...scene.meta.points.mid) },
      uHalf: { value: new Vector3(...scene.meta.points.half) },
      uConfMin: { value: 0 }, uFrameMin: { value: 0 }, uFrameMax: { value: 99 },
      uDepthMin: { value: 0 }, uDepthMax: { value: 1 }, uHideEdges: { value: 1 },
      uSize: { value: 0.02 }, uScale: { value: 500 }, uFrames: { value: scene.meta.frames.length },
      uHighlight: { value: -1 }, uMode: { value: 0 }, uCutY: { value: 1e6 }, uNear: { value: 0 }, uLens: { value: -1 },
    },
  }), [scene]);
  const phone = useRef(new Vector3());
  const spin = useRef(new Quaternion());
  useEffect(() => () => geometry.dispose(), [geometry]);
  useEffect(() => { geometry.setDrawRange(0, Math.max(1, Math.round(scene.count * settings.density))); }, [geometry, scene.count, settings.density]);

  useFrame(({ camera, size, gl }) => {
    const m = material.current;
    if (!m) return;
    const u = m.uniforms;
    const fov = (camera as PerspectiveCamera).fov ?? 50;
    u.uScale.value = ((size.height * 0.5) / Math.tan((fov * Math.PI) / 360)) * gl.getPixelRatio();
    u.uSize.value = 0.016 * settings.pointSize * (look.lens === 'none' ? 1 : 1.7);
    u.uLens.value = look.lens === 'clock' && clock ? Math.round(clock.pos) : look.lens === 'frame' ? look.lensFrame : -1;
    if (look.chase && clock) {
      poseAt(scene.cameras, clock.pos, phone.current, spin.current);
      u.uNear.value = Math.max(0, camera.position.distanceTo(phone.current) - 0.35);
    } else {
      u.uNear.value = 0;
    }
    u.uConfMin.value = 1 - settings.keepTop;
    u.uDepthMin.value = settings.depthMin;
    u.uDepthMax.value = settings.depthMax;
    u.uHideEdges.value = settings.hideEdges ? 1 : 0;
    u.uMode.value = MODE_INDEX[settings.colorMode];
    u.uFrameMin.value = settings.frameMin;
    // The ceiling cut is for looking in from outside; through a camera the photo has a ceiling.
    u.uCutY.value = settings.ceiling >= 0.999 || look.lens !== 'none' ? 1e6 : ceilingY(scene, settings.ceiling);
    if (clock && buildUp) {
      u.uFrameMax.value = Math.min(settings.frameMax, clock.pos);
      u.uHighlight.value = Math.round(clock.pos);
    } else {
      u.uFrameMax.value = settings.frameMax;
      u.uHighlight.value = clock ? Math.round(clock.pos) : highlight ?? -1;
    }
  });

  return (
    <points geometry={geometry} frustumCulled={false}>
      <shaderMaterial ref={material} args={[params]} />
    </points>
  );
}

/* ------------------------------------------------------------------ cameras */

const FRUSTUM_DEPTH = 0.34;

function frustumCorners(fovX: number, fovY: number, depth = FRUSTUM_DEPTH): Vector3[] {
  const hw = depth * Math.tan((fovX * Math.PI) / 360);
  const hh = depth * Math.tan((fovY * Math.PI) / 360);
  return [new Vector3(-hw, -hh, -depth), new Vector3(hw, -hh, -depth), new Vector3(hw, hh, -depth), new Vector3(-hw, hh, -depth)];
}

const FRUSTUM_VERTICES = 16;

function Cameras({ scene, settings, highlight, clock, buildUp, hidden }: Pick<LabCanvasProps, 'scene' | 'settings' | 'highlight' | 'clock' | 'buildUp'> & { hidden: boolean }) {
  const n = scene.cameras.length;
  const lines = useMemo(() => {
    const pos: number[] = [];
    const col: number[] = [];
    scene.cameras.forEach((cam, i) => {
      const [r, g, b] = rampRGB(TIME_STOPS, i / Math.max(1, n - 1)).map((v) => v / 255);
      const apex = cam.position;
      const corners = frustumCorners(cam.fovX, cam.fovY).map((c) => c.applyMatrix4(cam.matrix));
      corners.forEach((c, k) => {
        pos.push(apex.x, apex.y, apex.z, c.x, c.y, c.z);
        const d = corners[(k + 1) % 4];
        pos.push(c.x, c.y, c.z, d.x, d.y, d.z);
        for (let m = 0; m < 4; m++) col.push(r, g, b);
      });
    });
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3));
    return g;
  }, [scene, n]);
  useEffect(() => () => lines.dispose(), [lines]);

  // During a build-up play-through, only the cameras reached so far are drawn.
  useFrame(() => {
    const shown = clock && buildUp ? Math.min(n, Math.floor(clock.pos) + 1) : n;
    lines.setDrawRange(0, shown * FRUSTUM_VERTICES);
  });

  // Highlighted camera in the explorer: a brighter, thicker outline (play-through uses LiveCamera).
  const hi = clock ? -1 : highlight ?? -1;
  const hiPoints = useMemo(() => {
    if (hi < 0 || hi >= n) return null;
    const cam = scene.cameras[hi];
    const c = frustumCorners(cam.fovX, cam.fovY, FRUSTUM_DEPTH * 1.15).map((v) => v.applyMatrix4(cam.matrix));
    const a = cam.position;
    return [a, c[0], c[1], a, c[1], c[2], a, c[2], c[3], a, c[3], c[0]];
  }, [hi, n, scene]);

  // Looking through a camera puts every other frustum in your face, so hide them then.
  if (!settings.showCameras || hidden) return null;
  return (
    <group>
      <lineSegments geometry={lines}>
        {/* In the play-through the moving LiveCamera is the focus; past cameras stay faint. */}
        <lineBasicMaterial vertexColors transparent opacity={clock ? 0.32 : 0.85} toneMapped={false} />
      </lineSegments>
      {settings.showPhotos && <Photos scene={scene} />}
      {hiPoints && <Line points={hiPoints} color="#ffe2a8" lineWidth={2.6} />}
    </group>
  );
}

/** Each frame's picture on its camera's image plane. */
function Photos({ scene }: { scene: LoadedScene }) {
  const [textures, setTextures] = useState<(Texture | null)[]>([]);
  useEffect(() => {
    const loader = new TextureLoader();
    let alive = true;
    const loaded: Texture[] = [];
    scene.meta.frames.forEach((f, i) => {
      loader.load(scene.base + f.image, (tex) => {
        tex.colorSpace = SRGBColorSpace;
        loaded.push(tex);
        if (alive) setTextures((prev) => { const next = [...prev]; next[i] = tex; return next; });
      });
    });
    return () => { alive = false; loaded.forEach((t) => t.dispose()); };
  }, [scene]);
  return (
    <>
      {scene.cameras.map((cam, i) => {
        const tex = textures[i];
        if (!tex) return null;
        const w = 2 * FRUSTUM_DEPTH * Math.tan((cam.fovX * Math.PI) / 360);
        const h = 2 * FRUSTUM_DEPTH * Math.tan((cam.fovY * Math.PI) / 360);
        return (
          <group key={i} matrix={cam.matrix} matrixAutoUpdate={false}>
            <mesh position={[0, 0, -FRUSTUM_DEPTH]}>
              <planeGeometry args={[w, h]} />
              <meshBasicMaterial map={tex} side={DoubleSide} transparent opacity={0.92} toneMapped={false} />
            </mesh>
          </group>
        );
      })}
    </>
  );
}

/** The phone's path; during a build-up play-through, only the part travelled so far. */
function Path({ scene, clock, buildUp }: { scene: LoadedScene; clock?: FrameClock; buildUp: boolean }) {
  const n = scene.cameras.length;
  const [upTo, setUpTo] = useState(n - 1);
  const seen = useRef(n - 1);
  useFrame(() => {
    const next = clock && buildUp ? Math.min(n - 1, Math.floor(clock.pos) + 1) : n - 1;
    if (next !== seen.current) { seen.current = next; setUpTo(next); }
  });
  const last = Math.max(1, upTo);
  const points = useMemo(() => scene.cameras.slice(0, last + 1).map((c) => c.position.clone()), [scene, last]);
  const colors = useMemo(() => points.map((_, i) => rampRGB(TIME_STOPS, i / Math.max(1, n - 1)).map((v) => v / 255) as [number, number, number]), [points, n]);
  return <Line points={points} vertexColors={colors} lineWidth={2} transparent opacity={0.9} />;
}

const LIVE_DEPTH = FRUSTUM_DEPTH * 1.7;

/**
 * The phone during play-through: a frustum that glides along the interpolated poses, with the
 * input video playing on its image plane.
 */
function LiveCamera({ scene, clock, video }: { scene: LoadedScene; clock: FrameClock; video?: React.RefObject<HTMLVideoElement | null> }) {
  const group = useRef<Group>(null);
  const screen = useRef<MeshBasicMaterial>(null);
  const tmpP = useRef(new Vector3());
  const tmpQ = useRef(new Quaternion());
  const { fovX, fovY } = scene.cameras[0];
  const outline = useMemo(() => {
    const c = frustumCorners(fovX, fovY, LIVE_DEPTH);
    const a = new Vector3();
    return [a, c[0], c[1], a, c[1], c[2], a, c[2], c[3], a, c[3], c[0], c[1]];
  }, [fovX, fovY]);
  const w = 2 * LIVE_DEPTH * Math.tan((fovX * Math.PI) / 360);
  const h = 2 * LIVE_DEPTH * Math.tan((fovY * Math.PI) / 360);

  useEffect(() => {
    const el = video?.current;
    const mat = screen.current;
    if (!el || !mat) return undefined;
    const tex = new VideoTexture(el);
    tex.colorSpace = SRGBColorSpace;
    mat.map = tex;
    mat.needsUpdate = true;
    return () => { mat.map = null; tex.dispose(); };
  }, [video]);

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    poseAt(scene.cameras, clock.pos, tmpP.current, tmpQ.current);
    g.position.copy(tmpP.current);
    g.quaternion.copy(tmpQ.current);
  });

  return (
    <group ref={group}>
      <Line points={outline} color="#ffe2a8" lineWidth={2.6} />
      <mesh position={[0, 0, -LIVE_DEPTH]}>
        <planeGeometry args={[w, h]} />
        <meshBasicMaterial ref={screen} color="#ffffff" side={DoubleSide} transparent opacity={0.95} toneMapped={false} />
      </mesh>
    </group>
  );
}

function PickMarker({ scene, picked }: { scene: LoadedScene; picked: PickedPoint }) {
  const from = scene.cameras[picked.frame].position;
  return (
    <group>
      <Line points={[from, picked.point]} color="#ffc46b" lineWidth={1.6} dashed dashSize={0.06} gapSize={0.04} />
      <mesh position={picked.point}>
        <sphereGeometry args={[0.045, 18, 18]} />
        <meshBasicMaterial color="#ffc46b" toneMapped={false} />
      </mesh>
      <mesh position={picked.point}>
        <sphereGeometry args={[0.09, 18, 18]} />
        <meshBasicMaterial color="#ffc46b" transparent opacity={0.22} toneMapped={false} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ camera control */

interface Controls {
  target: Vector3;
  enabled: boolean;
  update(): void;
  addEventListener(type: 'start', fn: () => void): void;
  removeEventListener(type: 'start', fn: () => void): void;
}

const ORBIT_FOV = 40;
const CHASE_FOV = 58;
/** Chase camera offset from the phone, in scene units (the rooms are about 8 units across). */
const CHASE_BACK = 1.9;
const CHASE_UP = 2.1;
const CHASE_AHEAD = 1.5;

interface Tween { p0: Vector3; q0: Quaternion; f0: number; p1: Vector3; q1: Quaternion; f1: number; target: Vector3; start: number; dur: number }

/**
 * Moves the camera: orbit presets, "view from frame i" (exact pose, roll included, controls
 * paused until the person drags), or following the phone's path during play-through.
 */
function CameraRig({ scene, mode, clock, onUserMove }: { scene: LoadedScene; mode: CameraMode; clock?: FrameClock; onUserMove: () => void }) {
  const get = useThree((s) => s.get);
  const controlsReady = useThree((s) => Boolean(s.controls));
  const tween = useRef<Tween | null>(null);
  const tmpP = useRef(new Vector3());
  const tmpQ = useRef(new Quaternion());
  const chase = useRef({ p: new Vector3(), look: new Vector3(), wantP: new Vector3(), wantLook: new Vector3(), fwd: new Vector3() });

  useEffect(() => {
    const camera = get().camera as PerspectiveCamera;
    const controls = get().controls as unknown as Controls | null;
    if (!controls) return;
    tween.current = null;
    if (mode.kind === 'follow') {
      controls.enabled = false;
      // The chase camera eases in from wherever the view is now.
      chase.current.p.copy(camera.position);
      chase.current.look.copy(camera.position).add(new Vector3(0, 0, -2).applyQuaternion(camera.quaternion));
      return;
    }
    if (mode.kind === 'orbit' && mode.preset === 'free') {
      // Carry on from wherever the camera is now.
      controls.target.copy(camera.position).add(new Vector3(0, 0, -1.6).applyQuaternion(camera.quaternion));
      if (Math.abs(camera.fov - ORBIT_FOV) > 0.01) { camera.fov = ORBIT_FOV; camera.updateProjectionMatrix(); }
      controls.enabled = true;
      controls.update();
      return;
    }
    const centre = new Vector3(0, scene.floorY + 1.3, 0);
    const radius = scene.radius * 1.05;
    let p1: Vector3;
    let q1: Quaternion;
    let f1 = ORBIT_FOV;
    let target: Vector3;
    if (mode.kind === 'frame') {
      const cam = scene.cameras[mode.index];
      p1 = cam.position.clone();
      q1 = cam.quaternion.clone();
      f1 = cam.fovY;
      target = p1.clone().add(new Vector3(0, 0, -1.6).applyQuaternion(q1));
    } else {
      const dir = mode.preset === 'top' ? new Vector3(0.0001, 1, 0.02) : new Vector3(0.72, 1.05, 1);
      p1 = centre.clone().addScaledVector(dir.normalize(), radius * 2.5);
      const m = new PerspectiveCamera();
      m.position.copy(p1);
      m.lookAt(centre);
      q1 = m.quaternion.clone();
      target = centre;
    }
    controls.enabled = false;
    tween.current = { p0: camera.position.clone(), q0: camera.quaternion.clone(), f0: camera.fov, p1, q1, f1, target, start: performance.now(), dur: 1100 };
  }, [mode, scene, get, controlsReady]);

  useEffect(() => {
    const controls = get().controls as unknown as Controls | null;
    if (!controls) return undefined;
    const fn = () => { tween.current = null; onUserMove(); };
    controls.addEventListener('start', fn);
    return () => controls.removeEventListener('start', fn);
  }, [get, controlsReady, onUserMove]);

  useFrame((_, delta) => {
    const camera = get().camera as PerspectiveCamera;
    const controls = get().controls as unknown as Controls | null;
    if (mode.kind === 'follow' && clock) {
      const { fovY } = poseAt(scene.cameras, clock.pos, tmpP.current, tmpQ.current);
      if (mode.view === 'phone') {
        camera.position.copy(tmpP.current);
        camera.quaternion.copy(tmpQ.current);
        if (Math.abs(camera.fov - fovY) > 0.01) { camera.fov = fovY; camera.updateProjectionMatrix(); }
        return;
      }
      // Chase: behind and above the phone along its horizontal heading, smoothed so the
      // small shakes of a hand-held video don't shake the view.
      const c = chase.current;
      c.fwd.set(0, 0, -1).applyQuaternion(tmpQ.current).setY(0);
      if (c.fwd.lengthSq() < 1e-6) c.fwd.set(0, 0, -1);
      c.fwd.normalize();
      c.wantP.copy(tmpP.current).addScaledVector(c.fwd, -CHASE_BACK).setY(tmpP.current.y + CHASE_UP);
      c.wantLook.copy(tmpP.current).addScaledVector(c.fwd, CHASE_AHEAD).setY(tmpP.current.y - 0.6);
      const a = 1 - Math.exp(-Math.min(delta, 0.1) / 0.32);
      c.p.lerp(c.wantP, a);
      c.look.lerp(c.wantLook, a);
      camera.position.copy(c.p);
      camera.lookAt(c.look);
      if (Math.abs(camera.fov - CHASE_FOV) > 0.01) { camera.fov += (CHASE_FOV - camera.fov) * a; camera.updateProjectionMatrix(); }
      return;
    }
    const tw = tween.current;
    if (!tw) return;
    const raw = Math.min(1, (performance.now() - tw.start) / tw.dur);
    const k = raw < 0.5 ? 4 * raw ** 3 : 1 - (-2 * raw + 2) ** 3 / 2;
    camera.position.lerpVectors(tw.p0, tw.p1, k);
    camera.quaternion.slerpQuaternions(tw.q0, tw.q1, k);
    camera.fov = tw.f0 + (tw.f1 - tw.f0) * k;
    camera.updateProjectionMatrix();
    if (raw >= 1) {
      tween.current = null;
      if (controls) {
        controls.target.copy(tw.target);
        // "View from frame" keeps the exact pose; the page switches to free orbit on the next drag.
        if (mode.kind !== 'frame') { controls.enabled = true; controls.update(); }
      }
    }
  });
  return null;
}

/* ------------------------------------------------------------------ canvas */

export default function LabCanvas({ scene, settings, cameraMode, clock, buildUp = false, highlight, video, picked, active, onUserMove }: LabCanvasProps) {
  const throughLens = cameraMode.kind === 'frame' || (cameraMode.kind === 'follow' && cameraMode.view === 'phone');
  const look = useMemo<PointLook>(() => ({
    lens: cameraMode.kind === 'frame' ? 'frame' : throughLens ? 'clock' : 'none',
    lensFrame: cameraMode.kind === 'frame' ? cameraMode.index : -1,
    chase: cameraMode.kind === 'follow' && cameraMode.view === 'chase',
  }), [throughLens, cameraMode]);
  return (
    <Canvas
      className="lab-canvas"
      dpr={[1, 1.6]}
      frameloop={active ? 'always' : 'never'}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false }}
      camera={{ fov: ORBIT_FOV, near: 0.02, far: 200, position: [8, 9, 9] }}
    >
      <Points scene={scene} settings={settings} clock={clock} buildUp={buildUp} highlight={highlight} look={look} />
      <Cameras scene={scene} settings={settings} highlight={highlight} clock={clock} buildUp={buildUp} hidden={throughLens} />
      {clock && !throughLens && <LiveCamera scene={scene} clock={clock} video={video} />}
      {/* Seen through a camera, the path runs through the lens and cuts across the view. */}
      {settings.showPath && !throughLens && <Path scene={scene} clock={clock} buildUp={buildUp} />}
      {picked && <PickMarker scene={scene} picked={picked} />}
      {settings.showGrid && (
        <Grid
          position={[0, scene.floorY - 0.01, 0]}
          args={[40, 40]}
          cellSize={0.5}
          sectionSize={2.5}
          cellThickness={0.5}
          sectionThickness={0.9}
          cellColor="#1d2942"
          sectionColor="#2f4470"
          fadeDistance={26}
          fadeStrength={1.6}
          infiniteGrid
        />
      )}
      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.09}
        minDistance={0.2}
        maxDistance={40}
        autoRotate={settings.autoRotate && cameraMode.kind === 'orbit'}
        autoRotateSpeed={0.6}
      />
      <CameraRig scene={scene} mode={cameraMode} clock={clock} onUserMove={onUserMove} />
    </Canvas>
  );
}
