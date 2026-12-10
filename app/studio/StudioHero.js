'use client';

// The studio page's first screen: "Run the whole studio from one desk, or from your phone." The last line
// swaps between the two. On a computer the words sit on the studio's room with Vanta Studio's week (the desk) and
// its phone Schedule beside them, both drawn from the real screens. The studio's old way piles up on them first (a
// diary page, a missed call, DMs, a website enquiry, a sticky note), then each scrap flies into the week as the
// booking it was, and the one for today lands on the phone too. Phones get the same overview stacked: the words over
// the room, the desk and phone below them, and three of the scraps (the ones whose bookings are on screen there).
import { useCallback, useEffect, useRef, useState } from 'react';
import h from './hero.module.css';
import s from './shift.module.css';

const calm = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Appointment-type colours, as the schedule colours each booking.
const types = { consult: '#8b7cf6', small: '#5b9cf0', flash: '#4cc38a', day: '#e5a54b' };
// [day 0–6, hour from 9am, hours, client, artist, type, lane, lanes]
const week = [
  [0, 1, 2, 'Avery Brooks', 'Riley', 'small'], [0, 4, 1, 'Ruby Hart', 'Sam', 'consult'],
  [1, 0, 6, 'Noah Park', 'Alex', 'day', 0, 2], [1, 2, 2, 'Casey Lane', 'Riley', 'flash', 1, 2],
  [2, 1, 3, 'Finley James', 'Sam', 'small'], [3, 0, 1, 'Ivy Moss', 'Riley', 'consult'], [3, 3, 2, 'Jordan Ellis', 'Alex', 'small'],
  [4, 0, 2, 'Ada Fox', 'Alex', 'flash'], [4, 2, 4, 'Leo Grant', 'Sam', 'day'],
  [5, 1, 2, 'Mia Carter', 'Alex', 'small', 0, 2], [5, 2, 3, 'Jamie Wilson', 'Sam', 'small', 1, 2], [5, 4, 2, 'Taylor Quinn', 'Riley', 'flash', 0, 2],
];
// Saturday 28th, as the phone lists it: [from, to, client, station, artist, type]
const today = [
  ['10:00 am', '12:00 pm', 'Mia Carter', 'Station 1', 'Alex Morgan', 'small'],
  ['11:00 am', '2:00 pm', 'Jamie Wilson', 'Station 2', 'Sam Taylor', 'small'],
  ['1:00 pm', '3:00 pm', 'Taylor Quinn', 'Station 3', 'Riley Chen', 'flash'],
];
// The old way, piled on the screens: each scrap is the booking it becomes (desk: as in week; request: it waits in
// Needs action). Placed by its centre in % of the screens' box (m: on phones, or hidden there), turned r degrees,
// w px wide, landing d ms in.
const pile = [
  { desk: [3, 5, 2, 'Kai Rivera', 'Alex', 'flash'], x: 60, y: 27, m: 'hide', r: -5, w: 220, d: 0, el: <div className={s.diary}>
    <b>THU 26 NOV</b><p><span>2pm</span> Kai, flash</p><p><span><del>4pm</del></span> Alex??</p></div> },
  { desk: [2, 5, 1, 'Jess Walker', 'Riley', 'consult'], x: 83, y: 15, m: { x: 46, y: 20 }, r: 3, w: 250, d: 420, el: <div className={s.banner}>
    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.2 2.5 3.4 2.6c-.6 0-1.1.6-1 1.2.4 4.8 4.8 9.2 9.6 9.6.6.1 1.2-.4 1.2-1l.1-1.8-2.6-1.2-1.4 1.3C7.6 10 6 8.4 5.3 6.7l1.3-1.4z" /></svg>
    <span><b>Missed call (2)</b>Jess Walker</span><small>now</small></div> },
  { desk: [5, 6, 2, 'Zoe Lin', 'Sam', 'small'], request: true, x: 84, y: 47, m: { x: 63, y: 70, target: '[data-row="Zoe Lin"]' }, r: 4, w: 240, d: 840, el: <div className={s.thread}>
    <header><b>Messages</b><span className={s.count} /></header>
    <p>hey!! do you do fine line?</p><p>can I come in sat arvo?</p><p data-nudge>hello??</p></div> },
  { desk: [0, 5, 1, 'Owen Diaz', 'Alex', 'consult'], request: true, x: 59, y: 62, m: { x: 33, y: 47 }, r: -2, w: 230, d: 1260, el: <div className={s.mail}>
    <small>Website enquiry · 2 days ago</small><b>Owen: back piece consult</b><span className={s.unread}>Unread</span></div> },
  { desk: [4, 6, 1, 'Eli Stone', 'Sam', 'consult'], x: 76, y: 78, m: 'hide', r: 6, w: 170, d: 1680, el: <div className={s.sticky}>Eli, Fri 3pm?? call back!!</div> },
];
// Zoe's booking is today, so it lands on the phone's list as well.
const zoe = ['3:00 pm', '5:00 pm', 'Zoe Lin', 'Station 2', 'Sam Taylor', 'small'];
const order = time => { const [clock, part] = time.split(' '); const [hour, minute] = clock.split(':').map(Number); return (hour % 12 + (part === 'pm' ? 12 : 0)) * 60 + minute; };

