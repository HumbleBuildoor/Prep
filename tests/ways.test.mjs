import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../js/ways.js';

// A made-up household: nobody's real answers or gear.
const has = (...pieces) => (area, type, kind) => pieces.some(p => p === `${area}/${type}/${kind}`);
const FLAT = {
  answers: { homeType: 'highrise', tapInCut: 'no', cooking: ['electric'], elsewhere: ['family'], reach: ['car'], hasCar: 'yes' },
  other: {}, has: has('water/treatment/purifier'), dayL: 9, dayKcal: 3000, dayWh: 28, waterL: 30, readyKcal: 9000, storedWh: 126, fuelMin: 0, lights: 1,
  stove: false, stoveOwned: false, vehicles: 1, seconds: [],
};
const job = (r, id) => r.jobs.find(j => j.id === id);
const way = (r, id, w) => job(r, id).ways.find(x => x.id === w);

test('ways that depend on the same thing count once, and the earlier way is the one kept', () => {
  const ws = [{ id: 'a', have: true, deps: ['grid'] }, { id: 'b', have: true, deps: ['grid', 'pipe'] }, { id: 'c', have: true, deps: ['cans'] }, { id: 'd', have: false, deps: ['food'] }];
  assert.deepEqual(W.independent(ws), ['a', 'c']);
  assert.deepEqual(W.independent([{ id: 'x', have: true, deps: ['tap', 'grid'] }, { id: 'y', have: true, deps: ['grid'] }, { id: 'z', have: true, deps: ['tap'] }]), ['y', 'z']);   // two that fail differently beat one that fails with both
  assert.deepEqual(W.independent([]), []);
  assert.deepEqual(W.independent([{ id: 'n', have: false, deps: [] }]), []);
});

test('the ladder asks nothing below a week, then two, three and four ways', () => {
  assert.deepEqual([10, 40, 50, 60, 70, 80, 90, 100].map(W.targetAt), [0, 0, 2, 2, 3, 4, 4, 4]);
  assert.equal(W.MAX_WAYS, 4);
});

test('a household that has told the app nothing has only what every home has', () => {
  const r = W.read({}, 2);
  assert.deepEqual(r.jobs.map(j => [j.id, j.n]), [['drink', 1], ['treat', 0], ['eat', 0], ['light', 1], ['charge', 1], ['leave', 0]]);
  assert.equal(r.met, 0);
  assert.equal(r.short.id, 'drink');
  assert.equal(job(r, 'eat').next.tip, 'say how you cook');
  assert.equal(job(r, 'leave').next.tip, 'agree a place to go, and say how you would get there');
  assert.equal(job(r, 'leave').ways.filter(w => w.tip).length, 1);          // one step is asked, not four
});

test('a flat with the basics has two ways for five jobs, and one way to leave', () => {
  const r = W.read(FLAT, 2);
  assert.deepEqual(r.jobs.map(j => [j.id, j.n, j.ok]), [['drink', 2, true], ['treat', 2, true], ['eat', 2, true], ['light', 2, true], ['charge', 2, true], ['leave', 1, false]]);
  assert.equal(r.met, 5);
  assert.ok(Math.abs(r.share - 5.5 / 6) < 1e-9);
  assert.equal(r.short.id, 'leave');
  const a = W.advice(r.short);
  assert.equal(a.add, '+ a second way to leave');
  assert.equal(a.step, 'Leave: one way that counts (by car). Add one of these: on foot; by public transport; another way, in your own words: someone who would fetch you, a bicycle.');
  // the tap is named as failing with the power in this building, and still counts beside stored water
  assert.deepEqual(way(r, 'drink', 'tap').deps, ['tap', 'grid']);
  assert.equal(way(r, 'drink', 'tap').note, 'in your building the taps also stop with the power');
  assert.equal(W.failsText(way(r, 'drink', 'tap').deps), 'the taps stop, or the power is cut');
});

