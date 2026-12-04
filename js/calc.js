// Pure calculations: dates, status, and the scenario readiness engine.
// No DOM and no storage in here, so this file can be unit-tested in Node.

import * as W from './water.js';
import { climateOf } from './needs.js';

export const DAY = 864e5;

export function num(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : parseFloat(v);
  return Number.isFinite(n) ? n : null;
}

const pad = n => String(n).padStart(2, '0');

/** Today's calendar date on this device, as YYYY-MM-DD. */
export function todayStr(d = new Date()) {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}

export function dayNum(s) {
  const [y, m, d] = String(s).split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY);
}

/** Whole days from today to a date. Negative when the date has passed. Null when there is no date. */
export function daysLeft(date, today) {
  return date ? dayNum(date) - dayNum(today) : null;
}

export function addMonths(date, months) {
  const [y, m, d] = String(date).split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 + Math.round(months), 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return first.getUTCFullYear() + '-' + pad(first.getUTCMonth() + 1) + '-' + pad(Math.min(d, last));
}

/** expired | eatfirst | soon | ok | nodate, from the best-before or expiry date. */
export function expiryStatus(item, s, today) {
  const d = daysLeft(item.bestBefore, today);
  if (d === null) return 'nodate';
  if (d < 0) return 'expired';
  if (d < s.eatFirstDays) return 'eatfirst';
  if (d < s.soonDays) return 'soon';
  return 'ok';
}

/** Date the next check or recharge is due, or '' when the item has no check interval. */
export function checkDue(item) {
  const every = num(item.checkEveryMonths);
  if (!every) return '';
  const base = item.lastChecked || String(item.createdAt || '').slice(0, 10);
  return base ? addMonths(base, every) : '';
}

/** The earlier of the expiry date and the next check. */
export function nextDue(item) {
  const a = item.bestBefore || '', b = checkDue(item);
  if (a && b) return a <= b ? { date: a, kind: 'expiry' } : { date: b, kind: 'check' };
  if (a) return { date: a, kind: 'expiry' };
  if (b) return { date: b, kind: 'check' };
  return { date: '', kind: '' };
}

/** Details an item still needs before it can count toward a scenario. */
/** Gear is something you own and use again, not something that is used up: a stove, a torch. It has no amount to count. */
export const isGear = it => !!it && ((it.area === 'fuel' && it.type === 'stove') || (it.area === 'power' && it.type === 'light'));
/** The stove kinds whose fuel the app counts, in minutes of flame. Wood, charcoal and spirit are listed but not counted yet. */
export const COUNTED_STOVES = ['cassette', 'canister'];
export const peopleOf = W.peopleOf, KIDS = W.KIDS;

export function missing(item) {
  const m = [];
  if (!item.name) m.push('name');
  const cap = num(item.cap);
  switch (item.area) {
    case 'food':
      if (num(item.kcal) === null) m.push('kcal');
      else if (!item.source) m.push('nutrition source');
      break;
    case 'water':
      if (cap === null) m.push(item.type === 'treatment' ? 'litres it treats' : 'litres');
      if (item.type === 'treatment' && !W.treatKind(item)) m.push('what it is');      // a filter, tablets, a purifier, a UV pen: each covers different germs
      break;
    case 'fuel': if (cap === null && !isGear(item)) m.push('burn time'); break;
    case 'power': if (cap === null && !isGear(item)) m.push('watt-hours'); break;
    case 'hygiene': if ((item.type === 'toiletbag' || item.type === 'nappies') && cap === null) m.push('how many in a pack'); break;
    case 'pets': if ((item.type === 'dogfood' || item.type === 'catfood') && cap === null) m.push('how long it lasts'); break;
    case 'medical':
      if (item.type === 'daily' && !(num(item.perDay) > 0)) m.push('doses a day');
      if (['daily', 'fever', 'ors'].includes(item.type) && cap === null) m.push(item.type === 'ors' ? 'sachets' : 'doses');
      break;
  }
  return m;
}

/**
 * Caps how much of the total some groups may supply (oil, sweeteners).
 * groups: [{have, cap}] where cap is a share of the final total (0.1 = 10%). A cap of 0 means no cap.
 * With one capped group this equals: used = min(have, base * cap / (1 - cap)).
 */
export function applyCaps(base, groups) {
  // Start by assuming every capped group is limited by its cap, then release the ones that are not.
  const bound = groups.map(g => g.cap > 0 && g.cap < 1);
  let total = 0;
  for (let round = 0; round <= groups.length; round++) {
    let free = base, share = 0;
    groups.forEach((g, i) => { if (bound[i]) share += g.cap; else free += g.have; });
    total = share < 1 ? free / (1 - share) : Infinity;
    let changed = false;
    groups.forEach((g, i) => { if (bound[i] && g.cap * total >= g.have) { bound[i] = false; changed = true; } });
    if (!changed) break;
  }
  const used = groups.map((g, i) => (bound[i] ? g.cap * total : g.have));
  return { total, used };
}

/**
 * Stored power used in a day, in Wh: a charge a day for each phone the household keeps going, half of that at Bare minimum
 * (low-power mode, one phone kept for news and calls), and a little for light. With no count given, one phone for each adult.
 */
/** Wh a day for the essentials alone: the phones, and a little for light. This is the floor, and what every rank is measured with. */
export function powerFloor(s) {
  const phones = Math.max(0, num(s.phones) ?? Math.round(W.peopleOf(s).adults));
  return phones * (num(s.phoneWh) ?? 18) * (W.postureOf(s) === 'bare' ? 0.5 : 1) + (num(s.otherWh) ?? 10);
}

/**
 * Wh a day. At home: the essentials and the devices the household has listed, as far as its posture keeps them on. With no
 * devices listed, its own single figure when it has given one (useWh), whatever the posture. Without either, and always away
 * from home, the essentials: nobody carries a fridge in a bag.
 */
export function powerFor(s, away) {
  if (away) return powerFloor(s);
  const dev = devicesWh(s);
  if (dev !== null) return powerFloor(s) + dev;
  const own = num(s.useWh);
  return own !== null && own > 0 ? own : powerFloor(s);
}

