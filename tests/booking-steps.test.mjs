import test from 'node:test';
import assert from 'node:assert/strict';
import { stepNeeds, zoneName, clockTime, localClock, windowLabel } from '../lib/booking-steps.mjs';
import { setLang } from '../lib/i18n.mjs';

const form = (asked = [], required = []) => ({
  asks: key => asked.includes(key) || required.includes(key),
  needs: key => required.includes(key),
});

const design = (over = {}) => ({
  ...form([], ['design_details', 'body_location', 'color', 'image_paths']),
  isPiercing: false, designDetails: '', bodyLocations: [], tattooSize: '', skinTone: '', colourStyle: '', photoCount: 0, notes: '',
  ...over,
});

test('appointment step asks for a choice until one is made', () => {
  assert.deepEqual(stepNeeds(0, { types: [{ id: 1 }], chosenType: null, sessionType: 'tattoo' }), ['An appointment']);
  assert.deepEqual(stepNeeds(0, { types: [{ id: 1 }], chosenType: { id: 1 }, sessionType: 'tattoo' }), []);
  assert.deepEqual(stepNeeds(0, { types: [], sessionType: '' }), ['Tattoo or piercing']);
});

test('design step lists each required answer that is missing, in order', () => {
  assert.deepEqual(stepNeeds(1, design()), ['A description of your design', 'Placement', 'Black & grey or colour', 'A reference photo']);
  assert.deepEqual(stepNeeds(1, design({ designDetails: 'swallow', bodyLocations: ['Forearm'], colourStyle: 'Color', photoCount: 1 })), []);
});

test('a piercing always needs details and placement, never tattoo-only answers', () => {
  assert.deepEqual(stepNeeds(1, design({ ...form(), isPiercing: true })), ['Piercing details', 'Placement']);
});

const time = (over = {}) => ({
  ...form(['availability_windows'], ['availability_windows']),
  instantMode: false, studios: [], selectedStudio: null, windows: [], schedule: [], restrictSchedule: false, pushToLater: false, earliestDate: '',
  ...over,
});

test('time step: availability, a later start date, or a studio first', () => {
  assert.deepEqual(stepNeeds(2, time()), ['When you’re available (drag on the grid)']);
  assert.deepEqual(stepNeeds(2, time({ windows: [{ dayOfWeek: 1, startTime: '10:00', endTime: '12:00' }] })), []);
  assert.deepEqual(stepNeeds(2, time({ pushToLater: true })), ['Your first available day']);
  assert.deepEqual(stepNeeds(2, time({ pushToLater: true, earliestDate: '2027-01-10' })), []);
  assert.deepEqual(stepNeeds(2, time({ studios: [{ id: 'a' }, { id: 'b' }] })), ['A studio']);
  assert.deepEqual(stepNeeds(2, time({ ...form(['availability_windows'], []) })), []);
  assert.deepEqual(stepNeeds(2, time({ instantMode: true, instantChoice: { id: 1 }, instantStart: '' })), ['A time']);
});

test('time step: windows outside the artist hours are called out', () => {
  const schedule = [{ day_of_week: 1, start_time: '10:00', end_time: '18:00' }];
  assert.deepEqual(stepNeeds(2, time({ restrictSchedule: true, schedule, windows: [{ dayOfWeek: 2, startTime: '10:00', endTime: '12:00' }] })), ['Times inside the artist’s hours']);
});

const contact = (over = {}) => ({
  ...form(),
  first: '', last: '', email: '', phoneCountry: 'AU', phone: '', guest: true, dob: '', session: null, createAccount: true, password: '', allergies: '', address: '',
  ...over,
});

test('contact step names every missing field, and the account password', () => {
  assert.deepEqual(stepNeeds(3, contact()), ['First name', 'Last name', 'Email', 'Mobile number', 'Date of birth', 'A password (8+ characters), or untick Create a Vanta account']);
  const done = { first: 'Jamie', last: 'Rivers', email: 'jamie@example.com', phone: '412345678', dob: '1990-05-05', password: 'secret12' };
  assert.deepEqual(stepNeeds(3, contact(done)), []);
  assert.deepEqual(stepNeeds(3, contact({ ...done, createAccount: false, password: '' })), []);
  assert.deepEqual(stepNeeds(3, contact({ ...done, email: 'jamie@gmail' })), ['A valid email address']);
  assert.deepEqual(stepNeeds(3, contact({ ...done, phone: '12' })), ['A valid mobile number']);
});

test('signed-in clients need no password and may leave the phone empty', () => {
  assert.deepEqual(stepNeeds(3, contact({ first: 'J', last: 'R', email: 'j@example.com', guest: false, session: {}, password: '' })), []);
});

test('times and time zones read naturally', () => {
  assert.equal(zoneName('Australia/Sydney'), 'Sydney time');
  assert.equal(zoneName('America/Los_Angeles'), 'Los Angeles time');
  assert.equal(zoneName(''), '');
  assert.equal(clockTime('15:30'), '3:30pm');
  assert.equal(clockTime('09:00'), '9am');
  assert.equal(clockTime('12:00'), '12pm');
  assert.equal(clockTime('00:00'), '12am');
  assert.equal(windowLabel('10:30', '15:30'), '10:30am – 3:30pm');
});

test('availability times use the visitor clock outside English', () => {
  assert.equal(localClock('15:30'), '3:30pm');
  setLang('ja');
  try {
    assert.equal(localClock('15:30'), '15:30');
    assert.equal(windowLabel('10:00', '15:00'), '10時 – 15時');
    assert.equal(localClock('24:00'), '24時');
  } finally { setLang('en'); }
  assert.equal(windowLabel('10:30', '15:30'), '10:30am – 3:30pm');
});
