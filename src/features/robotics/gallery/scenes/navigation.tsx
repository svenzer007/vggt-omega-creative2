import { useMemo, useState } from 'react';
import { MiniButton, MiniFrame, Slider } from '../mini';
import { clampPt, dist, useSvgDrag, useTicker, type Pt } from '../miniKit';
import type { SceneProps } from './manipulation';

// ---------------------------------------------------------------- 5. odometry through a turn in place

const A: Pt = { x: 44, y: 188 };
const J: Pt = { x: 214, y: 188 };
const B: Pt = { x: 214, y: 42 };
const TURN_START = 0.45;
const TURN_END = 0.6;

function truth(s: number): { p: Pt; h: number } {
  if (s < TURN_START) { const k = s / TURN_START; return { p: { x: A.x + (J.x - A.x) * k, y: A.y }, h: 0 }; }
  if (s < TURN_END) { const k = (s - TURN_START) / (TURN_END - TURN_START); return { p: J, h: -(Math.PI / 2) * k }; }
  const k = (s - TURN_END) / (1 - TURN_END);
  return { p: { x: J.x, y: J.y + (B.y - J.y) * k }, h: -Math.PI / 2 };
}

export function OdometryScene({ expanded }: SceneProps) {
  const [s, setS] = useState(0.8);
  const [crowd, setCrowd] = useState(3);
  const { ref, handlers } = useSvgDrag((p) => {
    // Project the pointer onto the L-shaped route.
    const onA = p.y > 120 || p.x < J.x - 30;
    setS(onA ? Math.max(0, Math.min(TURN_START, ((p.x - A.x) / (J.x - A.x)) * TURN_START)) : TURN_END + Math.max(0, Math.min(1, (J.y - p.y) / (J.y - B.y))) * (1 - TURN_END));
  });
  const steps = 60;
  const classical: Pt[] = []; const ours: Pt[] = []; const real: Pt[] = [];
  const drift = 0.0012 * crowd;
  let lostAt: Pt | null = null;
  for (let i = 0; i <= steps; i++) {
    const si = (i / steps) * s;
    const { p } = truth(si);
    real.push(p);
    ours.push({ x: p.x + Math.sin(si * 40) * 1.2, y: p.y + Math.cos(si * 33) * 1.2 });
    if (si < TURN_START) classical.push({ x: p.x, y: p.y + (p.x - A.x) * drift * 8 });
    else {
      if (!lostAt) lostAt = classical[classical.length - 1] ?? p;
      if (si > TURN_END) {
        // Re-initialised after the turn with a wrong heading and scale.
        const v = { x: p.x - J.x, y: p.y - J.y };
        const e = 0.42; const k = 0.78;
        classical.push({ x: lostAt.x + (v.x * Math.cos(e) - v.y * Math.sin(e)) * k, y: lostAt.y + (v.x * Math.sin(e) + v.y * Math.cos(e)) * k });
      }
    }
  }
  const now = truth(s);
  const turning = s >= TURN_START && s < TURN_END;
  const parallax = turning ? 0.1 : 5.5 - crowd * 0.4;
  const path = (pts: Pt[]) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const t = useTicker(expanded);
  const people = Array.from({ length: crowd }, (_, i) => ({ x: 70 + ((i * 53 + t * 18 * (i % 2 ? 1 : -1)) % 260 + 260) % 260, y: 120 + 50 * Math.sin(i * 1.7 + t * 0.6) }));

  return (
    <MiniFrame
      label="Odometry through a turn in place"
      hint="Drag along the route. In the turn the camera barely translates, so feature triangulation fails; feed-forward windows keep the pose."
      svgRef={ref}
      handlers={handlers}
      cursor="grab"
      readout={<>Parallax <b className={turning ? 'no' : ''}>{parallax.toFixed(1)}°</b> · classical odometry {s > TURN_START ? <b className="no">lost in the turn</b> : <b className="ok">tracking</b>} · VGGT-Ω windows <b className="ok">tracking</b></>}
      controls={expanded && <Slider label="People walking past" min={0} max={8} step={1} value={crowd} onChange={setCrowd} format={(v) => `${v}`} />}
    >
      <path d={`M${A.x},${A.y} L${J.x},${J.y} L${B.x},${B.y}`} className="mini-route" />
      {expanded && people.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="6" className="mini-person-dot" />)}
      <path d={path(real)} className="mini-track truth" />
      <path d={path(ours)} className="mini-track ours" />
      <path d={path(classical)} className="mini-track theirs" />
      {[0.15, 0.3, 0.52, 0.7, 0.85].filter((w) => w <= s).map((w) => {
        const p = truth(w).p;
        return <rect key={w} x={p.x - 9} y={p.y - 9} width="18" height="18" rx="4" className="mini-window" />;
      })}
      {lostAt && <g className="mini-x" transform={`translate(${(lostAt as Pt).x} ${(lostAt as Pt).y})`}><path d="M-6,-6 L6,6 M6,-6 L-6,6" /></g>}
      <g transform={`translate(${now.p.x} ${now.p.y}) rotate(${(now.h * 180) / Math.PI})`}>
        <path d="M0,0 L44,-22 L44,22 Z" className="mini-fov" />
        <rect x="-11" y="-8" width="22" height="16" rx="4" className="mini-robot" />
      </g>
      <g className="mini-legend" transform="translate(262 150)">
        <line x1="0" y1="0" x2="16" y2="0" className="mini-track ours" /><text x="22" y="4">VGGT-Ω windows</text>
        <line x1="0" y1="16" x2="16" y2="16" className="mini-track theirs" /><text x="22" y="20">feature odometry</text>
        <line x1="0" y1="32" x2="16" y2="32" className="mini-track truth" /><text x="22" y="36">true path</text>
      </g>
    </MiniFrame>
  );
}

