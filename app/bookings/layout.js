export const metadata = {
  title: 'Book a tattoo or piercing | Vanta',
};

// Edge to edge on phones (the app bar pads itself clear of the notch), and the browser
// bar in the page's light colour.
export const viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#fafaf8',
};

export default function BookingsLayout({ children }) {
  return children;
}
