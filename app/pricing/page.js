import NavBar from '@/components/NavBar';
import styles from './pricing.module.css';
const studioApp = (process.env.NEXT_PUBLIC_STUDIO_URL || 'https://studio.vanta.tattoo').replace(/\/$/, '');
export const metadata = { title: 'Studio pricing — Vanta', description: 'Vanta Studio pricing, trial and deposit fees.' };
export default function PricingPage() {
  return <div className={styles.page}><NavBar /><main className={styles.main}>
    <a className={styles.back} href="/studio">← Back to the studio</a>
    <p className={styles.eyebrow}>VANTA STUDIO</p>
    <h1>One studio plan.<br /><span>Room for your whole team.</span></h1>
    <section className={styles.plan} aria-label="Studio plan">
      <p className={styles.price}>A$60 <span>/ month + GST</span></p>
      <p>Includes up to 6 artists.<br />A$10/month + GST per additional artist.</p>
      <a className={styles.cta} href={`${studioApp}/signup/`}>Start your 14-day free trial</a>
      <p className={styles.note}>Card required. Billing begins when the trial ends unless you cancel.</p>
    </section>
    <section className={styles.fees}><h2>Deposits through Vanta</h2><p>Studios receive every deposit in full. Clients who book a deposit through Vanta pay a Vanta booking fee of 3% + A$0.50, shown with the total before they pay. It’s the same however they pay. On an A$100 deposit the client pays A$103.50 and the studio receives A$100. This is separate from your studio subscription.</p></section>
    <footer><a href="/terms">Terms</a><a href="/privacy">Privacy</a><a href="mailto:support@vanta.tattoo">Contact</a></footer>
  </main></div>;
}
