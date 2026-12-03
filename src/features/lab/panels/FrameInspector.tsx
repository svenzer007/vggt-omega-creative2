import { Crosshair } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { decodeDepth, type LoadedScene } from '../data/scene';
import { CONF_STOPS, DEPTH_STOPS, rampCss, rampRGB } from '../viewer/colors';

interface Maps { width: number; height: number; depth: Uint8ClampedArray; conf: Uint8ClampedArray }

async function grayPixels(url: string): Promise<{ width: number; height: number; data: Uint8ClampedArray }> {
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2D canvas unavailable');
  ctx.drawImage(img, 0, 0);
  const rgba = ctx.getImageData(0, 0, c.width, c.height).data;
  const data = new Uint8ClampedArray(c.width * c.height);
  for (let i = 0; i < data.length; i++) data[i] = rgba[i * 4];
  return { width: c.width, height: c.height, data };
}

const LUT = (stops: readonly (readonly number[])[]) => Array.from({ length: 256 }, (_, i) => rampRGB(stops, i / 255));
const DEPTH_LUT = LUT(DEPTH_STOPS);
const CONF_LUT = LUT(CONF_STOPS);

function Colorized({ maps, kind, label, onHover, onPick }: { maps: Maps; kind: 'depth' | 'conf'; label: string; onHover: (u: number, v: number) => void; onPick: (u: number, v: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx) return;
    c.width = maps.width;
    c.height = maps.height;
    const out = ctx.createImageData(maps.width, maps.height);
    const src = kind === 'depth' ? maps.depth : maps.conf;
    const lut = kind === 'depth' ? DEPTH_LUT : CONF_LUT;
    for (let i = 0; i < src.length; i++) {
      const col = lut[src[i]];
      out.data[i * 4] = col[0]; out.data[i * 4 + 1] = col[1]; out.data[i * 4 + 2] = col[2]; out.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(out, 0, 0);
  }, [maps, kind]);
  return <Panel label={label} onHover={onHover} onPick={onPick}><canvas ref={ref} /></Panel>;
}

function Panel({ label, children, onHover, onPick }: { label: string; children: React.ReactNode; onHover: (u: number, v: number) => void; onPick: (u: number, v: number) => void }) {
  const pos = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [Math.min(0.999, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(0.999, Math.max(0, (e.clientY - r.top) / r.height))] as const;
  };
  return (
    <figure className="inspect-panel">
      <div className="inspect-image" onPointerMove={(e) => onHover(...pos(e))} onPointerDown={(e) => onPick(...pos(e))} role="presentation">
        {children}
      </div>
      <figcaption>{label}</figcaption>
    </figure>
  );
}

interface Props {
  scene: LoadedScene;
  frame: number;
  onPick: (frame: number, u: number, v: number, depthByte: number) => void;
}

/**
 * One frame, three ways: the picture the model saw, its predicted depth and the
 * model's confidence. Hover reads values; click drops a marker on that pixel's 3D point.
 */
export function FrameInspector({ scene, frame, onPick }: Props) {
  const f = scene.meta.frames[frame];
  const [maps, setMaps] = useState<Maps | null>(null);
  const [hover, setHover] = useState<{ u: number; v: number } | null>(null);
  useEffect(() => {
    let alive = true;
    Promise.all([grayPixels(scene.base + f.depth), grayPixels(scene.base + f.conf)])
      .then(([d, c]) => { if (alive) setMaps({ width: d.width, height: d.height, depth: d.data, conf: c.data }); })
      .catch(() => { if (alive) setMaps(null); });
    return () => { alive = false; };
  }, [scene, f]);

  const sample = (u: number, v: number) => {
    if (!maps) return null;
    const i = Math.floor(v * maps.height) * maps.width + Math.floor(u * maps.width);
    return { depthByte: maps.depth[i], confByte: maps.conf[i] };
  };
  const read = hover ? sample(hover.u, hover.v) : null;
  const pick = (u: number, v: number) => {
    const s = sample(u, v);
    if (s) onPick(frame, u, v, s.depthByte);
  };
  const legend = useMemo(() => ({ depth: rampCss(DEPTH_STOPS), conf: rampCss(CONF_STOPS) }), []);

  return (
    <section className="inspector" aria-label={`Frame ${frame + 1} inspector`}>
      <header className="inspector-head">
        <div>
          <span className="lab-kicker">Frame {frame + 1} of {scene.meta.frames.length} · {f.t.toFixed(1)} s into the video</span>
          <p>Hover to read the prediction at a pixel; <strong>click to place that pixel in 3D</strong>.</p>
        </div>
        <div className="inspector-read" aria-live="polite">
          <Crosshair size={14} aria-hidden="true" />
          {read
            ? <>depth ≈ <b>{decodeDepth(scene.meta, read.depthByte).toFixed(2)}</b> units · confidence <b>top {Math.max(1, 100 - Math.round((read.confByte / 255) * 100))}%</b></>
            : <span>move over an image</span>}
        </div>
      </header>
      <div className="inspector-grid">
        <Panel label="What the model saw (688 × 384)" onHover={(u, v) => setHover({ u, v })} onPick={pick}>
          <img src={scene.base + f.image} alt={`Frame ${frame + 1} as input to the model`} />
        </Panel>
        {maps ? (
          <>
            <Colorized maps={maps} kind="depth" label="Predicted depth: near → far" onHover={(u, v) => setHover({ u, v })} onPick={pick} />
            <Colorized maps={maps} kind="conf" label="Confidence: low → high" onHover={(u, v) => setHover({ u, v })} onPick={pick} />
          </>
        ) : (
          <>
            <div className="inspect-panel is-loading" />
            <div className="inspect-panel is-loading" />
          </>
        )}
      </div>
      <div className="inspector-legends" aria-hidden="true">
        <span />
        <span><i style={{ background: legend.depth }} />near<em>far</em></span>
        <span><i style={{ background: legend.conf }} />low<em>high</em></span>
      </div>
    </section>
  );
}
