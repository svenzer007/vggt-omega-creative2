import type { LucideIcon } from 'lucide-react';
import { ArrowRight, Construction, LoaderCircle, Sparkles } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

export function PageContainer({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`page-container ${className}`.trim()}>{children}</div>;
}

interface PageHeaderProps {
  eyebrow: string;
  title: ReactNode;
  intro: string;
  meta?: string;
  visual?: ReactNode;
}

export function PageHeader({ eyebrow, title, intro, meta, visual }: PageHeaderProps) {
  return (
    <header className={`page-hero${visual ? ' has-visual' : ''}`}>
      <div className="hero-copy">
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="hero-intro">{intro}</p>
        {meta && <p className="hero-meta">{meta}</p>}
      </div>
      {visual && <div className="hero-visual">{visual}</div>}
    </header>
  );
}

interface SectionProps {
  eyebrow?: string;
  title: string;
  intro?: string;
  children: ReactNode;
  className?: string;
  id?: string;
}

export function ContentSection({ eyebrow, title, intro, children, className = '', id }: SectionProps) {
  return (
    <section className={`content-section ${className}`.trim()} id={id}>
      <div className="section-heading">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h2>{title}</h2>
        {intro && <p>{intro}</p>}
      </div>
      {children}
    </section>
  );
}

interface InfoCardProps {
  icon: LucideIcon;
  title: string;
  children: ReactNode;
  label?: string;
  accent?: 'blue' | 'violet' | 'coral' | 'green';
}

export function InfoCard({ icon: Icon, title, children, label, accent = 'blue' }: InfoCardProps) {
  return (
    <article className={`info-card accent-${accent}`}>
      <div className="card-topline">
        <span className="icon-box"><Icon size={18} aria-hidden="true" /></span>
        {label && <span className="card-label">{label}</span>}
      </div>
      <h3>{title}</h3>
      <div className="card-body">{children}</div>
    </article>
  );
}

export function ResearchFigure({
  title,
  caption,
  children,
  label = 'Concept figure',
  className = '',
}: {
  title: string;
  caption: string;
  children: ReactNode;
  label?: string;
  className?: string;
}) {
  return (
    <figure className={`research-figure ${className}`.trim()}>
      <div className="figure-toolbar">
        <span><Sparkles size={14} aria-hidden="true" />{label}</span>
        <span className="figure-status">Illustrative</span>
      </div>
      <div className="figure-canvas">{children}</div>
      <figcaption><strong>{title}</strong><span>{caption}</span></figcaption>
    </figure>
  );
}

export function PlaceholderPanel({
  title,
  description,
  items,
  children,
}: {
  title: string;
  description: string;
  items: readonly string[];
  children?: ReactNode;
}) {
  return (
    <div className="placeholder-panel">
      <div className="placeholder-visual">{children ?? <Construction size={42} aria-hidden="true" />}</div>
      <div className="placeholder-copy">
        <span className="planned-badge"><Construction size={13} aria-hidden="true" /> Planned interactive</span>
        <h3>{title}</h3>
        <p>{description}</p>
        <ul>{items.map((item) => <li key={item}>{item}</li>)}</ul>
      </div>
    </div>
  );
}

export function ActionLink({ to, children, secondary = false }: { to: string; children: ReactNode; secondary?: boolean }) {
  return (
    <Link className={`action-link${secondary ? ' secondary' : ''}`} to={to}>
      {children}<ArrowRight size={17} aria-hidden="true" />
    </Link>
  );
}

export function RouteLoading() {
  return (
    <div className="route-loading" role="status">
      <LoaderCircle className="spinner" aria-hidden="true" />
      <span>Loading section…</span>
    </div>
  );
}
