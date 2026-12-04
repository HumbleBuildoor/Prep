// Proof: what a household has tried, and what it has been taught.
// A rank says what is on the shelves and in the plan. A drill says whether it works: the torch that was flat, the tin with no opener,
// the bag that was too heavy. A class says someone can use what is in the first-aid kit. Both go out of date, so both carry one.
//
// This file is the drills, the classes and their dates. It has no DOM and no storage, so it can be tested in Node.
// The record lives in the settings as proof: { drills: [{ id, drill, at, found: [{ text, fixed }], n? }], skills: [{ id, kind, name?, who?, taken, until, practised? }] }.

import { daysLeft } from './calc.js';
import { dayAfter } from './todo.js';

/**
 * The drills, smallest first. Each proves one level of the ladder, and is offered once that rank is held.
 *   again    days until it is due again. Leaving is practised twice a year, as the Red Cross asks of a household's way out; the two at home once a year, the app's own step.
 *   measure  one figure the drill gives that nothing else can: the household's own, not a standard one.
 *   fails    what most often goes wrong, to tick. Anything else is typed in the household's own words.
 */
export const DRILLS = [
  { id: 'dark', level: 30, t: 'home', name: 'Lights out', title: 'An evening with the lights out', takes: 'One evening', again: 365,
    how: ['Pick an evening. From dusk, use no mains power for 3 hours: no lights, no sockets, no hob that needs it.',
      'Leave the main switch on and the fridge shut. Anything medical stays plugged in.',
      'Light the home, make a meal and charge a phone with what you have.',
      'In the dark, find your first-aid kit, your water and each grab bag.'],
    safe: 'No candle left burning alone. A gas stove only where you said there is fresh air.',
    fails: ['A torch was flat or missing', 'Too dark to cook or move about safely', 'Could not make a hot meal', 'A phone could not be charged', 'Could not find something in the dark', 'Someone was scared or bored'] },
  { id: 'door', level: 40, t: 'you', name: 'Out the door', title: 'Out the door, timed', takes: '15 minutes', again: 182,
    how: ['Say "go" and start a timer on a phone.',
      'Everyone takes their bag, papers, keys, phone and shoes. Pets go in their carriers.',
      'Stop the timer when everyone is outside with everything: at the car, if you would drive.',
      'Back inside, open each bag and check it against the app.'],
    safe: 'Walk on the stairs. This tests the plan, not your speed.',
    measure: { label: 'Minutes until everyone was outside', unit: 'min', max: 600 },
    fails: ['A bag was not where it should be', 'A bag was too heavy to carry', 'Something was missing from a bag', 'Papers or keys took time to find', 'A pet would not go in its carrier', 'Nobody knew where to meet'] },
  { id: 'stores', level: 50, t: 'home', name: 'Two days on your stores', title: 'Two days on your stores', takes: 'Two days', again: 365,
    how: ['Pick two days at home: a weekend works. No shopping, no deliveries.',
      'Drink and cook with stored water only. Keep the taps for washing and the toilet.',
      'Eat only from your stores, cooked the way you would in a power cut.',
      'Count the litres of drinking water you use.'],
    safe: 'Stop if anyone feels unwell. Medicines, and anything a baby needs, are not part of the test.',
    measure: { label: 'Litres of drinking water used', unit: 'L', max: 2000, days: 2 },
    fails: ['Water ran short', 'Food nobody wanted to eat', 'Could not cook something', 'Nothing to open a tin with', 'Phone power ran short', 'Washing or the toilet was a problem', 'A pet ran short'] },
];

/** The classes the app knows by name. A radio licence is logged like one: a day it was given and a day it ends. Anything else is logged in the household's own words. */
export const SKILLS = [{ id: 'firstaid', name: 'First aid' }, { id: 'cpr', name: 'CPR' }, { id: 'bleed', name: 'Bleeding control' }, { id: 'tq', name: 'Tourniquet practice' }, { id: 'radio', name: 'Radio licence' }, { id: 'other', name: 'Another class' }];
/** The classes that count as someone trained in first aid. */
export const AID = ['firstaid', 'cpr', 'bleed'];
/**
 * What counts as knowing how to put a tourniquet on: a bleeding-control class in date, or hands-on practice with the household's
 * own tourniquet. Practice is logged like a class and has no certificate, so it counts for a year: the app's own step.
 */
