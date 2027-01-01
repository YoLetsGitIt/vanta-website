export function generateStaticParams() { return [{ id: '_' }]; }

export const metadata = {
  title: 'Choose a new time | Vanta',
};

import { Suspense } from 'react';
import RescheduleClient from './RescheduleClient';

export default function ReschedulePage({ params }) {
  return (
    <Suspense fallback={null}>
      <RescheduleClient params={params} />
    </Suspense>
  );
}
