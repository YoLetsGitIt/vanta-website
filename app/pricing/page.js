import SitePage from '@/components/SitePage';
import styles from './pricing.module.css';
import StudioPlan, { PlanFaq } from '@/components/StudioPlan';

const studioApp = (process.env.NEXT_PUBLIC_STUDIO_URL || 'https://studio.vanta.tattoo').replace(/\/$/, '');
const signup = `${studioApp}/signup/`;
const signin = `${studioApp}/signin/`;

export const metadata = {
  title: 'Vanta Studio pricing',
  description: 'One plan for the whole studio: A$60 a month + GST for up to 6 artists, A$15 + GST for each extra artist. Try it free for 14 days.',
  alternates: { canonical: 'https://vanta.tattoo/pricing' },
  openGraph: {
    siteName: 'Vanta', type: 'website', url: '/pricing',
    title: 'Vanta Studio pricing',
    description: 'A$60 a month + GST for up to 6 artists. Try it free for 14 days.',
    images: [{ url: '/og/og-studio.jpg', width: 1200, height: 630, alt: 'Vanta Studio' }],
  },
};
export const viewport = { themeColor: '#f3f3f1' };

// A worked example of a deposit paid through Vanta when the client pays the booking fee (3% + A$0.50).
const example = [['Deposit', 'A$100.00'], ['Platform fee', 'A$3.50'], ['Client pays', 'A$103.50', true], ['Your studio receives', 'A$100.00', true]];

export default function PricingPage() {
  return <SitePage label="Vanta Studio pricing" cta={{ href: signup, label: 'Start free trial' }}>
    <a className={styles.back} href="/studio">← Vanta Studio</a>
    <div className={styles.top}>
      <div className={styles.copy}>
        <p className={styles.kicker}>Vanta Studio pricing</p>
        <h1>One plan for <em>the whole studio.</em></h1>
        <p className={styles.lead}>Every feature, for every artist at your studio. Try it free for 14 days.</p>
      </div>
      <section className={styles.plan} aria-label="Studio plan">
        <StudioPlan signup={signup}>
          <p className={styles.small}>Already on Vanta? <a href={signin}>Sign in</a></p>
        </StudioPlan>
      </section>
      <PlanFaq className={styles.faq}/>
    </div>

    <section className={styles.fees} aria-labelledby="fees-heading">
      <div className={styles.copy}>
        <p className={styles.kicker}>Deposits</p>
        <h2 id="fees-heading">Deposits through Vanta</h2>
        <p>Deposits paid by card or PayTo through Vanta carry a platform fee of 3% + A$0.50, shown with the total before the client pays, so your studio receives the deposit in full. Deposits paid by PayID or bank transfer straight to your studio have no platform fee.</p>
        <p>Want clients to see only the deposit? Your studio can cover the fee instead, in Settings → Payments.</p>
        <p className={styles.muted}>The platform fee is separate from your studio plan.</p>
      </div>
      <div className={styles.example}>
        <p className={styles.exampleHead} id="fee-example">Example: an A$100 deposit</p>
        <dl aria-labelledby="fee-example">{example.map(([term, value, strong]) => <div key={term} data-strong={strong || undefined}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>
      </div>
    </section>
  </SitePage>;
}
