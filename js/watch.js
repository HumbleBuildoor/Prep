// What is coming in the next days where the household is: a forecast read into a few levels. Pure, so it can be unit-tested.
// Nothing here is an official warning. The rain and storm words are the forecast's own weather codes (WMO). The air categories are
// the United States AQI scale as the weather service gives it. Heat is measured against the household's own usual hot day, so a
// place that is always hot is not always on alert.

const num = v => { if (v === null || v === undefined || v === '') return null; const n = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(n) ? n : null; };
const RANK = { ok: 0, watch: 1, warn: 2 };

/** Weather codes worth a look: [words, level]. */
export const SEVERE = {
  65: ['Heavy rain', 'watch'], 67: ['Heavy freezing rain', 'watch'], 75: ['Heavy snow', 'watch'], 82: ['Violent rain showers', 'warn'], 86: ['Heavy snow showers', 'watch'],
  95: ['Thunderstorm', 'watch'], 96: ['Thunderstorm with hail', 'watch'], 97: ['Heavy thunderstorm', 'warn'], 99: ['Thunderstorm with heavy hail', 'warn'],
};
/** The United States AQI: [up to, category, level]. */
export const AQI = [[50, 'Good', 'ok'], [100, 'Moderate', 'ok'], [150, 'Unhealthy for sensitive groups', 'watch'], [200, 'Unhealthy', 'warn'], [300, 'Very unhealthy', 'warn'], [Infinity, 'Hazardous', 'warn']];
export const aqiOf = v => AQI.find(r => v <= r[0]);
/** Degrees over the household's usual hot day that are worth watching, and worth a warning. The app's own lines. */
export const HEAT_WATCH = 3, HEAT_WARN = 5;
/** Gusts, in km/h, worth watching and worth a warning: the lines the United States weather service uses for a wind advisory (46 mph) and a high wind warning (58 mph). */
export const WIND_WATCH = 74, WIND_WARN = 93;

/**
 * now: { days: [{ day, code, hi, feels, rain, gust }], aqi }. hotC: the high of the household's usual hot day, when it is known.
 * Returns { heat, rain, wind, air, level }: each the worst of the days ahead, with its level (ok, watch, warn); level is the worst of all.
 */
export function summary(now, hotC) {
  const days = (now && now.days) || [];
  const top = key => days.reduce((b, d) => (num(d[key]) !== null && (!b || d[key] > b[key]) ? d : b), null);
  const f = top('feels') || top('hi'), air = top('hi'), r = top('rain'), g = top('gust');
  const over = air && num(hotC) !== null ? air.hi - num(hotC) : null;
  const sev = days.map(d => ({ d, s: SEVERE[d.code] })).filter(x => x.s).sort((a, b) => RANK[b.s[1]] - RANK[a.s[1]])[0] || null;
  const aq = num(now && now.aqi) !== null ? aqiOf(num(now.aqi)) : null;
  const out = {
    heat: f ? { v: num(f.feels) ?? f.hi, day: f.day, air: air ? air.hi : null, over, level: over === null ? 'ok' : over >= HEAT_WARN ? 'warn' : over >= HEAT_WATCH ? 'watch' : 'ok' } : null,
    rain: r || sev ? { v: r ? r.rain : 0, day: (sev ? sev.d : r).day, word: sev ? sev.s[0] : '', level: sev ? sev.s[1] : 'ok' } : null,
    wind: g ? { v: g.gust, day: g.day, level: g.gust >= WIND_WARN ? 'warn' : g.gust >= WIND_WATCH ? 'watch' : 'ok' } : null,
    air: aq ? { v: num(now.aqi), word: aq[1], level: aq[2] } : null,
  };
  out.level = ['heat', 'rain', 'wind', 'air'].reduce((b, k) => (out[k] && RANK[out[k].level] > RANK[b] ? out[k].level : b), 'ok');
  return out;
}

const DAY = 86400000, dayDiff = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / DAY);

/**
 * What the forecast shows from today on, for the command centre on Home. today: 'YYYY-MM-DD'.
 * Returns { state, level, w, found, top, span }:
 *   state  'off' there is no reading · 'old' the reading no longer covers today · 'on'
 *   level  the worst of what the forecast shows from today on: ok, watch or warn. null unless the state is 'on': with no reading
 *          the app must not say that nothing is coming.
 *   w      the summary of the days still covered (heat, rain, wind, air), or null
 *   found  [{ kind, level, ahead, day, word, over }]: what stands at watch or warning. ahead is the days until it: 0 is today.
 *   top    the worst of those, the soonest first, or null
 *   span   how many days the reading still covers, today included
 */