/** How far a household can cut back, least to most comfortable. A device is kept on from its own level upward. */
export const KEEP = ['bare', 'basic', 'comfort'];
// A power station's mains socket costs twice. Turning stored power into mains power loses a share of it, and the socket burns
// a few watts for every hour it is on, whatever is plugged in. The second cost is what sinks a small device: in one test of
// stations in 2026 a 34 W light got 49 to 70% of the watt-hours on the label, and a 380 W load got 90%. Both are counted here:
//   stored power used = the device's energy / AC_EFF + the socket's idle watts × the hours the socket is on
// With 0.9 and 19 W this gives 60% at 34 W, the middle unit of that test, and 86% at 380 W, which is the 85% that makers plan
// with. The three units in the test idle at about 11, 19 and 32 W by this sum, so 19 W is an estimate until the household gives
// its own: the figure in its station's manual, or one worked out from a run-down (idleFrom).
/** The share of a power station's energy that reaches a device on its mains socket while it runs. */
export const AC_EFF = 0.9;
/** The watts a power station burns to keep its mains socket on: the middle of three tested units, and the span between them. An estimate. */
export const IDLE_EST = 19, IDLE_SPAN = [11, 32];
/** The idle watts counted for this household: its own figure when it has given one. */
export const idleW = s => { const v = num(s && s.idleW); return v !== null && v >= 0 ? v : IDLE_EST; };
/**
 * A station's idle watts from one run-down: it held capWh, and ran a device of loadW on its mains socket for hours, from full to
 * empty. Null when the figures cannot be right: nothing given, or the device alone would have taken more than the station held.
 */
export function idleFrom(capWh, loadW, hours) {
  const c = num(capWh), w = num(loadW), h = num(hours);
  if (!(c > 0) || !(w > 0) || !(h > 0)) return null;
  const idle = c / h - w / AC_EFF;
  return idle < -0.5 ? null : Math.max(0, Math.round(idle));
}

// ---------- a power bank: what is stored in it, and what it gives ----------
// A power piece's cap is the watt-hours stored in it: the figure printed on its label, or mAh × 3.7 V when the label gives only
// mAh. A power bank does not hand all of that to a phone: some is lost stepping the voltage up and in the cable. Bench tests of
// banks measured 80 to 91% delivered, so every bank is counted at 85% of what it stores, whichever way the figure was found.
// Before 1.76 a figure worked out from mAh was saved already cut to 85%, and a printed one was not. A piece saved that way says
// so in its basis ("× 0.85 ="), and is read as what it gives.
/** The volts a power bank's cells are taken at when its label gives only mAh. */
export const MAH_VOLTS = 3.7;
/** The share of the watt-hours stored in a power bank that reaches the device. */
export const BANK_GIVES = 0.85;
/** The watt-hours stored in a pack of so many mAh: an estimate. */
export const whOfMah = mah => Math.round((num(mah) || 0) * MAH_VOLTS / 1000);
/** The words that say where such a figure came from. */
export const mahBasis = (mah, tail) => `${(num(mah) || 0).toLocaleString('en-US')} mAh × ${MAH_VOLTS} V = ${whOfMah(mah)} Wh stored (estimate; ${tail || 'use the Wh printed on the label if there is one'}).`;
const CUT = /(\d[\d,.]*)\s*mAh\s*×\s*3\.7\s*V\s*×\s*0\.85|×\s*0\.85\s*=/;
/** The watt-hours stored in one unit of a power piece, or null: what its label reads, and what an airline goes by. */
export function whStored(it) {
  const c = num(it && it.cap);
  if (c === null) return null;
  const m = CUT.exec(String(it.basis || ''));
  if (!m) return c;
  const mah = m[1] ? num(m[1].replace(/,/g, '')) : null;
  return mah ? Math.round(mah * MAH_VOLTS / 100) / 10 : Math.round(c / BANK_GIVES * 10) / 10;
}
/**
 * The watt-hours one unit of a power piece gives to what it charges, or null. Only a power bank loses any here: a station's loss
 * is counted on the device (AC_EFF). A bank's figure is kept to the whole watt-hour: the share is known no finer than that, and
 * the same pack then gives the same however it was logged.
 */
export function whGives(it) {
  const c = num(it && it.cap);
  if (c === null) return null;
  if (CUT.test(String(it.basis || ''))) return c;
  return it.area === 'power' && it.type === 'powerbank' ? Math.round(c * BANK_GIVES) : c;
}

/**
 * The share of its rated watts a motor that cycles draws over the hours it is on, from the air the household lives in.
 * null for any other device.
 *   A fridge works against the gap between the room and its inside, about 4°C: 0.019 for each degree of that gap, and never under
 *   one third. The line passes close to three published figures: about one third in homes in the United States (a rule of thumb),
 *   0.386 measured in an office in Malaysia, and the 0.45 the same study chose for homes in Southeast Asia. None of the three
 *   states a room temperature: they are read here as 21.5°C, 25°C and 28°C. The room is taken at the average temperature of the
 *   household's hottest month, as there is no cooling in a cut.
 *   An air-con works against the gap between a hot day outside and the room: 0.087 for each degree over 25°C. One study measured
 *   0.4 with 29 to 30°C outside and 25°C inside, in an office, and used 0.6 for homes: the line gives 0.39 at 29.5°C and 0.61 at
 *   32°C. It is the rougher of the two.
 *   Until the household's climate is known: 0.4 for a fridge, between the published figures, and the study's 0.6 for an air-con.
 */
export function dutyOf(kind, s) {
  if (kind !== 'fridge' && kind !== 'aircon') return null;
  const c = climateOf(s), clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  if (kind === 'fridge') return c ? clamp(0.019 * (c.mean - 4), 1 / 3, 0.8) : 0.4;
  return c ? clamp(0.087 * (c.hot - 25), 0.1, 0.95) : 0.6;
}

/**
 * Wh a day one listed device takes from stored power. d: { w, h, duty?, wh?, n?, usb? }. wh, when given, is its Wh a day outright
 * (a fridge's label, say). For a fridge or an air-con the share of its rated watts it draws comes from the household's climate (s). A device on a mains socket costs more
 * than it uses, because the power station has to make mains power; one on USB or DC is counted as it is. What the socket burns
 * for being on is not in this figure: it is counted once for the household (idleWh).
 */
export function deviceWh(d, s) {
  if (!d) return 0;
  const duty = dutyOf(d.kind, s) ?? num(d.duty) ?? 1;
  const own = num(d.wh), raw = own !== null ? own : (num(d.w) || 0) * (num(d.h) || 0) * duty;
  return Math.max(0, raw) * Math.max(1, Math.round(num(d.n) || 1)) / (d.usb ? 1 : AC_EFF);
}

