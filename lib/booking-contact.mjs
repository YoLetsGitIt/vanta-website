// Contact details on the booking form: first and last name, email and a phone number
// with its country code. Saved as one name ("Jane Smith") and one phone ("+61 412 345 678").

// Australia first (most clients), then nearby and common countries.
export const COUNTRIES = [
  { code: 'AU', dial: '+61', name: 'Australia', digits: [9, 9] },
  { code: 'NZ', dial: '+64', name: 'New Zealand', digits: [8, 10] },
  { code: 'US', dial: '+1', name: 'United States / Canada', digits: [10, 10] },
  { code: 'GB', dial: '+44', name: 'United Kingdom', digits: [10, 10] },
  { code: 'IE', dial: '+353', name: 'Ireland', digits: [9, 9] },
  { code: 'SG', dial: '+65', name: 'Singapore', digits: [8, 8] },
  { code: 'JP', dial: '+81', name: 'Japan', digits: [9, 10] },
  { code: 'KR', dial: '+82', name: 'South Korea', digits: [9, 10] },
  { code: 'CN', dial: '+86', name: 'China', digits: [11, 11] },
  { code: 'HK', dial: '+852', name: 'Hong Kong', digits: [8, 8] },
  { code: 'IN', dial: '+91', name: 'India', digits: [10, 10] },
  { code: 'PH', dial: '+63', name: 'Philippines', digits: [10, 10] },
  { code: 'ID', dial: '+62', name: 'Indonesia', digits: [9, 12] },
  { code: 'TH', dial: '+66', name: 'Thailand', digits: [9, 9] },
  { code: 'MY', dial: '+60', name: 'Malaysia', digits: [9, 10] },
  { code: 'VN', dial: '+84', name: 'Vietnam', digits: [9, 10] },
  { code: 'DE', dial: '+49', name: 'Germany', digits: [10, 11] },
  { code: 'FR', dial: '+33', name: 'France', digits: [9, 9] },
  { code: 'IT', dial: '+39', name: 'Italy', digits: [9, 10] },
  { code: 'ES', dial: '+34', name: 'Spain', digits: [9, 9] },
  { code: 'NL', dial: '+31', name: 'Netherlands', digits: [9, 9] },
  { code: 'ZA', dial: '+27', name: 'South Africa', digits: [9, 9] },
  { code: 'BR', dial: '+55', name: 'Brazil', digits: [10, 11] },
  { code: 'MX', dial: '+52', name: 'Mexico', digits: [10, 10] },
];

// Every other country and territory ("AC247" = code AC, +247; from libphonenumber), after
// the common ones above, so a client from anywhere can give their number. Their names
// come from the browser in the client's language (regionName). Digits: any usual length.
const ALL_DIAL_CODES = 'AC247,AD376,AE971,AF93,AG1,AI1,AL355,AM374,AO244,AR54,AS1,AT43,AU61,AW297,AX358,AZ994,BA387,BB1,BD880,BE32,BF226,BG359,BH973,BI257,BJ229,BL590,BM1,BN673,BO591,BQ599,BR55,BS1,BT975,BW267,BY375,BZ501,CA1,CC61,CD243,CF236,CG242,CH41,CI225,CK682,CL56,CM237,CN86,CO57,CR506,CU53,CV238,CW599,CX61,CY357,CZ420,DE49,DJ253,DK45,DM1,DO1,DZ213,EC593,EE372,EG20,EH212,ER291,ES34,ET251,FI358,FJ679,FK500,FM691,FO298,FR33,GA241,GB44,GD1,GE995,GF594,GG44,GH233,GI350,GL299,GM220,GN224,GP590,GQ240,GR30,GT502,GU1,GW245,GY592,HK852,HN504,HR385,HT509,HU36,ID62,IE353,IL972,IM44,IN91,IO246,IQ964,IR98,IS354,IT39,JE44,JM1,JO962,JP81,KE254,KG996,KH855,KI686,KM269,KN1,KP850,KR82,KW965,KY1,KZ7,LA856,LB961,LC1,LI423,LK94,LR231,LS266,LT370,LU352,LV371,LY218,MA212,MC377,MD373,ME382,MF590,MG261,MH692,MK389,ML223,MM95,MN976,MO853,MP1,MQ596,MR222,MS1,MT356,MU230,MV960,MW265,MX52,MY60,MZ258,NA264,NC687,NE227,NF672,NG234,NI505,NL31,NO47,NP977,NR674,NU683,NZ64,OM968,PA507,PE51,PF689,PG675,PH63,PK92,PL48,PM508,PR1,PS970,PT351,PW680,PY595,QA974,RE262,RO40,RS381,RU7,RW250,SA966,SB677,SC248,SD249,SE46,SG65,SH290,SI386,SJ47,SK421,SL232,SM378,SN221,SO252,SR597,SS211,ST239,SV503,SX1,SY963,SZ268,TA290,TC1,TD235,TG228,TH66,TJ992,TK690,TL670,TM993,TN216,TO676,TR90,TT1,TV688,TW886,TZ255,UA380,UG256,US1,UY598,UZ998,VA39,VC1,VE58,VG1,VI1,VN84,VU678,WF681,WS685,XK383,YE967,YT262,ZA27,ZM260,ZW263';
const listed = new Set(COUNTRIES.map(c => c.code).concat('CA'));
for (const item of ALL_DIAL_CODES.split(',')) {
  const code = item.slice(0, 2);
  if (!listed.has(code)) COUNTRIES.push({ code, dial: `+${item.slice(2)}`, name: code, digits: [6, 14] });
}

