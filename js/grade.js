// Grading a piece from what is known about it. A piece stands on a ladder: a loadout's own (loadout.js) for what is carried, or
// one for pieces kept at home (ladders.js). Each rung above makeshift has checks, and every check reads a fact: the piece's own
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
// The lines of round four (docs: the research document). Where a standard gives a figure it is the standard's; the rest are the
// app's own and are said to be: a night for a fan, the low end and the middle of tested tarps, wheels between the small ones a
// tester saw struggle and the large ones that rolled.
export const FIRE_KG = 1.8, TARP_GSM = 170, TARP_MM = 2000, TARP_TIES = 8, TARP_PRO_MM = 3000, NET_MESH = 156, FAN_HOURS = 8, WHEEL_CM = 20;
const HOME_KIT = { extinguisher: 'extinguisher', tarp: 'tarp', blanket: 'bedding', net: 'net', fan: 'fan', trolley: 'trolley', drybag: 'drybag' };
const UL_B = [1, 2, 5, 10, 20, 30, 40, 60, 80, 120, 160, 240, 320, 480, 640];
/**
 * Whether a fire rating is the minimum for a home: 2-A:10-B:C on the North American scale, 13A on the European one. The scales
 * are told apart by how the rating is written and by its B number, which the two never share. null when it cannot be read.
 */
