'use client';

import { useEffect, useState } from 'react';
import { AUSTRALIA, browserTimeZone, plansFrom } from './planPrices.mjs';

const BACKEND_URL = process.env.NEXT_PUBLIC_BOOKING_API_URL || 'https://inkspire-backend-xa2a.onrender.com';

// One lookup per page, however many prices it shows.
let lookup = null;
function fetchPlans(zone) {
  lookup ||= fetch(`${BACKEND_URL}/public/plans?timezone=${encodeURIComponent(zone)}`)
    .then(res => (res.ok ? res.json() : null))
    .then(data => (data ? plansFrom(data) : AUSTRALIA))
    .catch(() => AUSTRALIA);
  return lookup;
}

// Vanta Pro, Vanta Studio and the booking fee where the visitor is (from their browser's
// time zone). Australian until the server answers; Australian visitors never wait for it.
export function usePlans() {
  const [plans, setPlans] = useState(AUSTRALIA);
  useEffect(() => {
    const zone = browserTimeZone();
    if (!zone || zone.startsWith('Australia/')) return undefined;
    let live = true;
    fetchPlans(zone).then(found => { if (live) setPlans(found); });
    return () => { live = false; };
  }, []);
  return plans;
}
