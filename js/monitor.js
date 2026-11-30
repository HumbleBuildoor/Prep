// Prep: the command centre. The systems a household keeps an eye on from Home: its own stores, what is coming from outside, and
// its links. Every one has a light on the dial with one of four states: ok (green), watch (amber), warn (red), off (grey: not
// known). Green is information too: a glance should say that systems are up, not only that something is wrong.
// Pure, so the rules can be unit-tested. The words and numbers shown for each are put together in app.js.

const num = v => { if (v === null || v === undefined || v === '') return null; const n = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(n) ? n : null; };

/**
 * The systems, in the order they are listed. at is the bearing of the light on the dial, in degrees clockwise from the right:
 * the household's own stores down the left side, what comes from outside down the right, and its links at the bottom between
 * them, with a wider gap where one group ends. The bearings keep clear of the rank's name across the middle and the chevrons at the top. icon: the drawing for a system the app
 * has no icon for elsewhere; the others use the app's own.
 */
export const SYSTEMS = [
  { id: 'water', group: 'stores', name: 'Water', at: 246 },
  { id: 'food', group: 'stores', name: 'Food', at: 231 },
  { id: 'power', group: 'stores', name: 'Power', at: 216 },
  { id: 'gas', group: 'stores', name: 'Cooking gas', at: 160 },
  { id: 'pets', group: 'stores', name: 'Pet food', at: 146 },
  { id: 'leave', group: 'stores', name: 'Ready to leave', at: 132 },
  { id: 'dates', group: 'stores', name: 'Dates', at: 118, icon: '<rect x="4" y="5.5" width="16" height="14.5" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>' },
  { id: 'heat', group: 'outside', name: 'Heat', at: 294, icon: '<path d="M10 4.5a2 2 0 0 1 4 0v9.2a4 4 0 1 1-4 0z"/><path d="M12 9v7.5"/>' },
  { id: 'rain', group: 'outside', name: 'Rain and storms', at: 309, icon: '<path d="M7 15.5a4 4 0 0 1 .6-7.9A5 5 0 0 1 17.2 9a3.3 3.3 0 0 1-.2 6.5"/><path d="M9 18.5l-1 2.5M13 18.5l-1 2.5M17 18.5l-1 2.5"/>' },
  { id: 'wind', group: 'outside', name: 'Wind', at: 324, icon: '<path d="M3 9h10.5a2.5 2.5 0 1 0-2.5-2.5M3 13h15a2.5 2.5 0 1 1-2.5 2.5M3 17h7"/>' },
  { id: 'air', group: 'outside', name: 'Air', at: 20, icon: '<path d="M4 8h9M16 8h4M4 12h4M11 12h9M4 16h11M18 16h2"/>' },
  { id: 'quake', group: 'outside', name: 'Earthquake', at: 34, icon: '<path d="M2 12h4l2-6 3 12 3-9 2 5 1.5-2H22"/>' },
  { id: 'space', group: 'outside', name: 'Solar storm', at: 48, icon: '<circle cx="12" cy="12" r="3.5"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/>' },
  { id: 'link', group: 'links', name: 'Connection', at: 69, icon: '<path d="M4 10a12 12 0 0 1 16 0M7 13.5a7.5 7.5 0 0 1 10 0M10 17a3 3 0 0 1 4 0"/><circle cx="12" cy="19.5" r=".8"/>' },
  { id: 'backup', group: 'links', name: 'Backup', at: 83, icon: '<path d="M5 15v4h14v-4"/><path d="M12 15V5M8 9l4-4 4 4"/>' },
  { id: 'sync', group: 'links', name: 'Sync', at: 97, icon: '<path d="M19 12a7 7 0 0 1-12.3 4.6M5 12a7 7 0 0 1 12.3-4.6"/><path d="M17.5 3.5v4h-4M6.5 20.5v-4h4"/>' },
];
export const GROUPS = [['stores', 'Your stores'], ['outside', 'Outside'], ['links', 'Your links']];
export const sysOf = id => SYSTEMS.find(x => x.id === id) || null;

