// What this household needs a day, worked out from who is in it and where it lives.
// Pure, like calc.js, so it can be unit-tested in Node. Nothing here is a rule: each figure is an estimate from a published
// equation for these bodies in this climate. The app shows the working beside it and keeps the standard figure as a reference.
//
//   Energy   resting burn from weight, age and sex (Henry 2005, the Oxford equations), times an activity level
//            (FAO/WHO/UNU: 1.27 to get by for a few days, 1.53 for a light day at home, 2.0 for a day on foot with a load).
//   Protein  0.83 g for each kg of body weight (WHO/FAO/UNU 2007, EFSA 2012): enough for 97.5% of healthy adults.
//   Water    the body's daily water turnover from weight, age, sex, activity, air temperature and humidity
//            (Yamada et al., Science 2022). About 85% of it is drunk or eaten. Never under EFSA's adequate intake.
//   Pets     resting need 70 × kg^0.75 kcal times a life-stage factor (MSD Veterinary Manual); water 60 ml a kg (FEDIAF).

import { DEFAULT_SETTINGS } from './defaults.js';

const num = v => { if (v === null || v === undefined || v === '') return null; const n = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(n) ? n : null; };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const FIT_V = 1;
/** The settings a fit can set. Each is a figure per adult a day, except petWaterEach: per pet a day. */
export const KEYS = ['kcalSurvival', 'kcalStandard', 'kcalActive', 'proteinPerDay', 'drinkL', 'drinkHotL', 'drinkMoveL', 'petWaterEach'];

// Activity, as a multiple of the resting burn.
//   1.27  FAO/WHO/UNU 1985's survival requirement: eight hours in bed and minimal movement awake. Not for long.
//   1.53  FAO/WHO/UNU 2001's worked example of a sedentary or light-activity day.
//   2.0   the bottom of its vigorous range: about six hours a day on foot with a load.
export const PAL = { bare: 1.27, home: 1.53, move: 2.0 };

// Henry 2005, resting burn (BMR) in kcal a day from weight alone: [for ages under, kcal per kg, constant].
// Adding height did not improve the prediction, so height is not asked for.
const HENRY = {
  m: [[30, 16.0, 545], [60, 14.2, 593], [Infinity, 13.5, 514]],
  f: [[30, 13.1, 558], [60, 9.74, 694], [Infinity, 10.1, 569]],
};
export function bmr(sex, age, kg) { const r = HENRY[sex].find(x => age < x[0]); return r[1] * kg + r[2]; }

/** Water turnover in ml a day (Yamada et al. 2022, equation 1), for a non-athlete in a high-HDI country. altM: metres above the sea. */
export function turnover(sex, age, kg, pal, tempC, rh, altM = 0) {
  return 1076 * pal + 14.34 * kg + (sex === 'm' ? 374.9 : 0) + 5.823 * rh + 0.4726 * altM - 0.3529 * age * age + 24.78 * age + 1.865 * tempC * tempC - 19.66 * tempC - 713.1;
}
/** The share of turnover that is drunk or eaten. The body makes about 10% itself and takes in about 5% through skin and lungs. */
export const INTAKE = 0.85;
/** EFSA's adequate intake of water from drink and food, L a day, in a mild climate: the least the app plans for anyone. */
export const AI = { m: 2.5, f: 2.0 };
/** What a pregnancy (EFSA's third-trimester figures, the highest) or breastfeeding (its first six months) adds a day. */
export const STATES = { preg: { kcal: 500, protein: 28, waterL: 0.3 }, nurse: { kcal: 500, protein: 19, waterL: 0.7 } };

/** Climates to pick from. The figures are typical ones, and each can be changed. */
export const CLIMATES = [
  { id: 'tropic', name: 'Hot and humid', hotC: 32, rh: 80 },
  { id: 'dry', name: 'Hot and dry', hotC: 38, rh: 25 },
  { id: 'mild', name: 'Mild', hotC: 25, rh: 60 },
  { id: 'cold', name: 'Cold', hotC: 15, rh: 70 },
];

/**
 * The air a climate is counted at: { hot, mean, rh, alt }. hot is the high of a hot day, used when the power is off or on the
 * move, because there is no cooling. mean is the day's average, used when the power is on: the equation was fitted to outdoor
 * means. A climate read from weather records brings its own mean (meanC) and altitude (altM). For one picked by hand the gap
 * between high and mean is an estimate: about 4°C where the air is humid, 6 in between, 7.5 where it is dry; and altitude is 0.
 */
