import { msg } from './i18n.mjs';

// What the artist sees on vanta.tattoo/artist/account after Stripe (setting up or managing
// Vanta Pro) or connecting a mailbox from the Vanta app: [title, body].
const MAILBOX = {
  connected: [msg('Mailbox connected'), msg('Client emails can now come from your own address.')],
  cancelled: [msg('Mailbox not connected'), msg('You cancelled before connecting. Nothing has changed.')],
  access_expired: [msg('Mailbox not connected'), msg('Vanta Pro has ended, so a mailbox can’t be connected.')],
  unavailable: [msg('Mailbox not connected'), msg('Mailbox connections aren’t available right now. Please try again later.')],
};

export function returnMessage(params) {
  const checkout = params.get('checkout');
  const mailbox = params.get('mailbox');
  if (checkout === 'success') return [msg('You’re subscribed to Vanta Pro'), msg('Go back to the Vanta app. Pro turns on as soon as your payment is confirmed, usually within a minute.')];
  if (checkout === 'cancelled') return [msg('No subscription was set up'), msg('You haven’t been charged. You can set up Vanta Pro any time in the Vanta app.')];
  if (params.get('portal') === 'done') return [msg('Your plan is up to date'), msg('Go back to the Vanta app to see your Vanta Pro plan.')];
  if (mailbox) return MAILBOX[mailbox] || [msg('Mailbox not connected'), msg('Something went wrong connecting your mailbox. Go back to the Vanta app and try again.')];
  return [msg('Vanta Pro is in the app'), msg('Set up and manage Vanta Pro in the Vanta app, under Settings → Vanta Pro.')];
}
