import test from 'node:test';
import assert from 'node:assert/strict';
import * as CM from '../js/comms.js';
import * as T from '../js/three.js';

const FULL = { people: [{ name: 'A', number: '555 0101' }, { name: 'B', number: '555 0102' }], emergency: '000', near: 'The lobby', far: 'The library in the next town', contactName: 'Aunt', contactNumber: '+00 1 000', jobs: 'A texts B. B fetches the dog.',
  other: '', stations: [{ name: 'News FM', freq: '90.0' }], printed: true };

test('the plan card: five parts, read as flags, with the first thing still missing named', () => {
  assert.deepEqual(CM.cardFlags(CM.blankCard()), { numbers: false, places: false, contact: false, jobs: false, stations: false, filled: 0, of: 5, printed: false });
  assert.deepEqual(CM.cardFlags(FULL), { numbers: true, places: true, contact: true, jobs: true, stations: true, filled: 5, of: 5, printed: true });
  assert.equal(CM.cardLack(CM.blankCard()), 'a phone number for each of you');
  assert.equal(CM.cardLack({ people: [{ name: 'A', number: '1' }] }), 'the emergency number where you live');      // no country's number is assumed: the household types its own
  assert.equal(CM.cardLack({ ...FULL, near: '', far: '' }), 'a place to meet near home');
  assert.equal(CM.cardLack({ ...FULL, far: '' }), 'a place to meet outside your area');
  assert.equal(CM.cardLack({ ...FULL, contactNumber: '' }), 'a far contact, with a number');
  assert.equal(CM.cardLack({ ...FULL, jobs: ' ' }), 'who texts whom, and who fetches whom');
  assert.equal(CM.cardLack({ ...FULL, stations: [] }), 'your radio stations');
  assert.equal(CM.cardLack(FULL), '');
  assert.equal(CM.cardFlags({ ...FULL, people: [{ name: 'A', number: '' }] }).numbers, false);      // a name with no number reaches nobody
  assert.equal(CM.cardFlags(null).filled, 0); assert.equal(CM.cardFlags('x').filled, 0);
});

test('a card is cleaned before it is kept: trimmed, cut to length, empty rows dropped', () => {
  const c = CM.cleanCard({ people: [{ name: '  A ', number: ' 1 ' }, { name: '', number: '' }, null, ...Array.from({ length: 12 }, (_, k) => ({ name: 'P' + k, number: String(k) }))], emergency: 'x'.repeat(90), stations: 'nope', printed: 1, updated: 'soon', extra: 'gone' });
  assert.deepEqual(c.people[0], { name: 'A', number: '1' }); assert.equal(c.people.length, CM.MAX_PEOPLE); assert.equal(c.emergency.length, 40);
  assert.deepEqual(c.stations, []); assert.equal(c.printed, true); assert.equal(c.updated, ''); assert.ok(!('extra' in c));
  assert.deepEqual(Object.keys(CM.cleanCard(undefined)).sort(), Object.keys(CM.blankCard()).sort());
});

test('the card on paper: its lines, with nothing empty, and the one rule every card carries', () => {
  const L = CM.cardLines(FULL);
  assert.deepEqual(L.map(x => x[0]), ['A', 'B', 'Emergency', 'Meet near home', 'Meet outside our area', 'Far contact', 'Who does what', 'Radio']);
  assert.equal(L.find(x => x[0] === 'Far contact')[1], 'Aunt · +00 1 000'); assert.equal(L.at(-1)[1], 'News FM 90.0');
  assert.deepEqual(CM.cardLines(CM.blankCard()), []);
  assert.match(CM.CARD_RULE, /^Text first/);
});

test('the copy holds anywhere: no country’s weather band, station or emergency number, and one plain licence warning', () => {
  const all = JSON.stringify([CM.checks({}), CM.NOTES, CM.DRILL, CM.CARD_RULE, CM.LICENCE_NOTE, CM.JOBS]);
  assert.ok(!/NOAA|weather band|weather radio|\b911\b|\b999\b|\b112\b|FRS|GMRS|MURS|\bCB\b|FCC|MCMC/.test(all), 'a country’s own service is named');
  assert.match(CM.LICENCE_NOTE, /check your local licence rules/); assert.match(CM.LICENCE_NOTE, /only warns/);
  assert.match(CM.NOTES.hear, /local FM news stations/); assert.match(CM.NOTES.hear, /write them on the card/);
  for (const id of ['cbw', 'cxm']) assert.match(CM.checks({}).find(c => c.id === id).miss, /local/);
});