/** A store that is counted in days: red under a day, amber under 3 (the app's first rank is 3 days), green from there. Not logged is not known. */
export const DAYS_WARN = 1, DAYS_WATCH = 3;
const byDays = d => (d === null ? 'off' : d < DAYS_WARN ? 'warn' : d < DAYS_WATCH ? 'watch' : 'ok');
/** A backup older than this many days is worth a look: the same line the app's own reminder uses. */
export const BACKUP_DAYS = 30, BACKUP_ITEMS = 5;

/**
 * The state of every system: { [id]: { level, na?, ...what it was judged on } }. na: the system does not apply to this household
 * (no pets, nothing that burns stored gas), so it is not offered at all.
 *
 * c: { stops: { water, food, power } days or null · fuel: { need, days } · pets: { n, days } · leave: { done, of }
 *      · dates: { over, due } · outside: { state, w } (watch.js: the reading's state, and its summary from today on)
 *      · quake, space: { state, level, ... } (watch.js: what the list of earthquakes and the solar forecast say; state 'on' when there is a reading)
 *      · online · backup: { items, days } · sync: { on, status } }
 *
 * Red is kept for what cannot wait: a store under a day, and a warning in the forecast. Bags not packed, a date gone by, an old
 * backup or a phone that is offline are amber: worth a look, not an alarm.
 */
export function read(c) {
  const stops = c.stops || {}, out = {};
  for (const id of ['water', 'food', 'power']) { const d = num(stops[id]); out[id] = { level: byDays(d), days: d }; }
  const fuel = c.fuel || {}, fd = num(fuel.days);
  out.gas = fuel.need ? { level: byDays(fd), days: fd } : { level: 'off', na: true };
  const pets = c.pets || {}, pd = num(pets.days);
  out.pets = (num(pets.n) || 0) > 0 ? { level: byDays(pd), days: pd } : { level: 'off', na: true };
  const lv = c.leave || {}, of = num(lv.of) || 0, done = Math.min(of, num(lv.done) || 0);
  out.leave = { level: !of ? 'off' : done >= of ? 'ok' : 'watch', done, of };
  const dt = c.dates || {}, over = num(dt.over) || 0;
  out.dates = { level: dt.none ? 'off' : over > 0 ? 'watch' : 'ok', over, due: num(dt.due) || 0 };
  const o = c.outside || {}, w = o.state === 'on' ? o.w || {} : {};
  for (const id of ['heat', 'rain', 'wind', 'air']) out[id] = w[id] ? { level: w[id].level || 'ok', x: w[id] } : { level: 'off', state: o.state || 'off' };
  // Heat is judged against the household's own usual hot day. Until that is known it is not judged at all: grey, not green.
  if (out.heat.x && (out.heat.x.over === null || out.heat.x.over === undefined)) out.heat.level = 'off';
  for (const id of ['quake', 'space']) { const x = c[id] || {}; out[id] = x.state === 'on' ? { level: x.level || 'ok', x } : { level: 'off', state: x.state || 'off' }; }
  out.link = { level: c.online === false ? 'watch' : 'ok', online: c.online !== false };
  const b = c.backup || {}, bd = num(b.days), items = num(b.items) || 0;
  out.backup = { level: bd === null ? (items >= BACKUP_ITEMS ? 'watch' : 'off') : bd > BACKUP_DAYS ? 'watch' : 'ok', days: bd, items };
  const y = c.sync || {};
  out.sync = { level: !y.on ? 'off' : y.status === 'error' || y.status === 'offline' ? 'watch' : 'ok', on: !!y.on, status: y.status || '' };
  return out;
}

/** The systems on the dial: the ones that apply to this household and that it has not switched off, in their own order. */
export function shown(states, off) {
  const hidden = new Set(Array.isArray(off) ? off : []);
  return SYSTEMS.filter(x => states[x.id] && !states[x.id].na && !hidden.has(x.id));
}

/** How many of some systems are in each state: { ok, watch, warn, off, n }. */
export function tally(list, states) {
  const t = { ok: 0, watch: 0, warn: 0, off: 0, n: list.length };
  for (const x of list) t[(states[x.id] || {}).level || 'off']++;
  return t;
}
