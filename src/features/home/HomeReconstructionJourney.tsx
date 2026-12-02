import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import './home.css';

const states = [
  {
    name: 'Observe',
    summary: 'Three images record appearance, but each pixel has lost its depth.',
  },
  {
    name: 'Relate',
    summary: 'Colored observations identify the same scene landmarks across views.',
  },
  {
    name: 'Reconstruct',
    summary: 'Shared rays constrain landmark positions and place the cameras together.',
  },
] as const;

const scenePoints = [
  [330, 76, '#83d8ff'], [365, 96, '#9f8cff'], [401, 65, '#ff8270'], [435, 112, '#67e2bd'],
  [351, 139, '#ffc46b'], [392, 153, '#83d8ff'], [426, 166, '#ee7dff'], [459, 142, '#77a8ff'],
] as const;

export function HomeReconstructionJourney() {
  const [active, setActive] = useState(0);
  return (
    <div className="home-journey">
      <div className="home-journey-topline"><span>Synthetic concept scene</span><button onClick={() => setActive(0)} disabled={active === 0}><RotateCcw size={14} aria-hidden="true" />Reset</button></div>
      <svg viewBox="0 0 560 325" role="img" aria-label={`${states[active].name} stage: ${states[active].summary}`}>
        <defs>
          <linearGradient id="home-frame" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#182749" /><stop offset="1" stopColor="#0c1325" /></linearGradient>
          <radialGradient id="home-glow"><stop stopColor="#8376ff" stopOpacity=".24" /><stop offset="1" stopColor="#8376ff" stopOpacity="0" /></radialGradient>
        </defs>
        <circle cx="402" cy="133" r="130" fill="url(#home-glow)" opacity={active === 2 ? 1 : .32} />
        {[0, 1, 2].map((view) => {
          const x = 24 + view * 15;
          const y = 28 + view * 84;
          const markerX = x + 74 + view * 7;
          const markerY = y + 38 - view * 5;
          return (
            <g key={view}>
              <rect x={x} y={y} width="142" height="78" rx="8" fill="url(#home-frame)" stroke={view === 1 ? '#83d8ff' : '#3c496b'} />
              <path d={`M${x + 8} ${y + 62}l28-25 22 16 23-30 51 39`} fill="none" stroke="#657394" strokeWidth="2" />
              <rect x={x + 18} y={y + 17} width="30" height="20" fill="none" stroke="#334665" />
              <circle cx={markerX} cy={markerY} r={active >= 1 ? 6 : 4} fill={active >= 1 ? '#ff8270' : '#bbc5d8'} />
              {active >= 1 && <><circle cx={x + 43} cy={y + 55} r="5" fill="#83d8ff" /><circle cx={x + 111} cy={y + 49} r="5" fill="#67e2bd" /></>}
              <text x={x + 10} y={y + 14}>VIEW {view + 1}</text>
            </g>
          );
        })}
        <g className={`home-cross-view ${active >= 1 ? 'is-visible' : ''}`}>
          <path d="M98 66 113 145 128 224" /><path d="M67 83 82 167 97 251" /><path d="M135 77 150 161 165 245" />
        </g>
        <g className={`home-reconstruction ${active === 2 ? 'is-visible' : ''}`}>
          <path className="home-ray" d="M218 240 330 76M260 273 330 76M296 238 401 65M218 240 435 112M260 273 392 153" />
          <g className="home-camera"><path d="m210 239 22-14v28z" /><circle cx="209" cy="239" r="4" /><path d="m253 272 22-14v28z" /><circle cx="252" cy="272" r="4" /><path d="m288 237 22-14v28z" /><circle cx="287" cy="237" r="4" /></g>
          {scenePoints.map(([cx, cy, fill]) => <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="5" fill={fill} />)}
          <path className="home-axis" d="M322 260h173M322 260v-48M322 260l-25 18" />
          <text x="500" y="264">x</text><text x="317" y="205">y</text><text x="285" y="285">z</text>
        </g>
        {active < 2 && <g className="home-unknown-depth"><path d="M304 42h205v180H304z" /><text x="406" y="123">{active === 0 ? 'DEPTH IS NOT IN ONE IMAGE' : 'MULTIPLE RAYS ADD CONSTRAINTS'}</text><text x="406" y="145">{active === 0 ? 'one pixel · many possible 3D points' : 'same landmark · different viewpoints'}</text></g>}
      </svg>
      <div className="home-journey-controls" role="group" aria-label="Reconstruction concept stages">
        {states.map((state, index) => <button key={state.name} className={active === index ? 'is-active' : ''} aria-pressed={active === index} onClick={() => setActive(index)}><span>{index + 1}</span>{state.name}</button>)}
      </div>
      <p className="home-journey-summary" aria-live="polite"><strong>{states[active].name}.</strong> {states[active].summary}</p>
    </div>
  );
}

