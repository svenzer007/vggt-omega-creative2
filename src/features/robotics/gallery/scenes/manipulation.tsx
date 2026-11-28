import { useEffect, useMemo, useState } from 'react';
import { LIBERO } from '../../data/libero';
import { CamGlyph, MiniButton, MiniFrame, Segmented, Slider } from '../mini';
import { clampPt, deg, dist, useEased, useSvgDrag, type Pt } from '../miniKit';

export interface SceneProps { expanded: boolean; live: boolean }

const rot = (p: Pt, a: number): Pt => ({ x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) });
const CM_PER_PX = 0.39;

// ---------------------------------------------------------------- 1. policy: a bumped camera

const CUP: Pt = { x: 205, y: 112 };
const CENTRE: Pt = { x: 200, y: 125 };
const R0: Pt = { x: 334, y: 66 };
const L0: Pt = { x: 66, y: 66 };
const aim = (p: Pt) => Math.atan2(CENTRE.y - p.y, CENTRE.x - p.x);

export function PolicyScene({ expanded }: SceneProps) {
  const [cam, setCam] = useState<Pt>({ x: 318, y: 92 });
  const [twist, setTwist] = useState(9);
  const { ref, handlers } = useSvgDrag((p) => setCam(clampPt(p, 250, 380, 24, 150)));
  const a0 = aim(R0);
  const aR = aim(cam) + (twist * Math.PI) / 180;
  // What the bumped camera sees, mapped back to the world with the stale calibration.
  const seen = rot({ x: CUP.x - cam.x, y: CUP.y - cam.y }, -aR);
  const wrong = { x: R0.x + rot(seen, a0).x, y: R0.y + rot(seen, a0).y };
  const err = dist(wrong, CUP) * CM_PER_PX;
  const moved = dist(cam, R0) * CM_PER_PX;
  const turned = Math.abs(deg(aR - a0));
  const best = LIBERO.find((m) => m.highlight)!;
  const base = LIBERO.find((m) => m.name === 'OpenVLA-OFT')!;

  return (
    <MiniFrame
      label="A bumped camera and a robot policy"
      hint="Drag the right-hand camera to bump it. The stale calibration misplaces the cup; VGGT-Ω re-solves the pose from the images."
      svgRef={ref}
      handlers={handlers}
      cursor="grab"
      readout={<>Bumped <b>{moved.toFixed(0)} cm</b>, turned <b>{turned.toFixed(0)}°</b> · stale calibration is off by <b className="no">{err.toFixed(0)} cm</b> · VGGT-Ω: <b className="ok">re-estimated</b></>}
      controls={expanded && (
        <>
          <Slider label="Twist the camera" min={-25} max={25} step={1} value={twist} onChange={setTwist} format={(v) => `${v}°`} />
          <MiniButton onClick={() => { setCam(R0); setTwist(0); }}>Undo the bump</MiniButton>
          <div className="mini-bars" aria-label="LIBERO success rates from the paper's Table 3">
            <p>LIBERO success, paper Table 3</p>
            {(['spatial', 'object', 'goal', 'long'] as const).map((k) => (
              <div key={k} className="mini-bar-row">
                <span>{k}</span>
                <i style={{ width: `${(base[k] - 90) * 10}%` }} className="base" />
                <i style={{ width: `${(best[k] - 90) * 10}%` }} className="best" />
                <b>{base[k]} → {best[k]}</b>
              </div>
            ))}
          </div>
        </>
      )}
    >
      <rect x="56" y="36" width="288" height="176" rx="10" className="mini-table" />
      <line x1="200" y1="222" x2="190" y2="160" className="mini-arm" />
      <line x1="190" y1="160" x2="203" y2="122" className="mini-arm" />
      <circle cx="200" cy="224" r="14" className="mini-robot" />
      <CamGlyph p={L0} a={aim(L0)} />
      <g className="mini-cam-stale"><CamGlyph p={R0} a={a0} className="mini-cam-ghost" /></g>
      <CamGlyph p={cam} a={aR} className="mini-cam is-live" />
      <line x1={cam.x} y1={cam.y} x2={CUP.x} y2={CUP.y} className="mini-ray" />
      <line x1={CUP.x} y1={CUP.y} x2={wrong.x} y2={wrong.y} className="mini-err" />
      <circle cx={wrong.x} cy={wrong.y} r="10" className="mini-ghost" />
      <circle cx={CUP.x} cy={CUP.y} r="10" className="mini-cup" />
      <text x={wrong.x + 13} y={wrong.y + 4} className="mini-label no">stale calibration</text>
      <text x={CUP.x - 13} y={CUP.y - 15} className="mini-label ok" textAnchor="end">VGGT-Ω</text>
      <text x={R0.x - 4} y={R0.y - 14} className="mini-label" textAnchor="middle">calibrated here</text>
    </MiniFrame>
  );
}

