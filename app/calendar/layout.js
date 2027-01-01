export const metadata = {
  title: 'Add to calendar | Vanta',
  // A private link (it carries the client's token): keep it out of search engines.
  robots: { index: false, follow: false },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#fafaf8',
};

export default function CalendarLayout({ children }) {
  return children;
}
