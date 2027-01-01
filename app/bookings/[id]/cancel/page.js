export function generateStaticParams() { return [{ id: '_' }]; }

export const metadata = {
  title: 'Cancel appointment | Vanta',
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
