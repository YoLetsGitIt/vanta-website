'use client';

// The client's review page, opened from the post-appointment email:
// /review?t=<token>&rating=<1-5>. Stars, then an optional message. A star tapped in the
// email only pre-selects it here; nothing is saved until the client presses Send, so
// mail scanners that open links can't leave reviews.
import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import st from './review.module.css';

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL || 'https://inkspire-backend-xa2a.onrender.com';
const MAX_MESSAGE = 2000;
const WORDS = ['', 'Poor', 'Not great', 'Okay', 'Good', 'Excellent'];

async function request(path, body) {
  const res = await fetch(`${BACKEND}${path}`, body
    ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
    : { cache: 'no-store' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? 'Something went wrong. Please try again.');
  return data;
}

function Star({ filled }) {
  return (
    <svg viewBox="0 0 24 24" width="100%" height="100%" aria-hidden="true">
      <path d="M12 2.8l2.83 5.73 6.32.92-4.58 4.46 1.08 6.3L12 17.24l-5.65 2.97 1.08-6.3L2.85 9.45l6.32-.92z"
        fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

function ReviewPage() {
  const params = useSearchParams();
  const token = params.get('t') || '';
  const fromEmail = Number(params.get('rating'));
  const [page, setPage] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [rating, setRating] = useState(fromEmail >= 1 && fromEmail <= 5 ? fromEmail : 0);
  const [hover, setHover] = useState(0);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);

  useEffect(() => {
    if (!token) { setLoadError('This link is missing part of it. Open it again from your email.'); return; }
    request(`/public/after/${encodeURIComponent(token)}`)
      .then(p => {
        setPage(p);
        if (p.review && !(fromEmail >= 1 && fromEmail <= 5)) setRating(p.review.rating);
        if (p.review) setMessage(p.review.comment || '');
      })
      .catch(err => setLoadError(err.message));
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  async function send(e) {
    e.preventDefault();
    if (!rating) { setError('Tap a star to rate your appointment.'); return; }
    setSending(true); setError('');
    try { setPage(await request(`/public/after/${encodeURIComponent(token)}/review`, { rating, comment: message })); setEditing(false); }
    catch (err) { setError(err.message); }
    finally { setSending(false); }
  }

  if (loadError) return <Shell><h1 className={st.title}>This link doesn’t work</h1><p className={st.lead}>{loadError}</p></Shell>;
  if (!page) return <Shell><div className={st.skeleton} role="status" aria-label="Loading…" /></Shell>;

  const kind = page.session_type === 'piercing' ? 'piercing' : 'tattoo';
  const who = page.artist_name ? ` with ${page.artist_name.split(' ')[0]}` : '';

  if (!page.reviews_enabled) {
    return <Shell studio={page.studio_name}><h1 className={st.title}>Thanks for coming in</h1><p className={st.lead}>{page.studio_name || 'The studio'} isn’t taking reviews right now.</p></Shell>;
  }

  if (page.review && !editing) {
    return (
      <Shell studio={page.studio_name}>
        <h1 className={st.title}>Thanks for your review</h1>
        <div className={st.stars} aria-label={`You rated it ${page.review.rating} out of 5`}>
          {[1, 2, 3, 4, 5].map(n => <span key={n} className={st.starStatic} data-on={n <= page.review.rating || undefined}><Star filled={n <= page.review.rating} /></span>)}
        </div>
        {page.review.comment && <blockquote className={st.quote}>{page.review.comment}</blockquote>}
        {page.google_review_url && (
          <div className={st.google}>
            <p>Would you also share it on Google? It really helps {page.studio_name || 'the studio'}.</p>
            <a className={st.secondary} href={page.google_review_url} target="_blank" rel="noreferrer">Review on Google</a>
          </div>
        )}
        <button type="button" className={st.link} onClick={() => setEditing(true)}>Change my review</button>
      </Shell>
    );
  }

  const shown = hover || rating;
  return (
    <Shell studio={page.studio_name}>
      <h1 className={st.title}>How was your {kind}{who}?</h1>
      <p className={st.lead}>Tap a star to rate it. Adding a message is optional.</p>
      <form onSubmit={send} className={st.form}>
        <div role="radiogroup" aria-label="Your rating" className={st.stars} onPointerLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map(n => (
            <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? 's' : ''}, ${WORDS[n]}`}
              className={st.star} data-on={n <= shown || undefined}
              onClick={() => { setRating(n); setError(''); }}
              onPointerEnter={e => { if (e.pointerType === 'mouse') setHover(n); }}
              onKeyDown={e => {
                if (e.key === 'ArrowRight' || e.key === 'ArrowUp') { e.preventDefault(); setRating(Math.min(5, (rating || 0) + 1)); }
                if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') { e.preventDefault(); setRating(Math.max(1, (rating || 2) - 1)); }
              }}>
              <Star filled={n <= shown} />
            </button>
          ))}
        </div>
        <p className={st.word} aria-live="polite">{shown ? WORDS[shown] : ' '}</p>

        <label className={st.label} htmlFor="review-message">Add a message <span>(optional)</span></label>
        <textarea id="review-message" className={st.textarea} rows={4} maxLength={MAX_MESSAGE} value={message}
          onChange={e => setMessage(e.target.value)} placeholder="What stood out? Anything we could do better?" />
        {message.length > MAX_MESSAGE - 200 && <p className={st.count}>{MAX_MESSAGE - message.length} characters left</p>}

        {error && <p role="alert" className={st.error}>{error}</p>}
        <button type="submit" className={st.primary} disabled={sending}>{sending ? 'Sending…' : page.review ? 'Update review' : 'Send review'}</button>
        {page.review && <button type="button" className={st.link} onClick={() => { setEditing(false); setRating(page.review.rating); setMessage(page.review.comment || ''); }}>Cancel</button>}
      </form>
    </Shell>
  );
}

function Shell({ studio, children }) {
  return (
    <main className={st.page}>
      <div className={st.card}>
        {studio && <span className={st.studio}>{studio}</span>}
        {children}
      </div>
      <p className={st.footer}>Reviews are shared with the studio and its artists.</p>
    </main>
  );
}

export default function Page() {
  return <Suspense fallback={null}><ReviewPage /></Suspense>;
}
