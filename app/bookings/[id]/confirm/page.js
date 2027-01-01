export function generateStaticParams() { return [{ id: '_' }]; }

export const metadata = {
  title: 'Confirm your booking | Vanta',
  // A private link (it carries the client's token): keep it out of search engines.
  robots: { index: false, follow: false },
};

import { Suspense } from 'react';
import ConfirmClient from './ConfirmClient';

export default function ConfirmBookingPage({ params }) {
  return (
    <Suspense fallback={null}>
      <ConfirmClient params={params} />
    </Suspense>
  );
}
