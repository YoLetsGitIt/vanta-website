'use client';

// "Before Vanta", played out in each studio page section's panel: the old way's scraps (a paper diary, a DM, a
// spreadsheet) land on the panel, the problem appears on a card over them and is crossed out, then everything
// drifts together and fades, and the working piece of Studio fades in where they were.
import { useCallback, useEffect, useRef, useState } from 'react';
import s from './shift.module.css';

// The scraps. Each is placed by its centre (x, y in % of the scene), turned by r degrees, and lands d ms in; w sets
// its width; phone moves it (or hides it) on phones, where the panel is shorter. A scene's hold is how long the scraps
// have the panel to themselves.
const Sheet = ({ rows }) => <div className={s.sheet}>{rows.map((row, i) => <div key={i}>{row.map((cell, j) => <span key={j}>{cell}</span>)}</div>)}</div>;

const scenes = {
  // Bookings is a pile-up: the diary with two 2pms, a missed call buzzing, DMs arriving (and nudging), an enquiry
  // nobody has opened and a note to call back, landing one after another for longer than the other sections.
  bookings: {
    hold: 3400,
    before: [
      { x: 31, y: 27, r: -6, w: '54%', d: 0, phone: { x: 31, y: 25 }, el: <div className={s.diary}>
        <b>SAT 5 DEC</b>
        <p><span>10am</span> Mia, fine line</p>
        <p><span><del>1pm</del> 12:30</span> Sam??</p>
        <p data-clash="ring"><span>2pm</span> Jess walk-in</p>
        <p data-clash><span>2pm</span> Riley</p>
      </div> },
      { x: 70, y: 11, r: 2, w: '56%', d: 450, el: <div className={s.banner}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.2 2.5 3.4 2.6c-.6 0-1.1.6-1 1.2.4 4.8 4.8 9.2 9.6 9.6.6.1 1.2-.4 1.2-1l.1-1.8-2.6-1.2-1.4 1.3C7.6 10 6 8.4 5.3 6.7l1.3-1.4z" /></svg>
        <span><b>Missed call (2)</b>Jess Walker</span><small>now</small>
      </div> },
      { x: 67, y: 52, r: 3, w: '54%', d: 900, phone: { x: 68, y: 50 }, el: <div className={s.thread}>
        <header><b>Messages</b><span className={s.count} /></header>
        <p style={{ '--k': 0 }}>hey!! do you do fine line?</p>
        <p style={{ '--k': 1 }}>can I book in for sat?</p>
        <span className={s.typing}><i /><i /><i /></span>
        <p style={{ '--k': 2 }} data-nudge>hello??</p>
      </div> },
      { x: 30, y: 74, r: -2, w: '52%', d: 1500, phone: { x: 32, y: 88 }, el: <div className={s.mail}><small>Website enquiry · 2 days ago</small><b>Sam: sleeve consult</b><span className={s.unread}>Unread</span></div> },
      { x: 74, y: 87, r: 6, w: '38%', d: 2050, phone: 'hide', el: <div className={s.sticky}>call Jess back!!</div> },
    ],
  },
  // Stations: two artists' own calendars both put a client on Station 2 at 1:00 (circled once both are down), the
  // clock runs to 1:00, and the studio chat finds out when the clients are already at the desk.
  stations: {
    hold: 4400,
    before: [
      { x: 32, y: 17, r: -5, w: '52%', d: 0, phone: { x: 31, y: 16 }, el: <div className={s.calCard} style={{ '--c': '#7aa7e8' }}>
        <header><i />Taylor’s calendar</header>
        <div className={s.event}><b>1:00 – 3:00</b>Sam, sleeve<span><u className={s.circle} style={{ '--rd': '1.7s' }}>Station 2</u></span></div>
      </div> },
      { x: 66, y: 33, r: 4, w: '52%', d: 500, phone: { x: 68, y: 36 }, el: <div className={s.calCard} style={{ '--c': '#e8a25a' }}>
        <header><i />Mia’s calendar</header>
        <div className={s.event}><b>1:00 – 4:00</b>Riley, back piece<span><u className={s.circle} style={{ '--rd': '1.4s' }}>Station 2</u></span></div>
      </div> },
      { x: 25, y: 59, r: -3, w: '34%', d: 1000, phone: { x: 22, y: 70 }, el: <div className={s.clock}>
        <small>Saturday</small><b><span>12:58</span><span>12:59</span><span>1:00</span></b><span className={s.arrive}>Clients arriving</span>
      </div> },
      { x: 66, y: 67, r: 2, w: '56%', d: 1400, phone: { x: 66, y: 73 }, el: <div className={s.thread}>
        <header><b>Studio chat</b><span className={s.count} style={{ '--n': 9 }} /></header>
        <p style={{ '--k': 0 }}><b>Taylor</b>I’ve got chair 2 at 1</p>
        <p style={{ '--k': 1 }}><b>Mia</b>so do I??</p>
        <span className={s.typing}><i /><i /><i /></span>
        <p style={{ '--k': 2 }} data-nudge="alert"><b>Front desk</b>both clients are here</p>
      </div> },
      { x: 29, y: 88, r: -6, w: '40%', d: 2150, phone: 'hide', el: <div className={s.sticky}>who’s on chair 2??</div> },
    ],
  },
  // Clients and consent: the same client saved three ways in an artist's phone and a spreadsheet, her paper
  // consent form in the folder (born 2010, never signed), and the studio chat trying to work out which Mia.
  clients: {
    hold: 4400,
    before: [
      { x: 30, y: 21, r: -5, w: '50%', d: 0, phone: { x: 30, y: 19 }, el: <div className={s.contacts}>
        <header>Alex’s phone · Contacts</header>
        <p><i>M</i><span><b>Mia C.</b>0412 345 678</span></p>
        <p><i>M</i><span><b><u className={s.circle} style={{ '--rd': '1.3s' }}>Mia (fine line)</u></b>0412 345 678</span></p>
        <p><i>M</i><span><b>Mia Carter</b>No number</span></p>
        <span className={s.pen} style={{ '--rd': '1.7s' }}>same person?</span>
      </div> },
      { x: 68, y: 32, r: 4, w: '50%', d: 500, phone: { x: 69, y: 37 }, el: <div className={s.folder}>
        <span className={s.tab}>CONSENT FORMS</span>
        <div className={s.form}>
          <b>Consent form</b>
          <p><span>Name</span><i>Mia Carter</i></p>
          <p><span>DOB</span><i><u className={s.circle} style={{ '--rd': '1.4s' }}>12/03/2010</u></i><span className={s.pen} style={{ '--rd': '1.8s' }}>16?!</span></p>
          <p><span>Signed</span><i className={s.blank} /></p>
        </div>
      </div> },
      { x: 27, y: 58, r: -3, w: '46%', d: 1000, phone: { x: 25, y: 69 }, el: <div className={s.book}><small>Clients.xlsx</small><Sheet rows={[['Name', 'Phone'], ['Mia Carter', '#N/A'], ['Mia C', '0412 345…'], ['M. Carter', '?']]} /></div> },
      { x: 67, y: 68, r: 2, w: '56%', d: 1400, phone: { x: 67, y: 74 }, el: <div className={s.thread}>
        <header><b>Studio chat</b><span className={s.count} style={{ '--n': 6 }} /></header>
        <p style={{ '--k': 0 }}><b>Sam</b>does anyone have Mia’s number?</p>
        <p style={{ '--k': 1 }}><b>Riley</b>which Mia??</p>
        <span className={s.typing}><i /><i /><i /></span>
        <p style={{ '--k': 2 }} data-nudge="alert"><b>Front desk</b>did she sign the form?</p>
      </div> },
      { x: 30, y: 89, r: -6, w: '40%', d: 2150, phone: 'hide', el: <div className={s.sticky}>photocopy her ID!!</div> },
    ],
  },
  // Reminders and campaigns: the flash day post most followers never see, texting 248 regulars one at a time, the
  // no-show nobody reminded, and the list of who's been texted so far.
  email: {
    hold: 4300,
    before: [
      { x: 29, y: 23, r: -5, w: '44%', d: 0, phone: { x: 28, y: 22 }, el: <div className={s.post2}>
        <div className={s.art}><b>FLASH DAY</b><span>this Saturday</span></div>
        <div className={s.insight}><small>Post insights</small><p><b>212</b> of 1,480 followers saw it</p><span className={s.reach}><i /></span></div>
      </div> },
      { x: 69, y: 27, r: 4, w: '52%', d: 500, phone: { x: 70, y: 30 }, el: <div className={s.sms}>
        <header><b>New message</b><span>To: Mia Carter</span></header>
        <p>Hey Mia! Flash day this Sat, first in best dressed x</p>
        <footer><span className={s.progress}><i /></span><small>Sending <span className={s.of} /> of 248</small></footer>
      </div> },
      { x: 30, y: 63, r: -3, w: '46%', d: 1100, phone: { x: 29, y: 72 }, el: <div className={s.calCard} style={{ '--c': '#e57373' }}>
        <header><i />Saturday</header>
        <div className={s.event}><b>2:00 – 4:00</b>Jess Walker<span><u className={s.circle} style={{ '--rd': '1.1s' }}>No-show</u></span></div>
        <span className={s.pen} style={{ '--rd': '1.6s' }}>forgot to text her</span>
      </div> },
      { x: 70, y: 68, r: 3, w: '44%', d: 1600, phone: { x: 71, y: 74 }, el: <div className={s.list}>
        <b>Regulars to text</b>
        <p>Mia C. <span>✓</span></p>
        <p>Sam L. <span>✓</span></p>
        <p>Noah K. <span data-no>?</span></p>
        <p>Riley P.</p>
        <p data-more>…244 more</p>
      </div> },
      { x: 30, y: 90, r: -6, w: '38%', d: 2150, phone: 'hide', el: <div className={s.sticky}>post a story too??</div> },
    ],
  },
  // The money: was the deposit paid? Transfers with no reference in the bank app, a client saying she paid, a
  // handwritten list of who's in, and the spreadsheet that works out each artist's cut.
  money: {
    hold: 4300,
    before: [
      { x: 28, y: 19, r: -5, w: '50%', d: 0, phone: { x: 29, y: 18 }, el: <div className={s.bank}>
        <header><b>Transactions</b><small>Today</small></header>
        <p><span><b>M CARTER</b>ref: tattoo??</span><i>+$100.00</i></p>
        <p><span><b>Transfer</b><u className={s.circle} style={{ '--rd': '1.3s' }}>no reference</u></span><i>+$50.00</i></p>
        <p><span><b>J W</b>ref: dep</span><i>+$100.00</i></p>
        <span className={s.pen} style={{ '--rd': '1.8s' }}>whose??</span>
      </div> },
      { x: 72, y: 40, r: 4, w: '48%', d: 500, phone: { x: 71, y: 44 }, el: <div className={s.thread}>
        <header><b>Messages</b><span className={s.count} style={{ '--n': 5 }} /></header>
        <p style={{ '--k': 0 }}><b>Riley</b>I paid the deposit yesterday</p>
        <p style={{ '--k': 1 }}><b>Riley</b>can you check it came through?</p>
        <span className={s.typing}><i /><i /><i /></span>
        <p style={{ '--k': 2 }} data-nudge="alert"><b>Riley</b>it still says unpaid??</p>
      </div> },
      { x: 29, y: 66, r: -3, w: '42%', d: 1100, phone: { x: 27, y: 76 }, el: <div className={s.list}>
        <b>Deposits in?</b>
        <p>Mia $100 <span>✓</span></p>
        <p>Jess $50 <span data-no>?</span></p>
        <p>Riley $150 <span data-no>✗</span></p>
        <span className={s.pen} style={{ '--rd': '1.4s' }}>chase Riley</span>
      </div> },
      { x: 70, y: 76, r: 3, w: '44%', d: 1600, phone: 'hide', el: <div className={s.book}><small>Payouts.xlsx</small><Sheet rows={[['Artist', 'Cut'], ['Alex', '=B2*0.6'], ['Taylor', '#REF!']]} /></div> },
      { x: 31, y: 91, r: -6, w: '38%', d: 2150, phone: 'hide', el: <div className={s.sticky}>Taylor: cash?? ask Fri</div> },
    ],
  },
  // Your team: an artist's own calendar the desk never sees, a day off mentioned in passing, the client turning up
  // for a booking nobody knew about, the roster on paper, and the new artist still to be set up.
  team: {
    hold: 4300,
    before: [
      { x: 30, y: 19, r: -5, w: '50%', d: 0, phone: { x: 30, y: 19 }, el: <div className={s.calCard} style={{ '--c': '#9b7be8' }}>
        <header><i />Alex’s own calendar</header>
        <div className={s.event}><b>Tue 11:00 – 2:00</b>Sam, half sleeve<span><u className={s.circle} style={{ '--rd': '1.3s' }}>Not in the book</u></span></div>
        <span className={s.pen} style={{ '--rd': '1.8s' }}>never told the desk</span>
      </div> },
      { x: 70, y: 11, r: 2, w: '56%', d: 450, phone: { x: 70, y: 41 }, el: <div className={s.banner}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5c-3.3 0-6 2.2-6 5 0 1.5.8 2.9 2.1 3.8L3.6 14l3-1.5c.5.1.9.1 1.4.1 3.3 0 6-2.2 6-5s-2.7-5-6-5z" /></svg>
        <span><b>Jamie</b>oh btw I’m off Friday</span><small>now</small>
      </div> },
      { x: 69, y: 47, r: 3, w: '52%', d: 900, phone: 'hide', el: <div className={s.thread}>
        <header><b>Studio chat</b><span className={s.count} style={{ '--n': 11 }} /></header>
        <p style={{ '--k': 0 }}><b>Front desk</b>who’s in tomorrow?</p>
        <p style={{ '--k': 1 }}><b>Taylor</b>me from 12 I think</p>
        <span className={s.typing}><i /><i /><i /></span>
        <p style={{ '--k': 2 }} data-nudge="alert"><b>Front desk</b>Sam’s here for Alex??</p>
      </div> },
      { x: 28, y: 78, r: -3, w: '44%', d: 1400, phone: { x: 29, y: 75 }, el: <div className={s.list}>
        <b>Who’s in this week</b>
        <p>Alex Tue–Sat <span>✓</span></p>
        <p>Taylor Wed–Sat <span data-no>?</span></p>
        <p>Jamie Thu–Fri <span data-no>✗</span></p>
        <span className={s.pen} style={{ '--rd': '1.5s' }}>ask in the chat</span>
      </div> },
      { x: 73, y: 87, r: 5, w: '38%', d: 2000, phone: { x: 72, y: 78 }, el: <div className={s.sticky}>add Jordan to the group chat!!</div> },
    ],
  },
};

