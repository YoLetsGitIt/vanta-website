'use client';

import { feeExample, feeText, planAmountCents, withArticle } from '@/lib/planPrices.mjs';
import { usePlans } from '@/lib/usePlans';
import styles from './pricing.module.css';

// The platform fee and a worked example where the visitor is: 3% + A$0.50 in Australia, where clients can also pay
// by PayID or bank transfer with no fee; 3% + US$0.50 on card deposits in the US.
export default function PricingFees() {
  const plans = usePlans();
  const { booking_fee: fee } = plans;
  const australia = fee.currency === 'AUD' && plans.studio.plus_gst;
  const example = feeExample(plans);
  const rows = example && [['Deposit', example.amounts.deposit], ['Platform fee', example.amounts.fee], ['Client pays', example.amounts.total, true], ['Your studio receives', example.amounts.deposit, true]];
  return <section className={styles.fees} aria-labelledby="fees-heading">
    <div className={styles.copy}>
      <p className={styles.kicker}>Deposits</p>
      <h2 id="fees-heading">Deposits through Vanta</h2>
      {australia
        ? <p>Deposits paid by card or PayTo through Vanta carry a platform fee of {feeText(fee)}, shown with the total before the client pays, so your studio receives the deposit in full. Deposits paid by PayID or bank transfer straight to your studio have no platform fee.</p>
        : <p>Deposits paid by card through Vanta carry a platform fee of {feeText(fee)}, shown with the total before the client pays, so your studio receives the deposit in full.</p>}
      <p>Want clients to see only the deposit? Your studio can cover the fee instead, in Settings → Payments.</p>
      <p className={styles.muted}>The platform fee is separate from your studio plan.</p>
    </div>
    {rows && <div className={styles.example}>
      <p className={styles.exampleHead} id="fee-example">Example: {withArticle(example.deposit)} deposit</p>
      <dl aria-labelledby="fee-example">{rows.map(([term, value, strong]) => <div key={term} data-strong={strong || undefined}><dt>{term}</dt><dd>{planAmountCents(value, fee.currency)}</dd></div>)}</dl>
    </div>}
  </section>;
}