test('at a month the same household is asked for a third way of each', () => {
  const r = W.read(FLAT, 3);
  assert.equal(r.met, 0);
  assert.equal(W.advice(job(r, 'light')).step, 'Light: two ways that count (mains lights, torch, headlamp or lantern). Add this: a solar light.');      // candles are never suggested
  assert.equal(W.advice(job(r, 'charge')).add, '+ a third way to charge a phone');
});

test('two hobs that both need the mains are one way; a gas hob that lights without it is a second', () => {
  const two = { ...FLAT, answers: { ...FLAT.answers, cooking: ['electric', 'mains'], hobNoMains: 'no' }, readyKcal: 0 };
  let r = W.read(two, 2);
  assert.equal(job(r, 'eat').n, 1);
  assert.equal(way(r, 'eat', 'hob-mains').counted, false);
  assert.equal(way(r, 'eat', 'hob-mains').with, 'Electric hob');
  assert.equal(W.advice(job(r, 'eat')).step, 'Eat: one way that counts (electric hob). Piped-gas hob fails together with electric hob, so it is not another way. Add one of these: a gas stove you can carry, with cans; a day or more of food that needs no cooking.');
  r = W.read({ ...two, answers: { ...two.answers, hobNoMains: 'yes' } }, 2);
  assert.equal(job(r, 'eat').n, 2);
  assert.deepEqual(job(r, 'eat').picked, ['hob-electric', 'hob-mains']);
  // not sure yet is taken as the worse case, and says so
  r = W.read({ ...two, answers: { ...two.answers, hobNoMains: 'dk' } }, 2);
  assert.equal(way(r, 'eat', 'hob-mains').note, 'taken as needing mains power to light, until you say');
  assert.equal(job(r, 'eat').n, 1);
});

test('a stove counts only when it is owned, has somewhere ventilated to stand, and has fuel', () => {
  const base = { ...FLAT, readyKcal: 0 };
  assert.equal(job(W.read(base, 2), 'eat').next.tip, 'a gas stove you can carry, with cans');
  let r = W.read({ ...base, stoveOwned: true, stove: false, answers: { ...base.answers, stoveWhere: 'nowhere' } }, 2);
  assert.equal(way(r, 'eat', 'stove').note, 'nowhere ventilated to use it');
  assert.equal(job(r, 'eat').next.id, 'nocook');                      // a stove is not suggested where it cannot be used
  r = W.read({ ...base, stoveOwned: true, stove: false }, 2);
  assert.equal(way(r, 'eat', 'stove').go, 'journey:flame');
  r = W.read({ ...base, stoveOwned: true, stove: true, fuelMin: 0 }, 2);
  assert.equal(way(r, 'eat', 'stove').note, 'no fuel logged for it');
  assert.equal(job(r, 'eat').n, 1);
  r = W.read({ ...base, stoveOwned: true, stove: true, fuelMin: 140 }, 2);
  assert.equal(job(r, 'eat').n, 2);
  assert.equal(job(r, 'treat').n, 3);                                 // the stove boils water too: hob, stove, purifier
});

test('a household that drinks bottled water only does not count boiling', () => {
  const r = W.read({ ...FLAT, answers: { ...FLAT.answers, boilOk: 'no' }, stoveOwned: true, stove: true, fuelMin: 140 }, 2);
  assert.equal(job(r, 'treat').n, 1);
  assert.equal(way(r, 'treat', 'hob-electric').note, 'you said bottled water only');
  assert.equal(job(r, 'treat').next.tip, 'a water filter and tablets, used one after the other');
});

