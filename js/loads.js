// Loads: what the household keeps on in a cut, as a plan it can shed.
// Pure, like calc.js: no DOM and no storage, so it can be tested in Node.
//
// There is one list of what a household keeps on: settings.devices, each with its watts, its hours a day and the level it is
// kept on at (js/devices.js). This file only reads that list another way. The three levels are the three tiers of shedding:
//   MUST KEEP           kept on at Bare minimum: the phones, a light, medical equipment
//   COMFORT AND COMMS   kept on at Normal: a fan, the router
//   HEAVY DRAWS         kept on only when Comfortable: the fridge, a laptop, anything that cooks
// A load switched off here is a what-if: it changes the runtime on the page and nothing that is saved.
//
// The sums are calc.js's own, so the page can never disagree with Power's days. What a load takes from stored power is
// deviceWh: its watts × hours × how many, more on a mains socket (AC_EFF). What the socket burns for being on is counted once
// (idleW × the hours it is on). What the stores give is whGives: a power bank at 85%, a station at its label.
//   runtime = usable Wh / (Wh a day of what is on − what the sun puts back)
// With every load but Must keep switched off, the draw is exactly the figure every rank is measured with.
//
// The sun. A panel's label is its watts in full sun on a test bench. Three figures turn it into a day's harvest, and each is an
// estimate that is said to be one:
//   PANEL_GIVES   the share of its label a folding panel gives in full sun. One tester measured 56 to 88% across folding panels
//                 of 100 and 200 W, as read on the power station they charged. 0.7 is toward the low end.
//   SUN_H         hours of full sun in a good day, where one hour is 1 kWh on a square metre. Places differ, from about 2 to 7.
//                 4 is a middling figure until the household gives its own.
//   CLOUD_SHARE   the share of a sunny day's harvest under heavy cloud: 10 to 25% is the range given. The low end is used.

import { KEEP, deviceWh, idleW, powerFloor, whGives, isGear } from './calc.js';

const num = v => { const n = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(n) ? n : null; };

export const TIERS = [{ id: 'bare', name: 'Must keep', what: 'On whatever happens' }, { id: 'basic', name: 'Comfort and comms', what: 'Shed when it runs long' }, { id: 'comfort', name: 'Heavy draws', what: 'The first to shed' }];
export const TARGETS = [{ id: '24h', hours: 24, name: '24 h' }, { id: '3d', hours: 72, name: '3 d' }, { id: '7d', hours: 168, name: '7 d' }];
export const SKIES = [['good', 'Good sun'], ['cloudy', 'Cloudy'], ['off', 'Off']];
export const PANEL_GIVES = 0.7, CLOUD_SHARE = 0.1, SUN_H = 4, SUN_SPAN = [1, 8];
/** The hours of full sun counted for this household in a good day: its own figure when it has given one. */
export const sunHours = s => { const v = num(s && s.sunH); return v !== null && v >= SUN_SPAN[0] && v <= SUN_SPAN[1] ? v : SUN_H; };
export const sunOwn = s => { const v = num(s && s.sunH); return v !== null && v >= SUN_SPAN[0] && v <= SUN_SPAN[1]; };
/** Wh a day the panels put back. panelW: the watts on their labels, added up. sky: 'good', 'cloudy' or 'off'. */
export function harvest(panelW, sky, s) {
  const w = num(panelW);
  if (w === null || w <= 0 || (sky !== 'good' && sky !== 'cloudy')) return 0;
  return w * PANEL_GIVES * sunHours(s) * (sky === 'cloudy' ? CLOUD_SHARE : 1);
}

/** The watt-hours the household's stores give: every power piece that is not a light, as the rank counts it. */
export const usable = items => (items || []).filter(it => it && it.area === 'power' && !isGear(it)).reduce((x, it) => x + (num(it.qty) || 0) * (whGives(it) || 0), 0);

/**
 * The loads, in the order they are listed: [{ id, d (the device), tier, wh (Wh a day from stored power), socket (it is on a
 * mains socket), w, h, n }]. A device kept on at a level the app does not know is read as Must keep, as calc.js reads it.
 */
export function rows(s) {
  const list = s && Array.isArray(s.devices) ? s.devices : [];
  return list.filter(d => d && d.id).map(d => ({ id: d.id, d, tier: KEEP[Math.max(0, KEEP.indexOf(d.keep))], wh: deviceWh(d, s), socket: !d.usb, w: num(d.w), h: num(d.h), n: Math.max(1, Math.round(num(d.n) || 1)) }));
}
/**
 * What is drawn in a day with some loads switched off: { floor (the phones and a light, at Bare minimum), devices, idle (the
 * socket, for the hours it is on), socketH, wh (the three together), on, of }. off: the ids switched off. With no device listed
 * the household's own single figure stands, when it has given one, and nothing can be shed.
 */
export function draw(s, off) {
  const R = rows(s), no = new Set(off || []), on = R.filter(r => !no.has(r.id)), floor = powerFloor({ ...(s || {}), posture: 'bare' });
  if (!R.length) { const own = num(s && s.useWh), one = own !== null && own > 0 ? own : floor; return { floor: one, devices: 0, idle: 0, socketH: 0, wh: one, on: 0, of: 0, single: own !== null && own > 0 }; }
  const devices = on.reduce((x, r) => x + r.wh, 0), socketH = Math.min(24, on.filter(r => r.socket).reduce((x, r) => x + Math.max(0, Math.min(24, r.h ?? 24)), 0)), idle = idleW(s) * socketH;
  return { floor, devices, idle, socketH, wh: floor + devices + idle, on: on.length, of: R.length, single: false };
}
/**
 * How long the stores last: { hours, state }.
 *   'none'    nothing is stored            'idle'   nothing is drawn
 *   'run'     the stores run down          'helped' the sun puts some back, and they run down slower
 *   'sun'     the sun puts back all that is used, and the stores hold a day of it: it lasts while the sun does (hours: Infinity)
 *   'night'   the sun could put it all back, but the stores hold less than a day of the draw: they empty before the sun is back
 */