export function radar(now, hotC, today) {
  const days = ((now && now.days) || []).filter(d => d && d.day && d.day >= today);
  const state = !now ? 'off' : days.length ? 'on' : 'old', found = [];
  let level = null, top = null, w = null;
  if (state === 'on') {
    // The air reading is the worst hour ahead. One kept from before its day was recorded is taken as the first day covered; one whose day has passed is dropped.
    const airDay = now.aqiDay ? (now.aqiDay >= today ? now.aqiDay : null) : days[0].day;
    w = summary({ ...now, days, aqi: airDay ? now.aqi : null }, hotC);
    level = w.level;
    for (const kind of ['heat', 'rain', 'wind', 'air']) {
      const x = w[kind];
      if (!x || x.level === 'ok') continue;
      const day = kind === 'air' ? airDay : x.day;
      found.push({ kind, level: x.level, ahead: Math.max(0, dayDiff(day, today)), day, word: kind === 'heat' ? 'Heat' : kind === 'wind' ? 'Wind' : x.word, over: kind === 'heat' ? x.over : null, v: x.v });
    }
    top = found.slice().sort((a, b) => RANK[b.level] - RANK[a.level] || a.ahead - b.ahead)[0] || null;
  }
  return { state, level, w, found, top, span: days.length };
}

// ---------- earthquakes and solar storms ----------
// No position is sent for these. The app downloads the world's list of recent earthquakes and the solar forecast whole,
// and works out on the phone what they mean where it is.

/** Kilometres between two points on the globe, along the surface. */
export function distanceKm(lat1, lon1, lat2, lon2) {
  const P = Math.PI / 180, a = Math.sin((lat2 - lat1) * P / 2) ** 2 + Math.cos(lat1 * P) * Math.cos(lat2 * P) * Math.sin((lon2 - lon1) * P / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(a)));
}
/**
 * The shaking to expect at a distance from an earthquake, on the Modified Mercalli scale, from its magnitude and the distance to
 * its focus in km: the hypocentral-distance equation of Allen, Wald and Worden (2012), J. Seismology 16, 409-433, with the
 * coefficients as the Global Earthquake Model's software (OpenQuake) carries them. It gives the middle of a wide spread: about one
 * level either way. It knows nothing of the ground under the household or of the height of its building.
 */
export function mmiAt(mag, hypoKm) {
  const r = Math.max(1, hypoKm), rm = -0.209 + 2.042 * Math.exp(mag - 5);
  return 2.085 + 1.428 * mag - 1.402 * Math.log(Math.sqrt(r * r + rm * rm)) + (r > 50 ? 0.078 * Math.log(r / 50) : 0);
}
/** What the equation was built from: earthquakes of magnitude 5.0 to 7.9, within 300 km. Outside that it is stretched, and the app says so. */
export const MMI_FIT = { minMag: 5, maxMag: 7.9, maxKm: 300 };
/** The words for a shaking intensity, as on a shaking map: [under, word]. */
export const MMI_WORDS = [[2, 'not felt'], [4, 'weak'], [5, 'light'], [6, 'moderate'], [7, 'strong'], [8, 'very strong'], [9, 'severe'], [10, 'violent'], [Infinity, 'extreme']];
export const mmiWord = v => MMI_WORDS.find(r => v < r[0])[1];
/**
 * Shaking worth a look (IV, light: felt indoors by many) and shaking that cannot wait (VI, strong: felt by all, slight damage).
 * Earthquakes are looked at for 3 days. "Nothing reached you" is only as good as the list is fresh: after 6 hours it is not said.
 */
export const MMI_WATCH = 4, MMI_WARN = 6, QUAKE_HOURS = 72, QUAKE_OLD_HOURS = 6;

/** The world's list of earthquakes (USGS GeoJSON) as the app keeps it: the ones of the last 3 days. */
export function parseQuakes(geo, nowMs) {
  const out = [];
  for (const f of (geo && Array.isArray(geo.features) ? geo.features : [])) {
    const p = f && f.properties, c = f && f.geometry && f.geometry.coordinates, mag = num(p && p.mag), time = num(p && p.time);
    if (mag === null || time === null || !Array.isArray(c) || num(c[0]) === null || num(c[1]) === null) continue;
    if (nowMs - time > QUAKE_HOURS * 3600e3 || time > nowMs + 3600e3) continue;
    out.push({ id: String(f.id || time), mag, lon: Number(c[0]), lat: Number(c[1]), depth: Math.max(0, num(c[2]) || 0), time, place: String(p.place || '').slice(0, 80), tsunami: p.tsunami === 1 });
  }
  return out;
}
/**
 * The earthquake of the last 3 days that shook hardest where the household is: { state, level, top, n, at }.
 * state: 'off' no list · 'noloc' the position is not known · 'old' nothing was found, and the list is too old to say so · 'on'.
 * top: { mag, km, depth, time, place, mmi, tsunami, rough } or null when nothing reached the household at all. rough: the
 * earthquake is outside what the equation was built from. What was found stays true however old the list is.
 */
