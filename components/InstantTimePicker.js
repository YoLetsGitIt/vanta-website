'use client';

import { useState } from 'react';
import { formatLength, formatMoney, todayIn } from '../lib/booking-instant.mjs';
import { depositCharge, money } from '../lib/booking-fee.mjs';
import { loadMonth, prefetchMonth, timesPlace } from '../lib/open-times.mjs';
import TimeCalendar from './TimeCalendar';
import { gap, tr } from '../lib/i18n.mjs';

// Instant booking: pick an appointment type, then a day and one of the artist's open
// times. info is GET /artists/{id}/instant-booking.
// hideTypes: the appointment was already chosen on an earlier step; only the time is picked here.
export default function InstantTimePicker({ backend, artistId, info, typeId, onType, start, onStart, hideTypes = false }) {
  const zone = info.timezone;
  const place = timesPlace(info);
  const [view, setView] = useState('month');
  const args = { backend, artistId, place, typeId, today: todayIn(zone) };

  return (
    <div>
      <h2 style={st.heading}>{typeId && view === 'month' ? tr('Pick a day') : tr('Pick a time')}</h2>
      {hideTypes ? (() => {
        const chosen = info.types.find(t => t.id === typeId);
        const free = chosen && !(Number(chosen.deposit) > 0);
        return <p style={st.sub}>{chosen ? `${tr('Times for your {appointment} ({length}).', { appointment: chosen.name, length: formatLength(chosen.duration_minutes) })}${gap()}` : ''}{free ? tr('It’s free, so there’s nothing to pay: you’re booked as soon as you confirm.') : info.fee_absorbed ? tr('Your time is held while you pay the deposit.') : tr('Your time is held while you pay the deposit and the platform fee.')}</p>;
      })() : <>
      <p style={st.sub}>{tr('Choose your appointment, then a time.')}{gap()}{info.types.every(t => !(Number(t.deposit) > 0))
        ? tr('There’s nothing to pay: you’re booked as soon as you confirm.')
        : info.fee_absorbed ? tr('A deposit locks in your time; free appointments are booked straight away. Prices below are what you pay now.') : tr('A deposit and the platform fee lock in your time; free appointments are booked straight away. Prices below are what you pay now.')}</p>

      <div style={st.label}>{tr('APPOINTMENT')}</div>
      <div role="radiogroup" aria-label={tr('Appointment')} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {info.types.map(t => {
          const on = t.id === typeId;
          return (
            <button key={t.id} type="button" role="radio" aria-checked={on} style={{ ...st.type, ...(on ? st.typeOn : {}) }}
              onClick={() => { if (!on) { onType(t.id); onStart(''); } }}>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ ...st.typeName, ...(on ? { color: 'var(--paper)' } : {}) }}>{t.name}</span>
                {t.description && (
                  <span style={{ ...st.typeMeta, display: 'block', margin: '2px 0', lineHeight: 1.45, whiteSpace: 'normal', ...(on ? { color: 'rgba(var(--paper-rgb), 0.7)' } : { color: 'rgba(var(--ink-rgb), 0.75)' }) }}>{t.description}</span>
                )}
                <span style={{ ...st.typeMeta, ...(on ? { color: 'rgba(var(--paper-rgb), 0.55)' } : {}) }}>{formatLength(t.duration_minutes)}</span>
              </span>
              {Number(t.deposit) > 0
                ? <span style={{ ...st.typeMeta, ...(on ? { color: 'rgba(var(--paper-rgb), 0.65)' } : {}), flexShrink: 0 }}>{tr('{amount} to book', { amount: money(depositCharge(t.deposit, { fee_absorbed: info.fee_absorbed }).total) })}<span style={{ display: 'block', fontSize: 11, textAlign: 'right' }}>{info.fee_absorbed ? tr('deposit, no platform fee') : tr('{deposit} deposit + {fee} fee', { deposit: formatMoney(t.deposit), fee: money(depositCharge(t.deposit).fee) })}</span></span>
                : <span style={{ ...st.typeMeta, ...(on ? { color: 'rgba(var(--paper-rgb), 0.65)' } : {}), flexShrink: 0 }}>{tr('Free')}<span style={{ display: 'block', fontSize: 11, textAlign: 'right' }}>{tr('no deposit')}</span></span>}
            </button>
          );
        })}
      </div>
      </>}

      {typeId && (
        <div style={{ marginTop: hideTypes ? 4 : 24 }}>
          <TimeCalendar zone={zone} source={`${place}|${typeId}`} start={start} onStart={onStart} onView={setView}
            loadMonth={month => loadMonth({ ...args, month })} prefetch={month => prefetchMonth({ ...args, month })} />
        </div>
      )}
    </div>
  );
}

const st = {
  heading: { fontFamily: 'var(--font-heading)', fontSize: 20, fontWeight: 700, color: 'var(--main)', margin: 0, lineHeight: 1.3 },
  sub: { fontFamily: 'var(--font-body)', fontSize: 13, color: 'rgba(var(--ink-rgb), 0.62)', margin: '6px 0 20px', lineHeight: 1.55 },
  label: { fontFamily: 'var(--font-body)', fontSize: 11, fontWeight: 600, letterSpacing: 0.8, color: 'rgba(var(--ink-rgb), 0.62)', marginBottom: 8 },
  type: { display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', width: '100%', textAlign: 'left', background: 'rgba(var(--ink-rgb), 0.05)', border: '1px solid rgba(var(--ink-rgb), 0.08)', borderRadius: 14, cursor: 'pointer', transition: 'background-color 150ms ease, border-color 150ms ease' },
  typeOn: { background: 'var(--ink)', border: '1px solid var(--ink)' },
  typeName: { display: 'block', fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 600, color: 'var(--main)' },
  typeMeta: { display: 'block', fontFamily: 'var(--font-body)', fontSize: 12, color: 'rgba(var(--ink-rgb), 0.62)', marginTop: 2 },
};
