export function generateStaticParams() { return [{ id: '_' }]; }

export const metadata = {
  title: 'Your booking | Vanta',
};

import ConfirmedClient from './ConfirmedClient';
import { Suspense } from 'react';

export default function ConfirmedBookingPage({ params }) {
  return <Suspense fallback={null}><ConfirmedClient params={params} /></Suspense>;
}