// The common countries first (as listed above), then every other one by name.
export function countriesByName(nameOf) {
  const common = COUNTRIES.filter(c => c.digits[0] !== 6 || c.digits[1] !== 14);
  const rest = COUNTRIES.filter(c => !common.includes(c)).sort((a, b) => String(nameOf(a)).localeCompare(String(nameOf(b))));
  return common.concat(rest);
}

export const DEFAULT_COUNTRY = 'AU';

// The client's likely country from their device's time zone, for the phone field's
// starting country; Australia when unsure.
export function detectCountry() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz.startsWith('Australia/')) return 'AU';
    const map = {
      'Pacific/Auckland': 'NZ', 'Pacific/Chatham': 'NZ', 'Europe/London': 'GB', 'Europe/Dublin': 'IE',
      'Europe/Paris': 'FR', 'Europe/Berlin': 'DE', 'Europe/Vienna': 'AT', 'Europe/Brussels': 'BE',
      'Europe/Athens': 'GR', 'Europe/Rome': 'IT', 'Europe/Amsterdam': 'NL', 'Europe/Oslo': 'NO',
      'Europe/Warsaw': 'PL', 'Europe/Lisbon': 'PT', 'Europe/Madrid': 'ES', 'Europe/Stockholm': 'SE',
      'Europe/Zurich': 'CH', 'Europe/Istanbul': 'TR', 'Europe/Helsinki': 'FI', 'Europe/Copenhagen': 'DK',
      'Europe/Prague': 'CZ', 'Europe/Budapest': 'HU', 'Asia/Tokyo': 'JP', 'Asia/Seoul': 'KR',
      'Asia/Shanghai': 'CN', 'Asia/Hong_Kong': 'HK', 'Asia/Singapore': 'SG', 'Asia/Taipei': 'TW',
      'Asia/Bangkok': 'TH', 'Asia/Jakarta': 'ID', 'Asia/Makassar': 'ID', 'Asia/Kolkata': 'IN', 'Asia/Calcutta': 'IN',
      'Asia/Kuala_Lumpur': 'MY', 'Asia/Manila': 'PH', 'Asia/Ho_Chi_Minh': 'VN', 'Asia/Saigon': 'VN',
      'Asia/Dubai': 'AE', 'Asia/Jerusalem': 'IL', 'America/Sao_Paulo': 'BR', 'America/Mexico_City': 'MX',
      'America/Toronto': 'US', 'America/Vancouver': 'US', 'Africa/Johannesburg': 'ZA',
    };
    if (map[tz]) return map[tz];
    if (tz.startsWith('America/')) return 'US';
  } catch {}
  return DEFAULT_COUNTRY;
}

const country = code => COUNTRIES.find(c => c.code === code) || COUNTRIES[0];

// The number without its country code: digits only, with no leading 0 (trunk prefix).
export function nationalDigits(number) {
  return String(number || '').replace(/\D/g, '').replace(/^0+/, '');
}

// A phone number is valid when it has the usual number of digits for that country.
export function validPhone(code, number) {
  const digits = nationalDigits(number);
  const [min, max] = country(code).digits;
  return digits.length >= min && digits.length <= max;
}

// "+61 412 345 678" from the country and what the client typed ("0412 345 678").
export function fullPhone(code, number) {
  const digits = nationalDigits(number);
  if (!digits) return '';
  const groups = digits.length > 6 ? [digits.slice(0, 3), digits.slice(3, 6), digits.slice(6)] : [digits];
  return `${country(code).dial} ${groups.join(' ')}`;
}

// Splits a saved phone back into country and number. Without a + it's taken as a local
// number in the default country.
export function splitPhone(value, fallback = DEFAULT_COUNTRY) {
  const raw = String(value || '').trim();
  if (!raw.startsWith('+')) return { code: fallback, number: raw };
  const compact = raw.replace(/[^\d+]/g, '');
  // Longest dial code first, so +852 isn't read as +85…
  const match = [...COUNTRIES].sort((a, b) => b.dial.length - a.dial.length).find(c => compact.startsWith(c.dial));
  if (!match) return { code: fallback, number: raw };
  return { code: match.code, number: compact.slice(match.dial.length) };
}

// The shared rule (lib/email.mjs), so every website form agrees with the backend.
export { validEmail } from './email.mjs';

// "Jane Smith" → first "Jane", last "Smith"; everything after the first word is the last name.
export function splitName(full) {
  const words = String(full || '').trim().split(/\s+/).filter(Boolean);
  return { first: words[0] || '', last: words.slice(1).join(' ') };
}

export function joinName(first, last) {
  return `${String(first || '').trim()} ${String(last || '').trim()}`.trim();
}