// ---------------------------------------------------------------- 2. calib: feed-forward then bundle adjustment

const RIG_POINTS: Pt[] = [{ x: 120, y: 120 }, { x: 160, y: 80 }, { x: 205, y: 135 }, { x: 250, y: 92 }, { x: 290, y: 140 }];

export function CalibScene({ expanded, live }: SceneProps) {
  const [cam, setCam] = useState<Pt>({ x: 210, y: 205 });
  const [iters, setIters] = useState(8);
  const [run, setRun] = useState(0);
  const auto = useEased(run, 1.4);
  const { ref, handlers } = useSvgDrag((p, start) => { setCam(clampPt(p, 60, 340, 175, 225)); if (start) setRun(0); });
  useEffect(() => { if (!expanded && live) { const id = window.setTimeout(() => setRun(8), 500); return () => window.clearTimeout(id); } return undefined; }, [cam, expanded, live]);
  const shown = expanded ? iters : auto;
  // Deterministic "feed-forward" error that depends on where the camera is.
  const seed = Math.sin(cam.x * 0.073 + cam.y * 0.11);
  const e0 = { x: 16 * seed, y: -9 * Math.cos(cam.x * 0.05), a: 0.11 * Math.cos(cam.y * 0.09 + 1) };
  const shrink = 0.52 ** shown;
  const est = { x: cam.x + e0.x * shrink, y: cam.y + e0.y * shrink };
  const a = Math.atan2(110 - cam.y, 205 - cam.x);
  const ea = a + e0.a * shrink;
  const errCm = Math.hypot(e0.x, e0.y) * shrink * CM_PER_PX;
  const errDeg = Math.abs(deg(e0.a)) * shrink;
  const history = Array.from({ length: 11 }, (_, i) => Math.hypot(e0.x, e0.y) * 0.52 ** i);

  return (
    <MiniFrame
      label="Feed-forward calibration refined by bundle adjustment"
      hint="Drag the camera. VGGT-Ω gives a close first estimate (dashed); bundle adjustment then pulls it onto the true pose."
      svgRef={ref}
      handlers={handlers}
      cursor="grab"
      readout={<>{shown < 0.5 ? 'Feed-forward estimate' : `After ${Math.round(shown)} bundle-adjustment iterations`}: <b>{errCm.toFixed(errCm < 0.1 ? 2 : 1)} cm</b>, <b>{errDeg.toFixed(errDeg < 0.1 ? 2 : 1)}°</b> off (illustrative)</>}
      controls={expanded && (
        <>
          <Slider label="Bundle-adjustment iterations" min={0} max={10} step={1} value={iters} onChange={setIters} format={(v) => `${v}`} />
        </>
      )}
    >
      {RIG_POINTS.map((p, i) => (
        <g key={i}>
          <line x1={cam.x} y1={cam.y} x2={p.x} y2={p.y} className="mini-ray faint" />
          <line x1={est.x} y1={est.y} x2={p.x + (est.x - cam.x) * 0.4} y2={p.y + (est.y - cam.y) * 0.4} className="mini-ray est" />
          <rect x={p.x - 5} y={p.y - 5} width="10" height="10" className="mini-landmark" />
        </g>
      ))}
      <CamGlyph p={cam} a={a} size={17} className="mini-cam is-live" />
      <g className="mini-cam-est"><CamGlyph p={est} a={ea} size={17} className="mini-cam-ghost" /></g>
      <g transform="translate(286 20)">
        <text x="0" y="0" className="mini-label small">error per iteration</text>
        {history.map((h, i) => {
          const bar = Math.max(1.5, Math.min(34, (h / (history[0] || 1)) * 34));
          return <rect key={i} x={i * 9} y={44 - bar} width="7" height={bar} rx="1.5" className={i <= shown ? 'mini-spark on' : 'mini-spark'} />;
        })}
      </g>
    </MiniFrame>
  );
}

