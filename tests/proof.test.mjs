import test from 'node:test';
import assert from 'node:assert/strict';
import * as P from '../js/proof.js';

// Made-up records: nobody's real drills or classes.
const T = '2026-11-30';
const run = (id, drill, at, found = [], extra = {}) => ({ id, drill, at, found: found.map(text => ({ text, fixed: false })), ...extra });

test('a drill that has never been run is not fresh, and has no date', () => {
  const x = P.drillState({}, 'dark', T);
  assert.equal(x.fresh, false); assert.equal(x.last, null); assert.equal(x.due, ''); assert.equal(x.left, null);
  assert.deepEqual(x.open, []);
  assert.equal(P.drillState({}, 'nope', T), null);
});

test('a drill counts until it is due again: a year at home, half a year for leaving', () => {
  let x = P.drillState({ drills: [run('a', 'dark', '2026-10-12')] }, 'dark', T);
  assert.equal(x.fresh, true); assert.equal(x.due, '2027-10-12'); assert.equal(x.left, 316);
  x = P.drillState({ drills: [run('a', 'dark', '2025-11-29')] }, 'dark', T);
  assert.equal(x.fresh, false); assert.equal(x.left, -1);
  x = P.drillState({ drills: [run('a', 'door', '2026-06-01')] }, 'door', T);
  assert.equal(x.due, '2026-11-30'); assert.equal(x.fresh, true); assert.equal(x.left, 0);      // due today still counts today
  assert.equal(P.drillState({ drills: [run('a', 'door', '2026-05-31')] }, 'door', T).fresh, false);
});

test('the latest run decides, and a run dated after today has not happened', () => {
  const p = { drills: [run('a', 'dark', '2024-01-01'), run('b', 'dark', '2026-09-01'), run('c', 'dark', '2027-01-01'), run('d', 'door', '2026-11-01')] };
  const x = P.drillState(p, 'dark', T);
  assert.equal(x.at, '2026-09-01'); assert.deepEqual(x.runs.map(r => r.id), ['b', 'a']);
});

test('what failed stays open across runs until it is fixed', () => {
  let p = { drills: [run('a', 'dark', '2026-01-10', ['A torch was flat or missing', 'Could not make a hot meal']), run('b', 'dark', '2026-10-12', ['No spare batteries'])] };
  let x = P.drillState(p, 'dark', T);
  assert.deepEqual(x.open.map(o => [o.run, o.i, o.text]), [['b', 0, 'No spare batteries'], ['a', 0, 'A torch was flat or missing'], ['a', 1, 'Could not make a hot meal']]);
  assert.equal(x.found, 3); assert.equal(x.fixed, 0);
  p = P.setFixed(p, 'a', 1, true); x = P.drillState(p, 'dark', T);
  assert.equal(x.open.length, 2); assert.equal(x.fixed, 1);
  p = P.setFixed(p, 'a', 1, false); assert.equal(P.drillState(p, 'dark', T).open.length, 3);
  assert.equal(P.drillState(P.dropRun(p, 'b'), 'dark', T).at, '2026-01-10');
});

test('logging a drill keeps what failed once each, and a measure only where the drill has one', () => {
  let p = P.logRun(null, { id: 'r1', drill: 'door', at: '2026-11-30', found: [' A bag was too heavy to carry ', '', 'a bag was too heavy to carry', 'Shoes'], n: '7' });
  assert.deepEqual(p.drills, [{ id: 'r1', drill: 'door', at: '2026-11-30', found: [{ text: 'A bag was too heavy to carry', fixed: false }, { text: 'Shoes', fixed: false }], n: 7 }]);
  p = P.logRun(p, { id: 'r2', drill: 'dark', at: '2026-11-29', found: [], n: 5 });
  assert.equal('n' in p.drills[1], false);
  assert.equal(P.logRun(p, { id: 'r3', drill: 'stores', at: '2026-11-30', n: 0 }).drills[2].n, undefined);
  assert.equal(P.logRun(p, { id: 'r3', drill: 'stores', at: '2026-11-30', n: 12.5 }).drills[2].n, 12.5);
  assert.equal(P.logRun(p, { id: 'r3', drill: 'what', at: '2026-11-30' }), null);
  assert.equal(P.logRun(p, { id: 'r3', drill: 'dark', at: 'yesterday' }), null);
  assert.equal(p.drills.length, 2);                              // the record given is left alone
});