/**
 * Wh a day for the devices the household would keep running at a posture (its own, unless one is given), on top of the
 * essentials. null when it has listed no devices.
 */
export function devicesWh(s, posture) {
  const list = s && Array.isArray(s.devices) ? s.devices : [];
  if (!list.length) return null;
  const at = KEEP.indexOf(posture || W.postureOf(s));
  return list.reduce((x, d) => x + (Math.max(0, KEEP.indexOf(d.keep)) <= at ? deviceWh(d, s) : 0), 0) + idleWh(s, posture);
}
/** The wall-plug devices kept on at a posture (the household's own, unless one is given). */
const plugged = (s, posture) => { const at = KEEP.indexOf(posture || W.postureOf(s)); return (s && Array.isArray(s.devices) ? s.devices : []).filter(d => d && !d.usb && Math.max(0, KEEP.indexOf(d.keep)) <= at); };
/**
 * The hours a day the mains socket is on at a posture. The app does not know when each device runs, so it counts them one after
 * another, and never more than a day: a household that runs them together and switches the socket off does better than this.
 */
export const socketHours = (s, posture) => Math.min(24, plugged(s, posture).reduce((x, d) => x + Math.max(0, Math.min(24, num(d.h) ?? 24)), 0));
/** Wh a day the mains socket burns for being on, at a posture. 0 with nothing on a wall plug. */
export const idleWh = (s, posture) => idleW(s) * socketHours(s, posture);
/**
 * The device that would save the most stored power on USB or DC, among those that can be run that way with a lead (DC):
 * { d, save (Wh a day) }, or null. kinds: the device kinds that take such a lead.
 */
export function usbSaver(s, kinds, posture) {
  const now = devicesWh(s, posture);
  if (now === null) return null;
  let best = null;
  for (const d of plugged(s, posture)) {
    if (!(kinds || []).includes(d.kind)) continue;
    const save = now - devicesWh({ ...s, devices: s.devices.map(x => (x === d ? { ...x, usb: true } : x)) }, posture);
    if (save > 0.5 && (!best || save > best.save)) best = { d, save };
  }
  return best;
}

// ---------- long-life food and heat ----------
// Long shelf lives are quoted for a room at 24°C or cooler (the home storage guidance of the Church of Jesus Christ of Latter-day
// Saints; food scientists at Brigham Young University call temperature the most important factor). A table from Utah State
// University's extension service halves the life for about every 6°C above that. So in a warm room a long-life food is due to be
// eaten and replaced sooner than its date. This moves the day to rotate it, and nothing else: the food still counts in full until
// its own date, because the date is the maker's and the heat is an estimate.
/** A food logged with five years or more to its date was bought to keep: that is long-life food here. */
export const LONG_LIFE_DAYS = 1826;
export const COOL_C = 24, HALF_C = 6;
/** Whether an item is long-life food: its date is five years or more after the day it was logged. */
export function longLife(it, today) {
  if (!it || it.area !== 'food' || !it.bestBefore) return false;
  const from = String(it.createdAt || '').slice(0, 10) || today;
  return !!from && dayNum(it.bestBefore) - dayNum(from) >= LONG_LIFE_DAYS;
}
/**
 * The room long-life food is kept in: { said ('yes' it is cooled, 'no' it is not, '' not said), tempC (the average of the
 * household's hottest month, or null until its climate is known), warm (not cooled, and over 24°C), factor (the share of a shelf
 * life that is left in that room: 1 unless warm), speed (how many times faster food ages there) }.
 */
export function foodRoom(s) {
  const said = s && (s.foodCool === 'yes' || s.foodCool === 'no') ? s.foodCool : '', c = climateOf(s), tempC = c ? c.mean : null;
  const warm = said === 'no' && tempC !== null && tempC > COOL_C, factor = warm ? Math.pow(0.5, (tempC - COOL_C) / HALF_C) : 1;
  return { said, tempC, warm, factor, speed: 1 / factor };
}
/** The day to rotate a long-life food by, in a warm room: earlier than its date, by the room's factor. '' when its own date stands. */
export function rotateBy(it, s, today) {
  const room = foodRoom(s);
  if (!room.warm || !longLife(it, today)) return '';
  const from = String(it.createdAt || '').slice(0, 10) || today, span = dayNum(it.bestBefore) - dayNum(from);
  const t = new Date((dayNum(from) + Math.round(span * room.factor)) * 86400000);
  return t.getUTCFullYear() + '-' + String(t.getUTCMonth() + 1).padStart(2, '0') + '-' + String(t.getUTCDate()).padStart(2, '0');
}

/** kcal per adult a day. Bare minimum eats the survival ration; Basic and Comfortable eat the standard one. */
export function kcalFor(scn, s) {
  if (scn.ration === 'active') return num(s.kcalActive) || 0;
  return (W.postureOf(s) === 'bare' ? num(s.kcalSurvival) : num(s.kcalStandard)) || 0;
}

/**
 * Whether an item is kept away from home: at a safe house, or in a get-home bag, which lives at work or in the car.
 * It is not at hand at home, so only a scenario that names its place counts it.
 */
export function elsewhere(item, s) {
  const k = s && s.situation && s.situation.kinds;
  return !!(k && item && item.location && (k[item.location] === 'safehouse' || k[item.location] === 'gethome'));
}

// What is used up by being used: water (not a filter or tablets), food, pet food, cooking fuel (not the stove) and stored power (not a light).
const SUPPLY = { water: t => t !== 'treatment', food: () => true, pets: () => true, fuel: t => t !== 'stove', power: t => t !== 'light' };
let bagAt = (loc, s) => { const k = s && s.situation && s.situation.kinds; return !!(k && k[loc] === 'bag'); };
/** The app knows more ways a location can be a grab bag than its recorded kind (its starting name, a leaving scenario). It says so here. */
export function bagsAre(fn) { bagAt = fn; }
/**
 * Whether an item is held back in a grab bag as a reserve for leaving. Only once the household has said its bags are a reserve
 * (bagReserve): then the supplies in a bag are the bag's own and are not counted at home, so the same litre is not counted once
 * for staying and once for leaving. Gear in a bag (a light, a filter, a stove) is not used up by being used, and still counts at home.
 */
