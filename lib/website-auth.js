import { createClient } from '@supabase/supabase-js';
import { tr } from './i18n.mjs';

// What to show when creating the account fails: the server's own words (plain text or
// {"error": …}), but not its internal faults (5xx), which aren't written for clients.
async function signupProblem(response) {
  const text = (await response.text().catch(() => '')).trim();
  let message = text;
  try { message = JSON.parse(text)?.error || ''; } catch { /* plain text */ }
  if (response.status >= 500) message = '';
  return message || tr('Could not create your account. Please try again.');
}

export const SUPABASE_URL = 'https://aznxvdnpvbcofaqxgmtu.supabase.co';
export const SUPABASE_PUBLIC_KEY = 'sb_publishable_SrxxKBifFjEUF8Is9ipQwQ_HVvvLPn_';
export const BACKEND_URL = 'https://inkspire-backend-xa2a.onrender.com';
const pendingKey = 'vanta.website.oauth';
let client;
const profileRequests = new Map();

export function websiteAuth() {
  client ||= createClient(SUPABASE_URL, SUPABASE_PUBLIC_KEY, { auth: { flowType: 'pkce', detectSessionInUrl: true } });
  return client;
}

export function safeAuthReturn(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) return '/signup';
  const parsed = new URL(value, 'https://www.vanta.tattoo');
  if (parsed.origin !== 'https://www.vanta.tattoo' || !/^\/(signup|bookings|booking|artist)(\/|$)/.test(parsed.pathname)) return '/signup';
  return parsed.pathname + parsed.search;
}

export function pendingWebsiteSignIn() {
  try {
    const data = JSON.parse(sessionStorage.getItem(pendingKey));
    if (!data || !Number.isFinite(data.createdAt) || Date.now() - data.createdAt > 30 * 60 * 1000) return null;
    return { ...data, returnTo: safeAuthReturn(data.returnTo) };
  } catch { return null; }
}

export function clearWebsiteSignIn() { sessionStorage.removeItem(pendingKey); }

export function rememberWebsiteSignIn(termsAccepted, referralCode = '') {
  const pending = { returnTo: safeAuthReturn(location.pathname + location.search), termsAccepted: Boolean(termsAccepted), referralCode: referralCode.trim().toUpperCase(), createdAt: Date.now() };
  sessionStorage.setItem(pendingKey, JSON.stringify(pending));
}

export async function startWebsiteSignIn(provider, termsAccepted, referralCode = '') {
  if (!['apple', 'google'].includes(provider)) throw new Error(tr('Unsupported sign-in option.'));
  rememberWebsiteSignIn(termsAccepted, referralCode);
  const { data, error } = await websiteAuth().auth.signInWithOAuth({ provider, options: { redirectTo: location.origin + '/auth/callback', skipBrowserRedirect: true } });
  if (error || !data.url) throw new Error(tr('Unable to start sign-in. Please try again.'));
  // A configured native identity provider can still lack its web OAuth secret.
  // Check before navigation so a configuration failure leaves email sign-in usable.
  const response = await fetch(data.url, { redirect: 'manual', headers: { apikey: SUPABASE_PUBLIC_KEY } });
  if (response.type !== 'opaqueredirect' && !(response.ok || response.status >= 300 && response.status < 400)) {
    throw new Error(tr('{provider} sign-in is temporarily unavailable. Please use email or try again later.', { provider: provider === 'apple' ? 'Apple' : 'Google' }));
  }
  location.assign(data.url);
}

export function ensureWebsiteProfile(session, termsAccepted) {
  const id = session.user?.id;
  if (profileRequests.has(id)) return profileRequests.get(id);
  const request = ensureWebsiteProfileOnce(session, termsAccepted).finally(() => profileRequests.delete(id));
  profileRequests.set(id, request);
  return request;
}

async function ensureWebsiteProfileOnce(session, termsAccepted) {
  const pending = pendingWebsiteSignIn();
  const referralCode = pending?.referralCode || session.user?.user_metadata?.signup_referral_code || '';
  const headers = { Authorization: `Bearer ${session.access_token}` };
  const existing = await fetch(`${BACKEND_URL}/auth/users/me`, { headers, cache: 'no-store' });
  if (existing.ok) {
    if (pending?.signupProfileId === session.user?.id) {
      await completeWebsiteSignup(session, referralCode);
      clearWebsiteSignIn();
    }
    return existing.json();
  }
  if (existing.status !== 404) throw new Error(tr('Unable to load your Vanta account. Please try again.'));
  if (!termsAccepted) {
    const error = new Error(tr('Please agree to the Terms of Use and Privacy Policy to create your account.'));
    error.needsTerms = true;
    throw error;
  }
  sessionStorage.setItem(pendingKey, JSON.stringify({ ...pending, signupProfileId: session.user?.id, referralCode, termsAccepted: true, createdAt: pending?.createdAt || Date.now() }));
  const metadata = session.user?.user_metadata || {};
  const response = await fetch(`${BACKEND_URL}/auth/users/me`, {
    method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: metadata.full_name || metadata.name || '', accountType: 'user', termsAcceptedVersion: '1.0' }),
  });
  if (!response.ok) throw new Error(tr('Unable to finish creating your Vanta account. Please try again.'));
  const profile = await response.json();
  await completeWebsiteSignup(session, referralCode);
  clearWebsiteSignIn();
  return profile;
}

export async function completeWebsiteSignup(session, code = '') {
  const response = await fetch(`${BACKEND_URL}/referral/signup`, {
    method: 'POST', headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: code.trim().toUpperCase() }),
  });
  if (response.status === 404 && !code) return;
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw new Error(result.error || tr('Unable to complete signup. Please try again.'));
  }
}

// Instant sign-up: the backend creates an already-confirmed account, then we sign in.
// No confirmation email or code. Throws { code: 'exists' } when the email is taken.
export async function createAccountAndSignIn({ email, password, name }) {
  const created = await fetch(`${BACKEND_URL}/users`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim(), password, name: name.trim(), accountType: 'user', termsAcceptedVersion: '1.0' }),
  });
  if (created.status === 409) throw Object.assign(new Error(tr('You already have a Vanta account with this email. Log in with your password.')), { code: 'exists' });
  if (!created.ok) throw new Error(await signupProblem(created));
  const { data, error } = await websiteAuth().auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
  const pending = pendingWebsiteSignIn();
  if (pending && data.session?.user?.id) {
    sessionStorage.setItem(pendingKey, JSON.stringify({ ...pending, signupProfileId: data.session.user.id }));
  }
  if (name.trim()) await websiteAuth().auth.updateUser({ data: { full_name: name.trim(), name: name.trim() } }).catch(() => {});
  return data.session;
}
