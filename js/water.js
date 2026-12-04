// Water: how long drinking and washing water last in one scenario.
// Pure, like calc.js, so it can be unit-tested in Node.
//
// Kinds of water item (the item's type):
//   drinking   sealed bottles                      drinking
//   filled     clean containers filled from a tap  drinking; replaced every 6 months
//   washing    buckets, a filled bath, unknown     washing only, or drinking once treated
//   treatment  a filter, tablets, a purifier, a UV pen   makes washing or source water safe, by the rule below
//
// Making water safe. No one cheap method covers everything (US CDC, water treatment when hiking, camping or travelling;
// CDC Yellow Book for ultraviolet light):
//   boiling                                        bacteria, viruses and parasites
//   a filter                                       bacteria and parasites, not viruses
//   tablets, drops or plain bleach                 bacteria and viruses, not the parasite Cryptosporidium
//   a purifier tested for all three, a UV pen      all three (a UV pen in clear water only)
//   reverse osmosis                                all three, and salt and some chemicals (US CDC, choosing home water filters)
// So water that is not known to be safe counts as drinkable only when it is boiled, put through a purifier or under a UV pen,
// or filtered and then disinfected. A litre made safe by a filter and tablets takes a litre of each. A filter on its own, or
// tablets on their own, count for nothing. Only reverse osmosis takes out salt and some chemicals, and it counts only when it
// runs with no mains and no tap pressure: a unit under the sink stops when the taps do.
//
// Chlorine goes off. Tablets and drops stop counting at the date on the pack. Plain bleach carries no such date and loses its
// strength from the day it is made, so it is counted for a year from the day it was logged, unless a date was given for it.
//
// Order of use.  Drinking: the tap if it is safe, then water you filled (it keeps for months, not years), then sealed
// bottles down to the reserve, then treated water.  Washing: the tap even if unsafe, then a pool or river (what can be
// replaced comes before what is stored), then washing stock, then drinking water the rest of the scenario does not need.

const num = v => { if (v === null || v === undefined || v === '') return null; const n = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(n) ? n : null; };

export const POSTURES = [['bare', 'Bare minimum'], ['basic', 'Normal'], ['comfort', 'Comfortable']];

/**
 * The kinds of treatment: [id, name, what it covers, what it needs to count]. A purifier is a piece tested for bacteria, viruses and
 * parasites: NSF P231 or P248, the EPA guide standard, or two or three stars in the WHO's scheme. Saying a piece is one is saying it
 * carries that claim.
 */
export const TREAT_KINDS = [
  ['filter', 'Filter', 'Stops bacteria and parasites, not viruses.', 'Counted as safe with tablets or drops used after it.'],
  ['tablets', 'Tablets, drops or bleach', 'Kills bacteria and viruses, not the tough parasite Cryptosporidium.', 'Counted as safe with a filter used before it.'],
  ['purifier', 'Purifier, tested for viruses too', 'Covers bacteria, viruses and parasites.', 'Counts on its own. Only if it is tested for all three: NSF P231 or P248, the EPA guide standard, or 2 or 3 stars from the WHO.'],
  ['uv', 'UV pen', 'Covers bacteria, viruses and parasites, in clear water.', 'Counts on its own. Strain cloudy water through cloth first, and keep its batteries charged.'],
  ['ro', 'Reverse osmosis unit', 'Takes out bacteria, viruses and parasites, and salt and some chemicals too.', 'Counts on its own only when it runs with no mains and no tap pressure: by hand or on its own battery. One under the sink works only while the taps run.'],
];
/**
 * The chemical in tablets, drops or bleach: [id, name, what it covers]. They are not equal (US CDC, a guide to drinking water
 * treatment for backcountry and travel use): chlorine and iodine kill bacteria and viruses, are weak on Giardia and do not kill
 * Cryptosporidium; chlorine dioxide also kills Giardia, and Cryptosporidium in part after hours of contact. Any of them counts
 * with a filter before it, as the filter takes out the parasites. The chemical is kept so the app can say what a pack covers.
 */
