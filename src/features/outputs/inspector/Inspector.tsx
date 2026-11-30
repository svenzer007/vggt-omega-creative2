import { ArrowRight, Box, MousePointerClick } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { KeyboardEvent, PointerEvent } from 'react';
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { CONF_STOPS, DEPTH_STOPS, cameraCenter, matVec, pixelRay, project, scale, sub, transpose, viewingDirection } from '../geometry';
import type { Vec3 } from '../geometry';
import { confAtPercentile, confPercentile } from '../data/loadSample';
import type { Sample, SampleFrame } from '../data/types';
import { useSample } from '../data/useSample';
import type { ColorMode } from './colors';
import { FRAME_COLORS, frameImage, rampCss, validDepth } from './colors';
import '../outputs.css';

const PointCloudViewer = lazy(() => import('./PointCloudViewer'));

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

const n3 = (x: number) => (Math.abs(x) < 5e-4 ? '0.000' : x.toFixed(3));
const v3 = (v: readonly number[]) => `(${v.map(n3).join(', ')})`;
const deg = (r: number) => `${((r * 180) / Math.PI).toFixed(1)}°`;
const camOf = (f: SampleFrame) => ({ name: f.label, R: f.R, t: f.t, K: f.K });

interface Pick { frame: number; u: number; v: number }
type Panel = 'rgb' | 'depth' | 'conf';
const PANELS: { key: Panel; label: string }[] = [
  { key: 'rgb', label: 'Input image' },
  { key: 'depth', label: 'Depth map' },
  { key: 'conf', label: 'Confidence map' },
];

function defaultPick(s: Sample): Pick {
  if (s.placeholder) return { frame: 0, u: 214, v: 120 };
  return { frame: 0, u: Math.round(s.width * 0.55), v: Math.round(s.height * 0.55) };
}

export function Inspector() {
  const { sample, error } = useSample();
  if (!sample) return <div className="out-inspector out-loading" role="status">Loading the sample…</div>;
  return <InspectorBody key={sample.name} sample={sample} error={error} />;
}