test('water nearby counts once there is a way to make it safe; a pool never does; a safe house needs a way there and a day of water', () => {
  const dry = { ...FLAT, has: has(), answers: { ...FLAT.answers, cooking: ['portable'], source: ['river'] } };
  let r = W.read(dry, 2);
  assert.equal(way(r, 'drink', 'source').have, false);
  assert.equal(way(r, 'drink', 'source').note, 'needs a way to make it safe');
  r = W.read({ ...dry, has: has('water/treatment/filter') }, 2);
  assert.equal(way(r, 'drink', 'source').have, false);            // a filter alone misses viruses: the river is not drinking water yet
  assert.equal(way(r, 'treat', 'pair').note, 'a filter alone misses viruses'); assert.equal(way(r, 'treat', 'pair').tip, 'water tablets, to use after your filter');
  r = W.read({ ...dry, has: has('water/treatment/filter', 'water/treatment/tablets') }, 2);
  assert.equal(way(r, 'drink', 'source').have, true);
  assert.equal(job(r, 'drink').n, 3);
  r = W.read({ ...FLAT, answers: { ...FLAT.answers, source: ['pool'] } }, 2);
  assert.equal(way(r, 'drink', 'source').note, 'a pool is for washing, not drinking');
  r = W.read({ ...FLAT, answers: { ...FLAT.answers, source: ['none'] } }, 3);
  assert.equal(job(r, 'drink').next.id, 'second');                    // nothing nearby: the app does not ask for a river
  r = W.read({ ...FLAT, seconds: [{ name: 'Cabin', reach: false, how: [], litres: 40 }] }, 3);
  assert.equal(way(r, 'drink', 'second').note, 'say how you would get to Cabin');
  r = W.read({ ...FLAT, seconds: [{ name: 'Cabin', reach: true, how: ['car'], litres: 4 }] }, 3);
  assert.equal(way(r, 'drink', 'second').note, 'less than a day of water at Cabin');
  r = W.read({ ...FLAT, seconds: [{ name: 'Cabin', reach: true, how: ['car'], litres: 40 }] }, 3);
  assert.equal(way(r, 'drink', 'second').label, 'Water at Cabin');
  assert.equal(job(r, 'drink').n, 3);
  r = W.read({ ...FLAT, waterL: 4 }, 2);
  assert.equal(way(r, 'drink', 'stored').note, 'less than a day of it');
  assert.equal(job(r, 'drink').n, 1);
});

test('phone power: the sun and the car are ways of their own; a generator counts in a house, never in a flat', () => {
  let r = W.read({ ...FLAT, has: has('kit/power/solar') }, 3);
  assert.equal(job(r, 'charge').n, 3);
  r = W.read({ ...FLAT, answers: { ...FLAT.answers, backup: ['solar'], charging: ['car'] } }, 4);
  assert.equal(job(r, 'charge').n, 4);
  r = W.read({ ...FLAT, vehicles: 0, answers: { ...FLAT.answers, hasCar: 'no' }, has: has('kit/power/carcharger') }, 3);
  assert.equal(way(r, 'charge', 'car').have, false);                  // a charger with no car is not a way
  r = W.read({ ...FLAT, answers: { ...FLAT.answers, backup: ['generator'] } }, 3);
  assert.equal(way(r, 'charge', 'generator').have, false);
  assert.equal(way(r, 'charge', 'generator').note, 'not counted: there is nowhere safe to run one in a flat');
  r = W.read({ ...FLAT, answers: { ...FLAT.answers, homeType: 'landed', backup: ['generator'] } }, 3);
  assert.equal(job(r, 'charge').n, 3);
  r = W.read({ ...FLAT, storedWh: 10 }, 2);
  assert.equal(way(r, 'charge', 'stored').note, 'less than a day of phone power');
});

test('leaving: a way the household cannot use is not asked for, and its own words count', () => {
  let r = W.read({ ...FLAT, answers: { ...FLAT.answers, hasCar: 'no', mobility: 'no', reach: ['car', 'foot', 'public'] } }, 2);
  assert.deepEqual(job(r, 'leave').picked, ['public']);
  assert.equal(way(r, 'leave', 'car').note, 'no vehicle');
  assert.equal(way(r, 'leave', 'foot').note, 'someone cannot walk it');
  assert.equal(job(r, 'leave').next.id, 'own');
  r = W.read({ ...FLAT, answers: { ...FLAT.answers, reach: ['car', 'foot'] }, other: { reach: 'My brother fetches us' } }, 3);
  assert.deepEqual(job(r, 'leave').picked, ['car', 'foot', 'own']);
  assert.equal(way(r, 'leave', 'own').label, 'My brother fetches us');
  // a way named for a safe house counts too
  r = W.read({ ...FLAT, seconds: [{ name: 'Cabin', reach: true, how: ['public'], litres: 0 }] }, 2);
  assert.deepEqual(job(r, 'leave').picked, ['car', 'public']);
  r = W.read({ ...FLAT, answers: { ...FLAT.answers, elsewhere: ['none'] } }, 2);
  assert.equal(job(r, 'leave').n, 0);
  assert.equal(way(r, 'leave', 'car').note, 'agree a place to go first');
});