export const CHEMS = [
  ['clo2', 'Chlorine dioxide', 'Kills bacteria, viruses and Giardia. Cryptosporidium only in part, and after hours: keep to the wait on the pack.'],
  ['chlorine', 'Chlorine or bleach', 'Kills bacteria and viruses. Weak on Giardia, and does not kill Cryptosporidium.'],
  ['iodine', 'Iodine', 'Kills bacteria and viruses. Weak on Giardia, and does not kill Cryptosporidium.'],
];
export const chemOf = it => (it && it.kind === 'tablets' && CHEMS.some(k => k[0] === it.chem) ? it.chem : '');
/** The days plain bleach is counted for, from the day it was logged, when no date was given for it. */
export const BLEACH_DAYS = 365;
const isoDay = v => (/^\d{4}-\d{2}-\d{2}/.test(String(v || '')) ? String(v).slice(0, 10) : '');
const dayPlus = (d, n) => { const [y, m, x] = d.split('-').map(Number); return new Date(Date.UTC(y, m - 1, x + n)).toISOString().slice(0, 10); };
/** Tablets, drops or bleach: the treatment that goes off. */
export const isTabs = it => !!it && (!it.area || it.area === 'water') && it.type === 'treatment' && it.kind === 'tablets';
/** Plain liquid bleach, by the household's word or by its name. */
export const isBleach = it => isTabs(it) && (it.bleach === true || /\bbleach\b|hypochlorite/i.test(String(it.name || '')));
/** The day a pack of tablets, drops or bleach stops counting: { by: a day or '', from: 'pack' (its own date), 'bleach' (a year from the day it was logged) or '' (none known) }. */
export function tabsBy(it) {
  if (!isTabs(it)) return { by: '', from: '' };
  const own = isoDay(it.bestBefore), at = isoDay(it.createdAt);
  return own ? { by: own, from: 'pack' } : isBleach(it) && at ? { by: dayPlus(at, BLEACH_DAYS), from: 'bleach' } : { by: '', from: '' };
}
/** Whether tablets, drops or bleach are past the day they count until. Never when the day is not known. */
export const tabsOff = (it, today) => { const b = tabsBy(it).by, t = isoDay(today); return !!b && !!t && b < t; };
/**
 * What a purifier's claim stands on: [id, name, what that means]. The tests are run by makers or by labs they pay, and no agency
 * checks every claim, so the app keeps whose word it is. It does not change what counts.
 */
export const PROOFS = [
  ['listed', 'A certified listing', 'A body such as NSF or the WHO lists this model as passing.'],
  ['lab', 'A lab report', 'A named lab tested it, and the report can be read.'],
  ['maker', 'The maker’s statement', 'The maker says it meets the test, and names no lab.'],
];
export const proofOf = it => (it && it.kind === 'purifier' && PROOFS.some(k => k[0] === it.proof) ? it.proof : '');
// Fetching. Water from outside the home is carried, and a litre weighs a kilogram. Once the household has said what one trip brings
// and how many trips a day it would make, that is the most any outside source gives in a day, whatever the source could give.
//
// Rain. A millimetre of rain on a square metre is a litre. What is caught is less: evaporation, spills and the first dirty flush
// that is thrown away. The share kept here is 0.8 (BRANZ, bulletin 503, rainwater harvesting; the SuSanA rainwater factsheet gives
// over 0.9 for a metal roof down to 0.2 for thatch). Rain is washing and flushing water as it falls. It is not counted for
// drinking: roof rain is linked to disease and needs full treatment first (Hamilton and others, npj Clean Water, 2019).
// How much to count on is read from years of daily records for the place: a poor week of the month, not an average one.
// It is never counted in rationing, which comes with drought: the rain fails when the taps do.
export const RUNOFF = 0.8;
/**
 * What rain can be counted on, month by month, from years of daily totals. time: ISO days, mm: millimetres each day.
 * Returns { mean: [12] mm a day, poor: [12] mm a day in a poor week (the lower quartile of the seven-day runs that begin in the
 * month), dry: [12] the longest run of days under 1 mm that began in the month, years }. Null with less than a year of days.
 */