function InspectorBody({ sample, error }: { sample: Sample; error: string | null }) {
  const { width: W, height: H, frames } = sample;
  const [frameIdx, setFrameIdx] = useState(0);
  const [pick, setPick] = useState<Pick>(() => defaultPick(sample));
  const [mode, setMode] = useState<ColorMode>('rgb');
  const [thrPct, setThrPct] = useState(0);
  const webgl = useMemo(() => hasWebGL(), []);
  const canvases = useRef<Record<Panel, HTMLCanvasElement | null>>({ rgb: null, depth: null, conf: null });

  const frame = frames[frameIdx];
  const threshold = confAtPercentile(sample, thrPct);

  /* ----- geometry for the picked pixel ----- */
  const sel = useMemo(() => {
    const f = frames[pick.frame];
    const i = pick.v * W + pick.u;
    const d = f.depth[i];
    const valid = validDepth(d);
    const ray = pixelRay(f.K, pick.u, pick.v);
    const Xc = scale(ray, valid ? d : 0);
    const Xw = matVec(transpose(f.R), sub(Xc, f.t));
    const c = f.conf[i];
    const pm = f.points ? ([f.points[i * 3], f.points[i * 3 + 1], f.points[i * 3 + 2]] as Vec3) : null;
    const others = frames.map((g, j) => {
      if (j === pick.frame || !valid) return null;
      const p = project(camOf(g), Xw);
      const inside = p.inFront && p.u >= 0 && p.v >= 0 && p.u <= W - 1 && p.v <= H - 1;
      if (!inside) return { j, inside, u: p.u, v: p.v, z: p.Xc[2], dj: NaN, rel: NaN };
      const dj = g.depth[Math.round(p.v) * W + Math.round(p.u)];
      return { j, inside, u: p.u, v: p.v, z: p.Xc[2], dj, rel: Math.abs(dj - p.Xc[2]) / p.Xc[2] };
    });
    return { f, d, valid, ray, Xc, Xw, c, pct: confPercentile(sample, c), pm, others };
  }, [frames, pick, W, H, sample]);

  /* ----- draw the three panels ----- */
  useEffect(() => {
    for (const { key } of PANELS) {
      const cv = canvases.current[key];
      const ctx = cv?.getContext?.('2d');
      if (!ctx) continue;
      let data = frameImage(sample, frame, key);
      if (key === 'conf' && thrPct > 0) {
        data = new Uint8ClampedArray(data);
        for (let i = 0; i < W * H; i += 1) if (frame.conf[i] < threshold) { data[i * 4] *= 0.22; data[i * 4 + 1] *= 0.22; data[i * 4 + 2] *= 0.22; }
      }
      ctx.putImageData(new ImageData(new Uint8ClampedArray(data), W, H), 0, 0);
      if (pick.frame !== frameIdx) continue;
      const r = Math.max(4, W / 55);
      ctx.lineWidth = Math.max(1, W / 320);
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(pick.u + 0.5, pick.v + 0.5, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#ff8270';
      ctx.beginPath();
      ctx.moveTo(pick.u + 0.5, pick.v - r * 2.2); ctx.lineTo(pick.u + 0.5, pick.v - r * 0.5);
      ctx.moveTo(pick.u + 0.5, pick.v + r * 0.5 + 1); ctx.lineTo(pick.u + 0.5, pick.v + r * 2.2);
      ctx.moveTo(pick.u - r * 2.2, pick.v + 0.5); ctx.lineTo(pick.u - r * 0.5, pick.v + 0.5);
      ctx.moveTo(pick.u + r * 0.5 + 1, pick.v + 0.5); ctx.lineTo(pick.u + r * 2.2, pick.v + 0.5);
      ctx.stroke();
    }
  }, [sample, frame, frameIdx, pick, thrPct, threshold, W, H]);

  /* ----- interaction ----- */
  const pickAt = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const u = Math.min(W - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * W)));
    const v = Math.min(H - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * H)));
    setPick({ frame: frameIdx, u, v });
  };
  const onKey = (e: KeyboardEvent<HTMLCanvasElement>) => {
    const s = e.shiftKey ? 10 : 2;
    const m: Record<string, [number, number]> = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] };
    const d = m[e.key]; if (!d) return;
    e.preventDefault();
    const base = pick.frame === frameIdx ? pick : { frame: frameIdx, u: W >> 1, v: H >> 1 };
    setPick({ frame: frameIdx, u: Math.min(W - 1, Math.max(0, base.u + d[0])), v: Math.min(H - 1, Math.max(0, base.v + d[1])) });
  };
  /** Switching frame keeps the same 3D point selected when the new frame sees it. */
  const showFrame = (j: number) => {
    setFrameIdx(j);
    const o = sel.others[j];
    if (o && o.inside && o.rel < 0.05) setPick({ frame: j, u: Math.round(o.u), v: Math.round(o.v) });
  };

  const f = sel.f;
  const C = cameraCenter(camOf(f));
  const dir = viewingDirection(camOf(f));
  const kept = !sel.valid ? false : sel.c >= threshold;

  return (
    <div className="out-inspector">
      <div className={`out-banner${sample.placeholder ? ' is-placeholder' : ''}`}>
        {sample.placeholder ? <b className="out-ph-badge">Teaching scene: synthetic room with known geometry</b> : <b className="out-real-badge">REAL VGGT-Ω OUTPUT</b>}
        <span>{sample.source}</span>
        {error && <span className="out-err">Couldn’t load the real sample ({error}), so the teaching scene is shown.</span>}
        <Link className="out-lab-link" to="/lab">Want to see this on real photos? Try it in the 3D Lab <ArrowRight size={14} aria-hidden="true" /></Link>
      </div>

      <div className="out-toolbar">
        <div className="out-seg" role="group" aria-label="Input frame">
          {frames.map((g, j) => (
            <button key={g.label} type="button" className={frameIdx === j ? 'is-on' : ''} aria-pressed={frameIdx === j} onClick={() => showFrame(j)}>
              <i className="out-dot" style={{ background: FRAME_COLORS[j % FRAME_COLORS.length] }} />{g.label}
            </button>
          ))}
        </div>
        <span className="out-label"><MousePointerClick size={14} aria-hidden="true" /> Click any of the three images · arrow keys nudge</span>
      </div>

      <div className="out-panels">
        {PANELS.map(({ key, label }) => (
          <figure key={key} className="out-panel">
            <figcaption>{label}</figcaption>
            <canvas
              ref={(el) => { canvases.current[key] = el; }} width={W} height={H} tabIndex={0}
              style={{ aspectRatio: `${W} / ${H}` }}
              aria-label={`${label} of ${frame.label}. Click to select a pixel.`}
              onPointerDown={(e) => { e.currentTarget.setPointerCapture?.(e.pointerId); pickAt(e); }}
              onPointerMove={(e) => { if (e.buttons === 1) pickAt(e); }}
              onKeyDown={onKey}
            />
            {key === 'depth' && <div className="out-colorbar"><span>near</span><i style={{ background: rampCss(DEPTH_STOPS) }} /><span>far</span></div>}
            {key === 'conf' && <div className="out-colorbar"><span>low</span><i style={{ background: rampCss(CONF_STOPS) }} /><span>high</span></div>}
            {key === 'rgb' && <div className="out-colorbar out-colorbar-text">{W} × {H} px, as the model sees it</div>}
          </figure>
        ))}
      </div>

      <div className="out-work">
        <div className="out-viewer-card">
          <div className="out-viewer-bar">
            <span className="out-label"><Box size={14} aria-hidden="true" /> Point cloud from all {frames.length} frames · drag to orbit · scroll to zoom</span>
            <div className="out-seg" role="group" aria-label="Colour the point cloud by">
              {(['rgb', 'depth', 'conf'] as const).map((m) => (
                <button key={m} type="button" className={mode === m ? 'is-on' : ''} aria-pressed={mode === m} onClick={() => setMode(m)}>
                  {{ rgb: 'RGB', depth: 'Depth', conf: 'Confidence' }[m]}
                </button>
              ))}
            </div>
          </div>
          <div className="out-viewer">
            {webgl ? (
              <Suspense fallback={<div className="out-viewer-fallback">Loading the 3D view…</div>}>
                <PointCloudViewer sample={sample} mode={mode} threshold={threshold} frameIdx={frameIdx} selected={sel.valid ? { frame: pick.frame, Xw: sel.Xw } : null} />
              </Suspense>
            ) : (
              <div className="out-viewer-fallback">The 3D view needs WebGL, which this browser doesn’t provide. The step-by-step numbers on the right still work.</div>
            )}
          </div>
          <label className="out-threshold">
            <span>Confidence threshold: hide the lowest <b>{thrPct}%</b> of points</span>
            <input type="range" min={0} max={90} step={5} value={thrPct} onChange={(e) => setThrPct(Number(e.target.value))} />
            <small>{thrPct === 0 ? 'Showing every point. Raise the threshold to see which geometry the model is unsure about; those pixels also darken in the confidence map.' : 'Hidden pixels are darkened in the confidence map above. Watch which parts of the scene drop out first.'}</small>
          </label>
          <div className="out-view-legend">
            {frames.map((g, j) => <span key={g.label}><i style={{ background: FRAME_COLORS[j % FRAME_COLORS.length] }} />{g.label.replace(' (reference)', '')} camera</span>)}
            <span><i style={{ background: '#ff8270' }} />ray → picked 3D point</span>
          </div>
        </div>

        <div className="out-chain" aria-live="polite">
          <div className="out-step s-pixel"><span>1 · Pixel</span><b>(u, v) = ({pick.u}, {pick.v})</b><small>in {f.label}</small></div>
          <div className="out-step s-depth"><span>2 · Depth (predicted)</span><b>{sel.valid ? `d = ${n3(sel.d)}` : 'no valid depth here'}</b><small>relative units: scene scale is normalised, not metres</small></div>
          <div className="out-step s-conf"><span>3 · Confidence (predicted)</span><b>c = {Number.isFinite(sel.c) ? sel.c.toFixed(3) : '—'} · {Math.round(sel.pct)}th percentile</b><small>{sel.valid ? (kept ? 'kept at the current threshold' : 'hidden at the current threshold') : ''}</small></div>
          <div className="out-step s-ray"><span>4 · Viewing ray  K⁻¹[u, v, 1]ᵀ</span>
            <b>(({pick.u} − {n3(f.K.cx)}) / {n3(f.K.fx)}, ({pick.v} − {n3(f.K.cy)}) / {n3(f.K.fy)}, 1) = {v3(sel.ray)}</b>
            <small>the 3D direction through this pixel, scaled so z = 1</small></div>
          <div className="out-step s-cam"><span>5 · Camera-frame point  X_cam = d · K⁻¹[u, v, 1]ᵀ</span>
            <b>{sel.valid ? `${n3(sel.d)} × ${v3(sel.ray)} = ${v3(sel.Xc)}` : '—'}</b><small>depth picks the point on the ray</small></div>
          <div className="out-step s-world"><span>6 · World point  X_world = Rᵀ (X_cam − t)</span>
            <b>{sel.valid ? v3(sel.Xw) : '—'}</b>
            <small>{pick.frame === 0 ? 'Frame 0 is the reference, so R = I and t = 0: camera and world coordinates coincide.' : 'moved into the reference (frame 0) coordinate system'}</small></div>
          <div className="out-step s-check"><span>7 · Consistency checks</span>
            <b className="out-checks">
              {sel.pm && sel.valid && <em>vs exported point map: |Δ| = {n3(Math.hypot(sel.pm[0] - sel.Xw[0], sel.pm[1] - sel.Xw[1], sel.pm[2] - sel.Xw[2]))}</em>}
              {sel.others.map((o) => {
                if (!o) return null;
                const name = frames[o.j].label.replace(' (reference)', '');
                if (!o.inside) return <em key={o.j}>{name}: outside the image</em>;
                const ok = o.rel < 0.05;
                return <em key={o.j} className={ok ? 'ok' : 'bad'}>{name}: lands at ({o.u.toFixed(1)}, {o.v.toFixed(1)}), predicted depth there {n3(o.dj)} vs {n3(o.z)} → {ok ? `agree (${(o.rel * 100).toFixed(1)}%)` : 'disagree: occluded or inconsistent'}</em>;
              })}
            </b>
            <small>Project X into the other cameras with x ∝ K (R X + t). If depth and poses are right, each frame’s own depth matches there.</small></div>
        </div>
      </div>

      <div className="out-camcard">
        <h4><i className="out-dot" style={{ background: FRAME_COLORS[pick.frame % FRAME_COLORS.length] }} />{f.label}: camera parameters</h4>
        <div className="out-camgrid">
          {f.poseEnc && (
            <div className="out-cam-raw"><span>Raw network output (code order: t, quaternion, FoV_h, FoV_w)</span>
              <div className="out-gvec">
                {f.poseEnc.map((x, k) => (
                  <div key={k} className={k < 3 ? 'g-t' : k < 7 ? 'g-q' : 'g-f'}>
                    <span>{k < 3 ? `t${k}` : k < 7 ? `q${k - 3}` : k === 7 ? 'FoV_h' : 'FoV_w'}</span>
                    <b>{k >= 7 ? deg(x) : n3(x)}</b>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div><span>Intrinsics K (principal point fixed at the image centre)</span>
            <code>[{n3(f.K.fx)}  0  {n3(f.K.cx)}]<br />[0  {n3(f.K.fy)}  {n3(f.K.cy)}]<br />[0  0  1]</code></div>
          <div><span>Extrinsics [R | t], camera-from-world</span>
            <code>{f.R.map((row, k) => <span key={k}>[{row.map(n3).join('  ')} | {n3(f.t[k])}]<br /></span>)}</code></div>
          <div><span>Camera position C = −Rᵀt</span><code>{v3(C)}</code></div>
          <div><span>Viewing direction Rᵀ[0, 0, 1]ᵀ</span><code>{v3(dir)}</code></div>
        </div>
        <p className="out-small">FoV: {deg(f.K.fovX)} horizontal × {deg(f.K.fovY)} vertical. fₓ = (W/2)/tan(FoV_w/2), as in the official <code>encoding_to_camera</code>.</p>
      </div>
    </div>
  );
}
