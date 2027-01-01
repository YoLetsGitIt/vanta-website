export function generateStaticParams() { return [{ token: '_' }]; }

export const metadata = {
  title: 'Choose a time | Vanta',
  // A private link (it carries the client's token): keep it out of search engines.
  robots: { index: false, follow: false },
};

import { Suspense } from 'react';
import BookingSelectionClient from './BookingSelectionClient';

export default function BookingSelectionPage() {
  return (
    <Suspense fallback={null}>
      <BookingSelectionClient />
    </Suspense>
  );
}
