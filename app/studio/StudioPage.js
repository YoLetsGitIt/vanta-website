'use client';

import { useEffect, useRef } from 'react';
import styles from './studio.module.css';
import FooterMark from '@/components/FooterMark';
import phone from './phone.module.css';
import StudioHero from './StudioHero';
import StudioPhone from './StudioPhone';
import StudioPlan, { PlanFaq } from '@/components/StudioPlan';
import { useShift } from './StudioShift';

const studioApp = (process.env.NEXT_PUBLIC_STUDIO_URL || 'https://studio.vanta.tattoo').replace(/\/$/, '');
const links = { signup: `${studioApp}/signup/`, signin: `${studioApp}/signin/`, pricing: '/pricing' };

const roles = [
  { who: 'For the owner', title: 'See the whole week', text: 'Sales, deposits and payouts, every artist at once.' },
  { who: 'For the front desk', title: 'Answer, book, check in', text: 'Requests, times and consent in one list.' },
  { who: 'For your artists', title: 'Their own app', text: 'Each artist runs their bookings in Vanta Artist.' },
];

// One problem per section, one thing to try. Each section is a field of its own colour: what Vanta does and a few
// points, beside a panel where the problem plays out and turns into one working piece of Studio (StudioShift.js,
// StudioPhone.js). Side by side on desktop, the piece alternating sides; stacked on phones.
const features = [
  { id: 'bookings', kicker: 'Bookings', title: <>Every booking, <em>one schedule.</em></>,
    pain: 'Walk-ins on paper, requests in DMs, website bookings in another inbox.',
    text: 'Whoever books and however they book, it lands on one schedule. Anything waiting on you sits in Needs action.',
    points: [['Studio bookings', 'from your link, your website or the front desk'], ['Walk-ins', 'added at the desk in a few taps'], ['Artists’ personal bookings', 'clients booking an artist directly'], ['Artist app bookings', 'made by your artists in Vanta Artist']] },
  { id: 'stations', kicker: 'Stations', title: <>More artists <em>than stations.</em></>,
    pain: 'Two artists booked into one chair, and nobody notices until the clients walk in.',
    text: 'Studio checks every booking against what’s already on that station, to the minute.',
    points: [['Clashes caught', 'a booking can’t be saved onto a station that’s taken'], ['Only free stations', 'offered when you book someone in at the desk'], ['A client picks a time', 'and the booking gets a free station']] },
  { id: 'clients', kicker: 'Clients and consent', title: <>One record <em>per client.</em></>,
    pain: 'Client details in each artist’s phone, signed consent forms in a folder out the back.',
    text: 'One record for each client across all your artists. Clients sign your consent form on their phone, and anything unexpected is flagged before the session.',
    points: [['Your own consent form', 'your questions, with the answer you expect'], ['Flagged before the session', 'an unexpected answer, or a client under 18'], ['Photo ID and signature', 'from the client’s phone, and a guardian’s for under 18s'], ['Signed forms in your inbox', 'a PDF of each one, if you turn it on']] },
  { id: 'email', kicker: 'Reminders and campaigns', title: <>Books open? <em>Tell everyone.</em></>,
    pain: 'Flash day goes up on Instagram, and half your regulars never see it.',
    text: 'When flash or walk-ins open, tell every client who’s agreed to hear from you, in one email.',
    points: [['Booking reminders', 'by SMS and email'], ['Email campaigns', 'to every client who agreed to hear from you'], ['Groups', 'by sessions, last visit or what’s booked']] },
  { id: 'money', kicker: 'The money', title: <>Deposits in. <em>Artists paid.</em></>,
    pain: 'Checking the bank app to see whose deposit came in, then working out every artist’s cut.',
    text: 'Deposits are tracked as they come in, and Studio works out each artist’s payout and how they’re tracking.',
    points: [['Deposits tracked', 'paid by card when clients book, and ticked off on their own'], ['Artist payouts', 'worked out from every session, by each artist’s split'], ['Artist performance', 'sessions and sales for each artist over time']] },
  { id: 'team', kicker: 'Your team', title: <>Their own app, <em>your studio.</em></>,
    pain: 'Artists on their own calendars, and the studio finding out last.',
    text: 'Your artists get their own app, Vanta Artist, connected to Studio.',
    points: [['Bookings and hours', 'run from their own phone'], ['Both ways', 'a booking made in one shows in the other straight away'], ['Joining', 'your studio code, and they’re in']] },
];

