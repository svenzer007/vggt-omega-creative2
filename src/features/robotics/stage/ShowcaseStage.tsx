import { ArrowRight, Bot, ChevronLeft, ChevronRight, Crosshair, Hand, Move3d, Pause, Play, RotateCcw, Ruler, Users, Wind } from 'lucide-react';
import { Suspense, lazy, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { SHOWCASES, type ShowcaseId, type ViewMode } from '../data/showcases';
import { PlaybackClock, useClockDriver, usePlayback } from './playback';
import './stage.css';
import { Timeline } from './Timeline';

const StageCanvas = lazy(() => import('../three/StageCanvas'));

const ICONS: Record<ShowcaseId, typeof Hand> = { grasp: Hand, human: Ruler, crowd: Users, drone: Wind };

function hasWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq) return undefined;
    const fn = () => setReduced(mq.matches);
    mq.addEventListener?.('change', fn);
    return () => mq.removeEventListener?.('change', fn);
  }, []);
  return reduced;
}

/** True while the element is on screen and the tab is visible (so the GPU can rest otherwise). */
function useActive(ref: React.RefObject<HTMLElement | null>): boolean {
  const [onScreen, setOnScreen] = useState(true);
  const [visible, setVisible] = useState(() => document.visibilityState !== 'hidden');
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return undefined;
    const io = new IntersectionObserver(([e]) => setOnScreen(e.isIntersecting), { threshold: 0.05 });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  useEffect(() => {
    const fn = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', fn);
    return () => document.removeEventListener('visibilitychange', fn);
  }, []);
  return onScreen && visible;
}

/**
 * The four large showcases. One is shown at a time in a full-width 3D stage with its
 * story embedded: a narration panel, a play-through timeline and a view toggle that
 * compares a baseline with VGGT-Ω. Everything in the scene is simulated.
 */
