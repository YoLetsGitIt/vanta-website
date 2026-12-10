import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appointmentFrom, googleURL, icsFile } from '../lib/calendar.mjs';

const link = new URLSearchParams({ title: 'Appointment at Ink, Co; Lab', start: '2026-12-17T04:30:00Z', end: '2026-12-17T06:00:00Z', location: 'Ink Lab', tz: 'Australia/Sydney' });

test('an email calendar link becomes an appointment', () => {
  const a = appointmentFrom(link);
  assert.equal(a.start.toISOString(), '2026-12-17T04:30:00.000Z');
  assert.equal(a.timeZone, 'Australia/Sydney');
  assert.equal(appointmentFrom(new URLSearchParams({ start: 'x', end: 'y' })), null);
  assert.equal(appointmentFrom(new URLSearchParams({ start: '2026-12-17T06:00:00Z', end: '2026-12-17T04:00:00Z' })), null);
});

test('the .ics file has the times in UTC and escapes text', () => {
  const ics = icsFile(appointmentFrom(link), new Date('2026-12-10T00:00:00Z'));
  assert.match(ics, /DTSTART:20261217T043000Z\r\n/);
  assert.match(ics, /DTEND:20261217T060000Z\r\n/);
  assert.match(ics, /SUMMARY:Appointment at Ink\\, Co\; Lab\r\n/);
  assert.match(ics, /TRIGGER:-P1D/);
});

test('Google Calendar gets the same times', () => {
  assert.match(googleURL(appointmentFrom(link)), /dates=20261217T043000Z%2F20261217T060000Z/);
});
