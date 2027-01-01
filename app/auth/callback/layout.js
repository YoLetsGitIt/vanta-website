// The browser tab's title (the page itself is a client component).
export const metadata = {
  title: 'Signing you in | Vanta',
  // A private link (it carries the client's token): keep it out of search engines.
  robots: { index: false, follow: false },
};

export default function AuthCallbackLayout({ children }) {
  return children;
}