export const TQ = ['bleed', 'tq'];
export const TQ_YEARS = 1;
/** Days after which a skill is worth practising again: hands-on first-aid skills fall off within about 90 days of a class (Anderson, Gaetz and Masse, 2011). */
export const PRACTISE_DAYS = 90;

const list = v => (Array.isArray(v) ? v : []);
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
export const drillOf = id => DRILLS.find(d => d.id === id) || null;
export const skillName = k => (k && k.kind === 'other' ? String(k.name || '').trim() || 'A class' : (SKILLS.find(x => x.id === (k || {}).kind) || { name: 'A class' }).name);

/** The date n years after a date, for a certificate that says how long it lasts and not when it ends. The 29th of February ends on the 28th. */
export function yearsAfter(date, n) {
  if (!isDate(date)) return '';
  const [y, m, d] = date.split('-').map(Number), t = new Date(Date.UTC(y + Math.round(n), m - 1, d));
  if (t.getUTCMonth() !== m - 1) t.setUTCDate(0);
  return t.getUTCFullYear() + '-' + String(t.getUTCMonth() + 1).padStart(2, '0') + '-' + String(t.getUTCDate()).padStart(2, '0');
}

/**
 * Where one drill stands today: { drill, runs (latest first), last, at, due, left, fresh, open, found, fixed }.
 * fresh: it has been run and is not yet due again. open: what failed and is not fixed yet, across every run, as { run, i, text, at }.
 * A run dated after today is not counted: it has not happened.
 */
export function drillState(proof, id, today) {
  const drill = drillOf(id);
  if (!drill) return null;
  const runs = list((proof || {}).drills).filter(r => r && r.drill === id && isDate(r.at) && r.at <= today).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  const last = runs[0] || null, due = last ? dayAfter(last.at, drill.again) : '', left = last ? daysLeft(due, today) : null, open = [];
  let found = 0;
  for (const r of runs) list(r.found).forEach((f, i) => { if (!f || !f.text) return; found++; if (!f.fixed) open.push({ run: r.id, i, text: f.text, at: r.at }); });
  return { drill, runs, last, at: last ? last.at : '', due, left, fresh: left !== null && left >= 0, open, found, fixed: found - open.length };
}

/** Where one class stands today: in date until its certificate ends, and worth practising again after PRACTISE_DAYS without practice. */
export function skillState(k, today) {
  const left = isDate(k.until) ? daysLeft(k.until, today) : null, base = isDate(k.practised) && k.practised > k.taken ? k.practised : k.taken;
  const since = isDate(base) ? Math.max(0, -daysLeft(base, today)) : null;
  return { ...k, label: skillName(k), aid: AID.includes(k.kind), left, fresh: left !== null && left >= 0, since, stale: since !== null && since > PRACTISE_DAYS };
}

/**
 * The proof a household has, against the rank it holds (passed: the last level of the ladder it has passed).
 * Returns { all, held, offered, next, done, of, proven, skills, trained, inDate }:
 *   all      every drill's state           held    those whose rank is held
 *   offered  what the ladder shows: the drills in date, and the first one that is not. One drill is asked for at a time, smallest first.
 *   next     the first drill of a held rank that is not in date, or null
 *   proven   every drill of the ranks held is in date (and there is at least one)
 *   skills   every class, soonest to end first    trained  someone holds a first-aid class in date    inDate  how many classes are in date
 *   tq       someone has a bleeding-control class or a tourniquet practice in date
 */
export function read(proof, passed, today) {
  const all = DRILLS.map(d => drillState(proof, d.id, today)), held = all.filter(x => x.drill.level <= (Number(passed) || 0)), offered = [];
  for (const x of held) { offered.push(x); if (!x.fresh) break; }
  const skills = list((proof || {}).skills).filter(k => k && isDate(k.taken)).map(k => skillState(k, today)).sort((a, b) => (a.left === null ? 1 : b.left === null ? -1 : a.left - b.left));
  return { all, held, offered, next: held.find(x => !x.fresh) || null, done: held.filter(x => x.fresh).length, of: held.length, proven: held.length > 0 && held.every(x => x.fresh),
    skills, trained: skills.some(k => k.aid && k.fresh), tq: skills.some(k => TQ.includes(k.kind) && k.fresh), inDate: skills.filter(k => k.fresh).length };
}

