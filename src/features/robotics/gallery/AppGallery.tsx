import { ArrowUpRight, Maximize2, Minimize2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { sourceLinks } from '../../../data/sources';
import { APPLICATIONS, CATEGORY_ACCENT, READINESS, type Application, type Category } from '../data/applications';
import { MINI_SCENES } from './scenes';

const CATEGORIES = [...new Set(APPLICATIONS.map((a) => a.category))] as Category[];
const PAPER = sourceLinks.find((s) => s.label === 'References')?.href ?? 'https://arxiv.org/abs/2605.15195';

/** Runs a state change inside a view transition when the browser supports it. */
interface ViewTransitionLike { ready: Promise<void>; finished: Promise<void>; updateCallbackDone: Promise<void> }

function transition(update: () => void): void {
  const doc = document as Document & { startViewTransition?: (cb: () => void) => ViewTransitionLike };
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!doc.startViewTransition || reduce) { update(); return; }
  const vt = doc.startViewTransition(() => flushSync(update));
  // A quick second click skips the running transition; that rejection is expected.
  const ignore = () => undefined;
  vt.ready.catch(ignore);
  vt.finished.catch(ignore);
  vt.updateCallbackDone.catch(ignore);
}

/** True while the element is (nearly) on screen, so off-screen scenes stop animating. */
function useOnScreen(ref: React.RefObject<HTMLElement | null>): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setOn(true); return undefined; }
    const io = new IntersectionObserver(([e]) => setOn(e.isIntersecting), { rootMargin: '120px' });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return on;
}

function AppCard({ app, expanded, onToggle }: { app: Application; expanded: boolean; onToggle: () => void }) {
  const ref = useRef<HTMLElement>(null);
  const live = useOnScreen(ref);
  const Scene = MINI_SCENES[app.id];
  const ready = READINESS[app.readiness];
  const titleId = `app-${app.id}-title`;

  useEffect(() => {
    if (!expanded) return;
    const el = ref.current;
    el?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  }, [expanded]);

  return (
    <article
      ref={ref}
      id={`app-${app.id}`}
      className={`app-card accent-${CATEGORY_ACCENT[app.category]}${expanded ? ' is-expanded' : ''}`}
      style={{ viewTransitionName: `app-${app.id}` } as React.CSSProperties}
      aria-labelledby={titleId}
    >
      <header className="app-card-head">
        <span className="app-category">{app.category}</span>
        <div className="app-stat" title={app.statSource}>
          <strong>{app.stat}</strong>
          <small>{app.statLabel}</small>
        </div>
      </header>
      <div className="app-scene">{Scene && <Scene expanded={expanded} live={live} />}</div>
      <div className="app-copy">
        <h3 id={titleId}>{app.title}</h3>
        <p className="app-hook">{app.hook}</p>
        {expanded && <p className="app-body">{app.body}</p>}
        <div className="app-why">
          <span>Why VGGT-Ω fits</span>
          <p>{app.why}</p>
        </div>
        {expanded && (
          <div className="app-details">
            <div className="app-gap">
              <span>What’s still missing</span>
              <p>{app.gap}</p>
            </div>
            <div className="app-uses">
              <span>Uses</span>
              <ul>{app.uses.map((u) => <li key={u}>{u}</li>)}</ul>
            </div>
            <p className="app-source">
              Stat: {app.statSource}{app.statSource.startsWith('Paper') && <> · <a href={PAPER} target="_blank" rel="noopener noreferrer">VGGT-Ω paper<ArrowUpRight size={12} aria-hidden="true" /></a></>}
            </p>
          </div>
        )}
        <footer className="app-foot">
          <span className={`app-ready ready-${app.readiness}`} title={ready.note}>{ready.label}</span>
          <button type="button" className="app-toggle" onClick={onToggle} aria-expanded={expanded} aria-controls={`app-${app.id}`}>
            {expanded ? <><Minimize2 size={14} aria-hidden="true" />Close</> : <><Maximize2 size={14} aria-hidden="true" />Explore</>}
          </button>
        </footer>
      </div>
    </article>
  );
}

/**
 * The smaller showcases: a filterable grid of interactive cards. Opening a card widens
 * it across the grid with a larger scene, extra controls and the full explanation.
 */
export function AppGallery() {
  const [filter, setFilter] = useState<Category | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const visible = APPLICATIONS.filter((a) => !filter || a.category === filter);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') transition(() => setOpen(null)); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <div className="gallery">
      <div className="gallery-filter" role="toolbar" aria-label="Filter by field">
        <button type="button" className={filter === null ? 'is-active' : ''} aria-pressed={filter === null} onClick={() => transition(() => setFilter(null))}>
          All <span>{APPLICATIONS.length}</span>
        </button>
        {CATEGORIES.map((c) => (
          <button key={c} type="button" className={filter === c ? 'is-active' : ''} aria-pressed={filter === c} onClick={() => transition(() => { setFilter(filter === c ? null : c); setOpen(null); })}>
            {c} <span>{APPLICATIONS.filter((a) => a.category === c).length}</span>
          </button>
        ))}
        <p className="gallery-legend" aria-label="Readiness levels">
          {Object.entries(READINESS).map(([k, v]) => <span key={k} className={`app-ready ready-${k}`} title={v.note}>{v.label}</span>)}
        </p>
      </div>
      <div className="gallery-grid">
        {visible.map((app) => (
          <AppCard key={app.id} app={app} expanded={open === app.id} onToggle={() => transition(() => setOpen(open === app.id ? null : app.id))} />
        ))}
      </div>
    </div>
  );
}