// ---------------------------------------------------------------- 3. twin: coverage from a handheld scan

/** Outline of a mug seen from above: a round body with the handle sticking out at angle 0. */
function mugRadius(phi: number): number {
  const a = Math.abs(Math.atan2(Math.sin(phi), Math.cos(phi)));
  return 36 + (a < 0.42 ? 17 * Math.cos((a / 0.42) * (Math.PI / 2)) ** 0.6 : 0);
}

const OBJ: Pt = { x: 200, y: 122 };
const RING = 86;

export function TwinScene({ expanded }: SceneProps) {
  const [views, setViews] = useState<number[]>([3.6, 4.1, 4.6]);
  const [phone, setPhone] = useState(4.6);
  const [render, setRender] = useState<'points' | 'mesh'>('points');
  const add = (th: number) => {
    setPhone(th);
    setViews((v) => (v.every((x) => Math.abs(Math.atan2(Math.sin(x - th), Math.cos(x - th))) > 0.24) ? [...v, th] : v));
  };
  const { ref, handlers } = useSvgDrag((p) => add(Math.atan2(p.y - OBJ.y, p.x - OBJ.x)));
  const samples = 120;
  const covered = useMemo(() => Array.from({ length: samples }, (_, i) => {
    const phi = (i / samples) * Math.PI * 2;
    return views.some((v) => Math.abs(Math.atan2(Math.sin(phi - v), Math.cos(phi - v))) < 1.15);
  }), [views]);
  const pct = Math.round((covered.filter(Boolean).length / samples) * 100);
  const shape = mugRadius;
  const pts = Array.from({ length: samples }, (_, i) => {
    const phi = (i / samples) * Math.PI * 2;
    const r = shape(phi);
    return { x: OBJ.x + Math.cos(phi) * r, y: OBJ.y + Math.sin(phi) * r, on: covered[i] };
  });
  const p = { x: OBJ.x + Math.cos(phone) * RING, y: OBJ.y + Math.sin(phone) * RING };

  return (
    <MiniFrame
      label="Scanning an object for a simulator"
      hint="Drag around the ring to walk the phone around the object. Each new view fills in more of the twin."
      svgRef={ref}
      handlers={handlers}
      readout={<><b>{views.length}</b> views · surface covered <b className={pct > 95 ? 'ok' : ''}>{pct}%</b>{pct > 95 ? ' · ready for the simulator' : ''}</>}
      controls={expanded && (
        <>
          <Segmented label="Reconstruction" options={[['points', 'Points'], ['mesh', 'Mesh']] as const} value={render} onChange={setRender} />
          <MiniButton onClick={() => { setViews([]); }}>Clear views</MiniButton>
          <MiniButton primary onClick={() => setViews(Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2))}>Full orbit</MiniButton>
        </>
      )}
    >
      <circle cx={OBJ.x} cy={OBJ.y} r={RING} className="mini-orbit" />
      {render === 'mesh' || !expanded ? (
        <path d={`M${pts.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(' L')} Z`} className={render === 'mesh' ? 'mini-mesh' : 'mini-object'} />
      ) : null}
      {pts.map((q, i) => (q.on ? <circle key={i} cx={q.x} cy={q.y} r="2.4" className="mini-pt" /> : <circle key={i} cx={q.x} cy={q.y} r="1.4" className="mini-pt off" />))}
      {views.map((v, i) => (
        <circle key={i} cx={OBJ.x + Math.cos(v) * RING} cy={OBJ.y + Math.sin(v) * RING} r="4" className="mini-capture" />
      ))}
      <CamGlyph p={p} a={phone + Math.PI} size={13} className="mini-cam is-live" />
    </MiniFrame>
  );
}