/** What falls due ahead: a drill to run again, a certificate that ends. Each { key, go, name, kind, date }. What is already out of date is a mission, not a date. */
export function upcoming(proof, today) {
  const out = [];
  for (const d of DRILLS) { const x = drillState(proof, d.id, today); if (x.fresh) out.push({ key: 'drill:' + d.id, go: d.id, name: d.title, kind: 'Run again by', date: x.due }); }
  for (const k of list((proof || {}).skills)) {
    if (!k || !isDate(k.taken)) continue;
    const x = skillState(k, today);
    if (x.fresh) out.push({ key: 'skill:' + k.id, go: 'skills', name: x.label + (k.who ? ', ' + String(k.who).trim() : ''), kind: 'Valid until', date: k.until });
  }
  return out;
}

/** The household's own figure from a drill's measure: litres a person a day, from the litres used over the drill's days. Null without people or a figure. */
export function perHead(drill, n, people) {
  const days = drill && drill.measure && drill.measure.days, v = Number(n), p = Number(people);
  return days && v > 0 && p > 0 ? v / p / days : null;
}

// ---------- changes: each returns a new record, and leaves the one it was given alone ----------
const base = proof => ({ ...(proof || {}), drills: list((proof || {}).drills).slice(), skills: list((proof || {}).skills).slice() });

/** Logs a drill as run: run is { id, drill, at, found: [text], n? }. What failed is kept once each, in the order given. Returns null when it cannot be logged. */
export function logRun(proof, run) {
  const d = drillOf((run || {}).drill);
  if (!d || !run.id || !isDate(run.at)) return null;
  const seen = new Set(), found = [];
  for (const t of list(run.found)) { const text = String(t || '').trim().slice(0, 200), k = text.toLowerCase(); if (text && !seen.has(k)) { seen.add(k); found.push({ text, fixed: false }); } }
  const n = Number(run.n), p = base(proof);
  p.drills.push({ id: String(run.id), drill: d.id, at: run.at, found, ...(d.measure && run.n !== '' && run.n !== null && run.n !== undefined && n > 0 && n <= d.measure.max ? { n } : {}) });
  return p;
}
/** Marks one thing a drill found as fixed, or as not fixed after all. */
export function setFixed(proof, runId, i, fixed) {
  const p = base(proof);
  p.drills = p.drills.map(r => (r && r.id === runId ? { ...r, found: list(r.found).map((f, j) => (j === Number(i) ? { ...f, fixed: !!fixed } : f)) } : r));
  return p;
}
export function dropRun(proof, runId) { const p = base(proof); p.drills = p.drills.filter(r => r && r.id !== runId); return p; }

/** Adds a class, or replaces the one with the same id: { id, kind, name?, who?, taken, until, practised? }. Returns null when it cannot be saved. */
export function saveSkill(proof, k) {
  if (!k || !k.id || !SKILLS.some(x => x.id === k.kind) || !isDate(k.taken) || !isDate(k.until) || k.until < k.taken) return null;
  if (k.kind === 'other' && !String(k.name || '').trim()) return null;
  const p = base(proof), clean = { id: String(k.id), kind: k.kind, taken: k.taken, until: k.until,
    ...(k.kind === 'other' ? { name: String(k.name).trim().slice(0, 60) } : {}), ...(String(k.who || '').trim() ? { who: String(k.who).trim().slice(0, 40) } : {}), ...(isDate(k.practised) ? { practised: k.practised } : {}) };
  const at = p.skills.findIndex(x => x && x.id === clean.id);
  if (at >= 0) p.skills[at] = clean; else p.skills.push(clean);
  return p;
}
export function dropSkill(proof, id) { const p = base(proof); p.skills = p.skills.filter(k => k && k.id !== id); return p; }
/** Notes that a skill was practised on a day, which starts its 90 days again. */
export function practise(proof, id, date) {
  const p = base(proof);
  p.skills = p.skills.map(k => (k && k.id === id && isDate(date) ? { ...k, practised: date } : k));
  return p;
}