export function shake(sky, lat, lon, nowMs) {
  const list = sky && Array.isArray(sky.quakes) && sky.quakesAt ? sky.quakes : null, none = state => ({ state, level: 'off', top: null, n: 0 });
  if (!list) return none('off');
  if (num(lat) === null || num(lon) === null) return none('noloc');
  let top = null, n = 0;
  for (const q of list) {
    if (!q || nowMs - q.time > QUAKE_HOURS * 3600e3) continue;
    const km = distanceKm(lat, lon, q.lat, q.lon), hypo = Math.sqrt(km * km + q.depth * q.depth), mmi = mmiAt(q.mag, hypo);
    n++;
    if (!top || mmi > top.mmi) top = { mag: q.mag, km, depth: q.depth, time: q.time, place: q.place, mmi, tsunami: !!q.tsunami, rough: q.mag < MMI_FIT.minMag || q.mag > MMI_FIT.maxMag || hypo > MMI_FIT.maxKm };
  }
  const felt = top && top.mmi >= 2 ? top : null, level = felt && felt.mmi >= MMI_WARN ? 'warn' : felt && felt.mmi >= MMI_WATCH ? 'watch' : 'ok';
  if (level === 'ok' && nowMs - Date.parse(sky.quakesAt) > QUAKE_OLD_HOURS * 3600e3) return none('old');
  return { state: 'on', level, top: felt, n, at: sky.quakesAt };
}

/** The storm level NOAA gives a planetary K index: 0 for none, 1 (minor) to 5 (extreme). 9- still counts as 4. */
export const gOf = kp => (kp >= 8.99 ? 5 : kp >= 7.66 ? 4 : kp >= 6.66 ? 3 : kp >= 5.66 ? 2 : kp >= 4.66 ? 1 : 0);
export const G_WORDS = ['', 'minor', 'moderate', 'strong', 'severe', 'extreme'];
/**
 * A solar storm worth a look (G4, severe: grid operators can lose key equipment, satellite navigation degrades for hours) and one
 * that cannot wait (G5, extreme: some grids may collapse). The forecast is issued twice a day: after a day without a new one, "quiet" is not said.
 */
export const G_WATCH = 4, G_WARN = 5, KP_OLD_HOURS = 24;
/** NOAA's forecast of the planetary K index, in either of the two forms it has been published in: [{ t: ms, kp }]. */
export function parseKp(json) {
  const rows = Array.isArray(json) ? json : [], head = Array.isArray(rows[0]) ? rows[0].map(x => String(x).toLowerCase()) : null, out = [];
  for (const r of head ? rows.slice(1) : rows) {
    const o = head ? (Array.isArray(r) ? Object.fromEntries(head.map((k, i) => [k, r[i]])) : null) : r && typeof r === 'object' && !Array.isArray(r) ? Object.fromEntries(Object.entries(r).map(([k, v]) => [k.toLowerCase(), v])) : null;
    if (!o) continue;
    const tag = String(o.time_tag || o.time || ''), kp = num(o.kp !== undefined ? o.kp : o.kp_index), t = Date.parse(/[zZ]$|[+-]\d\d:?\d\d$/.test(tag) ? tag : tag.replace(' ', 'T') + 'Z');
    if (kp !== null && kp >= 0 && kp <= 9 && Number.isFinite(t)) out.push({ t, kp });
  }
  return out.sort((a, b) => a.t - b.t);
}
/**
 * The strongest solar storm forecast for the next 3 days, or under way: { state, level, kp, g, t, at }.
 * state: 'off' no forecast · 'old' it no longer reaches now, or it is quiet and over a day old · 'on'.
 */
export function storm(sky, nowMs) {
  const rows = sky && Array.isArray(sky.kp) && sky.kpAt ? sky.kp : null;
  if (!rows || !rows.length) return { state: 'off', level: 'off' };
  const ahead = rows.filter(r => r && r.t > nowMs - 3 * 3600e3 && r.t <= nowMs + 72 * 3600e3);      // each figure covers 3 hours
  if (!ahead.length) return { state: 'old', level: 'off' };
  const top = ahead.reduce((b, r) => (r.kp > b.kp ? r : b)), g = gOf(top.kp), level = g >= G_WARN ? 'warn' : g >= G_WATCH ? 'watch' : 'ok';
  if (level === 'ok' && nowMs - Date.parse(sky.kpAt) > KP_OLD_HOURS * 3600e3) return { state: 'old', level: 'off' };
  return { state: 'on', level, kp: top.kp, g, t: top.t, at: sky.kpAt };
}
