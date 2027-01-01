export function generateStaticParams() { return [{ id: '_' }]; }

export const metadata = {
  title: 'Confirm your booking | Vanta',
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
