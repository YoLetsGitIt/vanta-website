'use client';

import DateOfBirthInput from '@/components/DateOfBirthInput';
import { resolveBookingArtist, subdomainReference } from '../../lib/booking-artist.mjs';
import { flashBookingState, flashNotice, flashPrefill, flashPriceLabel, isFlashReference } from '../../lib/booking-flash.mjs';
import { bookingStudios, scheduleForStudio, windowsFitSchedule, windowsInDayOrder } from '../../lib/booking-studios.mjs';
import { formQuestion, parsePreviewForm } from '../../lib/booking-form.mjs';
import { depositCharge, money, payWays, BOOKING_FEE_NOTE, BOOKING_FEE_COVERED_NOTE } from '../../lib/booking-fee.mjs';
import { formatLength, formatMoney, formatWhen, formatWhenNoted, paymentReturn, returnURL, todayIn } from '../../lib/booking-instant.mjs';
import InstantTimePicker from '../../components/InstantTimePicker';
import { clearOpenTimes, monthOf as openTimesMonth, prefetchMonth, timesPlace } from '../../lib/open-times.mjs';
import AppPromo from '../../components/AppPromo';
import { canKeepPhotos, keepPhotos, keptPhotos, forgetPhotos } from '../../lib/pending-photos.mjs';
import { COUNTRIES, DEFAULT_COUNTRY, countriesByName, detectCountry, fullPhone, joinName, splitName, splitPhone, validEmail, validPhone } from '../../lib/booking-contact.mjs';
import { offeredTypes, sessionTypeFor, sessionChoicesFor } from '../../lib/booking-types.mjs';
import { localClock, stepNeeds, windowLabel, zoneName } from '../../lib/booking-steps.mjs';

import { useState, useEffect, useRef, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { websiteAuth, createAccountAndSignIn } from '../../lib/website-auth';
import SocialSignIn from '../../components/SocialSignIn';
import BrandLoader, { Wordmark } from '../../components/BrandLoader';
import { gap, msg, regionName, tr, trc } from '../../lib/i18n.mjs';
import { problem, unreachable } from '../../lib/net-error.mjs';
import { trParts, useLang } from '../../lib/useLang';
import { currentCurrency, setPageCurrency } from '../../lib/money.mjs';

const REMEMBERED_CONTACT_KEY = 'vanta-booking-contact';
const BACKEND_URL = process.env.NEXT_PUBLIC_BOOKING_API_URL || 'https://inkspire-backend-xa2a.onrender.com';

const supabase = websiteAuth();

// Saved in English; people see tr(value).
const PIERCING_PLACEMENTS = [msg('Earlobe'), msg('Helix'), msg('Tragus'), msg('Conch'), msg('Daith'), msg('Rook'), msg('Industrial'), msg('Nostril'), msg('Septum'), msg('Eyebrow'), msg('Lip'), msg('Tongue'), msg('Navel'), msg('Nipple'), msg('Other')];

// Without appointment types: Tattoo or Piercing. The artist works out the length; the old
// sizes (Touch-up, Small, Medium, Large) are retired.
const SESSION_TYPES = [
  { value: 'tattoo',   label: msg('Tattoo'),   desc: msg('Any size, from small pieces to full sleeves') },
  { value: 'piercing', label: msg('Piercing'), desc: msg('Piercing placement and jewellery') },
];

const BODY_PARTS = [
  msg('Ankle'), msg('Arm'), msg('Back'), msg('Calf'), msg('Chest'), msg('Foot'), msg('Forearm'),
  msg('Hand'), msg('Head'), msg('Hip'), msg('Knee'), msg('Neck'), msg('Ribs'), msg('Shoulder'),
  msg('Stomach'), msg('Thigh'), msg('Wrist'), msg('Other'),
];

const COLOUR_STYLES = ['Black & Grey', 'Color'];
// The same choices as a studio's booking form on Vanta Studio.
const SKIN_TONES = [msg('Very light'), msg('Light'), msg('Medium'), msg('Olive'), msg('Brown'), msg('Dark')];
// Saved values stay as the backend expects; people see these labels.
const colourLabel = value => ({ 'Black & Grey': tr('Black & grey'), Color: tr('Colour') }[value] || value);

const DAYS = [msg('Mon'), msg('Tue'), msg('Wed'), msg('Thu'), msg('Fri'), msg('Sat'), msg('Sun')];
const DAY_NAMES = [msg('Sunday'), msg('Monday'), msg('Tuesday'), msg('Wednesday'), msg('Thursday'), msg('Friday'), msg('Saturday')];
const DAY_VALUES = [1,2,3,4,5,6,0]; // ISO weekday → JS dayOfWeek (0=Sun)

const STEP_TITLES = [msg('Appointment'), msg('Your design'), msg('Availability'), msg('Your details'), msg('Review')];
const TOTAL_STEPS = 5;

// Availability grid (static constants; dynamic range is computed inside AvailabilityGrid)
const AV_SLOT_MINS  = 30;
const AV_SLOT_H     = 22;  // px per slot
const AV_TIME_W     = 38;  // px for time-label column

// ─── Helpers ────────────────────────────────────────────────────────────────

function readFileAsDataURL(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target.result);
    reader.readAsDataURL(file);
  });
}

function uploadFileXHR(url, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.upload.addEventListener('progress', (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    });
    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(tr('Upload failed ({status})', { status: xhr.status })));
    });
    xhr.addEventListener('error', () => reject(new Error(tr('Upload failed'))));
    const mimeType = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', mimeType);
    xhr.send(file);
  });
}