export function climateOf(s) {
  const c = s && s.climate, hot = num(c && c.hotC), rh = num(c && c.rh);
  if (hot === null || rh === null) return null;
  const h = clamp(hot, -20, 50), r = clamp(rh, 5, 100), own = num(c.meanC);
  return { id: c.id || '', hot: h, mean: own !== null ? Math.min(h, clamp(own, -30, 50)) : h - (r >= 70 ? 4 : r >= 40 ? 6 : 7.5), rh: r, alt: clamp(num(c.altM) ?? 0, 0, 5000) };
}

/**
 * A climate from daily weather records: the month that is hottest by day, averaged over the years given.
 * d: { time: ['yyyy-mm-dd'], tmax: [], tmean?: [], tmin?: [], rh?: [] }.
 * Returns { month, hotC, meanC, rh } (meanC and rh are null when the records do not hold them), or null with too few days.
 */
export function climateFrom(d) {
  const m = Array.from({ length: 12 }, () => ({ n: 0, max: 0, nm: 0, mean: 0, nr: 0, rh: 0 }));
  ((d && d.time) || []).forEach((day, i) => {
    const k = Number(String(day).slice(5, 7)) - 1, hi = num(d.tmax && d.tmax[i]);
    if (!(k >= 0 && k < 12) || hi === null) return;
    const lo = num(d.tmin && d.tmin[i]), avg = num(d.tmean && d.tmean[i]) ?? (lo !== null ? (hi + lo) / 2 : null), rh = num(d.rh && d.rh[i]);
    m[k].n++; m[k].max += hi;
    if (avg !== null) { m[k].nm++; m[k].mean += avg; }
    if (rh !== null) { m[k].nr++; m[k].rh += rh; }
  });
  let best = -1;
  m.forEach((x, k) => { if (x.n >= 20 && (best < 0 || x.max / x.n > m[best].max / m[best].n)) best = k; });
  if (best < 0) return null;
  const x = m[best], r1 = v => Math.round(v * 10) / 10;
  return { month: best + 1, hotC: r1(x.max / x.n), meanC: x.nm ? r1(x.mean / x.nm) : null, rh: x.nr ? Math.round(x.rh / x.nr) : null };
}

/** Whether enough is known about an adult to fit figures to them. Under 18 the equations do not apply, so the standard figure stays. */
export const personOk = p => !!p && (p.sex === 'm' || p.sex === 'f') && num(p.age) !== null && num(p.age) >= 18 && num(p.age) <= 110
  && num(p.kg) !== null && num(p.kg) >= 30 && num(p.kg) <= 300;

/**
 * One adult a day: { bmr, kcal: { bare, home, move }, protein, water, turn }. water and turn are null until the climate is known;
 * else water is litres to plan { on, off, move } (power on, power off, on the move) and turn the turnover behind each, in ml.
 * Returns null when not enough is known about the person.
 */
export function person(p, c) {
  if (!personOk(p)) return null;
  const age = num(p.age), kg = num(p.kg), x = (p.sex === 'f' && STATES[p.state]) || null, more = x ? x.kcal : 0;
  const b = bmr(p.sex, age, kg);
  const out = { bmr: b, kcal: { bare: b * PAL.bare + more, home: b * PAL.home + more, move: b * PAL.move + more }, protein: 0.83 * kg + (x ? x.protein : 0), water: null, turn: null };
  if (c) {
    const floor = AI[p.sex] + (x ? x.waterL : 0), t = (pal, temp) => turnover(p.sex, age, kg, pal, temp, c.rh, c.alt);
    const turn = { on: t(PAL.home, c.mean), off: t(PAL.home, c.hot), move: t(PAL.move, c.hot) };
    const L = ml => Math.max(floor, ml * INTAKE / 1000 + (x ? x.waterL : 0));
    const on = L(turn.on), off = Math.max(on, L(turn.off));
    out.turn = turn; out.water = { on, off, move: Math.max(off, L(turn.move)) };
  }
  return out;
}

