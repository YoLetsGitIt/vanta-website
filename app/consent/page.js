'use client';

import DateOfBirthInput from '@/components/DateOfBirthInput';
import { useState, useEffect, useRef, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import PhotoIdField from '../../components/PhotoIdField';
import { uploadPhotoIdAnswers } from '../../lib/photoId';
import { joinName, splitName } from '../../lib/booking-contact.mjs';
import AddressFields, { EMPTY_ADDRESS, addressProblem } from '@/components/AddressFields';
import { addressAnswers, addressFieldOf, withAddressField } from '@/lib/consent-address';
import AppPromo from '../../components/AppPromo';
import { validEmail, EMAIL_ERROR } from '../../lib/email.mjs';
import { guardianFieldsOf, answersToSend, missingGuardianAnswer, clientFields } from '../../lib/guardianForm.mjs';
import { dateLocale, tr } from '../../lib/i18n.mjs';
import { trParts, useLang } from '../../lib/useLang';

const BACKEND = 'https://inkspire-backend-xa2a.onrender.com';

async function getPublicConsentInfo(token) {
  const resource = token.startsWith('bc_') ? 'booking-consent' : 'consent';
  const res = await fetch(`${BACKEND}/public/${resource}/${encodeURIComponent(token)}`, { cache: 'no-store' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? tr('Invalid or expired consent link'));
  return data;
}

async function signatureUploadSign(studioId, files, token) {
  const url = token.startsWith('bc_')
    ? `${BACKEND}/public/booking-consent/${encodeURIComponent(token)}/signature-upload-sign`
    : `${BACKEND}/studios/${studioId}/signature-upload-sign`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ files }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? tr('Failed to get upload URL'));
  return data.uploads;
}

// Studio forms can ask for a photo of the client's ID; it uploads privately.
async function photoIdUploadSign(studioId, file, token) {
  const url = token.startsWith('bc_')
    ? `${BACKEND}/public/booking-consent/${encodeURIComponent(token)}/id-upload-sign`
    : `${BACKEND}/studios/${studioId}/id-upload-sign`;
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(file) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? tr('Could not prepare your ID upload'));
  return data;
}

