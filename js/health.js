// Health: what keeps a household well when there is no pharmacy and no tap.
// Pure, like calc.js and waterladder.js, so it can be tested in Node. Nothing here is medical advice, and nothing here gives a dose:
// every amount of a medicine comes from the household's own pack.
//
// The one number is days: how long the household lasts with no pharmacy and no tap. It is whichever runs out first, its daily
// medicine or its toilet. Every figure in it is the household's own:
//   Toilet    bags ÷ bags a day. Bags a day = poos ÷ poos to a bag + pees ÷ pees to a bag, from each person's own count on a
//             normal day. With two buckets, pee needs no bag. A household that flushes with stored water adds the days of
//             flushing water the Water page already counts. A child in nappies is counted in nappies a day.
//   Medicine  its lowest point: the days held today, less the days until the next restock. Doses count down by themselves from
//             the day they were counted, at the doses taken a day. Medicine past its date counts for nothing.
// Before a household has counted, each person starts at 6 pees and 1.1 poos a day, with one poo to a bag and pee kept apart (the
// app decides that last part, in app.js: how.twin). Those are the medians in
// a review of the medical literature (Rose, Parker, Jefferson and Cartmell 2015, Critical Reviews in Environmental Science and
// Technology 45:1827, table 12). The figure is marked as an estimate until the household enters its own.
//
// The parts each have a ladder of five tiers. Health: first aid, bleeding, medicine, the pharmacy, illness. Hygiene: the toilet,
// hands, body and teeth, waste and cleaning up. The tiers are the same as for Water and a loadout. A tier is a test that can be checked,
// never a brand or a price. A rung follows the household: "the rank you hold" is three days for one home and two weeks for
// another, so no rung has a fixed number of days above three. The grade of the whole is the lowest tier among the parts that
// apply. Medicine applies only where someone takes medicine every day, or cannot do without a spare of something.

import * as K from './kits.js';

const num = v => { if (v === null || v === undefined || v === '') return null; const n = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(n) ? n : null; };
const pos = v => { const n = num(v); return n !== null && n > 0 ? n : null; };
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
const dayNo = d => { const [y, m, dd] = String(d).split('-').map(Number); return Math.round(Date.UTC(y, m - 1, dd) / 86400000); };
/** Whole days from one date to another: positive when b is later. null when either is not a date. */
export const daysBetween = (a, b) => (isDate(a) && isDate(b) ? dayNo(b) - dayNo(a) : null);

/** Where a person starts before the household has counted: the review's medians, and one use to a bag (the app's own line). */
export const START = { pee: 6, poo: 1.1, perBag: 1, pads: 15 };      // pads: period supplies in a month, the humanitarian minimum standard's figure, until the household says its own
/** The marks on the way up: the lengths of the ranks. */
export const MARKS = [[3, 'Three days'], [7, 'A week'], [14, 'Two weeks'], [30, 'A month'], [90, 'Three months']];
/** No rung asks for fewer days than this. */
export const FLOOR = 3;
/** The first-aid kit list this stands on (American Red Cross) is sized for a family of four. */
export const KIT_FOR = 4;
// Rehydration salts, a floor. The WHO calls three or more loose stools a day diarrhoea, its plan for treating it at home gives an
// amount of solution after each loose stool by body weight, and it says to see a health worker when a child is no better in three
// days. The app has no weight for a child, so a child takes the weight band most children of that age are in, rounded up.
export const STOOLS = 3, ORS_DAYS = 3;
export const ORS_ML = { adult: 300, k7: 300, k4: 300, k1: 200, baby: 100 };
/** mL of solution after each loose stool, by weight in kg: under 5, 5 to under 10, 10 to 20, over 20. */
export const orsAfter = kg => { const k = num(kg); return k === null ? null : k < 5 ? 50 : k < 10 ? 100 : k <= 20 ? 200 : 300; };

// ---------- the toilet ----------

/**
 * What a day at the toilet takes, in bags. people: one { pee, poo } for each person who uses the toilet, null where they have not
 * counted. how: { peeBag, pooBag (uses that go in one bag), twin (two buckets: pee needs no bag) }.
 * Returns { pees, poos, bags, counted (people on their own count), estCount, estBag, est }.
 */
export function toiletDay(people, how) {
  const h = how || {};
  let pees = 0, poos = 0, counted = 0;
  for (const p of people || []) {
    const pe = num(p && p.pee), po = num(p && p.poo), own = pe !== null && pe >= 0 && po !== null && po >= 0;
    if (own) counted++;
    pees += own ? pe : START.pee; poos += own ? po : START.poo;
  }
  const pb = pos(h.peeBag), qb = pos(h.pooBag), n = (people || []).length;
  const bags = poos / (qb || START.perBag) + (h.twin ? 0 : pees / (pb || START.perBag));
  const estCount = counted < n, estBag = qb === null || (!h.twin && pb === null);
  return { pees, poos, bags, counted, estCount, estBag, est: estCount || estBag, twin: !!h.twin };
}

