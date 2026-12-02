// Prep: the water a home can hold. Two things, kept apart because they are not the same water:
//   room for stored drinking water, which is there when the taps stop without a word (the ceiling the app never asks past), and
//   what can be filled when a cut is coming, which only exists if there is warning and the taps still run.
// The rest of the app reads three plain numbers: settings.storeL, and the answers containersL (to drink) and tubL (to wash).
// The lists here are how a household arrives at them, in containers instead of litres. The numbers stay the truth: one changed
// somewhere else wins, and its list becomes a single plain row.

const num = v => { if (v === null || v === undefined || v === '') return null; const n = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(n) ? n : null; };
const r1 = v => Math.round(v * 10) / 10;

// What a household may fill. l is litres each, a typical figure to start from: only the bathtub's is a published one (a full tub
// averages 36 US gallons, USGS). use says what the water is for: 'drink' for a clean container that closes and is made for food
// or drink, 'wash' for anything open or not made for it.
export const KINDS = [
  { id: 'tub', name: 'Bathtub', l: 136, use: 'wash', icon: '<path d="M3 12h18v3a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4v-3zM6 12V6.5a2 2 0 0 1 4 0M7 19l-1 2M17 19l1 2"/>',
    note: 'A full tub averages about 136 L. Measure yours: length × width × depth in cm, divided by 1,000. Clean it first, and check the plug holds.' },
  { id: 'bucket', name: 'Bucket', l: 10, use: 'wash', icon: '<path d="M5 9h14l-1.4 10.2a2 2 0 0 1-2 1.8H8.4a2 2 0 0 1-2-1.8L5 9zM5 9c0-3.3 3.1-5.5 7-5.5S19 5.7 19 9"/>',
    note: 'Its size is usually moulded into the base. Cover it, or dust and insects get in.' },
  { id: 'basin', name: 'Basin or tub', l: 10, use: 'wash', icon: '<path d="M2.5 10h19M4 10l1.6 7a3 3 0 0 0 2.9 2.3h7a3 3 0 0 0 2.9-2.3L20 10"/>',
    note: 'A washing-up bowl, a storage box, a baby bath. Fill it from a bottle of known size once to learn what it holds.' },
  { id: 'pot', name: 'Large pot with a lid', l: 5, use: 'drink', icon: '<path d="M5 10h14v7a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-7zM3.5 10h17M2.5 13H5M19 13h2.5M10 6.5h4M12 6.5V10"/>',
    note: 'Clean, and covered with its lid, it holds water to drink. Its litres are often stamped on the base.' },
  { id: 'jerry', name: 'Jerry can', l: 20, use: 'drink', icon: '<path d="M7 4h6l4 4v11a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 6 19V5a1 1 0 0 1 1-1zM9 4v3h3M9.5 11.5l5 5.5M14.5 11.5l-5 5.5"/>',
    note: 'One made for drinking water. Never one that has held fuel or chemicals.' },
  { id: 'fold', name: 'Folding container', l: 10, use: 'drink', icon: '<path d="M6 8h12v11a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19V8zM6 12h12M6 16h12M10 8V5h4v3"/>',
    note: 'Stores flat until it is needed. Its litres are printed on it.' },
  { id: 'bottle', name: 'Empty bottle', l: 1.5, use: 'drink', icon: '<path d="M10 3h4v3l2 3v10.5a1.5 1.5 0 0 1-1.5 1.5h-5A1.5 1.5 0 0 1 8 19.5V9l2-3V3zM8 13h8"/>',
    note: 'A drink bottle with its cap, washed. Not one that has held milk or juice: they are hard to get clean.' },
  { id: 'other', name: '', l: null, use: 'drink', icon: '<path d="M5 5h14v14H5zM12 9v6M9 12h6"/>',
    note: 'Anything else that holds water. Say whether it is clean and closed enough to drink from.' },
];
export const kindOf = id => KINDS.find(k => k.id === id) || KINDS[KINDS.length - 1];