export function rainStats(time, mm) {
  const days = [];
  (time || []).forEach((t, i) => { const v = num((mm || [])[i]), m = Number(String(t).slice(5, 7)) - 1; if (v !== null && v >= 0 && m >= 0 && m < 12) days.push([m, v]); });
  if (days.length < 365) return null;
  const sum = Array(12).fill(0), n = Array(12).fill(0), weeks = Array.from({ length: 12 }, () => []), dry = Array(12).fill(0), r1 = v => Math.round(v * 10) / 10;
  let run = 0, began = 0, week = 0;
  days.forEach(([m, v], i) => {
    sum[m] += v; n[m]++;
    week += v; if (i >= 7) week -= days[i - 7][1];
    if (i >= 6) weeks[days[i - 6][0]].push(week / 7);
    if (v < 1) { if (!run) began = m; run++; if (run > dry[began]) dry[began] = run; } else run = 0;
  });
  const q25 = w => { const s = w.slice().sort((x, y) => x - y); return s[Math.floor((s.length - 1) * 0.25)]; };
  return { mean: sum.map((x, k) => (n[k] ? r1(x / n[k]) : null)), poor: weeks.map(w => (w.length >= 20 ? r1(Math.max(0, q25(w))) : null)), dry, years: Math.round(days.length / 365.25) };
}
/** Litres of rain a day to count on: the household's own sheet, in a poor week of this month where it lives. 0 when either is not known. */
export function rainDay(stats, m2, isoDay) {
  const m = Number(String(isoDay || '').slice(5, 7)) - 1, poor = stats && Array.isArray(stats.poor) ? num(stats.poor[m]) : null, area = num(m2);
  return poor !== null && area > 0 ? Math.round(area * poor * RUNOFF * 10) / 10 : 0;
}

// Rationing: supply that comes and goes on a schedule. The cycle is the one the Klang Valley lived on for about two months in 2014:
// two days on, two days off, which was 41 hours of supply and then 55 hours dry (Malay Mail). A household lives on what it filled,
// one dry spell at a time, and what it cannot fill it takes from its store. Each spell of supply fills the containers again.
export const RATION = { onH: 41, offH: 55 };

/** The lengths a store of water is read against, in days: the rungs of the ladder that are a length of time. */
export const MARKS = [3, 7, 14, 30, 90, 365];
/**
 * How a number of days sits in a tank. The tank's top is the first of 14, 30, 90 and 365 days still ahead, so two weeks, the
 * essentials line, stays in view until it is passed. Returns { days, top, marks: the three highest marks the tank shows,
 * fill: 0 to 1, next: the first mark still ahead (null past a year), prev: the mark behind it (0 at the start),
 * pct: the share of the way from prev to next, 0 to 100 }.
 */
export function tank(days) {
  const d = Math.max(0, num(days) || 0), top = [14, 30, 90, 365].find(m => m > d + 1e-9) || 365;
  const next = MARKS.find(m => m > d + 1e-9) ?? null, prev = next === null ? 365 : MARKS[MARKS.indexOf(next) - 1] || 0;
  return { days: d, top, marks: MARKS.filter(m => m <= top).slice(-3), fill: Math.min(1, d / top), next, prev, pct: next === null ? 100 : Math.floor(100 * (d - prev) / (next - prev) + 1e-9) };
}
/** What a treatment item is: one of the kinds above, or '' when it has not been said. */
export const treatKind = it => (it && TREAT_KINDS.some(k => k[0] === it.kind) ? it.kind : '');
/**
 * What the treatment in a set of items can make safe, in litres, by the rule at the top of this file.
 * today, when given, leaves out tablets, drops and bleach that are past their date: chlorine that has gone off never counts.
 * Returns { filter, tablets, purifier, uv, ro, unknown (litres of each kind), has (which kinds are there and count), pair, litres,
 *   gap, stale (packs of chlorine past their date), roTap (a reverse osmosis unit that needs the taps: never counted) }.
 * litres is what counts: purifier + UV pen + reverse osmosis that runs with no mains + filter and tablets together. gap says why
 * nothing counts: 'virus' a filter with nothing to follow it, 'parasite' tablets with no filter before them, 'stale' chlorine past
 * its date and nothing else, 'unknown' a piece that has not said what it is, 'tap' a reverse osmosis unit that stops with the taps,
 * 'litres' a way that would count once its litres are given, 'none' nothing at all. '' when something counts.
 */
