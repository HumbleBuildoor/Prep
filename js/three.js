// A pillar in three parts. Every pillar's page has the same shape:
//
//   ESSENTIAL    the line. Budget friendly, for everyone. Where a pillar counts days, the line is two weeks.
//   EXTRA MILE   three ways to go further, in any order, each tied to something the app already measures:
//                  Last longer     more days
//                  Have a backup   a second way that fails differently
//                  Better gear     the best tool for the job
//   GRAIL        the one ultimate setup.
//
// Under the line sits Makeshift: something else doing the job. It is shown, and it fills nothing.
//
// This file knows no pillar. A pillar hands in its checks, and gets the shape back. A check is one thing that is held or not:
//   { id, band, group, groupName, name, ok, share (0 to 1, for a check that fills by degrees), fig (its figure, in a few words),
//     miss (what is missing, in a few words), cta (the next step, as a button would say it), go (where a tap leads) }
// band is where it stands: 'low' (makeshift), 'ess', 'longer', 'backup', 'gear', 'grail'. group ties the checks of one part
// together, so Essential reads as one row for each part. The ladders mark each rung with its band (js/waterladder.js,
// js/health.js); Food and Power have no ladders, so their checks are built here from the app's own figures.

export const LINE = 14;      // days: the Essential line of every pillar that counts days, the rank "Two weeks"
export const WAYS = [
  { id: 'longer', name: 'Last longer', what: 'More days' },
  { id: 'backup', name: 'Have a backup', what: 'A second way that fails differently' },
  { id: 'gear', name: 'Better gear', what: 'The best tool for the job' },
];
export const BANDS = ['low', 'ess', 'longer', 'backup', 'gear', 'grail'];
const XM = WAYS.map(w => w.id);
/** Whether a band is one of the three ways of the extra mile. */
export const isXm = b => XM.includes(b);
/** A band in a word: Makeshift, Essential, Extra mile or Grail. */
export const word = b => (b === 'low' ? 'Makeshift' : b === 'ess' ? 'Essential' : b === 'grail' ? 'Grail' : isXm(b) ? 'Extra mile' : '');
/** The colour a band takes, as the number of a tier class: makeshift 1, Essential 2, the extra mile 3, the Grail 5. */
export const tcls = b => (b === 'low' ? 1 : b === 'ess' ? 2 : b === 'grail' ? 5 : isXm(b) ? 3 : 0);
/** The order of a band along a ladder: under the line, the line, the extra mile, the Grail. */
export const rankOf = b => (b === 'low' ? 0 : b === 'ess' ? 1 : isXm(b) ? 2 : b === 'grail' ? 3 : -1);
export const wayName = b => (WAYS.find(w => w.id === b) || { name: '' }).name;

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const clamp = v => Math.max(0, Math.min(1, v));
const d1 = v => (v >= 10 || Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : String(Math.round(v * 10) / 10));
const days = v => `${d1(v)} ${Number(d1(v)) === 1 ? 'day' : 'days'}`;

/**
 * The checks of a ladder as read (waterladder.js, health.js): each rung that carries a band, with its part as the group.
 * parts: [{ id, name, applies, rungs: [{ id, band, name, ok, miss }] }]. go: the prefix of where a tap leads ('wpart', 'hpart').
 * skip: rung ids left out for this household (a rung for landed homes, in a flat).
 */
export function rungChecks(parts, go, skip) {
  const out = [], no = skip || [];
  for (const p of parts || []) {
    if (!p || p.applies === false) continue;
    for (const r of p.rungs || []) {
      if (!r.band || no.includes(r.id)) continue;
      out.push({ id: r.id, band: r.band, group: p.id, groupName: p.name, name: r.name, ok: !!r.ok, miss: r.miss || '', go: `${go}:${p.id}` });
    }
  }
  return out;
}

/**
 * A length of days as a check. have: the pillar's own days (null when nothing is logged). target: the days asked for.
 * o: { id, band, group, groupName, name, go, cta, miss }. The figure and what is missing are put in days unless o says otherwise.
 */
