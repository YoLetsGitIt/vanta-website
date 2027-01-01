// Wording for the cancellation policy on the client's cancel and reschedule pages.
// Rules: "Vanta booking fee" only, never "card fee", "surcharge" or "processing".

import { dateLocale, tr } from '../../../lib/i18n.mjs';
import { formatAmount } from '../../../lib/money.mjs';

export const BACKEND_URL = 'https://inkspire-backend-xa2a.onrender.com';

export function money(n) {
  return formatAmount(n, { short: true });
}

export function noticeText(hours) {
  if (hours === 168) return tr('{n} days', { n: 7 });
  if (hours % 24 === 0 && hours > 48) return tr('{n} days', { n: hours / 24 });
  return tr('{n} hours', { n: hours });
}

export function formatWhen(iso, timeZone) {
  return new Date(iso).toLocaleString(dateLocale(), {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    hour: 'numeric', minute: '2-digit', hour12: true, ...(timeZone ? { timeZone } : {}),
  });
}

// What cancelling now does, from the manage endpoint's `cancellation` preview.
// Returns { tone: 'good' | 'warn' | null, text }.
export function cancelConsequence(p) {
  if (!p) return { tone: null, text: '' };
  const notice = noticeText(p.policy?.window_hours ?? 48);
  if (p.deposit === 'refund') {
    if (p.paid_through_vanta) {
      if (p.fee_absorbed) return { tone: 'good', text: tr('You’ll get your {amount} deposit back. Refunds usually reach your account within 5–10 business days.', { amount: money(p.refund_amount) }) };
      return { tone: 'good', text: tr('You’ll get your {amount} deposit back. The Vanta booking fee isn’t refunded. Refunds usually reach your account within 5–10 business days.', { amount: money(p.refund_amount) }) };
    }
    return { tone: 'good', text: tr('You paid your {amount} deposit straight to the studio, so they’ll send it back to you.', { amount: money(p.refund_amount) }) };
  }
  if (p.deposit === 'kept') {
    if (p.late) {
      return { tone: 'warn', text: tr('It’s less than {notice} before your appointment, so under the cancellation policy your {amount} deposit won’t be refunded.', { notice, amount: money(p.deposit_amount) }) };
    }
    return { tone: 'warn', text: tr('Your {amount} deposit is non-refundable under the cancellation policy you agreed to when booking.', { amount: money(p.deposit_amount) }) };
  }
  if (p.no_show) {
    return { tone: 'warn', text: tr('It’s less than {notice} before your appointment, so cancelling now counts as a missed appointment.', { notice }) };
  }
  return { tone: null, text: '' };
}

// After cancelling, from the client-cancel response.
export function cancelledText(r) {
  switch (r?.deposit) {
    case 'refunded':
      return tr('Your {amount} deposit has been refunded. It usually reaches your account within 5–10 business days.', { amount: money(r.refund_amount) });
    case 'refunded_full':
      return tr('Everything you paid ({amount}) has been refunded.', { amount: money(r.refund_amount) });
    case 'owed':
      return tr('The studio will send your {amount} deposit back to you.', { amount: money(r.refund_amount) });
    case 'kept':
      return tr('Your deposit has not been refunded, under the cancellation policy.');
    default:
      return r?.status === 'completed' ? tr('Because it was close to your appointment, it counts as a missed appointment.') : '';
  }
}