// ---------------------------------------------------------------- 6. relocalisation from tokens

const ROOMS = [
  { name: 'Lab A', x: 22, y: 22 }, { name: 'Lab B', x: 102, y: 22 }, { name: 'Store', x: 182, y: 22 },
  { name: 'Hall', x: 22, y: 128 }, { name: 'Office', x: 102, y: 128 }, { name: 'Dock', x: 182, y: 128 },
].map((r, i) => ({ ...r, w: 72, h: 90, token: Array.from({ length: 8 }, (_, k) => 0.5 + 0.5 * Math.sin(i * 2.3 + k * 1.7 + i * k * 0.4)) }));

const cosine = (a: number[], b: number[]) => {
  let d = 0; let na = 0; let nb = 0;
  a.forEach((v, i) => { d += (v - 0.5) * (b[i] - 0.5); na += (v - 0.5) ** 2; nb += (b[i] - 0.5) ** 2; });
  return d / Math.sqrt(na * nb || 1);
};

export function RelocScene({ expanded }: SceneProps) {
  const [robot, setRobot] = useState<Pt>({ x: 140, y: 170 });
  const [noise, setNoise] = useState(0.15);
  const { ref, handlers } = useSvgDrag((p) => setRobot(clampPt(p, 26, 250, 26, 214)));
  const obs = useMemo(() => {
    // The robot's token: a blend of nearby places plus appearance change.
    const w = ROOMS.map((r) => Math.exp(-((dist(robot, { x: r.x + r.w / 2, y: r.y + r.h / 2 }) / 34) ** 2)));
    const sum = w.reduce((s, v) => s + v, 0) || 1;
    return Array.from({ length: 8 }, (_, k) => ROOMS.reduce((s, r, i) => s + r.token[k] * (w[i] / sum), 0) + noise * Math.sin(k * 3.1 + robot.x * 0.05));
  }, [robot, noise]);
  const sims = ROOMS.map((r) => cosine(obs, r.token));
  const order = sims.map((s, i) => [s, i] as const).sort((a, b) => b[0] - a[0]);
  const [best, second] = order;
  const ambiguous = best[0] - second[0] < 0.08 || best[0] < 0.5;

  return (
    <MiniFrame
      label="Relocalising from scene tokens"
      hint="Drag the lost robot anywhere. Its scene token is compared with the token stored for each place."
      svgRef={ref}
      handlers={handlers}
      cursor="grab"
      readout={ambiguous
        ? <>Best guess <b>{ROOMS[best[1]].name}</b> ({best[0].toFixed(2)}) vs {ROOMS[second[1]].name} ({second[0].toFixed(2)}) · <b className="no">ambiguous, keep looking</b></>
        : <>Matched <b className="ok">{ROOMS[best[1]].name}</b> ({best[0].toFixed(2)}) · next best {second[0].toFixed(2)} · pose from that place’s stored frames</>}
      controls={expanded && (
        <>
          <Slider label="Lighting / appearance change" min={0} max={0.6} step={0.05} value={noise} onChange={setNoise} format={(v) => `${Math.round(v * 100)}%`} />
          <MiniButton onClick={() => setRobot({ x: 30 + Math.random() * 210, y: 30 + Math.random() * 180 })}>Kidnap the robot</MiniButton>
        </>
      )}
    >
      {ROOMS.map((r, i) => (
        <g key={r.name} className={i === best[1] && !ambiguous ? 'mini-room is-match' : 'mini-room'}>
          <rect x={r.x} y={r.y} width={r.w} height={r.h} rx="6" />
          <text x={r.x + 8} y={r.y + 16}>{r.name}</text>
          {r.token.map((v, k) => <rect key={k} x={r.x + 8 + k * 7} y={r.y + r.h - 16} width="5" height="8" style={{ opacity: 0.25 + v * 0.75 }} className="mini-token" />)}
        </g>
      ))}
      <g transform={`translate(${robot.x} ${robot.y})`}>
        <circle r="9" className="mini-robot" />
        <text y="-13" textAnchor="middle" className="mini-label">?</text>
      </g>
      <g transform="translate(272 24)">
        <text className="mini-label">token similarity</text>
        {ROOMS.map((r, i) => (
          <g key={r.name} transform={`translate(0 ${14 + i * 30})`}>
            <text y="9" className="mini-label small">{r.name}</text>
            <rect x="44" y="0" width="76" height="11" rx="3" className="mini-track-bg" />
            <rect x="44" y="0" width={Math.max(2, 76 * Math.max(0, sims[i]))} height="11" rx="3" className={i === best[1] ? 'mini-sim best' : 'mini-sim'} />
          </g>
        ))}
        <g transform="translate(0 196)">
          {obs.map((v, k) => <rect key={k} x={44 + k * 9.5} y="0" width="7" height="9" style={{ opacity: 0.2 + Math.min(1, Math.max(0, v)) * 0.8 }} className="mini-token live" />)}
          <text y="8" className="mini-label small">robot</text>
        </g>
      </g>
    </MiniFrame>
  );
}

