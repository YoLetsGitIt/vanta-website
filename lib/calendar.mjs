// "Add to calendar" for a booked appointment, from the link in a client's email
// (vanta.tattoo/calendar?title=&start=&end=&location=&tz=). Everything is in the link:
// no booking details are looked up.

// The appointment from the link's query, or null when it's incomplete.
export function appointmentFrom(params) {
  const start = new Date(params.get('start') || '');
  const end = new Date(params.get('end') || '');
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return null;
  const clip = (v, n) => String(v || '').slice(0, n);
  return { title: clip(params.get('title'), 200) || 'Tattoo appointment', start, end, location: clip(params.get('location'), 300), timeZone: clip(params.get('tz'), 64) };
}

const stamp = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

// Text for an .ics value: backslashes, commas, semicolons and new lines escaped.
const icsText = v => String(v).replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

// An .ics file (Apple Calendar, Outlook and most others), with a reminder a day before.
export function icsFile(a, now = new Date()) {
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Vanta//Booking//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${stamp(a.start)}-${Math.abs(hash(a.title + a.location))}@vanta.tattoo`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(a.start)}`,
    `DTEND:${stamp(a.end)}`,
    `SUMMARY:${icsText(a.title)}`,
    ...(a.location ? [`LOCATION:${icsText(a.location)}`] : []),
    'BEGIN:VALARM', 'TRIGGER:-P1D', 'ACTION:DISPLAY', `DESCRIPTION:${icsText(a.title)}`, 'END:VALARM',
    'END:VEVENT', 'END:VCALENDAR',
  ];
  return lines.join('\r\n') + '\r\n';
}

function hash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return h;
}

export function googleURL(a) {
  const q = new URLSearchParams({ action: 'TEMPLATE', text: a.title, dates: `${stamp(a.start)}/${stamp(a.end)}` });
  if (a.location) q.set('location', a.location);
  if (a.timeZone) q.set('ctz', a.timeZone);
  return `https://calendar.google.com/calendar/render?${q}`;
}

export function outlookURL(a) {
  const q = new URLSearchParams({ path: '/calendar/action/compose', rru: 'addevent', subject: a.title, startdt: a.start.toISOString(), enddt: a.end.toISOString() });
  if (a.location) q.set('location', a.location);
  return `https://outlook.live.com/calendar/0/deeplink/compose?${q}`;
}