// One section: its words, and the panel where the old way (the scraps, then the problem, crossed out) turns into
// Studio. The panel runs the timeline (useShift) when it comes into view.
function Feature({ feature, flip }) {
  const shift = useShift(feature.id);
  return <section id={feature.id} data-id={feature.id} className={phone.section} data-flip={flip || undefined} aria-labelledby={`${feature.id}-heading`}>
    <div className={phone.copy}>
      <p className={`${styles.kicker} ${phone.kicker}`}>{feature.kicker}</p>
      <h2 id={`${feature.id}-heading`}>{feature.title}</h2>
      <p className={phone.srOnly}>Before Vanta: {feature.pain}</p>
      <p className={phone.answer}>{feature.text}</p>
      <ul className={phone.points}>{feature.points.map(([name, text]) => <li key={name}><b>{name}</b>{text}</li>)}</ul>
    </div>
    <StudioPhone id={feature.id} pain={feature.pain} shift={shift}/>
  </section>;
}

export default function StudioPage() {
  const page = useRef(null);
  useEffect(() => {
    const root = page.current;
    if (!root || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(entries => entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.setAttribute('data-visible', 'true'); observer.unobserve(entry.target); }
    }), { root, threshold: 0.08 });
    root.querySelectorAll('[data-reveal]').forEach(element => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  return <main ref={page} className={`gallery ${styles.page}`} aria-label="Vanta Studio">
    <header className={styles.navigation}>
      <a href="/" aria-label="Vanta home" className={styles.wordmark}>vanta</a>
      <nav aria-label="Vanta products"><a href="/">For clients</a><a href="/artists">For artists</a><a href={links.signin} className={styles.navSignin}>Sign in</a><a href={links.signup} className={styles.navCta}>Start free trial</a></nav>
    </header>

    <StudioHero links={links}/>

    <ul className={styles.roles} aria-label="Who Vanta Studio is for">
      {roles.map(role => <li key={role.who}><p className={styles.kicker}>{role.who}</p><b>{role.title}</b><span>{role.text}</span></li>)}
    </ul>

    <div id="features">
    {features.map((feature, index) => <Feature key={feature.id} feature={feature} flip={index % 2 === 1}/>)}
    </div>

    <section id="pricing" className={styles.price} aria-labelledby="price-heading" data-reveal>
      <div className={styles.priceInner}>
        <div className={styles.priceCopy}>
          <p className={styles.kicker}>Pricing</p>
          <h2 id="price-heading">One price for <em>the whole studio.</em></h2>
          <p className={styles.featureText}>Everything on this page, for every artist at your studio. Try it free for 14 days.</p>
        </div>
        <StudioPlan signup={links.signup} className={styles.priceCard}>
          <a href={links.pricing} className={styles.textLink}>Full pricing and the Vanta booking fee →</a>
        </StudioPlan>
        <PlanFaq className={styles.priceList}/>
      </div>
    </section>

    <section className={styles.cta} aria-labelledby="cta-heading" data-reveal>
      <div className={styles.ctaInner}>
        <div className={styles.ctaCopy}>
          <h2 id="cta-heading">Bring your studio <em>onto Vanta.</em></h2>
          <p>Set up your studio, invite your artists with your studio code and share your booking link.</p>
          <div className={styles.actions}><a href={links.signup} className={styles.primaryLight}>Start your 14-day trial</a><a href={links.signin} className={styles.secondaryDark}>Sign in</a></div>
        </div>
        <img className={styles.ctaRoom} src="/studio-page/room.webp" alt="" width="1536" height="1024" loading="lazy"/>
      </div>
    </section>

    <footer className={styles.footer}>
      <FooterMark className={styles.footerMark} />
      <div className={styles.footerBottom}>
        <span>© {new Date().getFullYear()} Vanta Ink</span>
        <nav aria-label="Footer"><a href="/">Vanta for clients</a><a href="/artists">Vanta Artist</a><a href="/pricing">Pricing</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="mailto:support@vanta.tattoo">Contact</a></nav>
      </div>
    </footer>
  </main>;
}