export function ShowcaseStage() {
  const [index, setIndex] = useState(0);
  const [mode, setMode] = useState<ViewMode>('story');
  const [recenter, setRecenter] = useState(0);
  const [interacted, setInteracted] = useState(false);
  const [fading, setFading] = useState(false);
  const reduced = useReducedMotion();
  const webgl = useMemo(() => hasWebGL(), []);
  const clock = useMemo(() => new PlaybackClock(SHOWCASES[0].duration), []);
  const state = usePlayback(clock);
  const stageRef = useRef<HTMLElement>(null);
  const tabProgress = useRef<HTMLSpanElement[]>([]);
  const active = useActive(stageRef);
  const showcase = SHOWCASES[index];
  const step = showcase.steps[state.step] ?? showcase.steps[0];
  const indexRef = useRef(index);
  useLayoutEffect(() => { indexRef.current = index; }, [index]);
  useClockDriver(clock, active && webgl);

  const loadShowcase = useCallback((i: number) => {
    const s = SHOWCASES[i];
    clock.load(s.duration, s.steps.map((x) => x.at), !reduced && webgl);
  }, [clock, reduced, webgl]);

  // Load on mount, and restart if reduced-motion or WebGL availability changes.
  useEffect(() => loadShowcase(indexRef.current), [loadShowcase]);

  useEffect(() => clock.onTime((t) => {
    tabProgress.current.forEach((el, i) => {
      if (el) el.style.transform = `scaleX(${i === index ? t / showcase.duration : 0})`;
    });
  }), [clock, index, showcase.duration]);

  const select = useCallback((i: number) => {
    const next = (i + SHOWCASES.length) % SHOWCASES.length;
    if (next === index) return;
    setMode('story');
    setInteracted(false);
    if (reduced) { loadShowcase(next); setIndex(next); return; }
    setFading(true);
    window.setTimeout(() => { loadShowcase(next); setIndex(next); setFading(false); }, 260);
  }, [index, reduced, loadShowcase]);

  const onTabKey = (e: React.KeyboardEvent) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const next = (index + dir + SHOWCASES.length) % SHOWCASES.length;
    select(next);
    document.getElementById(`stage-tab-${SHOWCASES[next].id}`)?.focus();
  };

  const nextShowcase = SHOWCASES[(index + 1) % SHOWCASES.length];
  const PlayIcon = state.ended ? RotateCcw : state.playing ? Pause : Play;
  const beforeOutput = mode === 'vggt' && state.step < showcase.outputStep;

  return (
    <section ref={stageRef} className="stage" aria-labelledby="stage-title" style={{ '--accent-step': `${state.step}` } as CSSProperties}>
      <div className={`stage-viewport${fading ? ' is-fading' : ''}`}>
        {webgl ? (
          <Suspense fallback={<div className="stage-loading" role="status"><span className="stage-spinner" />Loading the 3D scene…</div>}>
            <StageCanvas
              clock={clock}
              showcase={showcase}
              mode={mode}
              shot={step.shot}
              recenter={recenter}
              active={active}
              reduced={reduced}
              onInteract={() => setInteracted(true)}
            />
          </Suspense>
        ) : (
          <div className="stage-fallback">
            <Bot size={34} aria-hidden="true" />
            <p>This showcase needs WebGL, which this browser has turned off. The story is still readable step by step.</p>
          </div>
        )}
        <div className="stage-vignette" aria-hidden="true" />
      </div>

      <div className="stage-overlay">
        <header className="stage-top">
          <div className="stage-heading">
            <p className="eyebrow">Robotics applications · simulated showcases</p>
            <h1 id="stage-title">What a robot could do with <em>VGGT-Ω</em></h1>
          </div>
          <div className="stage-tabs" role="tablist" aria-label="Showcases" onKeyDown={onTabKey}>
            {SHOWCASES.map((s, i) => {
              const Icon = ICONS[s.id];
              return (
                <button
                  key={s.id}
                  id={`stage-tab-${s.id}`}
                  type="button"
                  role="tab"
                  aria-selected={i === index}
                  aria-controls="stage-panel"
                  tabIndex={i === index ? 0 : -1}
                  className={`stage-tab${i === index ? ' is-active' : ''}`}
                  onClick={() => select(i)}
                >
                  <span className="stage-tab-index">{String(i + 1).padStart(2, '0')}</span>
                  <Icon size={15} aria-hidden="true" />
                  <span className="stage-tab-label">{s.short}</span>
                  <span className="stage-tab-progress" aria-hidden="true"><span ref={(el) => { if (el) tabProgress.current[i] = el; }} /></span>
                </button>
              );
            })}
          </div>
        </header>

        <aside id="stage-panel" role="tabpanel" aria-labelledby={`stage-tab-${showcase.id}`} className="stage-panel" key={showcase.id}>
          <p className="stage-category">{showcase.category}</p>
          <h2>{showcase.title}</h2>
          <p className="stage-hook">{showcase.hook}</p>
          <div className="stage-step" key={state.step} aria-live="polite">
            <div className="stage-step-head">
              <span>Step {state.step + 1} of {showcase.steps.length}</span>
              <span className="stage-step-dots" aria-hidden="true">
                {showcase.steps.map((s, i) => <i key={s.title} className={i <= state.step ? 'on' : ''} />)}
              </span>
            </div>
            <h3>{step.title}</h3>
            <p>{step.body}</p>
          </div>
          <div className="stage-supplies">
            <span>What VGGT-Ω supplies</span>
            <ul>{showcase.supplies.map((s) => <li key={s}>{s}</li>)}</ul>
          </div>
          <p className="stage-missing"><strong>Still needed</strong>{showcase.missing}</p>
          <p className="stage-robot"><Bot size={14} aria-hidden="true" />{showcase.robot}</p>
        </aside>

        <div className="stage-modes" role="radiogroup" aria-label="Which reconstruction to show">
          {([['story', 'Follow the story'], ['baseline', showcase.baselineLabel], ['vggt', 'VGGT-Ω']] as const).map(([id, label]) => (
            <button key={id} type="button" role="radio" aria-checked={mode === id} className={mode === id ? 'is-active' : ''} onClick={() => setMode(id)}>
              {label}
            </button>
          ))}
          {beforeOutput && <p className="stage-mode-note">VGGT-Ω’s output appears at step {showcase.outputStep + 1}, once the frames are captured.</p>}
        </div>

        <div className="stage-controls">
          <button type="button" className="stage-play" onClick={() => clock.toggle()} aria-label={state.ended ? 'Replay' : state.playing ? 'Pause' : 'Play'} disabled={!webgl}>
            <PlayIcon size={18} aria-hidden="true" />
          </button>
          <Timeline clock={clock} steps={showcase.steps} duration={showcase.duration} current={state.step} />
          <div className="stage-nav">
            <button type="button" onClick={() => select(index - 1)} aria-label="Previous showcase"><ChevronLeft size={17} aria-hidden="true" /></button>
            <button type="button" onClick={() => select(index + 1)} aria-label="Next showcase"><ChevronRight size={17} aria-hidden="true" /></button>
          </div>
        </div>

        <div className={`stage-hint${interacted ? ' is-hidden' : ''}`} aria-hidden={interacted}>
          <Move3d size={14} aria-hidden="true" />Drag to orbit · scroll to zoom
        </div>
        {interacted && (
          <button type="button" className="stage-recenter" onClick={() => { setRecenter((n) => n + 1); setInteracted(false); }}>
            <Crosshair size={14} aria-hidden="true" />Re-centre view
          </button>
        )}

        {state.ended && (
          <div className="stage-end" role="status">
            <p>End of “{showcase.title}”</p>
            <div>
              <button type="button" className="secondary" onClick={() => clock.play()}><RotateCcw size={15} aria-hidden="true" />Replay</button>
              <button type="button" onClick={() => select(index + 1)}>Next: {nextShowcase.short}<ArrowRight size={15} aria-hidden="true" /></button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
