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
// So water that is not known to be safe counts as drinkable only when it is boiled, put through a purifier or under a UV pen,
// or filtered and then disinfected. A litre made safe by a filter and tablets takes a litre of each. A filter on its own, or
// tablets on their own, count for nothing. Nothing here takes out chemicals, fuel or salt.
//
// Order of use.  Drinking: the tap if it is safe, then water you filled (it keeps for months, not years), then sealed
// bottles down to the reserve, then treated water.  Washing: the tap even if unsafe, then a pool or river (what can be
// replaced comes before what is stored), then washing stock, then drinking water the rest of the scenario does not need.

const num = v => { if (v === null || v === undefined || v === '') return null; const n = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(n) ? n : null; };

export const POSTURES = [['bare', 'Bare minimum'], ['basic', 'Basic'], ['comfort', 'Comfortable']];

/**
 * The kinds of treatment: [id, name, what it covers, what it needs to count]. A purifier is a piece tested for bacteria, viruses and
 * parasites: NSF P231, or two or three stars in the WHO's scheme. Saying a piece is one is saying it carries that claim.
 */
export const TREAT_KINDS = [
  ['filter', 'Filter', 'Stops bacteria and parasites, not viruses.', 'Counted as safe with tablets or drops used after it.'],
  ['tablets', 'Tablets, drops or bleach', 'Kills bacteria and viruses, not the tough parasite Cryptosporidium.', 'Counted as safe with a filter used before it.'],
  ['purifier', 'Purifier, tested for viruses too', 'Covers bacteria, viruses and parasites.', 'Counts on its own. Only if it is tested for all three: NSF P231, or 2 or 3 stars from the WHO.'],
  ['uv', 'UV pen', 'Covers bacteria, viruses and parasites, in clear water.', 'Counts on its own. Strain cloudy water through cloth first, and keep its batteries charged.'],
];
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
 * Returns { filter, tablets, purifier, uv, unknown (litres of each kind), has (which kinds are there at all), pair, litres, gap }.
 * litres is what counts: purifier + UV pen + filter and tablets together. gap says why nothing counts: 'virus' a filter with nothing
 * to follow it, 'parasite' tablets with no filter before them, 'unknown' a piece that has not said what it is, 'litres' a way that
 * would count once its litres are given, 'none' nothing at all. '' when something counts.
 */
export function safeOf(items) {
  const l = { filter: 0, tablets: 0, purifier: 0, uv: 0, unknown: 0 }, has = { filter: false, tablets: false, purifier: false, uv: false, unknown: false };
  for (const it of items || []) {
    if (!it || it.deleted || (it.area && it.area !== 'water') || it.type !== 'treatment' || !((num(it.qty) || 0) > 0)) continue;
    const k = treatKind(it) || 'unknown';
    has[k] = true; l[k] += (num(it.qty) || 0) * (num(it.cap) || 0);
  }
  const pair = Math.min(l.filter, l.tablets), litres = l.purifier + l.uv + pair;
  const gap = litres > 0 ? '' : has.purifier || has.uv || (has.filter && has.tablets) ? 'litres' : has.filter ? 'virus' : has.tablets ? 'parasite' : has.unknown ? 'unknown' : 'none';
  return { ...l, has, pair, litres, gap };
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
 *          toiletPlan, flushL, flushes)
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
  const carry = !scn.grid && upper ? Math.max(0, num(a.carryL) || 0) : Infinity;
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
  let sealed = stock.sealed - stock.reserve, filled = stock.filled + stock.heater + (fillCounts ? cont : 0), wash = stock.wash + (fillCounts ? tub : 0), treat = stock.treat;
  let dDays = D > 0 ? null : Infinity, wDays = W > 0 ? null : Infinity, fDays = T > 0 ? null : Infinity;
  for (let t = 0; t < HORIZON && (dDays === null || wDays === null || fDays === null); t++) {
    const now = tapOn(t);
    let carryLeft = carry, washDrew = 0;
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
          if (river) { got = Math.min(need, cap, carryLeft); carryLeft -= got; }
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
      else if (!finite && steady(t)) dDays = Infinity;
    }
    if (wDays === null) {
      let need = now === 'off' ? W : 0, finite = false;
      if (need > 0) {
        // What can be replaced is used before what is stored: a pool or river first, then washing stock.
        if (pool || river) { const b2 = Math.min(need, carryLeft); carryLeft -= b2; need -= b2; }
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
      else if (!finite && steady(t) && (carry === Infinity || dDays !== null)) wDays = Infinity;
    }
    if (fDays === null) {
      // Flushing comes last. What can be replaced first, then the washing stock, less what washing and cooking will draw from it
      // on the days of the scenario still to come. It never takes drinking water.
      let need = now === 'off' ? T : 0, finite = false;
      if (need > 0) {
        if (pool || river) { const c1 = Math.min(need, carryLeft); carryLeft -= c1; need -= c1; }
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

  // The first move: fill what can be filled before the taps stop. Not counted above, because it may not be possible.
  if (way) {
    out.fill = { drink: cont, wash: tub, way, counted: fillCounts, drinkDays: D > 0 ? cont / D : 0, washDays: W > 0 ? tub / W : 0 };
  }
  return out;
}