// ---------------------------------------------------------------- 7. language search over a map

const PLAN = [
  { id: 'kitchen', name: 'Kitchen', x: 20, y: 20, w: 140, h: 92, words: ['kitchen', 'cook', 'counter', 'fridge', 'sink', 'dish', 'mug', 'cup', 'food', 'coffee', 'clutter', 'kettle'] },
  { id: 'living', name: 'Living room', x: 166, y: 20, w: 214, h: 92, words: ['sofa', 'couch', 'tv', 'read', 'relax', 'plant', 'living', 'book', 'lamp', 'cosy', 'cozy', 'rug'] },
  { id: 'office', name: 'Office', x: 20, y: 118, w: 120, h: 100, words: ['desk', 'monitor', 'computer', 'work', 'chair', 'laptop', 'printer', 'screen', 'paper'] },
  { id: 'bedroom', name: 'Bedroom', x: 146, y: 118, w: 140, h: 100, words: ['bed', 'sleep', 'pillow', 'wardrobe', 'clothes', 'blanket', 'quiet'] },
  { id: 'entry', name: 'Entry', x: 292, y: 118, w: 88, h: 100, words: ['door', 'shoe', 'coat', 'key', 'entry', 'umbrella', 'bag', 'outside'] },
] as const;

const QUERIES = ['a cluttered kitchen counter', 'somewhere to read', 'a desk with two monitors', 'where shoes are left'];