// One section's timeline, run once when the panel comes into view and again on Replay:
// idle (empty panel) → before (the scraps land) → say (the problem, on a card over them) → strike (crossed out)
// → merge (everything drifts together and fades) → after (the piece fades in). The server renders after, so without
// script the piece is simply there. Reduced motion plays the same steps as fades, without the drifting.
export function useShift(id) {
  const [phase, setPhase] = useState('after');
  const [visible, setVisible] = useState(false);
  const [played, setPlayed] = useState(false);
  const armed = useRef(false);
  const timers = useRef([]);
  const play = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
    setPhase('idle');
    setPlayed(true);
    const at = (ms, next) => timers.current.push(setTimeout(() => setPhase(next), ms));
    // Long enough to read: the scraps alone, then the problem, then it crossed out, then the piece.
    const hold = scenes[id]?.hold ?? 2300;
    at(60, 'before');
    at(hold, 'say');
    at(hold + 2500, 'strike');
    at(hold + 4300, 'merge');
    at(hold + 4650, 'after');
  }, [id]);
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return undefined;
    armed.current = true;
    setPhase('idle');
    return () => timers.current.forEach(clearTimeout);
  }, []);
  const onVisible = useCallback(() => {
    setVisible(true);
    if (armed.current) { armed.current = false; play(); }
  }, [play]);
  return { phase, play, played, onVisible, seen: visible && phase === 'after' };
}

// Over the panel's piece: the scraps, then the problem on a card over them, crossed out.
export function Scraps({ id, phase, paper, pain }) {
  return <div className={s.scraps} data-phase={phase} data-paper={paper || undefined} aria-hidden="true">
    {scenes[id].before.map((item, i) => <div key={i} className={s.item} style={{ '--x': `${item.x}%`, '--y': `${item.y}%`, '--r': `${item.r}deg`, '--i': i, '--d': `${item.d ?? i * 180}ms`, ...(item.w && { '--w': item.w }), ...(item.phone?.x && { '--px': `${item.phone.x}%`, '--py': `${item.phone.y}%` }) }} data-phone={item.phone === 'hide' ? 'hide' : undefined}>{item.el}</div>)}
    <div className={s.say}><span className={s.label}>Before Vanta</span><p><s>{pain}</s></p></div>
  </div>;
}
