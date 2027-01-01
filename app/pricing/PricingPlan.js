'use client';

import { feeExample, feeText, gstNote, planAmount, withArticle } from '@/lib/planPrices.mjs';
import { usePlans } from '@/lib/usePlans';
import styles from './pricing.module.css';

// The plan and the booking fee in the visitor's currency: A$60 + GST in Australia, US$60 in
// the US.
export default function PricingPlan({ signupURL }) {
  const { studio, booking_fee: fee, ...plans } = usePlans();
  const example = feeExample({ studio, booking_fee: fee, ...plans });
  return <>
    <section className={styles.plan} aria-label="Studio plan">
      <p className={styles.price}>{planAmount(studio.base, studio.currency)} <span>/ month{gstNote(studio)}</span></p>
      <p>Includes up to {studio.base_seats} artists.<br />{planAmount(studio.extra, studio.currency)}/month{gstNote(studio)} per additional artist.</p>
      <a className={styles.cta} href={signupURL}>Start your 14-day free trial</a>
      <p className={styles.note}>Card required. Billing begins when the trial ends unless you cancel.</p>
    </section>
    <section className={styles.fees}><h2>Deposits through Vanta</h2><p>Studios receive every deposit in full. Clients who book a deposit through Vanta pay a Vanta booking fee of {feeText(fee)}, shown with the total before they pay. It’s the same however they pay.{example ? ` On ${withArticle(example.deposit)} deposit the client pays ${example.total} and the studio receives ${example.deposit}.` : ''} This is separate from your studio subscription.</p></section>
  </>;
}