test('one drill is offered at a time, smallest first, and only for a rank that is held', () => {
  let r = P.read({}, 20, T);
  assert.equal(r.of, 0); assert.equal(r.proven, false); assert.equal(r.next, null); assert.deepEqual(r.offered, []);
  r = P.read({}, 50, T);
  assert.deepEqual(r.held.map(x => x.drill.id), ['dark', 'door', 'stores']); assert.deepEqual(r.offered.map(x => x.drill.id), ['dark']); assert.equal(r.next.drill.id, 'dark');
  r = P.read({ drills: [run('a', 'dark', '2026-10-12')] }, 40, T);
  assert.deepEqual(r.offered.map(x => [x.drill.id, x.fresh]), [['dark', true], ['door', false]]); assert.equal(r.done, 1); assert.equal(r.of, 2); assert.equal(r.proven, false);
  r = P.read({ drills: [run('a', 'dark', '2026-10-12'), run('b', 'door', '2026-11-01')] }, 40, T);
  assert.equal(r.proven, true); assert.equal(r.next, null);
  r = P.read({ drills: [run('a', 'dark', '2026-10-12'), run('b', 'door', '2026-11-01')] }, 50, T);
  assert.equal(r.proven, false); assert.equal(r.next.drill.id, 'stores');       // a new rank is to be proven again
  r = P.read({ drills: [run('b', 'stores', '2026-11-01')] }, 50, T);
  assert.deepEqual(r.offered.map(x => x.drill.id), ['dark']); assert.equal(r.done, 1);   // a later drill run early still counts as run
});

test('a class is in date until its certificate ends, and worth practising after 90 days', () => {
  const k = { id: 's1', kind: 'firstaid', who: 'Sam', taken: '2026-06-01', until: '2028-06-01' };
  let x = P.skillState(k, T);
  assert.equal(x.fresh, true); assert.equal(x.aid, true); assert.equal(x.label, 'First aid'); assert.equal(x.since, 182); assert.equal(x.stale, true);
  x = P.skillState({ ...k, practised: '2026-11-01' }, T);
  assert.equal(x.since, 29); assert.equal(x.stale, false);
  assert.equal(P.skillState({ ...k, until: '2026-11-29' }, T).fresh, false);
  assert.equal(P.skillState({ id: 'o', kind: 'other', name: 'Radio licence', taken: '2026-01-01', until: '2030-01-01' }, T).label, 'Radio licence');
  assert.equal(P.skillState({ id: 'o', kind: 'other', name: 'Radio licence', taken: '2026-01-01', until: '2030-01-01' }, T).aid, false);
});

test('someone trained in first aid means a first-aid class in date, whoever holds it', () => {
  const p = { skills: [{ id: 'a', kind: 'other', name: 'Radio licence', taken: '2026-01-01', until: '2030-01-01' }, { id: 'b', kind: 'cpr', taken: '2023-01-01', until: '2025-01-01' }] };
  let r = P.read(p, 40, T);
  assert.equal(r.trained, false); assert.equal(r.inDate, 1); assert.deepEqual(r.skills.map(k => k.id), ['b', 'a']);        // soonest to end first
  r = P.read({ skills: [...p.skills, { id: 'c', kind: 'bleed', taken: '2026-10-01', until: '2027-10-01' }] }, 40, T);
  assert.equal(r.trained, true); assert.equal(r.inDate, 2);
});

test('saving a class asks for its dates, and a name for a class of the household\'s own', () => {
  assert.equal(P.saveSkill({}, { id: 'a', kind: 'firstaid', taken: '2026-06-01' }), null);
  assert.equal(P.saveSkill({}, { id: 'a', kind: 'firstaid', taken: '2026-06-01', until: '2026-05-01' }), null);
  assert.equal(P.saveSkill({}, { id: 'a', kind: 'other', taken: '2026-06-01', until: '2027-06-01' }), null);
  assert.equal(P.saveSkill({}, { id: 'a', kind: 'juggling', taken: '2026-06-01', until: '2027-06-01' }), null);
  let p = P.saveSkill({ drills: [run('r', 'dark', '2026-01-01')] }, { id: 'a', kind: 'firstaid', who: ' Sam ', taken: '2026-06-01', until: '2028-06-01', name: 'ignored' });
  assert.deepEqual(p.skills, [{ id: 'a', kind: 'firstaid', taken: '2026-06-01', until: '2028-06-01', who: 'Sam' }]); assert.equal(p.drills.length, 1);
  p = P.saveSkill(p, { id: 'a', kind: 'cpr', taken: '2026-07-01', until: '2027-07-01' });
  assert.equal(p.skills.length, 1); assert.equal(p.skills[0].kind, 'cpr'); assert.equal('who' in p.skills[0], false);
  p = P.practise(p, 'a', '2026-11-30'); assert.equal(p.skills[0].practised, '2026-11-30');
  assert.deepEqual(P.dropSkill(p, 'a').skills, []);
});

