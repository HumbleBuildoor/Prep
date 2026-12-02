// Overwatch: what matters most right now, worked out from the app's own figures. No model is called here, and nothing is sent
// anywhere: these are rules. A model, when one is connected, only adds to what they say.

const one = v => { const r = Math.round(v * 10) / 10; return Number.isInteger(r) ? String(r) : r.toFixed(1); };
const stop = t => { const s = String(t || '').trim(); return /[.!?]$/.test(s) ? s : s + '.'; };

/**
 * The moves that matter, the weightiest first. st:
 *   reads    [{ id, label, days }]   the days at home if everything stopped; days is null where nothing is logged
 *   threat   { text, level } | null  what the command centre found outside, at watch or warning
 *   flags    [{ text, where }]       what the household's own answers flag
 *   due30    how many dated things run out within 30 days
 *   mission  { title, add } | null   the mission that is active
 * The order: a warning outside; anything under a day at home; a watch outside; what is not logged; what runs out first; flags; dates.
 * Each move is { id, kind, text, sub, go }: kind is warn | watch | gap | flag | date | ok, and go names where a tap leads
 * (watch, board:<id>, todo, mission, or '').
 */
export function moves(st) {
  const s = st || {}, reads = Array.isArray(s.reads) ? s.reads : [], out = [];
  // Severity decides the order, not where a thing comes from: a warning outside, then what is red at home, then a watch outside.
  const threat = s.threat && s.threat.text ? { id: 'threat', kind: s.threat.level === 'warn' ? 'warn' : 'watch', text: `Outside: ${s.threat.text}`, sub: 'From the forecast and the sky', go: 'watch' } : null;
  if (threat && threat.kind === 'warn') out.push(threat);
  const none = reads.filter(r => r.days === null || r.days === undefined), known = reads.filter(r => r.days !== null && r.days !== undefined).sort((a, b) => a.days - b.days);
  const red = known.filter(r => r.days < 1);
  for (const r of red) out.push({ id: 'red:' + r.id, kind: 'warn', text: `${r.label} lasts ${one(r.days)} ${one(r.days) === '1' ? 'day' : 'days'} at home`, sub: 'Under a day if everything stopped', go: 'board:' + r.id });
  if (threat && threat.kind === 'watch') out.push(threat);
  if (none.length) out.push({ id: 'none', kind: 'gap', text: `No ${none.map(r => r.label.toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' or $1')} logged yet`, sub: 'Nothing can be counted until it is', go: 'board:' + none[0].id });
  // The weakest link: what runs out first, and how far ahead of the next thing. Under a day apart they end together.
  if (known.length >= 2 && known[1].days - known[0].days >= 1 && !red.includes(known[0])) {
    const a = known[0], b = known[1];
    out.push({ id: 'weak:' + a.id, kind: 'gap', text: `${a.label} ends ${one(b.days - a.days)} days before ${b.label.toLowerCase()}`, sub: `${a.label} ${one(a.days)} d · ${b.label.toLowerCase()} ${one(b.days)} d`, go: 'board:' + a.id });
  }
  (Array.isArray(s.flags) ? s.flags : []).slice(0, 2).forEach((f, i) => { if (f && f.text) out.push({ id: 'flag:' + i, kind: 'flag', text: String(f.text).replace(/[.]$/, ''), sub: f.where || '', go: 'todo' }); });
  const due = Math.max(0, Math.round(Number(s.due30) || 0));
  if (due) out.push({ id: 'due', kind: 'date', text: `${due} ${due === 1 ? 'thing runs' : 'things run'} out of date within 30 days`, sub: 'Use or replace the soonest first', go: 'todo' });
  if (!out.length) out.push({ id: 'quiet', kind: 'ok', text: s.mission && s.mission.title ? `All quiet. Next: ${s.mission.title}` : 'All quiet', sub: (s.mission && s.mission.add) || '', go: s.mission ? 'mission' : '' });
  return out;
}
/** The one line for Home: the weightiest move, as a sentence. */
export const line = ms => stop(((ms || [])[0] || { text: 'All quiet' }).text);

/** The lengths a figure is read against: the same ones the ladder asks for. */
export const MARKS = [3, 7, 14, 30, 90, 365];
/**
 * Why a need lasts the days it does, from its own lines (calc.js): what there is, what a day takes, and which line sets the days.
 * need: { lines: [{ label, have, unit, perDay, days, essential, soft }], limit }. Returns { limit, lines, next }:
 *   limit  the line that sets the days: { label, have, unit, perDay, days }
 *   lines  every line that could set them, each with sets: true on the one that does
 *   next   { mark, add, unit }: the next length, and what to add of the limiting thing to reach it; null past the last one
 * null when nothing sets the days.
 */
export function explain(need) {
  const n = need || {}, L = n.limit;
  if (!L || !(L.perDay > 0) || !Number.isFinite(L.days)) return null;
  const lines = (n.lines || []).filter(l => l.essential !== false && !l.soft && l.perDay > 0 && Number.isFinite(l.days)).map(l => ({ label: l.label, have: l.have, unit: l.unit, perDay: l.perDay, days: l.days, sets: l === L }));
  const mark = MARKS.find(m => m > L.days + 1e-9);
  return { limit: { label: L.label, have: L.have, unit: L.unit, perDay: L.perDay, days: L.days }, lines, next: mark ? { mark, add: Math.max(0, mark * L.perDay - L.have), unit: L.unit } : null };
}