// ---------------------------------------------------------------- 4. nbv: confidence-driven views

const NBV_OBJ: Pt = { x: 200, y: 124 };
const NBV_R = 98;

export function NbvScene({ expanded }: SceneProps) {
  const [cams, setCams] = useState<number[]>([2.6, 3.3]);
  const n = 90;
  const boundary = useMemo(() => Array.from({ length: n }, (_, i) => {
    const phi = (i / n) * Math.PI * 2;
    const r = mugRadius(phi) + 4;
    return { phi, x: NBV_OBJ.x + Math.cos(phi) * r, y: NBV_OBJ.y + Math.sin(phi) * r };
  }), []);
  const conf = boundary.map((b) => {
    let best = 0.08;
    for (const c of cams) {
      const cx = NBV_OBJ.x + Math.cos(c) * NBV_R; const cy = NBV_OBJ.y + Math.sin(c) * NBV_R;
      const vx = cx - b.x; const vy = cy - b.y; const l = Math.hypot(vx, vy);
      best = Math.max(best, ((vx / l) * Math.cos(b.phi) + (vy / l) * Math.sin(b.phi)) * 0.95);
    }
    return Math.max(0, best);
  });
  let worst = 0;
  conf.forEach((c, i) => { if (c < conf[worst]) worst = i; });
  const suggest = boundary[worst].phi;
  const { ref, handlers } = useSvgDrag((p, start) => {
    if (!start) return;
    const th = Math.atan2(p.y - NBV_OBJ.y, p.x - NBV_OBJ.x);
    setCams((c) => (c.length >= 7 ? [...c.slice(1), th] : [...c, th]));
  });
  const colour = (c: number) => (c > 0.7 ? 'var(--green)' : c > 0.4 ? '#ffc46b' : 'var(--coral)');
  const sp = { x: NBV_OBJ.x + Math.cos(suggest) * NBV_R, y: NBV_OBJ.y + Math.sin(suggest) * NBV_R };
  const mean = Math.round((conf.reduce((s, c) => s + c, 0) / conf.length) * 100);

  return (
    <MiniFrame
      label="Choosing the next view from confidence"
      hint="Click around the object to add a camera. The coloured outline is the reconstruction’s confidence; the dashed camera marks the weakest side."
      svgRef={ref}
      handlers={handlers}
      cursor="pointer"
      readout={<>Weakest side: <b className="no">{Math.round(conf[worst] * 100)}%</b> confidence · mean <b>{mean}%</b> · suggested view at <b>{Math.round(((deg(suggest) % 360) + 360) % 360)}°</b></>}
      controls={expanded && (
        <>
          <MiniButton primary onClick={() => setCams((c) => [...c, suggest])}>Take the suggested view</MiniButton>
          <MiniButton onClick={() => setCams([2.6, 3.3])}>Reset</MiniButton>
        </>
      )}
    >
      <circle cx={NBV_OBJ.x} cy={NBV_OBJ.y} r={NBV_R} className="mini-orbit" />
      <path d={`M${boundary.map((b) => `${b.x.toFixed(1)},${b.y.toFixed(1)}`).join(' L')} Z`} className="mini-object" />
      {boundary.map((b, i) => {
        const nb = boundary[(i + 1) % n];
        return <line key={i} x1={b.x} y1={b.y} x2={nb.x} y2={nb.y} stroke={colour(conf[i])} strokeWidth="5" strokeLinecap="round" />;
      })}
      {cams.map((c, i) => <CamGlyph key={i} p={{ x: NBV_OBJ.x + Math.cos(c) * NBV_R, y: NBV_OBJ.y + Math.sin(c) * NBV_R }} a={c + Math.PI} size={12} />)}
      <g className="mini-suggest"><CamGlyph p={sp} a={suggest + Math.PI} size={13} className="mini-cam-ghost" /></g>
    </MiniFrame>
  );
}