/** The days a household is working toward next: three, then a week, then the line. */
export const STEPS = [3, 7, LINE];
export const stepFor = have => { const d = num(have) || 0; return STEPS.find(t => d < t - 1e-9) || LINE; };
export function dayCheck(have, target, o) {
  const d = num(have), T = Math.max(1, num(target) || LINE), ok = d !== null && d >= T - 1e-9, gap = Math.max(0, T - (d || 0));
  return { band: 'ess', ...o, ok, share: d === null ? 0 : clamp(d / T), have: d, target: T, fig: `${d === null ? '–' : d1(Math.min(d, T))} of ${T} d`,
    miss: ok ? '' : o.miss || `${days(gap)} more`, cta: ok ? '' : o.cta || '' };
}

/**
 * The shape of a pillar from its checks:
 *   ess     { rows: one for each group, units: every Essential check, have, of, pct (0 to 100; 100 only when met), met }
 *           a row: { id, name, go, have, of, ok, share, fig, held (the last check held), next (the first not held), low (the
 *           makeshift check that stands in while no Essential check of the group is held, or null) }
 *   low     the rows that stand on makeshift alone: under the line
 *   ways    the three ways of the extra mile: { id, name, what, items, have, of, done, next }
 *   xm      { have, of, pct, done }: the extra mile as a whole
 *   grail   { items, have, of, met, next }
 *   stage   where the pillar stands: { id: 'ess' | 'xm' | 'grail' | 'top', name, pct, have, of }
 *   next    the one next step: { check, part: 'ess' | a way's id | 'grail' }, or null when everything is held
 *   rank    0 nothing yet, 1 under the line, 2 Essential met, 3 the Grail
 * An empty band asks nothing: a pillar with no Grail check holds no Grail, and one with no Essential check has met its line.
 */
export function shape(checks) {
  const all = (checks || []).filter(c => c && BANDS.includes(c.band)), of = b => all.filter(c => c.band === b);
  const groups = [];
  for (const c of all) {
    if (c.band !== 'ess' && c.band !== 'low') continue;
    let g = groups.find(x => x.id === c.group);
    if (!g) { g = { id: c.group, name: c.groupName || c.name, go: c.go, ess: [], low: [] }; groups.push(g); }
    if (c.groupName && c.band === 'ess') g.name = c.groupName;
    if (c.band === 'ess' && c.go) g.go = c.go;
    g[c.band].push(c);
  }
  const part = c => (c.ok ? 1 : clamp(num(c.share) || 0));
  const rows = groups.filter(g => g.ess.length).map(g => {
    const have = g.ess.filter(c => c.ok).length, low = have ? null : g.low.find(c => c.ok) || null;
    return { id: g.id, name: g.name, go: g.go, have, of: g.ess.length, ok: have === g.ess.length, share: g.ess.reduce((x, c) => x + part(c), 0) / g.ess.length,
      fig: g.ess.length === 1 && g.ess[0].fig ? g.ess[0].fig : '', held: g.ess.filter(c => c.ok).pop() || null, next: g.ess.find(c => !c.ok) || null, low };
  });
  const units = of('ess'), met = units.every(c => c.ok), sum = units.reduce((x, c) => x + part(c), 0);
  const ess = { rows, units, have: units.filter(c => c.ok).length, of: units.length, met, pct: met ? 100 : Math.min(99, Math.floor(sum / units.length * 100 + 1e-9)) };
  const ways = WAYS.map(w => { const items = of(w.id), have = items.filter(c => c.ok).length; return { ...w, items, have, of: items.length, done: items.length > 0 && have === items.length, next: items.find(c => !c.ok) || null }; });
  const xh = ways.reduce((x, w) => x + w.have, 0), xo = ways.reduce((x, w) => x + w.of, 0);
  const xm = { have: xh, of: xo, done: xo > 0 && xh === xo, pct: xo ? Math.floor(xh / xo * 100 + 1e-9) : 100 };
  const gi = of('grail'), gh = gi.filter(c => c.ok).length;
  const grail = { items: gi, have: gh, of: gi.length, met: gi.length > 0 && gh === gi.length, next: gi.find(c => !c.ok) || null };
  const stage = !met ? { id: 'ess', name: 'Essential', pct: ess.pct, have: ess.have, of: ess.of }
    : xo > 0 && !xm.done ? { id: 'xm', name: 'Extra mile', pct: xm.pct, have: xh, of: xo }
    : gi.length && !grail.met ? { id: 'grail', name: 'Grail', pct: Math.floor(gh / gi.length * 100 + 1e-9), have: gh, of: gi.length }
    : { id: 'top', name: gi.length ? 'Grail' : 'Extra mile', pct: 100, have: gh, of: gi.length };
  const firstRow = rows.find(r => !r.ok), w1 = ways.find(w => w.next);
  const next = !met ? { check: firstRow.next, part: 'ess' } : w1 ? { check: w1.next, part: w1.id } : grail.next ? { check: grail.next, part: 'grail' } : null;
  const low = rows.filter(r => r.low);
  const rank = met ? (grail.met ? 3 : 2) : ess.have > 0 || low.length || sum > 0 ? 1 : 0;
  return { ess, low, ways, xm, grail, stage, next, rank };
}