export function reserved(item, s) {
  if (!s || s.bagReserve !== true || !item || !item.location) return false;
  const f = SUPPLY[item.area];
  return !!f && f(item.type) && bagAt(item.location, s);
}
/** Whether an item is at hand at home: not kept somewhere else, and not held back in a grab bag. */
export const atHome = (item, s) => !elsewhere(item, s) && !reserved(item, s);

function usable(item, scn, s, today) {
  if (item.deleted) return false;
  if (!((num(item.qty) || 0) > 0)) return false;
  if (Array.isArray(scn.locations) && scn.locations.length) { if (!scn.locations.includes(item.location)) return false; }
  else if (elsewhere(item, s) || reserved(item, s)) return false;      // kept at a safe house, or held back in a grab bag: only a scenario that names the place counts it
  if (W.tabsOff(item, today)) return false;          // chlorine past its date never counts: tablets by the pack, bleach a year from the day it was logged
  const d = daysLeft(item.bestBefore, today);
  if (d !== null && d < 0) {
    if (item.area === 'medical') return false;       // medicine past its expiry never counts
    if (!s.countExpired) return false;
  }
  return true;
}

const stock = arr => arr.reduce((a, it) => a + (num(it.qty) || 0) * (num(it.cap) || 0), 0);

function line(key, label, have, unit, perDay, extra) {
  return Object.assign({ key, label, have, unit, perDay, days: perDay > 0 ? have / perDay : Infinity }, extra || {});
}

function need(id, name, lines, target, extra) {
  // Lines marked essential:false are shown for information but never limit the need.
  // Lines marked soft (washing water) do not set the days either, but a shortfall is still a gap to close.
  let limit = null;
  for (const l of lines) if (l.essential !== false && !l.soft && (!limit || l.days < limit.days)) limit = l;
  return Object.assign({ id, name, lines, days: limit ? limit.days : Infinity, limit, target }, extra || {});
}

/** Days of a scenario that one need covers: its own days while it is short, and at least the whole scenario once its own target is met. */
export const cover = (n, target) => (n.days < n.target ? n.days : Math.max(n.days, target));

/**
 * What there is to cook on in a scenario, from how the household says it cooks.
 *   kitchen: the normal hob works, so cooking and boiling are not limited by stored fuel.
 *   stove:   a portable stove can be used: it is owned, and there is somewhere ventilated to stand it.
 * Whatever has not been answered is taken as the worse case, and flagged (assumed).
 */
export function heatFor(scn, a, stoves) {
  a = a || {};
  if (scn.place === 'away') return { kitchen: false, stove: true, owns: true, assumed: false };     // on the move, whatever fuel is carried
  const how = [].concat(a.cooking || []), gas = how.includes('mains') || how.includes('cylinder');
  // A stove is owned when one is listed as gear, or, from before gear lists, when the questionnaire says so.
  const owns = a.stove === 'yes' || how.includes('portable') || (stoves || []).some(it => !it.deleted && COUNTED_STOVES.includes(it.kind));
  const stove = owns && (a.stoveWhere === 'balcony' || a.stoveWhere === 'window');
  if (scn.grid) return { kitchen: true, stove, owns, assumed: false };
  // Power is off. A gas hob still cooks if it lights without mains; an electric or induction one does not.
  const kitchen = gas && a.hobNoMains === 'yes';
  return { kitchen, stove, owns, assumed: !kitchen && (!how.length || (gas && a.hobNoMains !== 'no')) };
}

// Days of meals a household says its fridge and freezer hold on a normal day.
const FRESH_DAYS = { none: 0, some: 1.5, more: 4, week: 7 };

/**
 * Works out how many days one scenario is covered for, need by need.
 * scn: { days, place:'home'|'away', tap, tapState?:'unsafe', grid, shops, ration:'household'|'active', locations?, petsAlong?, real?, share? }
 *   share (0 to 1): the part of the household provided for, for a bag that carries its own share. Everything else assumes the whole household.
 * s.situation.answers (the questionnaire) feeds the water and cooking rules: see water.js and heatFor.
 * Each need carries its own target: food, fuel and pet food are only needed for the days the shops cannot be counted on.
 * labelOf(area, type) is optional and only used for display names of hygiene types.
 */
