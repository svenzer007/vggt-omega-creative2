import { useEffect, useMemo, useRef, useState } from 'react';
import { MiniButton, MiniFrame, Segmented, Slider } from '../mini';
import { clampPt, dist, useEased, useSvgDrag, useTicker, type Pt } from '../miniKit';
import type { SceneProps } from './manipulation';

// ---------------------------------------------------------------- 10. fleet map merging

interface Fragment { name: string; tone: string; walls: [Pt, Pt][]; robot: Pt }
const FRAGMENTS: Fragment[] = [
  { name: 'Drone', tone: 'violet', walls: [[{ x: 90, y: 50 }, { x: 310, y: 50 }], [{ x: 200, y: 50 }, { x: 200, y: 100 }]], robot: { x: 150, y: 76 } },
  { name: 'Quadruped', tone: 'blue', walls: [[{ x: 90, y: 50 }, { x: 90, y: 200 }], [{ x: 90, y: 130 }, { x: 150, y: 130 }]], robot: { x: 120, y: 165 } },
  { name: 'Rover', tone: 'green', walls: [[{ x: 90, y: 200 }, { x: 310, y: 200 }], [{ x: 310, y: 50 }, { x: 310, y: 200 }], [{ x: 240, y: 150 }, { x: 310, y: 150 }]], robot: { x: 260, y: 178 } },
];
const SCRAMBLE = [{ dx: 28, dy: -8, a: 0.22 }, { dx: -30, dy: 10, a: -0.28 }, { dx: 24, dy: 12, a: 0.3 }];
const CENTRE: Pt = { x: 200, y: 125 };

export function FleetScene({ expanded }: SceneProps) {
  const [aligned, setAligned] = useState(false);
  const [offsets, setOffsets] = useState(SCRAMBLE);
  const k = useEased(aligned ? 1 : 0, 3.2);
  const dragging = useRef<number | null>(null);
  const { ref, handlers } = useSvgDrag((p, start) => {
    if (start) {
      // Grab the fragment whose robot is closest.
      let best = 0;
      FRAGMENTS.forEach((f, i) => { if (dist(p, place(f.robot, i)) < dist(p, place(FRAGMENTS[best].robot, best))) best = i; });
      dragging.current = best;
      setAligned(false);
    }
    const i = dragging.current;
    if (i === null) return;
    const q = clampPt(p, 40, 360, 30, 220);
    setOffsets((o) => o.map((s, j) => (j === i ? { ...s, dx: q.x - FRAGMENTS[i].robot.x, dy: q.y - FRAGMENTS[i].robot.y } : s)));
  });
  function place(p: Pt, i: number): Pt {
    const s = offsets[i];
    const a = s.a * (1 - k);
    const v = { x: p.x - CENTRE.x, y: p.y - CENTRE.y };
    return { x: CENTRE.x + v.x * Math.cos(a) - v.y * Math.sin(a) + s.dx * (1 - k), y: CENTRE.y + v.x * Math.sin(a) + v.y * Math.cos(a) + s.dy * (1 - k) };
  }
  const dots = (a: Pt, b: Pt): Pt[] => {
    const n = Math.max(2, Math.ceil(dist(a, b) / 9));
    return Array.from({ length: n }, (_, j) => ({ x: a.x + ((b.x - a.x) * j) / (n - 1), y: a.y + ((b.y - a.y) * j) / (n - 1) }));
  };

  return (
    <MiniFrame
      label="Merging maps from a drone, a quadruped and a rover"
      hint="Each robot mapped part of the building in its own frame. Run one joint pass to put every camera in one shared frame; drag a map to scramble it again."
      svgRef={ref}
      handlers={handlers}
      cursor="grab"
      readout={k > 0.98 ? <><b className="ok">One shared frame</b> · 3 robots · 3 different cameras · images in any order</> : <><b className="no">3 maps, 3 origins</b> · nothing lines up yet</>}
      controls={(
        <>
          <MiniButton primary onClick={() => setAligned(true)}>Run one joint pass</MiniButton>
          {expanded && <MiniButton onClick={() => { setAligned(false); setOffsets(SCRAMBLE.map((s) => ({ dx: s.dx * (0.5 + Math.random() * 0.8), dy: s.dy * (0.5 + Math.random() * 0.8), a: s.a * (0.5 + Math.random() * 0.8) }))); }}>Scramble</MiniButton>}
        </>
      )}
    >
      {FRAGMENTS.map((f, i) => (
        <g key={f.name} className={`mini-frag tone-${f.tone}`}>
          {f.walls.flatMap(([a, b]) => dots(a, b)).map((p, j) => { const q = place(p, i); return <circle key={j} cx={q.x} cy={q.y} r="2.6" />; })}
          {(() => { const r = place(f.robot, i); return (<g><circle cx={r.x} cy={r.y} r="8" className="mini-frag-robot" /><text x={r.x} y={r.y + 20} textAnchor="middle" className="mini-label">{f.name}</text></g>); })()}
        </g>
      ))}
    </MiniFrame>
  );
}

