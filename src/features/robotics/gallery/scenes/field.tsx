import { useState } from 'react';
import { MiniButton, MiniFrame, Segmented, Slider } from '../mini';
import { deg, useSvgDrag, useTicker, type Pt } from '../miniKit';
import type { SceneProps } from './manipulation';

// ---------------------------------------------------------------- 8. plants in the wind

const PLANTS = [70, 200, 330];

function leafPath(base: Pt, angle: number, len: number): string {
  const tip = { x: base.x + Math.cos(angle) * len, y: base.y + Math.sin(angle) * len };
  const n = { x: -Math.sin(angle) * len * 0.28, y: Math.cos(angle) * len * 0.28 };
  const m = { x: (base.x + tip.x) / 2, y: (base.y + tip.y) / 2 };
  return `M${base.x},${base.y} Q${m.x + n.x},${m.y + n.y} ${tip.x},${tip.y} Q${m.x - n.x},${m.y - n.y} ${base.x},${base.y} Z`;
}

function plantAt(cx: number, t: number, wind: number, phase: number) {
  const sway = (wind / 10) * 0.32 * Math.sin(t * (1.4 + wind * 0.12) + phase) + (wind / 10) * 0.12;
  const stem = (k: number): Pt => ({ x: cx + Math.sin(sway * k) * 120 * k, y: 212 - Math.cos(sway * k) * 150 * k });
  const leaves = [0.35, 0.55, 0.72, 0.88].map((k, i) => ({ base: stem(k), angle: (i % 2 ? -0.5 : Math.PI + 0.5) + sway * 1.6 + 0.25 * Math.sin(t * 2.2 + i + phase) * (wind / 10), len: 34 - i * 4 }));
  const fruit = [stem(0.5), stem(0.78)].map((p, i) => ({ x: p.x + (i ? 16 : -16), y: p.y + 14 }));
  return { stem, leaves, fruit };
}

export function AgriScene({ expanded, live }: SceneProps) {
  const [wind, setWind] = useState(5);
  const [view, setView] = useState<'both' | 'rigid' | 'vggt'>('both');
  const [picked, setPicked] = useState<number | null>(null);
  const t = useTicker(live);
  const { ref, handlers } = useSvgDrag((p, start) => {
    if (!start) return;
    let hit: number | null = null;
    PLANTS.forEach((cx, i) => plantAt(cx, t, wind, i * 1.9).fruit.forEach((f, j) => { if (Math.hypot(f.x - p.x, f.y - p.y) < 14) hit = i * 2 + j; }));
    setPicked(hit);
  });
  const rigidErr = 0.2 + 0.55 * wind;
  const oursErr = 0.3 + 0.04 * wind;
  const showRigid = view !== 'vggt';
  const showOurs = view !== 'rigid';

  return (
    <MiniFrame
      label="Reconstructing plants that move in the wind"
      hint="Raise the wind. A rigid reconstruction smears the leaves (coral); VGGT-Ω keeps each frame’s geometry. Click a tomato to locate it."
      svgRef={ref}
      handlers={handlers}
      cursor="pointer"
      readout={<>Wind <b>{wind} m/s</b> · rigid error <b className="no">{rigidErr.toFixed(1)} cm</b> · VGGT-Ω <b className="ok">{oursErr.toFixed(1)} cm</b>{picked !== null ? <> · tomato {picked + 1} located for picking</> : null} (illustrative)</>}
      controls={(
        <>
          <Slider label="Wind" min={0} max={10} step={1} value={wind} onChange={setWind} format={(v) => `${v} m/s`} />
          {expanded && <Segmented label="Reconstruction" options={[['both', 'Both'], ['rigid', 'Rigid SfM'], ['vggt', 'VGGT-Ω']] as const} value={view} onChange={setView} />}
        </>
      )}
    >
      <rect x="0" y="212" width="400" height="28" className="mini-soil" />
      {PLANTS.map((cx, i) => {
        const now = plantAt(cx, t, wind, i * 1.9);
        const ghosts = [-0.6, -0.3, 0.3, 0.6].map((dt) => plantAt(cx, t + dt * (1 + wind * 0.05), wind, i * 1.9));
        return (
          <g key={cx}>
            {showRigid && ghosts.map((g, k) => g.leaves.map((l, j) => <path key={`${k}${j}`} d={leafPath(l.base, l.angle, l.len)} className="mini-leaf ghost" />))}
            <path d={`M${cx},212 ${[0.25, 0.5, 0.75, 1].map((k) => { const p = now.stem(k); return `L${p.x.toFixed(1)},${p.y.toFixed(1)}`; }).join(' ')}`} className="mini-stem" />
            {now.leaves.map((l, j) => <path key={j} d={leafPath(l.base, l.angle, l.len)} className="mini-leaf" />)}
            {showOurs && now.leaves.map((l, j) => [0.25, 0.5, 0.75, 0.95].map((k) => (
              <circle key={`${j}${k}`} cx={l.base.x + Math.cos(l.angle) * l.len * k} cy={l.base.y + Math.sin(l.angle) * l.len * k} r="2.2" className="mini-pt" />
            )))}
            {now.fruit.map((f, j) => (
              <g key={j}>
                <circle cx={f.x} cy={f.y} r="8" className={picked === i * 2 + j ? 'mini-fruit is-picked' : 'mini-fruit'} />
                {picked === i * 2 + j && <circle cx={f.x} cy={f.y} r="14" className="mini-target" />}
              </g>
            ))}
          </g>
        );
      })}
    </MiniFrame>
  );
}

