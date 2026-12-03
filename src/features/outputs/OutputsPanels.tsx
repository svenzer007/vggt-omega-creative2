import { useState } from 'react';
import type { DatasetKey, Method } from './outputsContent';
import { CAMERA_TABLE, DATASETS, DEPTH_TABLE, LIMITATIONS, METHODS } from './outputsContent';
import './outputs.css';

type Metric = 'auc3' | 'auc30' | 'delta' | 'absrel';
const METRICS: { key: Metric; label: string; higher: boolean; table: 'cam' | 'depth'; idx: 0 | 1 }[] = [
  { key: 'auc3', label: 'Camera AUC@3°', higher: true, table: 'cam', idx: 0 },
  { key: 'auc30', label: 'Camera AUC@30°', higher: true, table: 'cam', idx: 1 },
  { key: 'delta', label: 'Depth δ<1.25 (%)', higher: true, table: 'depth', idx: 0 },
  { key: 'absrel', label: 'Depth AbsRel', higher: false, table: 'depth', idx: 1 },
];

export function ResultsExplorer() {
  const [ds, setDs] = useState<DatasetKey>('sintel');
  const [metric, setMetric] = useState<Metric>('auc3');
  const m = METRICS.find((x) => x.key === metric)!;
  const table = m.table === 'cam' ? CAMERA_TABLE : DEPTH_TABLE;
  const values = METHODS.map((name) => ({ name, v: table[name][ds][m.idx] }));
  const max = Math.max(...values.map((x) => x.v));
  const best = m.higher ? max : Math.min(...values.map((x) => x.v));
  const isOurs = (n: Method) => n.startsWith('Ours');
  const dsInfo = DATASETS.find((d) => d.key === ds)!;

  return (
    <div className="out-results">
      <div className="out-results-controls">
        <div>
          <span className="out-ctl-label">Dataset</span>
          <div className="out-seg" role="group" aria-label="Dataset">
            {DATASETS.map((d) => (
              <button key={d.key} type="button" className={ds === d.key ? 'is-on' : ''} aria-pressed={ds === d.key} onClick={() => setDs(d.key)}>
                {d.name}<small className={`out-ds-${d.type}`}>{d.type}</small>
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="out-ctl-label">Metric</span>
          <div className="out-seg" role="group" aria-label="Metric">
            {METRICS.map((x) => (
              <button key={x.key} type="button" className={metric === x.key ? 'is-on' : ''} aria-pressed={metric === x.key} onClick={() => setMetric(x.key)}>{x.label}</button>
            ))}
          </div>
        </div>
      </div>
      <div className="out-bars" role="img" aria-label={`${m.label} on ${dsInfo.name} for each method`}>
        <p className="out-bars-title">{m.label} on {dsInfo.name} ({dsInfo.type} scenes) · {m.higher ? 'higher' : 'lower'} is better</p>
        {values.map(({ name, v }) => (
          <div key={name} className={`out-bar${isOurs(name) ? ' is-ours' : ''}${v === best ? ' is-best' : ''}`}>
            <span>{name.replace('Ours', 'VGGT-Ω')}</span>
            <div className="out-bar-track"><div style={{ width: `${(v / (max || 1)) * 100}%` }} /></div>
            <b>{m.key === 'absrel' ? v.toFixed(3) : v.toFixed(1)}{v === best ? ' ★' : ''}</b>
          </div>
        ))}
      </div>
      <p className="out-small">From the paper’s Table 1 (camera pose) and Table 2 (depth), 10 frames sampled per sequence. AUC@θ is the area under the curve of pose-error accuracy up to θ degrees. δ&lt;1.25 is the share of pixels whose predicted depth is within a factor of 1.25 of ground truth. AbsRel is the mean absolute relative depth error. ★ = best in the column.</p>
    </div>
  );
}

const HEADLINES = [
  { big: '40.0', unit: 'AUC@3°', label: 'Camera pose on Sintel (dynamic)', vs: 'original VGGT: 15.0 · best other: MegaSaM 22.5', src: 'Table 1' },
  { big: '36.4', unit: 'AUC@3°', label: 'Camera pose on 7 Scenes (static)', vs: 'original VGGT: 10.9 · best other: DA3 18.7', src: 'Table 1' },
  { big: '93.5%', unit: 'δ<1.25', label: 'Depth on Sintel', vs: 'original VGGT: 79.2% · best other: DA3 86.1%', src: 'Table 2' },
  { big: '0.009', unit: 'AbsRel', label: 'Depth on ETH3D', vs: 'original VGGT: 0.036 · best other: DA3 0.015', src: 'Table 2' },
];

export function HeadlineResults() {
  return (
    <>
      <div className="out-headlines">
        {HEADLINES.map((h) => (
          <div key={h.label} className="out-headline">
            <span className="card-label">{h.src} · VGGT-Ω 10B</span>
            <strong>{h.big}<small>{h.unit}</small></strong>
            <p>{h.label}</p>
            <em>{h.vs}</em>
          </div>
        ))}
      </div>
      <div className="out-note-card out-results-note">
        <b>What these comparisons are, and aren’t</b>
        <p>The baselines are learned feed-forward models (original VGGT, DA3, PI3, MapAnything, MonST3R) and one optimization-based dynamic method (MegaSaM, which VGGT-Ω runs about 50× faster than, per the paper). There is no COLMAP / classical-SfM row in Tables 1–2. The main tables report cameras and depth; point-map error appears only in the ablations (see Tab 3). The authors also note that bundle adjustment remains more precise in well-conditioned settings, and that VGGT-Ω output can initialize it.</p>
      </div>
    </>
  );
}

export function LimitationsGrid() {
  return (
    <div className="out-limits">
      {LIMITATIONS.map((l) => (
        <article key={l.title} className="info-card accent-coral">
          <span className="card-label">{l.source}</span>
          <h3>{l.title}</h3>
          <div className="card-body">
            <p>{l.paper}</p>
            <p className="out-limit-robot"><b>For a robot:</b> {l.robot}</p>
          </div>
        </article>
      ))}
    </div>
  );
}