/**
 * How long the toilet lasts. c: { people, how, bags (counted, at home), loose (bags are held that nobody has counted),
 * plan ('flush' | 'bags' | 'none' | ''), flushDays (days of flushing water, or null when the Water page cannot count them),
 * nappies: { on, perDay, have } }.
 * Returns { day, bags, bagDays, flushDays, nappyDays, nappyPer, nappyHave, days, first ('bags' | 'nappies'), est, open: [what is still to say] }.
 */
export function toiletRead(c) {
  const x = c || {}, day = toiletDay(x.people, x.how), bags = Math.max(0, num(x.bags) || 0), open = [];
  const bagDays = day.bags > 0 ? bags / day.bags : Infinity;
  const fl = x.plan !== 'flush' ? 0 : x.flushDays === Infinity ? Infinity : num(x.flushDays);
  if (x.plan === 'flush' && fl === null) open.push('flush');           // a flushing plan with no bucket test: the Water page cannot count it
  const flushDays = fl === null ? 0 : fl === Infinity ? Infinity : Math.max(0, fl);
  if (x.loose && !bags) open.push('bags');                            // bags are held, and nobody has said how many
  const np = x.nappies || {}, per = pos(np.perDay), have = Math.max(0, num(np.have) || 0);
  if (np.on && per === null) open.push('nappies');
  const nappyDays = np.on && per !== null ? have / per : Infinity;
  const own = bagDays + flushDays, days = Math.min(own, nappyDays);
  return { day, bags, bagDays, flushDays, nappyDays, nappyPer: per, nappyHave: have, days, first: nappyDays < own ? 'nappies' : 'bags', est: day.est, open, plan: x.plan || '' };
}

// ---------- daily medicine ----------

/**
 * The household's daily medicines, each read today. items: what is in reach, each { name, qty, cap (doses in one pack), perDay,
 * countedAt, createdAt, bestBefore, restock (date of the next restock), vital, cold }. One medicine may be several items: they are
 * taken as one, by name.
 * Returns [{ key, name, perDay, logged, doses, days, asOf, restock, until, overdue, low, open, vital, cold, parts }], the one that
 * runs out first at the top:
 *   doses  what is left today: what was counted, less the doses taken since     days   doses ÷ doses a day
 *   until  days to the next restock (0 once its date has passed); null when no date was given
 *   low    the lowest point: days less until. With no restock date it is the days held today, and open is true.
 *   parts  [{ id, logged, doses }], one for each item, in the order given: the doses taken since the count come out of the first
 *          item first, so a pack kept in a bag stays whole while the one at home runs down.
 */
export function medGroups(items, today) {
  const groups = new Map(), keyOf = it => String(it.name || '').trim().toLowerCase() || 'medicine';
  for (const it of items || []) {
    const per = pos(it && it.perDay);
    if (!it || it.deleted || per === null) continue;
    const k = keyOf(it);
    if (!groups.has(k)) groups.set(k, { key: k, name: String(it.name || '').trim() || 'Medicine', perDay: 0, logged: 0, asOf: '', restock: '', vital: false, cold: false, parts: [] });
    const g = groups.get(k), gone = isDate(it.bestBefore) && it.bestBefore < today, doses = gone ? 0 : Math.max(0, (num(it.qty) || 0) * (num(it.cap) || 0));
    g.perDay = Math.max(g.perDay, per);
    g.logged += doses;
    g.parts.push({ id: it.id, logged: doses });
    // The count runs down from the earliest day any of it was counted: the doses taken since came out of the same stock.
    const at = isDate(it.countedAt) ? it.countedAt : String(it.createdAt || '').slice(0, 10);
    if (doses > 0 && isDate(at) && at <= today && (!g.asOf || at < g.asOf)) g.asOf = at;
    if (isDate(it.restock) && it.restock > g.restock) g.restock = it.restock;
    if (it.vital) g.vital = true;
    if (it.cold) g.cold = true;
  }
  return [...groups.values()].map(g => {
    const since = g.asOf ? Math.max(0, daysBetween(g.asOf, today)) : 0, doses = Math.max(0, g.logged - g.perDay * since), days = doses / g.perDay;
    let taken = g.logged - doses;
    for (const p of g.parts) { const t = Math.min(p.logged, taken); p.doses = p.logged - t; taken -= t; }
    const left = g.restock ? daysBetween(today, g.restock) : null, until = left === null ? null : Math.max(0, left);
    return { ...g, doses, days, until, overdue: left !== null && left < 0, low: until === null ? days : Math.max(0, days - until), open: until === null };
  }).sort((a, b) => a.low - b.low || a.name.localeCompare(b.name));
}

/**
 * The household's medicine as a whole. groups: from medGroups. said: someone takes medicine every day (the interview's answer).
 * Returns { applies, n, days (the lowest point of the first to run out; Infinity when nobody takes any), today (days held today),
 * first (that medicine), some, open (a restock date is missing), unlogged (someone takes medicine, and none is logged) }.
 */
export function medRead(groups, said) {
  const g = groups || [], first = g[0] || null, unlogged = !!said && !g.length;
  return { applies: !!said || g.length > 0, n: g.length, days: first ? first.low : unlogged ? 0 : Infinity, today: g.length ? Math.min(...g.map(x => x.days)) : unlogged ? 0 : Infinity,
    first, some: g.some(x => x.doses > 0), open: g.some(x => x.open), unlogged, vital: g.some(x => x.vital), cold: g.some(x => x.cold) };
}

