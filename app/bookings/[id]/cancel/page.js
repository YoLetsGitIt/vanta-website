export function generateStaticParams() { return [{ id: '_' }]; }

export const metadata = {
  title: 'Cancel appointment | Vanta',
  // A private link (it carries the client's token): keep it out of search engines.
  robots: { index: false, follow: false },
};

import { Suspense } from 'react';
import CancelClient from './CancelClient';

export default function CancelPage({ params }) {
  return (
    <Suspense fallback={null}>
      <CancelClient params={params} />
    </Suspense>
  );
}
