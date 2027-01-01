// What Vanta Pro and Vanta Studio cost where a visitor is, and the booking fee clients pay
// there, as the server says (GET /public/plans). In Australia: Vanta Pro A$20 a month,
// Vanta Studio A$60 for up to 6 artists and A$15 for each one after that, plus GST, and a
// booking fee of 3% + A$0.50. Elsewhere in the local currency with no tax added: US$20,
// US$60 + US$15 in the US, ¥2,100 and ¥6,300 + ¥1,600 in Japan. Until the server answers,
// and if it can't, the Australian prices.

export const AUSTRALIA = Object.freeze({
  country: 'AU',
  pro: Object.freeze({ price: 20, currency: 'AUD', plus_gst: true }),
  studio: Object.freeze({ base_seats: 6, base: 60, extra: 15, currency: 'AUD', plus_gst: true }),
  booking_fee: Object.freeze({ percent: 3, fixed: 0.5, currency: 'AUD' }),
});

// The browser's time zone ("Europe/London"): roughly where the visitor is.
export function browserTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
}

// A price with its currency unmistakable: "A$60", "US$60", "£60", "¥6,300", "US$0.50",
// "SGD 20". Whole amounts without decimals.
export function planAmount(amount, currency = 'AUD') {
  const n = Number(amount) || 0;
  try {
    const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits;
    const whole = Math.abs(Math.round(n * 10 ** digits) % 10 ** digits) === 0;
    const text = new Intl.NumberFormat('en', {
      style: 'currency', currency, currencyDisplay: 'symbol',
      minimumFractionDigits: whole ? 0 : digits, maximumFractionDigits: whole ? 0 : digits,
    }).format(n);
    return currency.toUpperCase() === 'USD' ? text.replace('$', 'US$') : text;
  } catch {
    return `${currency} ${n}`;
  }
}

// A price with all its cents, for worked examples: "A$100.00", "US$3.50", "¥10,350".
export function planAmountCents(amount, currency = 'AUD') {
  const n = Number(amount) || 0;
  try {
    const text = new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'symbol' }).format(n);
    return currency.toUpperCase() === 'USD' ? text.replace('$', 'US$') : text;
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
}

// The plans from a /public/plans answer, the Australian ones for anything missing.
export function plansFrom(data) {
  const { pro, studio, booking_fee: fee } = data ?? {};
  return {
    country: typeof data?.country === 'string' ? data.country : AUSTRALIA.country,
    pro: pro && typeof pro.currency === 'string' && Number(pro.price) > 0 ? { ...AUSTRALIA.pro, ...pro } : AUSTRALIA.pro,
    studio: studio && typeof studio.currency === 'string' && Number(studio.base) > 0 ? { ...AUSTRALIA.studio, ...studio } : AUSTRALIA.studio,
    booking_fee: fee && typeof fee.currency === 'string' && Number(fee.percent) >= 0 ? { ...AUSTRALIA.booking_fee, ...fee } : AUSTRALIA.booking_fee,
  };
}

// "+ GST" after a price in Australia, nothing elsewhere.
export const gstNote = plan => (plan?.plus_gst ? ' + GST' : '');

// The booking fee: "3% + A$0.50", "3% + US$0.50", or "3%" where it has no fixed part.
export function feeText(fee = AUSTRALIA.booking_fee) {
  const fixed = Number(fee.fixed) || 0;
  return fixed > 0 ? `${fee.percent}% + ${planAmount(fixed, fee.currency)}` : `${fee.percent}%`;
}

// An example deposit where the studio is and what the client pays on it (A$100 →
// A$103.50, US$100 → US$103.50, ¥10,000 → ¥10,350): 100 of the plan's currency, scaled
// like the plan price, to one significant figure. null where deposits are in a currency
// plans aren't charged in.
export function feeExample({ studio, booking_fee: fee } = AUSTRALIA) {
  if (!studio || !fee || studio.currency !== fee.currency) return null;
  const raw = 100 * (Number(studio.base) / AUSTRALIA.studio.base);
  if (!(raw > 0)) return null;
  const step = 10 ** Math.floor(Math.log10(raw));
  const deposit = Math.round(raw / step) * step;
  let digits = 2;
  try { digits = new Intl.NumberFormat('en', { style: 'currency', currency: fee.currency }).resolvedOptions().maximumFractionDigits; } catch { /* two */ }
  const p = 10 ** digits;
  const total = Math.round((deposit * (1 + fee.percent / 100) + (Number(fee.fixed) || 0)) * p) / p;
  return { deposit: planAmount(deposit, fee.currency), total: planAmount(total, fee.currency), amounts: { deposit, fee: Math.round((total - deposit) * p) / p, total } };
}

// "a" or "an" before an amount, as it's read aloud: "an A$100" (ay), "a US$100" (you),
// "a £100", "an NZ$100" (en).
export const withArticle = amount => `${/^[AEFHILMNORSX]/.test(amount) ? 'an' : 'a'} ${amount}`;
