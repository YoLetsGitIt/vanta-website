// Small helpers for the artist booking form (app/bookings): what a step still needs
// before Continue works, and friendly time and time-zone wording.

import { windowsFitSchedule } from './booking-studios.mjs';
import { validEmail, validPhone } from './booking-contact.mjs';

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
        f.types?.length ? 'An appointment' : 'Tattoo or piercing');
      break;
    case 1: {
      const p = f.isPiercing;
      want((p || f.needs('design_details')) && !f.designDetails.trim(), p ? 'Piercing details' : 'A description of your design');
      want((p || f.needs('body_location')) && f.bodyLocations.length === 0, 'Placement');
      want(!p && f.needs('size') && !f.tattooSize.trim(), 'Size');
      want(!p && f.needs('skin_tone') && !f.skinTone, 'Skin tone');
      want(!p && f.needs('color') && !f.colourStyle, 'Black & grey or colour');
      want(!p && f.needs('image_paths') && f.photoCount === 0, 'A reference photo');
      want(f.needs('notes') && !f.notes.trim(), 'Additional notes');
      break;
    }
    case 2:
      if (f.instantMode) { want(!(f.instantChoice && f.instantStart), 'A time'); break; }
      if (f.studios.length && !f.selectedStudio) { out.push('A studio'); break; }
      if (!f.asks('availability_windows')) break;
      if (windowsFitSchedule(f.windows, f.schedule, f.restrictSchedule)) break;
      if (f.pushToLater && f.earliestDate) break;
      if (!f.needs('availability_windows') && !f.windows.length) break;
      if (f.pushToLater) out.push('Your first available day');
      else if (f.windows.length) out.push('Times inside the artist’s hours');
      else out.push('When you’re available (drag on the grid)');
      break;
    case 3: {
      want(!f.first.trim(), 'First name');
      want(!f.last.trim(), 'Last name');
      if (!f.email.trim()) out.push('Email');
      else want(!validEmail(f.email), 'A valid email address');
      if (f.phone.trim()) want(!validPhone(f.phoneCountry, f.phone), 'A valid mobile number');
      else want(f.guest, 'Mobile number');
      want(f.guest && !f.dob, 'Date of birth');
      want(!f.session && f.createAccount && f.password.length < 6, 'A password (6+ characters), or untick Create a Vanta account');
      want(f.needs('allergies') && !f.allergies.trim(), 'Allergies');
      want(f.needs('address') && !f.address.trim(), 'Home address');
      break;
    }
    default:
      break;
  }
  return out;
}

/** "Australia/Sydney" → "Sydney time"; "America/Los_Angeles" → "Los Angeles time". */
export function zoneName(timeZone) {
  if (!timeZone) return '';
  return `${timeZone.split('/').pop().replaceAll('_', ' ')} time`;
}

/** "15:30" → "3:30pm", "09:00" → "9am", "12:00" → "12pm", "00:00" → "12am". */
export function clockTime(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  if (!Number.isFinite(h)) return String(hhmm);
  const hour = h % 12 || 12;
  const suffix = h % 24 < 12 ? 'am' : 'pm';
  return `${hour}${m ? `:${String(m).padStart(2, '0')}` : ''}${suffix}`;
}

/** A drawn availability window: "10:30am – 3:30pm". */
export function windowLabel(startTime, endTime) {
  return `${clockTime(startTime)} – ${clockTime(endTime)}`;
}
