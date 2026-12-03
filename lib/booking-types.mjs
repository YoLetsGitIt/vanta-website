// The session step of the booking form: the artist's own appointment types when they've
// set some up, otherwise just Tattoo or Piercing (session sizes are retired).

// Which types to offer at the place being booked. Instant booking: the types that can be
// booked straight away (they carry a deposit). A request: every type set up there.
export function offeredTypes(placeInfo, instantMode) {
  if (instantMode) return placeInfo?.types || [];
  return placeInfo?.booking_types || [];
}

// What the booking is for an appointment type: 'piercing' or 'tattoo'. (Bookings used to
// carry a size worked out from the type's length; sizes are retired.)
export function sessionTypeFor(type, services) {
  const piercing = services === 'piercing' || (services === 'both' && /pierc/i.test(type?.name || ''));
  return piercing ? 'piercing' : 'tattoo';
}

// Without appointment types, what the client can ask for: Tattoo, Piercing, or both when
// the artist does both.
export function sessionChoicesFor(services) {
  if (services === 'piercing') return ['piercing'];
  if (services === 'both') return ['tattoo', 'piercing'];
  return ['tattoo'];
}
