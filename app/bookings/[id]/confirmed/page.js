export function generateStaticParams() { return [{ id: '_' }]; }

export const metadata = {
  title: 'Your booking | Vanta',
  // A private link (it carries the client's token): keep it out of search engines.
  robots: { index: false, follow: false },
};

import ConfirmedClient from './ConfirmedClient';
import { Suspense } from 'react';

export default function ConfirmedBookingPage({ params }) {
  return <Suspense fallback={null}><ConfirmedClient params={params} /></Suspense>;
}
