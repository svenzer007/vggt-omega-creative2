import { Box, Camera, Crosshair, Eye, Film, Gauge, Grid3x3, Image as ImageIcon, Layers, Map as MapIcon, Pause, Play, RotateCcw, Rotate3d, Route, SkipBack, Sparkles } from 'lucide-react';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FrameClock } from './data/clock';
import { pickPoint } from './data/pick';
import { LAB_SCENES, loadScene, sceneDir, type LoadedScene } from './data/scene';
import { framePosition, nearestFrame } from './data/timeline';
import { FrameInspector } from './panels/FrameInspector';
import { CONF_STOPS, DEPTH_STOPS, TIME_STOPS, rampCss, timeCss } from './viewer/colors';
import type { CameraMode, ColorMode, PickedPoint, ViewSettings } from './viewer/LabCanvas';

/** How the 3D side of the play-through is framed. */
type VideoView = 'chase' | 'phone' | 'free';
import { ceilingY } from './viewer/ceiling';

const LabCanvas = lazy(() => import('./viewer/LabCanvas'));

type Tab = 'explore' | 'video';

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

const defaultSettings = (frames: number): ViewSettings => ({
  colorMode: 'rgb', keepTop: 0.6, hideEdges: true, depthMin: 0, depthMax: 1,
  frameMin: 0, frameMax: frames - 1, ceiling: 0.92, pointSize: 1, density: 1,
  showCameras: true, showPhotos: false, showPath: true, showGrid: true, autoRotate: false,
});

const VIEW_LABEL: Record<VideoView, string> = {
  chase: 'following the estimated camera',
  phone: 'seen through the estimated camera',
  free: 'free orbit, drag to look around',
};

const COLOR_OPTIONS: readonly [ColorMode, string][] = [['rgb', 'Photo'], ['depth', 'Depth'], ['conf', 'Confidence'], ['time', 'Time']];
const LEGEND: Record<ColorMode, { css: string; lo: string; hi: string } | null> = {
  rgb: null,
  depth: { css: rampCss(DEPTH_STOPS), lo: 'near', hi: 'far' },
  conf: { css: rampCss(CONF_STOPS), lo: 'low', hi: 'high' },
  time: { css: rampCss(TIME_STOPS), lo: 'first frame', hi: 'last frame' },
};

/* ------------------------------------------------------------------ small controls */

function Range({ label, value, min, max, step, format, onChange, hint }: { label: string; value: number; min: number; max: number; step: number; format: (v: number) => string; onChange: (v: number) => void; hint?: string }) {
  return (
    <label className="lab-range">
      <span>{label}<output>{format(value)}</output></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      {hint && <small>{hint}</small>}
    </label>
  );
}

function Toggle({ label, icon: Icon, on, onChange }: { label: string; icon: typeof Eye; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" className={`lab-toggle${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => onChange(!on)}>
      <Icon size={14} aria-hidden="true" />{label}
    </button>
  );
}

function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div className="lab-seg" role="radiogroup" aria-label={label}>
      {options.map(([id, text]) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} className={value === id ? 'is-active' : ''} onClick={() => onChange(id)}>{text}</button>
      ))}
    </div>
  );
}

function Legend({ mode }: { mode: ColorMode }) {
  const l = LEGEND[mode];
  if (!l) return null;
  return <div className="lab-legend"><i style={{ background: l.css }} /><span>{l.lo}</span><span>{l.hi}</span></div>;
}

/* ------------------------------------------------------------------ frame strip */

