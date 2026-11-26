import { ArrowUpRight, BookOpen, Github, Landmark } from 'lucide-react';
import { Link } from 'react-router-dom';
import { sourceLinks } from '../data/sources';

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-statement">
          <span className="footer-mark"><Landmark size={18} aria-hidden="true" /></span>
          <div>
            <strong>From Images to 3D</strong>
            <p>An educational exhibit about structure, geometry, and robot perception.</p>
          </div>
        </div>
        <div className="footer-links" aria-label="Research resources">
          {sourceLinks.map((link) =>
            link.href ? (
              <a key={link.label} href={link.href} target="_blank" rel="noreferrer" title={link.description}>
                {link.label === 'Model code' && <Github size={14} aria-hidden="true" />}
                {link.label === 'References' && <BookOpen size={14} aria-hidden="true" />}
                {link.label}
                <ArrowUpRight size={13} aria-hidden="true" />
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
            ) : (
              <span key={link.label} className="footer-link-disabled" aria-disabled="true" title={link.description}>
                {link.label}<small>Coming soon</small>
              </span>
            ),
          )}
        </div>
        <div className="footer-bottom">
          <span>Creative Component 2 · Graduate Robot Perception</span>
          <Link to="/">Return home</Link>
        </div>
      </div>
    </footer>
  );
}