// ---------- the one number ----------

/**
 * Days with no pharmacy and no tap: the first of the toilet and the daily medicine to run out. t: from toiletRead. m: from medRead.
 * Returns { days, first ('toilet' | 'med' | ''), next: { days, name } | null (the next mark), pct (of the way to it), est, open }.
 */
export function number(t, m) {
  const td = t ? t.days : Infinity, md = m && m.applies && (m.n > 0 || m.unlogged) ? m.days : Infinity;
  const days = Math.min(td, md), first = !Number.isFinite(days) ? '' : md < td ? 'med' : 'toilet';
  const nx = MARKS.find(x => days < x[0] - 1e-9) || null;
  return { days, first, next: nx ? { days: nx[0], name: nx[1] } : null, pct: nx ? Math.max(0, Math.min(99, Math.floor(days / nx[0] * 100 + 1e-9))) : 100,
    est: !!(t && t.est), open: [...((t && t.open) || []), ...(m && m.open ? ['restock'] : []), ...(m && m.unlogged ? ['medicine'] : [])] };
}

/**
 * What reaching a number of days takes, in what the household buys or collects. Returns null when it is already there.
 * { days, what: 'bags' | 'nappies' | 'med', add (bags, nappies or doses, rounded up; 0 when the medicine is not logged yet), name (the medicine) }.
 */
export function lift(days, t, m) {
  const D = Math.max(0, num(days) || 0), g = (m && m.first) || null, td = t ? t.days : Infinity, md = m && m.applies && (m.n > 0 || m.unlogged) ? m.days : Infinity;
  if (Math.min(td, md) >= D - 1e-9) return null;
  // The medicine first when it runs out first, or together with the toilet: it is the one that cannot be improvised.
  if (md <= td) return { days: D, what: 'med', add: g ? Math.max(1, Math.ceil((D - g.low) * g.perDay - 1e-9)) : 0, name: g ? g.name : '' };
  if (t.first === 'nappies') return { days: D, what: 'nappies', add: Math.max(1, Math.ceil((D - t.nappyDays) * t.nappyPer - 1e-9)) };
  return { days: D, what: 'bags', add: Math.max(1, Math.ceil((D - t.flushDays) * t.day.bags - t.bags - 1e-9)) };
}

// ---------- what an illness takes ----------

/**
 * Rehydration salts, a floor for the household: STOOLS loose stools a day, the amount after each, for ORS_DAYS days.
 * who: { adults, kids: { baby, k1, k4, k7 } }. Returns the mL of solution.
 */
export function orsNeedMl(who) {
  const w = who || {}, k = w.kids || {}, n = x => Math.max(0, Math.round(num(x) || 0));
  return STOOLS * ORS_DAYS * (n(w.adults) * ORS_ML.adult + ['baby', 'k1', 'k4', 'k7'].reduce((s, id) => s + n(k[id]) * ORS_ML[id], 0));
}
/**
 * What the rehydration salts held make, in mL. items: each { qty, cap (sachets in a pack), makesMl (what one sachet makes) }.
 * Returns { ml, unknown: an item has no figure for what a sachet makes }.
 */
export function orsHave(items) {
  let ml = 0, unknown = false;
  for (const it of items || []) { const q = (num(it.qty) || 0) * (pos(it.cap) || 1), mk = pos(it.makesMl); if (!(q > 0)) continue; if (mk === null) unknown = true; else ml += q * mk; }
  return { ml, unknown };
}
/**
 * Fever medicine, in courses: one person through one illness. A course is the pack's own most doses in a day, for the days after
 * which the pack says to see a doctor. items: each { qty, cap (doses in a pack), maxDay, seeDays }.
 * Returns { courses, unknown: an item has no daily limit or no days from its pack }.
 */
export function feverCourses(items) {
  let courses = 0, unknown = false;
  for (const it of items || []) { const d = (num(it.qty) || 0) * (num(it.cap) || 0), a = pos(it.maxDay), b = pos(it.seeDays); if (!(d > 0)) { if ((num(it.qty) || 0) > 0) unknown = true; continue; } if (a === null || b === null) unknown = true; else courses += d / (a * b); }
  return { courses, unknown };
}
/** Whether what is held is enough: true, false, or null when a figure is missing and what can be counted falls short. */
export const enough = (have, need, unknown) => (have >= need - 1e-9 ? true : unknown ? null : false);

// ---------- the parts, each on a ladder ----------
// A rung may be aside(c): another way in that this household has not chosen. It can still be held, and is never the next step.
// Each rung stands in a band (js/three.js): 'low' makeshift, 'ess' Essential, 'longer', 'backup' or 'gear' for the extra mile, 'grail'.
// A rung: { id, tier, band, name, test, lack(c) (what the app can see is missing, '' when nothing is; absent when it can check nothing),
// ask (the household must say it too: true, or a function of c), either (its word is enough), say (what to say) }.
// c is what the app passes in: { held, next (the days of the rank held and of the next one), kit (js/kits.js: what of the full
// kit is logged, said or not for this household), aid, bleed, med, pharm, ill, toilet }, described at each part.
// The things of a kit that a rung asks for are data (js/kits.js): a rung names the first one that is missing.