// ---------------------------------------------------------------- 9. surround cameras

const CAR: Pt = { x: 200, y: 122 };
const RIG = [
  { name: 'Front', p: { x: 0, y: -46 }, yaw: -Math.PI / 2 },
  { name: 'Front-left', p: { x: -22, y: -34 }, yaw: -Math.PI / 2 - 0.95 },
  { name: 'Front-right', p: { x: 22, y: -34 }, yaw: -Math.PI / 2 + 0.95 },
  { name: 'Rear', p: { x: 0, y: 46 }, yaw: Math.PI / 2 },
  { name: 'Rear-left', p: { x: -22, y: 34 }, yaw: Math.PI / 2 + 0.95 },
  { name: 'Rear-right', p: { x: 22, y: 34 }, yaw: Math.PI / 2 - 0.95 },
];

export function DrivingScene({ expanded }: SceneProps) {
  const [drift, setDrift] = useState<number[]>([0, 0, 0.07, 0, 0, 0]);
  const [active, setActive] = useState(2);
  const { ref, handlers } = useSvgDrag((p, start) => {
    let i = active;
    if (start) {
      // Pick the nearest camera wedge.
      let best = Infinity;
      RIG.forEach((c, k) => {
        const tip = { x: CAR.x + c.p.x + Math.cos(c.yaw) * 60, y: CAR.y + c.p.y + Math.sin(c.yaw) * 60 };
        const d = Math.hypot(tip.x - p.x, tip.y - p.y);
        if (d < best) { best = d; i = k; }
      });
      setActive(i);
    }
    const c = RIG[i];
    const a = Math.atan2(p.y - (CAR.y + c.p.y), p.x - (CAR.x + c.p.x));
    const off = Math.atan2(Math.sin(a - c.yaw), Math.cos(a - c.yaw));
    setDrift((d) => d.map((v, k) => (k === i ? Math.max(-0.35, Math.min(0.35, off)) : v)));
  });
  const flagged = drift.map((d) => Math.abs(deg(d)) > 1.5);
  const worst = drift.reduce((w, d, i) => (Math.abs(d) > Math.abs(drift[w]) ? i : w), 0);
  const wedge = (o: Pt, yaw: number, r: number, half: number) => `M${o.x},${o.y} L${o.x + Math.cos(yaw - half) * r},${o.y + Math.sin(yaw - half) * r} A${r},${r} 0 0 1 ${o.x + Math.cos(yaw + half) * r},${o.y + Math.sin(yaw + half) * r} Z`;

  return (
    <MiniFrame
      label="Surround cameras checking their own calibration"
      hint="Drag a camera’s view to make it drift. VGGT-Ω’s pose estimate (solid) is compared with the stored calibration (dashed)."
      svgRef={ref}
      handlers={handlers}
      cursor="grab"
      readout={flagged.some(Boolean)
        ? <><b className="no">{RIG[worst].name}</b> camera drifted <b>{Math.abs(deg(drift[worst])).toFixed(1)}°</b> → flagged for recalibration (offline check) · {flagged.filter(Boolean).length} of 6 flagged</>
        : <>All six cameras agree with their calibration (within 1.5°)</>}
      controls={expanded && (
        <>
          <MiniButton onClick={() => setDrift((d) => d.map((v, i) => v + Math.sin(i * 7.3 + d.length + v * 9) * 0.05))}>Simulate months of driving</MiniButton>
          <MiniButton primary onClick={() => setDrift([0, 0, 0, 0, 0, 0])}>Recalibrate all</MiniButton>
        </>
      )}
    >
      <rect x="40" y="20" width="320" height="200" rx="18" className="mini-road" />
      <line x1="200" y1="20" x2="200" y2="220" className="mini-lane" />
      {RIG.map((c, i) => {
        const o = { x: CAR.x + c.p.x, y: CAR.y + c.p.y };
        return (
          <g key={c.name}>
            <path d={wedge(o, c.yaw, 62, 0.42)} className="mini-wedge stored" />
            <path d={wedge(o, c.yaw + drift[i], 62, 0.42)} className={flagged[i] ? 'mini-wedge flagged' : 'mini-wedge'} />
          </g>
        );
      })}
      <rect x={CAR.x - 26} y={CAR.y - 52} width="52" height="104" rx="14" className="mini-car" />
      <rect x={CAR.x - 20} y={CAR.y - 36} width="40" height="22" rx="5" className="mini-windshield" />
      {RIG.map((c, i) => (
        <circle key={c.name} cx={CAR.x + c.p.x} cy={CAR.y + c.p.y} r="4" className={flagged[i] ? 'mini-cam-dot flagged' : 'mini-cam-dot'} />
      ))}
    </MiniFrame>
  );
}