test('a certificate that lasts some years ends on the same day, and the 29th of February on the 28th', () => {
  assert.equal(P.yearsAfter('2026-06-01', 2), '2028-06-01');
  assert.equal(P.yearsAfter('2024-02-29', 1), '2025-02-28');
  assert.equal(P.yearsAfter('2024-02-29', 4), '2028-02-29');
  assert.equal(P.yearsAfter('soon', 1), '');
});

test('what falls due ahead is listed; what is already out of date is not a date any more', () => {
  const p = { drills: [run('a', 'dark', '2026-10-12'), run('b', 'door', '2026-01-01')],
    skills: [{ id: 's', kind: 'firstaid', who: 'Sam', taken: '2026-06-01', until: '2027-03-03' }, { id: 't', kind: 'cpr', taken: '2023-01-01', until: '2025-01-01' }] };
  assert.deepEqual(P.upcoming(p, T), [{ key: 'drill:dark', go: 'dark', name: 'An evening with the lights out', kind: 'Run again by', date: '2027-10-12' },
    { key: 'skill:s', go: 'skills', name: 'First aid, Sam', kind: 'Valid until', date: '2027-03-03' }]);
  assert.deepEqual(P.upcoming(null, T), []);
});

test('two days on the stores give the household its own litres a person a day', () => {
  const d = P.drillOf('stores');
  assert.equal(P.perHead(d, 12, 2), 3);
  assert.equal(P.perHead(d, 12, 0), null);
  assert.equal(P.perHead(P.drillOf('door'), 7, 2), null);
  assert.equal(P.DRILLS.every(x => x.how.length === 4 && x.fails.length >= 6 && x.safe), true);
});

test('a radio licence is logged with the classes, and is no first-aid training', () => {
  const T = '2026-12-01';
  assert.deepEqual(P.SKILLS.map(x => x.id), ['firstaid', 'cpr', 'bleed', 'tq', 'radio', 'other']);
  const p = P.saveSkill({}, { id: 'r', kind: 'radio', taken: '2026-01-10', until: '2031-01-09' });
  assert.equal(p.skills.length, 1);
  const r = P.read(p, 40, T);
  assert.equal(r.skills[0].label, 'Radio licence'); assert.equal(r.skills[0].fresh, true); assert.equal(r.skills[0].aid, false); assert.equal(r.trained, false);
  assert.equal(P.read(P.saveSkill({}, { id: 'r', kind: 'radio', taken: '2020-01-10', until: '2025-01-09' }), 40, T).skills[0].fresh, false);
});

test('tourniquet practice is logged like a class: it counts for the tourniquet, and is no first-aid training', () => {
  const T = '2026-12-04', until = P.yearsAfter('2026-11-01', P.TQ_YEARS);
  assert.equal(until, '2027-11-01'); assert.deepEqual(P.TQ, ['bleed', 'tq']);
  const p = P.saveSkill({}, { id: 'q', kind: 'tq', taken: '2026-11-01', until });
  const r = P.read(p, 40, T);
  assert.deepEqual([r.tq, r.trained, r.skills[0].label, r.skills[0].aid], [true, false, 'Tourniquet practice', false]);
  assert.equal(P.read(p, 40, '2027-11-02').tq, false);                           // a year on, it is due again
  assert.equal(P.read(P.saveSkill({}, { id: 'b', kind: 'bleed', taken: '2026-01-10', until: '2028-01-09' }), 40, T).tq, true);      // a class counts too
  assert.equal(P.read(P.saveSkill({}, { id: 'f', kind: 'firstaid', taken: '2026-01-10', until: '2028-01-09' }), 40, T).tq, false);  // a first-aid class alone does not
  assert.equal(P.read({}, 40, T).tq, false);
});
