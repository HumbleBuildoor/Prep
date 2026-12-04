import test from 'node:test';
import assert from 'node:assert/strict';
import * as PT from '../js/pets.js';
import * as T3 from '../js/three.js';

const by = (list, id) => list.find(c => c.id === id);
const ids = (list, band) => list.filter(c => !band || c.band === band).map(c => c.id);

test('a household with no animals has no Pets checks at all', () => {
  assert.deepEqual(PT.checks({ dogs: 0, cats: 0 }), []); assert.deepEqual(PT.checks(undefined), []); assert.deepEqual(PT.supplies({}).lines, []); assert.equal(PT.supplies({}).days, null);
});

test('the number is the days to the first thing that runs out, from the household\'s own packs', () => {
  assert.equal(PT.shareDays(60, 2), 30); assert.equal(PT.shareDays(60, 0), null); assert.equal(PT.shareDays(0, 2), null); assert.equal(PT.shareDays(null, 1), null);
  // medicine: packs of one name add up, and the first name to run out is the figure
  assert.equal(PT.medDays([{ name: 'A', days: 10 }, { name: 'a ', days: 5 }, { name: 'B', days: 12 }]), 12); assert.equal(PT.medDays([{ name: 'A', days: 0 }, { name: 'B' }]), null); assert.equal(PT.medDays([]), null);
  const S = PT.supplies({ dogs: 1, cats: 2, dogFood: 20, catFood: 60, litter: 18, water: 12 });
  assert.deepEqual(S.lines.map(l => [l.id, l.days]), [['dogfood', 20], ['catfood', 30], ['water', 12], ['litter', 9]]); assert.deepEqual([S.first.id, S.days], ['litter', 9]);
  // litter is for cats only; medicine only where one takes it
  assert.deepEqual(PT.supplies({ dogs: 2, dogFood: 28, water: 5 }).lines.map(l => l.id), ['dogfood', 'water']);
  assert.deepEqual(PT.supplies({ cats: 1, catFood: 14, litter: 14, water: 14, meds: true, med: 6 }).lines.map(l => l.id), ['catfood', 'water', 'litter', 'petmed']);
  // something not logged comes first, and then there is no number yet
  const open = PT.supplies({ cats: 1, catFood: 14, water: 14 }); assert.deepEqual([open.first.id, open.days], ['litter', null]);
});

test('the line: two weeks of each supply, a carrier each, papers, and two places on the plan card', () => {
  const bare = PT.checks({ dogs: 1, cats: 1 });
  assert.deepEqual(ids(bare, 'ess'), ['pdogfood14', 'pcatfood14', 'pwater14', 'plitter14', 'pc', 'calm', 'pp', 'pl']); assert.equal(bare.every(c => !c.ok), true);
  assert.deepEqual([by(bare, 'pc').fig, by(bare, 'pc').miss, by(bare, 'pc').box.need, by(bare, 'pc').go], ['0 of 2', '2 more carriers or leads', '2', 'addgear:carry:petcarrier']);
  assert.deepEqual([by(bare, 'plitter14').miss, by(bare, 'plitter14').go, by(bare, 'pwater14').miss], ['log their litter, and how long a pack lasts', 'padd:litter', 'log the water you store']);
  const full = PT.checks({ dogs: 1, cats: 1, dogFood: 14, catFood: 20, litter: 14, water: 14, carriers: 2, papers: true, card: true, said: { calm: true } });
  const M = T3.shape(full); assert.equal(M.ess.met, true); assert.deepEqual(M.ess.rows.map(r => r.name), ['Two weeks for every animal', 'A carrier each', 'Papers', 'Two places that take them']);
  assert.deepEqual([by(full, 'pcatfood14').fig, by(PT.checks({ cats: 1, catFood: 7, litter: 20, water: 20 }), 'pcatfood14').miss], ['14 of 14 d', '7 days more']);
  // a dog household is not asked for litter or a travel tray; medicine is asked only where one takes it
  const dog = PT.checks({ dogs: 2 }); assert.equal(ids(dog).some(i => /litter|tray/.test(i)), false); assert.equal(by(dog, 'calm').name, 'Each one walks on its lead, tag on');
  assert.equal(ids(PT.checks({ cats: 1, meds: true })).includes('ppetmed14'), true); assert.equal(ids(PT.checks({ cats: 1 })).includes('ppetmed14'), false);
});

test('further: a month, then three months in rotation; no medicine is named and no dose is given', () => {
  const c = PT.checks({ cats: 2, catFood: 200, litter: 200, water: 30, meds: true, med: 95, said: { carrier2: true, person: true, cage: true, petaid: true, tray: true, chip: true, drilled: true } });
  assert.deepEqual(ids(c, 'longer'), ['pcatfood30', 'plitter30', 'ppetmed30']); assert.deepEqual(ids(c, 'grail'), ['pcatfood90', 'plitter90', 'ppetmed90', 'chip', 'drilled']);
  assert.equal(c.filter(x => x.band !== 'ess').every(x => x.ok), true);
  const text = JSON.stringify([c, PT.SAY, PT.NOTES, PT.know({ cats: 1, dogs: 1 })]); assert.equal(/\b\d+\s?(mg|ml|mcg)\b/i.test(text), false);
  for (const x of PT.checks({ dogs: 1, cats: 1, meds: true })) { assert.ok(x.id && x.name && x.go && T3.BANDS.includes(x.band), x.id); assert.ok(x.miss, x.id); if (x.go.startsWith('tsay:')) assert.ok(PT.SAY[x.go.split(':')[2]], x.id); }
  assert.equal(PT.know({ dogs: 1 }).some(l => l[0] === 'Litter'), false); assert.equal(PT.know({ cats: 1 }).some(l => l[0] === 'Litter'), true);
});

test('the next step names the supply and its gap in whole days, rounded like the number on the page', () => {
  const by = (list, id) => list.find(c => c.id === id);
  assert.equal(by(PT.checks({ cats: 1, catFood: 20, litter: 20, water: 3.6 }), 'pwater14').cta, 'Water: 10 more days');
  assert.equal(by(PT.checks({ cats: 1, catFood: 13.8, litter: 20, water: 20 }), 'pcatfood14').cta, 'Cat food: 1 more day');
  assert.equal(by(PT.checks({ cats: 1, catFood: 20, litter: 20, water: 20 }), 'pwater14').cta, '');
});
