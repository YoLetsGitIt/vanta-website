'use client';

// Vanta Studio's one plan, shared by the studio page's pricing section and /pricing: the price, worked out for the
// number of artists the visitor sets, and the questions studios ask about it. Without script it shows the base price
// for up to 6 artists. Prices are where the visitor is: A$60 + A$15 plus GST in Australia, US$60 + US$15 in the US.
import { useState } from 'react';
import { feeText, gstNote, planAmount } from '@/lib/planPrices.mjs';
import { usePlans } from '@/lib/usePlans';
import s from './StudioPlan.module.css';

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

// The questions with the fee and the plan where the visitor is. Australia keeps the answers above; elsewhere deposits
// are by card only (PayTo, PayID and bank transfer are Australian) and the plan is in the local currency, no GST.
export function questionsFor({ studio, booking_fee: fee }) {
  if (studio.currency === 'AUD' && studio.plus_gst) return questions;
  return questions.map(([q, a]) => {
    if (q === 'Who pays the platform fee?') return [q, `Your client, unless you choose to cover it. It’s ${feeText(fee)} on deposits paid by card through Vanta, and it’s shown with the total before they pay. You can cover it instead in Settings → Payments.`];
    if (q === 'How does billing work?') return [q, `A card starts your 14-day trial, and billing begins when the trial ends unless you cancel. Then it’s ${planAmount(studio.base, studio.currency)} a month for up to ${studio.base_seats} artists and ${planAmount(studio.extra, studio.currency)} a month for each artist after that, charged in ${studio.currency}${gstNote(studio)}.`];
    return [q, a];
  });
}

export function PlanFaq({ className = '' }) {
  const plans = usePlans();
  return <section className={`${s.faq} ${className}`} aria-labelledby="plan-faq">
    <div className={s.faqIntro}>
      <h3 id="plan-faq">Questions studios ask</h3>
      <p>Something else? Email <a href="mailto:support@vanta.tattoo">support@vanta.tattoo</a>.</p>
    </div>
    <div className={s.faqList}>{questionsFor(plans).map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</div>
  </section>;
}

export default function StudioPlan({ signup, className = '', children }) {
  const [artists, setArtists] = useState(4);
  const { studio } = usePlans();
  const money = value => planAmount(value, studio.currency);
  const extras = Math.max(0, artists - studio.base_seats);
  const total = studio.base + extras * studio.extra;
  const each = Math.round((total / artists) * 100) / 100;
  return <div className={`${s.plan} ${className}`}>
    <p className={s.amount}><b key={total}>{money(total)}</b><span>a month{studio.plus_gst ? <> <br />+ GST</> : null}</span></p>
    <p className={s.note}>Up to {studio.base_seats} artists. {money(studio.extra)} a month{gstNote(studio)} for each extra artist.</p>
    <div className={s.calc}>
      <div className={s.count}>
        <span id="plan-artists">How many artists?</span>
        <div className={s.stepper} role="group" aria-labelledby="plan-artists">
          <button type="button" aria-label="One fewer artist" disabled={artists <= 1} onClick={() => setArtists(n => Math.max(1, n - 1))}>−</button>
          <output aria-live="polite" aria-label={`${artists} ${artists === 1 ? 'artist' : 'artists'}, ${money(total)} a month${studio.plus_gst ? ' plus GST' : ''}`}>{artists}</output>
          <button type="button" aria-label="One more artist" disabled={artists >= most} onClick={() => setArtists(n => Math.min(most, n + 1))}>+</button>
        </div>
      </div>
      <p className={s.sum}>
        <span>{extras ? `${money(studio.base)} + ${extras} extra ${extras === 1 ? 'artist' : 'artists'} × ${money(studio.extra)}` : `${artists} of ${studio.base_seats} artists included`}</span>
        <span>{money(each)} an artist</span>
      </p>
    </div>
    <a className={s.cta} href={signup}>Start your 14-day free trial</a>
    <p className={s.small}>Card required. Billing begins when the trial ends unless you cancel.</p>
    {children}
  </div>;
}
