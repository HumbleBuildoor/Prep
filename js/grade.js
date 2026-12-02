// Grading a piece from what is known about it. A piece stands on a ladder: a loadout's own (loadout.js) for what is carried, or
// one for pieces kept at home (ladders.js). Each rung above Improvised has checks, and every check reads a fact: the piece's own
// figures, or its spec, which Gear intel fills from pages and labels the household confirmed. A check is shown (true), shown not
// to hold (false), or not known (null). A rung is held when all its checks are shown, and so are those of every rung below it.
// Nothing here is a judgement: no check reads a brand, a price or a review. What only the household can see (it was tried, its
// model was checked against recalls) is never assumed: each rung names it, in `you`, and it holds no rung back.
// Whether a piece is enough for this household is worked out apart (fitOf), from the household's own figures.
// Pure functions, so they can be tested in Node.

import * as LO from './loadout.js';
import * as HL from './ladders.js';
import { num, whStored, whGives } from './calc.js';

export const TIERS = LO.TIERS;
const LANTERNS = ['lantern', 'solarlight'], GAS = ['cassette', 'canister'], RADIOS = ['radio', 'walkie'];
export const WATCH_DAYS = 7;
/** The ladder a piece is graded on: { where: 'lo' | 'home', id }, or null for a piece no ladder tests facts about. */
export function ladderFor(it) {
  if (!it) return null;
  if (it.area === 'power') return it.type === 'light' ? (LANTERNS.includes(it.kind) ? { where: 'home', id: 'lantern' } : { where: 'lo', id: 'light' })
    : it.type === 'station' ? { where: 'home', id: 'station' } : it.type === 'powerbank' ? { where: 'lo', id: 'power' } : null;
  if (it.area === 'water' && it.type === 'treatment') return { where: 'home', id: 'treatment' };
  // Kit that fills a slot of a loadout and whose rungs are facts on a label or a page: a watch, eyewear, a radio.
  if (it.area === 'kit') return it.kind === 'watch' ? { where: 'lo', id: 'watch' } : it.kind === 'eyewear' ? { where: 'lo', id: 'eyes' } : RADIOS.includes(it.kind) ? { where: 'lo', id: 'radio' } : null;
  if (it.area === 'fuel' && it.type === 'stove') return GAS.includes(it.kind) ? { where: 'home', id: 'stove' } : null;      // wood, charcoal and spirit stoves stand below the line, and no fact lifts them
  return null;
}
const ladderOf = at => (at.where === 'lo' ? LO.ladder(at.id) : HL.ladder(at.id));

const known = v => v !== undefined && v !== null && v !== '' && v !== false;
/** The second digit of an IP rating: how well it keeps water out. 4 is splashes, 7 is a dunking. */
export const liquid = ip => { const m = /^IP[X\d](\d)$/.exec(String(ip || '')); return m ? Number(m[1]) : null; };
const has = (v, words) => [known(v) ? true : null, words];
const least = (v, n, words) => [known(v) ? num(v) >= n : null, words];
const any = (vs, words) => [vs.some(known) ? true : null, words];
const estimate = it => /estimate/i.test(String(it.basis || ''));
const same = (a, b) => String(a || '') === String(b || '') && !!String(a || '');
const kept = (it, items, test) => (items || []).some(x => x && !x.deleted && x.id !== it.id && x.area === 'water' && x.type === 'treatment' && (num(x.qty) || 0) > 0 && same(x.location, it.location) && test(x));