/** The sizes of container the room for stored water is counted in, beside a plain figure in litres for everything else. */
export const SPACE = [['c10', 10], ['c20', 20]];

/** Litres one row of the fill list holds: litres each, times how many. */
export const rowL = r => Math.max(0, num(r && r.l) || 0) * Math.max(1, Math.round(num(r && r.n) || 1));

/** What the fill list adds up to: { drink, wash } in litres. */
export function fillSums(list) {
  let drink = 0, wash = 0;
  for (const r of list || []) { if (r.use === 'wash') wash += rowL(r); else drink += rowL(r); }
  return { drink: r1(drink), wash: r1(wash) };
}

/** Litres of stored water there is room for, or null when nothing has been said. */
export function spaceSum(space) {
  if (!space) return null;
  const v = SPACE.reduce((x, [k, l]) => x + Math.max(0, Math.round(num(space[k]) || 0)) * l, 0) + Math.max(0, num(space.extra) || 0);
  return v > 0 ? Math.round(v) : null;
}

/** The three numbers the rest of the app reads, each null when it has not been given. */
export function numbers(s) {
  const a = (s && s.situation && s.situation.answers) || {}, store = num(s && s.storeL);
  const lit = v => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
  return { store: store !== null && store >= 0 ? Math.round(store) : null, drink: lit(a.containersL), wash: lit(a.tubL) };
}

const same = (a, b) => Math.abs((a || 0) - (b || 0)) < 0.05;

/**
 * The lists as they stand: { space: { c10, c20, extra } | null, fill: [{ id, kind, name, l, n, use, est }] | null }.
 * null means nothing has been said yet. A number changed somewhere else wins: its list is rebuilt as one plain row.
 */
export function read(s) {
  const h = (s && s.hold) || {}, n = numbers(s);
  let space = h.space ? { c10: 0, c20: 0, extra: 0, ...h.space } : null;
  if (space && spaceSum(space) !== n.store) space = null;
  if (!space && n.store !== null && n.store > 0) space = { c10: 0, c20: 0, extra: n.store };
  let fill = Array.isArray(h.fill) ? h.fill.map(r => ({ ...r })) : null;
  if (n.drink === null && n.wash === null) fill = null;
  else {
    const sums = fillSums(fill || []), plain = (use, l) => ({ id: 'typed-' + use, kind: 'other', name: use === 'wash' ? 'Tub and buckets' : 'Clean containers', l, n: 1, use, est: false });
    fill = fill || [];
    if (!same(sums.drink, n.drink)) fill = fill.filter(r => r.use === 'wash').concat(n.drink > 0 ? [plain('drink', n.drink)] : []);
    if (!same(sums.wash, n.wash)) fill = fill.filter(r => r.use !== 'wash').concat(n.wash > 0 ? [plain('wash', n.wash)] : []);
  }
  return { space, fill };
}

/** Puts the lists into the settings, and the three numbers with them. A list that is null leaves its number alone. */
export function write(s, h) {
  const space = h && h.space ? { c10: 0, c20: 0, extra: 0, ...h.space } : null, sum = spaceSum(space), fill = h && Array.isArray(h.fill) ? h.fill : null;
  if (h && 'space' in h) { if (sum === null) delete s.storeL; else s.storeL = sum; }
  if (fill) {
    const sums = fillSums(fill);
    s.situation = Object.assign({ answers: {}, notes: {}, kinds: {}, other: {} }, s.situation || {});
    s.situation.answers = { ...s.situation.answers, containersL: sums.drink, tubL: sums.wash };
  }
  s.hold = { v: 1, space: sum === null ? null : space, fill: fill ? fill.map(r => ({ id: r.id, kind: r.kind, name: String(r.name || '').slice(0, 40), l: Math.max(0, num(r.l) || 0), n: Math.max(1, Math.round(num(r.n) || 1)), use: r.use === 'wash' ? 'wash' : 'drink', est: !!r.est, ...(r.gear ? { gear: String(r.gear) } : {}) })) : null };      // gear: the logged container this row was made from
  return s;
}
