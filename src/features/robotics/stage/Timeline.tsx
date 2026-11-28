import { useEffect, useRef } from 'react';
import type { ShowcaseStep } from '../data/showcases';
import type { PlaybackClock } from './playback';

const formatTime = (t: number): string => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

interface TimelineProps {
  clock: PlaybackClock;
  steps: readonly ShowcaseStep[];
  duration: number;
  current: number;
}

/**
 * Scrubber for the play-through. Drag or click anywhere to seek, click a step marker
 * to jump to it; arrow keys move one second, Page Up/Down move one step.
 * Time is written straight to the DOM from the clock, not through React state.
 */
export function Timeline({ clock, steps, duration, current }: TimelineProps) {
  const track = useRef<HTMLDivElement>(null);
  const fill = useRef<HTMLDivElement>(null);
  const handle = useRef<HTMLDivElement>(null);
  const readout = useRef<HTMLSpanElement>(null);
  const wasPlaying = useRef(false);

  useEffect(() => clock.onTime((t) => {
    const k = Math.max(0, Math.min(1, t / duration));
    if (fill.current) fill.current.style.transform = `scaleX(${k})`;
    if (handle.current) handle.current.style.left = `${k * 100}%`;
    if (readout.current) readout.current.textContent = `${formatTime(t)} / ${formatTime(duration)}`;
    track.current?.setAttribute('aria-valuenow', t.toFixed(1));
  }), [clock, duration]);

  const seekFromPointer = (clientX: number) => {
    const r = track.current?.getBoundingClientRect();
    if (!r) return;
    clock.seek(((clientX - r.left) / r.width) * duration);
  };

  return (
    <div className="timeline">
      <div
        ref={track}
        className="timeline-track"
        role="slider"
        tabIndex={0}
        aria-label="Play-through position"
        aria-valuemin={0}
        aria-valuemax={duration}
        aria-valuetext={`Step ${current + 1} of ${steps.length}: ${steps[current]?.title ?? ''}`}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest('.timeline-marker')) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          wasPlaying.current = clock.getState().playing;
          clock.pause();
          seekFromPointer(e.clientX);
        }}
        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) seekFromPointer(e.clientX); }}
        onPointerUp={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          e.currentTarget.releasePointerCapture(e.pointerId);
          if (wasPlaying.current && clock.t < duration) clock.play();
        }}
        onKeyDown={(e) => {
          const moves: Record<string, () => void> = {
            ArrowLeft: () => clock.seek(clock.t - 1),
            ArrowRight: () => clock.seek(clock.t + 1),
            PageUp: () => clock.jumpToStep(current + 1),
            PageDown: () => clock.jumpToStep(current - 1),
            Home: () => clock.seek(0),
            End: () => clock.seek(duration),
          };
          const fn = moves[e.key];
          if (fn) { e.preventDefault(); fn(); }
        }}
      >
        <div className="timeline-rail">
          <div ref={fill} className="timeline-fill" />
        </div>
        {steps.map((s, i) => (
          <button
            key={s.title}
            type="button"
            className={`timeline-marker${i === current ? ' is-current' : ''}${i < current ? ' is-past' : ''}`}
            style={{ left: `${(s.at / duration) * 100}%` }}
            onClick={() => clock.jumpToStep(i)}
            aria-label={`Jump to step ${i + 1}: ${s.title}`}
            tabIndex={-1}
          >
            <span className="timeline-tip">{i + 1}. {s.title}</span>
          </button>
        ))}
        <div ref={handle} className="timeline-handle" aria-hidden="true" />
      </div>
      <span ref={readout} className="timeline-time" aria-hidden="true">0:00 / {formatTime(duration)}</span>
    </div>
  );
}
