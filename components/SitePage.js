import styles from './SitePage.module.css';
import CopyrightYear from './CopyrightYear';

// The frame for the smaller pages (pricing, the legal pages, not found) in the gallery system that the home,
// artist and studio pages use (tokens: .gallery in globals.css): the same light bar, wordmark and footer links.
const navLinks = [['/', 'For clients'], ['/artists', 'For artists'], ['/studio', 'For studios']];
const footerLinks = [['/artists', 'Vanta Artist'], ['/studio', 'Vanta Studio'], ['/pricing', 'Pricing'], ['/privacy', 'Privacy'], ['/terms', 'Terms'], ['mailto:support@vanta.tattoo', 'Contact']];

export default function SitePage({ label, cta, narrow, center, children }) {
  return <main className={`gallery ${styles.page}`} aria-label={label}>
    <header className={styles.navigation}>
      <a href="/" aria-label="Vanta home" className={styles.wordmark}>vanta</a>
      <nav aria-label="Vanta products">
        {navLinks.map(([href, text]) => <a key={href} href={href} data-first={href === '/' || undefined}>{text}</a>)}
        {cta && <a href={cta.href} className={styles.navCta}>{cta.label}</a>}
      </nav>
    </header>
    <div className={styles.body} data-narrow={narrow || undefined} data-center={center || undefined}>{children}</div>
    <footer className={styles.footer}>
      <span>© <CopyrightYear /> Vanta Ink</span>
      <nav aria-label="Footer">{footerLinks.map(([href, text]) => <a key={href} href={href}>{text}</a>)}</nav>
    </footer>
  </main>;
}
