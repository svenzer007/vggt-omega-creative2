import { useCallback, useEffect, useRef, useState } from 'react';

/** Every mini scene draws in a 400 × 240 viewBox. */
export const W = 400;
export const H = 240;

export interface Pt { x: number; y: number }

export const clampPt = (p: Pt, x0: number, x1: number, y0: number, y1: number): Pt => ({ x: Math.min(x1, Math.max(x0, p.x)), y: Math.min(y1, Math.max(y0, p.y)) });
export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
export const deg = (r: number) => (r * 180) / Math.PI;

/**
 * Pointer handling for an SVG scene: converts client coordinates to viewBox units and
 * calls `onDrag` while a pointer is down (or on hover when `hover` is set).
 */
export function useSvgDrag(onDrag: (p: Pt, start: boolean) => void, hover = false) {
  const ref = useRef<SVGSVGElement>(null);
  const down = useRef(false);
  const toLocal = useCallback((x: number, y: number): Pt | null => {
    const svg = ref.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const p = new DOMPoint(x, y).matrixTransform(ctm.inverse());
    return { x: p.x, y: p.y };
  }, []);
  const handlers = {
    onPointerDown: (e: React.PointerEvent<SVGSVGElement>) => {
      const p = toLocal(e.clientX, e.clientY);
      if (!p) return;
      down.current = true;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      onDrag(p, true);
    },
    onPointerMove: (e: React.PointerEvent<SVGSVGElement>) => {
      if (!down.current && !(hover && e.pointerType === 'mouse')) return;
      const p = toLocal(e.clientX, e.clientY);
      if (p) onDrag(p, false);
    },
    onPointerUp: () => { down.current = false; },
    onPointerCancel: () => { down.current = false; },
  };
  return { ref, handlers };
}

/** Re-renders on every animation frame while `running`; returns seconds since mount. */
export function useTicker(running = true): number {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!running) return undefined;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return undefined;
    let frame = 0;
    const start = performance.now() - t * 1000;
    const loop = (now: number) => { setT((now - start) / 1000); frame = requestAnimationFrame(loop); };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);
  return t;
}

/** Eases a number toward a target over time (for "snap" animations). */
export function useEased(target: number, speed = 6): number {
  const [v, setV] = useState(target);
  const vRef = useRef(target);
  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      vRef.current += (target - vRef.current) * (1 - Math.exp(-speed * dt));
      setV(vRef.current);
      if (Math.abs(target - vRef.current) > 1e-3) frame = requestAnimationFrame(loop);
      else { vRef.current = target; setV(target); }
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [target, speed]);
  return v;
}