// A pet's energy as a multiple of its resting need. Adults are counted as neutered house pets.
const PET_F = { dog: { adult: 1.6, grow: 2, young: 3 }, cat: { adult: 1.2, grow: 2.5 } };
export const PET_STAGES = { dog: [['adult', 'Adult'], ['grow', 'Growing'], ['young', 'Under 4 months']], cat: [['adult', 'Adult'], ['grow', 'Kitten']] };
/** Litres of water for each kg of pet a day: the top of FEDIAF's 50 to 60 ml. Half again in a hot climate, which is an estimate. */
export const PET_ML_KG = 60, PET_HOT = 1.5, PET_HOT_FROM = 30;

/** One pet a day: { rer, factor, kcal, waterL, hot }, or null when its weight is not known. */
export function pet(kind, p, c) {
  const kg = num(p && p.kg);
  if (!PET_F[kind] || kg === null || kg < 0.3 || kg > 120) return null;
  const rer = 70 * Math.pow(kg, 0.75), factor = PET_F[kind][p.stage] || PET_F[kind].adult, hot = !!c && c.hot >= PET_HOT_FROM;
  return { rer, factor, kcal: rer * factor, waterL: PET_ML_KG / 1000 * kg * (hot ? PET_HOT : 1), hot };
}

const r10 = v => Math.round(v / 10) * 10, r01 = v => Math.round(v * 10) / 10, r005 = v => Math.round(v * 20) / 20;

/**
 * The household's figures, fitted as far as it has said who it is.
 * s: settings with adults, dogs, cats, people: [{ sex, age, kg, state }], petsBy: { dog: [{ kg, stage }], cat: [...] }, climate: { id, hotC, rh }.
 * Returns { v, climate, adults: [person or null], pets: [{ kind, i, fit }], figs, fitted, of, petsFitted, petsOf, ask, said, full }.
 * ask is how many things there are to say (the climate, each adult, each pet) and said how many have been.
 * figs holds only the figures that could be fitted, per adult a day. An adult the app knows nothing about counts at the
 * standard figure, so a half-filled household still gets a figure. Children keep their share of the adult figure.
 */
export function fit(s) {
  s = s || {};
  const D = DEFAULT_SETTINGS, c = climateOf(s), n = Math.max(0, Math.round(num(s.adults) || 0)), list = Array.isArray(s.people) ? s.people : [];
  const adults = [];
  for (let i = 0; i < n; i++) adults.push(person(list[i], c));
  const got = adults.filter(Boolean), figs = {};
  const mean = (pick, def) => adults.reduce((x, a) => x + (a ? pick(a) : def), 0) / n;
  if (got.length) {
    figs.kcalSurvival = r10(mean(a => a.kcal.bare, D.kcalSurvival));
    figs.kcalStandard = r10(mean(a => a.kcal.home, D.kcalStandard));
    figs.kcalActive = r10(mean(a => a.kcal.move, D.kcalActive));
    figs.proteinPerDay = Math.round(mean(a => a.protein, D.proteinPerDay));
    if (c) {
      figs.drinkL = r01(mean(a => a.water.on, D.drinkL));
      figs.drinkHotL = r01(mean(a => a.water.off, D.drinkHotL));
      figs.drinkMoveL = r01(mean(a => a.water.move, D.drinkHotL));
    }
  }
  const by = s.petsBy || {}, pets = [];
  for (const [kind, count] of [['dog', s.dogs], ['cat', s.cats]]) {
    for (let i = 0; i < Math.max(0, Math.round(num(count) || 0)); i++) pets.push({ kind, i, fit: pet(kind, (by[kind] || [])[i], c) });
  }
  const pg = pets.filter(p => p.fit);
  if (pg.length) figs.petWaterEach = r005(pets.reduce((x, p) => x + (p.fit ? p.fit.waterL : D.petWaterEach), 0) / pets.length);
  // An adult said to be under 18 has answered, and keeps the standard figure: the equations are for adults.
  const minors = adults.filter((a, i) => !a && num((list[i] || {}).age) !== null && num(list[i].age) >= 10 && num(list[i].age) < 18).length;
  const ask = 1 + n + pets.length, said = (c ? 1 : 0) + got.length + minors + pg.length;
  return { v: FIT_V, climate: c, adults, pets, figs, fitted: got.length, of: n, petsFitted: pg.length, petsOf: pets.length,
    ask, said, full: n > 0 && said === ask };
}