export function evaluate(scn, items, s, today, labelOf) {
  // share: the part of the household this scenario provides for. One bag of two carries half of everything: half the people, half the pets.
  const share = num(scn.share) > 0 && num(scn.share) < 1 ? num(scn.share) : 1;
  const pp = W.peopleOf(s), adults = pp.food * share;             // food and protein by adult shares: children count by age
  const dogs = Math.max(0, num(s.dogs) || 0) * share, cats = Math.max(0, num(s.cats) || 0) * share, pets = dogs + cats;
  const away = scn.place === 'away';
  const target = num(scn.days) || 0;
  const a = (s.situation && s.situation.answers) || {};
  const inScope = items.filter(it => usable(it, scn, s, today));
  const by = area => inScope.filter(it => it.area === area);
  // Open shops are not counted on at the start of an event, when everyone else is buying. Live, they are as reported.
  const noShop = away || !scn.shops ? target : scn.real ? 0 : Math.min(target, Math.max(0, num(s.noResupplyDays) ?? 3));
  const needFood = noShop > 0;
  const heat = heatFor(scn, a, by('fuel').filter(isGear));
  const petsIn = pets > 0 && (!away || scn.petsAlong !== false);
  let needs = [];

  const fuel = by('fuel').filter(it => !isGear(it));
  const fuelHave = stock(fuel);
  const cooking = flameFrom(items, s, today, kcalFor(scn, s)), flame = cooking.min;
  const minPerL = Math.max(0, num(s.boilMinPerL) ?? 4);

  // Water: drinking sets the days. Washing is counted beside it and never spends water the drinking needs.
  // Fuel boils water before it cooks food, so the water plan is told how much the fuel in reach could boil.
  const w = by('water');
  const boil = heat.kitchen ? Infinity : heat.stove && !away && minPerL > 0 ? fuelHave / minPerL : 0;
  const wo = { pets: petsIn ? pets : 0, target, boil, share, rainL: W.rainDay(s.rain, a.rainM2, today) };
  const wp = W.plan(scn, w, s, a, wo);
  if (wp.needed) {
    const wl = (key, label, days, perDay, extra) => Object.assign({ key, label, have: Number.isFinite(days) ? days * perDay : Infinity, unit: 'L', perDay, days }, extra || {});
    // In the bags, what is short is the rest of the first day's water (short) and a way to treat water for the days after (treatShort).
    // treatGap says why what is in the bag does not count: a filter alone, tablets alone, a piece that has not said what it is.
    const cr = wp.carry, bag = cr ? { short: Math.max(0, cr.day - cr.have), treatShort: wp.drinkDays >= target ? 0 : Math.max(0, cr.treatNeed - cr.treat), treatGap: wp.safe.gap } : null;
    const lines = [wl('water', 'Drinking water', wp.drinkDays, wp.D, bag)];
    if (wp.washCounted) lines.push(wl('wash', 'Washing water', wp.washDays, wp.W, { soft: true }));
    if (wp.flushCounted) lines.push(wl('flush', 'Toilet flushing', wp.flushDays, wp.T, { soft: true }));
    needs.push(need('water', 'Water', lines, target, { logged: w.length > 0 || wp.drinkDays > 0, info: wp }));
  }
  const boilMin = wp.needed ? wp.boiledL * minPerL : 0;          // flame spent making water safe, within the scenario
  const cookFuel = Math.max(0, fuelHave - boilMin);

  if (needFood) {
    const D = adults * kcalFor(scn, s);
    const f = by('food');
    const sweetCap = num(s.sweetCap) || 0;
    let oil = 0, sweet = 0, cook = 0, rest = 0, protein = 0, cookProtein = 0, noKcal = 0;
    for (const it of f) {
      const q = num(it.qty) || 0, k = num(it.kcal);
      if (k === null) noKcal++;
      const kc = q * (k || 0), pr = q * (num(it.protein) || 0);
      if (it.category && it.category === s.oilCategory) { oil += kc; protein += pr; }
      else if (sweetCap > 0 && it.category && it.category === s.sweetCategory) { sweet += kc; protein += pr; }
      else if (it.needsCooking) { cook += kc; cookProtein += pr; }
      else { rest += kc; protein += pr; }
    }
    // Food that must be cooked counts only for the days there is heat to cook it and water to cook it in.
    const heatDays = heat.kitchen ? Infinity : heat.stove ? (flame > 0 ? cookFuel / flame : Infinity) : 0;
    let waterDays = Infinity;
    if (!away && wp.needed && wp.washCounted) {
      // At Bare minimum there is no washing water to cook with, so food is cooked with part of the drinking water: the water ends up
      // in the food, and the survival figures for drinking count drinking and food together. So cooking lasts as long as drinking water does.
      // Above Bare minimum, cooking shares the washing water, and a pool cannot stand in for that.
      const pool = [].concat(a.source || []).includes('pool');
      waterDays = wp.posture === 'bare' ? wp.drinkDays : pool ? W.plan(scn, w, s, { ...a, source: [].concat(a.source || []).filter(x => x !== 'pool') }, wo).washDays : wp.washDays;
    }
    const cookDays = Math.min(heatDays, waterDays);
    const cookUsable = Number.isFinite(cookDays) ? Math.min(cook, cookDays * D) : cook;
    protein += cook > 0 ? cookProtein * (cookUsable / cook) : cookProtein;      // protein in food that cannot be cooked does not count either
    // What is in the fridge and freezer: all of it with the power on, a day or two of it (cooked as it thaws) with the power off.
    const est = away ? 0 : FRESH_DAYS[a.fridgeDays] || 0;
    const freshDays = scn.grid ? est : heat.kitchen || heat.stove ? Math.max(0, Math.min(est, a.freezerFull === 'full' ? 2 : 1) - (num(scn.offFor) || 0)) : 0;
    const fresh = freshDays * D;
    const capped = applyCaps(rest + cookUsable + fresh, [{ have: oil, cap: num(s.oilCap) || 0 }, { have: sweet, cap: sweetCap }]);
    needs.push(need('food', 'Food', [
      line('kcal', 'Calories', capped.total, 'kcal', D),
      line('protein', 'Protein', protein, 'g', adults * (num(s.proteinPerDay) || 0), { essential: s.proteinLimits !== false }),
    ], noShop, { logged: f.length > 0 || fresh > 0, info: { cook, cookUsable, oil, oilUsed: capped.used[0], sweet, sweetUsed: capped.used[1], noKcal, kitchen: heat.kitchen, heat, heatDays, waterDays, fresh, freshDays, posture: wp.posture } }));
  }

  // Stored fuel is a need only where a portable stove is what cooks: boiling drinking water comes out of it first.
  if (needFood && !heat.kitchen && heat.stove && !away) {
    const perDay = flame + (noShop > 0 ? boilMin / Math.max(noShop, target) : 0);
    needs.push(need('fuel', 'Cooking fuel', [line('fuel', 'Burn time', fuelHave, 'min', perDay)], noShop, { logged: fuel.length > 0, info: { boilMin: target > 0 ? boilMin / target : 0, flame, from: cooking.from } }));
  }

  if (!scn.grid || away) {
    const p = by('power').filter(it => !isGear(it));
    needs.push(need('power', 'Power', [line('power', 'Stored power', p.reduce((a, it) => a + (num(it.qty) || 0) * (whGives(it) || 0), 0), 'Wh', powerFor(s, away) * share)], target, { logged: p.length > 0 }));
  }

  // Medicine and hygiene as scenario needs: retired. The app never switches these two areas on (settings.areas), so nothing here is
  // judged, and Home's number stays water, food and power. Health supplies are read by the Health rules instead (js/health.js),
  // which count them differently: medicine runs down by the day, and hygiene is counted in bags, not in person-days.
  if (!scn.shops || away) {
    // Every regular medicine the household has logged must be within reach in this scenario.
    const daily = items.filter(it => !it.deleted && it.area === 'medical' && (num(it.perDay) || 0) > 0);
    if (daily.length) {
      const groups = new Map();
      const keyOf = it => String(it.name || '').trim().toLowerCase();
      for (const it of daily) {
        const k = keyOf(it);
        if (!groups.has(k)) groups.set(k, { key: 'med:' + k, label: it.name, have: 0, perDay: 0 });
        const g = groups.get(k);
        g.perDay = Math.max(g.perDay, num(it.perDay));
      }
      const reach = by('medical').filter(it => (num(it.perDay) || 0) > 0);
      for (const it of reach) groups.get(keyOf(it)).have += (num(it.qty) || 0) * (num(it.cap) || 0);
      needs.push(need('medical', 'Medical', [...groups.values()].map(g => line(g.key, g.label, g.have, 'doses', g.perDay)), target, { logged: reach.length > 0 }));
    }

    const h = by('hygiene');
    const ess = Array.isArray(s.hygieneEssentials) ? s.hygieneEssentials : [];
    const types = new Map(ess.map(t => [t, 0]));
    for (const it of h) {
      const t = it.type || 'other';
      types.set(t, (types.get(t) || 0) + (num(it.qty) || 0) * (num(it.cap) || 0));
    }
    const lines = [...types.entries()].map(([t, have]) =>
      line(t, labelOf ? labelOf('hygiene', t) : t, have, 'person-days', pp.heads, { essential: ess.includes(t) }));
    if (lines.length) needs.push(need('hygiene', 'Hygiene', lines, target, { logged: h.length > 0 }));
  }

  if (petsIn && needFood) {
    const p = by('pets');
    const have = t => stock(p.filter(it => it.type === t));
    const lines = [];
    if (dogs > 0) lines.push(line('dogfood', 'Dog food', have('dogfood'), 'pet-days', dogs));
    if (cats > 0) lines.push(line('catfood', 'Cat food', have('catfood'), 'pet-days', cats));
    needs.push(need('pets', 'Pets', lines, noShop, { logged: p.length > 0 }));
  }

  if (Array.isArray(s.areas)) needs = needs.filter(n => s.areas.includes(n.id));   // areas switched off are not judged

  // The limit is the need that fails first. One that lasts its own target (food until the shops can be counted on)
  // is taken to last the scenario.
  let limiting = null;
  for (const n of needs) if (!limiting || cover(n, target) < cover(limiting, target)) limiting = n;
  const minDays = limiting ? cover(limiting, target) : Infinity;
  const ratio = target > 0 ? minDays / target : Infinity;
  const status = !needs.length || ratio >= 1 ? 'ok' : ratio >= 0.5 ? 'short' : 'bad';
  return { needs, limiting, minDays, target, ratio, status, noShop };
}