export const fireOK = r => { const m = /(\d+)\D+(\d+)/.exec(String(r || '')); if (!m) return null; const a = Number(m[1]), b = Number(m[2]); return /-A:/.test(String(r)) || UL_B.includes(b) ? a >= 2 && b >= 10 : a >= 13; };
/** The ladder a piece is graded on: { where: 'lo' | 'home', id }, or null for a piece no ladder tests facts about. */
export function ladderFor(it) {
  if (!it) return null;
  if (it.area === 'power') return it.type === 'light' ? (LANTERNS.includes(it.kind) ? { where: 'home', id: 'lantern' } : { where: 'lo', id: 'light' })
    : it.type === 'station' ? { where: 'home', id: 'station' } : it.type === 'powerbank' ? { where: 'lo', id: 'power' } : null;
  if (it.area === 'water' && it.type === 'treatment') return { where: 'home', id: 'treatment' };
  // Kit that fills a slot of a loadout and whose rungs are facts on a label or a page: a watch, eyewear, a radio.
  if (it.area === 'kit') {
    const k = it.kind, s = it.spec || {};
    if (k === 'watch') return { where: 'lo', id: 'watch' };
    if (k === 'eyewear') return { where: 'lo', id: 'eyes' };
    if (k === 'masks') return { where: 'lo', id: 'mask' };
    // A radio that talks is graded on the contact ladder of the loadout; one that only listens, on the receiver's.
    if (RADIOS.includes(k)) return k === 'walkie' || [s.ham, s.licfree, s.sat].some(known) ? { where: 'lo', id: 'radio' } : { where: 'home', id: 'receiver' };
    // An alarm is graded by what it detects, once that is said; one that detects both, on the smoke ladder with the other checks added.
    if (k === 'alarm') return it.det === 'co' ? { where: 'home', id: 'coalarm' } : it.det === 'smoke' || it.det === 'both' ? { where: 'home', id: 'smoke' } : null;
    return HOME_KIT[k] ? { where: 'home', id: HOME_KIT[k] } : null;
  }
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
const count = (vs, n, words) => [vs.filter(known).length >= n ? true : null, words];
const SLEEP = 'that it sounds when you press its button, with one in every bedroom and outside where you sleep', ROLLS = 'that it rolls with your heaviest container on it';
const shut = s => (known(s.zipseal) && !known(s.rolltop) ? 'that its zip is pulled fully shut' : 'that you roll it three times');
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
    // ladder from going backwards on what Essential already gives, a watch that runs for months.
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
  // Round four: a respirator. The rungs are kinds of mask, so a higher kind passes the checks of a lower one: an escape hood is
  // not asked for head straps. A half mask is a NIOSH respirator with straps, which is the Rated rung; the top rung is a hood and
  // a half mask carried together, which only the slot can see (together(), below).
  'lo:mask': {
    loose: () => ({ checks: [], you: '' }),
    n95: (it, s) => ({ checks: [], you: 'that it is still sealed in its pack' }),
    straps: (it, s) => ({ checks: [any([s.niosh, s.hoodstd], 'a NIOSH approval number (TC-84A)'), any([s.straps, s.halfmask, s.hoodstd], 'two head straps, not ear loops')], you: 'that it seals on your own face' }),
    hood: (it, s) => ({ checks: [has(s.hoodstd, 'a fire escape hood to EN 403 or ASTM E2952')], you: 'that it is sealed and in date' }),
    reusable: () => ({ checks: [[null, 'a reusable half mask with P100 filters, carried with the hood']], you: '' }),
  },
  // Round four: pieces kept at home. Every check is a fact a page can state.
  // What only the household can check is said on every rung: a higher rung never hides the check that matters most.
  'home:extinguisher': {
    any: () => ({ checks: [], you: 'that its gauge is in the green' }),
    abc: (it, s) => ({ checks: [[known(s.fclass) ? s.fclass === 'ABC' : known(s.frating) ? true : null, 'a mark for A, B and C fires'], has(s.fcert, 'a named lab’s certification'),
      [known(s.frating) ? fireOK(s.frating) : known(s.agent) ? num(s.agent) >= FIRE_KG : null, 'about 2 kg of powder or more: rated 2-A:10-B:C or 13A']], you: 'that its gauge is in the green' }),
    metal: (it, s) => ({ checks: [has(s.refill, 'that it can be refilled'), has(s.mvalve, 'a metal valve'), has(s.bracket, 'a wall bracket')], you: 'that its gauge is in the green, and it hangs on your way out, not above the stove' }),
  },
  // An alarm that detects both must pass both sets: it is graded on the smoke ladder with the carbon monoxide checks added.
  'home:smoke': {
    any: () => ({ checks: [], you: 'that it sounds when you press its button' }),
    listed: (it, s) => ({ checks: [has(s.sstd, 'its smoke standard: UL 217 or EN 14604'), any([s.sealed10, s.hardwired], 'a battery sealed for 10 years, or mains with a backup'),
      ...(it.det === 'both' ? [has(s.costd, 'its carbon monoxide standard: UL 2034 or EN 50291'), has(s.coeol, 'an end-of-life signal')] : [])], you: SLEEP }),
    newer: (it, s) => ({ checks: [[known(s.s8) || s.sensor === 'dual' ? true : null, 'the newer fire tests (UL 217 8th edition or later), or both kinds of sensor'],
      ...(it.det === 'both' ? [has(s.codisp, 'a display of the carbon monoxide level')] : [])], you: SLEEP }),
    linked: (it, s) => ({ checks: [has(s.linked, 'a link to your other alarms')], you: 'that all of them sound when you press one' }),
  },
  'home:coalarm': {
    any: () => ({ checks: [], you: 'that it carries a maker’s name you can check, and sounds when tested' }),
    listed: (it, s) => ({ checks: [has(s.costd, 'its standard: UL 2034 or EN 50291'), has(s.coeol, 'an end-of-life signal'), has(s.cobatt, 'a battery or a battery backup')], you: 'that its date has not passed' }),
    display: (it, s) => ({ checks: [has(s.codisp, 'a display of the level'), has(s.copeak, 'a peak memory')], you: 'that it is kept where you would cook, and where you sleep' }),
  },
  'home:receiver': {
    any: () => ({ checks: [], you: 'that it has its cells, or is charged' }),
    two: (it, s) => ({ checks: [count([s.aa, s.rech, s.crank, s.solar], 2, 'two ways to power it'), has(s.ant, 'a telescoping antenna')], you: 'that it has its cells, or is charged' }),
    three: (it, s) => ({ checks: [count([s.aa, s.rech, s.crank, s.solar], 3, 'three ways to power it'), has(s.usb_out, 'a USB socket that charges a phone')], you: 'that it has its cells, or is charged' }),
    beyond: (it, s) => ({ checks: [any([s.sw, s.wx], 'shortwave, or an alert band')], you: 'that you have found your stations on it' }),
  },
  'home:tarp': {
    any: () => ({ checks: [], you: 'that there is cord with it' }),
    built: (it, s) => ({ checks: [[(known(s.gsm) && num(s.gsm) >= TARP_GSM) || (known(s.hh) && num(s.hh) >= TARP_MM) ? true : known(s.gsm) || known(s.hh) ? false : null, `${TARP_GSM} g/m² or more, or a water column of ${TARP_MM.toLocaleString('en-US')} mm or more`],
      [known(s.bands) || (known(s.ties) && num(s.ties) >= TARP_TIES) ? true : known(s.ties) ? false : null, `reinforced bands, or ${TARP_TIES} tie points or more`]], you: 'that it covers all of you: 3.5 m² of floor each' }),
    sealed: (it, s) => ({ checks: [has(s.seams, 'sealed seams'), least(s.hh, TARP_PRO_MM, `a water column of ${TARP_PRO_MM.toLocaleString('en-US')} mm or more`)], you: 'that it covers all of you: 3.5 m² of floor each' }),
  },
  'home:bedding': {
    any: () => ({ checks: [], you: 'one for each of you' }),
    rated: (it, s) => ({ checks: [has(s.bagstd, 'a rating tested to ISO 23537 or EN 13537'), has(s.comfort, 'its comfort temperature')], you: 'that its comfort temperature is at or below your coldest night, and that there is a mat under it' }),
  },
  'home:net': {
    any: () => ({ checks: [], you: 'that it has no holes and reaches the floor' }),
    mesh: (it, s) => ({ checks: [[known(s.treated) || (known(s.mesh) && num(s.mesh) >= NET_MESH) ? true : known(s.mesh) ? false : null, `a mesh of ${NET_MESH} holes per square inch or finer, or a treated net`]], you: 'a way to hang it where you sleep' }),
    treated: (it, s) => ({ checks: [has(s.treated, 'an insecticide treatment'), has(s.whopq, 'a place on the WHO list')], you: 'a way to hang it where you sleep' }),
  },
  // A fan with power that swaps passes the night: it runs as long as there is another bank, another set of cells, another battery.
  'home:fan': {
    any: () => ({ checks: [], you: 'that it runs' }),
    night: (it, s) => ({ checks: [[[s.usbpow, s.aa, s.swap].some(known) ? true : known(s.fan_h) ? num(s.fan_h) >= FAN_HOURS : null, `${FAN_HOURS} hours or more on its lowest speed`]], you: 'that you feel it across the bed' }),
    swap: (it, s) => ({ checks: [any([s.usbpow, s.aa, s.swap], 'power you can swap: any power bank, cells you stock, or a battery that comes out')], you: 'that you feel it across the bed' }),
  },
  'home:trolley': {
    any: () => ({ checks: [], you: 'that its wheels turn' }),
    load: (it, s) => ({ checks: [has(s.load, 'the load it is rated to carry')], you: ROLLS }),
    rough: (it, s) => ({ checks: [[known(s.six) || known(s.stairs) || (known(s.wheel) && num(s.wheel) >= WHEEL_CM) ? true : known(s.wheel) ? false : null, `wheels of ${WHEEL_CM} cm or more, or six wheels`], has(s.folds, 'that it folds')], you: ROLLS }),
    stairs: (it, s) => ({ checks: [has(s.stairs, 'wheels that climb stairs')], you: 'that you have taken it up a flight with your heaviest container' }),
  },
  'home:drybag': {
    any: () => ({ checks: [], you: 'that it closes' }),
    rolltop: (it, s) => ({ checks: [[[s.rolltop, s.zipseal, s.submersible].some(known) || (liquid(s.ip) !== null && liquid(s.ip) >= 7) ? true : null, 'a roll-top or a waterproof zip'],
      [known(s.welded) || known(s.zipseal) && known(s.submersible) ? true : null, 'welded seams']], you: shut(s) }),
    submersible: (it, s) => ({ checks: [[known(s.submersible) || (liquid(s.ip) !== null && liquid(s.ip) >= 7) ? true : liquid(s.ip) !== null ? false : null, 'a maker’s word that it can be submerged, or IPX7 or IPX8']], you: shut(s) }),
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
      : it.kind === 'ro' ? [!!it.offgrid, 'a unit that runs with no mains: by hand or on its own battery']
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
 * than Essential, which a piece nobody graded reads as), 'said' when the owner's word stands, '' when it was never graded.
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
  // A trolley: the load it is rated for, against the household's heaviest water container when full (a litre is a kilogram).
  if (it.area === 'kit' && it.kind === 'trolley') { const load = num(it.spec && it.spec.load); return load > 0 && h.heavyKg > 0 ? { have: load, unit: 'kg', heavy: h.heavyKg } : null; }
  const out = (one, unit, perDay) => (one === null || !(one > 0) || !(perDay > 0) ? null : { have: one * q, unit, perDay, days: one * q / perDay });
  if (it.area === 'power' && it.type !== 'light') return out(whGives(it), 'Wh', h.whDay);
  if (it.area === 'water' && it.type === 'treatment') return out(num(it.cap), 'L', h.drinkDay);
  return null;
}

/**
 * What the pieces of one slot show together that no piece shows alone. The mask ladder's top rung is two pieces: an escape hood
 * and a reusable half mask. With a hood in the slot, a half mask whose facts show a NIOSH approval stands on that rung.
 * pieces: the slot's pieces, each on the rung it stands on. Returns them, with the rung the pair earns.
 */
export function together(thing, pieces) {
  const ps = Array.isArray(pieces) ? pieces : [], top = LO.rungOf('mask', 'reusable'), hood = LO.rungOf('mask', 'hood');
  if (thing !== 'mask' || ps.length < 2 || !top || !hood) return ps;
  const tierOf = p => { const r = LO.rungOf('mask', p && p.rung); return r ? r.tier : 0; };
  // The hood is another piece: a half mask is never its own escape hood.
  return ps.map((p, i) => (p && p.spec && known(p.spec.halfmask) && known(p.spec.niosh) && tierOf(p) < top.tier && ps.some((q, j) => j !== i && tierOf(q) >= hood.tier) ? { ...p, rung: top.id } : p));
}
