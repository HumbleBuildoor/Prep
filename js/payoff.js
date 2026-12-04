// What an action bought. Every useful thing a household does ends by showing what it changed, in the terms that matter: the rank,
// the days of water, food and power, the ways to do each job, what is carried. The app does not track actions one by one. It reads
// the whole of its state before and after (a snapshot), and this file says what moved for the better and how to put it in words.
// It must be true: when nothing moved, it says so, and never praises.
//
// A snapshot (built by the app from its own figures):
//   rank    { n, name }                          the rank held
//   pct     0..99                                the share of the way to the next rank
//   next    ''                                   what the next rank waits on
//   days    { water, food, power }               days at home with everything off; null when nothing is logged
//   ways    { <job>: { n, to } }                 ways that count for each job, and the job in words ("to make water safe")
//   things  { <id>: { level, name } }            the level of the home, each bag, each vehicle
//   slots   { have, of }, set { n, name }        the loadout: slots filled, and the set held
//   worn    pieces carried that have no slot      safeL   litres that can be made safe
//   caps    { have, of }                         jobs the gear covers          pieces  pieces of gear
//   water   { parts: { <id>: { tier, tierName, rung, name } } }      the four parts of the home's water: the band each stands in, and its rung
//   health, hygiene  { days, parts }             days with no pharmacy, or no tap (null when nothing runs out), and their parts likewise
//   three   { <pillar>: { rank, name, pct, xm, grail, label } }      each pillar in three parts (js/three.js): 0 nothing, 1 under the
//                                                line, 2 Essential, 3 the Grail; the share of Essential held; steps of the extra mile and of the Grail held
//   items   everything logged                    confirm  imported items still to confirm      drafts  items needing details

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const d1 = v => (v >= 365 ? '365+' : v >= 10 ? String(Math.round(v)) : String(Math.round(v * 10) / 10));
const plural = (n, one, many) => (n === 1 ? one : many);
const n0 = v => Math.round(v).toLocaleString('en-US');
const DAYS = [['water', 'drinking water with the taps off', 'Drinking water'], ['food', 'food at home', 'Food'], ['power', 'power for phones and light', 'Power']];

/**
 * The changes for the better between two snapshots, the weightiest first. Each: { id, w, head, fig, key }.
 * head says what it means, fig is the figure before and after, key is the part of Home that shows it ('rank', 'water', 'food',
 * 'power' or ''). A change for the worse is not listed: this is what an action bought, not an alarm.
 */