function scoreRooms(text: string): number[] {
  const words = text.toLowerCase().split(/[^a-z]+/).filter(Boolean);
  const raw = PLAN.map((r) => words.reduce((s, w) => s + (r.words.some((k) => w.startsWith(k) || (k.startsWith(w) && w.length > 3)) ? 1 : 0), 0.15));
  const ex = raw.map((v) => Math.exp(v * 1.1));
  const sum = ex.reduce((s, v) => s + v, 0);
  return ex.map((v) => v / sum);
}

export function LanguageScene({ expanded }: SceneProps) {
  const [query, setQuery] = useState(QUERIES[0]);
  const [draft, setDraft] = useState('');
  const scores = scoreRooms(query);
  const best = scores.indexOf(Math.max(...scores));
  const room = PLAN[best];
  const robot: Pt = { x: 336, y: 196 };
  const goal: Pt = { x: room.x + room.w / 2, y: room.y + room.h / 2 };
  const { ref, handlers } = useSvgDrag((p, start) => {
    if (!start) return;
    const hit = PLAN.findIndex((r) => p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h);
    if (hit >= 0) setQuery(PLAN[hit].words.slice(0, 2).join(' '));
  });

  return (
    <MiniFrame
      label="Searching a map with words"
      hint="Pick a description (or click a room). Each room’s scene tokens are compared with the text; the robot heads for the best match."
      svgRef={ref}
      handlers={handlers}
      cursor="pointer"
      readout={<>“{query}” → <b className="ok">{room.name}</b> ({Math.round(scores[best] * 100)}% of the match) · scores illustrative</>}
      controls={(
        <>
          <div className="mini-chips">
            {QUERIES.slice(0, expanded ? 4 : 3).map((q) => (
              <button key={q} type="button" className={q === query ? 'is-active' : ''} onClick={() => setQuery(q)}>{q}</button>
            ))}
          </div>
          {expanded && (
            <form className="mini-input" onSubmit={(e) => { e.preventDefault(); if (draft.trim()) setQuery(draft.trim()); }}>
              <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Describe a place, e.g. “a quiet room with a bed”" aria-label="Describe a place" />
              <button type="submit">Search</button>
            </form>
          )}
        </>
      )}
    >
      {PLAN.map((r, i) => (
        <g key={r.id} className={i === best ? 'mini-room is-match' : 'mini-room'}>
          <rect x={r.x} y={r.y} width={r.w} height={r.h} rx="6" style={{ fillOpacity: 0.08 + scores[i] * 0.5 }} />
          <text x={r.x + 8} y={r.y + 16}>{r.name}</text>
          <text x={r.x + 8} y={r.y + r.h - 8} className="mini-label small">{Math.round(scores[i] * 100)}%</text>
        </g>
      ))}
      <path d={`M${robot.x},${robot.y} L${robot.x},${Math.min(robot.y, goal.y + 40)} L${goal.x},${Math.min(robot.y, goal.y + 40)} L${goal.x},${goal.y}`} className="mini-plan" />
      <circle cx={goal.x} cy={goal.y} r="7" className="mini-goal" />
      <circle cx={robot.x} cy={robot.y} r="9" className="mini-robot" />
    </MiniFrame>
  );
}
