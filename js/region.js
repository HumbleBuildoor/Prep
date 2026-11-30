// Prep: dates and numbers the way the phone's own region writes them, in English. No country is assumed.

/** The region of a language tag: 'MY' for 'ms-MY', 'US' for 'en'. '' when it cannot be told. */
export function regionOf(lang) {
  try { return new Intl.Locale(lang || 'en').maximize().region || ''; } catch (e) { return ''; }
}

/**
 * The locale the app writes dates and numbers in: English for the phone's region when the phone knows one ('en-MY'),
 * else world English ('en-001': the day before the month), not the United States' order.
 */
export function localeOf(lang) {
  const region = regionOf(lang), want = region ? 'en-' + region : '';
  try { if (want && new Intl.DateTimeFormat(want).resolvedOptions().locale === want) return want; } catch (e) { /* world English below */ }
  return 'en-001';
}

/** How the phone's own language and region order a date, for reading the dates printed on packs: 'day/month/year'. '' when it cannot be told. */
export function dateOrder(lang) {
  try {
    return new Intl.DateTimeFormat(lang || 'en').formatToParts(new Date(2000, 10, 22)).filter(p => ['day', 'month', 'year'].includes(p.type)).map(p => p.type).join('/');
  } catch (e) { return ''; }
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', seen = new Map();
const zonesOf = code => { try { const l = new Intl.Locale('und-' + code); return (l.getTimeZones ? l.getTimeZones() : l.timeZones) || []; } catch (e) { return []; } };

/**
 * The country the phone's clock is set to: 'MY' for Asia/Kuala_Lumpur. '' when it cannot be told (a clock set to UTC, or a
 * phone that cannot say which zones a country has). The phone itself knows the zones of each country, so no table is kept here.
 * first: the regions to try before the rest, to save the search.
 */
export function zoneRegion(tz, first = []) {
  let zone = tz;
  try { zone = zone || new Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return ''; }
  if (!zone || !zone.includes('/') || zone.startsWith('Etc/')) return '';
  if (seen.has(zone)) return seen.get(zone);
  let canon = zone;
  try { canon = new Intl.DateTimeFormat('en', { timeZone: zone }).resolvedOptions().timeZone || zone; } catch (e) { /* the name as given */ }
  const hit = code => { const z = zonesOf(code); return z.includes(zone) || z.includes(canon); };
  // a code no longer in use (East Germany, say) comes back as the country it became
  const done = code => { let r = code; try { r = new Intl.Locale('und-' + code).maximize().region || code; } catch (e) { /* as found */ } seen.set(zone, r); return r; };
  for (const code of first) if (code && hit(code)) return done(code);
  for (const a of LETTERS) for (const b of LETTERS) if (hit(a + b)) return done(a + b);
  seen.set(zone, '');
  return '';
}

/**
 * How a date is usually written where the household is, for a pack that does not make its own order clear:
 * { order: 'day/month/year', region, from }. The country comes from the phone's clock, which says where the phone is; a phone's
 * language often does not (English, United States is a common setting everywhere). from is 'clock', 'language' or ''.
 */
export function packDates(lang, tz) {
  const region = zoneRegion(tz, [regionOf(lang)]);
  if (region) {
    try { const m = new Intl.Locale('und-' + region).maximize(), order = dateOrder(m.language + '-' + m.region); if (order) return { order, region, from: 'clock' }; } catch (e) { /* the language below */ }
  }
  const order = dateOrder(lang);
  return { order, region: regionOf(lang), from: order ? 'language' : '' };
}
