import NavBar from '@/components/NavBar';
import styles from './pricing.module.css';
import PricingPlan from './PricingPlan';
const studioApp = (process.env.NEXT_PUBLIC_STUDIO_URL || 'https://studio.vanta.tattoo').replace(/\/$/, '');
export const metadata = { title: 'Studio pricing — Vanta', description: 'Vanta Studio pricing, trial and deposit fees.' };
export default function PricingPage() {
  return <div className={styles.page}><NavBar /><main className={styles.main}>
    <a className={styles.back} href="/studio">← Back to the studio</a>
    <p className={styles.eyebrow}>VANTA STUDIO</p>
    <h1>One studio plan.<br /><span>Room for your whole team.</span></h1>
    <PricingPlan signupURL={`${studioApp}/signup/`} />
    <footer><a href="/terms">Terms</a><a href="/privacy">Privacy</a><a href="mailto:support@vanta.tattoo">Contact</a></footer>
  </main></div>;
}