// A screen drawn at a fixed size and scaled to fit the width it is given.
function Scaled({ width, height, className, children }) {
  const outer = useRef(null);
  const [scale, setScale] = useState(0);
  useEffect(() => {
    const element = outer.current;
    const measure = () => setScale(element.clientWidth / width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [width]);
  return <div ref={outer} className={className} style={{ height: scale ? height * scale : undefined, aspectRatio: scale ? undefined : `${width} / ${height}` }}>
    <div className={h.scaled} style={{ width, height, transform: `scale(${scale})`, visibility: scale ? 'visible' : 'hidden' }}>{children}</div>
  </div>;
}

function Desk({ blocks, waiting, ghosts = [] }) {
  const days = [['Mon', 23], ['Tue', 24], ['Wed', 25], ['Thu', 26], ['Fri', 27], ['Sat', 28], ['Sun', 29]];
  const month = ['26', '27', '28', '29', '30', '31', ...Array.from({ length: 29 }, (_, i) => String(i + 1))];
  return <div className={h.desk}>
    <div className={h.winBar}><i/><i/><i/><span>studio.vanta.tattoo</span></div>
    <div className={h.deskBody}>
      <aside>
        <p className={h.logo}>vanta<span>studio</span></p>
        <div className={h.mini}><p>November 2026</p><div>{'MTWTFSS'.split('').map((d, i) => <i key={i}>{d}</i>)}{month.map((d, i) => <span key={i} data-dim={i < 6 || undefined} data-today={(i === 33) || undefined}>{d}</span>)}</div></div>
        <div className={h.needs}><p>Needs action <b key={waiting}>{waiting}</b></p><span><i data-tone="amber"/>Pending requests<em>{waiting - 1}</em></span><span><i data-tone="blue"/>To confirm<em>1</em></span></div>
        <nav>{['Schedule', 'Artists', 'Clients', 'Bookings', 'Financial'].map((item, i) => <span key={item} data-on={i === 0 || undefined}>{item}</span>)}</nav>
      </aside>
      <div className={h.week}>
        <div className={h.weekTop}><span className={h.tabs}><b>Week</b><span>Day</span></span><span className={h.pill}>All artists ▾</span><span className={h.pill}>Today</span><b>23–29 November 2026</b></div>
        <div className={h.days}><span/>{days.map(([day, date], i) => <span key={day} data-today={i === 5 || undefined}><small>{day}</small><b>{date}<i>Nov</i></b></span>)}</div>
        <div className={h.cal}>
          {['9am', '10am', '11am', '12pm', '1pm', '2pm', '3pm', '4pm', '5pm'].map((hour, r) => <span key={hour} className={h.hour} style={{ gridRow: r + 1 }}>{hour}</span>)}
          {Array.from({ length: 63 }, (_, i) => <span key={i} className={h.cell} data-today={i % 7 === 5 || undefined} style={{ gridRow: Math.floor(i / 7) + 1, gridColumn: (i % 7) + 2 }}/>)}
          {blocks.map(([d, start, length, name, artist, type, lane = 0, lanes = 1], i) => <div key={name} data-key={name} data-ghost={ghosts.includes(name) || undefined} className={h.block} style={{ '--c': types[type], '--lane': lane, '--lanes': lanes, '--i': i < week.length ? i : 0, gridColumn: d + 2, gridRow: `${start + 1} / span ${length}` }}><b>{name}</b><small>{artist}</small></div>)}
        </div>
      </div>
    </div>
  </div>;
}

function Icon({ d }) { return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">{d}</svg>; }

function Phone({ rows }) {
  return <div className={h.phone}>
    <div className={h.screen}>
      <span className={h.island}/>
      <p className={h.status}><span>9:41</span><span>●●●</span></p>
      <div className={h.scroller}>
      <div className={h.pHead}><p className={h.logo}>vanta<span>studio</span></p><span className={h.new}>+ New</span></div>
      <div className={h.pDate}><small>Today</small><b>28 November</b></div>
      <div className={h.strip}>{[['M', 23], ['T', 24], ['W', 25], ['T', 26], ['F', 27], ['S', 28], ['S', 29]].map(([d, n]) => <span key={n} data-today={n === 28 || undefined}><i>{d}</i><b>{n}</b></span>)}</div>
      <div className={h.chips}><span>All artists</span>{[['AM', 'Alex'], ['RC', 'Riley'], ['ST', 'Sam']].map(([ini, name]) => <span key={name}><i>{ini}</i>{name}</span>)}</div>
      <div className={h.pBar}><span>{rows.length} bookings</span><span className={h.seg}><span>List</span><span>Day</span><span>Week</span></span></div>
      <div className={h.list}>
        {rows.map(([from, to, name, station, artist, type]) => <div key={name} data-row={name} className={h.row} style={{ '--c': types[type] }}>
          <span className={h.time}><b>{from}</b><small>{to}</small></span><span className={h.bar}/>
          <span className={h.what}><b>{name}</b><small>Studio · {station}</small><small>{artist}</small></span><span className={h.chev}>›</span>
        </div>)}
      </div>
      </div>
      <div className={h.tabbar}>
        <span data-on><Icon d={<><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></>}/>Schedule</span>
        <span><Icon d={<><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16"/></>}/>Bookings</span>
        <span><Icon d={<><circle cx="12" cy="9" r="3.5"/><path d="M5 20c1-4 4-6 7-6s6 2 7 6"/></>}/>Clients</span>
        <span><Icon d={<><circle cx="6" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="18" cy="12" r="1"/></>}/>More</span>
      </div>
    </div>
  </div>;
}


// One pile and its filing: the scraps land (pile), then each flies to its target and fades as it gets there (file),
// one after another. Starts once its box is on screen and the site's intro has gone; scraps not shown at this width
// are skipped. The server renders the end, and so does reduced motion.
function useFiling(items, box, target, onFile) {
  const scraps = useRef([]);
  const armed = useRef(false);
  const [phase, setPhase] = useState('done');
  const [filed, setFiled] = useState(items.length);
  const [flight, setFlight] = useState([]);
  useEffect(() => {
    if (calm() || !('IntersectionObserver' in window)) return;
    armed.current = true; setPhase('idle'); setFiled(0);
  }, []);
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const go = useCallback(() => {
    if (!armed.current || !box.current) return;
    armed.current = false;
    if (getComputedStyle(box.current).display === 'none') { setPhase('done'); setFiled(items.length); return; }
    const at = (ms, fn) => timers.current.push(setTimeout(fn, ms));
    const run = () => {
      setPhase('pile');
      const fly = items[items.length - 1].d + 2200;
      at(fly, () => {
        setFlight(items.map((item, i) => {
          const scrap = scraps.current[i]; const end = box.current.querySelector(target(item));
          if (!scrap || !end || !scrap.offsetParent) return null;
          const a = scrap.getBoundingClientRect(); const b = end.getBoundingClientRect();
          return { dx: b.left + b.width / 2 - (a.left + a.width / 2), dy: b.top + b.height / 2 - (a.top + a.height / 2), k: Math.max(0.12, Math.min(0.5, b.width / scrap.offsetWidth)) };
        }));
        setPhase('file');
      });
      items.forEach((item, i) => at(fly + i * 260 + 620, () => { setFiled(i + 1); onFile?.(item); }));
      at(fly + items.length * 260 + 1200, () => setPhase('done'));
    };
    const wait = () => (document.querySelector('.typewriter-overlay') ? at(250, wait) : at(400, run));
    wait();
  }, [items, box, target, onFile]);
  const layer = <div className={h.pile} data-phase={phase} aria-hidden="true">
    {items.map((item, i) => <div key={i} ref={el => { scraps.current[i] = el; }} className={h.scrap}
      data-m={item.m === 'hide' ? 'hide' : undefined}
      style={{ '--x': `${item.x}%`, '--y': `${item.y}%`, ...(item.m?.x !== undefined && { '--mx': `${item.m.x}%`, '--my': `${item.m.y}%` }), '--r': `${item.r}deg`, '--w': `${item.w}px`, '--d': `${item.d}ms`, '--f': `${i * 260}ms`,
        ...(flight[i] && { '--dx': `${flight[i].dx}px`, '--dy': `${flight[i].dy}px`, '--k': flight[i].k }) }}>{item.el}</div>)}
  </div>;
  return { phase, filed, go, layer };
}

// Where each scrap goes: its block in the week, or on phones, where today's lands on the phone, its row there.
const target = item => (item.m?.target && window.matchMedia('(max-width: 999px)').matches ? item.m.target : `[data-key="${item.desk[3]}"]`);

export default function StudioHero({ links }) {
  const root = useRef(null);
  const stage = useRef(null);
  const [mode, setMode] = useState('desk');
  const [visible, setVisible] = useState(false);
  const [note, setNote] = useState(false);
  const onDesk = useCallback(item => { if (item.desk[3] === 'Zoe Lin') setNote(true); }, []);
  const desk = useFiling(pile, stage, target, onDesk);
  const filed = desk.filed;

  useEffect(() => {
    const element = root.current;
    if (!element || !('IntersectionObserver' in window)) { setVisible(true); return undefined; }
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.2 });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  // From one desk, from your phone… every few seconds while on screen.
  useEffect(() => {
    if (!visible || calm()) return undefined;
    const timer = setInterval(() => setMode(current => (current === 'desk' ? 'phone' : 'desk')), 4200);
    return () => clearInterval(timer);
  }, [visible]);
  // The pile plays once, when the first screen is on screen.
  const { go } = desk;
  useEffect(() => { if (visible) go(); }, [visible, go]);
  useEffect(() => {
    if (!note) return undefined;
    const timer = setTimeout(() => setNote(false), 3200);
    return () => clearTimeout(timer);
  }, [note]);

  const landed = pile.slice(0, filed);
  const blocks = [...week, ...pile.map(item => item.desk)];
  const ghosts = pile.slice(filed).map(item => item.desk[3]);
  const rows = [...today, ...(landed.some(item => item.desk[3] === 'Zoe Lin') ? [zoe] : [])].sort((a, b) => order(a[0]) - order(b[0]));
  const waiting = 2 + landed.filter(item => item.request).length;

  return <div ref={root} className={h.hero}>
    <section ref={stage} className={h.wide} data-mode={mode} aria-labelledby="studio-heading">
      <img className={h.room} src="/studio-page/room.webp" alt="" width="1536" height="1024"/>
      <div className={h.copy}>
        <p className={h.kicker}>Vanta Studio</p>
        <h1 id="studio-heading">
          <span className={h.lineOne}>Run the whole studio</span>
          <span className={h.swap} data-mode={mode} aria-hidden="true"><em data-on={mode === 'desk' || undefined}>from one desk.</em><em data-on={mode === 'phone' || undefined}>from your phone.</em></span>
          <span className={h.hidden}> from one desk, or from your phone.</span>
        </h1>
        <p className={h.lead}>Bookings, clients, consent and payouts, at the front desk or in your pocket.</p>
        <div className={h.actions}><a href={links.signup} className={h.primary}>Start your 14-day trial</a><a href={links.pricing} className={h.secondary}>See pricing</a></div>
      </div>
      <div className={h.devices}>
        <div className={h.deskSlot} role="img" aria-label="Vanta Studio’s week schedule on a computer, with Needs action in the sidebar">
          <Scaled width={1120} height={660} className={h.deskFrame}><Desk blocks={blocks} waiting={waiting} ghosts={ghosts}/></Scaled>
        </div>
        <div className={h.phoneSlot} role="img" aria-label="Vanta Studio’s Schedule on a phone, listing today’s bookings">
          <Scaled width={390} height={800} className={h.phoneFrame}><Phone rows={rows}/></Scaled>
        </div>
        <p className={h.note} data-on={note || undefined} aria-hidden="true"><i>✓</i><span>Zoe Lin booked<span className={h.noteMore}> · on the desk and the phone</span></span></p>
        {desk.layer}
      </div>
    </section>
  </div>;
}
