// Amounts in the currency of the studio being booked: "$50.00" in Australia, "£50.00" in
// London, "¥5,000" in Tokyo. A page sets its currency once it knows the booking or artist
// (the server sends it as currency); until then, and for anything unknown, it's AUD.

let pageCurrency = 'AUD';

// Sets the currency amounts on this page are in ("GBP"); anything else is ignored.
export function setPageCurrency(code) {
  if (typeof code === 'string' && /^[A-Za-z]{3}$/.test(code)) pageCurrency = code.toUpperCase();
}

export function currentCurrency() {
  return pageCurrency;
}

// short: whole amounts without decimals ("$150", but "$150.50").
export function formatAmount(amount, { currency = pageCurrency, short = false } = {}) {
  const n = Number(amount) || 0;
  try {
    const digits = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits;
    const whole = short && Number.isInteger(Math.round(n * 10 ** digits) / 10 ** digits);
    return new Intl.NumberFormat('en', {
      style: 'currency', currency, currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: whole ? 0 : digits, maximumFractionDigits: whole ? 0 : digits,
    }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
}
