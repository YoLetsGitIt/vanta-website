'use client';

// Vanta Studio's one plan, shared by the studio page's pricing section and /pricing: the price, worked out for the
// number of artists the visitor sets, and the questions studios ask about it. Without script it shows the base price
// for up to 6 artists.
import { useState } from 'react';
import s from './StudioPlan.module.css';

export const base = 60; // A$ a month + GST, for up to `inBase` artists
export const inBase = 6;
export const extra = 15; // A$ a month + GST for each artist after that
const most = 40;

// What studios ask before they start. Open and close without script (details/summary).
export const questions = [
  ['What happens after the 14-day trial?', 'You add a card when you start. If you don’t cancel before the 14 days are up, your plan starts and is billed monthly.'],
  ['How are artists counted?', 'By the artists on your studio’s team in Vanta. Up to 6 are included in the A$60, and each one after that is A$15 a month + GST.'],
  ['Do clients pay anything to book?', 'Deposits paid through Vanta have a Vanta booking fee of 3% + A$0.50. It’s the same however they pay, and it’s shown with the total before they pay. Your studio can cover it instead, in Settings → Payments.'],
  ['Do my artists need Vanta Pro?', 'Not for bookings at your studio. Reminders and SMS for those are included in your plan.'],
  ['Can I cancel?', 'Yes, in Settings, whenever you like. You keep full access until the end of the billing period you’ve paid for.'],
  ['Are prices in Australian dollars?', 'Yes. All prices are in Australian dollars, with GST added on top.'],
];

export function PlanFaq({ className = '' }) {
  return <div className={`${s.faq} ${className}`}>
    <h3 className={s.faqHead}>Questions</h3>
    {questions.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
  </div>;
}

const money = value => `A$${Number.isInteger(value) ? value : value.toFixed(2)}`;

export default function StudioPlan({ signup, className = '', children }) {
  const [artists, setArtists] = useState(4);
  const extras = Math.max(0, artists - inBase);
  const total = base + extras * extra;
  const each = Math.round((total / artists) * 100) / 100;
  return <div className={`${s.plan} ${className}`}>
    <p className={s.amount}><b key={total}>{money(total)}</b><span>a month <br />+ GST</span></p>
    <p className={s.note}>Up to 6 artists. A$15 a month + GST for each extra artist.</p>
    <div className={s.calc}>
      <div className={s.count}>
        <span id="plan-artists">How many artists?</span>
        <div className={s.stepper} role="group" aria-labelledby="plan-artists">
          <button type="button" aria-label="One fewer artist" disabled={artists <= 1} onClick={() => setArtists(n => Math.max(1, n - 1))}>−</button>
          <output aria-live="polite" aria-label={`${artists} ${artists === 1 ? 'artist' : 'artists'}, ${money(total)} a month plus GST`}>{artists}</output>
          <button type="button" aria-label="One more artist" disabled={artists >= most} onClick={() => setArtists(n => Math.min(most, n + 1))}>+</button>
        </div>
      </div>
      <p className={s.sum}>
        <span>{extras ? `A$60 + ${extras} extra ${extras === 1 ? 'artist' : 'artists'} × A$15` : `${artists} of 6 artists included`}</span>
        <span>{money(each)} an artist</span>
      </p>
    </div>
    <a className={s.cta} href={signup}>Start your 14-day free trial</a>
    <p className={s.small}>Card required. Billing begins when the trial ends unless you cancel.</p>
    {children}
  </div>;
}
