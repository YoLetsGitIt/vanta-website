'use client';

import { useState, useEffect, useRef } from 'react';
import { websiteAuth, createAccountAndSignIn } from '../../../lib/website-auth';
import SocialSignIn from '../../../components/SocialSignIn';
import { bookingReceipt, hasPayableDeposit } from '../../../lib/booking-state.mjs';
import DepositBreakdown from '../../../components/DepositBreakdown';
import { depositCharge, money } from '../../../lib/booking-fee.mjs';
import ManualDepositDetails, { hasManualDeposit } from '../../../components/ManualDepositDetails';
import BrandLoader from '../../../components/BrandLoader';
import { validEmail, EMAIL_ERROR } from '../../../lib/email.mjs';
import { dateLocale, msg, tr, zoneLabel } from '../../../lib/i18n.mjs';
import { trParts, useLang } from '../../../lib/useLang';
import AppShell from '../../../components/AppShell';
import { formatLength } from '../../../lib/booking-instant.mjs';
import { setPageCurrency } from '../../../lib/money.mjs';
import { problem } from '../../../lib/net-error.mjs';

const BACKEND_URL = 'https://inkspire-backend-xa2a.onrender.com';

const supabase = websiteAuth();

// Tattoo or piercing; old size values (small, large, …) are retired and read as a tattoo.
const sessionLabel = type => (type === 'piercing' ? tr('Piercing') : tr('Tattoo'));
const DAY_NAMES = [msg('Sun'), msg('Mon'), msg('Tue'), msg('Wed'), msg('Thu'), msg('Fri'), msg('Sat')];

