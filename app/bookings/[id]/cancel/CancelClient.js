'use client';

import { useState, useEffect, use } from 'react';
import { useSearchParams } from 'next/navigation';
import { BACKEND_URL, cancelConsequence, cancelledText, formatWhen as formatTime } from '../policyText';
import { tr } from '../../../../lib/i18n.mjs';
import { useLang } from '../../../../lib/useLang';
import { setPageCurrency } from '../../../../lib/money.mjs';

const s = {
  moveCard: { borderRadius: 14, padding: '16px 18px', marginBottom: 20, background: 'rgba(var(--ink-rgb), 0.05)', border: '1px solid rgba(var(--ink-rgb), 0.1)' },
  moveTitle: { margin: '0 0 4px', fontSize: 16, fontWeight: 650, color: 'var(--ink)' },
  moveText: { margin: '0 0 14px', fontSize: 14, lineHeight: 1.5, color: 'rgba(var(--ink-rgb), 0.62)' },
  moveBtn: { display: 'block', textAlign: 'center', padding: '13px 16px', borderRadius: 50, background: 'var(--ink)', color: 'var(--on-ink)', fontWeight: 600, fontSize: 15, textDecoration: 'none' },
  reasonLabel: { display: 'block', margin: '4px 0 6px', fontSize: 14, fontWeight: 600, color: 'var(--ink)', textAlign: 'left' },
  reason: { width: '100%', boxSizing: 'border-box', borderRadius: 12, border: '1px solid rgba(var(--ink-rgb), 0.15)', background: 'rgba(var(--ink-rgb), 0.04)', color: 'var(--ink)', padding: 12, fontSize: 16, fontFamily: 'inherit', marginBottom: 14, resize: 'vertical' },
  // width/margin: the site's global `main` rule (marketing pages) made this scroller 92vw, so the
  // strips down each side didn't scroll.
  wrap: { width: 'auto', margin: 0, background: 'var(--page)', color: 'var(--ink)', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' },
  inner: { maxWidth: 440, margin: '0 auto', padding: '48px 24px' },
  heading: { fontSize: 24, fontWeight: 700, marginBottom: 8, maxWidth: 'none' },
  sub: { color: 'rgba(var(--ink-rgb), 0.62)', fontSize: 15, marginBottom: 24 },
  warning: {
    background: 'rgba(255,100,60,0.1)', border: '1px solid rgba(255,100,60,0.25)',
    borderRadius: 10, padding: '16px', marginBottom: 28, fontSize: 14,
    color: 'rgba(var(--ink-rgb), 0.75)', lineHeight: 1.5,
  },
  btnCancel: {
    // on-ink: white on the light theme's red (5.4:1), dark on the dark theme's lighter red (6:1).
    display: 'block', width: '100%', background: 'var(--danger)', color: 'var(--on-ink)',
    fontWeight: 600, fontSize: 15, padding: '14px', borderRadius: 50,
    border: 'none', cursor: 'pointer', marginBottom: 12,
  },
  btnBack: {
    display: 'block', width: '100%', background: 'rgba(var(--ink-rgb), 0.08)', color: 'var(--ink)',
    fontWeight: 500, fontSize: 15, padding: '14px', borderRadius: 50,
    border: '1px solid rgba(var(--ink-rgb), 0.12)', cursor: 'pointer',
  },
  btnDisabled: { opacity: 0.5, cursor: 'not-allowed' },
  confirm: {
    background: 'rgba(255,80,60,0.12)', border: '1px solid rgba(255,80,60,0.3)',
    borderRadius: 12, padding: '20px', marginBottom: 20,
  },
  confirmText: { fontSize: 15, fontWeight: 600, marginBottom: 8 },
  confirmSub: { fontSize: 13, color: 'rgba(var(--ink-rgb), 0.62)', marginBottom: 16 },
  err: { color: 'var(--danger)', fontSize: 14, marginTop: 12 },
  success: { textAlign: 'center', paddingTop: 32 },
  good: {
    background: 'rgba(80,200,120,0.1)', border: '1px solid rgba(80,200,120,0.3)',
    borderRadius: 10, padding: '16px', marginBottom: 28, fontSize: 14,
    color: 'rgba(var(--ink-rgb), 0.8)', lineHeight: 1.5,
  },
};

export default function CancelClient({ params }) {
  useLang();
  const searchParams = useSearchParams();
  const { id: pathId } = use(params);
  const id = pathId === '_' ? (searchParams.get('id') ?? pathId) : pathId;
  const tok = searchParams.get('t') ?? '';

  const [view, setView] = useState('loading');
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [booking, setBooking] = useState(null);
  const [step, setStep] = useState('info'); // info | confirm
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [reason, setReason] = useState('');

  useEffect(() => {
    setView('loading');
    if (!id || !tok) { setView('invalid'); return; }
    fetch(`${BACKEND_URL}/bookings/${id}/manage?t=${tok}`)
      .then(r => {
        if ([400, 401, 403, 404, 410].includes(r.status)) return null;
        if (!r.ok) throw new Error(tr('Unable to load booking'));
        return r.json();
      })
      .then(data => {
        if (!data) { setView('invalid'); return; }
        if (['cancelled', 'completed', 'rejected', 'declined', 'timed_out'].includes(data.status)) { setView('already_cancelled'); return; }
        setPageCurrency(data?.currency);
        setBooking(data);
        setView('form');
      })
      .catch(() => setView('load-error'));
  }, [id, tok, loadAttempt]);

  async function handleCancel() {
    setCancelling(true);
    setError('');
    try {
      const res = await fetch(`${BACKEND_URL}/bookings/${id}/client-cancel?t=${tok}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error ?? tr('Failed to cancel. Please try again.')); return; }
      setResult(data);
      setView('done');
    } catch {
      setError(tr('Network error. Please try again.'));
    } finally {
      setCancelling(false);
    }
  }

  if (view === 'loading') {
    return (
      <main className="page-scroll" style={s.wrap}>
        <div style={{ ...s.inner, textAlign: 'center', paddingTop: 80 }}>
          <p style={{ color: 'rgba(var(--ink-rgb), 0.62)' }}>{tr('Loading…')}</p>
        </div>
      </main>
    );
  }

  if (view === 'load-error') {
    return (
      <main className="page-scroll" style={s.wrap}>
        <div style={s.inner} role="alert">
          <h1 style={{ fontSize: 24, maxWidth: 'none' }}>{tr('Unable to load your booking')}</h1>
          <p>{tr('Please check your connection and try again.')}</p>
          <button style={s.btnBack} onClick={() => setLoadAttempt(value => value + 1)}>{tr('Try again')}</button>
        </div>
      </main>
    );
  }

  if (view === 'invalid') {
    return (
      <main className="page-scroll" style={s.wrap}>
        <div style={{ ...s.inner, textAlign: 'center', paddingTop: 80 }}>
          <h1 style={{ fontSize: 20, marginBottom: 12, maxWidth: 'none', lineHeight: 1.3 }}>{tr('Link not found')}</h1>
          <p style={{ color: 'rgba(var(--ink-rgb), 0.62)', fontSize: 14 }}>{tr('This cancellation link is invalid.')}</p>
        </div>
      </main>
    );
  }

  if (view === 'already_cancelled') {
    return (
      <main className="page-scroll" style={s.wrap}>
        <div style={{ ...s.inner, textAlign: 'center', paddingTop: 80 }}>
          <h1 style={{ fontSize: 20, marginBottom: 12, maxWidth: 'none', lineHeight: 1.3 }}>{tr('Already cancelled')}</h1>
          <p style={{ color: 'rgba(var(--ink-rgb), 0.62)', fontSize: 14 }}>{tr('This booking has already been cancelled or has ended.')}</p>
        </div>
      </main>
    );
  }

  if (view === 'done') {
    return (
      <main className="page-scroll" style={s.wrap}>
        <div style={{ ...s.inner, ...s.success }}>
          <div aria-hidden="true" style={{ fontSize: 48, marginBottom: 16 }}>✓</div>
          <h1 style={{ fontSize: 24, fontWeight: 700, marginBottom: 12, maxWidth: 'none' }}>{tr('Booking cancelled')}</h1>
          <p style={{ color: 'rgba(var(--ink-rgb), 0.62)', fontSize: 15, lineHeight: 1.5 }}>
            {[tr('Your booking has been cancelled.'), cancelledText(result), tr('We’ve emailed you a copy.')].filter(Boolean).join(' ')}
          </p>
        </div>
      </main>
    );
  }

  const consequence = cancelConsequence(booking?.cancellation);

  return (
    <main className="page-scroll" style={s.wrap}>
      <div style={s.inner}>
        <h1 style={s.heading}>{tr('Cancel appointment')}</h1>
        <p style={s.sub}>
          {booking?.chosen_time ? formatTime(booking.chosen_time) : ''}
        </p>

        {consequence.text && (
          <div style={consequence.tone === 'good' ? s.good : s.warning}>{consequence.text}</div>
        )}

        {step === 'info' && (
          <>
            {/* Moving is offered first, while the booking can still be moved online. */}
            {booking?.can_reschedule && (
              <div style={s.moveCard}>
                <p style={s.moveTitle}>{tr('Can’t make this time?')}</p>
                <p style={s.moveText}>{tr('You can move your booking to another time instead of cancelling.')}</p>
                <a style={s.moveBtn} href={`/bookings/_/reschedule?id=${encodeURIComponent(id)}&t=${encodeURIComponent(tok)}`}>
                  {tr('Move my booking')}
                </a>
              </div>
            )}
            <button style={s.btnCancel} onClick={() => setStep('confirm')}>
              {tr('Cancel booking')}
            </button>
            <button style={s.btnBack} onClick={() => window.history.back()}>
              {tr('Keep my appointment')}
            </button>
          </>
        )}

        {step === 'confirm' && (
          <>
            <div style={s.confirm}>
              <p style={s.confirmText}>{tr('Are you sure you want to cancel?')}</p>
              <p style={s.confirmSub}>{consequence.tone === 'warn' ? `${tr('Your deposit won’t be refunded.')} ` : ''}{tr('This can’t be undone.')}</p>
              <label htmlFor="cancel-reason" style={s.reasonLabel}>{tr('Why are you cancelling?')} <span style={{ fontWeight: 400, opacity: 0.6 }}>{tr('(optional)')}</span></label>
              <textarea id="cancel-reason" style={s.reason} maxLength={500} rows={3} value={reason} onChange={e => setReason(e.target.value)}
                placeholder={tr('It helps the studio. Only they see it.')} />
              <button
                style={{ ...s.btnCancel, ...(cancelling ? s.btnDisabled : {}) }}
                onClick={handleCancel}
                disabled={cancelling}
              >
                {cancelling ? tr('Cancelling…') : tr('Yes, cancel my booking')}
              </button>
            </div>
            <button style={s.btnBack} onClick={() => setStep('info')}>
              {tr('Go back')}
            </button>
            {error && <p role="alert" style={s.err}>{tr(error)}</p>}
          </>
        )}
      </div>
    </main>
  );
}