const kitsFor = heads => Math.max(1, Math.ceil(Math.max(1, num(heads) || 1) / KIT_FOR));
const span = n => (n === 3 ? 'three days' : n === 7 ? 'a week' : n === 14 ? 'two weeks' : n === 30 ? 'a month' : n === 90 ? 'three months' : n === 365 ? 'a year' : `${n} days`);
const inBags = (bags, withIt, what) => (bags > 0 ? (withIt >= bags ? '' : what) : 'list your grab bags as places');

// aid: { heads, adults, kits (first-aid kits at home), kitDated (true: every kit has a date logged and none is past; false: one is
//   past; null: no date logged), trained, trainedN (people with a first-aid class in date), places, kitPlaces (the places kept,
//   and those with a kit) }
const A2 = c => (c.aid.kits >= kitsFor(c.aid.heads) ? '' : c.aid.kits > 0 ? `a first-aid kit for every ${KIT_FOR} people` : 'a first-aid kit at home');
const A3 = c => A2(c) || (c.aid.kitDated === false ? 'replace what is past its date in the kit' : c.aid.kitDated === null ? 'log the earliest date in your kit' : '');
const A4 = c => A3(c) || K.missing(c, 'aid', 4);
const A5 = c => A4(c) || (c.aid.trainedN >= Math.max(1, c.aid.adults) ? '' : 'every adult with a first-aid class in date') || (c.aid.kitPlaces >= c.aid.places ? '' : 'a first-aid kit in every place you keep');

// bleed: { adults, cls (a bleeding-control class in date), skill (that, or a tourniquet practice in date), trainedN (people with a class), bags (grab bags listed as places),
//   tqBags (those with a tourniquet in them) }. The tourniquet, the gauze and the bandage are things of the kit.
const B2 = c => K.missing(c, 'bleed', 2);
const B3 = c => B2(c) || K.missing(c, 'bleed', 3);
const B4 = c => B3(c) || (c.bleed.cls ? '' : 'a bleeding-control class in date') || K.missing(c, 'bleed', 4);
const B5 = c => B4(c) || inBags(c.bleed.bags, c.bleed.tqBags, 'a tourniquet in every grab bag') || (c.bleed.trainedN >= Math.min(2, Math.max(1, c.bleed.adults)) ? '' : 'two adults with a bleeding-control class in date');

// med: { applies, daily (medicines taken every day), some, low (the lowest point, in days), unlogged, open, capped (this is all the
//   prescriber allows), spare ('' or the spare that is missing), inBag (some of it is in a grab bag: the medicines that are
//   dangerous to miss when there are any), second (three days of each at a second place), cold (one of them needs the cold) }
const M1 = c => (c.med.unlogged ? 'log your daily medicine' : c.med.daily && !c.med.some ? 'some of your daily medicine at home' : !c.med.daily && c.med.spare ? c.med.spare : '');
const M2 = c => M1(c) || (c.med.low >= FLOOR - 1e-9 ? '' : `${span(FLOOR)} of medicine left on the day before you restock`) || c.med.spare;
const M3 = c => M2(c) || (c.med.low >= c.held - 1e-9 ? '' : `${span(c.held)} of medicine left on the day before you restock`);
const M4 = c => M3(c) || (c.med.low >= c.next - 1e-9 || c.med.capped ? '' : `${span(c.next)} of medicine left before a restock, or say it is all your prescriber allows`) || (c.med.inBag ? '' : 'some of it in a grab bag');
const M5 = c => M4(c) || (c.med.second ? '' : `${span(FLOOR)} of it at a second place`);

// pharm: { kids, fever, feverKids, ors, dated (the fever medicine and the salts each have a date logged, and none is past),
//   enoughOrs, enoughFever (true, false, or null when a figure from the pack is missing), bags (grab bags listed as places),
//   bagsWith (those holding fever medicine and rehydration salts) }
const P2 = c => (c.pharm.fever ? '' : 'fever medicine') || (c.pharm.kids > 0 && !c.pharm.feverKids ? 'fever medicine made for children' : '') || (c.pharm.ors ? '' : 'rehydration salts');
const P3 = c => P2(c) || (c.pharm.dated ? '' : 'log the date on each, and replace what is past it')
  || (c.pharm.enoughOrs === true ? '' : c.pharm.enoughOrs === null ? 'say how much one sachet of rehydration salts makes' : 'more rehydration salts')
  || (c.pharm.enoughFever === true ? '' : c.pharm.enoughFever === null ? 'enter the daily limit and the days from your fever medicine’s pack' : 'more fever medicine');
const P4 = c => P3(c) || K.missing(c, 'pharm', 4);
const P5 = c => P4(c) || K.missing(c, 'pharm', 5) || inBags(c.pharm.bags, c.pharm.bagsWith, 'fever medicine and rehydration salts in every grab bag');