/**
 * What to add so that every scenario is covered: the largest shortfall of each line across scenarios.
 * Each gap also carries where it fails soonest (soonest, in days, with that scenario's name and target).
 * Scenarios away from home are kept apart (key ends in @away, where: 'away', locations: the bags counted):
 * what is short in the bags is closed by putting things in the bags, never by adding stock at home.
 */
export function gaps(scenarios, items, s, today, labelOf) {
  const out = new Map();
  for (const scn of scenarios) {
    const r = evaluate(scn, items, s, today, labelOf);
    for (const n of r.needs) {
      for (const l of n.lines) {
        if (l.essential === false || !(l.days < n.target)) continue;
        const short = l.short !== undefined ? l.short : n.target * l.perDay - l.have, away = scn.place === 'away';
        const key = n.id + ':' + l.key + (away ? '@away' : '');
        const g = out.get(key) || { key, line: n.id + ':' + l.key, need: n.id, needName: n.name, label: l.label, unit: l.unit, short: 0, perDay: 0, worst: '', scenarios: [], soonest: Infinity, soonestIn: '', soonestTarget: 0,
          logged: n.logged !== false, where: away ? 'away' : 'home', locations: [] };
        g.scenarios.push(scn.name);
        if (away) for (const loc of Array.isArray(scn.locations) ? scn.locations : []) if (!g.locations.includes(loc)) g.locations.push(loc);
        if (short > g.short) { g.short = short; g.worst = scn.name; g.perDay = l.perDay; }
        if (l.treatShort > (g.treatShort || 0)) { g.treatShort = l.treatShort; g.treatGap = l.treatGap || ''; }
        if (l.days < g.soonest) { g.soonest = l.days; g.soonestIn = scn.name; g.soonestTarget = n.target; }
        out.set(key, g);
      }
    }
  }
  // Drinking water first, because running out of it does harm soonest. Then whatever runs out soonest in any scenario.
  // Ties go in order of urgency: water, then food, fuel, power, medical, hygiene, pets.
  const rank = id => { const i = ['water', 'food', 'fuel', 'power', 'medical', 'hygiene', 'pets'].indexOf(id); return i < 0 ? 99 : i; };
  const first = g => (g.line === 'water:water' ? 0 : 1), place = g => (g.where === 'away' ? 1 : 0);
  return [...out.values()].sort((a, b) => place(a) - place(b) || first(a) - first(b) || a.soonest - b.soonest || rank(a.need) - rank(b.need) || a.label.localeCompare(b.label));
}

/** Plain totals of what is in stock, ignoring scenarios. today, when given, leaves chlorine past its date out of what can be made safe. */
export function totals(items, today) {
  const t = { water: 0, wash: 0, treat: 0, kcal: 0, protein: 0, fuel: 0, power: 0, rows: 0, drafts: 0, estimates: 0, uncounted: 0, byArea: {} };
  for (const it of items) {
    if (it.deleted) continue;
    const q = num(it.qty) || 0, cap = num(it.cap) || 0;
    t.rows++;
    t.byArea[it.area] = (t.byArea[it.area] || 0) + 1;
    if (missing(it).length) t.drafts++;
    if (!it.confirmed) t.uncounted++;
    if (it.area === 'food') {
      t.kcal += q * (num(it.kcal) || 0);
      t.protein += q * (num(it.protein) || 0);
      if (num(it.kcal) !== null && !['LABEL', 'ONLINE', 'GENERIC'].includes(it.source)) t.estimates++;
    } else if (it.area === 'water') { if (it.type !== 'treatment') t[it.type === 'washing' ? 'wash' : 'water'] += q * cap; }
    else if (it.area === 'fuel') t.fuel += q * cap;
    else if (it.area === 'power') t.power += q * (whGives(it) || 0);
  }
  // Treatment is counted by what it can make safe, not by the litres on each label: a filter alone makes none (water.js).
  t.treat = W.safeOf(items.filter(it => it.area === 'water'), today).litres;
  return t;
}

export const CSV_HEAD = ['Item', 'Brand', 'Category', 'Unit size', 'Unit', 'Qty', 'Qty confirmed', 'kcal/unit', 'Total kcal',
  'Protein/unit', 'Total protein', 'Best before', 'Days left', 'Status', 'Location', 'Notes'];

const STATUS_WORD = (st, s) => ({
  expired: 'EXPIRED', eatfirst: 'EAT FIRST <' + s.eatFirstDays + 'd', soon: 'SOON <' + s.soonDays + 'd', ok: 'OK', nodate: 'Check date',
}[st]);