// ---------------------------------------------------------------- 11. people around a cobot

const BASE: Pt = { x: 200, y: 128 };
const PX_PER_M = 110;

const cobotSpeed = (person: Pt, miss: boolean): number => {
  const d = dist(person, BASE) / PX_PER_M;
  if (d < 0.5) return 0;
  return !miss && d < 1 ? 0.3 : 1;
};

export function CobotScene({ expanded, live }: SceneProps) {
  const [person, setPerson] = useState<Pt>({ x: 330, y: 70 });
  const [miss, setMiss] = useState(false);
  const t = useTicker(live);
  const tNow = useRef(0);
  useEffect(() => { tNow.current = t; }, [t]);
  // The arm angle is anchored whenever its speed changes, so it never jumps.
  const [anchor, setAnchor] = useState({ a: 0, t: 0, speed: 1 });
  const angleAt = (time: number) => anchor.a + (time - anchor.t) * 1.4 * anchor.speed;
  const update = (nextPerson: Pt, nextMiss: boolean) => {
    const speed = cobotSpeed(nextPerson, nextMiss);
    if (speed !== anchor.speed) setAnchor({ a: angleAt(tNow.current), t: tNow.current, speed });
  };
  const { ref, handlers } = useSvgDrag((p) => { const q = clampPt(p, 16, 384, 16, 224); setPerson(q); update(q, miss); });
  const d = dist(person, BASE) / PX_PER_M;
  const seen = !miss;
  const scanner = d < 0.5;
  const speed = cobotSpeed(person, miss);
  const a = angleAt(t);
  const tip = { x: BASE.x + Math.cos(a) * 80, y: BASE.y + Math.sin(a) * 80 };
  const elbow = { x: BASE.x + Math.cos(a + 0.5) * 44, y: BASE.y + Math.sin(a + 0.5) * 44 };
  const ring = useMemo(() => Array.from({ length: 26 }, (_, i) => ({ a: (i / 26) * Math.PI * 2, r: 13 + (i % 3) * 3 })), []);
  const state = scanner ? 'Stopped by the certified scanner' : speed < 1 ? 'Slowed to 30%' : 'Full speed';

  return (
    <MiniFrame
      label="Slowing a cobot when someone approaches"
      hint="Drag the person around the arm. Reconstructed people set the speed; a certified scanner still guards the inner zone."
      svgRef={ref}
      handlers={handlers}
      cursor="grab"
      readout={<>Closest person <b>{d.toFixed(2)} m</b> · <b className={speed === 1 ? '' : 'no'}>{state}</b>{miss && !scanner && d < 1 ? <> · <b className="no">model missed them</b></> : null}</>}
      controls={expanded && (
        <>
          <Segmented label="Presence detection" options={[['seen', 'Person detected'], ['miss', 'Model misses them']] as const} value={miss ? 'miss' : 'seen'} onChange={(v) => { setMiss(v === 'miss'); update(person, v === 'miss'); }} />
        </>
      )}
    >
      <circle cx={BASE.x} cy={BASE.y} r={PX_PER_M} className="mini-zone slow" />
      <circle cx={BASE.x} cy={BASE.y} r={PX_PER_M * 0.5} className="mini-zone stop" />
      <text x={BASE.x} y={BASE.y - PX_PER_M - 6} textAnchor="middle" className="mini-label small">1 m · slow zone (from reconstruction)</text>
      <text x={BASE.x} y={BASE.y + PX_PER_M * 0.5 + 14} textAnchor="middle" className="mini-label small">0.5 m · certified scanner</text>
      <line x1={BASE.x} y1={BASE.y} x2={elbow.x} y2={elbow.y} className={`mini-arm${speed < 1 ? ' slow' : ''}`} />
      <line x1={elbow.x} y1={elbow.y} x2={tip.x} y2={tip.y} className={`mini-arm${speed < 1 ? ' slow' : ''}`} />
      <circle cx={BASE.x} cy={BASE.y} r="12" className="mini-robot" />
      <g transform={`translate(${person.x} ${person.y})`}>
        {seen && ring.map((r, i) => <circle key={i} cx={Math.cos(r.a + t) * r.r} cy={Math.sin(r.a + t) * r.r} r="1.8" className="mini-pt" />)}
        <circle r="9" className="mini-person" />
        <circle r="4" cy="-1" className="mini-person-head" />
      </g>
    </MiniFrame>
  );
}