test('three jobs, each covered by a way that needs no network and no mains', () => {
  assert.deepEqual(CM.jobs({}), { hear: false, reach: false, find: false, n: 0 });
  assert.deepEqual(CM.jobs({ radio: true, card: true, rally: true, maps: true }), { hear: true, reach: true, find: true, n: 3 });
  assert.equal(CM.jobs({ carRadio: true }).hear, false);                         // the car's radio is makeshift
  assert.equal(CM.jobs({ card: true }).reach, false); assert.equal(CM.jobs({ rally: true }).reach, false);      // numbers on paper and a place to meet, together
  assert.equal(CM.jobs({ paperMap: true }).find, true); assert.equal(CM.jobs(undefined).n, 0);
  assert.deepEqual(CM.JOBS.map(j => j.id), ['hear', 'reach', 'find']);
});

test('Comms in three parts: five rows of the line, three ways past it, and a Grail', () => {
  const none = T.shape(CM.checks({ heads: 2, phones: 2 }));
  assert.deepEqual(none.ess.rows.map(r => [r.id, r.of]), [['hear', 2], ['reach', 4], ['find', 1], ['signal', 1], ['drill', 1]]);
  assert.deepEqual([none.ess.of, none.ess.have, none.rank, none.stage.id], [9, 0, 0, 'ess']);
  assert.equal(none.next.check.id, 'chr'); assert.equal(none.ess.rows[3].next.miss, '2 more whistles');
  // the car radio stands in under the line while no radio is held
  const car = T.shape(CM.checks({ carRadio: true, heads: 2 }));
  assert.deepEqual(car.low.map(r => [r.id, r.low.name]), [['hear', 'The car radio']]); assert.equal(car.rank, 1);
  // the line held: the six answers the interview already asks, the whistles, the stations and the drill
  const line = { radio: true, stations: true, card: true, rally: true, far: true, whoDoes: true, maps: true, whistles: 2, heads: 2, drill: true, phones: 2 };
  const M = T.shape(CM.checks(line));
  assert.deepEqual([M.ess.met, M.rank, M.stage.id, M.low.length], [true, 2, 'xm', 0]);
  assert.deepEqual(M.ways.map(w => [w.id, w.of, w.have]), [['longer', 3, 0], ['backup', 2, 0], ['gear', 2, 0]]); assert.equal(M.grail.of, 3);
  assert.equal(T.shape(CM.checks({ ...line, whistles: 1 })).ess.rows[3].fig, '1 of 2');
  // past it
  const far = T.shape(CM.checks({ ...line, banks: 2, cells: true, cardFresh: true, paperMap: true, walkie: true, sparePhone: true, said: { crank: true, satplan: true }, sat: true, licence: true, mesh: true }));
  assert.deepEqual([far.xm.done, far.grail.met, far.rank, far.stage.id], [true, true, 3, 'top']);
  // a satellite messenger with no paid plan sends nothing: the Grail waits for the household's word
  const sat = CM.checks({ sat: true }).find(c => c.id === 'cxs');
  assert.deepEqual([sat.ok, sat.miss, sat.go], [false, 'say its plan is paid', 'csay:satplan']);
  assert.deepEqual([CM.checks({}).find(c => c.id === 'cxs').go, CM.checks({ mesh: true }).find(c => c.id === 'cbw').ok], ['gear:comms', true]);
  for (const c of CM.checks({})) assert.ok(c.id && c.name && T.BANDS.includes(c.band) && c.go && (c.band === 'low' || c.miss), c.id);
  assert.equal(new Set(CM.checks({}).map(c => c.id)).size, CM.checks({}).length);
});

test('a drill and a card each count for a year', () => {
  assert.equal(CM.fresh('2026-12-04', '2026-12-04'), true); assert.equal(CM.fresh('2025-12-04', '2026-12-04'), true); assert.equal(CM.fresh('2025-12-03', '2026-12-04'), false);
  assert.equal(CM.fresh('2026-12-05', '2026-12-04'), false); assert.equal(CM.fresh('', '2026-12-04'), false); assert.equal(CM.fresh(undefined, '2026-12-04'), false);
  assert.equal(CM.DRILL.how.length, 4); assert.match(CM.DRILL.how[0], /flight mode/);
});