/** Food rows in the same 16 columns as the Inventory sheet of the Excel workbook. */
export function foodCSV(items, s, today) {
  const q = v => {
    v = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  };
  const rows = [CSV_HEAD.join(',')];
  const food = items.filter(it => !it.deleted && it.area === 'food')
    .sort((a, b) => (a.bestBefore || '9999').localeCompare(b.bestBefore || '9999') || String(a.name).localeCompare(String(b.name)));
  for (const it of food) {
    const qty = num(it.qty) || 0, k = num(it.kcal), p = num(it.protein), d = daysLeft(it.bestBefore, today);
    rows.push([it.name, it.brand, it.category, it.unitSize, it.unit, qty, it.confirmed ? 'Y' : 'N', k, k === null ? '' : qty * k,
      p, p === null ? '' : Math.round(qty * p * 100) / 100, it.bestBefore || '', d === null ? '' : d,
      STATUS_WORD(expiryStatus(it, s, today), s), it.location, it.notes].map(q).join(','));
  }
  return rows.join('\n');
}

// ---------- meal planner ----------
// Builds meals from what is in stock, day by day, until it runs out. Rule-based, so it works offline
// and always gives the same answer for the same stock.

const ROLE_BY_CATEGORY = {
  'rice & grains': 'staple', 'noodles & porridge': 'staple', 'crackers & biscuits': 'staple',
  'protein (canned)': 'protein', 'soups': 'protein', 'vegetables': 'veg', 'fruit & snacks': 'snack',
  'honey & sweeteners': 'sweet', 'beverages': 'drink',
};

export function mealRole(item, s) {
  const cat = String(item.category || '');
  if (cat && cat === s.oilCategory) return 'oil';
  const known = ROLE_BY_CATEGORY[cat.toLowerCase()];
  if (known) return known;
  const k = num(item.kcal) || 0, p = num(item.protein) || 0;
  if (k > 0 && p * 4 / k >= 0.25) return 'protein';     // a category the app does not know: judge by what is in it
  return item.needsCooking ? 'staple' : 'snack';
}

const SLOTS = [
  { name: 'Breakfast', share: 0.25, roles: [['staple', 0.5], ['drink', 0.3], ['sweet', 0.2]] },
  { name: 'Lunch', share: 0.30, roles: [['protein', 0.35], ['staple', 0.5], ['veg', 0.15]] },
  { name: 'Dinner', share: 0.30, roles: [['protein', 0.35], ['staple', 0.5], ['veg', 0.15]] },
  { name: 'Snack', share: 0.15, roles: [['snack', 0.7], ['drink', 0.3]] },
];
const FALLBACK = ['staple', 'snack', 'drink', 'veg', 'sweet', 'protein'];   // protein is scarce, so it is the last resort for filling up

/**
 * opts: { kcalPerAdult, canCook = true, maxDays = 60, locations? }
 * Returns { days: [{ day, meals: [{ name, lines: [{ id, name, packs, kcal, protein }] }], kcal, protein, full, proteinMet }],
 *           target, proteinTarget, fullDays, proteinDays, leftoverKcal }
 */
export function planMeals(items, s, today, opts) {
  const o = Object.assign({ canCook: true, maxDays: 60 }, opts || {});
  const adults = W.peopleOf(s).food;
  const D = adults * (num(o.kcalPerAdult) || 0), P = adults * (num(s.proteinPerDay) || 0);
  const cap = Math.min(0.9, Math.max(0, num(s.oilCap) || 0));
  const pool = [];
  for (const it of items) {
    if (it.deleted || it.area !== 'food') continue;
    const q = num(it.qty) || 0, k = num(it.kcal) || 0;
    if (q <= 0 || k <= 0) continue;
    if (Array.isArray(o.locations) && o.locations.length) { if (!o.locations.includes(it.location)) continue; }
    else if (elsewhere(it, s) || reserved(it, s)) continue;
    const d = daysLeft(it.bestBefore, today);
    if (d !== null && d < 0 && !s.countExpired) continue;
    if (it.needsCooking && !o.canCook) continue;
    const n = k <= 700 ? 1 : Math.ceil(k / 450);          // big packs are eaten in portions of about 450 kcal
    pool.push({ it, role: mealRole(it, s), left: q, step: 1 / n, kcal: k, protein: num(it.protein) || 0,
      order: it.bestBefore || '0000-00-00' });              // undated stock is treated as the oldest
  }
  pool.sort((a, b) => a.order.localeCompare(b.order) || String(a.it.name).localeCompare(String(b.it.name)));
  const roleOf = new Map(pool.map(p => [p.it.id, p.role]));
  const startKcal = pool.reduce((a, p) => a + p.left * p.kcal, 0);
  const hasOil = pool.some(p => p.role === 'oil');
  const foodTarget = hasOil ? D * (1 - cap) : D;
  const days = [];
  if (D <= 0) return { days, target: D, proteinTarget: P, fullDays: 0, proteinDays: 0, leftoverKcal: 0 };

  const take = (meal, entry) => {
    const packs = Math.min(entry.step, entry.left);
    entry.left = Math.round((entry.left - packs) * 1e6) / 1e6;
    let line = meal.lines.find(l => l.id === entry.it.id);
    if (!line) { line = { id: entry.it.id, name: entry.it.name, unitSize: num(entry.it.unitSize), unit: entry.it.unit, packs: 0, kcal: 0, protein: 0 }; meal.lines.push(line); }
    line.packs = Math.round((line.packs + packs) * 1e6) / 1e6;
    line.kcal += packs * entry.kcal; line.protein += packs * entry.protein;
    meal.kcal += packs * entry.kcal; meal.protein += packs * entry.protein;
    return packs * entry.kcal;
  };
  const fits = (kcalSoFar, e, limit) => kcalSoFar + Math.min(e.step, e.left) * e.kcal <= limit;
  // The oldest item of a role that still fits under the limit (so one large pack does not block a smaller one).
  const pick = (role, kcalSoFar, limit, prefer) => {
    const ok = p => p.role === role && p.left > 1e-9 && fits(kcalSoFar, p, limit);
    return (prefer && pool.find(p => ok(p) && prefer(p))) || pool.find(ok);
  };
  const next = role => pool.find(p => p.role === role && p.left > 1e-9);

  for (let day = 1; day <= o.maxDays; day++) {
    const meals = SLOTS.map(sl => ({ name: sl.name, lines: [], kcal: 0, protein: 0 }));
    let dayProtein = 0, proteinDue = 0;
    SLOTS.forEach((sl, i) => {
      const meal = meals[i], budget = foodTarget * sl.share;
      const hasProteinRole = sl.roles.some(r => r[0] === 'protein');
      if (hasProteinRole) proteinDue += P / 2;              // lunch and dinner each carry half the day's protein
      for (const [role, share] of sl.roles) {
        let got = 0, e;
        // Breakfast prefers a staple that needs no cooking. Protein is added until the day's protein is on track.
        const prefer = role === 'staple' && sl.name === 'Breakfast' ? p => !p.it.needsCooking : null;
        const want = () => (role === 'protein' && P > 0 ? dayProtein < proteinDue : got < budget * share);
        while (want() && (e = pick(role, meal.kcal, budget * 1.1, prefer))) {
          const before = meal.protein; got += take(meal, e); dayProtein += meal.protein - before;
        }
      }
      for (const role of FALLBACK) {                        // top up when a role has run out
        let e;
        while (meal.kcal < budget * 0.92 && (e = pick(role, meal.kcal, budget * 1.15))) {
          const before = meal.protein; take(meal, e); dayProtein += meal.protein - before;
        }
      }
    });
    let kcal = meals.reduce((a, m) => a + m.kcal, 0);
    for (const role of FALLBACK) {                          // last pass: close the gap left by portion sizes
      let e;
      while (kcal < foodTarget * 0.97 && (e = pick(role, kcal, foodTarget * 1.04))) kcal += take(meals[3], e);
    }
    if (hasOil && kcal > 0) {                                // oil goes over the meals, up to its cap
      const oilMeal = { name: 'Oil over the meals', lines: [], kcal: 0, protein: 0 };
      const allow = Math.min(kcal * cap / (1 - cap), Math.max(0, D - kcal));
      let e;
      while ((e = next('oil')) && oilMeal.kcal < allow) {
        const want = Math.min((allow - oilMeal.kcal) / e.kcal, e.left);
        if (want <= 1e-6) break;
        const saved = e.step; e.step = want; take(oilMeal, e); e.step = saved;
      }
      if (oilMeal.kcal > 0) { meals.push(oilMeal); kcal += oilMeal.kcal; }
    }
    const protein = meals.reduce((a, m) => a + m.protein, 0);
    if (kcal < D * 0.5) break;                               // not enough left to call it a day of food
    const sweetKcal = meals.reduce((a, m) => a + m.lines.reduce((x, l) => x + (roleOf.get(l.id) === 'sweet' ? l.kcal : 0), 0), 0);
    days.push({ day, meals: meals.filter(m => m.lines.length), kcal, protein, full: kcal >= D * 0.95, proteinMet: P <= 0 || protein >= P * 0.95,
      mostlySugar: sweetKcal > kcal * 0.5 });
  }
  let fullDays = 0; while (fullDays < days.length && days[fullDays].full) fullDays++;
  let proteinDays = 0; while (proteinDays < days.length && days[proteinDays].proteinMet) proteinDays++;
  const leftoverKcal = Math.max(0, startKcal - days.reduce((a, d) => a + d.kcal, 0));
  return { days, target: D, proteinTarget: P, fullDays, proteinDays, leftoverKcal };
}

