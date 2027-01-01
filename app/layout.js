import './globals.css';
import './typewriter.css';
import localFont from 'next/font/local';
import ContactEmailSignupGate from '../components/ContactEmailSignupGate';
import SiteIntro from '../components/SiteIntro';
import LinkTheme from '../components/LinkTheme';
import { LINK_THEME_SCRIPT } from '../lib/link-theme.mjs';

// Space Grotesk, self-hosted (latin subset, variable 300–700, OFL) like the fonts below:
// next/font/google can fail to read what Google serves (it broke the build on GitHub).
const spaceGrotesk = localFont({ src: './fonts/SpaceGrotesk-Variable-latin.woff2', variable: '--font-heading', weight: '300 700', display: 'swap' });
const spaceGroteskBody = localFont({ src: './fonts/SpaceGrotesk-Variable-latin.woff2', variable: '--font-body', weight: '300 700', display: 'swap' });
// The gallery system (see .gallery in globals.css): one face for display and text, a mono for wall placards.
// Self-hosted (latin subset, OFL): next/font/google can't parse the extensionless URLs Google now serves for these.
const interTight = localFont({ src: './fonts/InterTight-Variable-latin.woff2', variable: '--font-gallery', weight: '400 800', display: 'swap' });
const plexMono = localFont({
  src: [
    { path: './fonts/IBMPlexMono-400-latin.woff2', weight: '400' },
    { path: './fonts/IBMPlexMono-500-latin.woff2', weight: '500' },
  ],
  variable: '--font-placard',
  display: 'swap',
  preload: false,
});

export const metadata = {
  title: 'Vanta | Find Your Next Tattoo',
  description:
    'Discover tattoo inspiration, find your artist, and book your next tattoo. Download Vanta for iPhone or join the Android beta.',
  icons: {
    icon: '/vanta-app-icon.png',
    // Add to Home Screen on iPhone uses this instead of a screenshot of the page.
    apple: '/vanta-app-icon.png',
  },
  // Link previews (iMessage, Instagram, Slack): a card per audience; pages that set their own replace this one.
  metadataBase: new URL('https://www.vanta.tattoo'),
  openGraph: {
    siteName: 'Vanta',
    type: 'website',
    title: 'Vanta | Find Your Next Tattoo',
    description: 'Browse real work from tattoo artists, save the pieces you love and book your artist, all in the Vanta app.',
    images: [{ url: '/og/og-home.jpg', width: 1200, height: 630, alt: 'Vanta: find your next tattoo' }],
  },
  twitter: { card: 'summary_large_image' },
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LINK_THEME_SCRIPT }} />
      </head>
      <body className={`${spaceGrotesk.variable} ${spaceGroteskBody.variable} ${interTight.variable} ${plexMono.variable}`}>
        <LinkTheme />
        <SiteIntro>{children}<ContactEmailSignupGate /></SiteIntro>
      </body>
    </html>
  );
}
