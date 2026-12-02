import test from 'node:test';
import assert from 'node:assert/strict';
import * as OW from '../js/overwatch.js';

const R = (w, f, p) => [{ id: 'water', label: 'Water', days: w }, { id: 'food', label: 'Food', days: f }, { id: 'power', label: 'Power', days: p }];

test('the weakest link is what runs out first, said against the next thing', () => {
  const m = OW.moves({ reads: R(9.2, 6.3, 9) });
  assert.equal(m[0].text, 'Food ends 2.7 days before power'); assert.equal(m[0].go, 'board:food'); assert.equal(m[0].sub, 'Food 6.3 d · power 9 d');
  assert.equal(OW.line(m), 'Food ends 2.7 days before power.');
  // under a day apart nothing is singled out
  assert.deepEqual(OW.moves({ reads: R(7, 7.5, 7.9) }).map(x => x.id), ['quiet']);
});

test('a threat from outside leads, then what is not logged, then the household\'s own flags and dates', () => {
  const m = OW.moves({ reads: R(null, 6.3, null), threat: { text: 'Heat +3° · tomorrow', level: 'watch' }, flags: [{ text: 'No tap water in a power cut.', where: 'Your home' }, { text: 'b' }, { text: 'c' }], due30: 1 });
  assert.deepEqual(m.map(x => x.id), ['threat', 'none', 'flag:0', 'flag:1', 'due']);
  assert.equal(m[0].kind, 'watch'); assert.equal(m[0].go, 'watch'); assert.equal(m[0].text, 'Outside: Heat +3° · tomorrow');
  assert.equal(m[1].text, 'No water or power logged yet'); assert.equal(m[1].go, 'board:water');
  assert.equal(m[2].text, 'No tap water in a power cut'); assert.equal(m[2].sub, 'Your home');
  assert.equal(m[4].text, '1 thing runs out of date within 30 days');
  assert.equal(OW.moves({ reads: R(5, 5, 5), threat: { text: 'Solar storm G4', level: 'warn' } })[0].kind, 'warn');
  assert.equal(OW.moves({ reads: R(5, 5, 5), due30: 3 })[0].text, '3 things run out of date within 30 days');
});

test('severity decides the order: what is red at home comes before a watch outside, and after a warning', () => {
  const air = { text: 'Air unhealthy for sensitive groups · Fri', level: 'watch' };
  const m = OW.moves({ reads: R(0.7, 12.8, 151), threat: air });
  assert.deepEqual(m.map(x => x.id), ['red:water', 'threat']);
  assert.equal(OW.line(m), 'Water lasts 0.7 days at home.'); assert.equal(m[0].kind, 'warn'); assert.equal(m[0].go, 'board:water');
  // the weakest link is not said twice for what is already red, and still said for the rest
  assert.deepEqual(OW.moves({ reads: R(0.7, 0.2, 151) }).map(x => x.id), ['red:food', 'red:water']);
  assert.deepEqual(OW.moves({ reads: R(1, 12.8, 151) }).map(x => x.id), ['weak:water']);
  assert.deepEqual(OW.moves({ reads: R(0.7, 12.8, 151), threat: { text: 'Solar storm G5', level: 'warn' } }).map(x => x.id), ['threat', 'red:water']);
});

test('with nothing to raise it says so, and names the mission', () => {
  const m = OW.moves({ reads: R(20, 20.4, 20.2), mission: { title: 'Food for two weeks', add: '+ 9,400 kcal' } });
  assert.deepEqual(m, [{ id: 'quiet', kind: 'ok', text: 'All quiet. Next: Food for two weeks', sub: '+ 9,400 kcal', go: 'mission' }]);
  assert.equal(OW.line(m), 'All quiet. Next: Food for two weeks.');
  assert.equal(OW.line(OW.moves({})), 'All quiet.'); assert.equal(OW.line([]), 'All quiet.'); assert.equal(OW.moves(null)[0].go, '');
});

test('a number is explained from its own lines: what there is, what a day takes, which line sets the days, and what reaches the next length', () => {
  const kcal = { label: 'Calories', have: 60000, unit: 'kcal', perDay: 4200, days: 60000 / 4200 }, prot = { label: 'Protein', have: 1400, unit: 'g', perDay: 110, days: 1400 / 110 };
  const oil = { label: 'Oil', have: 1, unit: 'L', perDay: 1, days: 1, essential: false };
  const x = OW.explain({ lines: [kcal, prot, oil], limit: prot });
  assert.deepEqual(x.limit, { label: 'Protein', have: 1400, unit: 'g', perDay: 110, days: 1400 / 110 });
  assert.deepEqual(x.lines.map(l => [l.label, l.sets]), [['Calories', false], ['Protein', true]]);      // a line that never limits is not shown
  assert.equal(x.next.mark, 14); assert.ok(Math.abs(x.next.add - (14 * 110 - 1400)) < 1e-9); assert.equal(x.next.unit, 'g');
  assert.equal(OW.explain({ lines: [], limit: { label: 'Stored power', have: 9000, unit: 'Wh', perDay: 20, days: 450 } }).next, null);      // past a year there is no next length
  assert.equal(OW.explain({ lines: [], limit: { label: 'Drinking water', have: 21, unit: 'L', perDay: 7, days: 3 } }).next.mark, 7);      // exactly on a length: the next one
  assert.equal(OW.explain({ lines: [], limit: null }), null); assert.equal(OW.explain(null), null);
  assert.equal(OW.explain({ lines: [], limit: { label: 'x', have: 1, unit: 'L', perDay: 0, days: Infinity } }), null);
});
