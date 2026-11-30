import { useEffect, useRef, useState } from 'react';
import { EVIDENCE, MODEL_SIZES } from './content';
import './inside-vggt.css';

function useInView<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen || !ref.current) return;
    const io = new IntersectionObserver(([e]) => { if (e?.isIntersecting) { setSeen(true); io.disconnect(); } }, { threshold: 0.25 });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [seen]);
  return [ref, seen] as const;
}

export function EvidenceCharts() {
  const [ref, seen] = useInView<HTMLDivElement>();
  return (
    <>
      <div className="ivo-evidence" ref={ref}>
        {EVIDENCE.map((c) => (
          <article key={c.title} className="info-card ivo-ev-card">
            <h3>{c.title}</h3>
            <p className="ivo-ev-metric">{c.metric}</p>
            {c.rows.map(([label, value, accent]) => (
              <div className="ivo-bar" key={label}>
                <span>{label}</span>
                <div className="ivo-track">
                  <div className={`ivo-fill ivo-fill-${accent}`} style={{ width: seen ? `${(value / c.max) * 100}%` : 0 }} />
                </div>
                <b>{value.toFixed(c.decimals)}</b>
              </div>
            ))}
            <p className="ivo-ev-take">{c.takeaway}</p>
          </article>
        ))}
      </div>
      <div className="ivo-sizes">
        <table>
          <caption>Model sizes trained in the paper</caption>
          <thead><tr><th scope="col">Variant</th><th scope="col">Blocks</th><th scope="col">Hidden width</th></tr></thead>
          <tbody>{MODEL_SIZES.map((s) => <tr key={s.name}><td>{s.name}</td><td>{s.blocks}</td><td>{s.width}</td></tr>)}</tbody>
        </table>
        <p>Training: AdamW for 240K iterations (160K supervised → 50K self-supervised → 30K supervised), 1–24 frames per sample, ~512×512 image area, 128 H100 GPUs. Ablation numbers are the paper’s point-map error; the exact ablation setup is in its experiments section.</p>
      </div>
    </>
  );
}
