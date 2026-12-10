'use client';

import { useEffect, useState } from 'react';
import SocialSignIn from '../../components/SocialSignIn';
import { websiteAuth, ensureWebsiteProfile, rememberWebsiteSignIn, createAccountAndSignIn } from '../../lib/website-auth';
import { validEmail, EMAIL_ERROR } from '../../lib/email.mjs';
import { tr } from '../../lib/i18n.mjs';
import { trParts, useLang } from '../../lib/useLang';

const field = { display: 'block', width: '100%', minWidth: 0, boxSizing: 'border-box', minHeight: 48, padding: '12px 14px', border: '1px solid var(--border-strong)', borderRadius: 12, background: 'var(--surface-raised)', color: 'var(--ink)', fontSize: 16 };

export default function SignupPage() {
  useLang();
  const [mode, setMode] = useState('signup');
  const [referralCode, setReferralCode] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [session, setSession] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const parameters = new URLSearchParams(location.search);
    if (parameters.get('mode') === 'login') setMode('login');
    const incomingCode = parameters.get('ref') || parameters.get('code');
    if (incomingCode && /^[A-Z0-9]{6}$/i.test(incomingCode)) setReferralCode(incomingCode.toUpperCase());
    async function restore(value) {
      if (!value) { setSession(null); return; }
      try { await ensureWebsiteProfile(value, false); setSession(value); }
      catch (error) {
        if (error.needsTerms) location.assign('/auth/callback');
        else setError(error.message);
      }
    }
    websiteAuth().auth.getSession().then(({ data }) => restore(data.session));
    const { data } = websiteAuth().auth.onAuthStateChange((_event, value) => { setTimeout(() => restore(value), 0); });
    return () => data.subscription.unsubscribe();
  }, []);

  async function submit(event) {
    event.preventDefault(); setError('');
    if (!validEmail(email)) { setError(tr(EMAIL_ERROR)); return; }
    if (mode === 'signup' && !accepted) { setError('Please agree to the Terms of Use and Privacy Policy.'); return; }
    setBusy(true);
    try {
      let result;
      if (mode === 'signup') {
        rememberWebsiteSignIn(accepted, referralCode);
        try {
          const session = await createAccountAndSignIn({ email, password, name });
          result = { data: { session }, error: null };
        } catch (error) {
          if (error.code === 'exists') setMode('login');
          throw error;
        }
      } else {
        result = await websiteAuth().auth.signInWithPassword({ email: email.trim(), password });
      }
      if (result.error) throw result.error;
      if (mode === 'signup' && name.trim()) await websiteAuth().auth.updateUser({ data: { full_name: name.trim(), name: name.trim() } }).catch(() => {});
      await ensureWebsiteProfile(result.data.session, accepted);
      setSession(result.data.session);
    } catch (error) { setError(error.message || tr('Unable to sign in. Please try again.')); }
    finally { setBusy(false); }
  }

  return <main style={{ height: '100dvh', overflow: 'auto', boxSizing: 'border-box', background: 'var(--page)', color: 'var(--ink)', padding: '40px 24px 64px' }}>
    <div style={{ maxWidth: 440, margin: '0 auto' }}>
      <a href="/" style={{ color: 'var(--text-soft)' }}>← Vanta</a>
      {session ? <>
        <h1 style={{ marginTop: 32 }}>{tr('You’re signed in')}</h1>
        <p style={{ lineHeight: 1.6 }}>{tr('Use your Vanta account to book with artists and keep your appointments together.')}</p>
        <p style={{ color: 'var(--text-soft)', overflowWrap: 'anywhere' }}>{session.user?.email}</p>
        <p><a href="/artists" style={{ color: 'var(--ink)' }}>{tr('Explore Vanta for artists')}</a></p>
        <p><a href="https://apps.apple.com/au/app/vanta-find-your-next-tattoo/id6760996738" style={{ color: 'var(--ink)' }}>{tr('Get Vanta for iPhone')}</a></p>
        <button type="button" onClick={async () => { await websiteAuth().auth.signOut(); setSession(null); }} style={{ minHeight: 44, padding: '8px 16px', borderRadius: 10 }}>{tr('Sign out')}</button>
      </> : <>
        <h1 style={{ marginTop: 32 }}>{mode === 'signup' ? tr('Create your Vanta account') : tr('Welcome back')}</h1>
        <p style={{ color: 'var(--text-soft)', lineHeight: 1.6 }}>{tr('Book with your artist and manage your appointments.')}</p>
        <div style={{ display: 'flex', gap: 12, margin: '24px 0' }}>
          {['signup', 'login'].map(value => <button type="button" key={value} aria-pressed={mode === value} onClick={() => { setMode(value); setError(''); }} style={{ minHeight: 44, flex: 1, padding: 12, borderRadius: 12, border: '1px solid var(--border-strong)', background: mode === value ? 'var(--ink)' : 'transparent', color: mode === value ? 'var(--page)' : 'var(--ink)' }}>{value === 'signup' ? tr('Create account') : tr('Log in')}</button>)}
        </div>
        <form onSubmit={submit} style={{ display: 'grid', gap: 16 }}>
          {mode === 'signup' && <label>{tr('Name')}<input style={field} autoComplete="name" value={name} onChange={e => setName(e.target.value)} /></label>}
          {mode === 'signup' && <label>{tr('Artist referral code (optional)')}<input style={field} value={referralCode} onChange={event => setReferralCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))} autoComplete="off" maxLength={6} pattern="[A-Z0-9]{6}" /></label>}
          <label>{tr('Email')}<input style={field} type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required /></label>
          <label>{tr('Password')}<input style={field} type="password" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} value={password} onChange={e => setPassword(e.target.value)} required minLength={6} /></label>
          {mode === 'signup' && <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, lineHeight: 1.6 }}><input type="checkbox" style={{ width: 18, minWidth: 18, maxWidth: 18, height: 18, flex: '0 0 18px', marginTop: 4, padding: 0 }} checked={accepted} onChange={e => setAccepted(e.target.checked)} /><span>{trParts('I agree to the {terms} and {privacy}.', { terms: <a href="/terms" style={{ color: 'var(--ink)' }}>{tr('Terms of Use')}</a>, privacy: <a href="/privacy" style={{ color: 'var(--ink)' }}>{tr('Privacy Policy')}</a> })}</span></label>}
          {error && <p role="alert" style={{ color: 'var(--danger)', margin: 0 }}>{tr(error)}</p>}
          <button type="submit" disabled={busy} style={{ minHeight: 48, borderRadius: 12, fontSize: 15, fontWeight: 600, background: 'var(--ink)', color: 'var(--on-ink)' }}>{busy ? tr('Please wait…') : mode === 'signup' ? tr('Create account with email') : tr('Log in with email')}</button>
        </form>
        <SocialSignIn referralCode={mode === 'signup' ? referralCode : ''} consentAccepted={accepted} requireConsent={mode === 'signup'} disabled={busy} />
      </>}
    </div>
  </main>;
}
