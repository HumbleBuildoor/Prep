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
