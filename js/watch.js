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
    wind: g ? { v: g.gust, day: g.day, level: 'ok' } : null,
    air: aq ? { v: num(now.aqi), word: aq[1], level: aq[2] } : null,
  };
  out.level = ['heat', 'rain', 'wind', 'air'].reduce((b, k) => (out[k] && RANK[out[k].level] > RANK[b] ? out[k].level : b), 'ok');
  return out;
}

const DAY = 86400000, dayDiff = (a, b) => Math.round((Date.parse(a + 'T00:00:00Z') - Date.parse(b + 'T00:00:00Z')) / DAY);
/** The rings of the radar: 0 is today (or a supply that lasts under a day), 1 tomorrow, 2 the day after. */
export const RINGS = 3;
/**
 * Where each thing sits on the radar: its bearing in degrees, clockwise from the right. What comes from outside is on the right
 * and the household's own supplies on the left, each in the order it has elsewhere on the screen.
 */
export const BEARING = { heat: 80, rain: 62, air: 44, water: 136, food: 118, power: 100 };

/**
 * What the radar on Home shows. today: 'YYYY-MM-DD'. stops: [{ id, days }], how long water, food and power last if everything stopped.
 * Returns { state, level, blips, top, span }:
 *   state  'off' there is no reading · 'old' the reading no longer covers today · 'on'
 *   level  the worst of what the forecast shows from today on: ok, watch or warn. null unless the state is 'on': with no reading
 *          the radar must not say that nothing is coming.
 *   blips  [{ kind, own, level, ring }]: what comes from outside (heat, rain, air) at watch or warning, by the day it comes, and
 *          the household's own supplies (own: true) that last under 3 days, by the days they last. A supply is never part of level.
 *   top    the worst of what comes from outside, the soonest first, or null
 *   span   how many days the reading still covers, today included
 */
export function radar(now, hotC, today, stops) {
  const days = ((now && now.days) || []).filter(d => d && d.day && d.day >= today);
  const state = !now ? 'off' : days.length ? 'on' : 'old', blips = [];
  let level = null, top = null;
  if (state === 'on') {
    // The air reading is the worst hour ahead. One kept from before its day was recorded is taken as the first day covered; one whose day has passed is dropped.
    const airDay = now.aqiDay ? (now.aqiDay >= today ? now.aqiDay : null) : days[0].day;
    const w = summary({ ...now, days, aqi: airDay ? now.aqi : null }, hotC);
    level = w.level;
    for (const kind of ['heat', 'rain', 'air']) {
      const x = w[kind];
      if (!x || x.level === 'ok') continue;
      const day = kind === 'air' ? airDay : x.day;
      blips.push({ kind, own: false, level: x.level, ring: Math.max(0, Math.min(RINGS - 1, dayDiff(day, today))), day, word: kind === 'heat' ? 'Heat' : x.word, over: kind === 'heat' ? x.over : null });
    }
    top = blips.slice().sort((a, b) => RANK[b.level] - RANK[a.level] || a.ring - b.ring)[0] || null;
  }
  for (const s of stops || []) {
    const d = num(s && s.days);
    if (d === null || d >= RINGS || BEARING[s.id] === undefined) continue;
    blips.push({ kind: s.id, own: true, level: d < 1 ? 'warn' : 'watch', ring: Math.max(0, Math.floor(d)), days: d });
  }
  return { state, level, blips, top, span: days.length };
}
