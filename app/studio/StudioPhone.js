'use client';

// The working piece in each studio page section: one thing to do, drawn from Vanta Studio's own screens with its
// real buttons and words. Beside the section's words on desktop, filling the screen under them on phones. Sample
// people and numbers; nothing is sent or saved.
import { useCallback, useEffect, useRef, useState } from 'react';
import p from './phone.module.css';
import { Scraps } from './StudioShift';
import { campaigns, firstNames, groups, recipients, studioName } from './emailSample';
import { clock, day, sessions, stations, takenBy } from './stationSample';

const calm = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const dollars = value => `$${value.toLocaleString('en-AU', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function Check() {
  return <svg className={p.check} viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3.2L13 4.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/></svg>;
}
function Chip({ tone, children }) { return <span className={p.chip} data-tone={tone} key={children}>{children}</span>; }
function Row({ title, text, children, fresh }) {
  return <li className={p.row} data-fresh={fresh || undefined}><span><b>{title}</b><small>{text}</small></span>{children}</li>;
}

// Every kind of booking on one day's schedule. The day starts as free slots; the bookings land in their slots out of
// time order, each tagged with where it came from (the same people as the pile-up before it), and the sources at
// the foot light up as they arrive. Once the day is full, a source picks out its bookings.
const sources = [['studio', 'Studio'], ['walkin', 'Walk-in'], ['personal', 'Artist personal'], ['app', 'Artist app']];
const bookingDay = [
  { time: '10:00', name: 'Mia Carter', what: 'Fine line, forearm', with: 'Alex', from: 'studio' },
  { time: '12:00', name: 'Sam Lee', what: 'Sleeve consult', with: 'Jamie', from: 'personal', note: 'Jamie’s own link' },
  { time: '2:00', name: 'Jess Walker', what: 'Small rose', with: 'Taylor', from: 'walkin' },
  { time: '3:30', name: 'Riley Park', what: 'Back piece', with: 'Alex', from: 'app', note: 'Booked by Alex' },
];
const arrivals = [2, 0, 3, 1]; // the order they come in: Jess walks in, Mia books the studio, Alex books Riley, Sam books Jamie
const sourceName = Object.fromEntries(sources);

function OneSchedule({ seen }) {
  const [filled, setFilled] = useState(bookingDay.length); // the server shows the full day
  const [pick, setPick] = useState(null);
  useEffect(() => {
    if (!seen) return undefined;
    setFilled(0); setPick(null);
    if (calm()) { setFilled(bookingDay.length); return undefined; }
    const timers = arrivals.map((_, n) => setTimeout(() => setFilled(n + 1), 500 + n * 850));
    return () => timers.forEach(clearTimeout);
  }, [seen]);
  const landed = new Set(arrivals.slice(0, filled));
  const lit = new Set([...landed].map(i => bookingDay[i].from));
  const full = filled === bookingDay.length;
  return <div className={p.piece} data-day>
    <div className={p.top} aria-live="polite"><span><b>Saturday 5 Dec</b><small>One schedule, every booking</small></span><Chip tone={full ? 'green' : 'blue'}>{filled} {filled === 1 ? 'booking' : 'bookings'}</Chip></div>
    <ul className={p.day}>
      {bookingDay.map((slot, i) => <li key={slot.time} data-in={landed.has(i) || undefined} data-dim={(pick && landed.has(i) && slot.from !== pick) || undefined}>
        <b>{slot.time}</b>
        {landed.has(i)
          ? <><span><strong>{slot.name}</strong><small>{slot.what} · {slot.note || `with ${slot.with}`}</small></span><i className={p.from} data-from={slot.from}>{sourceName[slot.from]}</i></>
          : <span className={p.free}>Free</span>}
      </li>)}
    </ul>
    <div className={p.sources} role="group" aria-label="Where bookings come from">
      {sources.map(([id, name]) => <button key={id} type="button" data-from={id} data-lit={lit.has(id) || undefined} aria-pressed={pick === id} disabled={!full} onClick={() => setPick(now => (now === id ? null : id))}>{name}</button>)}
    </div>
  </div>;
}

const startTimes = [10, 11, 13, 15];
const mia = { from: 10, length: 2, station: 1 };
const across = hour => `${((hour - 10) / 7) * 100}%`;

// Edit booking, over the day's stations. Mia's session is moved to 1:00 pm (by itself, the first time), where
// Station 2 is taken: both bookings turn red and it can't be saved until it's on a free station or at another time.
function StationClash({ seen }) {
  const [from, setFrom] = useState(mia.from);
  const [station, setStation] = useState(mia.station);
  const [touched, setTouched] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!seen || touched) return undefined;
    const timer = setTimeout(() => setFrom(13), calm() ? 0 : 1300);
    return () => clearTimeout(timer);
  }, [seen, touched]);
  const hit = takenBy(station, from, from + mia.length);
  const changed = from !== mia.from || station !== mia.station;
  const pick = change => { setTouched(true); setSaved(false); change(); };
  const act = () => pick(() => { if (saved) { setFrom(13); setStation(mia.station); } else setSaved(true); });
  return <div className={p.piece} data-clash={hit ? 'yes' : 'no'}>
    <div className={p.top}><span><b>Edit booking</b><small>Mia Carter, 2 h with Alex Morgan</small></span></div>
    <div className={`${p.seg} ${p.four}`} role="group" aria-label="Start time">{startTimes.map(hour => <button key={hour} type="button" aria-label={clock(hour)} aria-pressed={from === hour} onClick={() => pick(() => setFrom(hour))}>{clock(hour).replace(/ .m/, '')}</button>)}</div>
    <div className={p.board} role="group" aria-label={`Station, ${day}`}>
      {stations.map((name, index) => {
        const taken = takenBy(index, from, from + mia.length);
        return <button key={name} type="button" className={p.lane} aria-pressed={station === index} disabled={Boolean(taken) && station !== index} aria-label={`${name}, ${taken ? 'taken' : 'free'}`} onClick={() => pick(() => setStation(index))}>
          <span><b>{name}</b><small>{taken ? 'taken' : station === index ? 'chosen' : 'free'}</small></span>
          <span className={p.track}>{sessions.filter(session => session.station === index).map(session => <i key={session.client + session.from} data-hit={(session === hit) || undefined} style={{ left: across(session.from), width: across(10 + session.to - session.from) }}>{session.client}</i>)}</span>
        </button>;
      })}
      <div className={p.mover} aria-hidden="true" style={{ '--lane': station }}><i key={hit ? hit.client : 'free'} data-hit={hit ? true : undefined} style={{ left: across(from), width: across(10 + mia.length) }}>Mia</i></div>
    </div>
    <p className={p.clashNote} role="status" data-bad={hit ? true : undefined}>{hit ? 'Taken at this time. Choose another station or time.' : 'Studio checks the artist and station before it saves.'}</p>
    <button type="button" className={p.main} data-done={saved || undefined} disabled={Boolean(hit) || !changed} onClick={act}>{saved ? <><Check/>Saved</> : 'Save changes'}</button>
  </div>;
}


// A signature drawn with a finger or the mouse, kept as SVG strokes. Left empty, Sign and send writes Mia's own.
const sampleSignature = 'M14 58 C 20 30, 30 16, 34 30 S 30 70, 44 60 S 60 26, 66 40 S 70 62, 82 52 C 92 44, 96 36, 104 44 S 112 62, 124 50 C 140 34, 150 40, 160 46 S 186 40, 210 36';
function SignaturePad({ strokes, onChange, locked, tap }) {
  const pad = useRef(null);
  const drawing = useRef(false);
  const at = e => { const r = pad.current.getBoundingClientRect(); return [Math.round(((e.clientX - r.left) / r.width) * 240), Math.round(((e.clientY - r.top) / r.height) * 80)]; };
  const down = e => { if (locked) return; drawing.current = true; e.currentTarget.setPointerCapture(e.pointerId); onChange([...strokes, `M${at(e).join(' ')}`]); };
  const move = e => { if (!drawing.current) return; const [x, y] = at(e); onChange(list => [...list.slice(0, -1), `${list[list.length - 1]} L${x} ${y}`]); };
  const up = () => { drawing.current = false; };
  return <div className={p.pad} data-locked={locked || undefined} data-tap={tap || undefined}>
    <svg ref={pad} viewBox="0 0 240 80" preserveAspectRatio="none" role="img" aria-label={strokes.length ? 'Mia’s signature' : 'Signature pad'} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      {strokes.map((d, i) => <path key={i} d={d} pathLength={d === sampleSignature ? 1 : undefined} data-sample={d === sampleSignature || undefined}/>)}
    </svg>
    {!strokes.length && <span className={p.padHint} aria-hidden="true">Sign here</span>}
    {strokes.length > 0 && !locked && <button type="button" className={p.clear} onClick={() => onChange([])}>Clear</button>}
  </div>;
}

// The consent form as Mia fills it in on her phone, with the studio's form: her date of birth (tap the year and she
// is 16, so a guardian has to consent too), a question with the answer the studio expects, a photo of her ID and
// her signature.
function ConsentFormView({ form, set, onSend, tap }) {
  const minor = form.year === 2010;
  return <div className={p.form}>
    <div className={p.formHead}><b>Consent form</b><small>Northside Tattoo</small></div>
    <div className={p.q}><span>Date of birth</span><button type="button" className={p.year} data-tap={tap === 'year' || undefined} onClick={() => set({ year: minor ? 2000 : 2010 })} aria-label={`Date of birth 12 March ${form.year}. Change the year`}>12 Mar <u>{form.year}</u></button></div>
    {minor && <div className={p.guardian}><b>Parent / Guardian Consent Required</b><span>Mia is under 18. Jane Carter (Parent) adds her details and signs too.</span></div>}
    <div className={p.q}><span>Do you have a heart condition?</span><div className={p.yn} role="group" aria-label="Heart condition">{['Yes', 'No'].map(a => <button key={a} type="button" aria-pressed={form.heart === a} data-tap={(tap === 'heart' && a === 'Yes') || undefined} onClick={() => set({ heart: a })}>{a}</button>)}</div></div>
    <button type="button" className={p.idPhoto} data-done={form.id || undefined} data-tap={tap === 'id' || undefined} onClick={() => set({ id: !form.id })}>
      {form.id ? <><i className={p.idCard} aria-hidden="true"/><span><b>Driver’s licence</b><small>Only the studio can see it</small></span><Check/></> : <span><b>Photo ID</b><small>Take or choose a photo of your ID</small></span>}
    </button>
    <SignaturePad tap={tap === 'sign'} strokes={form.sign} onChange={sign => set(now => ({ sign: typeof sign === 'function' ? sign(now.sign) : sign }))}/>
    <button type="button" className={p.main} data-tap={tap === 'send' || undefined} onClick={onSend}>Sign and send</button>
  </div>;
}

// What the studio sees once she has signed: the form on her record, with anything to check before the session.
function ConsentTab({ form, signed, onOpen }) {
  const [pdf, setPdf] = useState(false);
  if (!signed) return <div className={p.consentPane}>
    <ul className={p.card}><Row title="No form signed yet" text="Send Mia the link to sign before the session."/></ul>
    <button type="button" className={p.main} onClick={onOpen}>Send consent link</button>
  </div>;
  const checks = [form.heart === 'Yes' && <span key="heart">Heart condition? <strong>Yes</strong> (expected No)</span>, form.year === 2010 && <span key="minor"><strong>Under 18</strong>. Jane Carter (Parent) signed too</span>, !form.id && <span key="id"><strong>No photo ID</strong> on the form</span>].filter(Boolean);
  return <div className={p.consentPane}>
    {checks.length ? <div className={p.flag} role="status"><b>{checks.length === 1 ? '1 thing' : `${checks.length} things`} to check before the session</b>{checks}</div>
      : <div className={`${p.flag} ${p.ok}`} role="status"><b>Nothing to check</b><span>Every answer is the one you expect.</span></div>}
    <ul className={p.card}>
      <Row fresh title="Tattoo Consent" text="Signed just now">
        <button type="button" className={p.pay} data-done={pdf || undefined} onClick={() => setPdf(true)}>{pdf ? <><Check/>PDF</> : 'Download PDF'}</button>
      </Row>
      <Row title="Signature and ID" text={form.id ? 'Driver’s licence added' : 'No photo ID'}>
        {form.id && <i className={p.idCard} aria-hidden="true"/>}
        <svg className={p.sigThumb} viewBox="0 0 240 80" preserveAspectRatio="none" aria-label="Mia’s signature" role="img">{form.sign.map((d, i) => <path key={i} d={d}/>)}</svg>
      </Row>
    </ul>
  </div>;
}

const recordTabs = ['Bookings', 'Consent', 'Notes'];
const recordRows = {
  Bookings: [['Alex Morgan', 'Tattoo, 19 Dec 2026', 'blue', 'Confirmed'], ['Riley Chen', 'Tattoo, 14 Nov 2026', 'green', 'Completed'], ['Alex Morgan', 'Consultation, 2 Sep', 'green', 'Completed']],
};

// Clients and consent: Mia's consent form on her phone, and her record in Studio. Sign and send turns the form into
// the Consent tab of her record, flagged with whatever the studio should check first. Once the panel is in view it
// plays itself (each control pulses as it's "tapped"): she's 16, answers Yes, adds her ID, signs and sends, and it
// flips to Studio. Touching it stops the autoplay and hands it over.
const autoplay = [[800, 'year', { year: 2010 }], [2100, 'heart', { heart: 'Yes' }], [3300, 'id', { id: true }], [4400, 'sign', { sign: [sampleSignature] }], [6000, 'send']];
function ClientConsent({ seen }) {
  const [view, setView] = useState('form'); // form, record
  const [tab, setTab] = useState('Consent');
  const [signed, setSigned] = useState(false);
  const [form, setForm] = useState({ year: 2000, heart: 'No', id: false, sign: [] });
  const set = change => { setSigned(false); setForm(now => ({ ...now, ...(typeof change === 'function' ? change(now) : change) })); };
  const [notes, setNotes] = useState(['Prefers morning sessions']);
  const send = () => {
    setForm(now => (now.sign.length ? now : { ...now, sign: [sampleSignature] }));
    setSigned(true);
    setTimeout(() => { setTab('Consent'); setView('record'); }, calm() ? 0 : 900);
  };
  const [tap, setTap] = useState(null);
  const auto = useRef([]);
  const stopAuto = useCallback(() => { auto.current.forEach(clearTimeout); auto.current = []; setTap(null); }, []);
  useEffect(() => {
    if (!seen) return undefined;
    setView('form'); setSigned(false); setTab('Consent'); setForm({ year: 2000, heart: 'No', id: false, sign: [] });
    const later = (ms, fn) => auto.current.push(setTimeout(fn, ms));
    autoplay.forEach(([ms, step, change]) => {
      later(ms - 280, () => setTap(step));
      later(ms, () => (change ? setForm(now => ({ ...now, ...change })) : send()));
    });
    later(autoplay[autoplay.length - 1][0] + 400, () => setTap(null));
    return stopAuto;
  // send only reads setters
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen, stopAuto]);
  const minor = form.year === 2010;
  return <div className={p.piece} data-paper data-consent onPointerDownCapture={stopAuto} onKeyDownCapture={stopAuto}>
    <div className={`${p.seg} ${p.views}`} role="group" aria-label="Show">{[['form', 'Mia’s phone'], ['record', 'Studio']].map(([id, name]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}>{name}</button>)}</div>
    {view === 'form' ? <ConsentFormView form={form} set={set} onSend={send} tap={tap}/> : <div className={p.record} key="record">
      <div className={p.person} aria-live="polite">
        <span className={p.face} aria-hidden="true">M</span>
        <span><b>Mia Carter</b><small>0412 345 678</small></span>
        {signed ? <Chip tone="green">Consented</Chip> : <Chip tone="red">Not consented</Chip>}
      </div>
      <dl className={p.facts}><div data-minor={minor || undefined}><dd>{minor ? 16 : 26}</dd><dt>{minor ? 'Under 18' : 'Age'}</dt></div><div><dd>3</dd><dt>Sessions</dt></div><div><dd>14 Nov</dd><dt>Last booked</dt></div></dl>
      <div className={p.tabs} role="group" aria-label="Mia’s record">{recordTabs.map(name => <button key={name} type="button" aria-pressed={tab === name} onClick={() => setTab(name)}>{name}</button>)}</div>
      <div className={p.panel} key={tab}>
        {tab === 'Consent' && <ConsentTab form={form} signed={signed} onOpen={() => setView('form')}/>}
        {recordRows[tab] && <ul className={p.card}>{recordRows[tab].map(([title, text, tone, label]) => <Row key={text} title={title} text={text}>{tone && <Chip tone={tone}>{label}</Chip>}</Row>)}</ul>}
        {tab === 'Notes' && <><ul className={p.card}>{notes.map((note, index) => <Row key={note} fresh={index > 0} title={note} text={index ? 'Just now' : '14 Nov 2026'}/>)}</ul><button type="button" className={p.main} data-done={notes.length > 1 || undefined} onClick={() => setNotes(list => (list.length > 1 ? list.slice(0, 1) : [...list, 'Bring numbing cream']))}>{notes.length > 1 ? <><Check/>Added</> : 'Add note'}</button></>}
      </div>
    </div>}
  </div>;
}

// A number that runs from where it was to `value`.
function Total({ value }) {
  const [shown, setShown] = useState(value);
  const current = useRef(value);
  useEffect(() => {
    if (calm()) { current.current = value; setShown(value); return undefined; }
    const from = current.current;
    const begin = performance.now();
    let frame = 0;
    const tick = now => {
      const k = Math.min(1, (now - begin) / 600);
      current.current = from + (value - from) * (1 - (1 - k) ** 3);
      setShown(k < 1 ? Math.round(current.current) : value);
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return dollars(shown);
}

// The money, kept by itself: this Saturday's deposits tick from Waiting to Paid as they come in by card, then each
// artist's sales bar grows to what they've done and their payout is worked out from their split. Pay one out and
// it comes off the total.
const deposits = [['Mia Carter', 'Sat 10:00', 100], ['Jess Walker', 'Sat 2:00', 50], ['Riley Park', 'Sat 3:30', 150]];
const payouts = [['Alex Morgan', '60% split', 6, 1200, 1], ['Taylor Reid', '55% split', 4, 900, 0.72], ['Jamie Lee', '50% split', 3, 600, 0.48]];
function MoneyDesk({ seen }) {
  const [paid, setPaid] = useState(deposits.length); // the server shows the finished week
  const [grown, setGrown] = useState(true);
  const [paidOut, setPaidOut] = useState([]);
  useEffect(() => {
    if (!seen) return undefined;
    setPaid(1); setGrown(false); setPaidOut([]);
    if (calm()) { setPaid(deposits.length); setGrown(true); return undefined; }
    const timers = [setTimeout(() => setPaid(2), 1100), setTimeout(() => setPaid(3), 2400), setTimeout(() => setGrown(true), 3000)];
    return () => timers.forEach(clearTimeout);
  }, [seen]);
  const waiting = deposits.length - paid;
  const owing = payouts.reduce((sum, row, i) => sum + (paidOut.includes(i) ? 0 : row[3]), 0);
  return <div className={p.piece} data-money>
    <div className={p.top} aria-live="polite"><span><b>Deposits</b><small>This Saturday</small></span>{waiting ? <Chip key="wait" tone="amber">{waiting} waiting</Chip> : <Chip key="in" tone="green">All deposits in</Chip>}</div>
    <ul className={p.card}>{deposits.map(([name, when, amount], i) => <Row key={name} title={name} text={`${when} · ${dollars(amount)} deposit`}>
      {i < paid ? <Chip key="paid" tone="green">Paid · card</Chip> : <Chip key="waiting" tone="amber">Waiting</Chip>}
    </Row>)}</ul>
    <div className={p.top}><span><b>Artist payouts</b><small>By each artist’s split</small></span><b className={p.owing}><Total value={owing}/></b></div>
    <ul className={p.card} data-grown={grown || undefined}>{payouts.map(([name, split, sessions, amount, share], i) => <li key={name} className={p.row}>
      <span><b>{name}</b><small>{sessions} sessions · {split}</small><i className={p.bar} style={{ '--share': share, '--i': i }} aria-hidden="true"/></span>
      {paidOut.includes(i) ? <Chip tone="green">Paid</Chip> : <button type="button" className={p.pay} aria-label={`Pay out ${dollars(amount)} to ${name}`} onClick={() => setPaidOut(list => [...list, i])}>Pay {dollars(amount).replace('.00', '')}</button>}
    </li>)}</ul>
  </div>;
}

// One email to many clients: pick an example and who gets it, then send. The same email shows each client's own
// name in turn, which is the point of it.
function EmailClients({ seen }) {
  const [pick, setPick] = useState(0);
  const [group, setGroup] = useState(0);
  const [turn, setTurn] = useState(0);
  const [sent, setSent] = useState(null); // how many have gone, once sending
  const total = groups[group][1];
  useEffect(() => {
    if (!seen || sent !== null || calm()) return undefined;
    const timer = setInterval(() => setTurn(count => count + 1), 1700);
    return () => clearInterval(timer);
  }, [seen, sent]);
  useEffect(() => {
    if (sent === null || sent >= total) return undefined;
    if (calm()) { setSent(total); return undefined; }
    const timer = setTimeout(() => setSent(count => Math.min(total, count + Math.ceil(total / 26))), 70);
    return () => clearTimeout(timer);
  }, [sent, total]);
  const name = firstNames[turn % firstNames.length];
  const mail = campaigns[pick];
  if (sent !== null) {
    const done = sent >= total;
    return <div className={p.piece} data-paper>
      <div className={p.top} aria-live="polite"><span><b>{mail.name}</b><small>{groups[group][0]}</small></span>{done ? <Chip tone="green">Sent</Chip> : <span className={p.chip} data-tone="blue">Sending</span>}</div>
      <div><p className={p.total}>{sent}</p><small>{done ? 'clients emailed' : `${total - sent} left`}</small></div>
      <ul className={p.card}>{recipients.slice(0, 3).map((client, index) => <Row key={client} title={client} text={mail.subject(client.split(' ')[0])}>{sent > (index + 1) * (total / 5) ? <Chip tone="green">Sent</Chip> : <span className={p.wait}>Waiting</span>}</Row>)}</ul>
      <button type="button" className={p.main} data-done={done || undefined} disabled={!done} onClick={() => setSent(null)}>{done ? <><Check/>Write another</> : 'Sending'}</button>
    </div>;
  }
  return <div className={p.piece} data-paper>
    <div className={p.picks} role="group" aria-label="Example emails">{campaigns.map((item, index) => <button key={item.name} type="button" aria-pressed={pick === index} onClick={() => setPick(index)}>{item.name}</button>)}</div>
    <div className={p.mail} key={pick}>
      <small>From {studioName}</small>
      <p className={p.subject}>{mail.subject(name)}</p>
      <p>Hi <span className={p.name} key={name}>{name}</span>,</p>
      <p>{mail.body}</p>
    </div>
    <div className={`${p.seg} ${p.three}`} role="group" aria-label="Who gets it">{groups.map(([label, count], index) => <button key={label} type="button" aria-pressed={group === index} onClick={() => setGroup(index)}><b>{count}</b>{label}</button>)}</div>
    <button type="button" className={p.main} onClick={() => setSent(0)}>Send to {total} clients</button>
  </div>;
}

// Both ways: Alex books Sam from their own phone and it lands in Studio; the front desk books Riley in Studio and it
// lands on Alex's phone; Alex turns off Saturdays and Studio's "who's in" follows. A dot runs between the two to show
// which way each one went. The switch stays live afterwards. The server shows how it ends.
function BothWays({ seen }) {
  const [step, setStep] = useState(4); // 1 Sam on Alex's phone, 2 Sam in Studio, 3 Riley in Studio, 4 Riley on the phone
  const [off, setOff] = useState(true); // Alex off Saturdays, on the phone
  const [studioOff, setStudioOff] = useState(true); // ...and in Studio, a moment later
  const [sync, setSync] = useState({ dir: null, n: 0 });
  const [tap, setTap] = useState(false);
  const send = dir => setSync(now => ({ dir, n: now.n + 1 }));
  useEffect(() => {
    if (!seen) return undefined;
    if (calm()) { setStep(4); setOff(true); setStudioOff(true); return undefined; }
    setStep(0); setOff(false); setStudioOff(false); setSync({ dir: null, n: 0 });
    const timers = [
      setTimeout(() => { setStep(1); send('down'); }, 700),
      setTimeout(() => setStep(2), 1500),
      setTimeout(() => { setStep(3); send('up'); }, 3000),
      setTimeout(() => setStep(4), 3800),
      setTimeout(() => { setTap(true); setOff(true); send('down'); }, 5300),
      setTimeout(() => setTap(false), 5900),
    ];
    return () => timers.forEach(clearTimeout);
  }, [seen]);
  useEffect(() => {
    if (off === studioOff) return undefined;
    if (calm()) { setStudioOff(off); return undefined; }
    const timer = setTimeout(() => setStudioOff(off), 750);
    return () => clearTimeout(timer);
  }, [off, studioOff]);
  const flip = () => { setOff(now => !now); send('down'); };
  return <div className={p.piece} data-both>
    <div className={p.pane} data-app>
      <header><span><small>Alex’s phone · Vanta Artist</small><b>Tuesday 8 Dec</b></span></header>
      <ul className={p.slots} aria-live="polite">
        {step >= 1 && <li key="sam" data-fresh={step === 1 || undefined}><b>11:00</b><span><strong>Sam Lee</strong><small>Half sleeve · added by Alex</small></span></li>}
        {step >= 4 && <li key="riley" data-fresh><b>3:00</b><span><strong>Riley Park</strong><small>Back piece</small></span><i className={p.from} data-from="studio">From the studio</i></li>}
        {step < 1 && <li key="none" className={p.none}>Nothing booked yet</li>}
      </ul>
      <button type="button" role="switch" aria-checked={!off} className={p.toggle} data-tap={tap || undefined} onClick={flip}><span>Working Saturdays</span><i aria-hidden="true" /></button>
    </div>
    <div className={p.sync} aria-hidden="true">{sync.dir && <span key={sync.n} data-dir={sync.dir}><i />{sync.dir === 'up' ? 'Studio to Alex’s app' : 'Alex’s app to Studio'}</span>}</div>
    <div className={p.pane}>
      <header><span><small>Vanta Studio · Schedule</small><b>Tuesday 8 Dec</b></span></header>
      <ul className={p.slots} aria-live="polite">
        {step >= 2 && <li key="sam" data-fresh={step === 2 || undefined}><b>11:00</b><span><strong>Sam Lee</strong><small>with Alex</small></span><i className={p.from} data-from="app">Artist app</i></li>}
        <li key="noah"><b>12:00</b><span><strong>Noah Kim</strong><small>with Taylor</small></span><i className={p.from} data-from="studio">Studio</i></li>
        {step >= 3 && <li key="riley" data-fresh={step === 3 || undefined}><b>3:00</b><span><strong>Riley Park</strong><small>with Alex, from the desk</small></span><i className={p.from} data-from="studio">Studio</i></li>}
      </ul>
      <div className={p.week} aria-live="polite"><span><small>Who’s in Saturday</small><b>{studioOff ? 'Taylor' : 'Alex and Taylor'}</b></span>{studioOff && <Chip tone="amber">Alex off</Chip>}</div>
    </div>
  </div>;
}

// What each piece says above it, and the piece itself.
const sections = {
  bookings: { lead: 'Studio bookings, walk-ins and your artists’ own bookings, all on one day.', Piece: OneSchedule },
  stations: { lead: 'Move Mia to 1:00 and someone’s already on Station 2. Studio won’t save it there.', Piece: StationClash },
  clients: { lead: 'Mia fills in your form on her phone, and Studio flags what to check.', Piece: ClientConsent, paper: true },
  email: { lead: 'One email to every client who’s agreed to hear from you. Each one gets their own name.', Piece: EmailClients, paper: true },
  money: { lead: 'Deposits tick off as they come in, and every artist’s payout adds up by itself.', Piece: MoneyDesk },
  team: { lead: 'Booked on Alex’s phone or at the desk, it shows in both.', Piece: BothWays },
};

export default function StudioPhone({ id, pain, shift }) {
  const { lead, Piece, paper } = sections[id];
  const { phase, seen, played, play, onVisible } = shift;
  const stage = useRef(null);
  useEffect(() => {
    if (!('IntersectionObserver' in window)) { onVisible(); return undefined; }
    // Started once it reaches the middle third of the screen, however tall it is (sideways phones included).
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { onVisible(); observer.disconnect(); } }, { rootMargin: '-33% 0px -33% 0px' });
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, [onVisible]);
  // Before Vanta plays over the panel first (Scraps); the piece fades in once it has all gone into Vanta.
  return <div className={p.phone}>
    <div className={p.leadRow}>
      <p className={p.lead}>{lead}</p>
      <button type="button" className={p.replay} onClick={play} hidden={!played || phase !== 'after'}>↺ Replay</button>
    </div>
    <div ref={stage} className={p.stage} data-paper={paper || undefined} data-seen={seen || undefined}>
      <Scraps id={id} phase={phase} paper={paper} pain={pain}/>
      <div className={p.reveal} data-phase={phase} inert={phase === 'after' ? undefined : true}><Piece seen={seen}/></div>
    </div>
  </div>;
}