export function safeOf(items, today) {
  const l = { filter: 0, tablets: 0, purifier: 0, uv: 0, ro: 0, unknown: 0 }, has = { filter: false, tablets: false, purifier: false, uv: false, ro: false, unknown: false };
  let stale = 0, roTap = false;
  for (const it of items || []) {
    if (!it || it.deleted || (it.area && it.area !== 'water') || it.type !== 'treatment' || !((num(it.qty) || 0) > 0)) continue;
    const k = treatKind(it) || 'unknown';
    if (k === 'tablets' && tabsOff(it, today)) { stale++; continue; }
    if (k === 'ro' && !it.offgrid) { roTap = true; continue; }
    has[k] = true; l[k] += (num(it.qty) || 0) * (num(it.cap) || 0);
  }
  const pair = Math.min(l.filter, l.tablets), litres = l.purifier + l.uv + l.ro + pair;
  const gap = litres > 0 ? '' : has.purifier || has.uv || has.ro || (has.filter && has.tablets) ? 'litres' : has.filter ? 'virus' : has.tablets ? 'parasite' : stale ? 'stale' : has.unknown ? 'unknown' : roTap ? 'tap' : 'none';
  return { ...l, has, pair, litres, gap, stale, roTap };
}

// Children under 10: [id, label, share of an adult's water, kcal a day, litres of water a day at the least].
// Food: the daily energy requirement of the FAO, WHO and UNU (2001), which is worldwide, taking the highest figure in each band,
//   boys at the band's top age: 775 kcal at 11 to 12 months, 1,252 at 3 to 4 years, 1,573 at 6 to 7, 1,978 at 9 to 10. A child's
//   need is its own. It is counted as that many kcal over the adults' figure in use, so it does not shrink when the adults' figure
//   is fitted lower; it still follows the household when it cuts back or is on the move.
// Water: EFSA's adequate intakes by age against the adult average of 2.25 L (2.5 L men, 2.0 L women), each rounded up to the next
//   0.05, so a child's water follows the adults' in heat; and never under the child's own adequate intake.
// From 10 years, a person counts as an adult.
export const KIDS = [
  ['baby', 'Babies under 1', 0.45, 775, 1.0],
  ['k1', 'Children 1 to 3', 0.6, 1252, 1.3],
  ['k4', 'Children 4 to 6', 0.75, 1573, 1.6],
  ['k7', 'Children 7 to 9', 0.95, 1978, 2.1],
];
/** The standard adult figures a household starts on, used when it has none of its own. */
export const STD_KCAL = 2100, STD_DRINK = 3;

/** The household as head count and as adult shares: { adults, kids, heads, water, food }. */
export function peopleOf(s) {
  const adults = Math.max(0, num(s && s.adults) || 0), k = (s && s.kids) || {}, kc = num(s && s.kcalStandard) || STD_KCAL, dl = num(s && s.drinkL) || STD_DRINK;
  let kids = 0, water = adults, food = adults;
  for (const [id, , wf, kcal, least] of KIDS) { const n = Math.max(0, Math.round(num(k[id]) || 0)); kids += n; water += n * Math.max(wf, least / dl); food += n * kcal / kc; }
  return { adults, kids, heads: adults + kids, water, food };
}

/** The household's posture. Older data only has the food switch (Survival or Standard), which maps onto it. */
export const postureOf = s => (POSTURES.some(p => p[0] === s.posture) ? s.posture : s.rationLevel === 'standard' ? 'basic' : 'bare');

/** The names water is logged under when the household fills its containers in an event: to drink, and to wash. */
export const FILLED = { drink: 'Filled containers', wash: 'Filled tub and buckets' };

/** on | unsafe | off. Away from home there is no tap. */
export const tapOf = scn => (scn.place === 'away' ? 'off' : scn.tapState === 'unsafe' ? 'unsafe' : scn.tap ? 'on' : 'off');