// The checks of each rung, by ladder. (it, s: its spec, c: the household) → { checks: [[state, what is missing]], you }.
const RULES = {
  'lo:power': {
    bank: () => ({ checks: [], you: 'that it takes your phone from low to full' }),
    wh: it => { const w = whStored(it); return { checks: [[w === null || estimate(it) ? null : true, 'the Wh printed on its label'], [w === null ? null : w <= LO.FLY_WH, `${LO.FLY_WH} Wh or less`]], you: 'its model number against open recall lists' }; },
    fast: (it, s) => ({ checks: [has(s.pd_w, 'USB-C Power Delivery, with its watts'), has(s.two_out, 'two devices at once')], you: 'that its watts match what your devices take, and its cables are with it' }),
    sealed: (it, s) => ({ checks: [least(liquid(s.ip), 7, 'a rating against a dunking (IPX7 or better)'), least(s.gives_pct, 80, 'a measured run-down of 80% or more')], you: '' }),
  },
  'lo:light': {
    torch: () => ({ checks: [], you: 'that it is charged, or has a spare cell with it' }),
    fl1: (it, s) => ({ checks: [has(s.lumens, 'its lumens'), any([s.runtime, s.low_h], 'its run time'), least(liquid(s.ip), 4, 'a water rating (IPX4 or better)')], you: '' }),
    headlamp: (it, s) => ({ checks: [[it.kind === 'headlamp' ? true : null, 'hands-free: a headlamp, or a clip or stand'], has(s.low_h, 'a low mode, with its run time'), any([s.usb_c, s.aa, s.dual], 'USB-C charging or common cells'), has(s.lock, 'a lock')], you: '' }),
    held: (it, s) => ({ checks: [has(s.regulated, 'regulated output'), has(s.dual, 'two kinds of cell'), least(liquid(s.ip), 7, 'a rating against a dunking (IPX7 or better)'), has(s.drop_m, 'a drop rating')], you: '' }),
  },
  'lo:watch': {
    any: () => ({ checks: [], you: 'that it runs without the phone' }),
    tough: (it, s) => ({ checks: [least(s.wr, 100, 'water resistance of 100 m (10 bar) or more')], you: 'that you can read it in the dark' }),      // a watch marked DIVER’S is rated to 100 m or more by its own standard
    // The battery line is the app's own: a week sits between a smartwatch's day or two and an outdoor watch's weeks, and keeps the
    // ladder from going backwards on what Basic already gives, a watch that runs for months.
    sensor: (it, s) => ({ checks: [any([s.gps, s.abc], 'GPS built in, or a compass, barometer and altimeter'), [known(s.solar) || (known(s.batt_d) && num(s.batt_d) >= WATCH_DAYS) ? true : known(s.batt_d) ? false : null, `a battery of ${WATCH_DAYS} days or more, or solar charging`]], you: 'that it can lead you back the way you came' }),
    sat: (it, s) => ({ checks: [has(s.sat, 'an SOS by satellite')], you: 'that its plan is paid up, and its service covers where you are' }),
  },
  'lo:eyes': {
    wrap: () => ({ checks: [], you: 'that it wraps round the sides and blocks UV' }),
    z87: (it, s) => ({ checks: [any([s.z87, s.milspec], 'an impact rating: Z87+')], you: '' }),      // the military test is the harder one
    sealed: (it, s) => ({ checks: [has(s.seal, 'a foam seal, or a goggle'), has(s.antifog, 'anti-fog lenses'), has(s.lenses, 'clear and dark lenses')], you: '' }),
    ballistic: (it, s) => ({ checks: [has(s.milspec, 'a military ballistic rating')], you: 'your prescription in it, if you wear one' }),
  },
  // A radio's rungs are kinds of radio, so a higher kind passes the lower checks: a satellite messenger is not asked for a licence-free band.
  'lo:radio': {
    fm: () => ({ checks: [], you: 'that it has spare cells, or a crank' }),
    pair: (it, s) => ({ checks: [any([s.licfree, s.ham, s.sat], 'a licence-free band, such as PMR446 or FRS')], you: 'that there are two, and they carry your country’s approval label' }),
    ham: (it, s) => ({ checks: [any([s.ham, s.sat], 'an amateur band')], you: 'the licence, before you transmit' }),
    sat: (it, s) => ({ checks: [has(s.sat, 'an SOS or messages by satellite, or a 406 MHz beacon')], you: 'that its plan is paid up, or the beacon is registered' }),
  },
  'home:station': {
    any: it => ({ checks: [has(num(it.cap), 'its watt-hours')], you: it.tested === true ? '' : 'that it runs your essentials: try it once' }),
    stated: (it, s) => ({ checks: [has(s.out_w, 'its steady watts'), has(s.cells, 'the kind of cell'), has(s.cycles, 'its cycle life')], you: 'what it really gives: run it down once and note the watt-hours' }),
    lfp: (it, s, c) => ({ checks: [[known(s.cells) ? s.cells === 'LFP' : null, 'LFP cells'], ...(c.needW > 0 ? [least(s.out_w, c.needW, `steady output above your biggest kept-on device (${Math.round(c.needW)} W)`)] : []),
      has(s.surge_w, 'its surge watts'), any([s.solar_w, s.car_in], 'a panel or a car socket to refill it')], you: 'that you own the panel or car lead, and have tried it' }),
    // A day of sun against a day of use needs the sun at the household's own place, which the app does not read yet: not known, never guessed.
    sun: () => ({ checks: [[null, 'a day of sun that puts back a day of your use (the app cannot work this out yet)']], you: '' }),
  },
  'home:stove': {
    gas: it => ({ checks: [], you: it.tested === true ? 'that your pans are within the size its maker allows' : 'that it lights: cook on it once' }),
    safe: (it, s) => ({ checks: [has(s.cert, 'a certification mark'), has(s.cutoff, 'a cut-off for an overheated can'), has(s.burn, 'its burn rate')],
      you: 'that your pans are within the size its maker allows, and that a battery carbon monoxide alarm is kept where you would cook' }),
  },
  'home:lantern': {
    any: () => ({ checks: [], you: 'that it is charged, or has its cells' }),
    stated: (it, s) => ({ checks: [has(s.lumens, 'its lumens'), any([s.runtime, s.low_h], 'its run time')], you: '' }),
    lasts: (it, s) => ({ checks: [has(s.low_h, 'a low level, with its run time'), any([s.aa, s.dual, s.crank, s.solar], 'cells you can replace, or a second way to charge')], you: 'that its low level lasts your nights' }),
    refills: (it, s) => ({ checks: [any([s.crank, s.solar], 'a hand crank or a panel'), has(s.usb_out, 'a USB socket that charges a phone')], you: '' }),
  },
  'home:treatment': {
    two: it => ({ checks: [has(it.kind, 'what it is: a filter, tablets, a purifier or a UV pen')], you: '' }),
    three: (it, s, c) => ({ checks: [it.kind === 'purifier' || it.kind === 'uv' ? [true, '']
      : it.kind === 'filter' ? [kept(it, c.items, x => x.kind === 'tablets' && x.chem === 'clo2') ? true : null, 'chlorine dioxide tablets kept with it']
      : [it.chem === 'clo2' ? (kept(it, c.items, x => x.kind === 'filter') ? true : null) : it.chem ? false : null, it.chem === 'clo2' ? 'a filter kept with it' : 'chlorine dioxide, and a filter kept with it']],
      you: it.kind === 'uv' ? 'a pre-filter for cloudy water, and a charged battery' : '' }),
    onestep: (it, s) => ({ checks: [[it.kind === 'purifier' ? true : it.kind ? false : null, 'one piece tested for viruses too: a purifier'], any([s.std, it.proof], 'the named test it passed')], you: '' }),
    keeps: (it, s) => ({ checks: [has(s.backflush, 'a way to clean it in the field'), has(s.eol, 'it shows or stops when spent'), has(s.barrier, 'a hollow-fibre or membrane barrier')], you: '' }),
  },
};

