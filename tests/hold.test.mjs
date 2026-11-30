import test from 'node:test';
import assert from 'node:assert/strict';
import * as H from '../js/hold.js';
import * as WT from '../js/water.js';
import { DEFAULT_SETTINGS } from '../js/defaults.js';

const tub = { id: 't', kind: 'tub', name: 'Bathtub', l: 136, n: 1, use: 'wash', est: true }, buckets = { id: 'b', kind: 'bucket', name: 'Bucket', l: 10, n: 3, use: 'wash', est: true };
const cans = { id: 'j', kind: 'jerry', name: 'Jerry can', l: 20, n: 2, use: 'drink', est: true }, bottles = { id: 'o', kind: 'bottle', name: 'Empty bottle', l: 1.5, n: 6, use: 'drink', est: true };

test('hold: a list of containers adds up to litres to drink and litres to wash', () => {
  assert.equal(H.rowL(buckets), 30); assert.equal(H.rowL({ l: 5 }), 5); assert.equal(H.rowL({ l: -3, n: 2 }), 0); assert.equal(H.rowL(null), 0);
  assert.deepEqual(H.fillSums([tub, buckets, cans, bottles]), { drink: 49, wash: 166 });
  assert.deepEqual(H.fillSums([]), { drink: 0, wash: 0 }); assert.deepEqual(H.fillSums(null), { drink: 0, wash: 0 });
  // every kind starts on a size and a use: only what closes and is made for food or drink is drinking water
  for (const k of H.KINDS) { assert.ok(['drink', 'wash'].includes(k.use), k.id); assert.ok(k.l === null || k.l > 0, k.id); assert.ok(k.note && k.icon, k.id); }
  assert.deepEqual(H.KINDS.filter(k => k.use === 'wash').map(k => k.id), ['tub', 'bucket', 'basin']);
  assert.equal(H.kindOf('tub').l, 136); assert.equal(H.kindOf('nothing known').id, 'other');
});

test('hold: the room for stored water is counted in containers, and nothing said is nothing set', () => {
  assert.equal(H.spaceSum({ c10: 4, c20: 1, extra: 0 }), 60); assert.equal(H.spaceSum({ c10: 0, c20: 0, extra: 18.4 }), 18);
  assert.equal(H.spaceSum({ c10: 0, c20: 0, extra: 0 }), null); assert.equal(H.spaceSum(null), null); assert.equal(H.spaceSum({ c10: -2, c20: 1 }), 20);
});

test('hold: writing the lists sets the three numbers the rest of the app reads', () => {
  const s = { situation: { answers: { warning: 'usually', source: ['river'] }, notes: { water: 'x' } } };
  H.write(s, { space: { c10: 4, c20: 1, extra: 0 }, fill: [tub, buckets, cans] });
  assert.equal(s.storeL, 60); assert.equal(s.situation.answers.containersL, 40); assert.equal(s.situation.answers.tubL, 166);
  assert.deepEqual([s.situation.answers.warning, s.situation.answers.source, s.situation.notes.water], ['usually', ['river'], 'x']);      // nothing else is touched
  assert.deepEqual(H.numbers(s), { store: 60, drink: 40, wash: 166 });
  assert.deepEqual(H.read(s), { space: { c10: 4, c20: 1, extra: 0 }, fill: [tub, buckets, cans] });
  // nothing said about filling leaves those answers unanswered; an empty list says there is nothing to fill
  const t = {}; H.write(t, { space: { c10: 2, c20: 0, extra: 0 }, fill: null });
  assert.equal(t.storeL, 20); assert.equal(t.situation, undefined); assert.deepEqual(H.read(t), { space: { c10: 2, c20: 0, extra: 0 }, fill: null });
  H.write(t, { space: { c10: 2, c20: 0, extra: 0 }, fill: [] });
  assert.deepEqual([t.situation.answers.containersL, t.situation.answers.tubL], [0, 0]); assert.deepEqual(H.read(t).fill, []);
  // no room said: the app's own working rule stands again
  H.write(t, { space: { c10: 0, c20: 0, extra: 0 }, fill: [] }); assert.equal('storeL' in t, false); assert.equal(H.read(t).space, null);
});

test('hold: a number changed somewhere else wins, and its list becomes one plain row', () => {
  const s = {}; H.write(s, { space: { c10: 4, c20: 1, extra: 0 }, fill: [tub, cans] });
  s.storeL = 80;                                                                  // typed under Rations and rules, or picked in the first run
  assert.deepEqual(H.read(s).space, { c10: 0, c20: 0, extra: 80 });
  s.situation.answers.containersL = 25;                                            // typed in an older version of the app
  const r = H.read(s); assert.deepEqual(r.fill.map(x => [x.name, x.l, x.n, x.use]), [['Bathtub', 136, 1, 'wash'], ['Clean containers', 25, 1, 'drink']]);
  s.situation.answers.tubL = 0; assert.deepEqual(H.read(s).fill.map(x => x.name), ['Clean containers']);
  // litres typed before there was a list: one row each
  const old = { storeL: 45, situation: { answers: { containersL: 60, tubL: 150 } } };
  assert.deepEqual(H.read(old), { space: { c10: 0, c20: 0, extra: 45 }, fill: [{ id: 'typed-drink', kind: 'other', name: 'Clean containers', l: 60, n: 1, use: 'drink', est: false }, { id: 'typed-wash', kind: 'other', name: 'Tub and buckets', l: 150, n: 1, use: 'wash', est: false }] });
  // never answered, or answered "not sure": nothing is assumed
  assert.deepEqual(H.read({}), { space: null, fill: null }); assert.deepEqual(H.read({ situation: { answers: { containersL: 'dk' } } }), { space: null, fill: null });
});

test('hold: what is written reaches the water plan as water to fill, kept apart from what is stored', () => {
  const s = { ...DEFAULT_SETTINGS, adults: 2, dogs: 0, cats: 0 }; H.write(s, { space: null, fill: [tub, cans] });
  const cut = { id: 'w', place: 'home', grid: true, tap: false, shops: true, days: 7 }, plan = a => WT.plan(cut, [], s, { ...s.situation.answers, ...a }, { target: 7 });
  const told = plan({ warning: 'usually' }), untold = plan({ warning: 'never' });
  assert.deepEqual([told.fill.drink, told.fill.wash, told.fill.counted], [40, 136, true]); assert.ok(told.drinkDays > 6);      // with warning there is time to fill: 40 L at 6 L a day
  assert.equal(untold.fill.counted, false); assert.equal(untold.drinkDays, 0);                                                   // without, nothing counts on it
});