export function runtime(usableWh, drawWh, harvestWh) {
  const u = num(usableWh) || 0, d = num(drawWh) || 0, h = Math.max(0, num(harvestWh) || 0);
  if (!(u > 0)) return { hours: 0, state: 'none' };
  if (!(d > 0)) return { hours: Infinity, state: 'idle' };
  if (h >= d) return u >= d ? { hours: Infinity, state: 'sun' } : { hours: u / d * 24, state: 'night' };
  return { hours: u / (d - h) * 24, state: h > 0 ? 'helped' : 'run' };
}
/** A runtime against a target: { pct (0 to 100), met, short (hours still to find) }. */
export function reach(hours, target) {
  const t = Math.max(1, num(target) || 24), h = hours === Infinity ? Infinity : Math.max(0, num(hours) || 0);
  return { pct: h === Infinity ? 100 : Math.min(100, Math.floor(h / t * 100 + 1e-9)), met: h >= t - 1e-9, short: h === Infinity ? 0 : Math.max(0, t - h) };
}
/** A runtime as it is read: hours under two days, days from there. { n (a number, or null for no end), unit } */
export function tell(hours) {
  if (hours === Infinity) return { n: null, unit: '' };
  const h = Math.max(0, num(hours) || 0), r = v => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
  return h < 48 ? { n: r(h), unit: r(h) === 1 ? 'hr' : 'hrs' } : { n: r(h / 24), unit: 'days' };
}
/** Whether one unit of a load on the mains socket draws more than a station can give. outW: the steady watts of the best station, or null when none is known. */
export const over = (row, outW) => !!row && row.socket && num(outW) !== null && outW > 0 && (row.w || 0) > outW;
/** The load that would add the most runtime if it were shed: the biggest of those still on, heaviest tier first. Null when nothing can be shed. */
export function shedNext(s, off) {
  const no = new Set(off || []), on = rows(s).filter(r => !no.has(r.id) && r.wh > 0);
  for (const t of ['comfort', 'basic']) { const best = on.filter(r => r.tier === t).sort((a, b) => b.wh - a.wh)[0]; if (best) return best; }
  return null;
}

// ---------- A fan logged as gear is a load too ----------
// A fan in the gear list and a fan in what the household keeps on are one fan. The app keeps a row for each, so it is typed once.
// How the fan is fed decides what the row is:
//   its own rechargeable battery, or not said   a small fan on a USB lead: it is topped up from the stores, and skips the socket
//   the mains only                               a stand fan on the station's socket
//   loose cells, or nothing                      no row: it runs on its cells or by hand, and takes nothing from the stores
// The row starts from the fan's own facts where it has them (what it draws, the hours a day it would run) and from the kind's
// typical figure, flagged as one, where it has none. After that the watts, the hours and the tier are the household's to change:
// only the count and the name follow the gear, and the watts follow the fact while they are still the typical figure.
export const FAN_ROWS = 20;
export const fanFeed = (cell, cells) => (cell === 'mains' ? 'fan' : cell === 'none' || (cells || []).includes(cell) ? '' : 'usbfan');
/**
 * devs: settings.devices. fans: [{ id, name, qty, cell, w (the fact, or null), h (the fact, or null) }], the fans at home.
 * kinds: { fan, usbfan } from js/devices.js. cells: the ids of loose cells. Returns the next list, or null when nothing changes.
 */
export function linkFans(devs, fans, kinds, cells) {
  const list = Array.isArray(devs) ? devs : [], by = new Map(), seen = new Set(), pos = v => { const n = num(v); return n !== null && n > 0 ? n : null; };
  for (const f of fans || []) { const kind = f && (num(f.qty) || 0) > 0 ? fanFeed(f.cell, cells) : ''; if (kind && kinds[kind]) by.set(f.id, { f, K: kinds[kind] }); }
  const fresh = ({ f, K }) => { const w = pos(f.w), h = pos(f.h);
    return { id: 'gf-' + f.id, gear: f.id, kind: K.id, name: (String(f.name || '').trim() || K.name).slice(0, 40), w: w !== null ? w : K.w, h: h !== null && h <= 24 ? h : K.h,
      n: Math.max(1, Math.min(FAN_ROWS, Math.round(num(f.qty)))), keep: K.keep, usb: !!K.usb, est: w === null }; };
  const kept = (old, x) => { if (old.kind !== x.K.id) return fresh(x);                    // fed another way now: a different load
    const w = pos(x.f.w), n = fresh(x); return { ...old, name: n.name, n: n.n, ...(old.est && w !== null ? { w, est: false } : {}) }; };
  const next = [];
  for (const d of list) { if (!d || !d.gear) { next.push(d); continue; } const x = by.get(d.gear); if (x && !seen.has(d.gear)) { seen.add(d.gear); next.push(kept(d, x)); } }
  for (const [id, x] of by) if (!seen.has(id)) next.push(fresh(x));
  return JSON.stringify(next) === JSON.stringify(list) ? null : next;
}
