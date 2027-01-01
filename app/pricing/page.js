import SitePage from '@/components/SitePage';
import styles from './pricing.module.css';
import StudioPlan, { PlanFaq } from '@/components/StudioPlan';
import PricingFees from './PricingFees';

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

    <PricingFees/>
  </SitePage>;
}