export function diff(a, b) {
  const out = [], add = (id, w, head, fig, key = '') => out.push({ id, w, head, fig, key });
  if (!a || !b) return out;
  const ar = (a.rank || {}).n || 0, br = (b.rank || {}).n || 0;
  if (br > ar) add('rank', 100, `Rank up: ${b.rank.name}`, `Rank ${ar} → ${br}`, 'rank');
  for (const id of Object.keys(b.things || {})) {
    const t = b.things[id], was = ((a.things || {})[id] || {}).level || 0;
    if (t && t.level > was) add('thing:' + id, 80, `${t.name} reached level ${t.level}`, `Level ${was} → ${t.level}`);
  }
  DAYS.forEach(([k, what, label], i) => {
    const x = num((a.days || {})[k]), y = num((b.days || {})[k]);
    if (y === null || (x !== null && y - x < 0.05)) return;
    const more = x === null ? 0 : y - x;
    add(k, 70 - i * 2, x === null ? `${label} is on the board` : y >= 365 ? `${label} now lasts past a year` : `${d1(more)} more ${plural(Number(d1(more)), 'day', 'days')} of ${what}`, `${x === null ? '–' : d1(x)} → ${d1(y)} d`, k);
  });
  // Each pillar in three parts. Reaching Essential, the line, is a moment of its own, and so is the Grail. Under the line, the
  // share of Essential held; past it, each step of the extra mile and of the Grail. These steps are said, and are kept light: a
  // moment is big when a rank, a level or a line is reached, never because a share moved beside a figure.
  for (const id of Object.keys(b.three || {})) {
    const B = b.three[id] || {}, A = (a.three || {})[id], key = DAYS.some(d => d[0] === id) ? id : '';
    if (!A) continue;
    if ((B.rank || 0) > (A.rank || 0) && B.rank >= 2) { add('three:' + id, B.rank === 3 ? 88 : 86, B.rank === 3 ? `${B.label}: the Grail` : `${B.label}: Essential, the line`, `${A.name || 'Not started'} → ${B.name}`, key); continue; }
    if ((B.rank || 0) < 2 && (num(B.pct) || 0) - (num(A.pct) || 0) >= 1) add('ess:' + id, 37, `${B.label}: ${B.pct}% of Essential`, `${A.pct || 0}% → ${B.pct}%`, key);
    if ((B.rank || 0) >= 2 && (B.xm || 0) > (A.xm || 0)) add('xm:' + id, 38, `${B.label}: ${B.xm - (A.xm || 0) === 1 ? 'a step' : `${B.xm - (A.xm || 0)} steps`} of the extra mile`, `${A.xm || 0} → ${B.xm}`, key);
    if ((B.rank || 0) === 2 && (B.grail || 0) > (A.grail || 0)) add('grail:' + id, 39, `${B.label}: closer to the Grail`, `${A.grail || 0} → ${B.grail}`, key);
  }
  // A part that climbed: into a new band it is named by the band, within a band by the rung it now stands on.
  const partUp = (pre, parts, old) => { for (const id of Object.keys(parts || {})) { const p = parts[id], was = (old || {})[id] || {};
    if (p.tier > (was.tier || 0)) add(pre + id, pre === 'wpart:' ? 62 : 61, p.tierName !== (was.tierName || '') ? `${p.name} is now ${p.tierName}` : `${p.name}: ${String(p.rung || '').replace(/^./, c => c.toLowerCase())}`, p.tierName !== (was.tierName || '') ? `${was.tierName || 'None'} → ${p.tierName}` : p.tierName); } };
  partUp('wpart:', (b.water || {}).parts, (a.water || {}).parts);
  // Health and Hygiene, each on its own reading. Health: the days daily medicine lasts. Hygiene: the days the toilet lasts.
  // Then any part of it that climbed.
  for (const [key, pre, label, tail] of [['health', 'h', 'Health', 'your daily medicine lasts'], ['hygiene', 'y', 'Hygiene', 'your toilet lasts with no tap']]) {
    const A = a[key] || {}, B = b[key] || {}, ha = num(A.days), hb = num(B.days);
    if (ha !== null && hb !== null && hb - ha >= 0.05) add(key, 64, `${d1(hb - ha)} more ${plural(Number(d1(hb - ha)), 'day', 'days')} ${tail}`, `${d1(ha)} → ${d1(hb)} d`);
    partUp(pre + 'part:', B.parts, A.parts);
  }
  let treatUp = false;
  for (const id of Object.keys(b.ways || {})) {
    const y = (b.ways[id] || {}).n || 0, x = ((a.ways || {})[id] || {}).n || 0;
    if (y <= x) continue;
    if (id === 'treat') treatUp = true;
    add('ways:' + id, 60, `${x === 0 ? 'You now have a way' : 'Another way'} ${b.ways[id].to}`, `${x} → ${y} ${plural(y, 'way', 'ways')}`);
  }
  const sa = num(a.safeL) || 0, sb = num(b.safeL) || 0;
  if (!treatUp && sb - sa >= 1) add('safe', 55, sa === 0 ? 'You can now make found water safe to drink' : `${n0(sb - sa)} L more water you can make safe`, `${n0(sa)} → ${n0(sb)} L`);
  if (((b.set || {}).n || 0) > ((a.set || {}).n || 0)) add('set', 58, `Loadout set: ${b.set.name}`, `${(a.set || {}).name || 'None'} → ${b.set.name}`);
  const la = (a.slots || {}).have || 0, lb = (b.slots || {}).have || 0;
  if (lb > la) add('slots', 50, `${lb - la} more ${plural(lb - la, 'slot', 'slots')} of your loadout filled`, `${la} → ${lb} of ${(b.slots || {}).of || lb}`);
  if (br === ar && (num(b.pct) || 0) - (num(a.pct) || 0) >= 1) add('pct', 45, `${b.pct - a.pct}% closer to ${b.next || 'the next rank'}`, `${a.pct}% → ${b.pct}%`, 'rank');
  const ca = (a.caps || {}).have || 0, cb = (b.caps || {}).have || 0;
  if (cb > ca) add('caps', 40, `Your gear now covers ${cb} of ${(b.caps || {}).of || cb} jobs`, `${ca} → ${cb}`);
  if ((b.worn || 0) > (a.worn || 0)) add('worn', 30, `${b.worn - a.worn} more carried on you`, `${a.worn || 0} → ${b.worn}`);
  if ((b.pieces || 0) > (a.pieces || 0)) add('pieces', 20, `${b.pieces - a.pieces} ${plural(b.pieces - a.pieces, 'piece', 'pieces')} of gear logged`, `${a.pieces || 0} → ${b.pieces}`);
  if ((a.confirm || 0) > (b.confirm || 0)) add('confirm', 15, `${a.confirm - b.confirm} fewer to confirm`, `${a.confirm} → ${b.confirm || 0} left`);
  if ((a.drafts || 0) > (b.drafts || 0)) add('drafts', 12, `${a.drafts - b.drafts} fewer needing details`, `${a.drafts} → ${b.drafts || 0} left`);
  return out.sort((p, q) => q.w - p.w);
}

/**
 * How loud the moment is. 'big': a rank or a level went up, three or more of the weighty figures moved, or five or more things were
 * logged at once. 'line': something moved. 'none': something was logged and nothing moved, which is said plainly. '': nothing to say.
 */
export function size(changes, a, b) {
  const ch = changes || [], added = ((b || {}).items || 0) - ((a || {}).items || 0);
  if (ch.some(c => c.w >= 80) || ch.filter(c => c.w >= 40).length >= 3 || (added >= 5 && ch.length)) return 'big';
  if (ch.length) return 'line';
  return added > 0 ? 'none' : '';
}

/** What to say when something was logged and no figure moved: the truth, and what the next rank is waiting on. */
export const nothing = b => `Logged. It moves no number yet${b && b.next ? `: your next rank waits on ${b.next}` : ''}.`;

/** Only the bookkeeping moved (a piece logged, one fewer to confirm): true, but no day and no rank changed, and the line says so. */
export const quiet = changes => (changes || []).length > 0 && changes.every(c => c.w < 25);

/** One line for a small moment: the weightiest change, its figure, and how many more there are. */
export function line(changes) {
  const ch = changes || [];
  return ch.length ? { head: ch[0].head, fig: ch[0].fig + (ch.length > 1 ? ` · +${ch.length - 1} more` : '') } : null;
}
