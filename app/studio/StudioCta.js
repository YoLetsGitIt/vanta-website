// The last ask on the studio page: the words and the two buttons on the dark card, the room beside them.
import s from './cta.module.css';

export default function StudioCta({ links }) {
  return <section className={s.cta} aria-labelledby="cta-heading" data-reveal>
    <div className={s.inner}>
      <div className={s.copy}>
        <h2 id="cta-heading">Bring your studio <em>onto Vanta.</em></h2>
        <p>Set up your studio, invite your artists with your studio code and share your booking link.</p>
        <div className={s.actions}><a href={links.signup} className={s.primary}>Start your 14-day trial</a><a href={links.signin} className={s.secondary}>Sign in</a></div>
      </div>
      <img className={s.room} src="/studio-page/room.webp" alt="" width="1536" height="1024" loading="lazy"/>
    </div>
  </section>;
}