// Uploads reference photos for a booking with the artist; returns them for the booking.
// session: the signed-in client (null for a guest). onProgress gets 0..1.
async function uploadReferencePhotos(files, artistId, session, onProgress = () => {}) {
  const signRes = await fetch(`${BACKEND_URL}/bookings/${session ? '' : 'guest/'}uploads/sign`, {
    method: 'POST',
    headers: session ? { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` } : { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      artist_id: artistId,
      files: files.map(f => ({ mime_type: f.type === 'image/png' ? 'image/png' : 'image/jpeg', byte_size: f.size })),
    }),
  });
  if (!signRes.ok) throw new Error(tr('Failed to prepare photo upload.'));
  const { uploads } = await signRes.json();
  const fileProgress = new Array(uploads.length).fill(0);
  await Promise.all(uploads.map((slot, idx) =>
    uploadFileXHR(slot.upload_token, files[idx], ratio => {
      fileProgress[idx] = ratio;
      onProgress(fileProgress.reduce((a, b) => a + b, 0) / uploads.length);
    })
  ));
  return uploads.map(slot => ({ storage_bucket: slot.storage_bucket, storage_object_path: slot.storage_object_path, mime_type: slot.mime_type }));
}

// ─── Main component ──────────────────────────────────────────────────────────

function BookingContent() {
  const searchParams = useSearchParams();
  // On an artist's own address (matthew.vanta.tattoo) the artist comes from the address.
  const [hostReference] = useState(() => (typeof window === 'undefined' ? '' : subdomainReference(window.location.hostname)));
  const artistReference = searchParams.get('artist') || hostReference || null;
  const flashReference = searchParams.get('flash');
  // The artist previewing unsaved choices from the app: their questions, nothing sent.
  const [previewForm] = useState(() => parsePreviewForm(searchParams.get('preview_form')));
  const previewing = Boolean(previewForm);
  // A flash post shared with ?flash=<id>: attached to the request like "Book this flash" in the app.
  const [flash, setFlash] = useState(null);
  const [flashMessage, setFlashMessage] = useState('');
  const [artistId, setArtistId] = useState(null);

  const [artist, setArtist] = useState(null);
  const [referralCode, setReferralCode] = useState(null);
  const [session, setSession] = useState(null);
  // Like Acuity: clients book straight away, no account needed. Signing in is optional
  // (?signin=1, so the browser Back button returns to the form); a session takes precedence.
  const guest = searchParams.get('signin') !== '1';
  const setGuest = on => {
    const url = new URL(window.location.href);
    url.searchParams.delete('guest');
    if (on) url.searchParams.delete('signin'); else url.searchParams.set('signin', '1');
    window.history.pushState(null, '', url);
  };
  const [showEmailAuth, setShowEmailAuth] = useState(false);
  const [contactDob, setContactDob] = useState('');
  const [view, setView] = useState('loading'); // loading|auth|form|success|error|payment

  // Instant booking: the artist's open times, booked by paying the deposit.
  const [instantInfo, setInstantInfo] = useState(null);
  const [instantType, setInstantType] = useState('');
  // What GET /instant-booking says about the place being booked, whether or not it takes
  // instant bookings: its appointment types are offered for requests too.
  const [placeInfo, setPlaceInfo] = useState(null);
  // The artist's appointment type the client chose (instant booking or a request).
  const [appointmentTypeId, setAppointmentTypeId] = useState('');
  // A piece of the artist's work the client picked under an appointment type, and the
  // piece open full size.
  const [pickedWork, setPickedWork] = useState(null);
  const [viewingWork, setViewingWork] = useState(null);
  // An appointment's whole set of work, open in a sheet.
  const [allWork, setAllWork] = useState(null);
  // Each studio's details, loaded while the client is still on the first step.
  const placeCache = useRef({});
  const [instantStart, setInstantStart] = useState('');
  // Back from payment: { result, booking, token, state: checking|booked|waiting|closed|released, ... }
  const [payment, setPayment] = useState(null);
  // The page scrolls inside .booking-page: each new step starts at its top.
  const pageRef = useRef(null);
  // App bar: a hairline once the page scrolls, and the artist's name in the bar once the
  // large header has scrolled under it (like an iOS large title).
  const [scrolled, setScrolled] = useState(false);
  const [titleTucked, setTitleTucked] = useState(false);
  const largeTitleRef = useRef(null);
  // Which way the last step change went, so the new step slides in from that side.
  const lastStepRef = useRef(0);
  // Continue was tapped before the step was complete: show what's still needed.
  const [triedNext, setTriedNext] = useState(false);
  // Booked here wherever the artist takes it, including a studio on Vanta Studio: the
  // booking is passed to that studio and the client stays on this page.
  const instantMode = Boolean(instantInfo?.available);
  const instantChoice = instantMode ? instantInfo.types.find(t => t.id === instantType) : null;
  useEffect(() => {
    if (session) return;
    if (guest && view === 'auth') setView('form');
    if (!guest && view === 'form') setView('auth');
  }, [guest, session, view]);
  const [authMode, setAuthMode] = useState('signup');

  // Auth fields
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authConsent, setAuthConsent] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  // Step state
  const [step, setStep] = useState(0);
  const [stepError, setStepError] = useState('');

  // Step 0 – session type
  const [sessionType, setSessionType] = useState(null);
  const isPiercing = sessionType === 'piercing';

  // Step 1 – design
  const [designDetails, setDesignDetails] = useState('');
  const [bodyLocations, setBodyLocations] = useState([]);
  // Asked when the artist's form (or the studio's) has them on.
  const [tattooSize, setTattooSize] = useState('');
  const [sizeUnit, setSizeUnit] = useState('cm');
  const [skinTone, setSkinTone] = useState('');
  const [colourStyle, setColourStyle] = useState('');
  const [colourDetails, setColourDetails] = useState('');
  const [notes, setNotes] = useState('');
  const [photoFiles, setPhotoFiles] = useState([]);
  const [photoPreviews, setPhotoPreviews] = useState([]);
  const [showBodyPicker, setShowBodyPicker] = useState(false);
  const photoInputRef = useRef(null);

  // Step 2 – availability
  const [availabilityWindows, setAvailabilityWindows] = useState([]);
  const [pushToLater, setPushToLater] = useState(false);
  const [earliestDate, setEarliestDate] = useState('');
  const [artistSchedule, setArtistSchedule] = useState([]);
  const [selectedStudioId, setSelectedStudioId] = useState('');
  const studios = bookingStudios(artist);
  const selectedStudio = studios.find(studio => studio.id === selectedStudioId);
  const studioSchedule = scheduleForStudio(artistSchedule, studios, selectedStudioId);
  const restrictSchedule = studios.length > 0 || artistSchedule.length > 0;
  // An artist at more than one studio: the client picks the studio first, since the
  // studio decides instant booking or request, its hours, deposit and questions.
  const studioStep = studios.length > 1 ? 1 : 0;
  const totalSteps = TOTAL_STEPS + studioStep;
  const page = step - studioStep; // -1 is the studio step
  // The studio whose instant booking details are loaded (or '' while loading).
  const [placeReady, setPlaceReady] = useState('');
  const latestStudio = useRef('');
  // A studio is picked on the studio step and its details are still loading.
  const studioLoading = page === -1 && Boolean(selectedStudio) && placeReady !== selectedStudio.id;
  // The instant booking place being switched to (undefined: none).
  const [placeSwitching, setPlaceSwitching] = useState(undefined);

  // Step 3 – contact
  // First and last name; saved together as one name.
  const [contactFirst, setContactFirst] = useState('');
  const [contactLast, setContactLast] = useState('');
  const contactName = joinName(contactFirst, contactLast);
  // Accepts a full name (or an updater), as prefills give one.
  function setContactName(update) {
    const next = typeof update === 'function' ? update(contactName) : update;
    if (next === contactName) return;
    const parts = splitName(next);
    setContactFirst(parts.first);
    setContactLast(parts.last);
  }
  const [contactEmail, setContactEmail] = useState('');
  // Phone: the country code and the number typed; saved as "+61 412 345 678".
  const [phoneCountry, setPhoneCountry] = useState(DEFAULT_COUNTRY);
  const [phoneNumber, setPhoneNumber] = useState('');
  // Start the phone field in the client's own country (after the page loads, so the
  // first render matches the server's). A saved or typed number keeps its country.
  useEffect(() => {
    setPhoneCountry(c => (c === DEFAULT_COUNTRY ? detectCountry() : c));
  }, []);
  const contactPhone = fullPhone(phoneCountry, phoneNumber);
  // Accepts a saved phone (or an updater), as prefills give one.
  function setContactPhone(update) {
    const next = typeof update === 'function' ? update(contactPhone) : update;
    if (next === contactPhone) return;
    const parts = splitPhone(next);
    setPhoneCountry(parts.code);
    setPhoneNumber(parts.number);
  }
  // "Send me SMS reminders", ticked unless the client unticks it. It becomes their setting.
  const [smsReminders, setSmsReminders] = useState(true);
  // "Send me offers and updates" from the studio: never pre-ticked (Australian spam rules
  // need the client to opt in themselves).
  const [offers, setOffers] = useState(false);
  // "Create a Vanta account with these details", ticked like the reminders box; needs a password.
  const [createAccount, setCreateAccount] = useState(true);
  const [accountPassword, setAccountPassword] = useState('');
  // The booking's studio has its own booking form: ask the questions it asks.
  const [studioForm, setStudioForm] = useState(null);
  // The booking's studio is on Vanta Studio: its form is the whole form there.
  const [studioFormOnly, setStudioFormOnly] = useState(false);
  // The artist's own booking form: which questions they ask (Settings > Your forms).
  const [artistForm, setArtistForm] = useState(null);
  const [allergies, setAllergies] = useState('');
  const [homeAddress, setHomeAddress] = useState('');

  // Submit
  const [submitting, setSubmitting] = useState(false);
  const [submitProgress, setSubmitProgress] = useState(0);
  const [submitPhase, setSubmitPhase] = useState('');
  const [submitError, setSubmitError] = useState('');

  // Unlock scroll — global CSS locks html/body overflow for the marketing pages
  useEffect(() => {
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

  // ── Init ──────────────────────────────────────────────────────────────────

  useEffect(() => {
    if (!artistReference) { setView('error'); return; }
    const controller = new AbortController();
    let active = true;
    setView('loading');
    setArtistId(null);

    async function init() {
      const resolvedArtistId = await resolveBookingArtist(artistReference, BACKEND_URL, fetch, controller.signal);
      const [artistData, refData, scheduleData, { data: { session } }, flashPost, instant, formData] = await Promise.all([
        // Unreachable or failing server: "try again", not "Artist not found".
        fetch(`${BACKEND_URL}/artists/${resolvedArtistId}`, { signal: controller.signal }).then(r => (r.ok ? r.json() : r.status >= 500 ? { offline: true } : null)).catch(err => (unreachable(err) ? { offline: true } : null)),
        fetch(`${BACKEND_URL}/artists/${resolvedArtistId}/referral-code`, { signal: controller.signal }).then(r => r.ok ? r.json() : {}).catch(() => ({})),
        fetch(`${BACKEND_URL}/artists/${resolvedArtistId}/work-schedule`, { signal: controller.signal }).then(r => r.ok ? r.json() : { schedule: [] }).catch(() => ({ schedule: [] })),
        supabase.auth.getSession(),
        isFlashReference(flashReference)
          ? fetch(`${BACKEND_URL}/tattoos/${flashReference.trim()}`, { signal: controller.signal, cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null)
          : Promise.resolve(null),
        fetch(`${BACKEND_URL}/artists/${resolvedArtistId}/instant-booking`, { signal: controller.signal, cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch(`${BACKEND_URL}/artists/${resolvedArtistId}/booking-form`, { signal: controller.signal, cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null),
      ]);
      if (!active) return;
      if (artistData?.offline) { setView('offline'); return; }
      if (!artistData || artistData.error) { setView('error'); return; }
      if (flashReference) {
        const state = flashBookingState(flashPost, resolvedArtistId);
        if (state.status === 'ok') {
          const prefill = flashPrefill(state.post);
          setFlash(state.post);
          setFlashMessage('');
          setDesignDetails(prefill.designDetails);
          setBodyLocations(prefill.bodyLocations);
          setColourStyle(prefill.colourStyle);
          setColourDetails(prefill.colourDetails);
        } else {
          setFlash(null);
          setFlashMessage(flashNotice(state, artistData.name));
        }
      }
      setArtistId(resolvedArtistId);
      setArtist(artistData);
      const locations = bookingStudios(artistData);
      setSelectedStudioId(locations.length === 1 ? locations[0].id : '');
      setAvailabilityWindows([]);
      setPushToLater(false);
      setEarliestDate('');
      setReferralCode(refData?.referral_code || null);
      const sched = scheduleData?.schedule || [];
      setArtistSchedule(sched);
      setPageCurrency(instant?.currency);
      setInstantInfo(instant);
      setPlaceInfo(instant);
      setArtistForm(previewForm || formData?.fields || null);
      // Several studios: load each one now, so choosing one on the first step is instant.
      if (locations.length > 1) {
        placeCache.current = {};
        for (const place of locations) {
          placeCache.current[place.id] = fetch(`${BACKEND_URL}/artists/${resolvedArtistId}/instant-booking?studio_id=${encodeURIComponent(place.id)}`, { cache: 'no-store' })
            .then(r => (r.ok ? r.json() : null)).catch(() => null);
        }
      }
      const back = paymentReturn(new URLSearchParams(window.location.search));
      if (back) { setPayment({ ...back, state: 'checking' }); setView('payment'); if (session) setSession(session); return; }
      if (session) { setSession(session); prefillContact(session); setView('form'); }
      else { prefillRemembered(); setView(guest ? 'form' : 'auth'); }
    }
    init().catch(err => {
      if (!active) return;
      if (err?.redirectTo) { window.location.replace(err.redirectTo); return; }
      setView(unreachable(err) ? 'offline' : 'error');
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!session) return;
      // Covers email-confirmation redirects and any other path that establishes
      // a session outside handleAuth (which already calls this itself).
      if (event === 'SIGNED_IN') createProfile(session, '');
      setSession(session); prefillContact(session);
      setView(current => current === 'auth' ? 'form' : current);
    });
    return () => { active = false; controller.abort(); subscription.unsubscribe(); };
  }, [artistReference, flashReference]);

  // A returning guest's details, saved on this device after their last booking.
  function prefillRemembered() {
    try {
      const saved = JSON.parse(localStorage.getItem(REMEMBERED_CONTACT_KEY) || 'null');
      if (!saved) return;
      setContactName(n => n || saved.name || '');
      setContactEmail(e => e || saved.email || '');
      setContactPhone(p => p || saved.phone || '');
      setContactDob(d => d || saved.dob || '');
    } catch {}
  }

  async function prefillContact(session) {
    const meta = session.user?.user_metadata;
    setContactName(n => n || meta?.full_name || '');
    setContactEmail(e => e || session.user?.email || '');
    try {
      const res = await fetch(`${BACKEND_URL}/auth/users/me`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (res.ok) {
        const profile = await res.json();
        if (profile.phone) setContactPhone(p => p || profile.phone);
      }
    } catch {}
    try {
      const response = await fetch(`${BACKEND_URL}/auth/users/me/contact-email`, { headers: { Authorization: `Bearer ${session.access_token}` }, cache: 'no-store' });
      if (response.ok) {
        const { contact_email } = await response.json();
        if (contact_email) setContactEmail(current => !current || current === session.user?.email ? contact_email : current);
      }
    } catch {}
  }

  useEffect(() => {
    function updateContact(event) {
      if (event.detail?.userId !== session?.user?.id || !event.detail?.email) return;
      setContactEmail(current => !current || current === session.user?.email ? event.detail.email : current);
    }
    window.addEventListener('vanta:contact-email-updated', updateContact);
    return () => window.removeEventListener('vanta:contact-email-updated', updateContact);
  }, [session?.user?.id]);

  // ── Auth ──────────────────────────────────────────────────────────────────

  async function createProfile(session, name, code = '', complete = false) {
    try {
      const profileResponse = await fetch(`${BACKEND_URL}/auth/users/me`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ name: name || 'User', accountType: 'user', termsAcceptedVersion: '1.0' }),
      });
      if (profileResponse.ok && complete) await fetch(`${BACKEND_URL}/referral/signup`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ code }),
      });
    } catch {}
  }

  async function patchReferralSource(session, source) {
    try {
      await fetch(`${BACKEND_URL}/auth/users/me`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ referralSource: source }),
      });
    } catch {}
  }

  async function handleAuth(e) {
    e.preventDefault();
    setAuthError('');
    if (authMode === 'signup' && !authConsent) {
      setAuthError(tr('You must agree to the Terms of Use and Privacy Policy.'));
      return;
    }
    setAuthLoading(true);
    try {
      if (authMode === 'login') {
        const { data, error } = await supabase.auth.signInWithPassword({ email: authEmail, password: authPassword });
        if (error) throw error;
        // Idempotent on the backend (returns the existing profile if one's already
        // there) -- covers a returning client whose profile never got created,
        // e.g. because the signup-time call below failed silently.
        await createProfile(data.session, '', '', true);
        setSession(data.session);
        prefillContact(data.session);
        setView('form');
      } else {
        let session;
        try {
          session = await createAccountAndSignIn({ email: authEmail, password: authPassword, name: authName });
        } catch (err) {
          if (err.code === 'exists') setAuthMode('login');
          throw err;
        }
        await createProfile(session, authName, referralCode || '', true);
        await patchReferralSource(session, 'artist');
        setContactName(authName || '');
        setContactEmail(authEmail);
        setSession(session);
        setView('form');
      }
    } catch (err) {
      setAuthError(problem(err, tr('Something went wrong. Please try again.')));
    } finally {
      setAuthLoading(false);
    }
  }

  // ── Photos ────────────────────────────────────────────────────────────────

  async function handlePhotoChange(e) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const remaining = 5 - photoFiles.length;
    const toAdd = files.slice(0, remaining);
    const previews = await Promise.all(toAdd.map(readFileAsDataURL));
    setPhotoFiles(prev => [...prev, ...toAdd]);
    setPhotoPreviews(prev => [...prev, ...previews]);
    e.target.value = '';
  }

  function removePhoto(idx) {
    setPhotoFiles(prev => prev.filter((_, i) => i !== idx));
    setPhotoPreviews(prev => prev.filter((_, i) => i !== idx));
  }

  // ── Navigation ────────────────────────────────────────────────────────────

  // What this step still needs before Continue works (shown under the button).
  function missingNow() {
    if (page === -1) return selectedStudio ? [] : [tr('A studio')];
    return stepNeeds(page, {
      asks, needs, types, chosenType, sessionType,
      isPiercing, designDetails, bodyLocations, tattooSize, skinTone, colourStyle, photoCount: photoFiles.length, notes,
      instantMode, instantChoice, instantStart, studios, selectedStudio, windows: availabilityWindows, schedule: studioSchedule,
      restrictSchedule, pushToLater, earliestDate,
      // A signed-in client isn't a guest even without ?signin=1 (the form hides the guest-only fields).
      first: contactFirst, last: contactLast, email: contactEmail, phoneCountry, phone: phoneNumber, guest: guest && !session, dob: contactDob,
      session, createAccount, password: accountPassword, allergies, address: homeAddress,
    });
  }

  function nextEnabled() {
    if (page === -1) return Boolean(selectedStudio) && placeReady === selectedStudio.id;
    return missingNow().length === 0;
  }

  // The artist's appointment types at this place (empty: the standard sizes).
  const types = offeredTypes(instantMode ? instantInfo : placeInfo, instantMode);
  const chosenType = types.find(t => t.id === appointmentTypeId) || null;
  // The artist's work shown under each appointment type here, by type id.
  const typeWork = (instantMode ? instantInfo : placeInfo)?.type_tattoos || {};
  // Without appointment types, an artist who only tattoos (or only pierces) leaves nothing
  // to choose: it's picked for the client.
  const onlyChoice = !types.length && artist ? sessionChoicesFor(artist.serviceType) : [];
  useEffect(() => {
    if (onlyChoice.length === 1 && !sessionType) setSessionType(onlyChoice[0]);
  }, [onlyChoice.length === 1 ? onlyChoice[0] : '', sessionType]); // eslint-disable-line react-hooks/exhaustive-deps
  function chooseType(type) {
    setAppointmentTypeId(type.id);
    if (pickedWork && pickedWork.typeId !== type.id) setPickedWork(null);
    const size = sessionTypeFor(type, artist?.serviceType);
    if ((sessionType === 'piercing') !== (size === 'piercing')) setBodyLocations([]);
    setSessionType(size);
    if (instantMode && type.id !== instantType) {
      setInstantType(type.id);
      setInstantStart('');
      // This month's times start loading now, so they're ready by the time step.
      const today = todayIn(instantInfo.timezone);
      prefetchMonth({ backend: BACKEND_URL, artistId, place: timesPlace(instantInfo), typeId: type.id, month: openTimesMonth(today), today });
    }
  }

  // Instant booking at another of the artist's places: its own types, times and deposit.
  async function chooseInstantPlace(studioId) {
    if ((instantInfo?.studio_id || null) === studioId || placeSwitching !== undefined) return;
    const param = studioId || 'personal';
    setPlaceSwitching(studioId);
    const next = await fetch(`${BACKEND_URL}/artists/${artistId}/instant-booking?studio_id=${encodeURIComponent(param)}`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null)).catch(() => null);
    setPlaceSwitching(undefined);
    if (!next?.available) { setSubmitError(tr('That place isn’t taking instant bookings right now.')); return; }
    setInstantInfo(next);
    setPlaceInfo(next);
    setInstantType('');
    setAppointmentTypeId('');
    setPickedWork(null);
    setInstantStart('');
    setSubmitError('');
  }

  // Which studio the booking goes to: the one picked, or the instant booking's place.
  const bookingStudioId = (instantMode ? instantInfo?.studio_id : selectedStudio?.id) || '';
  useEffect(() => {
    if (!bookingStudioId) { setStudioForm(null); setStudioFormOnly(false); return; }
    const controller = new AbortController();
    fetch(`${BACKEND_URL}/studios/${bookingStudioId}/form-config`, { signal: controller.signal, cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null)).then(cfg => {
        setStudioForm(cfg?.fields || null);
        setStudioFormOnly(Boolean(cfg?.managed && cfg?.fields));
      }).catch(() => {});
    return () => controller.abort();
  }, [bookingStudioId]);
  const asks = key => formQuestion(artistForm, studioForm, key, studioFormOnly).asked;
  const needs = key => formQuestion(artistForm, studioForm, key, studioFormOnly).required;

  function chooseStudio(id) {
    if (id === selectedStudioId) return;
    setSelectedStudioId(id);
    setAvailabilityWindows([]);
    setPushToLater(false);
    setEarliestDate('');
    setSubmitError('');
  }

  // Studio step: that studio's instant booking and appointment types, loaded when the
  // page opened. Not taking instant bookings there → a request.
  async function chooseBookingStudio(id) {
    if (id === selectedStudioId) return;
    chooseStudio(id);
    latestStudio.current = id;
    setPlaceReady('');
    setInstantType('');
    setInstantStart('');
    setAppointmentTypeId('');
    setPickedWork(null);
    const loading = placeCache.current[id] || fetch(`${BACKEND_URL}/artists/${artistId}/instant-booking?studio_id=${encodeURIComponent(id)}`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null)).catch(() => null);
    placeCache.current[id] = loading;
    const next = await loading;
    if (latestStudio.current !== id) return; // the client picked another studio meanwhile
    setInstantInfo(next?.available ? next : null);
    setPlaceInfo(next);
    setPlaceReady(id);
  }

  function handleNext() {
    setStepError('');
    // Not ready: say what's missing (only once they've tried to go on).
    if (!nextEnabled()) { setTriedNext(true); return; }
    if (step < totalSteps - 1) { setStep(s => s + 1); }
    else if (!previewing) { handleSubmit(); }
  }

  useEffect(() => {
    pageRef.current?.scrollTo({ top: 0 });
  }, [step, view]);

  useEffect(() => { lastStepRef.current = step; setTriedNext(false); }, [step]);

  // Once the request is sent, focus moves to "Request sent!" so screen readers announce it.
  useEffect(() => {
    if (view !== 'success') return undefined;
    const frame = requestAnimationFrame(() => {
      const heading = pageRef.current?.querySelector('.bk-screen h1');
      if (!heading) return;
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [view]);

  // After Continue or Back, focus moves to the new step's heading so screen readers announce the
  // step (it otherwise stays on the button bar). Nothing changes for taps.
  const focusedStep = useRef(step);
  useEffect(() => {
    if (focusedStep.current === step) return undefined;
    focusedStep.current = step;
    const frame = requestAnimationFrame(() => {
      const heading = pageRef.current?.querySelector('.bk-screen h2');
      if (!heading) return;
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [step]);

  useEffect(() => {
    const el = pageRef.current;
    if (!el) return undefined;
    const onScroll = () => setScrolled(el.scrollTop > 2);
    onScroll();
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => el.removeEventListener('scroll', onScroll);
  }, [view]);

  useEffect(() => {
    const root = pageRef.current, target = largeTitleRef.current;
    if (!root || !target || typeof IntersectionObserver === 'undefined') { setTitleTucked(false); return undefined; }
    // Tucked once the artist's name has gone under the 52px bar.
    const observer = new IntersectionObserver(([entry]) => setTitleTucked(!entry.isIntersecting), { root, rootMargin: '-52px 0px 0px 0px', threshold: 0 });
    observer.observe(target);
    return () => observer.disconnect();
  }, [view, step, artist]);

  function handleBack() {
    setStepError('');
    if (step === 0) { /* can't go back from first step */ } else { setStep(s => s - 1); }
  }

  // ── Submit ────────────────────────────────────────────────────────────────

  async function handleSubmit() {
    if ((!session && !guest) || !artistId) return;
    const wantsAccount = !session && createAccount;
    if (wantsAccount && accountPassword.length < 8) { setSubmitError(tr('Choose a password of at least 8 characters, or untick "Create a Vanta account".')); return; }
    if (!instantMode && studios.length && !selectedStudio) { setSubmitError(tr('Choose a studio for your booking.')); return; }
    if (!instantMode && availabilityWindows.length && !windowsFitSchedule(availabilityWindows, studioSchedule, restrictSchedule)) {
      setSubmitError(tr('Choose availability within the working hours at your selected studio.')); return;
    }
    setSubmitting(true);
    setSubmitError('');
    setSubmitProgress(0);
    setSubmitPhase('');

    let activeSession = session;
    try {
      // Their account first (instant, no email code), then the booking is made under it.
      if (wantsAccount) {
        setSubmitPhase(tr('Creating your account…'));
        try {
          activeSession = await createAccountAndSignIn({ email: contactEmail, password: accountPassword, name: contactName });
        } catch (err) {
          if (err.code === 'exists') throw new Error(tr('You already have a Vanta account with this email. Sign in, or untick "Create a Vanta account" to book as a guest.'));
          throw err;
        }
        await createProfile(activeSession, contactName.trim(), referralCode || '', true);
        await patchReferralSource(activeSession, 'artist');
        setSession(activeSession);
      }
      const asGuest = !activeSession;
      let refImages = [];
      // Instant booking: nothing is sent until they've paid. Their photos wait in this
      // browser and are uploaded on the way back from payment (if the browser can't keep
      // them, e.g. some private windows, they're uploaded now instead).
      // A free appointment has nothing to pay, so its photos go with the booking.
      const photosAfterPayment = instantMode && Number(instantChoice?.deposit) > 0 && photoFiles.length > 0 && await canKeepPhotos();

      if (photoFiles.length > 0 && !photosAfterPayment) {
        setSubmitPhase(tr('Uploading photos…'));
        setSubmitProgress(0.05);
        refImages = await uploadReferencePhotos(photoFiles, artistId, activeSession, ratio => setSubmitProgress(0.05 + ratio * 0.65));
        setSubmitProgress(0.7);
      }

      setSubmitPhase(instantMode ? (Number(instantChoice?.deposit) > 0 ? tr('Opening secure payment…') : tr('Booking your appointment…')) : tr('Sending your request…'));
      setSubmitProgress(photoFiles.length > 0 ? 0.72 : 0.3);
      // tick slowly while the server processes so the bar keeps moving
      const ticker = setInterval(() => {
        setSubmitProgress(p => p < 0.92 ? p + 0.02 : p);
      }, 200);

      const colourValue = colourStyle === 'Color' && colourDetails.trim()
        ? `Color (${colourDetails.trim()})`
        : colourStyle || undefined;

      const body = {
        artist_id: artistId,
        ...(selectedStudio && !instantMode ? { studio_id: selectedStudio.id } : {}),
        // Instant: the place the time was picked at (none = the artist's own bookings).
        ...(instantMode && instantInfo.studio_id ? { studio_id: instantInfo.studio_id } : {}),
        requester_name: contactName.trim(),
        requester_email: contactEmail.trim(),
        requester_phone: contactPhone.trim(),
        sms_reminder_opt_in: smsReminders && !!contactPhone.trim(),
        marketing_opt_in: offers,
        ...(asks('allergies') && allergies.trim() ? { allergies: allergies.trim() } : {}),
        ...(asks('address') && homeAddress.trim() ? { address: homeAddress.trim() } : {}),
        session_type: sessionType,
        design_details: isPiercing || asks('design_details') ? designDetails.trim() : '',
        body_location: isPiercing || asks('body_location') ? bodyLocations.join(', ') : '',
        color: isPiercing || !asks('color') ? undefined : colourValue,
        ...(!isPiercing && asks('size') && tattooSize.trim() ? { size: `${tattooSize.trim()}${sizeUnit}`, size_unit: sizeUnit } : {}),
        ...(!isPiercing && asks('skin_tone') && skinTone ? { skin_tone: skinTone } : {}),
        availability_windows: (asks('availability_windows') ? availabilityWindows : []).map(w => ({
          day_of_week: w.dayOfWeek,
          start_time: w.startTime,
          end_time: w.endTime,
        })),
        push_to_later: pushToLater,
        reference_images: refImages,
        source: 'personal',
        ...(asGuest ? { dob: contactDob } : {}),
        ...(flash ? { flash_tattoo_id: flash.id } : {}),
        // The piece picked under the chosen appointment.
        ...(!flash && pickedWork && chosenType && pickedWork.typeId === chosenType.id ? { reference_tattoo_id: pickedWork.id } : {}),
        // A request for one of the artist's appointment types.
        ...(!instantMode && chosenType ? { appointment_type_id: chosenType.id } : {}),
      };
      if (asks('notes') && notes.trim()) body.additional_notes = notes.trim();
      if (!pushToLater && earliestDate) body.earliest_date = earliestDate;
      if (pushToLater && earliestDate) body.earliest_date = earliestDate;
      if (instantMode) {
        // The picked time instead of availability; the client pays next to lock it in.
        body.availability_windows = [];
        body.push_to_later = false;
        delete body.earliest_date;
        body.instant = { appointment_type_id: instantType, start_time: instantStart, return_url: returnURL(window.location.href) };
        if (photosAfterPayment) body.photos_after_payment = photoFiles.length;
      }

      const res = await fetch(`${BACKEND_URL}/bookings${asGuest ? '/guest' : ''}`, {
        method: 'POST',
        headers: asGuest ? { 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json', Authorization: `Bearer ${activeSession.access_token}` },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        clearInterval(ticker);
        const err = await res.json().catch(() => ({}));
        if (instantMode && res.status === 409) {
          // Someone else got the time first: pick another, from fresh times.
          clearOpenTimes();
          setInstantStart('');
          setStep(2 + studioStep);
          setStepError(err.error || tr('That time was just taken. Pick another time.'));
          return;
        }
        throw new Error(err.error || tr('Request failed ({status})', { status: res.status }));
      }
      clearInterval(ticker);
      const created = await res.json().catch(() => ({}));
      if (instantMode && created.instant?.checkout_url) {
        // A free appointment is already booked: its link is the "you're booked" page.
        setSubmitPhase(created.instant.confirmed ? tr('Booking your appointment…') : tr('Opening secure payment…'));
        setSubmitProgress(1);
        if (photosAfterPayment) {
          // Kept against the checkout; the return page uploads them once it's paid.
          await keepPhotos(created.instant.checkout_id || created.id, artistId, photoFiles).catch(() => {});
        }
        window.location.assign(created.instant.checkout_url);
        return;
      }
      setSubmitProgress(1);
      if (asGuest) {
        try {
          localStorage.setItem(REMEMBERED_CONTACT_KEY, JSON.stringify({
            name: contactName.trim(), email: contactEmail.trim(), phone: contactPhone.trim(), dob: contactDob,
          }));
        } catch {}
      }
      setView('success');
    } catch (err) {
      setSubmitError(problem(err, tr('Something went wrong. Please try again.')));
    } finally {
      setSubmitting(false);
      setSubmitPhase('');
    }
  }

  // ── Back from payment ─────────────────────────────────────────────────────

  useEffect(() => {
    if (!payment || payment.state !== 'checking') return;
    let live = true;
    const { booking, token, result } = payment;
    if (result === 'cancelled') {
      // They left payment: give the time back straight away.
      forgetPhotos(booking);
      fetch(`${BACKEND_URL}/bookings/${booking}/instant-release`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) })
        .catch(() => {})
        .finally(() => { if (live) setPayment(p => ({ ...p, state: 'released' })); });
      return () => { live = false; };
    }
    // Paid: the payment confirms the booking a moment later.
    let tries = 0;
    async function check() {
      const res = await fetch(`${BACKEND_URL}/bookings/${booking}/instant-status?t=${encodeURIComponent(token)}`, { cache: 'no-store' }).catch(() => null);
      const data = res?.ok ? await res.json().catch(() => null) : null;
      if (!live) return;
      if (data?.state === 'booked') {
        // Now that they've paid, their photos go to the booking (next effect).
        const kept = await keptPhotos(booking);
        if (!live) return;
        setPayment(p => ({ ...p, ...data, ...(kept ? { state: 'photos', photoProgress: 0, kept } : {}) }));
        return;
      }
      if (data?.state === 'closed') { setPayment(p => ({ ...p, ...data })); return; }
      // Paid from their bank: booked once the money arrives (an email says so).
      if (data?.state === 'processing') { setPayment(p => ({ ...p, ...data })); return; }
      if (++tries >= 15) { setPayment(p => ({ ...p, ...(data || {}), state: 'waiting' })); return; }
      setTimeout(check, 2000);
    }
    check();
    return () => { live = false; };
  }, [payment]);

  // Paid: upload the photos kept while they paid, and add them to the booking.
  const paymentState = payment?.state;
  useEffect(() => {
    if (paymentState !== 'photos' || !payment?.kept) return;
    let live = true;
    const { booking, token, kept } = payment;
    (async () => {
      try {
        const images = await uploadReferencePhotos(kept.files, kept.artistId, null, ratio => live && setPayment(p => ({ ...p, photoProgress: ratio })));
        const res = await fetch(`${BACKEND_URL}/bookings/${booking}/instant-photos`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, reference_images: images }),
        });
        if (!res.ok) throw new Error('photos');
        forgetPhotos(booking);
        if (live) setPayment(p => ({ ...p, state: 'booked', kept: null }));
      } catch {
        if (live) setPayment(p => ({ ...p, state: 'booked', kept: null, photosFailed: true }));
      }
    })();
    return () => { live = false; };
    // Runs once per photo step; progress updates don't restart it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentState]);

  function bookAgain() {
    window.location.assign(returnURL(window.location.href));
  }

  // ── Render ────────────────────────────────────────────────────────────────

  if (view === 'loading') {
    return (
      <BrandLoader />
    );
  }

  if (view === 'offline') {
    return (
      <div className="booking-page" style={{ display: 'flex', justifyContent: 'center', padding: '40px 20px' }}>
        <div style={s.card} role="alert">
          <p style={{ margin: '0 0 20px' }}><Wordmark size={24} /></p>
          <h1 style={s.heading}>{tr('Something went wrong')}</h1>
          <p style={s.muted}>{tr('Please check your connection and try again.')}</p>
          <button type="button" style={s.submitBtn} onClick={() => window.location.reload()}>{tr('Try again')}</button>
        </div>
      </div>
    );
  }

  if (view === 'error') {
    return (
      <div className="booking-page" style={{ display: 'flex', justifyContent: 'center', padding: '40px 20px' }}>
        <div style={s.card}>
          <p style={{ margin: '0 0 20px' }}><Wordmark size={24} /></p>
          <h1 style={s.heading}>{tr('Artist not found')}</h1>
          <p style={s.muted}>{tr('This booking link may be invalid or expired.')}</p>
        </div>
      </div>
    );
  }

  // Later form steps leave out the artist and heading, so the step itself is up top.
  const firstScreen = view !== 'form' || step === 0;

  const inForm = view === 'form';
  const stepName = page === -1 ? tr('Studio') : page === 2 && (instantMode || !asks('availability_windows')) ? tr('Time') : tr(STEP_TITLES[page]);
  const barTitle = inForm && !firstScreen ? stepName : (titleTucked && artist ? artist.name : '');
  const onBarBack = inForm && step > 0 ? handleBack : view === 'auth' ? () => setGuest(true) : null;
  const slide = step < lastStepRef.current ? 'back' : 'fwd';
  const missing = inForm && triedNext && !submitting && !studioLoading ? missingNow() : [];

  return (
    <div className="booking-page bk-app" ref={pageRef} style={{ animation: 'booking-fade-in 0.35s ease' }}>
      <div className="bk-shell">
      <header className="bk-bar" data-raised={scrolled || undefined}>
        <div className="bk-bar-inner">
          {onBarBack ? (
            <button type="button" className="bk-bar-back" onClick={onBarBack} aria-label={view === 'auth' ? tr('Back to booking') : tr('Back')}>
              <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12.5 4 6.5 10l6 6" /></svg>
            </button>
          ) : <span aria-hidden="true" />}
          <div className="bk-bar-title" data-hidden={!barTitle || undefined} aria-hidden={!barTitle || undefined}>
            {firstScreen && artist?.profileImage && <img src={artist.profileImage} alt="" className="bk-bar-avatar" />}
            <span>{barTitle || artist?.name || ''}</span>
          </div>
          {inForm ? <span className="bk-bar-count">{tr('{n} of {total}', { n: step + 1, total: totalSteps })}</span> : <span aria-hidden="true" />}
        </div>
        {inForm && (
          <div className="bk-progress" role="progressbar" aria-label={tr('Booking progress')} aria-valuemin={1} aria-valuemax={totalSteps} aria-valuenow={step + 1}>
            <div style={{ width: `${((step + 1) / totalSteps) * 100}%` }} />
          </div>
        )}
      </header>
      <div style={s.pageInner} className="bk-main">
        <div style={s.card} key={inForm ? `step-${step}` : view} className={`bk-screen${inForm && slide === 'back' ? ' bk-screen--back' : ''}`}>

          {/* Artist header: on the first step only (and outside the form). */}
          {artist && firstScreen && (
            <div style={s.artistHeader} ref={largeTitleRef}>
              {artist.profileImage ? (
                <img src={artist.profileImage} alt="" style={s.avatar} />
              ) : (
                <div aria-hidden="true" style={s.avatarPlaceholder}>
                  <span style={s.avatarInitial}>{(artist.name || 'A')[0].toUpperCase()}</span>
                </div>
              )}
              <div style={s.artistName}>{artist.name}</div>
            </div>
          )}

          {flash && firstScreen && <FlashCard post={flash} />}
          {!flash && flashMessage && view !== 'success' && <p style={s.flashNotice}>{tr(flashMessage)}</p>}

          {/* Artists at a Vanta Studio studio are booked instantly through the studio's form. */}
          {/* ── Back from payment ── */}
          {view === 'payment' && payment && (
            <div aria-live="polite">
              {payment.state === 'checking' && (
                <>
                  <h1 style={s.heading}>{payment.result === 'paid' ? tr('Confirming your booking…') : tr('One moment…')}</h1>
                  <p style={s.muted}>{tr('This only takes a few seconds.')}</p>
                </>
              )}
              {payment.state === 'photos' && (
                <>
                  <div aria-hidden="true" style={s.successIcon}>✓</div>
                  <h1 style={s.heading}>{tr('Payment received')}</h1>
                  <p style={s.muted}>{tr('Adding your reference photos to the booking…')}</p>
                  <div style={s.progressTrack} role="progressbar" aria-label={tr('Uploading photos')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((payment.photoProgress || 0) * 100)}>
                    <div style={{ ...s.progressFill, width: `${Math.max(6, Math.round((payment.photoProgress || 0) * 100))}%` }} />
                  </div>
                </>
              )}
              {payment.state === 'booked' && (
                <>
                  <div aria-hidden="true" style={s.successIcon}>✓</div>
                  <h1 style={s.heading}>{tr('You’re booked in')}</h1>
                  <p style={s.muted}>
                    {payment.chosen_time && instantInfo?.timezone ? `${tr('{when} with {artist}.', { when: formatWhen(payment.chosen_time, instantInfo.timezone), artist: artist?.name || tr('your artist') })}${gap()}` : ''}
                    {payment.free ? tr('A confirmation is on its way to your email.') : tr('Your deposit is paid and a confirmation is on its way to your email.')}
                  </p>
                  {payment.photosFailed && (
                    <p role="alert" style={{ ...s.error, marginBottom: 20 }}>{tr('Your reference photos couldn’t be added. Your booking is safe; send them to {artist} directly.', { artist: artist?.name || tr('your artist') })}</p>
                  )}
                  <AppPromo />
                </>
              )}
              {payment.state === 'waiting' && (
                <>
                  <div aria-hidden="true" style={s.successIcon}>✓</div>
                  <h1 style={s.heading}>{tr('Payment received')}</h1>
                  <p style={s.muted}>{tr('We’re confirming your booking now. You’ll get an email as soon as it’s done.')}</p>
                  <AppPromo />
                </>
              )}
              {payment.state === 'processing' && (
                <>
                  <div aria-hidden="true" style={s.successIcon}>✓</div>
                  <h1 style={s.heading}>{tr('Your bank payment is on its way')}</h1>
                  <p style={s.muted}>
                    {payment.chosen_time && instantInfo?.timezone ? `${tr('{when} is held for you.', { when: formatWhen(payment.chosen_time, instantInfo.timezone) })}${gap()}` : `${tr('Your time is held for you.')}${gap()}`}
                    {tr('Bank payments can take a little while to arrive. You’ll get an email as soon as it has and you’re booked in.')}
                  </p>
                  <AppPromo />
                </>
              )}
              {payment.state === 'closed' && (
                <>
                  <h1 style={s.heading}>{tr('This time is no longer held')}</h1>
                  <p style={s.muted}>{tr('The hold ran out before payment finished, so you haven’t been charged for it. Pick a time again to book.')}</p>
                  <button type="button" style={{ ...s.submitBtn, marginTop: 8 }} onClick={bookAgain}>{tr('Pick a time')}</button>
                </>
              )}
              {payment.state === 'released' && (
                <>
                  <h1 style={s.heading}>{tr('Payment cancelled')}</h1>
                  <p style={s.muted}>{tr('You haven’t been charged and the time wasn’t booked. You can pick a time again whenever you’re ready.')}</p>
                  <button type="button" style={{ ...s.submitBtn, marginTop: 8 }} onClick={bookAgain}>{tr('Book again')}</button>
                </>
              )}
            </div>
          )}

          {/* ── Auth ── */}
          {view === 'auth' && (
            <>
              <h1 style={s.heading}>{tr('Sign in')}</h1>
              <p style={s.muted}>{tr('Optional: your details are filled in for you, and your bookings are in the Vanta app.')}</p>

              <button type="button" style={{ ...s.submitBtn, marginTop: 4 }} onClick={() => setGuest(true)}>
                {tr('Back to booking')}
              </button>

              <SocialSignIn consentAccepted disabled={authLoading} />
              <p style={{ ...s.muted, fontSize: 12, marginTop: 12 }}>
                {trParts('By continuing with Apple or Google, you agree to the {terms} and {privacy}.', {
                  terms: <a href="https://www.vanta.tattoo/terms" target="_blank" rel="noopener noreferrer" style={s.consentLink}>{tr('Terms of Use')}</a>,
                  privacy: <a href="https://www.vanta.tattoo/privacy" target="_blank" rel="noopener noreferrer" style={s.consentLink}>{tr('Privacy Policy')}</a>,
                })}
              </p>

              {!showEmailAuth && (
                // One tap each: returning clients go straight to log-in, new ones to sign-up.
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                  <button type="button" style={{ ...s.emailAuthLink, margin: 0, padding: '0 4px' }} onClick={() => { setAuthMode('login'); setShowEmailAuth(true); }}>
                    {tr('Log in with email')}
                  </button>
                  <span aria-hidden="true" style={{ color: 'rgba(var(--ink-rgb), 0.3)' }}>·</span>
                  <button type="button" style={{ ...s.emailAuthLink, margin: 0, padding: '0 4px' }} onClick={() => { setAuthMode('signup'); setShowEmailAuth(true); }}>
                    {tr('Create account')}
                  </button>
                </div>
              )}

              {showEmailAuth && <>
              <div style={s.authDivider}>
                <div style={s.authDividerLine} />
                <span style={s.authDividerLabel}>{tr('or use email')}</span>
                <div style={s.authDividerLine} />
              </div>


              <div style={s.tabs}>
                <button type="button" aria-pressed={authMode === 'signup'} style={{ ...s.tab, ...(authMode === 'signup' ? s.tabActive : {}) }} onClick={() => { setAuthMode('signup'); setAuthError(''); }}>
                  {tr('Create account')}
                </button>
                <button type="button" aria-pressed={authMode === 'login'} style={{ ...s.tab, ...(authMode === 'login' ? s.tabActive : {}) }} onClick={() => { setAuthMode('login'); setAuthError(''); }}>
                  {tr('Log in')}
                </button>
              </div>

              <form onSubmit={handleAuth} style={s.form}>
                {authMode === 'signup' && (
                  <div style={s.field}>
                    <label htmlFor="bk-auth-name" style={s.label}>{tr('Name')}</label>
                    <input id="bk-auth-name" style={s.input} type="text" autoComplete="name" placeholder={tr('Your name')} value={authName} onChange={e => setAuthName(e.target.value)} />
                  </div>
                )}
                <div style={s.field}>
                  <label htmlFor="bk-auth-email" style={s.label}>{tr('Email')}</label>
                  <input id="bk-auth-email" style={s.input} type="email" autoComplete="email" autoCapitalize="none" placeholder="you@example.com" value={authEmail} onChange={e => setAuthEmail(e.target.value)} required />
                </div>
                <div style={s.field}>
                  <label htmlFor="bk-auth-password" style={s.label}>{tr('Password')}</label>
                  <input id="bk-auth-password" style={s.input} type="password" autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'} placeholder="••••••••" value={authPassword} onChange={e => setAuthPassword(e.target.value)} required minLength={authMode === 'signup' ? 8 : undefined} />
                </div>
                {authMode === 'signup' && (
                  <label style={s.consentLabel}>
                    <Checkbox checked={authConsent} onChange={setAuthConsent} />
                    <span>
                      {trParts('I agree to the {terms} and {privacy}', {
                        terms: <a href="https://www.vanta.tattoo/terms" target="_blank" rel="noopener noreferrer" style={s.consentLink}>{tr('Terms of Use')}</a>,
                        privacy: <a href="https://www.vanta.tattoo/privacy" target="_blank" rel="noopener noreferrer" style={s.consentLink}>{tr('Privacy Policy')}</a>,
                      })}
                    </span>
                  </label>
                )}
                {authError && <p role="alert" style={s.error}>{tr(authError)}</p>}
                <button style={{ ...s.submitBtn, ...(authLoading ? s.submitBtnDisabled : {}) }} type="submit" disabled={authLoading}>
                  {authLoading ? tr('Please wait…') : authMode === 'signup' ? tr('Create account') : tr('Log in')}
                </button>
              </form>
              </>}

              <a
                href="https://apps.apple.com/au/app/vanta-find-your-next-tattoo/id6760996738"
                target="_blank"
                rel="noopener noreferrer"
                style={{ ...s.appCta, marginTop: 24 }}
              >
                <img src="/vanta-app-icon.png" alt="Vanta" style={s.appCtaIcon} />
                <span>{tr('Have the Vanta app? Book directly from there')}</span>
              </a>
            </>
          )}

          {/* ── Multi-step booking form ── */}
          {view === 'form' && (
            <>
              {previewing && (
                <p role="status" style={{ ...s.muted, fontSize: 13, margin: '0 0 16px', padding: '10px 14px', borderRadius: 10, border: '1px solid rgba(var(--ink-rgb), 0.12)', background: 'rgba(var(--ink-rgb), 0.04)' }}>
                  <strong style={{ color: 'var(--main)' }}>{tr('Preview')}</strong> · {tr('This is how clients see your booking form. Nothing is sent.')}
                </p>
              )}
              {step === 0 && <h1 style={{ ...s.heading, marginBottom: guest && !session && !previewing ? 12 : 24 }}>{flash ? tr('Book this flash') : tr('Make a booking')}</h1>}
              {/* Later steps keep the form's main heading for screen readers; the step's own heading shows. */}
              {step > 0 && <h1 className="sr-only">{flash ? tr('Book this flash') : tr('Make a booking')}</h1>}
              {guest && !session && step === 0 && !previewing && (
                <p style={{ ...s.muted, fontSize: 14, margin: '0 0 24px' }}>
                  {trParts('Have a Vanta account? {signIn} to fill in your details.', {
                    signIn: <button type="button" onClick={() => setGuest(false)} style={{ ...s.emailAuthLink, display: 'inline', margin: 0, minHeight: 0, fontSize: 14 }}>{tr('Sign in')}</button>,
                  })}
                </p>
              )}

              {/* Step content */}
              <div>
                {page === -1 && <StepStudio studios={studios} selectedStudio={selectedStudio} onChoose={chooseBookingStudio} />}
                {page === 0 && types.length > 0 && <StepAppointmentType types={types} chosen={chosenType} onChoose={chooseType} instant={instantMode}
                  work={flash ? {} : typeWork} picked={pickedWork} onView={(tattoo, type) => setViewingWork({ tattoo, type })} onUnpick={() => setPickedWork(null)}
                  onShowAll={type => setAllWork({ type, tattoos: typeWork[type.id] || [] })} />}
                {allWork && (
                  <AllWorkSheet type={allWork.type} tattoos={allWork.tattoos} picked={pickedWork}
                    onView={tattoo => setViewingWork({ tattoo, type: allWork.type })} onClose={() => setAllWork(null)} />
                )}
                {viewingWork && (
                  <WorkViewer tattoo={viewingWork.tattoo} type={viewingWork.type} picked={pickedWork?.id === viewingWork.tattoo.id}
                    onClose={() => setViewingWork(null)}
                    onPick={() => {
                      chooseType(viewingWork.type);
                      setPickedWork({ ...viewingWork.tattoo, typeId: viewingWork.type.id });
                      setViewingWork(null);
                      setAllWork(null);
                    }}
                    onUnpick={() => { setPickedWork(null); setViewingWork(null); }} />
                )}
                {page === 0 && !types.length && <StepSessionType services={artist?.serviceType} sessionType={sessionType} setSessionType={type => { if ((sessionType === 'piercing') !== (type === 'piercing')) setBodyLocations([]); setSessionType(type); }} />}
                {page === 1 && (
                  <StepDesign
                    isPiercing={isPiercing}
                    designDetails={designDetails} setDesignDetails={setDesignDetails}
                    bodyLocations={bodyLocations} setBodyLocations={setBodyLocations}
                    colourStyle={colourStyle} setColourStyle={setColourStyle}
                    colourDetails={colourDetails} setColourDetails={setColourDetails}
                    notes={notes} setNotes={setNotes}
                    photoPreviews={photoPreviews} photoFiles={photoFiles}
                    photoInputRef={photoInputRef}
                    onAddPhoto={handlePhotoChange} onRemovePhoto={removePhoto}
                    showBodyPicker={showBodyPicker} setShowBodyPicker={setShowBodyPicker}
                    design={formQuestion(artistForm, studioForm, 'design_details', studioFormOnly)}
                    placement={formQuestion(artistForm, studioForm, 'body_location', studioFormOnly)}
                    size={{ ...formQuestion(artistForm, studioForm, 'size', studioFormOnly), value: tattooSize, set: setTattooSize, unit: sizeUnit, setUnit: setSizeUnit }}
                    skinTone={{ ...formQuestion(artistForm, studioForm, 'skin_tone', studioFormOnly), value: skinTone, set: setSkinTone }}
                    photos={formQuestion(artistForm, studioForm, 'image_paths', studioFormOnly)}
                    colour={formQuestion(artistForm, studioForm, 'color', studioFormOnly)}
                    notesQuestion={formQuestion(artistForm, studioForm, 'notes', studioFormOnly)}
                  />
                )}
                {page === 2 && instantMode && !studioStep && (instantInfo.places?.length || 0) > 1 && (
                  <InstantPlacePicker places={instantInfo.places} current={instantInfo.studio_id || null}
                    switching={placeSwitching} artistName={artist?.name} onChoose={chooseInstantPlace} />
                )}
                {page === 2 && instantMode && (
                  <InstantTimePicker key={instantInfo.studio_id || 'personal'} backend={BACKEND_URL} artistId={artistId} info={instantInfo}
                    typeId={instantType} onType={setInstantType} start={instantStart} onStart={setInstantStart} hideTypes />
                )}
                {page === 2 && !instantMode && (
                  <StepAvailability
                    availabilityWindows={availabilityWindows} setAvailabilityWindows={setAvailabilityWindows}
                    pushToLater={pushToLater} setPushToLater={setPushToLater}
                    earliestDate={earliestDate} setEarliestDate={setEarliestDate}
                    sessionType={sessionType} appointment={chosenType}
                    artistSchedule={studioSchedule}
                    studios={studioStep ? [] : studios} selectedStudio={selectedStudio}
                    onChooseStudio={chooseStudio} restrictSchedule={restrictSchedule}
                    availability={formQuestion(artistForm, studioForm, 'availability_windows', studioFormOnly)} artistName={artist?.name}
                  />
                )}
                {page === 3 && (
                  <StepContact
                    first={contactFirst} setFirst={setContactFirst} last={contactLast} setLast={setContactLast}
                    email={contactEmail} setEmail={setContactEmail}
                    phoneCountry={phoneCountry} setPhoneCountry={setPhoneCountry} phone={phoneNumber} setPhone={setPhoneNumber}
                    smsReminders={smsReminders} setSmsReminders={setSmsReminders}
                    offers={offers} setOffers={setOffers} studioName={selectedStudio?.name || instantInfo?.studio?.name || ''}
                    account={session ? null : { on: createAccount, setOn: setCreateAccount, password: accountPassword, setPassword: setAccountPassword }}
                    studioQuestions={{
                      allergies: asks('allergies') ? { value: allergies, set: setAllergies, required: needs('allergies') } : null,
                      address: asks('address') ? { value: homeAddress, set: setHomeAddress, required: needs('address') } : null,
                    }}
                    guest={guest && !session} dob={contactDob} setDob={setContactDob}
                  />
                )}
                {page === 4 && (
                  <StepReview
                    sessionType={sessionType} appointment={chosenType}
                    picked={!flash && pickedWork && pickedWork.typeId === chosenType?.id ? pickedWork : null}
                    designDetails={designDetails} bodyLocations={bodyLocations}
                    size={!isPiercing && asks('size') && tattooSize.trim() ? `${tattooSize.trim()} ${sizeUnit}` : ''}
                    skinTone={!isPiercing && asks('skin_tone') ? skinTone : ''}
                    colourStyle={colourStyle} colourDetails={colourDetails}
                    notes={notes} photoPreviews={photoPreviews}
                    availabilityWindows={availabilityWindows} pushToLater={pushToLater}
                    earliestDate={earliestDate}
                    name={contactName} email={contactEmail} phone={contactPhone}
                    smsReminders={smsReminders}
                    studio={instantMode && !studioStep ? null : selectedStudio}
                    instant={instantChoice && instantStart ? { type: instantChoice, start: instantStart, zone: instantInfo.timezone, feeAbsorbed: Boolean(instantInfo.fee_absorbed) } : null}
                  />
                )}
              </div>

            </>
          )}

          {/* ── Success ── */}
          {view === 'success' && (
            <>
              <div aria-hidden="true" style={s.successIcon}>✓</div>
              <h1 style={s.heading}>{tr('Request sent!')}</h1>
              <p style={s.muted}>
                {flash
                  ? tr('{artist} will review your request for “{flash}” and propose available times. You’ll receive an email when they respond.', { artist: artist?.name, flash: flash.title })
                  : tr('{artist} will review your request and propose available times. You’ll receive an email when they respond.', { artist: artist?.name })}
              </p>

              <AppPromo />

              <a
                href="https://www.vanta.tattoo"
                style={{ display: 'block', textAlign: 'center', marginTop: 16, fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 500, color: 'rgba(var(--ink-rgb), 0.62)', textDecoration: 'none' }}
              >
                {tr('Back to home')}
              </a>
            </>
          )}

          <p style={s.wordmarkFooter}><Wordmark size={18} muted /></p>
        </div>
      </div>

      {/* The step's main action stays pinned at the bottom, like an app's toolbar. */}
      {inForm && (
        <div className="bk-actions">
          <div className="bk-actions-inner">
            {stepError && <p role="alert" style={{ ...s.error, marginBottom: 10 }}>{tr(stepError)}</p>}
            {submitError && <p role="alert" style={{ ...s.error, marginBottom: 10 }}>{tr(submitError)}</p>}

            {/* Next / Submit button */}
            <button
              style={{
                ...s.submitBtn,
                // While sending it stays solid (with a spinner), so it doesn't look unavailable.
                // Incomplete: dimmed but still tappable; a tap lists what's still needed.
                ...(!submitting && !studioLoading && previewing && step >= totalSteps - 1 ? s.submitBtnDisabled : {}),
                ...(!submitting && !studioLoading && !(previewing && step >= totalSteps - 1) && !nextEnabled() ? { opacity: 0.4 } : {}),
                ...(submitting || studioLoading ? { cursor: 'progress' } : {}),
              }}
              onClick={handleNext}
              disabled={Boolean(submitting) || studioLoading || (previewing && step >= totalSteps - 1)}
              aria-busy={submitting || studioLoading}
            >
              {studioLoading ? (
                <span className="bk-busy">
                  <span className="bk-spinner" aria-hidden="true" />
                  <span>{tr('Loading {studio}…', { studio: selectedStudio.name || tr('studio') })}</span>
                </span>
              ) : submitting ? (
                // One clear phrase; a percentage only while photos upload.
                <span className="bk-busy">
                  <span className="bk-spinner" aria-hidden="true" />
                  <span>{submitPhase === tr('Uploading photos…') ? tr('Uploading photos · {percent}%', { percent: Math.round(submitProgress * 100) }) : (submitPhase || tr('Just a moment…'))}</span>
                </span>
              ) : step < totalSteps - 1 ? tr('Continue') : previewing ? tr('End of preview') : instantMode ? (Number(instantChoice?.deposit) > 0 ? tr('Pay {amount}', { amount: money(depositCharge(instantChoice?.deposit, { fee_absorbed: instantInfo?.fee_absorbed }).total) }) : tr('Book')) : tr('Send request')}
            </button>
            {missing.length > 0 && <p role="status" style={s.stillNeeded}>{tr('Still needed: {items}', { items: missing.length > 2 ? tr('{items} and {n} more', { items: missing.slice(0, 2).join(' · '), n: missing.length - 2 }) : missing.join(' · ') })}</p>}
          </div>
        </div>
      )}
      </div>
    </div>
  );
}

// ─── Studio (artists at more than one studio) ────────────────────────────────

function StepStudio({ studios, selectedStudio, onChoose }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <h2 style={s.stepHeading}>{tr('Where would you like to book?')}</h2>
      <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <legend style={{ ...s.label, marginBottom: 12 }}>{tr('This artist works at more than one studio.')}</legend>
        <div style={{ display: 'grid', gap: 10 }}>
          {studios.map(studio => {
            const on = selectedStudio?.id === studio.id;
            return (
              <label key={studio.id} style={{ display: 'flex', alignItems: 'center', gap: 12,
                border: on ? '1px solid rgba(var(--ink-rgb), 0.65)' : '1px solid rgba(var(--ink-rgb), 0.12)',
                background: on ? 'rgba(var(--ink-rgb), 0.08)' : 'rgba(var(--ink-rgb), 0.03)',
                borderRadius: 12, padding: 16, cursor: 'pointer' }}>
                <input type="radio" name="booking-studio-first" value={studio.id} checked={on}
                  onChange={() => onChoose(studio.id)} style={{ width: 18, minWidth: 18, maxWidth: 18, height: 18, padding: 0, margin: 0, flex: '0 0 18px', accentColor: 'var(--ink)' }} />
                <span style={{ display: 'grid', gap: 5, minWidth: 0 }}>
                  <span style={{ fontWeight: 600, fontSize: 15 }}>{studio.name}</span>
                  {studio.addressString && <span style={{ ...s.label, lineHeight: 1.5 }}>{studio.addressString}</span>}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
    </div>
  );
}

// A tick box that looks like one (the site-wide input styles are for text fields).
function Checkbox({ checked, onChange }) {
  return (
    <span className="bk-check">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5 6.5 11.5 12.5 5" /></svg>
    </span>
  );
}

// ─── Step 0: The artist's appointment types ─────────────────────────────────

// instant: the time is booked straight away, so the total to pay is shown.
function StepAppointmentType({ types, chosen, onChoose, instant, work = {}, picked, onView, onUnpick, onShowAll }) {
  const quoted = types.some(t => Number(t.price) > 0);
  const showsWork = types.some(t => work[t.id]?.length);
  return (
    <div>
      <h2 style={s.stepHeading}>{tr('What appointment would you like?')}</h2>
      {showsWork && <p style={{ ...s.muted, fontSize: 14, lineHeight: 1.5, margin: '6px 0 0' }}>{tr('Tap a photo to see it up close. If there’s a piece you’d like, you can pick it.')}</p>}
      <div role="radiogroup" aria-label={tr('Appointment')} style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 20 }}>
        {types.map(t => {
          const selected = chosen?.id === t.id;
          if (!work[t.id]?.length) return <AppointmentTypeRow key={t.id} type={t} selected={selected} onChoose={onChoose} />;
          // The type's work sits inside its card, under the details.
          return (
            <div key={t.id} style={{ ...typeCard(selected), padding: 0, overflow: 'hidden', cursor: 'default' }}>
              <AppointmentTypeRow type={t} selected={selected} onChoose={onChoose} bare />
              <TypeWorkStrip type={t} tattoos={work[t.id]} picked={picked} onView={onView} onUnpick={onUnpick} onShowAll={onShowAll} />
            </div>
          );
        })}
      </div>
      {(quoted || instant) && (
        <p style={{ display: 'flex', gap: 8, alignItems: 'flex-start', ...s.muted, fontSize: 12.5, lineHeight: 1.5, margin: '16px 2px 0' }}>
          {quoted && (
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" style={{ flex: 'none', marginTop: 2 }}>
              <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.4" />
              <path d="M8 7.25v3.75M8 5h.01" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          )}
          <span>
            {quoted && `${tr('Prices are the artist’s quote. The final price is confirmed on the day and can change with the design, size and time it takes.')} `}
            {instant && tr('You’ll pick a time next.')}
          </span>
        </p>
      )}
    </div>
  );
}

// How many photos fit across a card: 4 on a phone, 6 on a wider screen.
function useWorkColumns() {
  const [columns, setColumns] = useState(4);
  useEffect(() => {
    const query = window.matchMedia('(min-width: 640px)');
    const update = () => setColumns(query.matches ? 6 : 4);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return columns;
}

// One photo tile: square, flash badge, tick when it's the client's pick.
function WorkTile({ tattoo: t, isPicked, onClick, size }) {
  return (
    // The list item is its own box: a button can't also be a list item for screen readers.
    <div role="listitem" style={size ? { width: size, height: size } : { minWidth: 0 }}>
      <button type="button" onClick={onClick}
        aria-label={[t.title || tr('Tattoo'), t.flash && tr('flash'), isPicked && tr('your pick')].filter(Boolean).join(', ')}
        style={{ ...(size ? { width: '100%', height: '100%' } : { width: '100%', aspectRatio: '1 / 1' }), padding: 0, borderRadius: 10, overflow: 'hidden',
          position: 'relative', cursor: 'pointer', background: 'rgba(var(--ink-rgb), 0.08)', minWidth: 0, boxShadow: 'none', display: 'block',
          border: isPicked ? '2px solid var(--main)' : '1px solid rgba(var(--ink-rgb), 0.1)' }}>
        <img src={t.image_url} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        {t.flash && <span style={s.workBadge}>{tr('Flash')}</span>}
        {isPicked && <span style={s.workCheck} aria-hidden="true">✓</span>}
      </button>
    </div>
  );
}

// The artist's work for one appointment, inside its card: a row that fits the card, with a
// "+N" tile opening all of it when there's more.
function TypeWorkStrip({ type, tattoos, picked, onView, onUnpick, onShowAll }) {
  const columns = useWorkColumns();
  const pickedHere = picked && picked.typeId === type.id;
  const ink = 'var(--ink-rgb)';
  const overflow = tattoos.length > columns;
  // With more than fit, the last place is the "+N" tile; a pick further along stays visible.
  let shown = overflow ? tattoos.slice(0, columns - 1) : tattoos;
  if (overflow && pickedHere && !shown.some(t => t.id === picked.id)) {
    const pick = tattoos.find(t => t.id === picked.id);
    if (pick) shown = [...shown.slice(0, -1), pick];
  }
  const more = tattoos.length - shown.length;
  const behind = tattoos.find(t => !shown.some(x => x.id === t.id));
  return (
    // Lines up with the name and length above, past the radio circle.
    <div style={{ margin: '0 18px 0 54px', padding: '12px 0 16px', borderTop: `1px solid rgba(${ink}, 0.08)` }}>
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
        <span style={{ fontFamily: 'var(--font-body)', fontSize: 12.5, fontWeight: 600, color: `rgba(${ink}, 0.62)` }}>
          {tr('Example work')}
        </span>
        {overflow && (
          <button type="button" onClick={() => onShowAll(type)}
            style={{ ...s.workTextButton, fontSize: 12.5, textDecoration: 'none', boxShadow: 'none', color: 'var(--main)' }}>
            {tr('See all {n}', { n: tattoos.length })} →
          </button>
        )}
      </div>
      <div role="list" aria-label={tr('{type}: the artist’s work', { type: type.name })}
        style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: 8 }}>
        {shown.map(t => (
          <WorkTile key={t.id} tattoo={t} isPicked={pickedHere && picked.id === t.id} onClick={() => onView(t, type)} />
        ))}
        {more > 0 && (
          <div role="listitem" style={{ minWidth: 0 }}>
          <button type="button" onClick={() => onShowAll(type)} aria-label={tr('See all {n} pieces for {type}', { n: tattoos.length, type: type.name })}
            style={{ width: '100%', aspectRatio: '1 / 1', padding: 0, borderRadius: 10, overflow: 'hidden', position: 'relative', cursor: 'pointer',
              background: `rgba(${ink}, 0.08)`, border: `1px solid rgba(${ink}, 0.1)`, minWidth: 0, boxShadow: 'none' }}>
            {behind && <img src={behind.image_url} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', filter: 'blur(2px)', transform: 'scale(1.08)' }} />}
            <span style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.55)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontFamily: 'var(--font-body)', fontSize: 18, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
              +{more}
            </span>
          </button>
          </div>
        )}
      </div>
      {pickedHere && (
        <p style={{ fontFamily: 'var(--font-body)', fontSize: 13, color: `rgba(${ink}, 0.75)`, margin: '10px 0 0', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span>{tr('You picked “{piece}”.', { piece: picked.title || tr('this piece') })}</span>
          <button type="button" onClick={onUnpick} style={{ ...s.workTextButton, boxShadow: 'none' }}>{tr('Remove')}</button>
        </p>
      )}
    </div>
  );
}

// A sheet takes focus when it opens and gives it back to what opened it when it closes, so a
// keyboard or screen reader doesn't stay behind it.
function useSheetFocus() {
  const ref = useRef(null);
  useEffect(() => {
    const opener = document.activeElement;
    ref.current?.focus({ preventScroll: true });
    return () => { if (opener?.isConnected) opener.focus({ preventScroll: true }); };
  }, []);
  return ref;
}

// All of an appointment's work in a 3-column grid, like the artist's portfolio.
function AllWorkSheet({ type, tattoos, picked, onView, onClose }) {
  const sheetRef = useSheetFocus();
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const pickedHere = picked && picked.typeId === type.id;
  return (
    <div style={s.modalOverlay} onClick={onClose}>
      <div ref={sheetRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={tr('{type}: the artist’s work', { type: type.name })} style={{ ...s.modal, maxHeight: '88dvh', outline: 'none' }} onClick={e => e.stopPropagation()}>
        <div style={s.modalHeader}>
          <div>
            <div style={s.modalTitle}>{type.name}</div>
            <div style={s.modalSub}>{tr('{n} pieces · tap one to view or pick it', { n: tattoos.length })}</div>
          </div>
          <button type="button" onClick={onClose} style={s.modalDone}>{tr('Done')}</button>
        </div>
        <div role="list" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 6, padding: 16, overflowY: 'auto' }}>
          {tattoos.map(t => (
            <WorkTile key={t.id} tattoo={t} isPicked={pickedHere && picked.id === t.id} onClick={() => onView(t)} />
          ))}
        </div>
      </div>
    </div>
  );
}

// One piece of work full size, with "I want this one".
function WorkViewer({ tattoo, type, picked, onPick, onUnpick, onClose }) {
  const sheetRef = useSheetFocus();
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const images = tattoo.images?.length ? tattoo.images : [tattoo.image_url];
  const price = tattoo.price_from != null
    ? (tattoo.price_to != null && tattoo.price_to > tattoo.price_from ? `${formatMoney(tattoo.price_from)}–${formatMoney(tattoo.price_to)}` : formatMoney(tattoo.price_from))
    : '';
  return (
    <div style={s.modalOverlay} onClick={onClose}>
      <div ref={sheetRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label={tattoo.title || tr('Tattoo')} style={{ ...s.modal, maxHeight: '92dvh', outline: 'none' }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', scrollSnapType: 'x mandatory', background: 'rgba(var(--ink-rgb), 0.04)' }}>
          {images.map((src, i) => (
            <img key={i} src={src} alt={i === 0 ? tattoo.title : ''} loading={i === 0 ? undefined : 'lazy'}
              style={{ flex: 'none', width: '100%', maxHeight: '58vh', objectFit: 'contain', scrollSnapAlign: 'center', display: 'block' }} />
          ))}
        </div>
        <div style={{ padding: '16px 20px 20px', display: 'grid', gap: 14 }}>
          <div>
            <div style={s.modalTitle}>{tattoo.title || type.name}</div>
            <div style={s.modalSub}>
              {[type.name, tattoo.flash ? (tattoo.one_off ? tr('One-off flash') : tr('Flash')) : null, price, images.length > 1 ? tr('{n} photos', { n: images.length }) : null].filter(Boolean).join(' · ')}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <button type="button" onClick={onClose} style={s.workSecondary}>{tr('Close')}</button>
            {picked
              ? <button type="button" onClick={onUnpick} style={s.workSecondary}>{tr('Remove pick')}</button>
              : <button type="button" onClick={onPick} style={s.workPrimary}>{tr('I want this one')}</button>}
          </div>
        </div>
      </div>
    </div>
  );
}

// One appointment: name and length first, the quote on the right, the artist's
// description underneath.
// An appointment card: light either way; the chosen one gets a solid ring and a lifted look.
function typeCard(selected) {
  return {
    display: 'block', width: '100%', textAlign: 'left', borderRadius: 16, cursor: 'pointer',
    transition: 'border-color 150ms ease, box-shadow 150ms ease, background-color 150ms ease',
    ...(selected
      ? { background: 'var(--paper)', border: '1px solid var(--main)', boxShadow: '0 0 0 1px var(--main), 0 6px 18px rgba(var(--ink-rgb), 0.08)' }
      : { background: 'rgba(var(--ink-rgb), 0.035)', border: '1px solid rgba(var(--ink-rgb), 0.09)', boxShadow: 'none' }),
  };
}

function AppointmentTypeRow({ type: t, selected, onChoose, bare = false }) {
  const ink = 'var(--ink-rgb)';
  const price = t.price != null && Number(t.price) >= 0 ? Number(t.price) : null;
  return (
    <button type="button" role="radio" aria-checked={selected}
      style={{ ...typeCard(selected), display: 'grid', gridTemplateColumns: '22px minmax(0, 1fr) auto',
        columnGap: 14, rowGap: 0, alignItems: 'start', padding: '16px 18px',
        // Inside a card that also holds the type's work: the card draws the box.
        ...(bare ? { background: 'transparent', border: 'none', borderRadius: 0, boxShadow: 'none' } : {}) }}
      onClick={() => onChoose(t)}>
      <span style={{ ...s.sessionCheckCircle, marginTop: 1, transition: 'background-color 150ms ease, border-color 150ms ease',
        ...(selected ? { background: 'var(--main)', border: '1.5px solid var(--main)' } : {}) }}>
        {selected && (
          <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path d="M3.5 8.5 6.5 11.5 12.5 5" stroke="var(--paper)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      <span style={{ display: 'grid', gap: 4, minWidth: 0 }}>
        <span style={{ fontFamily: 'var(--font-body)', fontSize: 16.5, fontWeight: 650, lineHeight: 1.3, color: 'var(--main)', overflowWrap: 'anywhere' }}>{t.name}</span>
        {t.duration_minutes > 0 && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontFamily: 'var(--font-body)', fontSize: 13.5, fontWeight: 500, color: `rgba(${ink}, 0.62)` }}>
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true" style={{ flex: 'none' }}>
              <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.5" />
              <path d="M8 4.75V8l2.25 1.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            {formatLength(t.duration_minutes)}
          </span>
        )}
      </span>
      {price != null ? (
        // The artist's price for this appointment; $0 is free (e.g. a consultation).
        <span style={{ display: 'grid', justifyItems: 'end', gap: 2, textAlign: 'right' }}>
          <span style={{ fontFamily: 'var(--font-body)', fontSize: 18, fontWeight: 700, lineHeight: 1.25, fontVariantNumeric: 'tabular-nums', color: 'var(--main)' }}>
            {price === 0 ? tr('Free') : formatMoney(price)}
          </span>
          {price > 0 && <span style={{ fontFamily: 'var(--font-body)', fontSize: 12, fontWeight: 500, color: `rgba(${ink}, 0.62)` }}>{tr('quote')}</span>}
        </span>
      ) : (
        // No price set: the artist quotes once they know the design.
        <span style={{ fontFamily: 'var(--font-body)', fontSize: 12.5, fontWeight: 500, lineHeight: 1.6, color: `rgba(${ink}, 0.62)`, textAlign: 'right' }}>
          {tr('Quoted on request')}
        </span>
      )}
      {t.description && (
        <span style={{ gridColumn: '2 / 4', marginTop: 8,
          fontFamily: 'var(--font-body)', fontSize: 13.5, fontWeight: 400, lineHeight: 1.5, color: `rgba(${ink}, 0.62)`, whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>
          {t.description}
        </span>
      )}
    </button>
  );
}

// ─── Step 0: Session type ────────────────────────────────────────────────────

// Only what the artist offers: tattoo artists don't take piercings, piercers don't tattoo.
function offeredSessionTypes(services) {
  const choices = sessionChoicesFor(services);
  return SESSION_TYPES.filter(t => choices.includes(t.value));
}

function StepSessionType({ sessionType, setSessionType, services }) {
  return (
    <div>
      <h2 style={s.stepHeading}>{tr('What appointment would you like?')}</h2>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 20 }}>
        {offeredSessionTypes(services).map(t => {
          const selected = sessionType === t.value;
          return (
            <button
              key={t.value}
              style={{ ...s.sessionCard, ...(selected ? s.sessionCardActive : {}) }}
              aria-pressed={selected}
              onClick={() => setSessionType(t.value)}
            >
              <div style={{ flex: 1, textAlign: 'left' }}>
                <div style={{ ...s.sessionCardLabel, ...(selected ? { color: 'var(--paper)' } : {}) }}>{tr(t.label)}</div>
                <div style={{ ...s.sessionCardDesc, ...(selected ? { color: 'rgba(var(--paper-rgb), 0.55)' } : {}) }}>{tr(t.desc)}</div>
              </div>
              <div style={{ ...s.sessionCheckCircle, ...(selected ? s.sessionCheckCircleActive : {}) }}>
                {selected && <span aria-hidden="true" style={{ fontSize: 12, color: 'var(--ink)' }}>✓</span>}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── Step 1: Design details ──────────────────────────────────────────────────

function StepDesign({
  isPiercing,
  designDetails, setDesignDetails, bodyLocations, setBodyLocations,
  colourStyle, setColourStyle, colourDetails, setColourDetails,
  notes, setNotes, photoPreviews, photoFiles, photoInputRef,
  onAddPhoto, onRemovePhoto, showBodyPicker, setShowBodyPicker,
  design, placement, size, skinTone, photos, colour, notesQuestion,
}) {
  // Escape closes the placement sheet, like tapping outside it. Focus goes into the sheet, and back
  // to the Body placement button when it closes, so a keyboard doesn't wander behind it.
  const placementBtnRef = useRef(null);
  const placementSheetRef = useRef(null);
  useEffect(() => {
    if (!showBodyPicker) return undefined;
    const onKey = e => { if (e.key === 'Escape') setShowBodyPicker(false); };
    window.addEventListener('keydown', onKey);
    placementSheetRef.current?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener('keydown', onKey);
      placementBtnRef.current?.focus({ preventScroll: true });
    };
  }, [showBodyPicker, setShowBodyPicker]);
  // A piercing is always described and placed; a tattoo as the form asks.
  const designAsked = isPiercing || design.asked;
  const designOptional = !isPiercing && !design.required;
  const placementAsked = isPiercing || placement.asked;
  const placementOptional = !isPiercing && !placement.required;
  // Piercing requests never need photos; a tattoo needs them when the artist asks.
  const photosRequired = photos.required && !isPiercing;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <h2 style={s.stepHeading}>{isPiercing ? tr('Tell us about your piercing') : tr('Tell us about your design')}</h2>

      {/* Reference photos */}
      {photos.asked && <div>
        <div style={s.sectionLabel}>{tr('REFERENCE PHOTOS')}</div>
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          multiple
          style={{ display: 'none' }}
          onChange={onAddPhoto}
        />
        {photoPreviews.length === 0 ? (
          <button type="button" style={s.photoDropzone} onClick={() => photoInputRef.current?.click()}>
            <span aria-hidden="true" style={s.photoDropzoneIcon}>+</span>
            <span style={s.photoDropzoneText}>{tr('Add reference photos')}</span>
            <span style={s.photoDropzoneSub}>{tr('Up to 5 images')} · {photosRequired ? tr('Required') : tr('Optional')}</span>
          </button>
        ) : (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
            {photoPreviews.map((src, i) => (
              <div key={i} style={{ position: 'relative' }}>
                <img src={src} alt="" style={s.photoThumb} />
                <button type="button" aria-label={tr('Remove reference photo {n}', { n: i + 1 })} style={s.photoRemove} onClick={() => onRemovePhoto(i)}>
                  <span aria-hidden="true" style={s.photoRemoveDot}>✕</span>
                </button>
              </div>
            ))}
            {photoFiles.length < 5 && (
              <button type="button" aria-label={tr('Add reference photos')} style={s.photoAddMore} onClick={() => photoInputRef.current?.click()}><span aria-hidden="true">+</span></button>
            )}
          </div>
        )}
      </div>}

      {/* Design description */}
      {designAsked && <div style={s.field}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <label htmlFor="bk-design" style={{ ...s.sectionLabel, marginBottom: 0 }}>{isPiercing ? tr('PIERCING DETAILS') : tr('DESIGN DESCRIPTION')}</label>
          {designOptional && <span style={s.optionalBadge}>{tr('Optional')}</span>}
        </div>
        <textarea
          id="bk-design"
          style={{ ...s.input, ...s.textarea }}
          placeholder={isPiercing ? tr('e.g. Left nostril, one piercing, jewellery preference…') : tr('e.g. Japanese dragon on the upper arm with waves…')}
          value={designDetails}
          onChange={e => setDesignDetails(e.target.value)}
          rows={4}
        />
      </div>}

      {/* Body placement */}
      {placementAsked && <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ ...s.sectionLabel, marginBottom: 0 }}>{tr('BODY PLACEMENT')}</div>
          {placementOptional && <span style={s.optionalBadge}>{tr('Optional')}</span>}
        </div>
        <button ref={placementBtnRef} type="button" style={s.placementBtn} onClick={() => setShowBodyPicker(true)} aria-haspopup="dialog">
          <span style={bodyLocations.length ? { color: 'var(--main)' } : { color: 'rgba(var(--ink-rgb), 0.62)' }}>
            {bodyLocations.length ? bodyLocations.map(p => trc(p, 'body part')).join(', ') : tr('Select placement…')}
          </span>
          <span aria-hidden="true" style={{ color: 'rgba(var(--ink-rgb), 0.3)', fontSize: 12 }}>›</span>
        </button>

        {/* Body picker modal */}
        {showBodyPicker && (
          <div style={s.modalOverlay} onClick={() => setShowBodyPicker(false)}>
            <div ref={placementSheetRef} tabIndex={-1} style={{ ...s.modal, outline: 'none' }} onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="body-placement-title">
              <div style={s.modalHeader}>
                <div>
                  <div style={s.modalTitle} id="body-placement-title">{tr('Body Placement')}</div>
                  <div style={s.modalSub}>{tr('Select all that apply')}</div>
                </div>
                <button
                  style={{ ...s.modalDone, ...(bodyLocations.length === 0 && !placementOptional ? { opacity: 0.3, pointerEvents: 'none' } : {}) }}
                  disabled={bodyLocations.length === 0 && !placementOptional}
                  onClick={() => setShowBodyPicker(false)}
                >
                  {tr('Done')}
                </button>
              </div>
              <div style={s.bodyGrid}>
                {(isPiercing ? PIERCING_PLACEMENTS : BODY_PARTS).map(part => {
                  const selected = bodyLocations.includes(part);
                  return (
                    <button
                      key={part}
                      aria-pressed={selected}
                      style={{ ...s.bodyPill, ...(selected ? s.bodyPillActive : {}) }}
                      onClick={() => setBodyLocations(prev =>
                        selected ? prev.filter(p => p !== part) : [...prev, part]
                      )}
                    >
                      {trc(part, 'body part')}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>}

      {/* Size */}
      {!isPiercing && size.asked && <div style={s.field}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <label htmlFor="booking-size" style={{ ...s.sectionLabel, marginBottom: 0 }}>{tr('SIZE')}</label>
          {!size.required && <span style={s.optionalBadge}>{tr('Optional')}</span>}
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input
            id="booking-size"
            style={{ ...s.input, flex: 1, minWidth: 0 }}
            type="text" inputMode="decimal" placeholder={tr('e.g. 10')}
            value={size.value}
            onChange={e => { const v = e.target.value; if (v === '' || /^\d*\.?\d*$/.test(v)) size.set(v); }}
          />
          <div role="group" aria-label={tr('Size unit')} style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
            {['cm', 'in'].map(u => (
              <button key={u} type="button" aria-pressed={size.unit === u}
                style={{ ...s.colourBtn, flex: '0 0 auto', padding: '0 16px', height: 46, minWidth: 52, ...(size.unit === u ? s.colourBtnActive : {}) }}
                onClick={() => size.setUnit(u)}>{u}</button>
            ))}
          </div>
        </div>
      </div>}

      {/* Skin tone */}
      {!isPiercing && skinTone.asked && <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ ...s.sectionLabel, marginBottom: 0 }}>{tr('SKIN TONE')}</div>
          {!skinTone.required && <span style={s.optionalBadge}>{tr('Optional')}</span>}
        </div>
        <div role="radiogroup" aria-label={tr('Skin tone')} style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
          {SKIN_TONES.map(tone => {
            const selected = skinTone.value === tone;
            return (
              <button key={tone} type="button" role="radio" aria-checked={selected}
                style={{ ...s.bodyPill, ...(selected ? s.bodyPillActive : {}) }}
                onClick={() => skinTone.set(selected ? '' : tone)}>{tr(tone)}</button>
            );
          })}
        </div>
      </div>}

      {/* Colour */}
      {!isPiercing && colour.asked && <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ ...s.sectionLabel, marginBottom: 0 }}>{tr('COLOUR')}</div>
          {!colour.required && <span style={s.optionalBadge}>{tr('Optional')}</span>}
        </div>
        <div role="group" aria-label={tr('Colour')} style={{ display: 'flex', gap: 8, marginTop: 8 }}>
          {COLOUR_STYLES.map(c => {
            const selected = colourStyle === c;
            return (
              <button
                type="button"
                key={c}
                aria-pressed={selected}
                style={{ ...s.colourBtn, ...(selected ? s.colourBtnActive : {}) }}
                onClick={() => { setColourStyle(selected ? '' : c); if (c !== 'Color') setColourDetails(''); }}
              >
                {colourLabel(c)}
              </button>
            );
          })}
        </div>
        {colourStyle === 'Color' && (
          <input
            style={{ ...s.input, marginTop: 10 }}
            type="text"
            placeholder={tr('e.g. deep red, gold highlights…')}
            value={colourDetails}
            onChange={e => setColourDetails(e.target.value)}
          />
        )}
      </div>

      }

      {/* Notes */}
      {notesQuestion.asked && <div style={s.field}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <label htmlFor="bk-notes" style={{ ...s.sectionLabel, marginBottom: 0 }}>{tr('ADDITIONAL NOTES')}</label>
          {!notesQuestion.required && <span style={s.optionalBadge}>{tr('Optional')}</span>}
        </div>
        <textarea
          id="bk-notes"
          style={{ ...s.input, ...s.textarea }}
          placeholder={tr('Allergies, size constraints, style preferences…')}
          value={notes}
          onChange={e => setNotes(e.target.value)}
          rows={3}
        />
      </div>}
    </div>
  );
}

// ─── Step 2: Availability ────────────────────────────────────────────────────

// Which of the artist's studios the booking is at.
function StudioChoice({ studios, selectedStudio, onChooseStudio }) {
  // One studio: nothing to choose, just say where the appointment is.
  if (studios.length === 1) {
    const studio = studios[0];
    return (
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '12px 14px', borderRadius: 12, background: 'rgba(var(--ink-rgb), 0.04)', border: '1px solid rgba(var(--ink-rgb), 0.08)' }}>
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" style={{ flex: 'none', marginTop: 2, color: 'rgba(var(--ink-rgb), 0.62)' }}><path d="M8 14.5s4.5-4.2 4.5-7.8a4.5 4.5 0 0 0-9 0c0 3.6 4.5 7.8 4.5 7.8Z" /><circle cx="8" cy="6.6" r="1.6" /></svg>
        <span style={{ display: 'grid', gap: 2, minWidth: 0, fontFamily: 'var(--font-body)' }}>
          <span style={{ fontWeight: 600, fontSize: 14, color: 'var(--main)' }}>{studio.name}</span>
          {studio.addressString && <span style={{ fontSize: 13, lineHeight: 1.45, color: 'rgba(var(--ink-rgb), 0.62)' }}>{studio.addressString}</span>}
        </span>
      </div>
    );
  }
  return (
    <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
        <legend style={{ ...s.label, marginBottom: 12 }}>{tr('Choose a studio to see the artist’s working hours.')}</legend>
        <div style={{ display: 'grid', gap: 10 }}>
          {studios.map(studio => <label key={studio.id} style={{ display: 'flex', alignItems: 'center', gap: 12,
            border: selectedStudio?.id === studio.id ? '1px solid rgba(var(--ink-rgb), 0.65)' : '1px solid rgba(var(--ink-rgb), 0.12)',
            background: selectedStudio?.id === studio.id ? 'rgba(var(--ink-rgb), 0.08)' : 'rgba(var(--ink-rgb), 0.03)',
            borderRadius: 12, padding: 16, cursor: 'pointer' }}>
            <input type="radio" name="booking-studio" value={studio.id} checked={selectedStudio?.id === studio.id}
              onChange={() => onChooseStudio(studio.id)} style={{ width: 18, minWidth: 18, maxWidth: 18, height: 18, padding: 0, margin: 0, flex: '0 0 18px', accentColor: 'var(--ink)' }} />
            <span style={{ display: 'grid', gap: 5, minWidth: 0 }}>
              <span style={{ fontWeight: 600, fontSize: 15 }}>{studio.name}</span>
              {studio.addressString && <span style={{ ...s.label, lineHeight: 1.5 }}>{studio.addressString}</span>}
            </span>
          </label>)}
        </div>
    </fieldset>
  );
}

function StepAvailability({ availabilityWindows, setAvailabilityWindows, pushToLater, setPushToLater, earliestDate, setEarliestDate, sessionType, appointment, artistSchedule, studios, selectedStudio, onChooseStudio, restrictSchedule, availability = { asked: true, required: true }, artistName }) {
  const st = SESSION_TYPES.find(t => t.value === sessionType);
  const ready = !studios.length || !!selectedStudio;
  // The artist doesn't ask for weekly availability: they send times to choose from.
  if (!availability.asked) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
        <h2 style={s.stepHeading}>{studios.length > 1 ? tr('Where would you like to book?') : tr('Choosing a time')}</h2>
        {studios.length > 0 && <StudioChoice studios={studios} selectedStudio={selectedStudio} onChooseStudio={onChooseStudio} />}
        {ready && <p style={{ ...s.muted, margin: 0 }}>{tr('Once {artist} has looked at your request, they’ll send you times to choose from.', { artist: artistName || tr('the artist') })}</p>}
      </div>
    );
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <h2 style={s.stepHeading}>{studios.length > 1 ? tr('Where would you like to book?') : tr('When are you available?')}</h2>
      {studios.length > 0 && <StudioChoice studios={studios} selectedStudio={selectedStudio} onChooseStudio={onChooseStudio} />}
      {ready && <>
      {studios.length > 1 && <h3 style={{ ...s.stepHeading, fontSize: 20 }}>{tr('When are you available?')}</h3>}

      <div>
        <p style={{ ...s.muted, marginBottom: 6 }}>
          {appointment
            ? tr('Your {appointment} takes around {length}. Drag down a day to mark when you’re free; tap a block to remove it.', { appointment: appointment.name, length: formatLength(appointment.duration_minutes) })
            : tr('Drag down a day to mark when you’re free; tap a block to remove it. Your artist confirms how long the session takes.')}
        </p>
        <p style={{ fontFamily: 'var(--font-body)', fontSize: 13, color: 'rgba(var(--ink-rgb), 0.62)', margin: 0 }}>
          {[selectedStudio?.timezone && tr('Times are {zone}', { zone: zoneName(selectedStudio.timezone) }), !availability.required && tr('Optional')].filter(Boolean).join(' · ')}
        </p>
      </div>

      {restrictSchedule && !artistSchedule.length
        ? <p role="status" style={{ ...s.muted, margin: 0 }}>{tr('Weekly hours haven’t been set for this studio. You can request a later date for the artist to arrange.')}</p>
        : <AvailabilityGrid key={selectedStudio?.id || 'independent'} windows={availabilityWindows} setWindows={setAvailabilityWindows} schedule={artistSchedule} />}

      {/* Push to later */}
      <div style={s.pushCard}>
        <div style={{ flex: 1 }}>
          <div style={s.pushTitle}>{tr('Earliest available date')}</div>
          <div style={s.pushSub}>{tr('Not available in the coming weeks? Set a later start date.')}</div>
        </div>
        <button
          style={{ ...s.toggle, ...(pushToLater ? s.toggleOn : {}) }}
          onClick={() => setPushToLater(p => !p)}
          role="switch"
          aria-checked={pushToLater}
          aria-label={tr('Earliest available date')}
        >
          <div style={{ ...s.toggleThumb, ...(pushToLater ? s.toggleThumbOn : {}) }} />
        </button>
      </div>

      {pushToLater && (
        <div style={s.field}>
          <label htmlFor="bk-first-day" style={s.label}>{tr('First available day')}</label>
          <input
            id="bk-first-day"
            style={s.input}
            type="date"
            value={earliestDate}
            onChange={e => setEarliestDate(e.target.value)}
            min={new Date().toISOString().split('T')[0]}
          />
        </div>
      )}
      </>}
    </div>
  );
}

// ─── Availability grid (drag-to-select, schedule-aware, matches mobile) ─────

function AvailabilityGrid({ windows, setWindows, schedule }) {
  const [drag, setDrag] = useState(null);

  // Build per-day schedule map: { [day_of_week]: {start_time, end_time} }
  const scheduleMap = {};
  (schedule || []).forEach(e => { scheduleMap[e.day_of_week] = e; });
  const hasSchedule = Object.keys(scheduleMap).length > 0;

  // Derive time range from schedule (default 9–19)
  const allEntries = Object.values(scheduleMap);
  const startHour = hasSchedule
    ? Math.min(...allEntries.map(e => parseInt(e.start_time, 10)))
    : 9;
  const endHour = hasSchedule
    ? Math.max(...allEntries.map(e => {
        const [h, m] = e.end_time.split(':').map(Number);
        return h + (m > 0 ? 1 : 0);
      }))
    : 19;
  const totalSlots = (endHour - startHour) * (60 / AV_SLOT_MINS);

  function slotToTime(slot) {
    const mins = startHour * 60 + slot * AV_SLOT_MINS;
    return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
  }
  function timeToSlot(time) {
    const [h, m] = (time || '00:00').split(':').map(Number);
    return (h - startHour) * (60 / AV_SLOT_MINS) + (m || 0) / AV_SLOT_MINS;
  }
  function commitDrag(wins, dayOfWeek, startSlot, endSlot) {
    const lo = Math.min(startSlot, endSlot);
    const hi = Math.max(startSlot, endSlot) + 1;
    const touching = wins.filter(w =>
      w.dayOfWeek === dayOfWeek && (
        timeToSlot(w.endTime) === lo || timeToSlot(w.startTime) === hi ||
        (timeToSlot(w.startTime) < hi && timeToSlot(w.endTime) > lo)
      )
    );
    const mergedLo = touching.reduce((acc, w) => Math.min(acc, timeToSlot(w.startTime)), lo);
    const mergedHi = touching.reduce((acc, w) => Math.max(acc, timeToSlot(w.endTime)), hi);
    const remaining = wins.filter(w => !(
      w.dayOfWeek === dayOfWeek && (
        timeToSlot(w.endTime) === lo || timeToSlot(w.startTime) === hi ||
        (timeToSlot(w.startTime) < hi && timeToSlot(w.endTime) > lo)
      )
    ));
    return [...remaining, { dayOfWeek, startTime: slotToTime(mergedLo), endTime: slotToTime(mergedHi) }];
  }

  function clampToArtistRange(slot, dayOfWeek) {
    const sched = scheduleMap[dayOfWeek];
    if (!sched) return slot;
    const artistStart = Math.ceil(timeToSlot(sched.start_time));
    const artistEnd = Math.floor(timeToSlot(sched.end_time));
    return Math.max(artistStart, Math.min(artistEnd - 1, slot));
  }

  function getSlotFromY(y) {
    return Math.max(0, Math.min(totalSlots - 1, Math.floor(y / AV_SLOT_H)));
  }

  function onColPointerDown(e, dayIndex, dayOfWeek, colEl) {
    e.preventDefault();
    colEl.setPointerCapture?.(e.pointerId);
    const rect = colEl.getBoundingClientRect();
    const rawSlot = getSlotFromY(e.clientY - rect.top);
    const day = scheduleMap[dayOfWeek];
    if (hasSchedule && (!day || rawSlot < Math.ceil(timeToSlot(day.start_time)) || rawSlot >= Math.floor(timeToSlot(day.end_time)))) return;
    const slot = clampToArtistRange(rawSlot, dayOfWeek);
    const insideBlock = windows.some(w =>
      w.dayOfWeek === dayOfWeek &&
      timeToSlot(w.startTime) <= slot && timeToSlot(w.endTime) > slot
    );
    setDrag({ dayIndex, dayOfWeek, startSlot: slot, currentSlot: slot, isDelete: insideBlock });
  }

  function onColPointerMove(e, dayIndex, colEl) {
    if (!drag || drag.dayIndex !== dayIndex || drag.isDelete) return;
    e.preventDefault();
    const rect = colEl.getBoundingClientRect();
    const slot = clampToArtistRange(getSlotFromY(e.clientY - rect.top), drag.dayOfWeek);
    setDrag(d => d ? { ...d, currentSlot: slot } : null);
  }

  function onColPointerUp(e, dayIndex, dayOfWeek) {
    if (!drag || drag.dayIndex !== dayIndex) return;
    if (drag.isDelete) {
      setWindows(prev => prev.filter(w => !(
        w.dayOfWeek === dayOfWeek &&
        timeToSlot(w.startTime) <= drag.startSlot && timeToSlot(w.endTime) > drag.startSlot
      )));
    } else if (Math.abs(drag.currentSlot - drag.startSlot) < 1) {
      setWindows(prev => prev.filter(w => !(
        w.dayOfWeek === dayOfWeek &&
        timeToSlot(w.startTime) <= drag.startSlot && timeToSlot(w.endTime) > drag.startSlot
      )));
    } else {
      setWindows(prev => commitDrag(prev, dayOfWeek, drag.startSlot, drag.currentSlot));
    }
    setDrag(null);
  }

  const hourTicks = [];
  for (let i = 0; i <= totalSlots; i += 2) {
    const totalMins = startHour * 60 + i * AV_SLOT_MINS;
    const h = Math.floor(totalMins / 60);
    hourTicks.push({ slot: i, label: localClock(`${h}:00`) });
  }

  return (
    <div>
      {/* Day headers */}
      <div style={{ display: 'flex', marginBottom: 6 }}>
        <div style={{ width: AV_TIME_W, flexShrink: 0 }} />
        {DAYS.map((d, i) => {
          const dow = DAY_VALUES[i];
          const isOpen = !hasSchedule || !!scheduleMap[dow];
          return (
            <div key={d} style={{
              flex: 1, textAlign: 'center', fontFamily: 'var(--font-body)', fontSize: 11, fontWeight: 600,
              color: isOpen ? 'rgba(var(--ink-rgb), 0.65)' : 'rgba(var(--ink-rgb), 0.2)',
            }}>
              {tr(d)}
            </div>
          );
        })}
      </div>

      {/* Grid */}
      <div style={{ display: 'flex', height: totalSlots * AV_SLOT_H, position: 'relative' }}>
        {/* Time labels */}
        <div style={{ width: AV_TIME_W, flexShrink: 0, position: 'relative' }}>
          {hourTicks.map(({ slot, label }) => (
            <div key={slot} style={{
              position: 'absolute', top: slot * AV_SLOT_H - 5, right: 4,
              fontFamily: 'var(--font-body)', fontSize: 8, color: 'rgba(var(--ink-rgb), 0.62)',
              lineHeight: 1, userSelect: 'none',
            }}>
              {label}
            </div>
          ))}
        </div>

        {/* Day columns */}
        {DAY_VALUES.map((dayOfWeek, dayIndex) => {
          const sched = scheduleMap[dayOfWeek];
          const isOpen = !hasSchedule || !!sched;
          // Only highlight artist range when day is open AND schedule is configured
          const artistStartSlot = (hasSchedule && sched) ? Math.ceil(timeToSlot(sched.start_time)) : (isOpen ? 0 : -1);
          const artistEndSlot = (hasSchedule && sched) ? Math.floor(timeToSlot(sched.end_time)) : (isOpen ? totalSlots : -1);
          return (
            <AvDayColumn
              key={dayIndex}
              dayIndex={dayIndex}
              dayOfWeek={dayOfWeek}
              windows={windows.filter(w => w.dayOfWeek === dayOfWeek)}
              drag={drag}
              onPointerDown={onColPointerDown}
              onPointerMove={onColPointerMove}
              onPointerUp={onColPointerUp}
              totalSlots={totalSlots}
              timeToSlot={timeToSlot}
              isOpen={isOpen && artistEndSlot > artistStartSlot}
              label={tr('{day} availability', { day: tr(DAY_NAMES[dayOfWeek]) })}
              onToggleDay={() => setWindows(previous => previous.some(window => window.dayOfWeek === dayOfWeek)
                ? previous.filter(window => window.dayOfWeek !== dayOfWeek)
                : [...previous, { dayOfWeek, startTime: slotToTime(artistStartSlot), endTime: slotToTime(artistEndSlot) }])}
              artistStartSlot={artistStartSlot}
              artistEndSlot={artistEndSlot}
            />
          );
        })}
      </div>

      {/* Legend */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 10, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <div style={{ width: 12, height: 12, borderRadius: 3, background: 'rgba(var(--ink-rgb), 0.85)' }} />
          <span style={{ fontFamily: 'var(--font-body)', fontSize: 11, color: 'rgba(var(--ink-rgb), 0.62)' }}>{tr('Your selection')}</span>
        </div>
        {hasSchedule && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{ width: 12, height: 12, borderRadius: 3, background: 'rgba(var(--ink-rgb), 0.12)' }} />
            <span style={{ fontFamily: 'var(--font-body)', fontSize: 11, color: 'rgba(var(--ink-rgb), 0.62)' }}>{tr('Artist available')}</span>
          </div>
        )}
      </div>
    </div>
  );
}

function AvDayColumn({ label, onToggleDay, dayIndex, dayOfWeek, windows, drag, onPointerDown, onPointerMove, onPointerUp, totalSlots, timeToSlot, isOpen, artistStartSlot, artistEndSlot }) {
  const colRef = useRef(null);
  const isDragging = drag?.dayIndex === dayIndex && !drag.isDelete;
  const dragLo = isDragging ? Math.min(drag.startSlot, drag.currentSlot) : -1;
  const dragHi = isDragging ? Math.max(drag.startSlot, drag.currentSlot) : -1;

  const slots = Array.from({ length: totalSlots }, (_, i) => i);

  return (
    <div
      ref={colRef}
      role="button" aria-label={label} aria-disabled={!isOpen} aria-pressed={windows.length > 0}
      tabIndex={isOpen ? 0 : -1}
      aria-description={tr('Press Enter or Space to select the full working day. Drag to select specific times.')}
      onClick={event => { if (isOpen && event.detail === 0) onToggleDay(); }}
      onKeyDown={event => { if (isOpen && ['Enter', ' '].includes(event.key)) { event.preventDefault(); onToggleDay(); } }}
      style={{
        flex: 1, position: 'relative',
        touchAction: 'none', userSelect: 'none',
        cursor: isOpen ? 'crosshair' : 'default',
        pointerEvents: isOpen ? 'auto' : 'none',
      }}
      onPointerDown={e => colRef.current && onPointerDown(e, dayIndex, dayOfWeek, colRef.current)}
      onPointerMove={e => colRef.current && onPointerMove(e, dayIndex, colRef.current)}
      onPointerUp={e => onPointerUp(e, dayIndex, dayOfWeek)}
    >
      {/* Slot background rows — match iOS: 0.09 for artist range, 0.02 otherwise */}
      {slots.map(slot => {
        const inArtistRange = isOpen && slot >= artistStartSlot && slot < artistEndSlot;
        return (
          <div key={slot} style={{
            position: 'absolute', top: slot * AV_SLOT_H, left: 1, right: 1, height: AV_SLOT_H,
            background: inArtistRange ? 'rgba(var(--ink-rgb), 0.09)' : 'rgba(var(--ink-rgb), 0.02)',
            borderTop: slot % 2 === 0 ? '1px solid rgba(var(--ink-rgb), 0.07)' : 'none',
          }} />
        );
      })}

      {/* Committed windows */}
      {windows.map((w, i) => {
        const top = timeToSlot(w.startTime) * AV_SLOT_H;
        const height = (timeToSlot(w.endTime) - timeToSlot(w.startTime)) * AV_SLOT_H;
        return (
          <div key={i} style={{
            position: 'absolute', top, left: 2, right: 2, height: Math.max(AV_SLOT_H, height),
            background: 'rgba(var(--ink-rgb), 0.88)', borderRadius: 4, pointerEvents: 'none',
            display: 'flex', flexDirection: 'column', justifyContent: 'space-between', alignItems: 'center',
            padding: '3px 0', overflow: 'hidden', color: 'var(--paper)', fontFamily: 'var(--font-body)',
            fontSize: 10, fontWeight: 600, lineHeight: 1.2, fontVariantNumeric: 'tabular-nums',
          }}>
            {/* Start and end, so clients can see what they drew. */}
            <span>{localClock(w.startTime).replace(/[ap]m$/, '')}</span>
            {height >= AV_SLOT_H * 2 && <span>{localClock(w.endTime).replace(/[ap]m$/, '')}</span>}
          </div>
        );
      })}

      {/* Drag preview */}
      {isDragging && dragLo >= 0 && (
        <div style={{
          position: 'absolute',
          top: dragLo * AV_SLOT_H, left: 2, right: 2,
          height: (dragHi - dragLo + 1) * AV_SLOT_H,
          background: 'rgba(var(--ink-rgb), 0.4)', borderRadius: 4, pointerEvents: 'none',
        }} />
      )}
    </div>
  );
}

// ─── Step 3: Contact info ────────────────────────────────────────────────────

// "AU" → 🇦🇺 (regional indicator letters).
function flagOf(code) {
  return String(code || '').toUpperCase().replace(/[A-Z]/g, ch => String.fromCodePoint(0x1f1e6 + ch.charCodeAt(0) - 65));
}

function StepContact({ first, setFirst, last, setLast, email, setEmail, phoneCountry, setPhoneCountry, phone, setPhone, smsReminders, setSmsReminders, offers, setOffers, studioName, studioQuestions, account, guest, dob, setDob }) {
  // Checked once the client leaves a field, so it doesn't complain while they type.
  const [touched, setTouched] = useState({});
  const touch = key => () => setTouched(t => ({ ...t, [key]: true }));
  const country = COUNTRIES.find(c => c.code === phoneCountry) || COUNTRIES[0];
  const emailError = touched.email && email.trim() && !validEmail(email) ? tr('Enter a valid email address, like jane@example.com.') : '';
  const phoneError = touched.phone && phone.trim() && !validPhone(phoneCountry, phone)
    ? tr('Enter a valid phone number for {country}.', { country: regionName(country.code, country.name) })
    : '';
  return (
    <div className="bk-contact">
      <h2 style={{ ...s.stepHeading, marginBottom: 6 }}>{tr('Your contact details')}</h2>
      <p style={{ ...s.muted, fontSize: 14, marginBottom: 24 }}>
        {guest ? tr('So the studio can confirm your booking. All fields are required.') : tr('So the studio can confirm your booking.')}
      </p>

      <div className="bk-fields">
        <div className="bk-row">
          <div className="bk-field">
            <label className="bk-label" htmlFor="contact-first">{tr('First name')}</label>
            <input id="contact-first" className="bk-input" type="text" autoComplete="given-name" autoCapitalize="words" enterKeyHint="next"
              value={first} onChange={e => setFirst(e.target.value)} />
          </div>
          <div className="bk-field">
            <label className="bk-label" htmlFor="contact-last">{tr('Last name')}</label>
            <input id="contact-last" className="bk-input" type="text" autoComplete="family-name" autoCapitalize="words" enterKeyHint="next"
              value={last} onChange={e => setLast(e.target.value)} />
          </div>
        </div>

        <div className="bk-field">
          <label className="bk-label" htmlFor="contact-email">{tr('Email')}</label>
          <input id="contact-email" className="bk-input" type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            autoComplete="email" enterKeyHint="next" placeholder="jane@example.com"
            value={email} onChange={e => setEmail(e.target.value)} onBlur={touch('email')}
            aria-invalid={Boolean(emailError)} aria-describedby={emailError ? 'contact-email-error' : undefined} />
          {emailError && <p id="contact-email-error" role="alert" className="bk-error">{emailError}</p>}
        </div>

        <div className="bk-field">
          <label className="bk-label" htmlFor="contact-phone">{tr('Mobile number')}</label>
          <div className="bk-phone" data-invalid={Boolean(phoneError) || undefined}>
            {/* The closed picker shows just the flag and code; the list names each country. */}
            <span className="bk-country">
              <span aria-hidden="true">{flagOf(country.code)} {country.dial}</span>
              <svg aria-hidden="true" width="10" height="6" viewBox="0 0 10 6"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
              <select value={phoneCountry} onChange={e => setPhoneCountry(e.target.value)} aria-label={tr('Country code')}>
                {countriesByName(c => regionName(c.code, c.name)).map(c => <option key={c.code} value={c.code}>{regionName(c.code, c.name)} ({c.dial})</option>)}
              </select>
            </span>
            <input id="contact-phone" type="tel" inputMode="tel" autoComplete="tel-national" enterKeyHint="next"
              placeholder={phoneCountry === 'AU' ? '0412 345 678' : tr('Phone number')}
              value={phone} onChange={e => setPhone(e.target.value)} onBlur={touch('phone')}
              aria-invalid={Boolean(phoneError)} aria-describedby={phoneError ? 'contact-phone-error' : undefined} />
          </div>
          {phoneError && <p id="contact-phone-error" role="alert" className="bk-error">{phoneError}</p>}
        </div>

        {guest && (
          <div className="bk-field">
            <span className="bk-label" id="contact-dob-label">{tr('Date of birth')}</span>
            <DateOfBirthInput id="contact-dob" value={dob} onChange={setDob} className="bk-input" />
          </div>
        )}
      </div>

      {studioQuestions?.allergies && (
        <StudioQuestion label={tr('Allergies or medical conditions')} placeholder={studioQuestions.allergies.required ? tr('Write none if there aren’t any') : ''} {...studioQuestions.allergies} />
      )}
      {studioQuestions?.address && (
        <StudioQuestion label={tr('Home address')} placeholder={tr('Street, suburb, postcode')} {...studioQuestions.address} />
      )}

      <label style={{ ...s.reminderOption, ...(smsReminders ? s.reminderOptionOn : {}) }}>
        <Checkbox checked={smsReminders} onChange={setSmsReminders} />
        <span>
          <span style={{ display: 'block', color: 'var(--ink)', fontWeight: 600, fontSize: 14 }}>{tr('Send me SMS reminders')}</span>
          <span style={{ display: 'block', ...s.muted, fontSize: 12, margin: '2px 0 0', lineHeight: 1.5 }}>
            {tr('A text before your appointment. Reply STOP to any reminder to turn them off.')}
          </span>
        </span>
      </label>

      <label style={{ ...s.reminderOption, ...(offers ? s.reminderOptionOn : {}), marginTop: 12 }}>
        <Checkbox checked={offers} onChange={setOffers} />
        <span>
          <span style={{ display: 'block', color: 'var(--ink)', fontWeight: 600, fontSize: 14 }}>{tr('Send me offers and updates')}</span>
          <span style={{ display: 'block', ...s.muted, fontSize: 12, margin: '2px 0 0', lineHeight: 1.5 }}>
            {tr('News and offers from {studio} by email and text. Optional; unsubscribe at any time.', { studio: studioName || tr('the studio') })}
          </span>
        </span>
      </label>

      {account && (
        <div style={{ ...s.reminderOption, ...(account.on ? s.reminderOptionOn : {}), flexDirection: 'column', gap: 12, marginTop: 12, cursor: 'default' }}>
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: 12, cursor: 'pointer' }}>
            <Checkbox checked={account.on} onChange={account.setOn} />
            <span>
              <span style={{ display: 'block', color: 'var(--ink)', fontWeight: 600, fontSize: 14 }}>{tr('Create a Vanta account with these details')}</span>
              <span style={{ display: 'block', ...s.muted, fontSize: 12, margin: '2px 0 0', lineHeight: 1.5 }}>
                {tr('Track your bookings and book faster next time.')}
              </span>
            </span>
          </label>
          {account.on && (
            <>
              <input className="bk-input" type="password" autoComplete="new-password" placeholder={tr('Password (8+ characters)')} value={account.password}
                onChange={e => account.setPassword(e.target.value)} minLength={8} aria-label={tr('Account password')} />
              <span style={{ ...s.muted, fontSize: 12, margin: 0, lineHeight: 1.5 }}>
                {trParts('By creating an account you agree to the {terms} and {privacy}.', {
                  terms: <a href="https://www.vanta.tattoo/terms" target="_blank" rel="noopener noreferrer" style={s.consentLink}>{tr('Terms of Use')}</a>,
                  privacy: <a href="https://www.vanta.tattoo/privacy" target="_blank" rel="noopener noreferrer" style={s.consentLink}>{tr('Privacy Policy')}</a>,
                })}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Step 4: Review ──────────────────────────────────────────────────────────

function StepReview({ sessionType, appointment, picked, designDetails, bodyLocations, size, skinTone, colourStyle, colourDetails, notes, photoPreviews, availabilityWindows, pushToLater, earliestDate, name, email, phone, smsReminders, studio, instant }) {
  // The client's own time zone, to say which clock the appointment time is on when it differs.
  const viewerZone = typeof Intl !== 'undefined' ? Intl.DateTimeFormat().resolvedOptions().timeZone : '';
  const st = SESSION_TYPES.find(t => t.value === sessionType);
  const colourValue = sessionType === 'piercing' ? '' : colourStyle === 'Color' && colourDetails ? `${tr('Colour')} — ${colourDetails}` : colourLabel(colourStyle);

  function ReviewGroup({ title, rows }) {
    // Nothing answered here (e.g. the artist's form doesn't ask about the design).
    if (!rows.some(Boolean)) return null;
    return (
      <div style={{ marginBottom: 16 }}>
        <div style={{ ...s.sectionLabel, marginBottom: 8 }}>{title}</div>
        <div style={s.reviewGroup}>
          {rows.map((row, i) => row && (
            <div key={i}>
              {i > 0 && <div style={s.reviewDivider} />}
              <div style={s.reviewRow}>
                <span style={s.reviewLabel}>{row.label}</span>
                <span style={s.reviewValue}>{row.value}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div>
      <h2 style={{ ...s.stepHeading, marginBottom: instant ? 6 : 20 }}>{instant ? (Number(instant.type.deposit) > 0 ? tr('Review and pay') : tr('Review and book')) : tr('Review your request')}</h2>
      {instant && <p style={{ ...s.muted, fontSize: 13, margin: '0 0 20px' }}>{Number(instant.type.deposit) > 0 ? tr('When you tap Pay, your time is held for 30 minutes while you pay. It’s booked once the deposit goes through.') : tr('It’s free: you’re booked as soon as you tap Book.')}</p>}

      {/* Session type */}
      {(appointment || st) && !instant && (
        <div style={{ ...s.reviewGroup, marginBottom: 16 }}>
          <div style={s.reviewRow}>
            <span style={s.reviewLabel}>{appointment ? tr('Appointment') : tr('Session')}</span>
            <span style={s.reviewValue}>{appointment ? `${appointment.name} · ${formatLength(appointment.duration_minutes)}` : tr(st.label)}</span>
          </div>
        </div>
      )}
      {!appointment && st && instant && (
        <div style={{ ...s.reviewGroup, marginBottom: 16 }}>
          <div style={s.reviewRow}>
            <span style={s.reviewLabel}>{tr('Session')}</span>
            <span style={s.reviewValue}>{tr(st.label)}</span>
          </div>
        </div>
      )}

      {picked && (
        <div style={{ ...s.reviewGroup, marginBottom: 16 }}>
          <div style={{ ...s.reviewRow, alignItems: 'center' }}>
            <span style={s.reviewLabel}>{tr('Your pick')}</span>
            <span style={{ ...s.reviewValue, display: 'inline-flex', alignItems: 'center', gap: 10 }}>
              <img src={picked.image_url} alt="" width={40} height={40} style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 8, flex: 'none' }} />
              {picked.title}
            </span>
          </div>
        </div>
      )}

      <ReviewGroup title={sessionType === 'piercing' ? tr('PIERCING') : tr('DESIGN')} rows={[
        designDetails.trim() && { label: tr('Details'), value: designDetails },
        bodyLocations.length > 0 && { label: tr('Placement'), value: bodyLocations.map(p => trc(p, 'body part')).join(', ') },
        size && { label: tr('Size'), value: size },
        skinTone && { label: tr('Skin tone'), value: tr(skinTone) },
        colourValue && { label: tr('Colour'), value: colourValue },
        notes && { label: tr('Notes'), value: notes },
      ].filter(Boolean)} />

      {photoPreviews.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ ...s.sectionLabel, marginBottom: 8 }}>{tr('PHOTOS')}</div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {photoPreviews.map((src, i) => (
              <img key={i} src={src} alt="" style={{ width: 64, height: 64, borderRadius: 8, objectFit: 'cover' }} />
            ))}
          </div>
        </div>
      )}

      {studio && <ReviewGroup title={tr('STUDIO')} rows={[
        { label: tr('Location'), value: studio.name },
        studio.addressString && { label: tr('Address'), value: studio.addressString },
        studio.timezone && { label: tr('Times'), value: zoneName(studio.timezone) },
      ].filter(Boolean)} />}

      {instant && <ReviewGroup title={tr('APPOINTMENT')} rows={Number(instant.type.deposit) > 0 ? [
        { label: tr('Type'), value: `${instant.type.name} · ${formatLength(instant.type.duration_minutes)}` },
        { label: tr('Time'), value: formatWhenNoted(instant.start, instant.zone, viewerZone) },
        { label: tr('Deposit'), value: money(instant.type.deposit) },
        { label: tr('Platform fee'), value: instant.feeAbsorbed ? tr('Covered') : money(depositCharge(instant.type.deposit).fee) },
        { label: tr('Total to pay now'), value: `${money(depositCharge(instant.type.deposit, { fee_absorbed: instant.feeAbsorbed }).total)} ${currentCurrency()}` },
      ] : [
        // A free appointment: nothing to pay.
        { label: tr('Type'), value: `${instant.type.name} · ${formatLength(instant.type.duration_minutes)}` },
        { label: tr('Time'), value: formatWhenNoted(instant.start, instant.zone, viewerZone) },
        { label: tr('Price'), value: tr('Free · nothing to pay') },
      ]} />}
      {instant && Number(instant.type.deposit) > 0 && <p style={{ ...s.muted, fontSize: 12, margin: '-8px 0 20px' }}>{tr(instant.feeAbsorbed ? BOOKING_FEE_COVERED_NOTE : BOOKING_FEE_NOTE)} {payWays(false)}</p>}

      {!instant && (availabilityWindows.length > 0 || (pushToLater && earliestDate)) && <ReviewGroup title={tr('AVAILABILITY')} rows={[
        ...windowsInDayOrder(availabilityWindows).map(w => {
          const dayIdx = DAY_VALUES.indexOf(w.dayOfWeek);
          const day = DAYS[dayIdx] ?? '?';
          return { label: tr(day), value: windowLabel(w.startTime, w.endTime) };
        }),
        pushToLater && earliestDate && { label: tr('From'), value: earliestDate },
      ].filter(Boolean)} />}

      <ReviewGroup title={tr('CONTACT')} rows={[
        { label: tr('Name'), value: name },
        { label: tr('Email'), value: email },
        phone && { label: tr('Phone'), value: phone },
        phone && { label: tr('SMS reminders'), value: smsReminders ? tr('Yes') : tr('No') },
      ].filter(Boolean)} />
    </div>
  );
}

// ─── Page wrapper ────────────────────────────────────────────────────────────

export default function BookingPage() {
  useLang();
  return (
    <Suspense fallback={<BrandLoader />}>
      <BookingContent />
    </Suspense>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

// Summary of the flash being booked, matching the app's flash card.
function FlashCard({ post }) {
  const price = flashPriceLabel(post);
  const details = [price, post.flash_size].filter(Boolean).join(' · ');
  const image = Array.isArray(post.images) ? post.images[0] : null;
  return (
    <div role="group" style={s.flashCard} aria-label={tr('Flash: {title}', { title: post.title })}>
      {image ? <img src={image} alt="" style={s.flashImage} /> : <div style={s.flashImage} />}
      <div style={{ minWidth: 0 }}>
        <div style={s.flashEyebrow}>{post.flash_one_off ? tr('ONE-OFF FLASH') : tr('FLASH')}</div>
        <div style={s.flashTitle}>{post.title}</div>
        {details && <div style={s.flashDetails}>{details}</div>}
      </div>
    </div>
  );
}

const s = {
  flashCard: {
    display: 'flex', alignItems: 'center', gap: 14, padding: 12, marginBottom: 24,
    borderRadius: 16, background: 'rgba(var(--ink-rgb), 0.04)', border: '1px solid rgba(var(--ink-rgb), 0.08)',
    animation: 'booking-fade-in 0.35s ease',
  },
  flashImage: { width: 64, height: 64, borderRadius: 10, objectFit: 'cover', flexShrink: 0, background: 'rgba(var(--ink-rgb), 0.06)' },
  flashEyebrow: { fontFamily: 'var(--font-body)', fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', color: 'rgba(var(--ink-rgb), 0.62)' },
  flashTitle: { fontFamily: 'var(--font-heading)', fontSize: 16, fontWeight: 700, color: 'var(--ink)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis' },
  flashDetails: { fontFamily: 'var(--font-body)', fontSize: 13, fontWeight: 500, color: 'rgba(var(--ink-rgb), 0.62)', marginTop: 4 },
  flashNotice: {
    fontFamily: 'var(--font-body)', fontSize: 13, lineHeight: 1.5, color: 'rgba(var(--ink-rgb), 0.7)',
    padding: '10px 12px', borderRadius: 12, background: 'rgba(255,200,80,0.08)', border: '1px solid rgba(255,200,80,0.2)', margin: '0 0 20px',
  },
  pageInner: {
    display: 'flex',
    justifyContent: 'center',
    // Padding is in globals.css (.bk-main), with the phone's safe areas.
  },
  card: {
    width: '100%',
    maxWidth: 520,
  },
  artistHeader: {
    display: 'flex',
    alignItems: 'center',
    gap: 14,
    marginBottom: 28,
  },
  avatar: {
    width: 48, height: 48, borderRadius: '50%', objectFit: 'cover', flexShrink: 0,
  },
  avatarPlaceholder: {
    width: 48, height: 48, borderRadius: '50%',
    background: 'rgba(var(--ink-rgb), 0.08)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  avatarInitial: {
    fontSize: 18, fontWeight: 600, color: 'rgba(var(--ink-rgb), 0.62)',
    fontFamily: 'var(--font-heading)',
  },
  artistName: {
    fontFamily: 'var(--font-heading)',
    fontSize: 17, fontWeight: 700,
    color: 'var(--main)', letterSpacing: 0.2,
  },
  heading: {
    fontFamily: 'var(--font-heading)',
    fontSize: 26, fontWeight: 700,
    color: 'var(--main)', margin: '0 0 10px', lineHeight: 1.25, maxWidth: 'none',
  },
  muted: {
    fontFamily: 'var(--font-body)',
    fontSize: 15, color: 'rgba(var(--ink-rgb), 0.62)',
    margin: '0 0 20px', lineHeight: 1.65,
  },
  wordmarkFooter: {
    marginTop: 48, textAlign: 'center',
  },

  // Auth
  appCta: {
    display: 'flex', alignItems: 'center', gap: 10,
    background: 'rgba(var(--ink-rgb), 0.06)',
    border: '1px solid rgba(var(--ink-rgb), 0.12)',
    borderRadius: 12, padding: '13px 16px',
    textDecoration: 'none', color: 'var(--main)',
    fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 500,
  },
  appCtaIcon: { width: 32, height: 32, borderRadius: 8, flexShrink: 0 },
  emailAuthLink: {
    background: 'none', border: 'none', color: 'rgba(var(--ink-rgb), 0.7)', cursor: 'pointer', minHeight: 44,
    fontFamily: 'var(--font-body)', fontSize: 14, textDecoration: 'underline', textUnderlineOffset: 3,
    display: 'block', margin: '12px auto 0', padding: 0, boxShadow: 'none', borderRadius: 0,
  },
  authDivider: { display: 'flex', alignItems: 'center', gap: 12, margin: '20px 0 20px' },
  authDividerLine: { flex: 1, height: 1, background: 'rgba(var(--ink-rgb), 0.07)' },
  authDividerLabel: { fontFamily: 'var(--font-body)', fontSize: 12, color: 'rgba(var(--ink-rgb), 0.62)', whiteSpace: 'nowrap' },
  tabs: {
    display: 'flex', background: 'rgba(var(--ink-rgb), 0.05)',
    borderRadius: 10, padding: 3, marginBottom: 24,
  },
  tab: {
    flex: 1, padding: '9px 0', background: 'transparent', border: 'none',
    borderRadius: 8, color: 'rgba(var(--ink-rgb), 0.62)',
    fontSize: 14, fontWeight: 500, fontFamily: 'var(--font-body)', cursor: 'pointer',
  },
  tabActive: { background: 'rgba(var(--ink-rgb), 0.1)', color: 'var(--main)' },
  form: { display: 'flex', flexDirection: 'column', gap: 20 },
  field: { display: 'flex', flexDirection: 'column', gap: 7 },
  label: {
    fontFamily: 'var(--font-body)', fontSize: 13, fontWeight: 500,
    color: 'rgba(var(--ink-rgb), 0.62)', letterSpacing: 0.2,
  },
  sectionLabel: {
    fontFamily: 'var(--font-body)', fontSize: 11, fontWeight: 600,
    letterSpacing: 1.4, color: 'rgba(var(--ink-rgb), 0.62)', marginBottom: 8, display: 'block',
  },
  input: {
    width: '100%', background: 'rgba(var(--ink-rgb), 0.05)',
    border: '1px solid rgba(var(--ink-rgb), 0.08)', borderRadius: 10,
    // iOS Safari auto-zooms on focus for inputs under 16px; keep at/above it
    // so the zoom doesn't carry over into later client-side-routed steps.
    padding: '12px 14px', color: 'var(--main)', fontSize: 16,
    fontFamily: 'var(--font-body)', outline: 'none', boxSizing: 'border-box',
  },
  textarea: { resize: 'vertical', minHeight: 80 },
  consentLabel: {
    display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer',
    fontFamily: 'var(--font-body)', fontSize: 13,
    color: 'rgba(var(--ink-rgb), 0.62)', lineHeight: 1.5,
  },
  checkbox: {
    width: 16, height: 16, minWidth: 16,
    accentColor: 'var(--ink)', cursor: 'pointer',
    marginTop: 2, flexShrink: 0,
    padding: 0, border: 'none', background: 'none', borderRadius: 0,
  },
  consentLink: { color: 'rgba(var(--ink-rgb), 0.7)', textDecoration: 'underline', textUnderlineOffset: 2 },
  error: {
    fontFamily: 'var(--font-body)', fontSize: 14,
    color: 'var(--danger)', margin: 0,
    padding: '10px 14px', background: 'rgba(255,60,60,0.08)',
    borderRadius: 8, border: '1px solid rgba(255,60,60,0.15)',
  },
  submitBtn: {
    width: '100%', padding: '15px 0',
    background: 'var(--main)', color: 'var(--background)',
    border: 'none', borderRadius: 50, fontSize: 16, fontWeight: 600,
    fontFamily: 'var(--font-body)', cursor: 'pointer',
  },
  submitBtnDisabled: { opacity: 0.4, cursor: 'not-allowed' },

  stillNeeded: { fontFamily: 'var(--font-body)', fontSize: 13, lineHeight: 1.45, color: 'rgba(var(--ink-rgb), 0.62)', margin: '8px 0 0', textAlign: 'center', textWrap: 'pretty' },
  progressTrack: { height: 3, background: 'rgba(var(--ink-rgb), 0.1)', borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: '100%', background: 'var(--main)', borderRadius: 2, transition: 'width 0.3s ease' },
  stepHeading: {
    fontFamily: 'var(--font-heading)', fontSize: 20, fontWeight: 700,
    color: 'var(--main)', margin: 0, lineHeight: 1.3,
  },

  // Session type cards
  sessionCard: {
    display: 'flex', alignItems: 'center', gap: 12,
    padding: '14px 16px', width: '100%', textAlign: 'left',
    background: 'rgba(var(--ink-rgb), 0.05)', border: '1px solid rgba(var(--ink-rgb), 0.08)',
    borderRadius: 14, cursor: 'pointer',
  },
  sessionCardActive: { background: 'var(--ink)', border: '1px solid var(--ink)' },
  sessionCardLabel: { fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 600, color: 'var(--main)' },
  sessionCardDesc: { fontFamily: 'var(--font-body)', fontSize: 12, color: 'rgba(var(--ink-rgb), 0.62)', marginTop: 2 },
  sessionCardMeta: { fontFamily: 'var(--font-body)', fontSize: 12, fontWeight: 600, color: 'rgba(var(--ink-rgb), 0.62)' },
  sessionCardDuration: { fontFamily: 'var(--font-body)', fontSize: 11, color: 'rgba(var(--ink-rgb), 0.62)', marginTop: 2 },
  sessionCheckCircle: {
    width: 22, height: 22, borderRadius: '50%', flexShrink: 0,
    border: '1.5px solid rgba(var(--ink-rgb), 0.2)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  sessionCheckCircleActive: { background: 'rgba(var(--paper-rgb), 0.7)', border: 'none' },

  // Photos
  photoDropzone: {
    width: '100%', border: '1px dashed rgba(var(--ink-rgb), 0.2)',
    borderRadius: 12, padding: '28px 20px',
    background: 'rgba(var(--ink-rgb), 0.03)',
    display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
    cursor: 'pointer',
  },
  photoDropzoneIcon: { fontSize: 28, color: 'rgba(var(--ink-rgb), 0.3)' },
  photoDropzoneText: { fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 500, color: 'rgba(var(--ink-rgb), 0.62)' },
  photoDropzoneSub: { fontFamily: 'var(--font-body)', fontSize: 12, color: 'rgba(var(--ink-rgb), 0.62)' },
  photoThumb: { width: 88, height: 88, borderRadius: 10, objectFit: 'cover', display: 'block' },
  // A 28px tap area around the same 22px dot, centred where the dot always sat.
  photoRemove: {
    position: 'absolute', top: -9, right: -9,
    width: 28, height: 28, padding: 0,
    background: 'transparent', border: 'none', cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  photoRemoveDot: {
    width: 22, height: 22, borderRadius: '50%',
    background: 'rgba(var(--paper-rgb), 0.75)',
    color: 'var(--ink)', fontSize: 10,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  photoAddMore: {
    width: 88, height: 88, borderRadius: 10,
    background: 'rgba(var(--ink-rgb), 0.05)',
    border: '1px dashed rgba(var(--ink-rgb), 0.15)',
    color: 'rgba(var(--ink-rgb), 0.62)', fontSize: 22, cursor: 'pointer',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },

  // The artist's work under an appointment type
  workBadge: {
    position: 'absolute', left: 4, bottom: 4, padding: '2px 6px', borderRadius: 6,
    background: 'rgba(0,0,0,0.6)', color: '#fff', fontFamily: 'var(--font-body)', fontSize: 10, fontWeight: 700, letterSpacing: '0.03em',
  },
  workCheck: {
    position: 'absolute', right: 4, top: 4, width: 20, height: 20, borderRadius: 10,
    background: 'var(--main)', color: 'var(--paper)', fontSize: 12, fontWeight: 700,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  },
  workTextButton: {
    background: 'none', border: 'none', padding: 0, cursor: 'pointer', textDecoration: 'underline',
    fontFamily: 'var(--font-body)', fontSize: 13, fontWeight: 600, color: 'var(--main)',
  },
  workPrimary: {
    minHeight: 48, borderRadius: 14, border: 'none', cursor: 'pointer', background: 'var(--main)', color: 'var(--paper)',
    fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 650,
  },
  workSecondary: {
    minHeight: 48, borderRadius: 14, cursor: 'pointer', background: 'rgba(var(--ink-rgb), 0.06)', color: 'var(--main)',
    border: '1px solid rgba(var(--ink-rgb), 0.1)', fontFamily: 'var(--font-body)', fontSize: 15, fontWeight: 600,
  },

  // Body picker modal
  modalOverlay: {
    position: 'fixed', inset: 0,
    background: 'rgba(0,0,0,0.65)', backdropFilter: 'blur(4px)',
    display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
    zIndex: 100,
  },
  modal: {
    width: '100%', maxWidth: 520,
    background: 'var(--sheet)', borderRadius: '20px 20px 0 0',
    maxHeight: '70dvh', display: 'flex', flexDirection: 'column',
    paddingBottom: 'env(safe-area-inset-bottom, 0px)',
    overflow: 'hidden',
  },
  modalHeader: {
    display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between',
    padding: '20px 20px 16px',
    borderBottom: '1px solid rgba(var(--ink-rgb), 0.07)',
  },
  modalTitle: { fontFamily: 'var(--font-heading)', fontSize: 18, fontWeight: 700, color: 'var(--main)' },
  modalSub: { fontFamily: 'var(--font-body)', fontSize: 13, color: 'rgba(var(--ink-rgb), 0.62)', marginTop: 2 },
  modalDone: { fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 600, color: 'var(--main)', background: 'none', border: 'none', cursor: 'pointer', padding: '4px 0' },
  bodyGrid: {
    display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8,
    padding: 20, overflowY: 'auto',
  },
  bodyPill: {
    padding: '11px 8px', borderRadius: 12,
    background: 'rgba(var(--ink-rgb), 0.06)', border: '1px solid rgba(var(--ink-rgb), 0.08)',
    color: 'rgba(var(--ink-rgb), 0.75)', fontFamily: 'var(--font-body)', fontSize: 14, cursor: 'pointer',
  },
  bodyPillActive: { background: 'var(--ink)', border: '1px solid var(--ink)', color: 'var(--paper)', fontWeight: 600 },

  // Colour
  placementBtn: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    padding: '13px 14px', width: '100%',
    background: 'rgba(var(--ink-rgb), 0.05)', border: '1px solid rgba(var(--ink-rgb), 0.08)',
    borderRadius: 10, cursor: 'pointer', fontFamily: 'var(--font-body)', fontSize: 14,
  },
  colourBtn: {
    flex: 1, padding: '11px 0',
    background: 'rgba(var(--ink-rgb), 0.06)', border: '1px solid rgba(var(--ink-rgb), 0.08)',
    borderRadius: 10, color: 'rgba(var(--ink-rgb), 0.65)',
    fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 500, cursor: 'pointer',
  },
  colourBtnActive: { background: 'var(--ink)', border: '1px solid var(--ink)', color: 'var(--paper)', fontWeight: 600 },
  optionalBadge: {
    fontFamily: 'var(--font-body)', fontSize: 10, fontWeight: 600,
    color: 'rgba(var(--ink-rgb), 0.62)',
    padding: '2px 6px', background: 'rgba(var(--ink-rgb), 0.06)', borderRadius: 50,
    letterSpacing: 0.3,
  },

  // Availability
  pushCard: {
    display: 'flex', alignItems: 'center', gap: 16,
    padding: '14px 16px', background: 'rgba(var(--ink-rgb), 0.05)',
    border: '1px solid rgba(var(--ink-rgb), 0.08)', borderRadius: 14,
  },
  pushTitle: { fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 600, color: 'var(--main)' },
  pushSub: { fontFamily: 'var(--font-body)', fontSize: 12, color: 'rgba(var(--ink-rgb), 0.62)', marginTop: 2 },
  toggle: {
    width: 44, height: 26, borderRadius: 13, background: 'rgba(var(--ink-rgb), 0.15)',
    border: 'none', cursor: 'pointer', padding: 3, flexShrink: 0,
    display: 'flex', alignItems: 'center', transition: 'background 0.2s',
  },
  toggleOn: { background: 'var(--main)' },
  toggleThumb: {
    width: 20, height: 20, borderRadius: '50%', background: 'var(--ink)',
    transition: 'transform 0.2s', transform: 'translateX(0)',
  },
  toggleThumbOn: { transform: 'translateX(18px)' },

  // Contact group
  reminderOption: {
    display: 'flex', alignItems: 'flex-start', gap: 12, marginTop: 20, padding: '14px 16px',
    borderRadius: 12, border: '1px solid rgba(var(--ink-rgb), 0.1)', background: 'rgba(var(--ink-rgb), 0.03)', cursor: 'pointer',
  },
  reminderOptionOn: { border: '1px solid rgba(var(--ink-rgb), 0.3)', background: 'rgba(var(--ink-rgb), 0.05)' },

  // Review
  reviewGroup: {
    background: 'rgba(var(--ink-rgb), 0.05)', border: '1px solid rgba(var(--ink-rgb), 0.08)',
    borderRadius: 14, overflow: 'hidden',
  },
  reviewDivider: { height: 1, background: 'rgba(var(--ink-rgb), 0.07)', margin: '0 14px' },
  reviewRow: {
    display: 'flex', alignItems: 'flex-start', gap: 12,
    padding: '12px 14px',
  },
  reviewLabel: {
    fontFamily: 'var(--font-body)', fontSize: 13, fontWeight: 500,
    color: 'rgba(var(--ink-rgb), 0.62)', width: 96, flexShrink: 0,
  },
  reviewValue: {
    fontFamily: 'var(--font-body)', fontSize: 13,
    color: 'rgba(var(--ink-rgb), 0.85)', flex: 1, wordBreak: 'break-word',
  },

  // Success
  successIcon: {
    width: 56, height: 56, borderRadius: '50%',
    background: 'rgba(var(--success-rgb), 0.12)', border: '1px solid rgba(var(--success-rgb), 0.25)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 22, color: 'rgba(var(--success-rgb), 0.9)', marginBottom: 20,
  },
  appCard: {
    display: 'flex', alignItems: 'flex-start', gap: 14,
    background: 'rgba(var(--ink-rgb), 0.05)', border: '1px solid rgba(var(--ink-rgb), 0.1)',
    borderRadius: 14, padding: '18px 18px', marginBottom: 4,
  },
  appCardIcon: {
    width: 44, height: 44, borderRadius: 12, background: 'rgba(var(--ink-rgb), 0.08)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 18, fontWeight: 800, fontFamily: 'var(--font-heading)',
    color: 'var(--main)', flexShrink: 0, letterSpacing: 2,
  },
  appCardTitle: { fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 600, color: 'var(--main)', marginBottom: 8 },
  appCardFeature: { fontFamily: 'var(--font-body)', fontSize: 13, color: 'rgba(var(--ink-rgb), 0.62)', lineHeight: 1.75 },
};

// Where to book instantly, when the artist takes instant bookings in more than one place.
// switching: the place whose times are loading (undefined: none).
function InstantPlacePicker({ places, current, switching, artistName, onChoose }) {
  return (
    <div style={{ marginBottom: 18 }}>
      <p style={{ ...s.label, margin: '0 0 8px' }}>{tr('Where')}</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }} aria-busy={switching !== undefined}>
        {places.map(place => {
          const id = place.studio_id || null;
          const loading = switching !== undefined && id === switching;
          const on = switching !== undefined ? loading : id === current;
          return (
            <button key={id || 'personal'} type="button" onClick={() => onChoose(id)} aria-pressed={on}
              style={{
                padding: '9px 14px', borderRadius: 999, cursor: switching !== undefined ? 'progress' : 'pointer', fontFamily: 'var(--font-body)', fontSize: 14, fontWeight: 600,
                border: on ? '1px solid rgba(var(--ink-rgb), 0.65)' : '1px solid rgba(var(--ink-rgb), 0.12)',
                background: on ? 'rgba(var(--ink-rgb), 0.1)' : 'rgba(var(--ink-rgb), 0.03)', color: 'var(--ink)',
              }}>
              <span className="bk-busy" style={{ gap: 8 }}>
                {loading && <span className="bk-spinner" aria-hidden="true" style={{ width: 12, height: 12 }} />}
                {place.name || tr('With {artist}', { artist: artistName || tr('the artist') })}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// One of the studio's own booking-form questions.
function StudioQuestion({ label, placeholder, value, set, required }) {
  return (
    <label className="bk-field" style={{ marginTop: 18 }}>
      <span className="bk-label">{label}{!required && <span className="bk-optional"> {tr('(optional)')}</span>}</span>
      <textarea className="bk-input bk-textarea" value={value} onChange={e => set(e.target.value)} placeholder={placeholder} rows={2} />
    </label>
  );
}