// ill: { dengue ('yes', 'no', or '' when the household has not said whether dengue occurs where it lives), bags, bagsMasks (the
//   grab bags with masks in them) }. Repellent is asked for unless the household says dengue does not occur where it lives.
const I2 = c => K.missing(c, 'ill', 2);
const I3 = c => I2(c) || (c.ill.dengue === 'no' ? '' : K.missing(c, 'ill', 3));
const I4 = c => I3(c) || K.missing(c, 'ill', 4);
const I5 = c => I4(c) || inBags(c.ill.bags, c.ill.bagsMasks, 'masks in every grab bag');

// toilet: { plan, flush (stored water flushes for some days), bagsAny, absorb, days (how long the toilet lasts), own (its figures
//   are the household's own count), buckets (bucket toilets at home) }
const T2 = c => (c.toilet.bagsAny ? '' : 'bags that line the toilet') || (c.toilet.absorb ? '' : 'something that soaks up: cat litter or sawdust');
const T1 = c => (c.toilet.plan === 'flush' && c.toilet.flush ? '' : 'water kept for flushing, and your bucket test');
const T3 = c => T2(c) || (c.toilet.own ? '' : 'count your pees and poos on a normal day') || (c.toilet.days >= c.held - 1e-9 ? '' : `bags for ${span(c.held)}`);
const T4 = c => T3(c) || (c.toilet.days >= c.next - 1e-9 ? '' : `bags for ${span(c.next)}`) || (c.toilet.buckets >= 1 ? '' : 'a bucket toilet with a seat and lid');
const T5 = c => T4(c) || (c.toilet.buckets >= 2 ? '' : 'a second bucket, so pee and poo stay apart') || K.missing(c, 'toilet', 5);

// What is used up, counted in days by the household's own use. open: a pack is logged with no count.
const lasts = (days, need, what, open) => (open ? `say how many are in a pack of ${what}` : days >= need - 1e-9 ? '' : `${what} for ${span(need)}`);

// hands: { soap, own (the household said how long one bar or bottle lasts it), days (how long its soap lasts, by that), sanitiser,
//   bags (grab bags listed as places), bagsSan (those with sanitiser in them) }
const N2 = c => (c.hands.soap ? '' : 'soap');
const N3 = c => N2(c) || (c.hands.own ? '' : 'say how long one soap lasts you') || lasts(c.hands.days, c.held, 'soap') || (c.hands.sanitiser ? '' : 'hand sanitiser, 60% alcohol or more');
const N4 = c => N3(c) || lasts(c.hands.days, c.next, 'soap') || K.missing(c, 'hands', 4);
const N5 = c => N4(c) || K.missing(c, 'hands', 5) || inBags(c.hands.bags, c.hands.bagsSan, 'hand sanitiser in every grab bag');

// body: { period, nappies ('' or what is missing at home, where someone needs them), padsDays, nappyDays (how long each lasts;
//   Infinity where nobody needs them), padsOpen (a pack of period supplies with no count) }
const Y2 = c => K.missing(c, 'body', 2) || c.body.period || c.body.nappies;
const Y3 = c => Y2(c) || lasts(c.body.padsDays, c.held, 'period supplies', c.body.padsOpen) || lasts(c.body.nappyDays, c.held, 'nappies') || K.missing(c, 'body', 3);
const Y4 = c => Y3(c) || lasts(c.body.padsDays, c.next, 'period supplies') || lasts(c.body.nappyDays, c.next, 'nappies') || K.missing(c, 'body', 4);
const Y5 = c => Y4(c) || K.missing(c, 'body', 5);

// waste: { bags (rubbish bags are held), own (the household said how long one bag lasts it), days, open (a pack
//   with no count), place (it has somewhere away from living space for rubbish that is not collected) }
const W2 = c => (c.waste.bags ? '' : 'rubbish bags') || K.missing(c, 'waste', 2);
const W3 = c => W2(c) || (c.waste.own ? '' : 'say how long one rubbish bag lasts you') || lasts(c.waste.days, c.held, 'rubbish bags', c.waste.open) || (c.waste.place ? '' : 'a place away from living space for rubbish that is not collected');
const W4 = c => W3(c) || K.missing(c, 'waste', 4);
const W5 = c => W4(c) || lasts(c.waste.days, c.next, 'rubbish bags') || K.missing(c, 'waste', 5);

