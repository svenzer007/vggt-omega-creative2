import { ArrowUpRight, Clock, Crosshair, Gauge, Layers, Ruler, Waves } from 'lucide-react';
import { useState } from 'react';
import { LIBERO, LIBERO_SUITES, type LiberoRow } from '../data/libero';

const PAPER = 'https://arxiv.org/abs/2605.15195';
type Suite = (typeof LIBERO_SUITES)[number][0];

/** Table 3 of the paper as an interactive bar chart. */
export function LiberoPanel() {
  const [suite, setSuite] = useState<Suite>('average');
  const [hover, setHover] = useState<LiberoRow | null>(null);
  const rows = [...LIBERO].sort((a, b) => a[suite] - b[suite]);
  const min = 40;
  const shown = hover ?? LIBERO.find((r) => r.highlight)!;
  const base = LIBERO.find((r) => r.name === 'OpenVLA-OFT')!;
  const top = LIBERO.find((r) => r.highlight)!;

  return (
    <section className="panel libero" aria-labelledby="libero-title">
      <div className="panel-head">
        <div>
          <p className="eyebrow">The one robotics result in the paper</p>
          <h3 id="libero-title">Frozen scene tokens lift a strong policy on every suite</h3>
          <p>VGGT-Ω stays frozen; its registers are added to OpenVLA-OFT’s inputs and only the policy is trained. LIBERO is a simulated manipulation benchmark, so this is not a real-robot result.</p>
        </div>
        <div className="panel-seg" role="radiogroup" aria-label="LIBERO task suite">
          {LIBERO_SUITES.map(([id, label]) => (
            <button key={id} type="button" role="radio" aria-checked={suite === id} className={suite === id ? 'is-active' : ''} onClick={() => setSuite(id)}>{label}</button>
          ))}
        </div>
      </div>
      <div className="libero-body">
        <ol className="libero-bars" onMouseLeave={() => setHover(null)}>
          {rows.map((r) => {
            const v = r[suite];
            return (
              <li key={r.name} className={r.highlight ? 'is-ours' : r === base ? 'is-base' : ''} onMouseEnter={() => setHover(r)} onFocus={() => setHover(r)} tabIndex={0}>
                <span className="libero-name">{r.name}</span>
                <span className="libero-track"><span style={{ width: `${((v - min) / (100 - min)) * 100}%` }} /></span>
                <b>{v.toFixed(1)}%</b>
              </li>
            );
          })}
        </ol>
        <aside className="libero-card" aria-live="polite">
          <span>{shown.highlight ? 'With VGGT-Ω scene tokens' : 'Selected method'}</span>
          <strong>{shown.name}</strong>
          <dl>
            {LIBERO_SUITES.map(([id, label]) => (
              <div key={id} className={id === suite ? 'is-on' : ''}><dt>{label}</dt><dd>{shown[id].toFixed(1)}</dd></div>
            ))}
          </dl>
          <p className="libero-delta">Over OpenVLA-OFT on {LIBERO_SUITES.find(([id]) => id === suite)![1].toLowerCase()}: <b>+{(top[suite] - base[suite]).toFixed(1)} points</b></p>
          <a href={PAPER} target="_blank" rel="noopener noreferrer">Paper, Sec. 4.4 · Table 3<ArrowUpRight size={12} aria-hidden="true" /></a>
        </aside>
      </div>
    </section>
  );
}

const LIMITS = [
  { icon: Clock, title: 'Speed on the robot', problem: 'The paper reports only large-batch GPU runtimes, not latency on embedded hardware.', fix: 'Use the 200M–1B variants, short frame windows, or the register-attention-only variant; or offload to a ground station.' },
  { icon: Waves, title: 'Not a streaming model', problem: 'It processes a set of frames at once instead of updating as each frame arrives.', fix: 'Reconstruct sliding windows and align them, as follow-up SLAM work did with VGGT.' },
  { icon: Ruler, title: 'No real-world scale', problem: 'Geometry comes without units; a metric-scale output was only tested in preliminary experiments.', fix: 'Take scale from joint encoders, wheel odometry, an IMU, or one depth reading, ideally as an extra input during fine-tuning.' },
  { icon: Crosshair, title: 'Precision', problem: 'In well-conditioned scenes, bundle adjustment still estimates cameras more precisely.', fix: 'Use VGGT-Ω as the starting point and refine with bundle adjustment.' },
  { icon: Layers, title: 'No point tracks', problem: 'VGGT-Ω dropped VGGT’s tracking head, so it does not output point tracks.', fix: 'Pair it with a separate tracker, or train a new head (5–10K iterations, per the authors).' },
] as const;

/** Constraints that stand between these ideas and a deployed robot, with runtimes from the paper. */
export function LimitsPanel() {
  const [frames, setFrames] = useState<'full' | 'register'>('full');
  const runtime = { full: 240.2, register: 11.7 };
  return (
    <section className="panel limits" aria-labelledby="limits-title">
      <div className="panel-head">
        <div>
          <p className="eyebrow">Before any of this ships</p>
          <h3 id="limits-title">What stands in the way, and how to work around it</h3>
          <p>Offline uses (labelling datasets, building twins, calibrating) sidestep most of these. Closed-loop control runs into all of them.</p>
        </div>
      </div>
      <div className="limits-body">
        <ul className="limits-list">
          {LIMITS.map(({ icon: Icon, title, problem, fix }) => (
            <li key={title}>
              <span className="limits-icon"><Icon size={17} aria-hidden="true" /></span>
              <div>
                <strong>{title}</strong>
                <p>{problem}</p>
                <p className="limits-fix">{fix}</p>
              </div>
            </li>
          ))}
        </ul>
        <aside className="runtime">
          <span className="runtime-label"><Gauge size={15} aria-hidden="true" />Runtime for 1,000 frames</span>
          <div className="panel-seg small" role="radiogroup" aria-label="Model variant">
            <button type="button" role="radio" aria-checked={frames === 'full'} className={frames === 'full' ? 'is-active' : ''} onClick={() => setFrames('full')}>Default model</button>
            <button type="button" role="radio" aria-checked={frames === 'register'} className={frames === 'register' ? 'is-active' : ''} onClick={() => setFrames('register')}>Register attention only</button>
          </div>
          <div className="runtime-figure">
            <strong>{runtime[frames].toFixed(1)} s</strong>
            <span>{frames === 'full' ? 'Full accuracy' : 'About 6% of the FLOPs, accuracy near the original VGGT'}</span>
          </div>
          <div className="runtime-bars">
            {(['full', 'register'] as const).map((k) => (
              <div key={k} className={k === frames ? 'is-on' : ''}>
                <i style={{ width: `${(runtime[k] / runtime.full) * 100}%` }} />
                <b>{runtime[k]} s</b>
              </div>
            ))}
          </div>
          <p className="runtime-note">Frames that fit in one pass: about 1,250 for VGGT-Ω vs about 750 for Depth Anything 3 (paper, Sec. 4.2 and 5).</p>
          <a href={PAPER} target="_blank" rel="noopener noreferrer">Read the paper<ArrowUpRight size={12} aria-hidden="true" /></a>
        </aside>
      </div>
    </section>
  );
}
