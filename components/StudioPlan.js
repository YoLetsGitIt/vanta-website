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

// What studios ask before they switch: moving across, their clients, their artists, the money, the bill. Each opens
// without script (details/summary).
export const questions = [
  ['Can I bring my clients and bookings across?', 'Yes. Export a CSV from Acuity, Square, Fresha, Jotform or whatever you use now, then upload your client list and your upcoming appointments in Studio on a computer. You check everything before it’s added. Deposits and payments already taken aren’t brought across.'],
  ['Do my clients need to download an app?', 'No. They book through your studio’s booking link and fill in your consent form in their phone’s browser.'],
  ['Some of my artists already use Vanta Artist. What happens?', 'They join your studio with your studio code and keep the same app. From then on, their bookings at your studio show in Studio, and bookings made at the desk show on their phone.'],
  ['Where do deposits go?', 'Straight to your studio’s own Stripe account, which you connect in Settings → Payments. Each deposit is marked paid in Studio as it comes in.'],
  ['Who pays the platform fee?', 'Your client, unless you choose to cover it. It’s 3% + A$0.50 on deposits paid by card or PayTo through Vanta, and it’s shown with the total before they pay. PayID and bank transfer straight to your studio have no platform fee. You can cover it instead in Settings → Payments.'],
  ['How does billing work?', 'A card starts your 14-day trial, and billing begins when the trial ends unless you cancel. Then it’s A$60 a month for up to 6 artists and A$15 a month for each artist after that, in Australian dollars plus GST.'],
  ['Can I cancel any time?', 'Yes, in Settings. You keep full access until the end of the period you’ve paid for.'],
  ['Do my artists still need Vanta Pro?', 'Not for bookings at your studio. Reminders and SMS for those come with your plan.'],
];

export function PlanFaq({ className = '' }) {
  return <section className={`${s.faq} ${className}`} aria-labelledby="plan-faq">
    <div className={s.faqIntro}>
      <h3 id="plan-faq">Questions studios ask</h3>
      <p>Something else? Email <a href="mailto:support@vanta.tattoo">support@vanta.tattoo</a>.</p>
    </div>
    <div className={s.faqList}>{questions.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
  </section>;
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