function FrameStrip({ scene, current, onSelect }: { scene: LoadedScene; current: number; onSelect: (i: number) => void }) {
  const strip = useRef<HTMLDivElement>(null);
  // Center the current thumbnail by scrolling the strip only; scrollIntoView would also
  // scroll the page (on load, and every frame change during playback).
  useEffect(() => {
    const box = strip.current;
    const el = box?.children[current] as HTMLElement | undefined;
    if (!box || !el) return;
    box.scrollTo?.({ left: el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2, behavior: 'smooth' });
  }, [current]);
  const n = scene.meta.frames.length;
  return (
    <div className="frame-strip" ref={strip} role="listbox" aria-label="Frames given to the model">
      {scene.meta.frames.map((f, i) => (
        <button
          key={f.image}
          type="button"
          role="option"
          aria-selected={i === current}
          className={i === current ? 'is-current' : ''}
          onClick={() => onSelect(i)}
          style={{ '--tick': timeCss(i / Math.max(1, n - 1)) } as React.CSSProperties}
          title={`Frame ${i + 1} · ${f.t.toFixed(1)} s`}
        >
          <img src={scene.base + f.image} alt="" loading="lazy" />
          <span>{i + 1}</span>
        </button>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ transport (video mode) */

/** The <video> element is the play-through's source of truth; these helpers drive it. */
const seekVideo = (v: HTMLVideoElement, t: number) => { v.currentTime = Math.max(0, Math.min(v.duration || t, t)); };
const toggleVideo = (v: HTMLVideoElement) => {
  if (!v.paused) { v.pause(); return; }
  if (v.ended) v.currentTime = 0;
  void v.play();
};
const setVideoRate = (v: HTMLVideoElement, rate: number) => { v.playbackRate = rate; };

const VIDEO_VIEWS: readonly [VideoView, string][] = [['chase', 'Chase'], ['phone', 'Phone’s view'], ['free', 'Free orbit']];

function Transport({ scene, video, clock, buildUp, setBuildUp }: {
  scene: LoadedScene; video: React.RefObject<HTMLVideoElement | null>; clock: FrameClock;
  buildUp: boolean; setBuildUp: (v: boolean) => void;
}) {
  const [playing, setPlaying] = useState(false);
  const [rate, setRate] = useState(1);
  const fill = useRef<HTMLDivElement>(null);
  const timeText = useRef<HTMLSpanElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const { duration, frames } = scene.meta;

  useEffect(() => clock.subscribe(() => {
    const v = video.current;
    if (!v) return;
    const k = Math.min(1, v.currentTime / duration);
    if (fill.current) fill.current.style.transform = `scaleX(${k})`;
    if (timeText.current) timeText.current.textContent = `${v.currentTime.toFixed(1)} / ${duration.toFixed(1)} s`;
  }), [clock, video, duration]);

  useEffect(() => {
    const v = video.current;
    if (!v) return undefined;
    const sync = () => setPlaying(!v.paused);
    v.addEventListener('play', sync);
    v.addEventListener('pause', sync);
    v.addEventListener('ended', sync);
    return () => { v.removeEventListener('play', sync); v.removeEventListener('pause', sync); v.removeEventListener('ended', sync); };
  }, [video]);

  const seek = (clientX: number) => {
    const r = track.current?.getBoundingClientRect();
    const v = video.current;
    if (!r || !v) return;
    seekVideo(v, ((clientX - r.left) / r.width) * duration);
  };
  const toggle = () => { if (video.current) toggleVideo(video.current); };

  return (
    <div className="transport">
      <button type="button" className="transport-play" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>
        {playing ? <Pause size={18} aria-hidden="true" /> : <Play size={18} aria-hidden="true" />}
      </button>
      <button type="button" className="transport-icon" onClick={() => { if (video.current) seekVideo(video.current, 0); }} aria-label="Back to start"><SkipBack size={15} aria-hidden="true" /></button>
      <div
        ref={track}
        className="transport-track"
        role="slider"
        tabIndex={0}
        aria-label="Video position"
        aria-valuemin={0}
        aria-valuemax={duration}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); seek(e.clientX); }}
        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) seek(e.clientX); }}
        onKeyDown={(e) => {
          const v = video.current;
          if (!v) return;
          if (e.key === 'ArrowRight') { seekVideo(v, v.currentTime + 1); e.preventDefault(); }
          if (e.key === 'ArrowLeft') { seekVideo(v, v.currentTime - 1); e.preventDefault(); }
          if (e.key === ' ') { toggle(); e.preventDefault(); }
        }}
      >
        <div className="transport-rail"><div ref={fill} className="transport-fill" /></div>
        {frames.map((f, i) => (
          <i key={f.image} style={{ left: `${(f.t / duration) * 100}%`, background: timeCss(i / Math.max(1, frames.length - 1)) }} />
        ))}
      </div>
      <span ref={timeText} className="transport-time">0.0 / {duration.toFixed(1)} s</span>
      <Segmented label="Playback speed" value={String(rate) as '0.5' | '1'} options={[['0.5', '½×'], ['1', '1×']] as const} onChange={(v) => { setRate(Number(v)); if (video.current) setVideoRate(video.current, Number(v)); }} />
      <Toggle label="Build up" icon={Layers} on={buildUp} onChange={setBuildUp} />
    </div>
  );
}

