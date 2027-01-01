export function generateStaticParams() { return [{ token: '_' }]; }

export const metadata = {
  title: 'Choose a time | Vanta',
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
