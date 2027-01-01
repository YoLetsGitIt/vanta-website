'use client';

import { useState, useEffect, use, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import { websiteAuth } from '../../../../lib/website-auth';
import SocialSignIn from '../../../../components/SocialSignIn';
import DepositBreakdown from '../../../../components/DepositBreakdown';
import { depositCharge, money } from '../../../../lib/booking-fee.mjs';
import ManualDepositDetails, { hasManualDeposit } from '../../../../components/ManualDepositDetails';
import { bookingHeaders, proposalState, proposalTimes, bookingReceipt } from '../../../../lib/booking-state.mjs';
import { gap, tr, withZone } from '../../../../lib/i18n.mjs';
import { problem } from '../../../../lib/net-error.mjs';
import { useLang } from '../../../../lib/useLang';
import AppShell, { shell } from '../../../../components/AppShell';
import { formatLength } from '../../../../lib/booking-instant.mjs';
import { setPageCurrency } from '../../../../lib/money.mjs';

const BACKEND_URL = 'https://inkspire-backend-xa2a.onrender.com';

const supabase = websiteAuth();

// Times read in the studio's time zone, like every other booking page and email
// (the visitor's own zone only when the booking has no studio).
function formatTime(iso, timeZone) {
  return withZone(iso, timeZone, {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', hour12: true,
  });
}

export default function ConfirmBookingPage({ params, receiptOnly = false }) {
  useLang();
  const searchParams = useSearchParams();
  const { id: pathId } = use(params);
  const id = pathId === '_' ? (searchParams.get('id') ?? pathId) : pathId;
  // Emails carry a private link token, so clients confirm without an account or code.
  const linkToken = searchParams.get('t') || '';

  const [session, setSession] = useState(null);
  const [view, setView] = useState('loading'); // loading | auth | selecting | submitting | confirmed | error
  const [booking, setBooking] = useState(null);
  const [chosen, setChosen] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [timeNotice, setTimeNotice] = useState('');
  // Shown when Confirm is pressed before a time is picked (the button never just sits disabled).
  const [pickFirst, setPickFirst] = useState(false);
  // Studio offers with a deposit: picking a time saves nothing; the client pays on the
  // next screen and only then is the time booked.
  const [payment, setPayment] = useState(null); // { deposit_amount, deposit_options }
  const [paying, setPaying] = useState('');
  const [payError, setPayError] = useState('');
  const [claimed, setClaimed] = useState('');

  const [linkSent, setLinkSent] = useState(false);
  const [linkSending, setLinkSending] = useState(false);

  useEffect(() => {
    if (linkToken) { loadBooking(null); return; }
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) {
        loadBooking(session.access_token);
      } else {
        setView('auth');
      }
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_e, session) => {
      setSession(session);
      if (session) loadBooking(session.access_token);
    });
    return () => subscription.unsubscribe();
  }, [id, linkToken]);

  const reload = () => loadBooking(session?.access_token ?? null);

  async function loadBooking(token) {
    setView('loading');
    try {
      const res = linkToken
        ? await fetch(`${BACKEND_URL}/bookings/${id}/proposal?t=${encodeURIComponent(linkToken)}`, { headers: bookingHeaders, cache: 'no-store' })
        : await fetch(`${BACKEND_URL}/bookings/${id}`, {
          headers: { ...bookingHeaders, Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
      if (!res.ok) throw new Error(res.status === 404 ? (linkToken ? tr('This link is no longer valid. Use the latest email from your artist.') : tr('Booking not found.')) : res.status === 403 ? tr('Please sign in with the email address your artist sent this booking to.') : tr('Unable to load your booking. Please try again.'));
      const data = await res.json();
      setPageCurrency(data?.currency);
      setBooking(data);
      if (receiptOnly || ['confirmed', 'completed', 'requires_confirmation', 'awaiting_payment', 'awaiting_deposit'].includes(data.status)) {
        setView('receipt');
        return;
      }
      const state = proposalState(data);
      if (state !== 'selecting') {
        setView('error');
        setErrorMsg(
          state === 'expired' ? tr('This proposal has expired. Contact your artist for new times.') :
          tr('This booking is no longer awaiting your response.')
        );
        return;
      }
      // One time offered: it's already chosen, so the client can confirm straight away.
      const open = proposalTimes(data);
      setChosen(current => (current && open.includes(current) ? current : open.length === 1 ? open[0] : null));
      if (linkToken && data.deposit_required) {
        const p = await fetch(`${BACKEND_URL}/bookings/${id}/proposal/payment?t=${encodeURIComponent(linkToken)}`, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
        if (p?.deposit_amount) { setPageCurrency(p?.deposit_options?.currency); setPayment(p); }
      }
      setView('selecting');
    } catch (e) {
      setErrorMsg(problem(e, tr('Something went wrong')));
      setView('error');
    }
  }

  // Older emails had no link token: send a fresh link to the booking's email address.
  async function emailNewLink() {
    setLinkSending(true);
    await fetch(`${BACKEND_URL}/bookings/${id}/proposal/resend`, { method: 'POST' }).catch(() => {});
    setLinkSending(false);
    setLinkSent(true);
  }

  const needsDeposit = Boolean(linkToken && payment?.deposit_amount);

  // payment: '' (no deposit), 'card', 'payid' or 'bank_transfer'.
  async function confirmBooking(method = '') {
    if (!chosen) return;
    if (proposalState(booking) !== 'selecting' || !proposalTimes(booking).includes(chosen)) {
      setErrorMsg(tr('These proposed times are no longer available. Contact your artist for new times.'));
      setView('error');
      return;
    }
    if (method) { setPaying(method); setPayError(''); } else setView('submitting');
    setTimeNotice('');
    try {
      const res = await fetch(linkToken ? `${BACKEND_URL}/bookings/${id}/proposal/accept?t=${encodeURIComponent(linkToken)}` : `${BACKEND_URL}/bookings/${id}/web-accept`, {
        method: 'POST',
        headers: {
          ...bookingHeaders, 'Content-Type': 'application/json',
          ...(linkToken ? {} : { Authorization: `Bearer ${session.access_token}` }),
        },
        body: JSON.stringify({ chosen_time: chosen, ...(method ? { payment: method } : {}) }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 402 && data.deposit_options) {
        setPayment(p => ({ deposit_amount: p?.deposit_amount ?? booking?.deposit_amount, deposit_options: data.deposit_options }));
        setView('paying');
        return;
      }
      if (res.status === 409 && linkToken) {
        // Usually the time was just taken: show the times that are still open.
        setChosen(null);
        await reload();
        setTimeNotice(data.error || 'That time is no longer available. Please choose another.');
        return;
      }
      if (!res.ok) throw new Error(data.error || data.message || 'Unable to confirm. Please try again.');
      if (data.checkout_url) {
        window.location.href = data.checkout_url;
        return;
      }
      if (data.deposit_url) {
        window.location.href = data.deposit_url;
        return;
      }
      if (method === 'payid' || method === 'bank_transfer') setClaimed(method);
      await reload();
    } catch (e) {
      if (method) setPayError(problem(e, tr('Something went wrong')));
      else { setErrorMsg(problem(e, tr('Something went wrong'))); setView('error'); }
    } finally {
      setPaying('');
    }
  }

  const times = proposalTimes(booking);
  const receipt = bookingReceipt(booking);

  const depositAmount = booking?.deposit_amount;
  const depositRequired = booking?.deposit_required;

  const barTitle = {
    auth: tr('Your booking'), selecting: tr('Choose your time'), paying: tr('Pay your deposit'), receipt: tr('Your booking'),
  }[view] || '';
  // Choosing a time ends in one main button, pinned at the bottom like the booking form.
  const actions = view === 'selecting' && booking ? (
    <>
      <button
        onClick={() => {
          if (!chosen) {
            // Say what's missing instead of a button that does nothing.
            setPickFirst(true);
            document.querySelector('.proposal-time')?.focus();
            return;
          }
          if (needsDeposit) setView('paying'); else confirmBooking();
        }}
        style={{ ...shell.primary, ...(chosen ? {} : { opacity: 0.4 }) }}
      >
        {needsDeposit ? tr('Continue to pay deposit') : depositRequired && depositAmount ? tr('Confirm & pay {amount}', { amount: money(depositCharge(depositAmount, payment?.deposit_options).total) }) : tr('Confirm booking')}
      </button>
      {pickFirst && !chosen && <p role="alert" style={shell.note}>{tr('Choose one of the times above first.')}</p>}
    </>
  ) : null;

  return (
    <AppShell title={barTitle} screenKey={view} back={view === 'selecting' && Boolean(chosen)} actions={actions}
      onBack={view === 'paying' && !paying ? () => { setView('selecting'); setPayError(''); } : undefined}>
      <div style={{ fontFamily: 'var(--font-body)', color: 'var(--ink)' }}>

        {view === 'loading' && (
          <p style={{ color: 'rgba(var(--ink-rgb), 0.62)' }}>{tr('Loading…')}</p>
        )}

        {view === 'auth' && (
          <div>
            <h1 style={shell.heading}>{receiptOnly ? tr('View your booking') : tr('Confirm your booking')}</h1>
            <p style={{ color: 'rgba(var(--ink-rgb), 0.62)', fontSize: 15, lineHeight: 1.6, marginBottom: 24 }}>
              {tr('Open the link in the latest email from your artist, or we can email you a new one. No account needed.')}
            </p>
            {linkSent ? (
              <p role="status" style={{ color: 'var(--ink)', fontSize: 15, lineHeight: 1.6, marginBottom: 24 }}>
                {tr('If this booking is waiting on you, we’ve emailed a new link to the address on the booking.')}
              </p>
            ) : (
              <button
                onClick={emailNewLink}
                disabled={linkSending}
                style={{
                  width: '100%', minHeight: 52, padding: '14px', background: 'var(--ink)', color: 'var(--on-ink)',
                  border: 'none', borderRadius: 50, fontWeight: 600, fontSize: 15, marginBottom: 24,
                  cursor: linkSending ? 'wait' : 'pointer', opacity: linkSending ? 0.7 : 1,
                }}
              >
                {linkSending ? tr('Sending…') : tr('Email me a new link')}
              </button>
            )}
            <p style={{ color: 'var(--text-soft)', fontSize: 13, margin: '0 0 12px' }}>{tr('Have a Vanta account? Sign in instead')}</p>
            <SocialSignIn />
          </div>
        )}

        {view === 'selecting' && booking && (
          <div>
            <h1 style={shell.heading}>{tr('Choose your time')}</h1>
            <p style={shell.sub}>
              {tr('Your artist has proposed the following times. Select the one that works best for you.')}
            </p>
            {timeNotice && (
              <p role="alert" style={{ margin: '0 0 20px', padding: '12px 16px', borderRadius: 12, background: 'rgba(224,168,79,0.12)', border: '1px solid rgba(224,168,79,0.4)', color: 'var(--ink)', fontSize: 14, lineHeight: 1.5 }}>{timeNotice}</p>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 32 }}>
              {times.map((t) => (
                <button
                  key={t}
                  className="proposal-time"
                  onClick={() => { setChosen(t); setPickFirst(false); }}
                  aria-pressed={chosen === t}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 14, width: '100%',
                    padding: '18px 20px', borderRadius: 14, textAlign: 'left', font: 'inherit',
                    background: chosen === t ? 'rgba(var(--ink-rgb), 0.12)' : 'rgba(var(--ink-rgb), 0.05)',
                    border: chosen === t ? '1.5px solid var(--ink)' : pickFirst ? '1px solid rgba(224,168,79,0.7)' : '1px solid rgba(var(--ink-rgb), 0.18)',
                    color: 'var(--ink)', cursor: 'pointer', WebkitTapHighlightColor: 'transparent',
                    transition: 'background-color 150ms ease, border-color 150ms ease',
                  }}
                >
                  {/* A choice, not a label: the circle fills when this is the time. */}
                  <span aria-hidden="true" style={{
                    flexShrink: 0, width: 22, height: 22, borderRadius: '50%', display: 'grid', placeItems: 'center',
                    border: chosen === t ? '0' : '1.5px solid rgba(var(--ink-rgb), 0.35)',
                    background: chosen === t ? 'var(--ink)' : 'transparent', color: 'var(--on-ink)',
                  }}>
                    {chosen === t && <svg width="12" height="12" viewBox="0 0 12 12"><path d="M2.5 6.3 5 8.7 9.5 3.6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>}
                  </span>
                  <span style={{ fontSize: 15, fontWeight: chosen === t ? 600 : 400 }}>{formatTime(t, booking.timezone)}</span>
                </button>
              ))}
            </div>
            {/* A studio's offer: if none of these suit, the client says when they're free instead. */}
            {/^https?:\/\//.test(booking.other_times_url || '') && (
              <p style={{ margin: '-16px 0 28px', fontSize: 14, color: 'rgba(var(--ink-rgb), 0.65)' }}>
                {tr('None of these times work?')}{gap()}
                <a href={booking.other_times_url} style={{ color: 'var(--ink)', fontWeight: 600 }}>{tr('Tell us when suits you')}</a>
              </p>
            )}

            {(Number(booking.estimated_quote) > 0 || Number(booking.proposed_duration_minutes) > 0) && (
              <div style={{ display: 'grid', gap: 10, marginBottom: 24 }}>
                {Number(booking.estimated_quote) > 0 && (
                  <div>
                    <p style={{ margin: '0 0 4px', color: 'rgba(var(--ink-rgb), 0.62)', fontSize: 13 }}>{tr('Estimated quote')}</p>
                    <p style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{money(Number(booking.estimated_quote))} <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--warning, #b7791f)' }}>{tr('estimate only')}</span></p>
                    <p style={{ margin: '4px 0 0', color: 'rgba(var(--ink-rgb), 0.62)', fontSize: 12, lineHeight: 1.5 }}>{tr('This is an estimate, not a final price. The final price may change depending on the size, detail and time your tattoo takes.')}</p>
                  </div>
                )}
                {Number(booking.proposed_duration_minutes) > 0 && (
                  <div>
                    <p style={{ margin: '0 0 4px', color: 'rgba(var(--ink-rgb), 0.62)', fontSize: 13 }}>{tr('Session length')}</p>
                    <p style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{formatLength(Number(booking.proposed_duration_minutes))}</p>
                  </div>
                )}
              </div>
            )}

            {depositRequired && depositAmount && (
              <div style={{ marginBottom: 32 }}>
                <p style={{ margin: '0 0 8px', color: 'rgba(var(--ink-rgb), 0.62)', fontSize: 13 }}>{tr('Deposit required')}</p>
                <DepositBreakdown charge={depositCharge(depositAmount, payment?.deposit_options)} />
                <p style={{ margin: '8px 0 0', color: 'rgba(var(--ink-rgb), 0.62)', fontSize: 12 }}>
                  {needsDeposit ? tr('Pay it on the next screen to lock in your time. The deposit comes off your total on the day.') : tr('After you confirm, you’ll go to the payment page. The deposit comes off your total on the day.')}
                </p>
              </div>
            )}

          </div>
        )}

        {view === 'paying' && booking && chosen && payment && (() => {
          const options = payment.deposit_options || {};
          // Card / PayTo through Stripe and the studio's own PayID / bank details, whichever it takes.
          const manual = hasManualDeposit(options) ? options.manual : null;
          const amount = Number(payment.deposit_amount);
          const charge = depositCharge(amount, options);
          const hasBank = manual && manual.bank_account_name && manual.bank_bsb && manual.bank_account_number;
          const btn = { width: '100%', minHeight: 52, padding: '14px', borderRadius: 50, fontWeight: 600, fontSize: 15, border: 'none', cursor: paying ? 'wait' : 'pointer', opacity: paying ? 0.7 : 1 };
          return (
            <div>
              <h1 style={shell.heading}>{tr('Pay your deposit')}</h1>
              <p style={{ color: 'rgba(var(--ink-rgb), 0.62)', fontSize: 15, lineHeight: 1.6, marginBottom: 24 }}>
                {tr('Your time is booked once the deposit is paid. The deposit comes off your total on the day.')}
              </p>
              <div style={{ background: 'rgba(var(--ink-rgb), 0.05)', border: '1px solid rgba(var(--ink-rgb), 0.1)', borderRadius: 14, padding: '16px 20px', marginBottom: 24 }}>
                <p style={{ margin: 0, color: 'rgba(var(--ink-rgb), 0.62)', fontSize: 13 }}>{tr('Your time')}</p>
                <p style={{ margin: '4px 0 0', fontSize: 16, fontWeight: 600 }}>{formatTime(chosen, booking.timezone)}</p>
              </div>
              <DepositBreakdown charge={charge} style={{ marginBottom: 24 }} />
              {payError && <p role="alert" style={{ color: 'var(--danger)', fontSize: 14, lineHeight: 1.5, marginBottom: 16 }}>{payError}</p>}
              {options.card && (
                <button onClick={() => confirmBooking('card')} disabled={Boolean(paying)} style={{ ...btn, background: 'var(--ink)', color: 'var(--on-ink)', marginBottom: manual ? 8 : 0 }}>
                  {paying === 'card' ? <span className="bk-busy"><span className="bk-spinner" aria-hidden="true" />{tr('Opening secure payment…')}</span> : tr('Pay {amount}', { amount: money(charge.total) })}
                </button>
              )}
              {manual && (
                <>
                  {options.card && <p style={{ margin: '20px 0 0', fontSize: 14, lineHeight: 1.5, color: 'rgba(var(--ink-rgb), 0.7)' }}>{tr('Or pay the {deposit} deposit straight to the studio by PayID or bank transfer, with no platform fee.', { deposit: money(amount) })}</p>}
                  <ManualDepositDetails options={options} amount={amount} />
                  <div style={{ display: 'grid', gap: 10, marginTop: 20 }}>
                    {manual.payid && (
                      <button onClick={() => confirmBooking('payid')} disabled={Boolean(paying)} style={{ ...btn, background: options.card ? 'rgba(var(--ink-rgb), 0.1)' : 'var(--ink)', color: options.card ? 'var(--ink)' : 'var(--page)' }}>
                        {paying === 'payid' ? <span className="bk-busy"><span className="bk-spinner" aria-hidden="true" />{tr('Booking your time…')}</span> : tr('I’ve paid by PayID')}
                      </button>
                    )}
                    {hasBank && (
                      <button onClick={() => confirmBooking('bank_transfer')} disabled={Boolean(paying)} style={{ ...btn, background: options.card || manual.payid ? 'rgba(var(--ink-rgb), 0.1)' : 'var(--ink)', color: options.card || manual.payid ? 'var(--ink)' : 'var(--page)' }}>
                        {paying === 'bank_transfer' ? <span className="bk-busy"><span className="bk-spinner" aria-hidden="true" />{tr('Booking your time…')}</span> : tr('I’ve paid by bank transfer')}
                      </button>
                    )}
                    <p style={{ color: 'rgba(var(--ink-rgb), 0.62)', fontSize: 13, lineHeight: 1.5, margin: 0 }}>{tr('Tap this once you’ve sent the money. Your time is booked and the studio checks the payment arrived.')}</p>
                  </div>
                </>
              )}
              {!options.card && !manual && <p style={{ color: 'rgba(var(--ink-rgb), 0.62)', fontSize: 14 }}>{tr('The studio hasn’t set up a way to pay online yet. Please contact them to pay your deposit.')}</p>}
              <button onClick={() => { setView('selecting'); setPayError(''); }} disabled={Boolean(paying)} style={{ background: 'none', border: 0, color: 'rgba(var(--ink-rgb), 0.7)', fontSize: 14, padding: '16px 0', cursor: 'pointer', textDecoration: 'underline' }}>
                {tr('Choose a different time')}
              </button>
            </div>
          );
        })()}

        {view === 'submitting' && (
          <div role="status" style={{ textAlign: 'center', padding: '48px 0' }}>
            <span className="bk-spinner" aria-hidden="true" style={{ display: 'inline-block', width: 28, height: 28, borderWidth: 3, color: 'var(--ink)', marginBottom: 18 }} />
            <h1 style={{ ...shell.heading, fontSize: 20 }}>{tr('Confirming your booking')}</h1>
            <p style={{ color: 'rgba(var(--ink-rgb), 0.62)', margin: 0, fontSize: 15 }}>{tr('This only takes a moment.')}</p>
          </div>
        )}

        {view === 'receipt' && booking && (
          <section aria-live="polite" style={{ lineHeight: 1.6, marginTop: 0 }}>
            <h1 style={shell.heading}>{claimed && booking.status === 'confirmed' ? tr('Booking confirmed') : receipt.title}</h1>
            <p style={{ color: 'var(--text-soft)', lineHeight: 1.6 }}>{claimed && booking.status === 'confirmed'
              ? (claimed === 'payid' ? tr('Thanks — you told the studio you paid the deposit by PayID. They’ll check it’s arrived.') : tr('Thanks — you told the studio you paid the deposit by bank transfer. They’ll check it’s arrived.'))
              : receipt.message}</p>
            <p>{booking.artist_name
              ? (booking.session_type === 'piercing' ? tr('Piercing with {artist}', { artist: booking.artist_name }) : tr('Tattoo appointment with {artist}', { artist: booking.artist_name }))
              : booking.session_type === 'piercing' ? tr('Piercing') : tr('Tattoo appointment')}</p>
            {booking.chosen_time && <div style={{ ...shell.card, margin: '16px 0' }}><p style={{ ...shell.label, margin: '0 0 4px' }}>{tr('Your time')}</p><p style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{formatTime(booking.chosen_time, booking.timezone)}</p></div>}
            {booking.status === 'awaiting_payment' && !booking.deposit_paid_at && !booking.deposit_confirmed_at && booking.selection_token && (
              <p><a href={`/booking/_?token=${encodeURIComponent(booking.selection_token)}`} style={{ color: 'var(--ink)' }}>{tr('Continue to deposit payment')}</a></p>
            )}
            <button onClick={reload} style={{ ...shell.secondary, marginTop: 8 }}>{tr('Check again')}</button>
            {['confirmed', 'completed'].includes(booking.status) && <p><a href="https://www.vanta.tattoo" style={{ color: 'var(--ink)' }}>{tr('Get Vanta to chat with your artist and track your appointment')}</a></p>}
          </section>
        )}

        {view === 'error' && (
          <div>
            <h1 style={shell.heading}>{tr('Something went wrong')}</h1>
            <p style={{ color: 'rgba(var(--ink-rgb), 0.62)', fontSize: 14, marginBottom: 32 }}>{tr(errorMsg)}</p>
            {(session || linkToken) && <button onClick={reload} style={{ minHeight: 44, padding: '10px 20px', marginRight: 16, borderRadius: 12 }}>{tr('Try again')}</button>}
            {session && !linkToken && <button onClick={async () => { await supabase.auth.signOut(); setSession(null); setView('auth'); }} style={{ minHeight: 44, padding: '10px 20px', marginRight: 16, borderRadius: 12 }}>{tr('Use a different account')}</button>}
            <a href="https://www.vanta.tattoo" style={{ color: 'var(--ink)', fontSize: 14 }}>{tr('Back to home')}</a>
          </div>
        )}
      </div>
    </AppShell>
  );
}