// ---------- cooking time, from the meals the food held makes ----------
// Minutes of flame for one pot of a food, from cold: bringing the water to the boil and the cooking itself. These are the app's own
// starting figures, not published ones. The time printed on the pack (an item's cookMin) comes first.
export const COOK_MIN = { 'rice & grains': 25, 'noodles & porridge': 8, 'soups': 8, 'beverages': 4 }, COOK_OTHER = 12;
/** What a household is taken to cook when it has logged no food yet: one simple pot meal and hot drinks. */
export const FLAME_STD = 30;
export function cookMinOf(it) {
  const own = num(it && it.cookMin);
  return own !== null && own >= 0 ? own : COOK_MIN[String((it && it.category) || '').toLowerCase()] ?? COOK_OTHER;
}
/** A figure the household typed for itself. The 30 every household was started on before 1.39 is not one. */
export function flameOwn(s) {
  const v = num(s && s.flameMinPerDay);
  return v === null || v < 0 || (v === 30 && !s.flameSet) ? null : v;
}
/**
 * Minutes of flame for one planned day: each food that needs cooking is one pot in each meal it is part of, and at most two
 * pots a day, as a pot is cooked for more than one meal (the app's own rule).
 */
export const POTS_A_DAY = 2;
export function dayCookMin(day, byId) {
  const pots = new Map();
  for (const m of day.meals) for (const l of m.lines) { const it = byId.get(l.id); if (it && it.needsCooking) pots.set(l.id, (pots.get(l.id) || 0) + 1); }
  let min = 0;
  for (const [id, n] of pots) min += Math.min(n, POTS_A_DAY) * cookMinOf(byId.get(id));
  return min;
}
const flameMemo = new Map();
/**
 * Minutes of flame a day for cooking: { min, from, days }. from is 'own' (the household typed it), 'plan' (the average over
 * the meals its food makes, up to 30 days, oldest stock first) or 'standard' (no food logged yet).
 */
export function flameFrom(items, s, today, kcalPerAdult) {
  const own = flameOwn(s);
  if (own !== null) return { min: own, from: 'own', days: 0 };
  const food = items.filter(it => !it.deleted && it.area === 'food');
  const key = [today, kcalPerAdult, W.peopleOf(s).food, s.proteinPerDay, s.oilCap, s.oilCategory, s.countExpired ? 1 : 0, JSON.stringify((s.situation && s.situation.kinds) || ''),
    food.map(it => [it.id, it.qty, it.kcal, it.protein, it.category, it.needsCooking ? 1 : 0, it.cookMin ?? '', it.bestBefore, it.location].join(':')).join('|')].join('~');
  let hit = flameMemo.get(key);
  if (!hit) {
    const plan = planMeals(food, s, today, { kcalPerAdult, canCook: true, maxDays: 30 }), byId = new Map(food.map(it => [it.id, it]));
    hit = plan.days.length ? { min: Math.ceil(plan.days.reduce((x, d) => x + dayCookMin(d, byId), 0) / plan.days.length), from: 'plan', days: plan.days.length }
      : { min: FLAME_STD, from: 'standard', days: 0 };
    if (flameMemo.size > 200) flameMemo.clear();
    flameMemo.set(key, hit);
  }
  return hit;
}
