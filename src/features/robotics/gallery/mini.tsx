import { useId, type ReactNode } from 'react';
import { H, W, type Pt } from './miniKit';

interface MiniFrameProps {
  label: string;
  hint: string;
  readout: ReactNode;
  children: ReactNode;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  handlers?: Partial<React.SVGProps<SVGSVGElement>>;
  controls?: ReactNode;
  cursor?: 'crosshair' | 'grab' | 'pointer' | 'default';
  onKey?: (key: string) => boolean;
}

/** The figure shell shared by every mini scene: the SVG, a hint and a live readout. */
export function MiniFrame({ label, hint, readout, children, svgRef, handlers, controls, cursor = 'crosshair', onKey }: MiniFrameProps) {
  const id = useId();
  return (
    <figure className="mini">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`${label}. ${hint}`}
        aria-describedby={`${id}-out`}
        tabIndex={0}
        style={{ cursor, touchAction: 'pan-y' }}
        onKeyDown={(e) => { if (onKey?.(e.key)) e.preventDefault(); }}
        {...handlers}
      >
        <defs>
          <pattern id={`${id}-grid`} width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M20 0H0V20" fill="none" className="mini-grid" />
          </pattern>
        </defs>
        <rect width={W} height={H} className="mini-bg" />
        <rect width={W} height={H} fill={`url(#${id}-grid)`} />
        {children}
      </svg>
      {controls && <div className="mini-controls">{controls}</div>}
      <figcaption>
        <span className="mini-hint">{hint}</span>
        <span className="mini-out" id={`${id}-out`} aria-live="polite">{readout}</span>
      </figcaption>
    </figure>
  );
}

export function Slider({ label, min, max, step, value, onChange, format }: { label: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void; format: (v: number) => string }) {
  return (
    <label className="mini-slider">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <output>{format(value)}</output>
    </label>
  );
}

export function Segmented<T extends string>({ label, options, value, onChange }: { label: string; options: readonly (readonly [T, string])[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="mini-seg" role="radiogroup" aria-label={label}>
      {options.map(([id, text]) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} className={value === id ? 'is-active' : ''} onClick={() => onChange(id)}>{text}</button>
      ))}
    </div>
  );
}

export function MiniButton({ children, onClick, primary = false }: { children: ReactNode; onClick: () => void; primary?: boolean }) {
  return <button type="button" className={`mini-btn${primary ? ' is-primary' : ''}`} onClick={onClick}>{children}</button>;
}

/** A camera glyph: a small frustum wedge at `p` pointing along angle `a` (radians, 0 = +x). */
export function CamGlyph({ p, a, size = 16, className = 'mini-cam', fov = 0.55 }: { p: Pt; a: number; size?: number; className?: string; fov?: number }) {
  const l = { x: p.x + Math.cos(a - fov) * size * 1.6, y: p.y + Math.sin(a - fov) * size * 1.6 };
  const r = { x: p.x + Math.cos(a + fov) * size * 1.6, y: p.y + Math.sin(a + fov) * size * 1.6 };
  return (
    <g className={className}>
      <path d={`M${p.x},${p.y} L${l.x},${l.y} L${r.x},${r.y} Z`} />
      <circle cx={p.x} cy={p.y} r={size * 0.32} />
    </g>
  );
}
