// Small helpers for the artist booking form (app/bookings): what a step still needs
// before Continue works, and friendly time and time-zone wording.

import { windowsFitSchedule } from './booking-studios.mjs';
import { validEmail, validPhone } from './booking-contact.mjs';
import { dateLocale, lang, tr, zoneLabel } from './i18n.mjs';

/**
 * What the client still has to fill in on a step, in the order the fields appear.
 * Empty when Continue can be tapped. `page` is the form's page (0 appointment,
 * 1 design, 2 time, 3 contact); other pages need nothing.
 * `f.asks(key)` / `f.needs(key)` are the booking form's question settings.
 */
export function stepNeeds(page, f) {
  const out = [];
  const want = (missing, label) => { if (missing) out.push(label); };
  switch (page) {
    case 0:
      want(f.types?.length ? !(f.chosenType && f.sessionType) : !f.sessionType,
        f.types?.length ? tr('An appointment') : tr('Tattoo or piercing'));
      break;
    case 1: {
      const p = f.isPiercing;
      want((p || f.needs('design_details')) && !f.designDetails.trim(), p ? tr('Piercing details') : tr('A description of your design'));
      want((p || f.needs('body_location')) && f.bodyLocations.length === 0, tr('Placement'));
      want(!p && f.needs('size') && !f.tattooSize.trim(), tr('Size'));
      want(!p && f.needs('skin_tone') && !f.skinTone, tr('Skin tone'));
      want(!p && f.needs('color') && !f.colourStyle, tr('Black & grey or colour'));
      want(!p && f.needs('image_paths') && f.photoCount === 0, tr('A reference photo'));
      want(f.needs('notes') && !f.notes.trim(), tr('Additional notes'));
      break;
    }
    case 2:
      if (f.instantMode) { want(!(f.instantChoice && f.instantStart), tr('A time')); break; }
      if (f.studios.length && !f.selectedStudio) { out.push(tr('A studio')); break; }
      if (!f.asks('availability_windows')) break;
      if (windowsFitSchedule(f.windows, f.schedule, f.restrictSchedule)) break;
      if (f.pushToLater && f.earliestDate) break;
      if (!f.needs('availability_windows') && !f.windows.length) break;
      if (f.pushToLater) out.push(tr('Your first available day'));
      else if (f.windows.length) out.push(tr('Times inside the artist’s hours'));
      else out.push(tr('When you’re available (drag on the grid)'));
      break;
    case 3: {
      want(!f.first.trim(), tr('First name'));
      want(!f.last.trim(), tr('Last name'));
      if (!f.email.trim()) out.push(tr('Email'));
      else want(!validEmail(f.email), tr('A valid email address'));
      if (f.phone.trim()) want(!validPhone(f.phoneCountry, f.phone), tr('A valid mobile number'));
      else want(f.guest, tr('Mobile number'));
      want(f.guest && !f.dob, tr('Date of birth'));
      want(!f.session && f.createAccount && f.password.length < 8, tr('A password (8+ characters), or untick Create a Vanta account'));
      want(f.needs('allergies') && !f.allergies.trim(), tr('Allergies'));
      want(f.needs('address') && !f.address.trim(), tr('Home address'));
      break;
    }
    default:
      break;
  }
  return out;
}

/** "Australia/Sydney" → "Sydney time"; "America/Los_Angeles" → "Los Angeles time". */
export function zoneName(timeZone) {
  return zoneLabel(timeZone);
}

/** "15:30" → "3:30pm", "09:00" → "9am", "12:00" → "12pm", "00:00" → "12am". */
export function clockTime(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  if (!Number.isFinite(h)) return String(hhmm);
  const hour = h % 12 || 12;
  const suffix = h % 24 < 12 ? 'am' : 'pm';
  return `${hour}${m ? `:${String(m).padStart(2, '0')}` : ''}${suffix}`;
}

/**
 * clockTime in the visitor's language: English "3:30pm"; Korean, Chinese and Japanese use their
 * own 24-hour clock ("15시", "15時", "15:30"), short enough for the availability grid.
 */
export function localClock(hhmm) {
  if (lang() === 'en') return clockTime(hhmm);
  const [h, m] = String(hhmm).split(':').map(Number);
  if (!Number.isFinite(h)) return String(hhmm);
  const endOfDay = h >= 24;
  const text = new Intl.DateTimeFormat(dateLocale(), { timeZone: 'UTC', hour: 'numeric', hourCycle: 'h23', ...(m ? { minute: '2-digit' } : {}) })
    .format(new Date(Date.UTC(2000, 0, 1, endOfDay ? 23 : h, m || 0)));
  return endOfDay ? text.replace('23', '24') : text;
}

/** A drawn availability window: "10:30am – 3:30pm" (the visitor's own clock outside English). */
export function windowLabel(startTime, endTime) {
  return `${localClock(startTime)} – ${localClock(endTime)}`;
}