/* ------------------------------------------------------------------ workspace */

export function LabWorkspace() {
  const [sceneId, setSceneId] = useState(LAB_SCENES[0].id);
  const [scene, setScene] = useState<LoadedScene | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('explore');
  const [settings, setSettings] = useState<ViewSettings>(defaultSettings(40));
  const [cameraMode, setCameraMode] = useState<CameraMode>({ kind: 'orbit', preset: 'default', token: 0 });
  const [selected, setSelected] = useState(0);
  const [picked, setPicked] = useState<PickedPoint | null>(null);
  const [overlay, setOverlay] = useState(0.5);
  const [videoView, setVideoView] = useState<VideoView>('chase');
  const [buildUp, setBuildUp] = useState(true);
  const [active, setActive] = useState(true);
  const webgl = useMemo(() => hasWebGL(), []);
  const [clock] = useState(() => new FrameClock());
  const video = useRef<HTMLVideoElement>(null);
  const shell = useRef<HTMLElement>(null);
  const info = LAB_SCENES.find((s) => s.id === sceneId)!;

  const chooseScene = (id: string) => {
    if (id === sceneId) return;
    video.current?.pause();
    setScene(null); setError(null); setProgress(0); setPicked(null); setSelected(0);
    setSceneId(id);
  };

  // Load the selected scene (its points.bin is ~11 MB, so show progress).
  useEffect(() => {
    let alive = true;
    loadScene(sceneId, (k) => { if (alive) setProgress(k); })
      .then((s) => {
        if (!alive) return;
        setScene(s);
        setSettings(defaultSettings(s.meta.frames.length));
        setCameraMode({ kind: 'orbit', preset: 'default', token: Date.now() });
      })
      .catch((e: unknown) => { if (alive) setError(e instanceof Error ? e.message : String(e)); });
    return () => { alive = false; };
  }, [sceneId]);

  // Pause rendering when the workspace is off screen.
  useEffect(() => {
    const el = shell.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([e]) => setActive(e.isIntersecting), { threshold: 0.02 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Video mode: drive the shared clock from the video every animation frame.
  useEffect(() => {
    if (tab !== 'video' || !scene) return undefined;
    const times = scene.meta.frames.map((f) => f.t);
    let raf = 0;
    let last = -1;
    const loop = () => {
      const v = video.current;
      if (v) {
        const pos = framePosition(times, v.currentTime);
        clock.set(pos, !v.paused);
        const near = nearestFrame(times, v.currentTime);
        if (near !== last) { last = near; setSelected(near); }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [tab, scene, clock]);

  const videoCamera = (view: VideoView): CameraMode => (view === 'free' ? { kind: 'orbit', preset: 'free', token: Date.now() } : { kind: 'follow', view });
  const changeTab = (next: Tab) => {
    setTab(next);
    setCameraMode(next === 'video' ? videoCamera(videoView) : { kind: 'orbit', preset: 'default', token: Date.now() });
  };
  const changeVideoView = (view: VideoView) => {
    setVideoView(view);
    setCameraMode(videoCamera(view));
  };

  const update = useCallback(<K extends keyof ViewSettings>(key: K, value: ViewSettings[K]) => setSettings((s) => ({ ...s, [key]: value })), []);
  const onUserMove = useCallback(() => undefined, []);
  // Leaving a fixed viewpoint ("view from frame" or follow mode) as soon as the person drags.
  const releaseView = () => {
    if (cameraMode.kind === 'frame') setCameraMode({ kind: 'orbit', preset: 'free', token: Date.now() });
    if (cameraMode.kind === 'follow') changeVideoView('free');
  };
  const selectFrame = (i: number) => {
    setSelected(i);
    if (tab === 'video' && video.current && scene) seekVideo(video.current, scene.meta.frames[i].t);
  };
  const viewFrom = (i: number) => { setSelected(i); setCameraMode({ kind: 'frame', index: i, token: Date.now() }); };
  const onPick = (frame: number, u: number, v: number, depthByte: number) => {
    if (!scene) return;
    const { point } = pickPoint(scene.meta, scene.cameras[frame], frame, u, v, depthByte);
    setPicked({ frame, point });
  };

  const n = scene?.meta.frames.length ?? 40;
  const shown = useMemo(() => {
    if (!scene) return 0;
    // Count points that pass the current filters (on a 1-in-8 sample, scaled up).
    const bytes = new Uint8Array(scene.buffer);
    const ints = new Int16Array(scene.buffer, 0, scene.count * 6);
    const cut = settings.ceiling >= 0.999 ? Infinity : ceilingY(scene, settings.ceiling);
    const { mid, half } = scene.meta.points;
    const total = Math.round(scene.count * settings.density);
    let keep = 0;
    for (let i = 0; i < total; i += 8) {
      const o = i * 12;
      const fb = bytes[o + 10];
      const edge = fb >= 128;
      const fr = edge ? fb - 128 : fb;
      const d = bytes[o + 11] / 255;
      if (bytes[o + 9] / 255 < 1 - settings.keepTop) continue;
      if (fr < settings.frameMin || fr > settings.frameMax) continue;
      if (d < settings.depthMin || d > settings.depthMax) continue;
      if (settings.hideEdges && edge) continue;
      if ((ints[i * 6 + 1] / 32767) * half[1] + mid[1] > cut) continue;
      keep += 1;
    }
    return keep * 8;
  }, [scene, settings]);

  const canvas = scene && webgl ? (
    <Suspense fallback={<div className="lab-loading"><span className="lab-spinner" />Loading the 3D viewer…</div>}>
      <LabCanvas
        scene={scene}
        settings={settings}
        cameraMode={cameraMode}
        clock={tab === 'video' ? clock : undefined}
        buildUp={tab === 'video' && buildUp}
        highlight={tab === 'explore' ? selected : null}
        video={tab === 'video' ? video : undefined}
        picked={picked}
        active={active}
        onUserMove={onUserMove}
      />
    </Suspense>
  ) : null;

  return (
    <section ref={shell} className="lab-shell" aria-labelledby="lab-workspace-title">
      <div className="lab-scenes" role="radiogroup" aria-label="Choose a scene">
        {LAB_SCENES.map((s) => (
          <button key={s.id} type="button" role="radio" aria-checked={s.id === sceneId} className={`lab-scene${s.id === sceneId ? ' is-active' : ''}`} onClick={() => chooseScene(s.id)}>
            <img src={`${sceneDir(s.id)}poster.jpg`} alt="" />
            <span><strong>{s.title}</strong><small>{s.blurb}</small></span>
          </button>
        ))}
      </div>

      <div className="lab-frame">
        <header className="lab-bar">
          <div>
            <h2 id="lab-workspace-title">{info.title}</h2>
            {scene && (
              <ul className="lab-chips" aria-label="Reconstruction facts">
                <li><Film size={13} aria-hidden="true" />{scene.meta.duration.toFixed(1)} s video → {n} frames</li>
                <li><Box size={13} aria-hidden="true" />{(scene.count / 1e6).toFixed(2)} M points</li>
                <li><Gauge size={13} aria-hidden="true" />{scene.meta.runtime.seconds.toFixed(1)} s to reconstruct</li>
                <li><Camera size={13} aria-hidden="true" />lens ≈ {Math.round(scene.meta.frames[0].fovX)}° wide</li>
              </ul>
            )}
          </div>
          <Segmented label="Workspace view" value={tab} options={[['explore', 'Explore in 3D'], ['video', 'Video ⇄ 3D']] as const} onChange={changeTab} />
        </header>

        {error && <div className="lab-error">Could not load this scene ({error}).</div>}
        {!webgl && <div className="lab-error">The 3D viewer needs WebGL, which this browser has turned off. The frame inspector below still works.</div>}

        {tab === 'explore' ? (
          <div className="lab-main">
            <div className="lab-view" onPointerDown={releaseView}>
              {canvas}
              {!scene && !error && <LoadingVeil progress={progress} />}
              {scene && cameraMode.kind === 'frame' && overlay > 0 && (
                <img className="lab-photo-overlay" src={scene.base + scene.meta.frames[cameraMode.index].image} alt="" style={{ opacity: overlay }} />
              )}
              <div className="lab-view-tools" onPointerDown={(e) => e.stopPropagation()}>
                <button type="button" onClick={() => setCameraMode({ kind: 'orbit', preset: 'default', token: Date.now() })}><RotateCcw size={14} aria-hidden="true" />Reset view</button>
                <button type="button" onClick={() => setCameraMode({ kind: 'orbit', preset: 'top', token: Date.now() })}><MapIcon size={14} aria-hidden="true" />Top view</button>
                <button type="button" onClick={() => viewFrom(selected)}><Camera size={14} aria-hidden="true" />View from frame {selected + 1}</button>
              </div>
              {cameraMode.kind === 'frame' && scene && (
                <div className="lab-overlay-ctl" onPointerDown={(e) => e.stopPropagation()}>
                  <Range label="Photo over 3D" value={overlay} min={0} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={setOverlay} />
                  <small>Seen from camera {cameraMode.index + 1}’s estimated pose. Drag to leave.</small>
                </div>
              )}
              <Legend mode={settings.colorMode} />
            </div>
            <aside className="lab-controls" aria-label="Viewer settings">
              <div className="lab-group">
                <span className="lab-kicker">Color points by</span>
                <Segmented label="Color points by" value={settings.colorMode} options={COLOR_OPTIONS} onChange={(v) => update('colorMode', v)} />
              </div>
              <div className="lab-group">
                <span className="lab-kicker">Filter</span>
                <Range label="Keep most confident" value={settings.keepTop} min={0.05} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => update('keepTop', v)} hint="Ranks every point by the model's own confidence." />
                <Range label="Nearest depth" value={settings.depthMin} min={0} max={0.95} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => update('depthMin', Math.min(v, settings.depthMax - 0.05))} />
                <Range label="Farthest depth" value={settings.depthMax} min={0.05} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => update('depthMax', Math.max(v, settings.depthMin + 0.05))} hint="Clips points by their distance from the camera that saw them." />
                <Range label="First frame" value={settings.frameMin} min={0} max={n - 1} step={1} format={(v) => `${v + 1}`} onChange={(v) => update('frameMin', Math.min(v, settings.frameMax))} />
                <Range label="Last frame" value={settings.frameMax} min={0} max={n - 1} step={1} format={(v) => `${v + 1}`} onChange={(v) => update('frameMax', Math.max(v, settings.frameMin))} />
                <Range label="Cut away the ceiling" value={settings.ceiling} min={0.3} max={1} step={0.01} format={(v) => (v >= 0.999 ? 'off' : `${Math.round(v * 100)}% up`)} onChange={(v) => update('ceiling', v)} hint="A dollhouse view: hides points above this height." />
                <Toggle label="Remove depth-edge points" icon={Sparkles} on={settings.hideEdges} onChange={(v) => update('hideEdges', v)} />
              </div>
              <div className="lab-group">
                <span className="lab-kicker">Display</span>
                <Range label="Point size" value={settings.pointSize} min={0.4} max={2.5} step={0.05} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => update('pointSize', v)} />
                <Range label="Density" value={settings.density} min={0.1} max={1} step={0.05} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => update('density', v)} />
                <div className="lab-toggles">
                  <Toggle label="Cameras" icon={Camera} on={settings.showCameras} onChange={(v) => update('showCameras', v)} />
                  <Toggle label="Photos" icon={ImageIcon} on={settings.showPhotos} onChange={(v) => update('showPhotos', v)} />
                  <Toggle label="Path" icon={Route} on={settings.showPath} onChange={(v) => update('showPath', v)} />
                  <Toggle label="Floor grid" icon={Grid3x3} on={settings.showGrid} onChange={(v) => update('showGrid', v)} />
                  <Toggle label="Auto-rotate" icon={Rotate3d} on={settings.autoRotate} onChange={(v) => update('autoRotate', v)} />
                </div>
              </div>
              <p className="lab-count"><Eye size={13} aria-hidden="true" />Showing ≈ {(shown / 1000).toFixed(0)}K of {scene ? (scene.count / 1000).toFixed(0) : '…'}K points</p>
              <button type="button" className="lab-reset" onClick={() => setSettings(defaultSettings(n))}><RotateCcw size={13} aria-hidden="true" />Reset settings</button>
            </aside>
          </div>
        ) : (
          <>
            <div className="lab-split">
              <div className="lab-video">
                {scene && (
                  <video
                    ref={video}
                    src={scene.base + scene.meta.video}
                    poster={scene.base + scene.meta.poster}
                    muted
                    playsInline
                    preload="auto"
                    aria-label={`Input video: ${info.title}`}
                  />
                )}
                <span className="lab-pane-label">Input video</span>
              </div>
              <div className="lab-view" onPointerDown={releaseView}>
                {canvas}
                {!scene && !error && <LoadingVeil progress={progress} />}
                <span className="lab-pane-label">VGGT-Ω reconstruction · {VIEW_LABEL[videoView]}</span>
                <div className="lab-view-tools is-bottom" onPointerDown={(e) => e.stopPropagation()}>
                  <Segmented label="3D camera" value={videoView} options={VIDEO_VIEWS} onChange={changeVideoView} />
                </div>
                <Legend mode={settings.colorMode} />
              </div>
            </div>
            {scene && (
              <div className="lab-video-bar">
                <Transport scene={scene} video={video} clock={clock} buildUp={buildUp} setBuildUp={setBuildUp} />
                <div className="lab-video-settings">
                  <Segmented label="Color points by" value={settings.colorMode} options={COLOR_OPTIONS} onChange={(v) => update('colorMode', v)} />
                  <Range label="Keep most confident" value={settings.keepTop} min={0.05} max={1} step={0.01} format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => update('keepTop', v)} />
                  <Range label="Point size" value={settings.pointSize} min={0.4} max={2.5} step={0.05} format={(v) => `${v.toFixed(2)}×`} onChange={(v) => update('pointSize', v)} />
                </div>
              </div>
            )}
          </>
        )}

        {scene && (
          <>
            <div className="lab-strip-head">
              <span className="lab-kicker">The {n} frames VGGT-Ω received</span>
              <small>{tab === 'video' ? 'Click a frame to jump the video there.' : 'Click a frame to inspect it; “View from frame” puts you at its estimated camera.'}</small>
              {picked && <button type="button" className="lab-clear" onClick={() => setPicked(null)}><Crosshair size={13} aria-hidden="true" />Clear 3D marker</button>}
            </div>
            <FrameStrip scene={scene} current={selected} onSelect={selectFrame} />
            <FrameInspector scene={scene} frame={selected} onPick={onPick} />
          </>
        )}
      </div>

      <aside className="lab-notes" aria-label={`Notes on the ${info.title} capture`}>
        <span className="lab-kicker">What to notice in this capture</span>
        <ul>{info.notes.map((note) => <li key={note}>{note}</li>)}</ul>
      </aside>
    </section>
  );
}

function LoadingVeil({ progress }: { progress: number }) {
  return (
    <div className="lab-loading" role="status">
      <span className="lab-spinner" />
      Loading the reconstruction · {Math.round(progress * 100)}%
      <span className="lab-loading-bar"><i style={{ width: `${progress * 100}%` }} /></span>
    </div>
  );
}