export const PARTS = [
  { id: 'aid', pillar: 'health', name: 'First aid', what: 'Treating an injury when help is far', rungs: [
    { id: 'a1', tier: 1, band: 'low', name: 'Clean cloth and tape', test: 'Something clean to cover a wound, and tape to hold it there', lack: c => (c.aid.kits > 0 ? '' : 'a first-aid kit at home'), either: true },
    { id: 'a2', tier: 2, band: 'ess', name: 'A first-aid kit at home', test: `A kit with dressings, bandages, tape, antiseptic and gloves, one for every ${KIT_FOR} people`, lack: A2 },
    { id: 'a3', tier: 3, band: 'ess', name: 'Nothing past its date', test: 'The earliest date in the kit is logged, and nothing in it is past its date', lack: A3 },
    { id: 'a4', tier: 4, band: 'ess', name: 'The kit, complete', test: 'Everything on the list below: what a bought kit often leaves out', lack: A4 },
    { id: 'a5', tier: 5, band: 'backup', name: 'Every adult trained, a kit in every place', test: 'Each adult with a first-aid class in date, and a kit in every place you keep', lack: A5 },
  ] },
  { id: 'bleed', pillar: 'health', name: 'Bleeding', what: 'Stopping heavy bleeding in the minutes before help comes', rungs: [
    { id: 'b1', tier: 1, band: 'low', name: 'Hands and a clean cloth', test: 'Press hard on the wound with a clean cloth, and keep pressing', lack: c => (K.held(c, 'tq') ? '' : 'a tourniquet at home'), either: true },
    { id: 'b2', tier: 2, band: 'ess', name: 'A tourniquet at home', test: 'A made tourniquet with a windlass, for an arm or a leg', lack: B2 },
    { id: 'b3', tier: 3, band: 'ess', name: 'Gauze and a pressure bandage', test: 'Packing gauze for a wound a tourniquet cannot reach, and a pressure bandage', lack: B3 },
    { id: 'b4', tier: 4, band: 'gear', name: 'The class, shears and a marker', test: 'A bleeding-control class in date, shears to reach the wound, a marker for the time', lack: B4 },
    { id: 'b5', tier: 5, band: 'grail', name: 'Where each adult is, and two trained', test: 'A tourniquet in every grab bag, and two adults with the class in date', lack: B5 },
  ] },
  { id: 'med', pillar: 'health', name: 'Medicine', what: 'How long daily medicine lasts', applies: c => !!c.med.applies, rungs: [
    { id: 'm1', tier: 1, band: 'low', name: 'Some ahead', test: 'Some of your daily medicine at home, beyond today', lack: M1 },
    { id: 'm2', tier: 2, band: 'ess', name: 'Never under three days', test: 'Three days left even on the day before you restock, and a spare of what someone cannot do without', lack: M2 },
    { id: 'm3', tier: 3, band: 'ess', name: 'Never under your rank, and a list', test: 'As many days as the rank you hold, left on the day before you restock, and a written list of each medicine and dose', lack: M3, ask: true, say: 'say you keep a written list' },
    { id: 'm4', tier: 4, band: 'longer', name: 'Your next rank, and some in the bag', test: 'As many days as your next rank, or all your prescriber allows, and some of it in a grab bag', lack: M4 },
    { id: 'm5', tier: 5, band: 'grail', name: 'A second place, and the cold kept', test: 'Three days of it at a second place you can reach, and a way to keep cold what needs the cold', lack: M5, ask: c => !!c.med.cold, say: 'say how you keep it cold' },
  ] },
  { id: 'pharm', pillar: 'health', name: 'Pharmacy', what: 'Common illness and pain, treated at home', rungs: [
    { id: 'p1', tier: 1, band: 'low', name: 'Something for fever', test: 'Any fever medicine in the home', lack: c => (c.pharm.fever ? '' : 'fever medicine'), either: true },
    { id: 'p2', tier: 2, band: 'ess', name: 'Fever medicine and rehydration salts', test: 'Paracetamol and rehydration salts; with a child, a fever medicine made for children', lack: P2 },
    { id: 'p3', tier: 3, band: 'ess', name: 'In date, enough for everyone', test: 'Both in date, and enough for each person through one illness, by your own packs', lack: P3 },
    { id: 'p4', tier: 4, band: 'ess', name: 'Each job covered', test: 'Allergy, pain with swelling, a bad gut, heartburn, itch: one thing for each, or your word that it is not for you', lack: P4 },
    { id: 'p5', tier: 5, band: 'gear', name: 'Skin, eyes, teeth, and the bags', test: 'Antifungal cream, eye drops and a tooth kit, and fever medicine and rehydration salts in each grab bag', lack: P5 },
  ] },
  { id: 'ill', pillar: 'health', name: 'Illness', what: 'Spotting an illness, and keeping it to one person', rungs: [
    { id: 'i1', tier: 1, band: 'low', name: 'A cloth over the face', test: 'A cloth mask for the one who is ill, and their cup and towel kept apart', lack: c => (K.held(c, 'masks') ? '' : 'masks'), either: true },
    { id: 'i2', tier: 2, band: 'ess', name: 'Thermometer and masks', test: 'A thermometer to read a fever, and masks', lack: I2 },
    { id: 'i3', tier: 3, band: 'ess', name: 'Repellent, and the danger signs known', test: 'Mosquito repellent unless dengue does not occur where you live, and the fever lines under “Know this” read by every adult', lack: I3, ask: true, say: 'say every adult has read the fever lines under “Know this”' },
    { id: 'i4', tier: 4, band: 'ess', name: 'A sick-room set', test: 'Bleach or disinfectant, and a cup, towel and bin bag set apart', lack: I4 },
    { id: 'i5', tier: 5, band: 'backup', name: 'Masks in every grab bag', test: 'Masks in each grab bag, for a crowded hall', lack: I5 },
  ] },
  { id: 'toilet', pillar: 'hygiene', name: 'Toilet', what: 'A toilet with no tap', rungs: [
    { id: 't1', tier: 1, band: 'low', name: 'Flush with a bucket', test: 'Your own toilet, flushed with stored water. It works only while the drains do', lack: T1, either: true, aside: c => c.toilet.plan !== 'flush' },      // flushing is another way in: a household that plans on bags is never sent to it
    { id: 't2', tier: 2, band: 'ess', name: 'Bags and something that soaks up', test: 'Strong bags that line the toilet, and cat litter or sawdust to soak up', lack: T2 },
    { id: 't3', tier: 3, band: 'ess', name: 'Bags for your rank', test: 'Bags for as many days as the rank you hold, by your own count', lack: T3 },
    { id: 't4', tier: 4, band: 'longer', name: 'Bags for your next rank, a bucket toilet', test: 'Bags for as many days as your next rank, and a bucket toilet with a seat and lid', lack: T4 },
    { id: 't5', tier: 5, band: 'backup', name: 'Two buckets, a bin with a lid', test: 'Two lidded buckets, pee and poo apart, and a bin with a lid for the used bags', lack: T5 },
  ] },
  { id: 'hands', pillar: 'hygiene', name: 'Hands', what: 'Clean hands after the toilet and before food', rungs: [
    { id: 'h1', tier: 1, band: 'low', name: 'Water and any soap', test: 'Soap of any kind, and a little water to rinse', lack: N2, either: true },
    { id: 'h2', tier: 2, band: 'ess', name: 'Soap at home', test: 'Soap kept for washing hands', lack: N2 },
    { id: 'h3', tier: 3, band: 'ess', name: 'Soap for your rank, and sanitiser', test: 'Soap for as many days as the rank you hold, by how long a bar lasts you, and hand sanitiser of 60% alcohol or more', lack: N3 },
    { id: 'h4', tier: 4, band: 'longer', name: 'A wash point, soap for your next rank', test: 'A container with a tap and a basin under it, beside the toilet, and soap for as many days as your next rank', lack: N4 },
    { id: 'h5', tier: 5, band: 'backup', name: 'A second wash point, sanitiser in every bag', test: 'A second wash point where food is made, and hand sanitiser in each grab bag', lack: N5 },
  ] },
  { id: 'body', pillar: 'hygiene', name: 'Body and teeth', what: 'Staying clean with no shower', rungs: [
    { id: 'y1', tier: 1, band: 'low', name: 'A cloth and a little water', test: 'A cloth, and a litre or two of water to wash with each day', lack: c => (K.held(c, 'washkit') ? '' : 'a basin and a cloth, or body wipes'), either: true },
    { id: 'y2', tier: 2, band: 'ess', name: 'A wash kit and teeth', test: 'A basin and cloth or body wipes, a toothbrush and paste for each person, and what someone needs each month or each day', lack: Y2 },
    { id: 'y3', tier: 3, band: 'ess', name: 'For your rank, and a towel each', test: 'Period supplies and nappies for as many days as the rank you hold, where someone needs them, and a towel that dries fast for each person', lack: Y3 },
    { id: 'y4', tier: 4, band: 'longer', name: 'Laundry, and your next rank', test: 'Laundry soap, a line and pegs, small tools for nails and hair, and supplies for as many days as your next rank', lack: Y4 },
    { id: 'y5', tier: 5, band: 'grail', name: 'The same in every grab bag', test: 'Wipes, a toothbrush and dry socks in each grab bag', lack: Y5 },
  ] },
  { id: 'waste', pillar: 'hygiene', name: 'Waste and clean-up', what: 'Rubbish and dirty water kept away from people', rungs: [
    { id: 'w1', tier: 1, band: 'low', name: 'Any bags, tied shut', test: 'Rubbish tied shut in any bag, and put outside the rooms you live in', lack: c => (c.waste.bags ? '' : 'rubbish bags'), either: true },
    { id: 'w2', tier: 2, band: 'ess', name: 'Strong bags and a bin with a lid', test: 'Heavy rubbish bags, and a bin with a lid to keep them in', lack: W2 },
    { id: 'w3', tier: 3, band: 'ess', name: 'Bags for your rank, and a place for them', test: 'Rubbish bags for as many days as the rank you hold, by your own count, and a place away from living space', lack: W3 },
    // Open water breeds the mosquito that carries dengue: where dengue occurs, or the household has not said, a lid is Essential.
    { id: 'w4', tier: 4, band: c => (((c || {}).ill || {}).dengue === 'no' ? 'gear' : 'ess'), name: 'Lids on stored water', test: 'A lid or fine mesh on everything that holds water, so that no mosquito breeds in it', lack: W4 },
    { id: 'w5', tier: 5, band: 'gear', name: 'A clean-up kit', test: 'Waterproof boots, heavy gloves, eye protection, masks, bleach, and a mop and buckets, and rubbish bags for your next rank', lack: W5 },
  ] },
];
/** The two pillars the parts belong to. */
export const PILLARS = ['health', 'hygiene'];
export const part = id => PARTS.find(p => p.id === id) || null;
/** A rung's band for a household: most are fixed; one moves with what the household has said (lids, where dengue occurs). */
export const bandOf = (r, c) => (r ? (typeof r.band === 'function' ? r.band(c) : r.band) : '');
/** The band of the rung that stands at a tier of a part's ladder: where a thing of its kit belongs. '' when there is none. */
export const bandAt = (id, tier, c) => { const P = part(id); return bandOf(P && P.rungs.find(x => x.tier === tier), c); };
/**
 * Skill, as two Essential checks beside the kit (js/three.js): a first-aid kit helps in trained hands, and a tourniquet put on
 * wrong often fails. They stand apart from the kit's own rungs, so a page can show a kit that is complete with the class still
 * to take. c.aid.trained: an adult holds a first-aid class in date. c.bleed.skill: a bleeding-control class or a tourniquet
 * practice is in date.
 */