function dateKey(date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function calendarDate(key) {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function todayInZone(timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const part = type => parts.find(value => value.type === type).value;
  return calendarDate(`${part('year')}-${part('month')}-${part('day')}`);
}

function fmtDateTime(iso, timeZone) {
  if (!iso) return '';
  const d = new Date(iso);
  const when = d.toLocaleString(dateLocale(), { dateStyle: 'long', timeStyle: 'short', ...(timeZone ? { timeZone } : {}) });
  // A client whose phone is in another time zone is told which clock the time is on.
  const viewerZone = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '';
  return timeZone && viewerZone && timeZone !== viewerZone ? tr('{when} ({zone})', { when, zone: zoneLabel(timeZone) }) : when;
}

// Lengths read like the booking form: "2 hours 30 min".
const fmtDuration = minutes => (minutes ? formatLength(minutes) : '');

// ─── Main component ───────────────────────────────────────────────────────────

export default function BookingSelectionClient() {
  useLang();
  // gh-pages only serves booking/_.html so Next.js params are always '_'.
  // Read the real token directly from the browser URL on mount.
  const [token, setToken] = useState(null);
  useEffect(() => {
    const qs = new URLSearchParams(window.location.search).get('token');
    const seg = window.location.pathname.split('/').filter(Boolean).pop();
    setToken((qs && qs !== '_') ? qs : (seg && seg !== '_' ? seg : '_'));
  }, []);

  const [view, setView] = useState('loading'); // loading|invalid|expired|auth|select|success|already-done|pay-deposit
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [expiredMessage, setExpiredMessage] = useState('');
  const [ctx, setCtx] = useState(null);        // SelectionContext from backend
  const [session, setSession] = useState(null);
  const [authMode, setAuthMode] = useState('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authConsent, setAuthConsent] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Selection state
  const [step, setStep] = useState(0); // 0=artist 1=time 2=review
  // After Continue or Back, focus moves to the new step's heading so screen readers announce it.
  const focusedStep = useRef(step);
  useEffect(() => {
    if (focusedStep.current === step) return undefined;
    focusedStep.current = step;
    const frame = requestAnimationFrame(() => {
      const heading = document.querySelector('.bk-screen h2');
      if (!heading) return;
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [step]);
  const [selectedArtist, setSelectedArtist] = useState(null);
  const [calMonth, setCalMonth] = useState(() => {
    const d = new Date(); d.setDate(1); return d;
  });
  const [selectedDate, setSelectedDate] = useState(null);
  const [monthAvailability, setMonthAvailability] = useState(null);
  const [slotsError, setSlotsError] = useState('');
  const [retrySlots, setRetrySlots] = useState(0);
  const [showAllTimes, setShowAllTimes] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState('');
  const [availabilityNotice, setAvailabilityNotice] = useState('');
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [payingDeposit, setPayingDeposit] = useState(false);
  const [payDepositError, setPayDepositError] = useState('');
  const [sendingDeposit, setSendingDeposit] = useState('');

  // PayID / bank transfer: the client tells the studio they've paid, which confirms the
  // booking. The studio then checks the money arrived.
  async function markDepositSent(method) {
    if (sendingDeposit) return;
    setSendingDeposit(method);
    setPayDepositError('');
    try {
      const res = await fetch(`${BACKEND_URL}/booking/${token}/deposit-sent`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ method }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || tr('Could not save this. Please try again.'));
      setLoadAttempt(value => value + 1);
    } catch (error) {
      setPayDepositError(error.message);
    } finally {
      setSendingDeposit('');
    }
  }

  function DepositSentButtons({ options }) {
    const manual = options?.manual;
    if (!manual) return null;
    const hasBank = manual.bank_account_name && manual.bank_bsb && manual.bank_account_number;
    const choices = [manual.payid && ['payid', tr('I’ve paid by PayID')], hasBank && ['bank_transfer', tr('I’ve paid by bank transfer')]].filter(Boolean);
    return (
      <div style={{ display: 'grid', gap: 10, marginTop: 20 }}>
        {choices.map(([method, label]) => (
          <button key={method} style={{ ...s.btn, ...(sendingDeposit ? s.btnDisabled : {}) }} disabled={Boolean(sendingDeposit)} onClick={() => markDepositSent(method)}>
            {sendingDeposit === method ? <span className="bk-busy"><span className="bk-spinner" aria-hidden="true" />{tr('Booking your time…')}</span> : label}
          </button>
        ))}
        <p style={{ ...s.muted, margin: 0, fontSize: 13 }}>{tr('Tap this once you’ve sent the money. Your booking is confirmed and the studio checks it’s arrived.')}</p>
      </div>
    );
  }
  const pendingAuthViewRef = useRef('select');

  // ── Load context ─────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!token || token === '_') return;
    setView('loading');
    async function load() {
      try {
        const res = await fetch(`${BACKEND_URL}/booking/${token}`);
        if (res.status === 404) { setView('invalid'); return; }
        if (res.status === 410) {
          const data = await res.json().catch(() => ({}));
          setExpiredMessage(data.error || '');
          setView('expired');
          return;
        }
        if (!res.ok) throw new Error(tr('Unable to load booking'));
        const data = await res.json();
        setPageCurrency(data?.studio?.currency || data?.booking?.currency);
        setCtx(data);
        if (data.studio?.timezone) {
          const studioMonth = todayInZone(data.studio.timezone);
          studioMonth.setDate(1);
          setCalMonth(studioMonth);
        }

        // Artist-created appointments are confirmed independently of their deposit.
        const depositPayable = hasPayableDeposit(data.booking);
        if (depositPayable && new URLSearchParams(window.location.search).get('deposit') === 'paid') {
          setView('payment-processing');
          return;
        }
        if (depositPayable && data.booking.chosen_time) {
          const { data: { session } } = await supabase.auth.getSession();
          if (session) { setSession(session); setView('pay-deposit'); }
          else if (data.booking.guest_allowed) setView('pay-deposit');
          else { pendingAuthViewRef.current = 'pay-deposit'; setView('auth'); }
          return;
        }

        // A redirect parameter is not proof of payment. Use the persisted booking state.
        if (['confirmed', 'completed', 'requires_confirmation'].includes(data.booking.status)) {
          setView('verified-result');
          return;
        }

        if (new URLSearchParams(window.location.search).get('deposit') === 'paid' && data.booking.status === 'awaiting_payment') {
          setView('payment-processing');
          return;
        }

        // Time already chosen + deposit outstanding — show pay button.
        if (data.booking.status === 'awaiting_payment' && data.booking.chosen_time) {
          const { data: { session } } = await supabase.auth.getSession();
          if (session) { setSession(session); setView('pay-deposit'); }
          else if (data.booking.guest_allowed) setView('pay-deposit');
          else { pendingAuthViewRef.current = 'pay-deposit'; setView('auth'); }
          return;
        }

        if (data.booking.status !== 'pending' && data.booking.status !== 'awaiting_payment') {
          setView('already-done');
          return;
        }

        // If the booking already has an artist assigned, pre-select them and
        // skip straight to the date & time step.
        if (data.booking.artist_id && data.artists?.length) {
          const pre = data.artists.find(a => a.id === data.booking.artist_id);
          if (pre) {
            setSelectedArtist(pre);
            setStep(1);
          }
        }

        const { data: { session } } = await supabase.auth.getSession();
        if (session) { setSession(session); setView('select'); }
        // Guest bookings continue with the emailed link alone; no account needed.
        else if (data.booking.guest_allowed) setView('select');
        else { setView('auth'); }
      } catch { setView('load-error'); }
    }
    load();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, sess) => {
      if (!sess) return;
      // Covers email-confirmation redirects and any other path that establishes
      // a session outside handleAuth (which already calls this itself).
      if (event === 'SIGNED_IN') createProfile(sess, '');
      setSession(sess);
      setView(v => v === 'auth' || v === 'loading' ? pendingAuthViewRef.current : v);
    });
    return () => subscription.unsubscribe();
  }, [token, loadAttempt]);

  const monthKey = dateKey(new Date(calMonth.getFullYear(), calMonth.getMonth(), 1));
  const requestKey = `${token}:${selectedArtist?.id}:${monthKey}`;
  const availability = monthAvailability?.key === requestKey ? monthAvailability.data : null;
  const studioTimezone = availability?.timezone || ctx?.studio?.timezone || 'UTC';
  // Studio deposit still owed: pay on the confirm step; the time is booked once paid.
  const payFirst = Boolean(ctx?.booking?.deposit_required && ctx.booking.deposit_options && !ctx.booking.deposit_paid_at && !ctx.booking.deposit_confirmed_at && Number(ctx.booking.deposit_amount) > 0);
  const schedulingMode = availability?.mode || 'all';
  const minimizesGaps = ['minimize_gaps', 'combined', 'quieter_months_gaps', 'quieter_days_gaps'].includes(schedulingMode);
  const selectedDay = availability?.days?.find(day => day.date === (selectedDate && dateKey(selectedDate)));
  const allSlotDetails = selectedDay?.slot_details || [];
  const recommendedTimes = selectedDay?.recommended_slots || [];
  const visibleSlotDetails = !minimizesGaps || showAllTimes
    ? allSlotDetails
    : allSlotDetails.filter(slot => recommendedTimes.includes(slot.time));
  const availableSlots = visibleSlotDetails.map(slot => new Date(slot.starts_at));
  const filteredPeriods = availability ? availability.filtered_periods === true : ['quieter_days', 'combined', 'quieter_months', 'quieter_days_only', 'quieter_months_gaps', 'quieter_days_gaps'].includes(ctx?.studio?.scheduling_mode);
  const availableMonths = availability?.months || [];
  const periodDates = (availability?.days || []).filter(day => day.date.startsWith(selectedPeriod) && day.slots.length > 0);

  // Quiet periods share one signed 90-day snapshot; other modes load by month.
  useEffect(() => {
    if (!selectedArtist || !token) return;
    const controller = new AbortController();
    setSlotsLoading(true);
    setSlotsError('');
    setSelectedSlot(null);
    setShowAllTimes(false);
    setMonthAvailability(null);
    const days = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 0).getDate();
    const params = new URLSearchParams({ date: monthKey, artist_id: selectedArtist.id, days: String(days), view: 'periods' });
    fetch(`${BACKEND_URL}/booking/${token}/slots?${params}`, { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || tr('Availability could not be checked. Please try again.'));
        if (!Array.isArray(data.days)) throw new Error(tr('Availability is being updated. Please try again shortly.'));
        return data;
      })
      .then(data => {
        if (!controller.signal.aborted) {
          setMonthAvailability({ key: requestKey, data });
          setSelectedDate(null);
          setSelectedPeriod(data.months?.[0] || '');
        }
      })
      .catch(error => {
        if (!controller.signal.aborted) setSlotsError(error.message || tr('Availability could not be checked. Please try again.'));
      })
      .finally(() => { if (!controller.signal.aborted) setSlotsLoading(false); });
    return () => controller.abort();
  }, [token, selectedArtist?.id, monthKey, requestKey, retrySlots]);

  function chooseDate(date) {
    setSelectedDate(date);
    setSelectedSlot(null);
    setShowAllTimes(false);
  }

  // ── Auth ──────────────────────────────────────────────────────────────────────

  async function createProfile(sess, name) {
    try {
      await fetch(`${BACKEND_URL}/auth/users/me`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.access_token}` },
        body: JSON.stringify({ name: name || 'User', accountType: 'user', termsAcceptedVersion: '1.0' }),
      });
    } catch {}
  }

  async function handleAuth(e) {
    e.preventDefault();
    setAuthError('');
    if (!validEmail(authEmail)) { setAuthError(tr(EMAIL_ERROR)); return; }
    if (authMode === 'signup' && !authConsent) { setAuthError(tr('Please agree to the terms.')); return; }
    setAuthLoading(true);
    try {
      if (authMode === 'login') {
        const { data, error } = await supabase.auth.signInWithPassword({ email: authEmail.trim(), password: authPassword });
        if (error) throw error;
        // Idempotent on the backend (returns the existing profile if one's already
        // there) -- covers a returning client whose profile never got created,
        // e.g. because the signup-time call below failed silently.
        await createProfile(data.session, '');
        setSession(data.session);
        setView(pendingAuthViewRef.current);
      } else {
        let created;
        try {
          created = await createAccountAndSignIn({ email: authEmail.trim(), password: authPassword, name: authName });
        } catch (err) {
          if (err.code === 'exists') setAuthMode('login');
          throw err;
        }
        await createProfile(created, authName);
        setSession(created);
        setView(pendingAuthViewRef.current);
      }
    } catch (err) { setAuthError(problem(err, tr('Something went wrong'))); }
    finally { setAuthLoading(false); }
  }

  // ── Submit selection ──────────────────────────────────────────────────────────

  // payment: how a studio deposit is paid ('card' | 'payid' | 'bank_transfer'). With a
  // deposit owed, nothing is saved until the client pays on this step.
  async function handleSubmit(payment = '') {
    if ((!session && !ctx?.booking?.guest_allowed) || !selectedArtist || !selectedSlot) return;
    setSubmitting(payment || true);
    setSubmitError('');
    try {
      const res = await fetch(`${BACKEND_URL}/booking/${token}/select`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(session ? { Authorization: `Bearer ${session.access_token}` } : {}) },
        body: JSON.stringify({ artist_id: selectedArtist.id, chosen_time: selectedSlot.toISOString(), offer: availability?.offer || undefined, ...(payment ? { payment } : {}) }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        if (res.status === 409) {
          setAvailabilityNotice(err.error || tr('Availability changed. Please choose again.'));
          setStep(1);
          setSelectedSlot(null);
          setRetrySlots(value => value + 1);
          return;
        }
        throw new Error(err.error || tr('Request failed ({status})', { status: res.status }));
      }
      const result = await res.json().catch(() => ({}));
      if (result.checkout_url) {
        window.location.href = result.checkout_url;
        return;
      }
      setLoadAttempt(value => value + 1);
    } catch (err) {
      setSubmitError(problem(err, tr('Something went wrong')));
    } finally {
      setSubmitting(false);
    }
  }

  // ── Pay deposit (for awaiting_payment bookings with a chosen time) ────────────

  async function payDeposit() {
    if (!session && !ctx?.booking?.guest_allowed) return;
    setPayingDeposit(true);
    setPayDepositError('');
    try {
      const res = await fetch(`${BACKEND_URL}/booking/${token}/checkout`, {
        method: 'POST',
        headers: session ? { Authorization: `Bearer ${session.access_token}` } : {},
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || tr('Request failed ({status})', { status: res.status }));
      }
      const result = await res.json().catch(() => ({}));
      if (result.checkout_url) {
        window.location.href = result.checkout_url;
        return;
      }
      throw new Error(tr('No checkout URL received.'));
    } catch (err) {
      setPayDepositError(problem(err, tr('Something went wrong')));
      setPayingDeposit(false);
    }
  }

  // ── Calendar helpers ──────────────────────────────────────────────────────────

  function calendarDays() {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstDow = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const days = [];
    for (let i = 0; i < firstDow; i++) days.push(null);
    for (let d = 1; d <= daysInMonth; d++) days.push(new Date(year, month, d));
    return days;
  }

  const today = todayInZone(studioTimezone);

  // ── Render ────────────────────────────────────────────────────────────────────

  if (view === 'loading') {
    return <BrandLoader />;
  }

  if (view === 'load-error') {
    return <Shell studio={ctx?.studio} screenKey="load-error"><h1 style={s.heading}>{tr('Unable to load your booking')}</h1><p style={s.muted}>{tr('Please check your connection and try again.')}</p><button style={s.btnPrimary} onClick={() => setLoadAttempt(value => value + 1)}>{tr('Try again')}</button></Shell>;
  }

  if (view === 'verified-result' || view === 'payment-processing') {
    const receipt = view === 'payment-processing' ? { title: tr('Checking your payment'), message: tr('If you just paid, check again in a moment.') } : bookingReceipt(ctx.booking);
    const claim = ctx.booking.deposit_claim;
    const owesManualDeposit = view === 'verified-result' && !claim && ctx.booking.deposit_required && !ctx.booking.deposit_paid_at && !ctx.booking.deposit_confirmed_at && hasManualDeposit(ctx.booking.deposit_options);
    const shown = claim && !ctx.booking.deposit_confirmed_at
      ? { title: tr('Booking confirmed'), message: claim.method === 'payid'
        ? tr('Thanks — you told the studio you paid the {amount} deposit by PayID. They’ll check it’s arrived.', { amount: money(ctx.booking.deposit_amount) })
        : tr('Thanks — you told the studio you paid the {amount} deposit by bank transfer. They’ll check it’s arrived.', { amount: money(ctx.booking.deposit_amount) }) }
      : receipt;
    return <Shell studio={ctx?.studio}><h1 style={s.heading}>{shown.title}</h1><p style={s.muted}>{shown.message}</p>{owesManualDeposit && <><p style={{ ...s.muted, margin: '0 0 0' }}>{tr('Pay your {amount} deposit using the details below.', { amount: money(ctx.booking.deposit_amount) })}</p><ManualDepositDetails options={ctx.booking.deposit_options} amount={ctx.booking.deposit_amount} /><DepositSentButtons options={ctx.booking.deposit_options} />{payDepositError && <p role="alert" style={{ ...s.error, marginTop: 12 }}>{tr(payDepositError)}</p>}</>}<div style={s.summaryCard}><div style={s.summaryValue}>{ctx.booking.session_type === 'piercing' ? tr('Piercing') : tr('Tattoo appointment')}</div>{ctx.booking.chosen_time && <p>{fmtDateTime(ctx.booking.chosen_time, studioTimezone)}</p>}{ctx.artists?.find(artist => artist.id === ctx.booking.artist_id)?.name && <p>{ctx.artists.find(artist => artist.id === ctx.booking.artist_id).name}</p>}</div><button style={s.btnPrimary} onClick={() => setLoadAttempt(value => value + 1)}>{tr('Check again')}</button></Shell>;
  }

  if (view === 'invalid') {
    return (
      <Shell studio={null}>
        <h1 style={s.heading}>{tr('Link not found')}</h1>
        <p style={s.muted}>{tr('This booking link is invalid or has already been used. Contact your studio for a new one.')}</p>
      </Shell>
    );
  }

  if (view === 'expired') {
    return (
      <Shell studio={ctx?.studio}>
        <h1 style={s.heading}>{tr('Link expired')}</h1>
        <p style={s.muted}>{(expiredMessage && tr(expiredMessage)) || tr('This booking link has expired. Contact {studio} for a new one.', { studio: ctx?.studio?.name ?? tr('the studio') })}</p>
      </Shell>
    );
  }

  if (view === 'already-done') {
    return (
      <Shell studio={ctx?.studio}>
        <div aria-hidden="true" style={s.successIcon}>✓</div>
        <h1 style={s.heading}>{tr('Already submitted')}</h1>
        <p style={s.muted}>
          {ctx?.booking?.status === 'requires_confirmation'
            ? tr('{studio} will confirm your appointment shortly.', { studio: ctx.studio?.name ?? tr('The studio') })
            : ctx?.booking?.status === 'confirmed'
            ? tr('Your appointment is confirmed.')
            : ctx?.booking?.status === 'completed'
            ? tr('Your appointment has been completed.')
            : tr('This booking has already been processed.')}
        </p>
        {ctx?.booking?.chosen_time && (
          <div style={s.summaryCard}>
            <div style={s.summaryLabel}>{tr('YOUR TIME')}</div>
            <div style={s.summaryValue}>{fmtDateTime(ctx.booking.chosen_time, studioTimezone)}</div>
          </div>
        )}
      </Shell>
    );
  }

  if (view === 'pay-deposit') {
    const options = ctx?.booking?.deposit_options;
    const card = options ? options.card !== false : true;
    // Card / PayTo through Stripe and the studio's own PayID / bank details, whichever it takes.
    const manual = hasManualDeposit(options);
    const charge = depositCharge(ctx?.booking?.deposit_amount, options);
    return (
      <Shell studio={ctx?.studio} title={tr('Pay deposit')} screenKey="pay-deposit">
        <h1 style={s.heading}>{tr('Pay deposit')}</h1>
        <p style={s.muted}>
          {ctx?.booking?.status === 'confirmed' ? tr('Your appointment is confirmed. Pay your deposit below.') : tr('Your time is held. Pay the deposit to confirm your appointment.')}
        </p>

        <div style={s.reviewCard}>
          {ctx?.booking?.chosen_time && (
            <ReviewRow label={tr('Date & Time')} value={fmtDateTime(ctx.booking.chosen_time, studioTimezone)} />
          )}
          {ctx?.studio?.name && (
            <>
              <div style={s.reviewDivider} />
              <ReviewRow label={tr('Studio')} value={ctx.studio.name} />
            </>
          )}
        </div>

        <DepositBreakdown charge={charge} style={{ marginTop: 16 }} />

        {payDepositError && <p role="alert" style={{ ...s.error, marginTop: 20 }}>{tr(payDepositError)}</p>}

        {card && (
          <button
            style={{ ...s.btn, marginTop: 24, ...(payingDeposit ? s.btnDisabled : {}) }}
            disabled={payingDeposit}
            onClick={payDeposit}
          >
            {payingDeposit ? <span className="bk-busy"><span className="bk-spinner" aria-hidden="true" />{tr('Opening secure payment…')}</span> : tr('Pay {amount}', { amount: money(charge.total) })}
          </button>
        )}
        {manual && card && <p style={{ ...s.muted, margin: '20px 0 0' }}>{tr('Or pay the {deposit} deposit straight to the studio by PayID or bank transfer, with no platform fee.', { deposit: money(Number(ctx?.booking?.deposit_amount ?? 0)) })}</p>}
        {manual && <ManualDepositDetails options={options} amount={ctx?.booking?.deposit_amount} />}
        {manual && <DepositSentButtons options={options} />}
        {manual && payDepositError && <p role="alert" style={{ ...s.error, marginTop: 12 }}>{tr(payDepositError)}</p>}
      </Shell>
    );
  }

  if (view === 'auth') {
    return (
      <Shell studio={ctx?.studio} title={tr('Sign in to book')} screenKey="auth">
        <h1 style={s.heading}>{tr('Sign in to book')}</h1>
        <p style={s.muted}>
          {ctx?.studio?.name
            ? tr('{studio} has reserved a spot for you. Sign in to choose your time.', { studio: ctx.studio.name })
            : tr('Sign in to choose your appointment time.')}
        </p>

        <div style={s.tabs}>
          <button type="button" aria-pressed={authMode === 'login'} style={{ ...s.tab, ...(authMode === 'login' ? s.tabActive : {}) }} onClick={() => { setAuthMode('login'); setAuthError(''); }}>
            {tr('Log in')}
          </button>
          <button type="button" aria-pressed={authMode === 'signup'} style={{ ...s.tab, ...(authMode === 'signup' ? s.tabActive : {}) }} onClick={() => { setAuthMode('signup'); setAuthError(''); }}>
            {tr('Create account')}
          </button>
        </div>

        <form onSubmit={handleAuth} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {authMode === 'signup' && (
            <div style={s.field}>
              <label htmlFor="sel-auth-name" style={s.label}>{tr('Name')}</label>
              <input id="sel-auth-name" style={s.input} type="text" autoComplete="name" value={authName} onChange={e => setAuthName(e.target.value)} placeholder={tr('Your name')} />
            </div>
          )}
          <div style={s.field}>
            <label htmlFor="sel-auth-email" style={s.label}>{tr('Email')}</label>
            <input id="sel-auth-email" style={s.input} type="email" autoComplete="email" autoCapitalize="none" value={authEmail} onChange={e => setAuthEmail(e.target.value)} placeholder="you@example.com" required />
          </div>
          <div style={s.field}>
            <label htmlFor="sel-auth-password" style={s.label}>{tr('Password')}</label>
            <input id="sel-auth-password" style={s.input} type="password" autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'} value={authPassword} onChange={e => setAuthPassword(e.target.value)} placeholder="••••••••" required minLength={authMode === 'signup' ? 8 : undefined} />
          </div>
          {authMode === 'signup' && (
            <label style={s.consentLabel}>
              <input type="checkbox" checked={authConsent} onChange={e => setAuthConsent(e.target.checked)} style={s.checkbox} />
              <span>
                {trParts('I agree to the {terms} and {privacy}', {
                  terms: <a href="https://www.vanta.tattoo/terms" target="_blank" rel="noopener noreferrer" style={s.consentLink}>{tr('Terms')}</a>,
                  privacy: <a href="https://www.vanta.tattoo/privacy" target="_blank" rel="noopener noreferrer" style={s.consentLink}>{tr('Privacy Policy')}</a>,
                })}
              </span>
            </label>
          )}
          {authError && <p role="alert" style={s.error}>{tr(authError)}</p>}
          <button style={{ ...s.btn, ...(authLoading ? s.btnDisabled : {}) }} type="submit" disabled={authLoading}>
            {authLoading ? tr('Please wait…') : authMode === 'login' ? tr('Log in') : tr('Create account')}
          </button>
        </form>
        <SocialSignIn consentAccepted={authConsent} requireConsent={authMode === 'signup'} disabled={authLoading} />
      </Shell>
    );
  }

  if (view === 'success') {
    return (
      <Shell studio={ctx?.studio}>
        <div aria-hidden="true" style={s.successIcon}>✓</div>
        <h1 style={s.heading}>{tr('Appointment requested!')}</h1>
        <p style={s.muted}>{tr('{studio} will confirm your appointment within 48 hours.', { studio: ctx?.studio?.name ?? tr('The studio') })}</p>
        {selectedSlot && (
          <div style={s.summaryCard}>
            <div style={s.summaryLabel}>{tr('YOUR REQUESTED TIME')}</div>
            <div style={s.summaryValue}>{fmtDateTime(selectedSlot.toISOString(), studioTimezone)}</div>
            {selectedArtist && <div style={{ ...s.summaryLabel, marginTop: 14 }}>{tr('ARTIST')}</div>}
            {selectedArtist && <div style={s.summaryValue}>{selectedArtist.name}</div>}
          </div>
        )}
      </Shell>
    );
  }

  // ── Selection steps ───────────────────────────────────────────────────────────

  const stepTitles = [tr('Artist'), tr('Date & Time'), tr('Confirm')];
  const stepBack = step === 1 ? () => { setStep(0); setSelectedDate(null); setSelectedSlot(null); }
    : step === 2 && !submitting ? () => { setStep(1); setSubmitError(''); } : undefined;
  const stepActions = step === 0 ? (
    <button style={{ ...s.btn, ...(!selectedArtist ? s.btnDisabled : {}) }} disabled={!selectedArtist} onClick={() => setStep(1)}>{tr('Continue')}</button>
  ) : step === 1 ? (
    <button style={{ ...s.btn, ...(!selectedSlot ? s.btnDisabled : {}) }} disabled={!selectedSlot} onClick={() => setStep(2)}>{tr('Continue')}</button>
  ) : step === 2 && !payFirst ? (
    <>
      {submitError && <p role="alert" style={{ ...s.error, margin: '0 0 10px' }}>{tr(submitError)}</p>}
      <button style={{ ...s.btn, ...(submitting ? s.btnDisabled : {}) }} disabled={submitting} onClick={() => handleSubmit()}>
        {submitting
          ? (ctx?.booking?.deposit_required && ctx.booking.deposit_options?.card !== false ? <span className="bk-busy"><span className="bk-spinner" aria-hidden="true" />{tr('Opening secure payment…')}</span> : <span className="bk-busy"><span className="bk-spinner" aria-hidden="true" />{tr('Sending your request…')}</span>)
          : (ctx?.booking?.deposit_required && ctx.booking.deposit_options?.card !== false ? tr('Continue to payment') : tr('Request appointment'))}
      </button>
    </>
  ) : null;

  return (
    <Shell studio={ctx?.studio} title={step === 0 ? ctx?.studio?.name : stepTitles[step]} count={tr('{n} of {total}', { n: step + 1, total: 3 })}
      onBack={stepBack} screenKey={`step-${step}`} back={false} actions={stepActions}>
      {step === 0 && ctx?.studio && (
        <div style={{ marginBottom: 20 }}>
          <h1 style={s.heading}>{ctx.studio.name}</h1>
          {ctx.studio.address && <p style={{ ...s.muted, margin: 0 }}>{ctx.studio.address}</p>}
        </div>
      )}
      {step > 0 && ctx?.studio && <h1 className="sr-only">{ctx.studio.name}</h1>}
      {ctx?.booking && (
        <div style={s.bookingSummary}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
            {ctx.booking.session_type && (
              <span style={s.sessionBadge}>{sessionLabel(ctx.booking.session_type)}</span>
            )}
            {ctx.booking.duration_minutes && (
              <span style={s.sessionBadge}>{fmtDuration(ctx.booking.duration_minutes)}</span>
            )}
            {selectedArtist && step > 0 && (
              <span style={s.sessionBadge}>{selectedArtist.name}</span>
            )}
          </div>
          {ctx.booking.design_details && (
            <p style={s.designSnippet}>{ctx.booking.design_details}</p>
          )}
        </div>
      )}


      {/* Step 0: Choose artist */}
      {step === 0 && (
        <div style={{ marginTop: 8 }}>
          <h2 style={s.stepHeading}>{tr('Choose an artist')}</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }}>
            {(ctx?.artists ?? []).map(artist => {
              const sel = selectedArtist?.id === artist.id;
              return (
                <button
                  type="button"
                  key={artist.id}
                  aria-pressed={sel}
                  style={{ ...s.artistCard, ...(sel ? s.artistCardActive : {}) }}
                  onClick={() => setSelectedArtist(artist)}
                >
                  {artist.profile_image ? (
                    <img src={artist.profile_image} alt="" style={s.artistAvatar} />
                  ) : (
                    <div aria-hidden="true" style={s.artistAvatarPlaceholder}>
                      <span style={s.avatarInitial}>{(artist.name || 'A')[0].toUpperCase()}</span>
                    </div>
                  )}
                  <span style={{ ...s.artistName, ...(sel ? { color: 'var(--paper)' } : {}) }}>{artist.name}</span>
                  <div style={{ ...s.checkCircle, ...(sel ? s.checkCircleActive : {}) }}>
                    {sel && <span aria-hidden="true" style={{ fontSize: 11, color: 'var(--ink)' }}>✓</span>}
                  </div>
                </button>
              );
            })}
            {(ctx?.artists ?? []).length === 0 && (
              <p style={s.muted}>{tr('No artists available at this studio yet.')}</p>
            )}
          </div>
        </div>
      )}

      {/* Step 1: Choose date and time */}
      {step === 1 && (
        <div style={{ marginTop: 8 }}>
          <h2 style={s.stepHeading}>{tr('Choose a date')}</h2>
          <p style={s.muted}>{tr('All times are shown in {zone}.', { zone: zoneLabel(studioTimezone) })}</p>
          {slotsLoading && (
            <div role="status" style={s.loadingCard}>
              <div style={{ ...s.spinner, width: 22, height: 22, flexShrink: 0 }} aria-hidden="true" />
              <div style={{ minWidth: 0 }}>
                <p style={s.loadingTitle}>{selectedArtist?.name ? tr('Loading {artist}’s times…', { artist: selectedArtist.name }) : tr('Loading available times…')}</p>
                <p style={s.loadingSub}>{tr('Dates you can book will light up in a moment.')}</p>
              </div>
            </div>
          )}
          {slotsError && <div role="alert">
            <p style={s.muted}>{tr(slotsError)}</p>
            <button style={s.btnSecondary} onClick={() => setRetrySlots(value => value + 1)}>{tr('Try again')}</button>
          </div>}
          {availabilityNotice && <p role="status" style={s.muted}>{tr(availabilityNotice)}</p>}
          {filteredPeriods && slotsLoading && (
            <div aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 20, marginTop: 20 }}>
              <div style={{ display: 'flex', gap: 10 }}>
                {[0, 1].map(i => <div key={i} className="booking-loading-tile" style={{ ...s.loadingTile, flex: '0 1 160px', minWidth: 0, height: 52 }} />)}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(76px, 1fr))', gap: 10 }}>
                {Array.from({ length: 8 }, (_, i) => <div key={i} className="booking-loading-tile" style={{ ...s.loadingTile, aspectRatio: '1' }} />)}
              </div>
            </div>
          )}
          {filteredPeriods && !slotsLoading && !slotsError && (
            <div style={{ display: 'grid', gap: 20, marginTop: 20 }}>
              {availableMonths.length === 0 ? <p style={s.muted}>{tr('No available booking dates in the next 90 days. Please contact the studio.')}</p> : <>
                <div>
                  <h3 style={s.stepHeading}>{tr('Choose a month')}</h3>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                    {availableMonths.map(month => <button key={month} aria-pressed={selectedPeriod === month}
                      style={{ ...s.slotBtn, padding: '16px 20px', ...(selectedPeriod === month ? s.slotBtnActive : {}) }}
                      onClick={() => { setSelectedPeriod(month); chooseDate(null); }}>
                      {calendarDate(`${month}-01`).toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' })}
                    </button>)}
                  </div>
                </div>
                <div>
                  <h3 style={s.stepHeading}>{tr('Available dates')}</h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(76px, 1fr))', gap: 10 }}>
                    {periodDates.map(day => {
                      const date = calendarDate(day.date);
                      const selected = selectedDate && dateKey(selectedDate) === day.date;
                      return <button key={day.date} aria-label={date.toLocaleDateString(dateLocale(), { weekday: 'long', day: 'numeric', month: 'long' })} aria-pressed={!!selected}
                        style={{ ...s.slotBtn, aspectRatio: '1', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, ...(selected ? s.slotBtnActive : {}) }}
                        onClick={() => chooseDate(date)}>
                        <span style={{ fontSize: 12 }}>{date.toLocaleDateString(dateLocale(), { weekday: 'short' })}</span>
                        <span style={{ fontSize: 24 }}>{date.getDate()}</span>
                      </button>;
                    })}
                  </div>
                </div>
              </>}
            </div>
          )}

          {!filteredPeriods && <>
          <div style={s.calHeader}>
            <button style={s.calNav} aria-label={tr('Previous month')} onClick={() => { chooseDate(null); setCalMonth(m => { const n = new Date(m); n.setMonth(n.getMonth() - 1); return n; }); }}>‹</button>
            <span style={s.calTitle}>{calMonth.toLocaleDateString(dateLocale(), { month: 'long', year: 'numeric' })}</span>
            <button style={s.calNav} aria-label={tr('Next month')} onClick={() => { chooseDate(null); setCalMonth(m => { const n = new Date(m); n.setMonth(n.getMonth() + 1); return n; }); }}>›</button>
          </div>

          <div style={s.calGrid} aria-busy={slotsLoading || undefined}>
            {DAY_NAMES.map(d => <div key={d} style={s.calDowHeader}>{tr(d)}</div>)}
            {calendarDays().map((date, i) => {
              if (!date) return <div key={`e-${i}`} />;
              const isPast = date < today;
              const dayAvailability = availability?.days?.find(day => day.date === dateKey(date));
              const isUnavailable = !dayAvailability?.slots?.length;
              // While loading, future days show a loading state instead of looking booked out.
              const isPending = slotsLoading && !isPast;
              const isDisabled = isPast || isUnavailable || isPending;
              const isSel = selectedDate && date.toDateString() === selectedDate.toDateString();
              return (
                <button
                  key={date.toISOString()}
                  disabled={isDisabled}
                  onClick={() => chooseDate(date)}
                  className={isPending ? 'booking-loading-tile' : undefined}
                  style={{
                    ...s.calDay,
                    ...(isPending ? s.calDayLoading : {}),
                    ...(isPast ? s.calDayPast : {}),
                    ...(isUnavailable && !isPast && !isPending ? s.calDayUnavailable : {}),
                    ...(isSel ? s.calDaySelected : {}),
                  }}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>

          </>}

          {selectedDate && (
            <div style={{ marginTop: 24 }}>
              <h2 style={s.stepHeading}>
                {selectedDate.toLocaleDateString(dateLocale(), { weekday: 'long', day: 'numeric', month: 'long' })}
              </h2>
              {(ctx?.booking?.duration_minutes || ctx?.booking?.estimated_quote) && (
                <p style={{ ...s.muted, fontSize: 13, marginBottom: 12 }}>
                  {ctx.booking.duration_minutes && tr('Showing start times for a {length} appointment', { length: fmtDuration(ctx.booking.duration_minutes) })}
                  {ctx.booking.duration_minutes && ctx.booking.estimated_quote && ' · '}
                  {ctx.booking.estimated_quote && <><strong style={{ color: 'var(--text)' }}>{tr('Estimated quote {amount}', { amount: `$${Math.round(ctx.booking.estimated_quote)}` })}</strong> <EstimateTag /></>}
                </p>
              )}
              {slotsLoading && <div style={{ ...s.spinner, margin: '20px auto' }} />}
              {!slotsLoading && !slotsError && availableSlots.length === 0 && (
                <p style={s.muted}>{tr('No available slots on this day. Try another date.')}</p>
              )}
              {!slotsLoading && !slotsError && minimizesGaps && allSlotDetails.length > recommendedTimes.length && (
                <div style={{ marginBottom: 12 }}>
                  <p style={s.muted}>{showAllTimes ? tr('All available times') : tr('Suggested times that fit the artist’s schedule')}</p>
                  <button style={s.btnSecondary} aria-expanded={showAllTimes} onClick={() => { setShowAllTimes(value => !value); setSelectedSlot(null); }}>
                    {showAllTimes ? tr('Show suggested times') : tr('Show all times')}
                  </button>
                </div>
              )}
              {!slotsLoading && availableSlots.length > 0 && (
                <div style={s.slotGrid}>
                  {availableSlots.map((slot, i) => {
                    const sel = selectedSlot && slot.toISOString() === selectedSlot.toISOString();
                    return (
                      <button
                        type="button"
                        key={i}
                        aria-pressed={Boolean(sel)}
                        style={{ ...s.slotBtn, ...(sel ? s.slotBtnActive : {}) }}
                        onClick={() => setSelectedSlot(slot)}
                      >
                        {slot.toLocaleTimeString(dateLocale(), { timeZone: studioTimezone, hour: 'numeric', minute: '2-digit' })}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

        </div>
      )}

      {/* Step 2: Confirm */}
      {step === 2 && (
        <div style={{ marginTop: 8 }}>
          <h2 style={s.stepHeading}>{tr('Confirm your appointment')}</h2>

          <div style={s.reviewCard}>
            <ReviewRow label={tr('Artist')} value={selectedArtist?.name} />
            <div style={s.reviewDivider} />
            <ReviewRow label={tr('Date & Time')} value={fmtDateTime(selectedSlot?.toISOString(), studioTimezone)} />
            {ctx?.booking?.duration_minutes && (
              <>
                <div style={s.reviewDivider} />
                <ReviewRow label={tr('Duration')} value={fmtDuration(ctx.booking.duration_minutes)} />
              </>
            )}
            {ctx?.booking?.estimated_quote && (
              <>
                <div style={s.reviewDivider} />
                <ReviewRow label={tr('Quote')} value={<>
                  <span style={{ fontWeight: 600 }}>${Math.round(ctx.booking.estimated_quote)}</span> <EstimateTag />
                  <span style={{ display: 'block', marginTop: 6, fontSize: 13, lineHeight: 1.5, color: 'rgba(var(--ink-rgb), 0.65)' }}>{tr(QUOTE_ESTIMATE_NOTE)}</span>
                </>} />
              </>
            )}
            {ctx?.booking?.deposit_required && ctx?.booking?.deposit_amount && (
              <>
                <div style={s.reviewDivider} />
                <ReviewRow label={tr('Deposit')} value={tr('{amount} (required to confirm)', { amount: `$${Math.round(ctx.booking.deposit_amount)}` })} />
              </>
            )}
            {ctx?.booking?.session_type && (
              <>
                <div style={s.reviewDivider} />
                <ReviewRow label={tr('Session')} value={sessionLabel(ctx.booking.session_type)} />
              </>
            )}
            {ctx?.studio?.name && (
              <>
                <div style={s.reviewDivider} />
                <ReviewRow label={tr('Studio')} value={ctx.studio.name} />
              </>
            )}
          </div>

          {payFirst ? (() => {
            const options = ctx.booking.deposit_options;
            // Card / PayTo through Stripe and the studio's own PayID / bank details, whichever it takes.
            const manual = hasManualDeposit(options) ? options.manual : null;
            const hasBank = manual && manual.bank_account_name && manual.bank_bsb && manual.bank_account_number;
            const amount = Number(ctx.booking.deposit_amount ?? 0);
            const charge = depositCharge(amount, options);
            return (
              <div style={{ marginTop: 24 }}>
                <h2 style={s.stepHeading}>{tr('Pay your deposit')}</h2>
                <p style={s.muted}>{tr('Your time is booked once the deposit is paid.')}</p>
                <DepositBreakdown charge={charge} style={{ margin: '16px 0 20px' }} />
                {submitError && <p role="alert" style={s.error}>{tr(submitError)}</p>}
                {options.card && (
                  <button style={{ ...s.btn, ...(submitting ? s.btnDisabled : {}) }} disabled={Boolean(submitting)} onClick={() => handleSubmit('card')}>
                    {submitting === 'card' ? tr('Opening secure payment…') : tr('Pay {amount}', { amount: money(charge.total) })}
                  </button>
                )}
                {manual && <>
                  {options.card && <p style={{ ...s.muted, margin: '20px 0 0' }}>{tr('Or pay the {deposit} deposit straight to the studio by PayID or bank transfer, with no platform fee.', { deposit: money(amount) })}</p>}
                  <ManualDepositDetails options={options} amount={amount} />
                  <div style={{ display: 'grid', gap: 10, marginTop: 20 }}>
                    {manual.payid && (
                      <button style={{ ...(options.card ? s.btnSecondary : s.btn), ...(submitting ? s.btnDisabled : {}) }} disabled={Boolean(submitting)} onClick={() => handleSubmit('payid')}>
                        {submitting === 'payid' ? <span className="bk-busy"><span className="bk-spinner" aria-hidden="true" />{tr('Booking your time…')}</span> : tr('I’ve paid by PayID')}
                      </button>
                    )}
                    {hasBank && (
                      <button style={{ ...(options.card || manual.payid ? s.btnSecondary : s.btn), ...(submitting ? s.btnDisabled : {}) }} disabled={Boolean(submitting)} onClick={() => handleSubmit('bank_transfer')}>
                        {submitting === 'bank_transfer' ? <span className="bk-busy"><span className="bk-spinner" aria-hidden="true" />{tr('Booking your time…')}</span> : tr('I’ve paid by bank transfer')}
                      </button>
                    )}
                    <p style={{ ...s.muted, margin: 0, fontSize: 13 }}>{tr('Tap this once you’ve sent the money. Your time is booked and the studio checks the payment arrived.')}</p>
                  </div>
                </>}
                {!options.card && !manual && <p style={s.muted}>{tr('The studio hasn’t set up a way to pay online yet. Please contact them to pay your deposit.')}</p>}
                <button style={{ ...s.btnSecondary, marginTop: 20 }} disabled={Boolean(submitting)} onClick={() => { setStep(1); setSubmitError(''); }}>{tr('Choose a different time')}</button>
              </div>
            );
          })() : <>
          <p style={{ ...s.muted, marginTop: 20 }}>
            {ctx?.booking?.deposit_required
              ? (ctx.booking.deposit_options?.card === false
                ? tr('A {amount} deposit is required. After you request this time you’ll see how to pay by {ways}.', {
                  amount: `$${Math.round(ctx.booking.deposit_amount ?? 0)}`,
                  ways: [ctx.booking.deposit_options?.manual?.payid && 'PayID', ctx.booking.deposit_options?.manual?.bank_bsb && tr('bank transfer')].filter(Boolean).join(` ${tr('or')} `),
                })
                : (() => {
                  const charge = depositCharge(ctx.booking.deposit_amount, ctx.booking.deposit_options);
                  if (charge.absorbed) return tr('A {deposit} deposit is required. The platform fee is covered for you. You’ll be taken to a secure payment page to confirm your appointment.', { deposit: money(charge.deposit) });
                  return tr('A {deposit} deposit is required, plus a {fee} platform fee: {total} in total. You’ll be taken to a secure payment page to confirm your appointment.', { deposit: money(charge.deposit), fee: money(charge.fee), total: money(charge.total) });
                })())
              : tr('The studio will confirm your appointment. You’ll receive an email once it’s locked in.')}
          </p>

          </>}
        </div>
      )}
    </Shell>
  );
}

// ─── Helper components ────────────────────────────────────────────────────────

// Every screen uses the booking form's app layout: the studio in the top bar, Back
// where there's a step to go back to, the main button pinned at the bottom.
function Shell({ studio, title, onBack, count, screenKey, back, actions, children }) {
  return (
    <AppShell title={title || studio?.name || ''} onBack={onBack} count={count} screenKey={screenKey} back={back} actions={actions}>
      {children}
    </AppShell>
  );
}

// Shown with every quote so clients don't read it as a fixed price.
const QUOTE_ESTIMATE_NOTE = msg('This is an estimate, not a final price. The final price may change depending on the size, detail and time your tattoo takes.');

function EstimateTag() {
  return (
    <span style={{ display: 'inline-block', verticalAlign: 'middle', padding: '2px 8px', borderRadius: 999, background: 'rgba(251,191,36,0.14)', color: 'var(--warning)', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap' }}>
      {tr('Estimate only')}
    </span>
  );
}

function ReviewRow({ label, value }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12, padding: '12px 14px' }}>
      <span style={{ fontFamily: 'var(--font-body)', fontSize: 13, color: 'rgba(var(--ink-rgb), 0.62)', width: 70, flexShrink: 0, fontWeight: 500 }}>{label}</span>
      <span style={{ fontFamily: 'var(--font-body)', fontSize: 13, color: 'rgba(var(--ink-rgb), 0.85)', flex: 1 }}>{value}</span>
    </div>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const s = {
  pageInner: { display: 'flex', justifyContent: 'center', padding: '40px 20px 80px', minWidth: 0 },
  card: { width: '100%', maxWidth: 480, minWidth: 0 },
  spinner: {
    width: 28, height: 28,
    border: '2px solid rgba(var(--ink-rgb), 0.12)',
    borderTopColor: 'rgba(var(--ink-rgb), 0.6)',
    borderRadius: '50%',
    animation: 'spin 0.9s linear infinite',
  },
  wordmark: { margin: '0 0 24px' },
  wordmarkFooter: { marginTop: 48, textAlign: 'center' },
  studioHeader: { marginBottom: 28 },
  studioName: { fontFamily: 'var(--font-heading)', fontSize: 22, fontWeight: 700, color: 'var(--main)', margin: '0 0 4px' },
  studioAddress: { fontFamily: 'var(--font-body)', fontSize: 13, color: 'rgba(var(--ink-rgb), 0.62)', margin: 0 },
  heading: { fontFamily: 'var(--font-heading)', fontSize: 24, fontWeight: 700, color: 'var(--main)', margin: '0 0 12px', maxWidth: 'none' },
  muted: { fontFamily: 'var(--font-body)', fontSize: 15, color: 'rgba(var(--ink-rgb), 0.62)', margin: '0 0 20px', lineHeight: 1.65 },
  stepHeading: { fontFamily: 'var(--font-heading)', fontSize: 18, fontWeight: 700, color: 'var(--main)', margin: '0 0 4px' },
  backLink: {
    background: 'none', border: 'none', color: 'rgba(var(--ink-rgb), 0.62)',
    fontSize: 14, fontFamily: 'var(--font-body)', cursor: 'pointer',
    padding: '0 0 16px', display: 'block',
  },
  bookingSummary: { marginBottom: 24 },
  sessionBadge: {
    display: 'inline-block', fontFamily: 'var(--font-body)', fontSize: 11, fontWeight: 600,
    letterSpacing: 1.2, color: 'rgba(var(--ink-rgb), 0.62)',
    background: 'rgba(var(--ink-rgb), 0.07)', borderRadius: 20, padding: '3px 10px', marginBottom: 8,
  },
  designSnippet: {
    fontFamily: 'var(--font-body)', fontSize: 14, color: 'rgba(var(--ink-rgb), 0.62)',
    margin: 0, lineHeight: 1.5,
    overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical',
  },
  steps: { display: 'flex', alignItems: 'center', gap: 0, marginBottom: 4 },
  stepDot: { display: 'flex', alignItems: 'center', gap: 6, flex: 1 },
  stepDotActive: {},
  stepNum: {
    width: 22, height: 22, borderRadius: '50%', flexShrink: 0,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 11, fontFamily: 'var(--font-body)', fontWeight: 600,
    background: 'rgba(var(--ink-rgb), 0.07)', color: 'rgba(var(--ink-rgb), 0.62)',
  },
  stepNumActive: { background: 'var(--main)', color: 'var(--paper)' },
  stepNumDone: { background: 'rgba(var(--ink-rgb), 0.15)', color: 'rgba(var(--ink-rgb), 0.5)' },
  stepLabel: { fontFamily: 'var(--font-body)', fontSize: 12, color: 'rgba(var(--ink-rgb), 0.62)' },
  tabs: {
    display: 'flex', background: 'rgba(var(--ink-rgb), 0.05)',
    borderRadius: 10, padding: 3, marginBottom: 24,
  },
  tab: {
    flex: 1, padding: '9px 0', background: 'transparent', border: 'none',
    borderRadius: 8, color: 'rgba(var(--ink-rgb), 0.62)',
    fontSize: 14, fontFamily: 'var(--font-body)', cursor: 'pointer',
  },
  tabActive: { background: 'rgba(var(--ink-rgb), 0.1)', color: 'var(--main)' },
  field: { display: 'flex', flexDirection: 'column', gap: 6 },
  label: { fontFamily: 'var(--font-body)', fontSize: 13, color: 'rgba(var(--ink-rgb), 0.62)' },
  input: {
    width: '100%', background: 'rgba(var(--ink-rgb), 0.05)',
    border: '1px solid rgba(var(--ink-rgb), 0.08)', borderRadius: 10,
    // iOS Safari auto-zooms the whole page on focus for any input with
    // font-size below 16px, and that zoom persists across client-side route
    // changes (no full reload) -- so the later calendar step reads as
    // "horizontally scrollable" even though nothing there overflows.
    padding: '12px 14px', color: 'var(--main)', fontSize: 16,
    fontFamily: 'var(--font-body)', outline: 'none', boxSizing: 'border-box',
  },
  consentLabel: {
    display: 'flex', alignItems: 'flex-start', gap: 10,
    fontFamily: 'var(--font-body)', fontSize: 13, color: 'rgba(var(--ink-rgb), 0.62)',
  },
  checkbox: { width: 16, minWidth: 16, height: 16, accentColor: 'var(--ink)', marginTop: 2, flexShrink: 0 },
  consentLink: { color: 'rgba(var(--ink-rgb), 0.65)', textDecoration: 'underline' },
  error: {
    fontFamily: 'var(--font-body)', fontSize: 14, color: 'var(--danger)',
    padding: '10px 14px', background: 'rgba(255,60,60,0.08)',
    borderRadius: 8, border: '1px solid rgba(255,60,60,0.15)', margin: 0,
  },
  btnRow: { display: 'flex', gap: 10, marginTop: 28 },
  btn: {
    width: '100%', padding: '15px 0',
    background: 'var(--main)', color: 'var(--background)',
    border: 'none', borderRadius: 50, fontSize: 16, fontWeight: 600,
    fontFamily: 'var(--font-body)', cursor: 'pointer',
  },
  btnSecondary: {
    flex: '0 0 auto', padding: '15px 24px',
    background: 'transparent', color: 'rgba(var(--ink-rgb), 0.62)',
    border: '1px solid rgba(var(--ink-rgb), 0.12)', borderRadius: 50,
    fontSize: 16, fontWeight: 500, fontFamily: 'var(--font-body)', cursor: 'pointer',
  },
  btnDisabled: { opacity: 0.4, cursor: 'not-allowed' },
  artistCard: {
    display: 'flex', alignItems: 'center', gap: 12, padding: '12px 14px',
    width: '100%', background: 'rgba(var(--ink-rgb), 0.05)',
    border: '1px solid rgba(var(--ink-rgb), 0.08)', borderRadius: 14, cursor: 'pointer',
  },
  artistCardActive: { background: 'var(--ink)', border: '1px solid var(--ink)' },
  artistAvatar: { width: 40, height: 40, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 },
  artistAvatarPlaceholder: {
    width: 40, height: 40, borderRadius: '50%',
    background: 'rgba(var(--ink-rgb), 0.08)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  avatarInitial: { fontSize: 16, fontWeight: 600, color: 'rgba(var(--ink-rgb), 0.62)', fontFamily: 'var(--font-heading)' },
  artistName: { flex: 1, textAlign: 'left', fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 600, color: 'var(--main)' },
  checkCircle: {
    width: 22, height: 22, borderRadius: '50%', flexShrink: 0,
    border: '1.5px solid rgba(var(--ink-rgb), 0.2)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  checkCircleActive: { background: 'rgba(var(--paper-rgb), 0.7)', border: 'none' },
  calHeader: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8, marginTop: 20 },
  calNav: {
    background: 'none', border: 'none', color: 'rgba(var(--ink-rgb), 0.62)',
    fontSize: 20, cursor: 'pointer', padding: '4px 10px',
  },
  calTitle: { fontFamily: 'var(--font-heading)', fontSize: 16, fontWeight: 700, color: 'var(--main)' },
  calGrid: { display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 },
  calDowHeader: {
    textAlign: 'center', fontFamily: 'var(--font-body)', fontSize: 11,
    color: 'rgba(var(--ink-rgb), 0.62)', paddingBottom: 4, fontWeight: 500,
  },
  calDay: {
    aspectRatio: '1', display: 'flex', alignItems: 'center', justifyContent: 'center',
    borderRadius: 8, background: 'rgba(var(--ink-rgb), 0.05)',
    border: '1px solid rgba(var(--ink-rgb), 0.06)', cursor: 'pointer',
    fontFamily: 'var(--font-body)', fontSize: 14, color: 'var(--main)',
  },
  calDayLoading: { cursor: 'progress', pointerEvents: 'none', color: 'rgba(var(--ink-rgb), 0.35)', background: 'rgba(var(--ink-rgb), 0.07)' },
  loadingCard: {
    display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px', margin: '0 0 20px',
    borderRadius: 12, border: '1px solid rgba(var(--ink-rgb), 0.14)', background: 'rgba(var(--ink-rgb), 0.06)',
  },
  loadingTitle: { fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 600, color: 'var(--main)', margin: 0, lineHeight: 1.4 },
  loadingSub: { fontFamily: 'var(--font-body)', fontSize: 13, color: 'rgba(var(--ink-rgb), 0.62)', margin: '2px 0 0', lineHeight: 1.4 },
  loadingTile: { borderRadius: 10, background: 'rgba(var(--ink-rgb), 0.07)' },
  calDayPast: { opacity: 0.25, cursor: 'not-allowed', pointerEvents: 'none' },
  calDayUnavailable: { opacity: 0.2, cursor: 'not-allowed', pointerEvents: 'none', background: 'rgba(var(--ink-rgb), 0.02)' },
  calDaySelected: { background: 'var(--main)', color: 'var(--paper)', border: '1px solid var(--main)', fontWeight: 700 },
  slotGrid: { display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 12 },
  slotBtn: {
    padding: '12px 0', borderRadius: 10,
    background: 'rgba(var(--ink-rgb), 0.06)', border: '1px solid rgba(var(--ink-rgb), 0.08)',
    color: 'var(--main)', fontFamily: 'var(--font-body)', fontSize: 14, cursor: 'pointer',
  },
  slotBtnActive: { background: 'var(--main)', color: 'var(--paper)', border: '1px solid var(--main)', fontWeight: 600 },
  reviewCard: {
    background: 'rgba(var(--ink-rgb), 0.05)', border: '1px solid rgba(var(--ink-rgb), 0.08)',
    borderRadius: 14, overflow: 'hidden', marginTop: 20,
  },
  reviewDivider: { height: 1, background: 'rgba(var(--ink-rgb), 0.07)', margin: '0 14px' },
  successIcon: {
    width: 56, height: 56, borderRadius: '50%',
    background: 'rgba(var(--success-rgb), 0.12)', border: '1px solid rgba(var(--success-rgb), 0.25)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 22, color: 'rgba(var(--success-rgb), 0.9)', marginBottom: 20,
  },
  summaryCard: {
    background: 'rgba(var(--ink-rgb), 0.05)', border: '1px solid rgba(var(--ink-rgb), 0.08)',
    borderRadius: 12, padding: '16px 18px', marginTop: 20,
  },
  summaryLabel: {
    fontFamily: 'var(--font-body)', fontSize: 10, fontWeight: 600,
    letterSpacing: 1.4, color: 'rgba(var(--ink-rgb), 0.62)', marginBottom: 4,
  },
  summaryValue: { fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 500, color: 'var(--main)' },
};