/**
 * Where a piece stands by its facts: { where, id, L, tier, rung, next, you, looked }, or null for a piece with no ladder.
 *   tier, rung   the highest rung whose checks are all shown, with every rung below it; 0 and null when the first is not
 *   next         the first rung not held: { rung, miss: [what is missing], fails: [what is shown not to hold], unknown }; null at the top
 *   you          what only the household can check about the rung it stands on
 *   looked       whether its facts were ever looked up
 * c: the household: { needW: the watts of its biggest kept-on device, items: what it holds, for what is kept beside a piece }.
 */
export function gradeOf(it, c) {
  const at = ladderFor(it);
  if (!at) return null;
  const L = ladderOf(at), R = RULES[at.where + ':' + at.id], s = (it && it.spec) || {};
  let tier = 0, rung = null, next = null, you = '';
  for (const r of L.rungs) {
    if (r.tier < LO.BASIC || r.none || !R[r.id]) continue;
    const x = R[r.id](it, s, c || {}), miss = x.checks.filter(k => k[0] !== true);
    if (miss.length) { next = { rung: r, miss: miss.map(k => k[1]), fails: miss.filter(k => k[0] === false).map(k => k[1]), unknown: miss.some(k => k[0] === null) }; break; }
    tier = r.tier; rung = r; you = x.you || '';
  }
  return { where: at.where, id: at.id, L, tier, rung, next, you, looked: !!(it && it.spec) };
}

/**
 * The rung a carried piece stands on in a loadout: { rung, by }. by: 'facts' when its facts show more than its owner said (or
 * than Basic, which a piece nobody graded reads as), 'said' when the owner's word stands, '' when it was never graded.
 */
export function carried(thing, it) {
  const said = LO.rungOf(thing, it && it.rung), g = gradeOf(it), f = g && g.where === 'lo' && g.id === thing ? g.rung : null;
  return f && f.tier > (said ? said.tier : LO.BASIC) ? { rung: f, by: 'facts' } : { rung: said, by: said ? 'said' : '' };
}

/**
 * Whether a piece is enough for this household: { have, unit, perDay, days }, or null when the household's own figure is not
 * known. A power piece: the watt-hours it gives against the watt-hours a day the household uses. What treats water: the litres
 * it treats against the litres a day the household drinks. c: { whDay, drinkDay }.
 */
export function fitOf(it, c) {
  const q = num(it && it.qty) || 0, h = c || {};
  if (!(q > 0)) return null;
  const out = (one, unit, perDay) => (one === null || !(one > 0) || !(perDay > 0) ? null : { have: one * q, unit, perDay, days: one * q / perDay });
  if (it.area === 'power' && it.type !== 'light') return out(whGives(it), 'Wh', h.whDay);
  if (it.area === 'water' && it.type === 'treatment') return out(num(it.cap), 'L', h.drinkDay);
  return null;
}