export const skillChecks = c => [
  { id: 'sk-aid', band: 'ess', group: 'skill', groupName: 'Trained hands', name: 'One adult with a first-aid class in date', ok: !!((c || {}).aid || {}).trained, miss: 'a first-aid class for one adult', cta: 'Log a first-aid class', go: 'proof:skills' },
  { id: 'sk-tq', band: 'ess', group: 'skill', groupName: 'Trained hands', name: 'The tourniquet practised, or a bleeding-control class', ok: !!((c || {}).bleed || {}).skill, miss: 'practise with your tourniquet, and log it', cta: 'Log a tourniquet practice', go: 'proof:skills' },
  // A guide the phone can open with no signal: free, and for every household. The tick is the proof: it was opened in flight mode.
  { id: 'sk-guide', band: 'ess', group: 'guide', groupName: 'Offline first-aid guide', name: 'Opens with no signal', ok: !!(c || {}).guide, fig: (c || {}).guide ? 'Proven' : '',
    miss: 'a first-aid guide that opens offline', cta: 'Set up an offline first-aid guide', go: 'guide' },
];

/** Whether a rung is held: { ok, auto (null when the app checks nothing), said, miss (what is missing, in a few words), can (a tap would hold it) }. */
export function rungState(r, c, said) {
  const s = !!(said || {})[r.id], lack = r.lack ? r.lack(c) : null, a = lack === null ? null : !lack, asks = typeof r.ask === 'function' ? !!r.ask(c) : !!r.ask;
  const ok = r.either ? a === true || s : (a === null || a) && (!asks || s);
  return { ok, auto: a, said: s, miss: ok ? '' : a === false && !r.either ? lack : r.either ? lack || r.say || '' : r.say || '', can: !ok && (!!r.either || (asks && a !== false)) };
}