// ---------------------------------------------------------------- 12. dataset annotation

const EPISODES = Array.from({ length: 12 }, (_, i) => ({ id: i, hue: [0x83d8ff, 0xff8270, 0x67e2bd, 0xffc46b, 0x9f8cff][i % 5], rejected: i === 4 || i === 9, objects: 2 + (i % 3) }));

export function DatasetsScene({ expanded }: SceneProps) {
  const [progress, setProgress] = useState(7);
  const [layer, setLayer] = useState<'rgb' | 'depth' | 'both'>('both');
  const [flip, setFlip] = useState<Set<number>>(new Set());
  const { ref, handlers } = useSvgDrag((p, start) => {
    if (!start) return;
    const col = Math.floor((p.x - 20) / 92); const row = Math.floor((p.y - 18) / 70);
    if (col < 0 || col > 3 || row < 0 || row > 2) return;
    const i = row * 4 + col;
    setFlip((f) => { const n = new Set(f); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  });
  const done = EPISODES.filter((e) => e.id < progress);
  const kept = done.filter((e) => !e.rejected).length;
  const rejected = done.length - kept;

  return (
    <MiniFrame
      label="Adding 3D labels to a 2D robot dataset"
      hint="Drag the slider to annotate episodes offline. Click an episode to flip between colour and predicted depth."
      svgRef={ref}
      handlers={handlers}
      cursor="pointer"
      readout={<><b>{kept}</b> of 12 episodes now have poses and depth · <b className={rejected ? 'no' : ''}>{rejected}</b> rejected by the quality filter · offline, so speed doesn’t matter</>}
      controls={(
        <>
          <Slider label="Annotate" min={0} max={12} step={1} value={progress} onChange={setProgress} format={(v) => `${v}/12`} />
          {expanded && <Segmented label="Show" options={[['rgb', 'Colour'], ['depth', 'Depth'], ['both', 'Both']] as const} value={layer} onChange={setLayer} />}
        </>
      )}
    >
      {EPISODES.map((e) => {
        const x = 20 + (e.id % 4) * 92; const y = 18 + Math.floor(e.id / 4) * 70;
        const annotated = e.id < progress;
        const showDepth = annotated && !e.rejected && (layer === 'depth' || (layer === 'both' && !flip.has(e.id)) || (layer === 'rgb' && flip.has(e.id)));
        const c = `#${e.hue.toString(16).padStart(6, '0')}`;
        return (
          <g key={e.id} className={`mini-episode${annotated ? ' is-done' : ''}${annotated && e.rejected ? ' is-rejected' : ''}`}>
            <rect x={x} y={y} width="84" height="60" rx="6" className="mini-episode-frame" />
            {showDepth ? (
              <>
                <rect x={x} y={y} width="84" height="60" rx="6" fill={`url(#depth-grad)`} />
                {Array.from({ length: e.objects }, (_, j) => <rect key={j} x={x + 14 + j * 22} y={y + 26 - j * 3} width="14" height={16 + j * 3} rx="3" className="mini-depth-obj" />)}
              </>
            ) : (
              <>
                <rect x={x + 6} y={y + 36} width="72" height="18" rx="3" className="mini-episode-table" />
                {Array.from({ length: e.objects }, (_, j) => <rect key={j} x={x + 14 + j * 22} y={y + 22 - j * 3} width="14" height={16 + j * 3} rx="3" fill={c} opacity="0.85" />)}
              </>
            )}
            {annotated && !e.rejected && <path d={`M${x + 60},${y + 14} l10,-6 l0,12 Z`} className="mini-episode-cam" />}
            {annotated && e.rejected && <text x={x + 42} y={y + 34} textAnchor="middle" className="mini-label no">rejected</text>}
          </g>
        );
      })}
      <defs>
        <linearGradient id="depth-grad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3b2f7a" />
          <stop offset="0.6" stopColor="#2a7fa8" />
          <stop offset="1" stopColor="#ffb36b" />
        </linearGradient>
      </defs>
    </MiniFrame>
  );
}