/** A pillar's standing in a few words, for a menu: "Essential 71%", "Essential", "Extra mile 2 of 5", "Grail". */
export function brief(M) {
  if (!M) return '';
  const s = M.stage;
  return s.id === 'ess' ? (M.rank ? `Essential ${s.pct}%` : 'Not started') : s.id === 'xm' ? `Extra mile ${s.have} of ${s.of}` : s.id === 'grail' ? `Grail ${s.have} of ${s.of}` : s.name;
}
/** The name of a rank: nothing yet, under the line, Essential, the Grail. */
export const rankName = n => ['', 'Under the line', 'Essential', 'Grail'][n] || '';

// ---------- Food and Power: no ladders, so their checks are built from what the app already measures ----------

/**
 * Food. c: { days (food at home with the shops shut; null when none is logged), nocook (a day or more needs no cooking),
 *   cook (a way to cook that works in a power cut), cookTip (what the stove still waits on, in the app's own words), cookLow (a wood, charcoal or spirit stove: makeshift), pot, lighters, openers
 *   (logged at home), ways (the ways to eat that count), wayTip (what would add one), stove (the tier of the best gas stove, by its facts) }.
 */
export function foodChecks(c) {
  c = c || {};
  const d = num(c.days), n = v => Math.max(0, num(v) || 0), kit = (id, name, have, need, one, two) => ({ id, band: 'ess', group: 'kit', groupName: 'The cooking kit', name, ok: n(have) >= need,
    share: clamp(n(have) / need), miss: n(have) > 0 ? two : one, go: 'gear:cook' });
  return [
    dayCheck(d, LINE, { id: 'fd14', group: 'days', groupName: 'Two weeks of food', name: 'Food at home for two weeks, with the shops shut', go: 'add-food', cta: `Add ${days(Math.max(0, stepFor(d) - (d || 0)))} of food` }),
    { id: 'fnc', band: 'ess', group: 'nocook', groupName: 'No-cook food', name: 'A day or more of food that needs no cooking', ok: !!c.nocook, miss: 'a day of food that needs no cooking', go: 'ways:eat' },
    { id: 'fcl', band: 'low', group: 'cook', groupName: 'A way to cook', name: 'A wood, charcoal or spirit stove', ok: !!c.cookLow, go: 'ways:eat' },
    { id: 'fck', band: 'ess', group: 'cook', groupName: 'A way to cook', name: 'A gas stove and fuel, or a hob that works in a power cut', ok: !!c.cook, miss: c.cookTip || 'a stove you can carry, and fuel', go: 'ways:eat' },
    kit('fkp', 'A pot', c.pot, 1, 'a pot', 'a pot'),
    kit('fkl', 'Two lighters, or two boxes of matches', c.lighters, 2, 'two lighters', 'a second lighter'),
    kit('fko', 'Two can openers', c.openers, 2, 'two can openers', 'a second can opener'),
    dayCheck(d, 30, { id: 'fd30', band: 'longer', name: 'A month of food', go: 'add-food' }),
    dayCheck(d, 90, { id: 'fd90', band: 'longer', name: 'Three months of food, rotated', go: 'add-food' }),
    { id: 'fw2', band: 'backup', name: 'A second way to eat', ok: n(c.ways) >= 2, miss: c.wayTip || 'a second way to eat', go: 'ways:eat' },
    { id: 'fst', band: 'gear', name: 'A certified gas stove with a cut-off', ok: n(c.stove) >= 3, miss: 'a certified gas stove with a cut-off', go: 'gear:cook' },
    dayCheck(d, 365, { id: 'fd365', band: 'grail', name: 'A year of food', go: 'add-food' }),
    { id: 'fw3', band: 'grail', name: 'Three ways to eat', ok: n(c.ways) >= 3, miss: 'a third way to eat', go: 'ways:eat' },
  ];
}

