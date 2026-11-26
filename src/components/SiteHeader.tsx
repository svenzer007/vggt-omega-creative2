import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { Menu, X } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { routes } from '../data/routes';

interface SiteHeaderProps {
  mobileOpen: boolean;
  setMobileOpen: Dispatch<SetStateAction<boolean>>;
}

function BrandMark() {
  return (
    <svg className="brand-mark" viewBox="0 0 42 42" aria-hidden="true">
      <path d="M8 11.5 20.8 4l13 7.5v15l-13 7.5L8 26.5z" />
      <path d="m8 11.5 12.8 7.4 13-7.4M20.8 18.9V34" />
      <circle cx="8" cy="11.5" r="2.1" />
      <circle cx="33.8" cy="11.5" r="2.1" />
      <circle cx="20.8" cy="34" r="2.1" />
    </svg>
  );
}

function NavigationLinks({ mobile = false, onNavigate }: { mobile?: boolean; onNavigate?: () => void }) {
  return (
    <nav className={mobile ? 'mobile-nav' : 'desktop-nav'} aria-label={mobile ? 'Mobile navigation' : 'Main navigation'}>
      {routes.map((route) => {
        const Icon = route.icon;
        return (
          <NavLink
            key={route.path}
            to={route.path}
            end={route.path === '/'}
            className={({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`}
            onClick={onNavigate}
          >
            {mobile && <Icon size={17} aria-hidden="true" />}
            <span>{mobile ? route.label : route.shortLabel}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}

export function SiteHeader({ mobileOpen, setMobileOpen }: SiteHeaderProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileOpen, setMobileOpen]);

  return (
    <header className="site-header">
      <div className="header-inner">
        <NavLink className="brand" to="/" aria-label="VGGT Omega Explorer, Home">
          <BrandMark />
          <span className="brand-copy">
            <strong>VGGT-Ω Explorer</strong>
            <small>NYU Robot Perception</small>
          </span>
        </NavLink>
        <NavigationLinks />
        <button
          ref={buttonRef}
          type="button"
          className="menu-button"
          aria-expanded={mobileOpen}
          aria-controls="mobile-menu"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          onClick={() => setMobileOpen((open) => !open)}
        >
          {mobileOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
      </div>
      {mobileOpen && (
        <div id="mobile-menu" className="mobile-menu-panel">
          <NavigationLinks mobile onNavigate={() => setMobileOpen(false)} />
          <p>Explore the path from multiple images to useful geometric representations.</p>
        </div>
      )}
    </header>
  );
}
