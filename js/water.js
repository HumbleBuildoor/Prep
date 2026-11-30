// Water: how long drinking and washing water last in one scenario.
// Pure, like calc.js, so it can be unit-tested in Node.
//
// Kinds of water item (the item's type):
//   drinking   sealed bottles                      drinking
//   filled     clean containers filled from a tap  drinking; replaced every 6 months
//   washing    buckets, a filled bath, unknown     washing only, or drinking once treated
//   treatment  a portable filter, tablets, drops   makes that many litres of washing or source water safe
//
// Order of use.  Drinking: the tap if it is safe, then water you filled (it keeps for months, not years), then sealed
// bottles down to the reserve, then treated water.  Washing: the tap even if unsafe, then a pool or river (what can be
// replaced comes before what is stored), then washing stock, then drinking water the rest of the scenario does not need.

const num = v => { if (v === null || v === undefined || v === '') return null; const n = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(n) ? n : null; };

export const POSTURES = [['bare', 'Bare minimum'], ['basic', 'Basic'], ['comfort', 'Comfortable']];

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
 * a        the questionnaire's answers (tapInCut, tapRun, heaterL, source, carryL, floor, homeType, boilOk, containersL, tubL, warning)
 * o        { pets: how many animals drink from this stock, target: days the scenario runs, posture?: override,
 *            boil?: litres that can be boiled (Infinity on a hob that works, a number on a stove's fuel, 0 with no way to boil).
 *            Left out, it is Infinity when mains power is on and 0 otherwise. }
 *
 * Returns { needed, D, W, drinkDays, washDays, washCounted, stock, tap, hot, fill, posture, boiledL, carry }.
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
  const stock = { sealed: sum('drinking'), filled: sum('filled'), wash: sum('washing'), treat: sum('treatment'), heater: 0, reserve: 0 };
  // A storage heater holds drinkable water once the tap is off, if the tap was safe until then.
  if (!away && state !== 'unsafe') stock.heater = Math.max(0, num(a.heaterL) || 0);
  if (!away) stock.reserve = Math.min(stock.sealed, Math.max(0, num(s.reserveDays) ?? 1) * people * drink);

  const needed = !(state === 'on' && tap.stopsAfter === null);
  // On the move, nobody carries three days of water: a litre weighs a kilogram. The bags carry the first day. For the days after,
  // a filter or tablets in the bags make water found on the way safe, and that counts once a full first day is carried.
  const carried = stock.sealed + stock.filled;
  const out = { needed, D, W, drinkDays: Infinity, washDays: Infinity, washCounted: false, stock, tap, hot, posture, fill: null, boiledL: 0,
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
  let dDays = D > 0 ? null : Infinity, wDays = W > 0 ? null : Infinity;
  for (let t = 0; t < HORIZON && (dDays === null || wDays === null); t++) {
    const now = tapOn(t);
    let carryLeft = carry;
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
        const b1 = Math.min(need, wash); wash -= b1; need -= b1;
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
  }
  out.boiledL = boiled;
  out.drinkDays = dDays === null ? HORIZON : dDays;
  out.washDays = wDays === null ? HORIZON : wDays;
  out.washCounted = W > 0 && !(state === 'unsafe' && tap.stopsAfter === null);

  // The first move: fill what can be filled before the taps stop. Not counted above, because it may not be possible.
  if (way) {
    out.fill = { drink: cont, wash: tub, way, counted: fillCounts, drinkDays: D > 0 ? cont / D : 0, washDays: W > 0 ? tub / W : 0 };
  }
  return out;
}
