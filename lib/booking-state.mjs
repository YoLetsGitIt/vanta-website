import { tr } from './i18n.mjs';

export const bookingHeaders = {
  'X-Booking-Statuses': 'v2',
  'X-Booking-Session-Types': 'v2',
};

export function proposalTimes(booking, now = Date.now()) {
  return [...new Set([
    booking?.proposed_time_primary, booking?.proposed_time_alt1, booking?.proposed_time_alt2,
  ].filter(time => time && Number.isFinite(Date.parse(time)) && Date.parse(time) > now))];
}

export function proposalState(booking, now = Date.now()) {
  if (!['pending', 'proposed'].includes(booking?.status)) return 'unavailable';
  if (booking.user_response_deadline && Date.parse(booking.user_response_deadline) <= now) return 'expired';
  return proposalTimes(booking, now).length ? 'selecting' : 'unavailable';
}

export function bookingReceipt(booking) {
  const paid = Boolean(booking?.deposit_paid_at || booking?.deposit_confirmed_at);
  if (booking?.status === 'confirmed' || booking?.status === 'completed') {
    return {
      title: booking.status === 'completed' ? tr('Appointment completed') : tr('Booking confirmed'),
      message: paid ? tr('Your deposit has been received.') : booking.deposit_required
        ? tr('Your appointment is confirmed. A deposit payment has not been recorded yet.')
        : tr('Your appointment is confirmed. No deposit is required.'),
    };
  }
  if (['awaiting_payment', 'awaiting_deposit'].includes(booking?.status)) {
    return { title: tr('Waiting for payment confirmation'), message: tr('Your deposit has not been confirmed yet. If you just paid, check again in a moment.') };
  }
  if (booking?.status === 'requires_confirmation') {
    return { title: tr('Appointment requested'), message: paid ? tr('Your deposit has been received. Your artist still needs to confirm the appointment.') : tr('Your artist still needs to confirm the appointment.') };
  }
  return { title: tr('Booking not confirmed'), message: tr('This appointment is not confirmed. Check your booking or contact your artist.') };
}

// The backend distinguishes confirmation from an outstanding manual-booking deposit.
export function hasPayableDeposit(booking) {
  if (booking?.deposit_paid_at || booking?.deposit_confirmed_at) return false;
  if (!booking?.deposit_required || !(Number(booking.deposit_amount) > 0)) return false;
  return booking.deposit_payable === true || (booking.deposit_payable == null && booking.status === 'awaiting_payment');
}