test('light: candles count when owned and are never the thing to add', () => {
  let r = W.read({ ...FLAT, has: has('kit/light/candles') }, 3);
  assert.equal(job(r, 'light').n, 3);
  assert.equal(way(r, 'light', 'candles').note, 'a flame: never leave it burning alone');
  r = W.read({ ...FLAT, lights: 0 }, 2);
  assert.equal(job(r, 'light').next.tip, 'a torch or a headlamp');
  r = W.read({ ...FLAT, has: has('kit/light/candles', 'power/light/solarlight') }, 4);
  assert.equal(job(r, 'light').n, 4);
  assert.equal(job(r, 'light').next, null);
  assert.equal(W.advice(null).step, '');
});

test('a way opened by an answer is marked, so the app says Answer and not Add', () => {
  const r = W.read(FLAT, 2);
  assert.equal(way(r, 'leave', 'foot').ask, true);
  assert.equal(way(r, 'leave', 'own').ask, true);
  assert.equal(way(r, 'treat', 'pair').ask, undefined);
  assert.equal(way(r, 'charge', 'solar').ask, undefined);
  assert.equal(way(r, 'drink', 'source').ask, true);             // nothing said yet about water nearby
  assert.equal(way(W.read({ ...FLAT, answers: { ...FLAT.answers, source: ['river'] }, has: has() }, 2), 'drink', 'source').ask, undefined);   // a river, and nothing to make it safe: that is a thing to get
});

test('making water safe: a filter and tablets are one way together, a purifier and a UV pen are each a way, and neither half is a way alone', () => {
  const bare = { ...FLAT, has: has(), answers: { ...FLAT.answers, boilOk: 'no' } };          // no boiling, so only gear counts
  const n = (...p) => job(W.read({ ...bare, has: has(...p) }, 2), 'treat').n;
  assert.equal(n(), 0); assert.equal(n('water/treatment/filter'), 0); assert.equal(n('water/treatment/tablets'), 0);
  assert.equal(n('water/treatment/filter', 'water/treatment/tablets'), 1);
  assert.equal(n('water/treatment/purifier'), 1); assert.equal(n('water/treatment/uv'), 1);
  assert.equal(n('water/treatment/purifier', 'water/treatment/uv', 'water/treatment/filter', 'water/treatment/tablets'), 3);      // three that fail differently
  let r = W.read({ ...bare, has: has('water/treatment/tablets') }, 2);
  assert.equal(way(r, 'treat', 'pair').note, 'tablets alone miss a tough parasite'); assert.equal(job(r, 'treat').next.tip, 'a water filter, to use before your tablets');
  assert.equal(way(r, 'treat', 'uv'), undefined);                                             // a UV pen is counted when owned, never asked for
  // What the household said in its answers counts as before, by the same rule.
  r = W.read({ ...bare, answers: { ...bare.answers, treat: ['filter'] } }, 2); assert.equal(job(r, 'treat').n, 0);
  r = W.read({ ...bare, answers: { ...bare.answers, treat: ['filter', 'tablets'] } }, 2); assert.equal(job(r, 'treat').n, 1);
  assert.equal(W.failsText(['purifier']), 'its cartridge clogs'); assert.equal(W.failsText(['filter', 'tabs']), 'the filter clogs, or the tablets run out');
});