async function submitPublicConsent(token, submissions, signerName, dob, phone) {
  const resource = token.startsWith('bc_') ? 'booking-consent' : 'consent';
  const res = await fetch(`${BACKEND}/public/${resource}/${encodeURIComponent(token)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ submissions, signer_name: signerName, dob, phone }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? tr('Failed to submit consent'));
  return data;
}

function ConsentForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token');

  const [info, setInfo]           = useState(null);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const signerName = joinName(firstName, lastName);
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [phone, setPhone] = useState('');
  const [loadErr, setLoadErr]     = useState('');
  const [templateState, setTemplateState] = useState({});
  // A studio consent form can ask for the address: asked at the first form's address field, given to every form that asks.
  const [address, setAddress] = useState(EMPTY_ADDRESS);
  const [guardianFirst, setGuardianFirst] = useState('');
  const [guardianLast, setGuardianLast] = useState('');
  const guardianName = `${guardianFirst.trim()} ${guardianLast.trim()}`.trim();
  const [guardianRelationship, setGuardianRelationship] = useState('');
  const [guardianEmail, setGuardianEmail]         = useState('');
  const [guardianPhone, setGuardianPhone]         = useState('');
  const [guardianSigBlobs, setGuardianSigBlobs]   = useState({});
  // The parent or guardian's photo ID: one photo, given to every form that needs a guardian.
  const [guardianId, setGuardianId]               = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone]           = useState(false);
  const [submitErr, setSubmitErr] = useState('');

  useEffect(() => {
    if (!token) { setLoadErr(tr('No consent token provided.')); return; }
    getPublicConsentInfo(token)
      .then(data => { setInfo({ ...data, templates: (data.templates ?? []).map(withAddressField) }); { const n = splitName(data.signer_name); setFirstName(n.first); setLastName(n.last); } setDateOfBirth(data.dob || data.saved_dob || ''); })
      .catch(e => setLoadErr(e.message));
  }, [token]);

  function setAnswer(templateId, fieldId, value) {
    setTemplateState(prev => ({
      ...prev,
      [templateId]: { ...prev[templateId], answers: { ...(prev[templateId]?.answers ?? {}), [fieldId]: value } },
    }));
  }

  function setSigBlob(templateId, blob) {
    setTemplateState(prev => ({ ...prev, [templateId]: { ...prev[templateId], sigBlob: blob } }));
  }

  function setGuardianSigBlob(templateId, blob) {
    setGuardianSigBlobs(prev => ({ ...prev, [templateId]: blob }));
  }

  const isMinor = (() => {
    const dob = info?.dob || dateOfBirth;
    if (!dob) return false;
    const birth = new Date(dob + 'T12:00:00');
    const cutoff = new Date();
    cutoff.setFullYear(cutoff.getFullYear() - 18);
    return birth > cutoff;
  })();

  async function handleSubmit(e) {
    e.preventDefault();
    const templates = info?.templates ?? [];

    // Every link, like a walk-in: first name, last name and date of birth.
    if (!firstName.trim() || !lastName.trim() || !dateOfBirth) {
      setSubmitErr('Please enter your first name, last name and date of birth.');
      return;
    }
    if (phone.replace(/\D/g, '').length < 7) { setSubmitErr(tr('Please enter a valid phone number.')); return; }

    for (const t of templates) {
      const ts = templateState[t.id] ?? {};
      for (const field of clientFields(t, isMinor)) {
        if (field.type === 'address') {
          const problem = addressProblem(address, field.required);
          if (problem) { setSubmitErr(`${field.label || tr('Address')}: ${problem.charAt(0).toLowerCase()}${problem.slice(1)}`); return; }
          continue;
        }
        if (field.required && !ts.answers?.[field.id]) {
          setSubmitErr(`Please fill in: ${field.label}`);
          return;
        }
      }
      if (t.requires_signature && !ts.sigBlob) {
        setSubmitErr(tr('Signature required for “{form}”.', { form: t.name }));
        return;
      }
      if (isMinor && t.requires_minor_guardian) {
        if (!guardianFirst.trim() || !guardianLast.trim()) { setSubmitErr(tr('Please give the parent’s first and last name.')); return; }
        const missing = missingGuardianAnswer(t, ts.answers, isMinor);
        if (missing) { setSubmitErr(`Please fill in: ${missing.label}`); return; }
        if (!guardianId) { setSubmitErr(tr('Please add a photo of the parent or guardian’s ID.')); return; }
        if (guardianEmail.trim() && !validEmail(guardianEmail)) { setSubmitErr(tr('Guardian email: {error}', { error: tr(EMAIL_ERROR) })); return; }
        if (!guardianSigBlobs[t.id]) { setSubmitErr(tr('Guardian signature required for “{form}”.', { form: t.name })); return; }
      }
    }

    setSubmitting(true);
    setSubmitErr('');
    try {
      async function uploadSig(blob) {
        const [slot] = await signatureUploadSign(info.studio_id, [{ mime_type: 'image/png', byte_size: blob.size }], token);
        const resp = await fetch(slot.upload_url, { method: 'PUT', headers: { 'Content-Type': 'image/png' }, body: blob });
        if (!resp.ok) throw new Error('Signature upload failed — please try again.');
        return slot.storage_object_path;
      }

      let guardianIdPath = '';
      if (guardianId && isMinor && templates.some(t => t.requires_minor_guardian)) {
        guardianIdPath = (await uploadPhotoIdAnswers({ guardian: guardianId }, file => photoIdUploadSign(info.studio_id, file, token))).guardian;
      }
      const submissions = [];
      for (const t of templates) {
        const ts = templateState[t.id] ?? {};
        let clientSigPath = '';
        let guardianSigPath = '';
        const needsGuardian = isMinor && t.requires_minor_guardian;
        if (t.requires_signature && ts.sigBlob) clientSigPath = await uploadSig(ts.sigBlob);
        if (needsGuardian && guardianSigBlobs[t.id]) guardianSigPath = await uploadSig(guardianSigBlobs[t.id]);
        submissions.push({
          template_id:            t.id,
          answers:                { ...await uploadPhotoIdAnswers(answersToSend(t, ts.answers, isMinor), file => photoIdUploadSign(info.studio_id, file, token)), ...addressAnswers(addressFieldOf(t), address) },
          is_minor:               isMinor,
          client_signature_path:  clientSigPath,
          guardian_name:          needsGuardian ? guardianName : '',
          guardian_relationship:  needsGuardian ? guardianRelationship : '',
          guardian_email:         needsGuardian ? guardianEmail : '',
          guardian_photo_id_path: needsGuardian ? guardianIdPath : '',
          guardian_phone:         needsGuardian ? guardianPhone : '',
          guardian_signature_path: guardianSigPath,
        });
      }

      await submitPublicConsent(token, submissions, signerName.trim(), dateOfBirth, phone.trim());
      setDone(true);
    } catch (e) {
      setSubmitErr(e.message);
    } finally {
      setSubmitting(false);
    }
  }

  if (loadErr) {
    return (
      <div style={s.card}>
        <div style={s.statusIcon}>✕</div>
        <h2 style={s.heading}>{tr('Link unavailable')}</h2>
        <p style={s.muted}>{tr(loadErr)}</p>
        <p style={s.hint}>{tr('Ask your artist or studio for a new consent link.')}</p>
      </div>
    );
  }

  if (!info) {
    return <div style={s.card}><div style={s.spinner} /></div>;
  }

  if (done) {
    return (
      <div style={s.card}>
        <div style={{ ...s.statusIcon, color: 'var(--success)' }}>✓</div>
        <h2 style={s.heading}>{tr('Consent recorded')}</h2>
        <p style={s.muted}>
          {trParts('Your consent has been recorded for {studio}.', { studio: <strong style={{ color: 'var(--ink)' }}>{info.studio_name}</strong> })}
        </p>
        {/* The same app promo clients see after booking. */}
        <AppPromo />
      </div>
    );
  }

  const expires = new Date(info.expires_at).toLocaleDateString(dateLocale(), { day: 'numeric', month: 'long', year: 'numeric' });
  const templates = info.templates ?? [];

  return (
    <div style={s.card}>
      {info.logo_url && <img src={info.logo_url} alt={`${info.studio_name} logo`} style={{ maxHeight: 56, maxWidth: 200, objectFit: 'contain', display: 'block', marginBottom: '0.6rem' }} />}
      <p style={s.studioTag}>{info.studio_name}</p>
      <h2 style={s.heading}>{tr('Consent form')}</h2>
      <p style={s.muted}>{tr('Please read and complete the form below.')}</p>

      <form onSubmit={handleSubmit} style={s.form}>
        {/* Every link asks who's signing, like a walk-in; a saved name and date of birth are filled in. */}
        <div style={s.fieldStack}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 }}>
            <label style={s.label}>{tr('First name')}
              <input style={s.input} autoComplete="given-name" value={firstName} onChange={e => setFirstName(e.target.value)} required />
            </label>
            <label style={s.label}>{tr('Last name')}
              <input style={s.input} autoComplete="family-name" value={lastName} onChange={e => setLastName(e.target.value)} required />
            </label>
          </div>
          <div style={s.label}>{tr('Date of birth')}
            <DateOfBirthInput style={s.input} value={dateOfBirth} onChange={setDateOfBirth} disabled={Boolean(info.dob)} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 }}>
            {/* The link was sent to this address; it's who the form is recorded for. */}
            <label style={s.label}>{tr('Email')}
              <input style={{ ...s.input, opacity: 0.7 }} type="email" value={info.email ?? ''} readOnly aria-readonly="true" />
            </label>
            <label style={s.label}>{tr('Phone')}
              <input style={s.input} type="tel" autoComplete="tel" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} required />
            </label>
          </div>
        </div>
        {templates.length === 0 && (
          <p style={s.muted}>
            {tr('By submitting you confirm that you have read and agree to the studio’s consent policy and consent to receive the agreed studio services.')}
          </p>
        )}

        {templates.map(t => {
          const ts = templateState[t.id] ?? {};
          return (
            <div key={t.id} style={s.templateBox}>
              <div style={s.templateHeader}>
                <span style={s.templateTitle}>{t.name}</span>
                <span style={{ ...s.typeBadge, ...(typeBadgeColor[t.type] ?? typeBadgeColor.consent) }}>
                  {t.type === 'health' ? tr('Health') : t.type === 'waiver' ? tr('Waiver') : tr('Consent')}
                </span>
              </div>

              <div style={s.fieldStack}>
                {clientFields(t, isMinor).map(field => field.type === 'address' ? (
                  // Asked once, in the first form that asks; later forms are given it.
                  templates.find(x => addressFieldOf(x)) === t && field === addressFieldOf(t) ? (() => {
                    const required = templates.some(x => addressFieldOf(x)?.required);
                    return (
                      <AddressFields key={field.id} value={address} onChange={setAddress} required={required} inputStyle={s.input} legend={field.label || tr('Address')}
                        labelStyle={{ ...s.label, marginBottom: 0 }} legendExtra={required ? null : <span style={{ fontWeight: 400, opacity: 0.7 }}> {tr('(optional)')}</span>} />
                    );
                  })() : null
                ) : (
                  <ConsentFormField
                    key={field.id}
                    field={field}
                    value={ts.answers?.[field.id] ?? ''}
                    onChange={v => setAnswer(t.id, field.id, v)}
                  />
                ))}
              </div>

              {t.requires_signature && (
                <div style={{ marginTop: '1.25rem' }}>
                  <p style={{ ...s.label, marginBottom: '0.4rem' }}>
                    {isMinor && t.requires_minor_guardian ? tr('Client signature') : tr('Signature')} <span style={{ color: 'var(--danger)' }}>*</span>
                  </p>
                  <p style={{ ...s.hint, margin: '0 0 0.5rem' }}>{tr('By signing, I agree that my electronic signature is legally binding and I consent to sign this form electronically.')}</p>
                  <SignaturePad onCapture={blob => setSigBlob(t.id, blob)} />
                </div>
              )}

              {isMinor && t.requires_minor_guardian && (
                <div style={s.guardianBox}>
                  <p style={s.guardianTitle}>{tr('Parent / Guardian Consent Required')}</p>
                  <p style={{ fontSize: '0.8rem', color: 'rgba(var(--ink-rgb), 0.55)', margin: '0 0 0.75rem', lineHeight: 1.55 }}>
                    {tr('The client is under 18. A parent or legal guardian must give their name and a photo of their ID, and sign below.')}
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                    {guardianFieldsOf(t, isMinor).map(field => (
                      <ConsentFormField key={field.id} field={field} value={ts.answers?.[field.id] ?? ''} onChange={v => setAnswer(t.id, field.id, v)} />
                    ))}
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                      <label style={{ ...s.label, display: 'block' }}>{tr('Parent first name')} <span style={{ color: 'var(--danger)' }}>*</span>
                        <input style={{ ...s.input, marginTop: '0.3rem' }} type="text" autoComplete="off" value={guardianFirst} onChange={e => setGuardianFirst(e.target.value)} />
                      </label>
                      <label style={{ ...s.label, display: 'block' }}>{tr('Parent last name')} <span style={{ color: 'var(--danger)' }}>*</span>
                        <input style={{ ...s.input, marginTop: '0.3rem' }} type="text" autoComplete="off" value={guardianLast} onChange={e => setGuardianLast(e.target.value)} />
                      </label>
                    </div>
                    <PhotoIdField label={tr('Parent photo ID')} hint={tr('A clear photo of the parent or guardian’s driver’s licence, passport or other photo ID. Only the studio can see it.')} required value={guardianId} onChange={setGuardianId} labelStyle={{ ...s.label, marginBottom: 0 }} accent="var(--highlight)" />
                    <div>
                      <p style={{ ...s.label, marginBottom: '0.4rem' }}>{tr('Parent signature')} <span style={{ color: 'var(--danger)' }}>*</span></p>
                      <SignaturePad onCapture={blob => setGuardianSigBlob(t.id, blob)} />
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {submitErr && <p style={s.error}>{tr(submitErr)}</p>}

        <button type="submit" disabled={submitting} style={{ ...s.btn, opacity: submitting ? 0.6 : 1 }}>
          {submitting ? tr('Submitting…') : tr('Submit consent')}
        </button>

        <p style={s.expiry}>{tr('This link expires {date}.', { date: expires })}</p>
      </form>
    </div>
  );
}

const typeBadgeColor = {
  health:  { background: 'rgba(99,102,241,0.15)', color: 'var(--info)' },
  waiver:  { background: 'rgba(245,158,58,0.15)', color: 'var(--warning)' },
  consent: { background: 'rgba(76,201,138,0.15)', color: 'var(--success)' },
};

function ConsentFormField({ field, value, onChange }) {
  switch (field.type) {
    case 'photo_id':
      return <PhotoIdField label={field.label} required={field.required} value={value} onChange={onChange} labelStyle={s.label} accent="var(--highlight)" />;
    case 'heading':
      return <p style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--ink)', margin: 0 }}>{field.label}</p>;
    case 'paragraph':
      return (
        <p style={{ fontSize: '0.83rem', color: 'rgba(var(--ink-rgb), 0.7)', margin: 0, lineHeight: 1.75, whiteSpace: 'pre-wrap' }}>
          {field.label}
        </p>
      );
    case 'checkbox':
      return (
        <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={!!value}
            onChange={e => onChange(e.target.checked ? 'true' : '')}
            style={{
              flexShrink: 0, marginTop: 3,
              width: 18, height: 18, minWidth: 'auto',
              padding: 0, border: 'none', background: 'none', borderRadius: 0,
              accentColor: 'var(--highlight)', cursor: 'pointer',
            }}
          />
          <span style={{ fontSize: '0.83rem', color: 'rgba(var(--ink-rgb), 0.8)', lineHeight: 1.6 }}>
            {field.label}{field.required && <span style={{ color: 'var(--danger)', marginLeft: 2 }}>*</span>}
          </span>
        </label>
      );
    case 'yesno':
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          <span style={s.label}>
            {field.label}{field.required && <span style={{ color: 'var(--danger)', marginLeft: 2 }}>*</span>}
          </span>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            {['Yes', 'No'].map(opt => (
              <button key={opt} type="button" onClick={() => onChange(opt)}
                style={{
                  padding: '0.4rem 1.1rem', borderRadius: 8, cursor: 'pointer',
                  border: `1px solid ${value === opt ? 'var(--highlight)' : 'rgba(var(--ink-rgb), 0.12)'}`,
                  background: value === opt ? 'rgba(245,236,217,0.1)' : 'rgba(var(--ink-rgb), 0.04)',
                  color: value === opt ? 'var(--highlight)' : 'rgba(var(--ink-rgb), 0.45)',
                  fontSize: '0.82rem', fontWeight: 600, fontFamily: 'inherit',
                }}>{tr(opt)}</button>
            ))}
          </div>
        </div>
      );
    case 'textarea':
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          <span style={s.label}>
            {field.label}{field.required && <span style={{ color: 'var(--danger)', marginLeft: 2 }}>*</span>}
          </span>
          <textarea
            style={{ ...s.input, minHeight: 72, resize: 'vertical' }}
            value={value}
            onChange={e => onChange(e.target.value)}
            placeholder={tr('Your answer…')}
          />
        </div>
      );
    default:
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          <span style={s.label}>
            {field.label}{field.required && <span style={{ color: 'var(--danger)', marginLeft: 2 }}>*</span>}
          </span>
          <input type="text" style={s.input} value={value} onChange={e => onChange(e.target.value)} placeholder={tr('Your answer…')} />
        </div>
      );
  }
}

function SignaturePad({ onCapture }) {
  const canvasRef = useRef(null);
  const captureVersion = useRef(0);
  const [drawing, setDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  function getPos(e) {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const sx = canvas.width / rect.width;
    const sy = canvas.height / rect.height;
    const src = e.touches ? e.touches[0] : e;
    return { x: (src.clientX - rect.left) * sx, y: (src.clientY - rect.top) * sy };
  }

  function startDraw(e) {
    e.preventDefault();
    const { x, y } = getPos(e);
    const ctx = canvasRef.current.getContext('2d');
    ctx.beginPath();
    ctx.moveTo(x, y);
    setDrawing(true);
  }

  function draw(e) {
    if (!drawing) return;
    e.preventDefault();
    const { x, y } = getPos(e);
    const ctx = canvasRef.current.getContext('2d');
    ctx.lineTo(x, y);
    ctx.strokeStyle = 'var(--ink)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    setHasDrawn(true);
  }

  function endDraw() {
    if (!drawing) return;
    setDrawing(false);
    if (hasDrawn) {
      const version = ++captureVersion.current;
      canvasRef.current.toBlob(blob => {
        if (version === captureVersion.current) onCapture(blob);
      }, 'image/png');
    }
  }

  function clear() {
    captureVersion.current += 1;
    const canvas = canvasRef.current;
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
    onCapture(null);
  }

  return (
    <div style={s.sigWrap}>
      <canvas
        ref={canvasRef}
        aria-label={tr('Draw your signature')}
        width={440}
        height={140}
        style={{ ...s.sigCanvas, display: 'block' }}
        onMouseDown={startDraw} onMouseMove={draw} onMouseUp={endDraw} onMouseLeave={endDraw}
        onTouchStart={startDraw} onTouchMove={draw} onTouchEnd={endDraw}
      />
      <div style={s.sigFooter}>
        <span style={{ fontSize: '0.72rem', color: 'rgba(var(--ink-rgb), 0.3)' }}>{tr('Draw your signature above')}</span>
        <button type="button" onClick={clear} style={s.sigClear}>{tr('Clear')}</button>
      </div>
    </div>
  );
}

export default function ConsentPage() {
  useLang();
  useEffect(() => {
    // globals.css sets overflow:hidden on both html and body for the main site
    const html = document.documentElement;
    const body = document.body;
    const prevHtml = html.style.overflow;
    const prevBody = body.style.overflow;
    html.style.overflow = 'auto';
    body.style.overflow = 'auto';
    return () => {
      html.style.overflow = prevHtml;
      body.style.overflow = prevBody;
    };
  }, []);

  return (
    <div style={s.page}>
      <Suspense fallback={<div style={s.card}><div style={s.spinner} /></div>}>
        <ConsentForm />
      </Suspense>
    </div>
  );
}

const s = {
  page: {
    minHeight: '100dvh',
    display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
    background: 'var(--page)',
    padding: '2.5rem 1rem 4rem',
    fontFamily: 'var(--font-body), system-ui, -apple-system, sans-serif',
  },
  card: {
    background: 'var(--surface)',
    border: '1px solid rgba(var(--ink-rgb), 0.08)',
    borderRadius: 16,
    padding: '2rem 1.75rem',
    width: '100%', maxWidth: 540,
    display: 'flex', flexDirection: 'column', gap: '0.65rem',
  },
  statusIcon: {
    fontSize: '2rem', textAlign: 'center', marginBottom: '0.25rem',
  },
  spinner: {
    width: 28, height: 28, borderRadius: '50%',
    border: '3px solid rgba(var(--ink-rgb), 0.1)',
    borderTopColor: 'var(--highlight)',
    animation: 'spin 0.8s linear infinite',
    margin: '2rem auto',
  },
  studioTag: {
    margin: 0,
    fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.1em',
    textTransform: 'uppercase', color: 'var(--highlight)',
  },
  heading: {
    margin: 0,
    fontSize: '1.4rem', fontWeight: 700, color: 'var(--ink)',
    letterSpacing: '-0.01em',
  },
  muted: {
    margin: 0,
    fontSize: '0.855rem', color: 'rgba(var(--ink-rgb), 0.5)', lineHeight: 1.6,
  },
  hint: {
    margin: 0,
    fontSize: '0.78rem', color: 'rgba(var(--ink-rgb), 0.3)',
  },
  form: {
    display: 'flex', flexDirection: 'column', gap: '1.5rem', marginTop: '0.5rem',
  },
  label: {
    fontSize: '0.77rem', fontWeight: 600, color: 'rgba(var(--ink-rgb), 0.45)',
    margin: 0,
  },
  input: {
    background: 'rgba(var(--ink-rgb), 0.06)',
    border: '1px solid rgba(var(--ink-rgb), 0.12)',
    borderRadius: 8, padding: '0.65rem 0.85rem',
    fontSize: '0.9rem', color: 'var(--ink)', outline: 'none',
    width: '100%', minWidth: 0, boxSizing: 'border-box',
    fontFamily: 'inherit',
  },
  // Sections of the one consent card: the client's details, then each studio form,
  // split by a divider rather than boxed separately.
  templateBox: {
    borderTop: '1px solid rgba(var(--ink-rgb), 0.08)',
    paddingTop: '1.5rem',
    display: 'flex', flexDirection: 'column',
  },
  detailsSection: {
    display: 'flex', flexDirection: 'column',
  },
  templateHeader: {
    display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem',
  },
  templateTitle: {
    fontSize: '0.92rem', fontWeight: 700, color: 'var(--ink)',
  },
  typeBadge: {
    fontSize: '0.67rem', fontWeight: 700, letterSpacing: '0.07em',
    textTransform: 'uppercase', padding: '0.18rem 0.5rem',
    borderRadius: 5,
  },
  fieldStack: {
    display: 'flex', flexDirection: 'column', gap: '1rem',
  },
  sigWrap: {
    background: 'rgba(var(--ink-rgb), 0.04)',
    border: '1px solid rgba(var(--ink-rgb), 0.1)',
    borderRadius: 10,
    overflow: 'hidden',
  },
  sigCanvas: {
    display: 'block',
    width: '100%',
    height: 130,
    cursor: 'crosshair',
    touchAction: 'none',
  },
  sigFooter: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '0.4rem 0.75rem',
    borderTop: '1px solid rgba(var(--ink-rgb), 0.06)',
  },
  sigClear: {
    background: 'none', border: 'none', padding: '0.2rem 0.4rem',
    fontSize: '0.72rem', color: 'rgba(var(--ink-rgb), 0.35)',
    cursor: 'pointer', fontFamily: 'inherit',
  },
  guardianBox: {
    marginTop: '1.25rem',
    padding: '1rem',
    background: 'rgba(245,158,58,0.06)',
    border: '1px solid rgba(245,158,58,0.18)',
    borderRadius: 10,
  },
  guardianTitle: {
    margin: '0 0 0.4rem',
    fontSize: '0.88rem', fontWeight: 700,
    color: 'var(--warning)',
  },
  btn: {
    background: 'var(--highlight)', border: 'none', borderRadius: 10,
    padding: '0.8rem', fontSize: '0.92rem', fontWeight: 700,
    color: 'var(--on-ink)', cursor: 'pointer', transition: 'opacity 0.15s',
  },
  error: {
    margin: 0, fontSize: '0.8rem', color: 'var(--danger)',
  },
  expiry: {
    margin: 0, fontSize: '0.7rem', color: 'rgba(var(--ink-rgb), 0.2)', textAlign: 'center',
  },
};
