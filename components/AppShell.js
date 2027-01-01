'use client';

// The app-style frame the booking form uses (app/bookings), shared by the other client
// booking pages so they look and behave the same: a pinned top bar with Back and the
// screen's title, screens that slide in, and a pinned bottom bar for the main button.
// Styles are in globals.css (.bk-app, .bk-bar, .bk-main, .bk-screen, .bk-actions).
import { useEffect, useRef, useState } from 'react';
import { tr } from '../lib/i18n.mjs';

export default function AppShell({ title, onBack, backLabel, count, screenKey, back = false, actions, children }) {
  const pageRef = useRef(null);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const el = pageRef.current;
    if (!el) return undefined;
    const onScroll = () => setScrolled(el.scrollTop > 2);
    onScroll();
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, []);
  // A new screen starts at the top, like a pushed screen in an app.
  useEffect(() => { pageRef.current?.scrollTo?.({ top: 0 }); }, [screenKey]);

  return (
    <div className="booking-page bk-app" ref={pageRef} style={{ animation: 'booking-fade-in 0.35s ease' }}>
      <div className="bk-shell">
        <header className="bk-bar" data-raised={scrolled || undefined}>
          <div className="bk-bar-inner">
            {onBack ? (
              <button type="button" className="bk-bar-back" onClick={onBack} aria-label={backLabel || tr('Back')}>
                <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6" /></svg>
              </button>
            ) : <span aria-hidden="true" />}
            <div className="bk-bar-title" data-hidden={!title || undefined} aria-hidden={!title || undefined}>
              <span>{title || ''}</span>
            </div>
            {count ? <span className="bk-bar-count">{count}</span> : <span aria-hidden="true" />}
          </div>
        </header>
        <div className="bk-main" style={{ display: 'flex', justifyContent: 'center' }}>
          <div key={screenKey} className={`bk-screen${back ? ' bk-screen--back' : ''}`} style={{ width: '100%', maxWidth: 520 }}>
            {children}
          </div>
        </div>
        {actions && (
          <div className="bk-actions">
            <div className="bk-actions-inner">{actions}</div>
          </div>
        )}
      </div>
    </div>
  );
}

// Type and buttons matching the booking form.
export const shell = {
  heading: { fontFamily: 'var(--font-heading)', fontSize: 26, fontWeight: 700, color: 'var(--main)', margin: '0 0 10px', lineHeight: 1.25, maxWidth: 'none' },
  sub: { fontFamily: 'var(--font-body)', fontSize: 15, color: 'rgba(var(--ink-rgb), 0.62)', margin: '0 0 24px', lineHeight: 1.6 },
  label: { fontFamily: 'var(--font-body)', fontSize: 12, fontWeight: 600, letterSpacing: 0.6, textTransform: 'uppercase', color: 'rgba(var(--ink-rgb), 0.62)', margin: '0 0 8px' },
  card: { background: 'rgba(var(--ink-rgb), 0.05)', border: '1px solid rgba(var(--ink-rgb), 0.1)', borderRadius: 14, padding: '16px 18px' },
  primary: { width: '100%', minHeight: 52, padding: '15px 0', background: 'var(--main)', color: 'var(--background)', border: 'none', borderRadius: 50, fontSize: 16, fontWeight: 600, fontFamily: 'var(--font-body)', cursor: 'pointer' },
  secondary: { width: '100%', minHeight: 48, padding: '13px 0', background: 'rgba(var(--ink-rgb), 0.08)', color: 'var(--ink)', border: '1px solid rgba(var(--ink-rgb), 0.12)', borderRadius: 50, fontSize: 15, fontWeight: 600, fontFamily: 'var(--font-body)', cursor: 'pointer' },
  link: { background: 'none', border: 0, padding: '12px 0', color: 'rgba(var(--ink-rgb), 0.7)', fontSize: 14, fontFamily: 'var(--font-body)', cursor: 'pointer', textDecoration: 'underline' },
  error: { color: 'var(--danger)', fontSize: 14, lineHeight: 1.5, margin: '0 0 12px' },
  note: { fontFamily: 'var(--font-body)', fontSize: 13, lineHeight: 1.45, color: 'rgba(var(--ink-rgb), 0.62)', margin: '8px 0 0', textAlign: 'center' },
};
