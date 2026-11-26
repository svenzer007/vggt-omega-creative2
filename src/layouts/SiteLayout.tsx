import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { SiteFooter } from '../components/SiteFooter';
import { SiteHeader } from '../components/SiteHeader';
import { routeForPath } from '../data/routes';

export function SiteLayout({ children }: { children: ReactNode }) {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const route = routeForPath(location.pathname);
    document.title = route?.title ?? 'Page not found · VGGT-Ω Explorer';
    window.scrollTo({ top: 0, behavior: 'auto' });
    const frame = window.requestAnimationFrame(() => mainRef.current?.focus({ preventScroll: true }));
    return () => window.cancelAnimationFrame(frame);
  }, [location.pathname]);

  return (
    <div className="site-shell">
      <a className="skip-link" href="#main-content">Skip to main content</a>
      <SiteHeader mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />
      <main id="main-content" ref={mainRef} tabIndex={-1}>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
