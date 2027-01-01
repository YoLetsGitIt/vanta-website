import test from 'node:test';
import assert from 'node:assert/strict';
import { formatAmount, setPageCurrency, currentCurrency } from '../lib/money.mjs';
import { COUNTRIES, countriesByName, fullPhone, splitPhone, validPhone } from '../lib/booking-contact.mjs';

test('amounts are written in the studio\'s currency', () => {
  assert.equal(formatAmount(50, { currency: 'AUD' }), '$50.00');
  assert.equal(formatAmount(150, { currency: 'AUD', short: true }), '$150');
  assert.equal(formatAmount(150.5, { currency: 'AUD', short: true }), '$150.50');
  assert.equal(formatAmount(12.5, { currency: 'GBP' }), '£12.50');
  assert.equal(formatAmount(5000, { currency: 'JPY' }), '¥5,000');
  assert.equal(formatAmount(20, { currency: 'nope' }), 'nope 20.00');
});

test('a page follows the currency it was given, and ignores junk', () => {
  setPageCurrency('gbp');
  assert.equal(currentCurrency(), 'GBP');
  assert.equal(formatAmount(10), '£10.00');
  setPageCurrency(undefined);
  setPageCurrency('pounds');
  assert.equal(currentCurrency(), 'GBP');
  setPageCurrency('AUD');
});

test('clients from any country can give their phone number', () => {
  assert.ok(COUNTRIES.length > 200);
  assert.equal(COUNTRIES[0].code, 'AU');
  assert.ok(validPhone('SE', '070-123 45 67'));
  assert.equal(fullPhone('SE', '070-123 45 67'), '+46 701 234 567');
  assert.equal(splitPhone('+46 70 123 45 67').code, 'SE');
  assert.equal(splitPhone('+852 1234 5678').code, 'HK');
  const ordered = countriesByName(c => c.code);
  assert.equal(ordered[0].code, 'AU');
  assert.equal(new Set(ordered.map(c => c.code)).size, ordered.length);
});