/** One part read: { id, name, what, applies, tier, rungs: [{ ...rung, ok, auto, said, miss, can }], next: the first rung above the tier that is not held }. */
export function readPart(id, c, said) {
  const P = part(id);
  if (!P) return null;
  const applies = P.applies ? !!P.applies(c) : true;
  // A part that does not apply holds no tier and asks for nothing: it is left out of the grade.
  // The ladder is climbed in order from its second rung up: a rung above one that is not held is not held either, whatever the
  // app can see of it. The first rung is makeshift, another way in, so the line can be held without it.
  const rungs = P.rungs.map(r => ({ ...r, ...rungState(r, c, said), band: bandOf(r, c) }));
  let gap = null;
  for (const r of rungs) { if (r.tier < 2) continue; if (gap) { if (r.ok) Object.assign(r, { ok: false, miss: gap.miss }); r.can = false; } else if (!r.ok) gap = r; }
  const tier = applies ? rungs.reduce((t, r) => (r.ok ? Math.max(t, r.tier) : t), 0) : 0;
  return { id: P.id, name: P.name, what: P.what, applies, tier, rungs, next: applies ? rungs.find(r => r.tier > tier && !r.ok && !(r.aside && r.aside(c))) || null : null };
}

/**
 * The parts of a pillar ('health' or 'hygiene'; every part when none is named), and its grade: the lowest tier among the parts that
 * apply. toNext: how far the pillar is to the tier above its grade, as the share of its parts already there (0 to 99; 100 at the top).
 */
export function read(c, said, pillar) {
  const parts = PARTS.filter(p => !pillar || p.pillar === pillar).map(p => readPart(p.id, c, said)), on = parts.filter(p => p.applies), grade = on.length ? Math.min(...on.map(p => p.tier)) : 0;
  const above = on.filter(p => p.tier > grade).length;
  return { parts, grade, weak: on.filter(p => p.tier === grade).map(p => p.id), toNext: grade >= 5 ? 100 : on.length ? Math.min(99, Math.floor(above / on.length * 100 + 1e-9)) : 0 };
}

/** The days of the rank held and of the next one, from the ladder's own lengths. levels: [{ n, days }]. passed: the last level passed. */
export function spans(levels, passed) {
  const L = (levels || []).filter(x => x.days > 0), held = Math.max(FLOOR, ...L.filter(x => x.n <= (Number(passed) || 0)).map(x => x.days), 0);
  const up = L.map(x => x.days).filter(d => d > held).sort((a, b) => a - b);
  return { held, next: up.length ? up[0] : held };
}