// How long the taps keep running after the power goes, for a building that only holds a tank's worth. In days.
const RUN_DAYS = { once: 0, hours: 0, day: 1, longer: 2 };
const HORIZON = 3650;

export function washLitres(s, posture) {
  const p = posture || postureOf(s);
  return num(p === 'comfort' ? s.washComfortL : p === 'basic' ? s.washBasicL : s.washBareL) ?? { bare: 2, basic: 5, comfort: 12 }[p];
}

/**
 * scn      the scenario
 * items    water items within reach in this scenario
 * s        settings: adults, kids, drinkL, drinkHotL, drinkMoveL, wash*L, reserveDays, petWaterEach
 * a        the questionnaire's answers (tapInCut, tapRun, heaterL, source, carryL, floor, homeType, boilOk, containersL, tubL, warning,
 *          toiletPlan, flushL, flushes, fetchL, fetchTrips)
 * o        { pets, target, boil, share, posture, rainL: litres of rain a day to count on (rainDay), for a home that said it could catch rain }
 * scn.tapState 'ration' is supply on a schedule (RATION): the days are worked out one cycle at a time, not day by day.
 * o        { pets: how many animals drink from this stock, target: days the scenario runs, posture?: override,
 *            boil?: litres that can be boiled (Infinity on a hob that works, a number on a stove's fuel, 0 with no way to boil).
 *            Left out, it is Infinity when mains power is on and 0 otherwise. }
 *
 * Returns { needed, D, W, T, drinkDays, washDays, flushDays, washCounted, flushCounted, stock, safe, toilet, tap, hot, fill, posture, boiledL, carry }.
 * stock.treat is the litres the treatment in reach can make safe (safeOf, also returned whole as safe): a filter alone is not in it.
 * T is the toilet's water for a day, at home with the taps off: the household's own bucket test times the flushes a day it would
 * spend stored water on. toilet: { plan: 'flush' | 'dry' | '', L, open: the plan or its figures have not been given }. Flushing never
 * takes water that drinking, washing or cooking need within the scenario.
 * carry (away from home only): { day: litres for one day, have: litres carried, treat: litres the filter or tablets can treat, treatNeed }.
 * boiledL is the water boiled on limited fuel within the target days, so that fuel can be charged for it.
 * Days are Infinity when the water comes from something that does not run out.
 */
