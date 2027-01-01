import test from 'node:test';
import assert from 'node:assert/strict';
import { AUSTRALIA, feeExample, feeText, gstNote, planAmount, planAmountCents, plansFrom, withArticle } from '../lib/planPrices.mjs';

test('plan prices say their currency', () => {
  assert.equal(planAmount(20, 'AUD'), 'A$20');
  assert.equal(planAmount(20, 'USD'), 'US$20');
  assert.equal(planAmount(20, 'GBP'), '£20');
  assert.equal(planAmount(2100, 'JPY'), '¥2,100');
  assert.equal(planAmount(0.5, 'USD'), 'US$0.50');
  assert.equal(planAmount(24, 'NZD'), 'NZ$24');
});

test('the server answer, or Australia', () => {
  assert.deepEqual(plansFrom(undefined), { ...AUSTRALIA });
  const us = plansFrom({ country: 'US', pro: { price: 20, currency: 'USD', plus_gst: false }, studio: { base_seats: 6, base: 60, extra: 15, currency: 'USD', plus_gst: false }, booking_fee: { percent: 3, fixed: 0.5, currency: 'USD' } });
  assert.equal(`${planAmount(us.pro.price, us.pro.currency)} a month${gstNote(us.pro)}`, 'US$20 a month');
  assert.equal(`${planAmount(AUSTRALIA.pro.price, AUSTRALIA.pro.currency)} a month${gstNote(AUSTRALIA.pro)}`, 'A$20 a month + GST');
  // A half answer keeps the Australian parts it's missing.
  assert.deepEqual(plansFrom({ pro: { price: 20, currency: 'USD', plus_gst: false } }).studio, AUSTRALIA.studio);
});

test('booking fee and an example deposit where the studio is', () => {
  assert.equal(feeText(AUSTRALIA.booking_fee), '3% + A$0.50');
  assert.deepEqual(feeExample(AUSTRALIA), { deposit: 'A$100', total: 'A$103.50', amounts: { deposit: 100, fee: 3.5, total: 103.5 } });
  const us = plansFrom({ studio: { base: 60, extra: 15, currency: 'USD', plus_gst: false }, booking_fee: { percent: 3, fixed: 0.5, currency: 'USD' } });
  assert.deepEqual(feeExample(us), { deposit: 'US$100', total: 'US$103.50', amounts: { deposit: 100, fee: 3.5, total: 103.5 } });
  const japan = plansFrom({ studio: { base: 6300, extra: 1600, currency: 'JPY', plus_gst: false }, booking_fee: { percent: 3, fixed: 50, currency: 'JPY' } });
  assert.equal(feeText(japan.booking_fee), '3% + ¥50');
  assert.deepEqual(feeExample(japan), { deposit: '¥10,000', total: '¥10,350', amounts: { deposit: 10000, fee: 350, total: 10350 } });
  assert.equal(feeText({ percent: 3, fixed: 0, currency: 'KWD' }), '3%');
  assert.equal(feeExample(plansFrom({ studio: { base: 60, extra: 15, currency: 'AUD' }, booking_fee: { percent: 3, fixed: 0, currency: 'TRY' } })), null);
});

test('a or an, as the amount is read', () => {
  assert.equal(withArticle('A$100'), 'an A$100');
  assert.equal(withArticle('US$100'), 'a US$100');
  assert.equal(withArticle('£100'), 'a £100');
  assert.equal(withArticle('¥10,000'), 'a ¥10,000');
  assert.equal(withArticle('NZ$100'), 'an NZ$100');
});

test('worked examples show all the cents', () => {
  assert.equal(planAmountCents(100, 'AUD'), 'A$100.00');
  assert.equal(planAmountCents(3.5, 'USD'), 'US$3.50');
  assert.equal(planAmountCents(10350, 'JPY'), '¥10,350');
});
