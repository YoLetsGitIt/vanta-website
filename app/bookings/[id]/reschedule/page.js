export function generateStaticParams() { return [{ id: '_' }]; }

export const metadata = {
  title: 'Choose a new time | Vanta',
  // A private link (it carries the client's token): keep it out of search engines.
  robots: { index: false, follow: false },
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