export function plan(scn, items, s, a, o) {
  a = a || {}; o = o || {};
  const part = num(o.share) > 0 && num(o.share) < 1 ? num(o.share) : 1;                                    // a bag that carries its own share of the household
  const away = scn.place === 'away', pp = peopleOf(s), people = pp.water * part, target = num(o.target) || 0;     // drinking by adult shares, washing by head
  const posture = o.posture || postureOf(s), hot = away || !scn.grid;
  const drink = num(s.drinkL) ?? 3, drinkHot = num(s.drinkHotL) ?? 4, drinkMove = num(s.drinkMoveL) ?? drinkHot;    // on the move: its own figure when the household has one
  const D = people * (away ? drinkMove : hot ? drinkHot : drink) + (num(o.pets) || 0) * (num(s.petWaterEach) || 0);
  const W = away ? 0 : pp.heads * washLitres(s, posture);

  // The tap: what the scenario says, then what a power cut does to it in this building.
  const state = tapOf(scn);
  const tap = { state, stopsAfter: null, assumed: false, byPower: false };
  if (!away && !scn.grid && state !== 'off' && a.tapInCut !== 'yes' && !scn.real) {      // scn.real: live, so the tap is as reported
    tap.byPower = true;
    if (a.tapInCut === 'no') tap.stopsAfter = 0;
    else if (a.tapInCut === 'while' && RUN_DAYS[a.tapRun] !== undefined) tap.stopsAfter = RUN_DAYS[a.tapRun];
    else { tap.stopsAfter = 0; tap.assumed = true; }          // not answered or not sure: plan for the worse case
  }
  const tapOn = t => (tap.stopsAfter !== null && t >= tap.stopsAfter ? 'off' : state);
  const steady = t => tap.stopsAfter === null || t >= tap.stopsAfter;

  const sum = type => items.reduce((x, it) => x + ((it.type || 'drinking') === type ? (num(it.qty) || 0) * (num(it.cap) || 0) : 0), 0);
  const safe = safeOf(items.filter(it => it.type === 'treatment'));
  const stock = { sealed: sum('drinking'), filled: sum('filled'), wash: sum('washing'), treat: safe.litres, heater: 0, reserve: 0 };
  // The toilet: the household's own plan and its own figures. Nothing is counted until both are given.
  const flushL = num(a.flushL), flushes = num(a.flushes), tPlan = a.toiletPlan === 'flush' ? 'flush' : a.toiletPlan === 'bags' ? 'dry' : '';
  const T = !away && tPlan === 'flush' && flushL > 0 && flushes > 0 ? flushL * flushes : 0;
  // A storage heater holds drinkable water once the tap is off, if the tap was safe until then.
  if (!away && state !== 'unsafe') stock.heater = Math.max(0, num(a.heaterL) || 0);
  if (!away) stock.reserve = Math.min(stock.sealed, Math.max(0, num(s.reserveDays) ?? 1) * people * drink);

  const needed = !(state === 'on' && tap.stopsAfter === null);
  // On the move, nobody carries three days of water: a litre weighs a kilogram. The bags carry the first day. For the days after,
  // a filter or tablets in the bags make water found on the way safe, and that counts once a full first day is carried.
  const carried = stock.sealed + stock.filled;
  const out = { needed, D, W, T, drinkDays: Infinity, washDays: Infinity, flushDays: Infinity, washCounted: false, flushCounted: false, stock, safe, tap, hot, posture, fill: null, boiledL: 0,
    toilet: away ? null : { plan: tPlan, L: T, open: tPlan === 'flush' ? !(flushL > 0 && flushes > 0) : tPlan === '' },
    carry: away ? { day: D, have: carried, treat: stock.treat, treatNeed: Math.max(0, target - 1) * D } : null };
  if (!needed) return out;

  // Outside sources. A pool washes and nothing else. A river washes, and can be drunk once treated.
  const src = away ? [] : [].concat(a.source || []);
  const pool = src.includes('pool'), river = src.includes('river');
  // With the lifts out on an upper floor, outside water is limited to what can be carried up in a day.
  const upper = a.homeType !== 'landed' && a.floor !== 'ground';
  // And to what a day's trips bring, once the household has said: its own litres a trip, and its own trips a day.
  const fetchDay = num(a.fetchL) > 0 && num(a.fetchTrips) > 0 ? num(a.fetchL) * num(a.fetchTrips) : Infinity;
  const carry = Math.min(!scn.grid && upper ? Math.max(0, num(a.carryL) || 0) : Infinity, fetchDay);
  const rain = !away && src.includes('rain') && scn.tapState !== 'ration' ? Math.max(0, num(o.rainL) || 0) : 0;
  out.fetch = away ? null : { day: fetchDay === Infinity ? null : fetchDay, stairs: !scn.grid && upper }; out.rainL = rain;
  // Boiling: unlimited on a hob that works, limited by fuel on a portable stove, and only if the household accepts boiled water.
  let boilLeft = a.boilOk === 'no' || away ? 0 : o.boil !== undefined ? Math.max(0, o.boil) : scn.grid ? Infinity : 0;
  const hob = boilLeft === Infinity;
  let boiled = 0;

  // Containers the household can fill: counted when there is time to fill them (taps that keep running for a while in a power cut,
  // or cuts that usually come with warning). Without that, filling stays a first move that the days do not rely on.
  // What an event already put into them (logged under FILLED's names when the fill step is ticked) cannot be filled a second time.
  const inThem = name => items.reduce((x, it) => x + (it.name === name ? (num(it.qty) || 0) * (num(it.cap) || 0) : 0), 0);
  const cont = Math.max(0, (num(a.containersL) || 0) - inThem(FILLED.drink)), tub = Math.max(0, (num(a.tubL) || 0) - inThem(FILLED.wash));
  const way = away || state === 'unsafe' || cont + tub <= 0 ? null
    : tap.byPower ? (tap.assumed ? 'maybe' : a.tapInCut === 'no' || a.tapRun === 'once' ? 'no' : 'running')
    : a.warning === 'never' ? 'no' : a.warning === 'usually' ? 'warning' : 'maybe';
  const fillCounts = !scn.real && (way === 'running' || way === 'warning');
  if (scn.tapState === 'ration' && !away) {
    // One cycle: a dry spell, then supply. The dry spell is lived on what was filled (the heater's tank is filled by the supply too),
    // and what that is short of comes from the store. Drinking first; what is left of the clean containers washes; what is left of
    // that flushes. A pool or a river washes and flushes for as long as it can be reached.
    const dry = RATION.offH / 24, cyc = (RATION.onH + RATION.offH) / 24, wet = pool || river, contAll = cont + stock.heater;
    const needD = D * dry, shortD = Math.max(0, needD - contAll), spare = Math.max(0, contAll - needD);
    const needW = wet ? 0 : W * dry, shortW = Math.max(0, needW - tub - spare), left = Math.max(0, tub + spare - needW);
    const needT = wet ? 0 : T * dry, shortT = Math.max(0, needT - left);
    // Whole cycles the store covers, then how far into the next dry spell what was filled and what is left of the store reach.
    const span = (short, store, perDay, fill) => { if (short <= 1e-9) return Infinity; const n = Math.floor(store / short + 1e-9); return n * cyc + Math.min(dry, (fill + store - n * short) / perDay); };
    out.drinkDays = D > 0 ? span(shortD, stock.sealed - stock.reserve + stock.filled, D, Math.min(contAll, needD)) : Infinity;
    out.washDays = W > 0 ? span(shortW, stock.wash, W, Math.min(tub + spare, needW)) : Infinity;
    out.flushDays = T > 0 ? (shortW > 1e-9 ? Math.min(dry, left / T) : span(shortT, stock.wash, T, Math.min(left, needT))) : Infinity;      // the store washes before it flushes
    out.washCounted = W > 0; out.flushCounted = T > 0;
    out.fill = { drink: cont, wash: tub, way: 'ration', counted: true, drinkDays: D > 0 ? cont / D : 0, washDays: W > 0 ? tub / W : 0 };
    out.ration = { dryDays: dry, cycleDays: cyc, needD, needW: W * dry, needT: T * dry, shortD, shortW, shortT };
    return out;
  }
  let sealed = stock.sealed - stock.reserve, filled = stock.filled + stock.heater + (fillCounts ? cont : 0), wash = stock.wash + (fillCounts ? tub : 0), treat = stock.treat;
  let dDays = D > 0 ? null : Infinity, wDays = W > 0 ? null : Infinity, fDays = T > 0 ? null : Infinity;
  const took = { dC: 0, wC: 0, wR: 0 };      // what drinking and washing go on taking of the day's carrying and rain, once they are met for good
  for (let t = 0; t < HORIZON && (dDays === null || wDays === null || fDays === null); t++) {
    const now = tapOn(t);
    // What can be carried in a day, and the day's rain, are shared: a need that is met for good goes on taking its share of each
    // on the days after, so the next need is not handed the same litres twice. Rain is a flow: what a day does not use is not kept.
    let carryLeft = Math.max(0, carry - (dDays === Infinity ? took.dC : 0) - (wDays === Infinity ? took.wC : 0)), washDrew = 0, rainLeft = Math.max(0, rain - (wDays === Infinity ? took.wR : 0));
    let dC = 0, wC = 0, wR = 0;
    if (dDays === null) {
      let need = now === 'on' ? 0 : D, finite = false;
      if (need > 0) {
        const a1 = Math.min(need, filled); filled -= a1; need -= a1;
        const a2 = Math.min(need, sealed); sealed -= a2; need -= a2;
        if (a1 + a2 > 0) finite = true;
      }
      if (need > 1e-9) {                                        // treated water: the unsafe tap, then a river, then washing stock
        const cap = hob ? Infinity : treat + boilLeft;
        let got = 0;
        if (now === 'unsafe') got = Math.min(need, cap);
        else if (away) { if (carried >= D - 1e-9) got = Math.min(need, treat); }
        else {
          if (river) { got = Math.min(need, cap, carryLeft); carryLeft -= got; dC = got; }
          const fromStock = Math.min(need - got, cap - got, wash);
          if (fromStock > 0) { wash -= fromStock; got += fromStock; finite = true; }
        }
        if (!hob && got > 0) {                                  // a filter or tablets first: fuel has other uses
          const byItems = Math.min(got, treat), byFuel = got - byItems;
          treat -= byItems; boilLeft -= byFuel; finite = true;
          if (t < target) boiled += byFuel;
        }
        need -= got;
      }
      if (need > 1e-9) dDays = t + (D - need) / D;
      else if (!finite && steady(t)) { dDays = Infinity; took.dC = dC; }
    }
    if (wDays === null) {
      let need = now === 'off' ? W : 0, finite = false;
      if (need > 0) {
        // What can be replaced is used before what is stored: a pool or river first, then washing stock.
        if (pool || river) { const b2 = Math.min(need, carryLeft); carryLeft -= b2; need -= b2; wC = b2; }
        if (rainLeft > 0) { const r = Math.min(need, rainLeft); rainLeft -= r; need -= r; wR = r; }
        const b1 = Math.min(need, wash); wash -= b1; need -= b1; washDrew = b1;
        if (b1 > 0) finite = true;
        if (need > 1e-9) {                                      // drinking water the rest of the scenario does not need
          const keep = D * Math.max(0, target - (t + 1));
          let spare = Math.max(0, sealed + filled - keep);
          const b3 = Math.min(need, spare, filled); filled -= b3; need -= b3; spare -= b3;
          const b4 = Math.min(need, spare, sealed); sealed -= b4; need -= b4;
          if (b3 + b4 > 0) finite = true;
        }
      }
      if (need > 1e-9) wDays = t + (W - need) / W;
      else if (!finite && steady(t) && (carry === Infinity || dDays !== null)) { wDays = Infinity; took.wC = wC; took.wR = wR; }
    }
    if (fDays === null) {
      // Flushing comes last. What can be replaced first, then the washing stock, less what washing and cooking will draw from it
      // on the days of the scenario still to come. It never takes drinking water.
      let need = now === 'off' ? T : 0, finite = false;
      if (need > 0) {
        if (pool || river) { const c1 = Math.min(need, carryLeft); carryLeft -= c1; need -= c1; }
        if (rainLeft > 0) { const r = Math.min(need, rainLeft); rainLeft -= r; need -= r; }
        const keep = wDays === null ? washDrew * Math.max(0, target - (t + 1)) : 0;
        const c2 = Math.min(need, Math.max(0, wash - keep)); wash -= c2; need -= c2;
        if (c2 > 0) finite = true;
      }
      if (need > 1e-9) fDays = t + (T - need) / T;
      else if (!finite && steady(t) && (carry === Infinity || (dDays !== null && wDays !== null))) fDays = Infinity;
    }
  }
  out.boiledL = boiled;
  out.drinkDays = dDays === null ? HORIZON : dDays;
  out.washDays = wDays === null ? HORIZON : wDays;
  out.flushDays = fDays === null ? HORIZON : fDays;
  out.washCounted = W > 0 && !(state === 'unsafe' && tap.stopsAfter === null);
  out.flushCounted = T > 0 && !(state === 'unsafe' && tap.stopsAfter === null);
  // Rain is weather, and no day of drinking stands on it. Rain that washes leaves stored water unused, and with a way to make it
  // safe that water could be drunk: so drinking is read from the same plan with no rain. Rain lengthens washing and flushing only.
  if (rain > 0) { const dry = plan(scn, items, s, a, { ...o, rainL: 0 }); out.drinkDays = dry.drinkDays; out.boiledL = dry.boiledL; }

  // The first move: fill what can be filled before the taps stop. Not counted above, because it may not be possible.
  if (way) {
    out.fill = { drink: cont, wash: tub, way, counted: fillCounts, drinkDays: D > 0 ? cont / D : 0, washDays: W > 0 ? tub / W : 0 };
  }
  return out;
}
