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
