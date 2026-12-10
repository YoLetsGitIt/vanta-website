export const metadata = {
  title: 'Vanta for artists — Show your work. Get booked.',
  alternates: { canonical: 'https://vanta.tattoo/artists' },
  description: 'Your portfolio and your booking form in one place, and one app for your day to day: requests, quotes, deposits, consent, reminders and your calendar. You decide how clients book you.',
  openGraph: {
    siteName: 'Vanta', type: 'website', url: '/artists',
    title: 'Vanta for artists — Show your work. Get booked.',
    description: 'Your portfolio, your booking form and your whole day, in one free app.',
    images: [{ url: '/og/og-artists.jpg', width: 1200, height: 630, alt: 'Vanta for tattoo artists: show your work, get booked' }],
  },
};

export default function ArtistsLayout({ children }) {
  return children;
}
