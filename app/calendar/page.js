'use client';

// "Add to calendar" from a client's confirmation email: Apple Calendar and others get an
// .ics file; Google and Outlook open with the appointment filled in.
import { Suspense, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import AppShell, { shell } from '../../components/AppShell';
import BrandLoader from '../../components/BrandLoader';
import { appointmentFrom, googleURL, icsFile, outlookURL } from '../../lib/calendar.mjs';
import { dateLocale, tr } from '../../lib/i18n.mjs';
import { useLang } from '../../lib/useLang';

function CalendarInner() {
  const params = useSearchParams();
  const a = useMemo(() => appointmentFrom(params), [params]);

  if (!a) {
    return (
      <AppShell title={tr('Add to calendar')} screenKey="invalid">
        <h1 style={shell.heading}>{tr('This calendar link is incomplete')}</h1>
        <p style={shell.sub}>{tr('Open it again from your confirmation email.')}</p>
      </AppShell>
    );
  }

  const when = a.start.toLocaleString(dateLocale(), {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short',
    ...(a.timeZone ? { timeZone: a.timeZone } : {}),
  });
  const download = () => {
    const blob = new Blob([icsFile(a)], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'vanta-appointment.ics';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const button = { ...shell.secondary, display: 'block', textAlign: 'center', textDecoration: 'none', boxSizing: 'border-box' };

  return (
    <AppShell title={tr('Add to calendar')} screenKey="ok">
      <h1 style={shell.heading}>{tr('Add to your calendar')}</h1>
      <div style={{ ...shell.card, margin: '0 0 24px' }}>
        <p style={{ margin: '0 0 4px', fontWeight: 650, fontSize: 16, color: 'var(--ink)' }}>{a.title}</p>
        <p style={{ margin: 0, fontSize: 15, color: 'rgba(var(--ink-rgb), 0.7)' }}>{when}</p>
        {a.location && <p style={{ margin: '4px 0 0', fontSize: 14, color: 'rgba(var(--ink-rgb), 0.55)' }}>{a.location}</p>}
      </div>
      <div style={{ display: 'grid', gap: 10 }}>
        <button type="button" style={{ ...shell.primary }} onClick={download}>{tr('Apple Calendar or other calendar app')}</button>
        <a style={button} href={googleURL(a)} target="_blank" rel="noopener noreferrer">{tr('Google Calendar')}</a>
        <a style={button} href={outlookURL(a)} target="_blank" rel="noopener noreferrer">{tr('Outlook')}</a>
      </div>
      <p style={{ ...shell.note, marginTop: 16 }}>{tr('The calendar file includes a reminder the day before.')}</p>
    </AppShell>
  );
}

export default function CalendarPage() {
  useLang();
  return (
    <Suspense fallback={<BrandLoader />}>
      <CalendarInner />
    </Suspense>
  );
}