/**
 * Power. c: { days (power for what the household keeps on; null when none is logged), lights (torches, headlamps and lanterns at
 *   home), heads (people), candles, stored (a bank or station holds a day of phone power), spare (a second bank or station, or spare cells), refill (a solar panel, or a charger
 *   for the car), drill (the dark drill has been run and is in date), lightWays, chargeWays (the ways that count), lightTip,
 *   chargeTip (what would add one), station, lantern (the tier of the best one, by its facts) }.
 */
export function powerChecks(c) {
  c = c || {};
  const d = num(c.days), n = v => Math.max(0, num(v) || 0), heads = Math.max(1, Math.round(n(c.heads)) || 1), lack = Math.max(0, heads - n(c.lights));
  return [
    dayCheck(d, LINE, { id: 'pd14', group: 'days', groupName: 'Two weeks of power', name: 'Power for what you keep on, for two weeks', go: 'addpower', cta: `Add ${days(Math.max(0, stepFor(d) - (d || 0)))} of stored power` }),
    { id: 'plc', band: 'low', group: 'light', groupName: 'A light each', name: 'Candles', ok: !!c.candles, go: 'gear:light' },
    { id: 'pl', band: 'ess', group: 'light', groupName: 'A light each', name: 'A torch, headlamp or lantern for each person', ok: lack === 0, share: clamp(n(c.lights) / heads), fig: `${Math.min(n(c.lights), heads)} of ${heads}`,
      miss: lack === 1 ? 'one more light' : `${lack} more lights`, go: 'gear:light' },
    { id: 'pb', band: 'ess', group: 'bank', groupName: 'Stored power', name: 'A bank or station that holds a day of phone power', ok: !!c.stored, miss: 'a power bank', go: 'ways:charge' },
    // The line is a second store: a spare bank, or spare cells for the lights. A panel or a car charger holds it too, and is asked for past the line, as a second way to charge.
    { id: 'pr', band: 'ess', group: 'refill', groupName: 'A spare', name: 'A second power bank, spare cells, or a way to refill', ok: !!c.refill || !!c.spare, miss: 'a second power bank, or spare cells for your lights', go: 'ways:charge' },
    { id: 'pdr', band: 'ess', group: 'drill', groupName: 'A night tried', name: 'The dark drill, run and in date', ok: !!c.drill, miss: 'run the dark drill', go: 'proof:dark' },
    dayCheck(d, 30, { id: 'pd30', band: 'longer', name: 'A month of power', go: 'addpower' }),
    dayCheck(d, 90, { id: 'pd90', band: 'longer', name: 'Three months of power', go: 'addpower' }),
    { id: 'pw2', band: 'backup', name: 'Two ways to light the home', ok: n(c.lightWays) >= 2, miss: c.lightTip || 'a second way to light the home', go: 'ways:light' },
    { id: 'pc2', band: 'backup', name: 'Two ways to charge a phone', ok: n(c.chargeWays) >= 2, miss: c.chargeTip || 'a second way to charge a phone', go: 'ways:charge' },
    { id: 'ps3', band: 'gear', name: 'A station with its watts, cells and delivered share known', ok: n(c.station) >= 3, miss: n(c.station) >= 2 ? 'the facts of your power station' : 'a power station with its watt-hours printed', go: 'gear:power' },
    { id: 'ps4', band: 'gear', name: 'A station built to last and to refill', ok: n(c.station) >= 4, miss: 'a station built to last, with a refill you have tried', go: 'gear:power' },
    { id: 'pn3', band: 'gear', name: 'A lantern with its lumens and run time stated', ok: n(c.lantern) >= 3, miss: n(c.lantern) >= 2 ? 'the facts of your lantern' : 'a lantern that lights a room', go: 'gear:light' },
    { id: 'ps5', band: 'grail', name: 'A station that lives off the sun', ok: n(c.station) >= 5, miss: 'a day of sun that puts back a day of your use', go: 'gear:power' },
    { id: 'pw3', band: 'grail', name: 'Three ways to light the home, and three to charge', ok: n(c.lightWays) >= 3 && n(c.chargeWays) >= 3, miss: n(c.lightWays) < 3 ? 'a third way to light the home' : 'a third way to charge a phone',
      go: n(c.lightWays) < 3 ? 'ways:light' : 'ways:charge' },
  ];
}
