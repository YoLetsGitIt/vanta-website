import test from 'node:test';
import assert from 'node:assert/strict';
import { offeredTypes, sessionTypeFor, sessionChoicesFor } from '../lib/booking-types.mjs';

const small = { id: 'a', name: 'Small tattoo', duration_minutes: 120, deposit: 50 };
const half = { id: 'b', name: 'Half day', duration_minutes: 270, deposit: 50 };

test('instant booking offers the bookable types; a request offers every type set up', () => {
  assert.deepEqual(offeredTypes({ types: [small], booking_types: [small, half] }, true), [small]);
  assert.deepEqual(offeredTypes({ types: [], booking_types: [small, half] }, false), [small, half]);
});

test('no types set up (or an older server): no types are offered', () => {
  assert.deepEqual(offeredTypes({ types: [] }, false), []);
  assert.deepEqual(offeredTypes(null, false), []);
});

test('a type is saved as a tattoo or a piercing, never a size', () => {
  assert.equal(sessionTypeFor(small, 'tattoo'), 'tattoo');
  assert.equal(sessionTypeFor(half, 'tattoo'), 'tattoo');
  assert.equal(sessionTypeFor({ name: 'Full day', duration_minutes: 480 }, 'tattoo'), 'tattoo');
  assert.equal(sessionTypeFor({ name: 'Lobe', duration_minutes: 30 }, 'piercing'), 'piercing');
  assert.equal(sessionTypeFor({ name: 'Helix piercing', duration_minutes: 30 }, 'both'), 'piercing');
  assert.equal(sessionTypeFor({ name: 'Flash', duration_minutes: 60 }, 'both'), 'tattoo');
});

test('without types the client chooses only between what the artist does', () => {
  assert.deepEqual(sessionChoicesFor('tattoo'), ['tattoo']);
  assert.deepEqual(sessionChoicesFor(undefined), ['tattoo']);
  assert.deepEqual(sessionChoicesFor('piercing'), ['piercing']);
  assert.deepEqual(sessionChoicesFor('both'), ['tattoo', 'piercing']);
});
