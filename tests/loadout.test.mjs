import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/loadout.js';

const tier = n => L.ITEMS.filter(x => x.tier <= n).map(x => x.id);

test('every thing fills a slot, and every slot can be filled', () => {
  assert.equal(L.ITEMS.every(x => L.SLOTS.some(s => s.id === x.slot) && x.tier >= 1 && x.tier <= 4), true);
  assert.equal(L.SLOTS.every(s => L.ITEMS.some(x => x.slot === s.id)), true);
  assert.deepEqual(L.ITEMS.filter(x => x.tier === 1).map(x => x.id), ['light', 'power', 'cash']);
  assert.equal(L.SLOTS.length, 11); assert.equal(L.STEPS[4], 'Fully decked out');
});

test('a step is reached only with everything of it and of the steps below', () => {
  assert.equal(L.read([], false).step, 0); assert.equal(L.read(undefined, false).step, 0);
  assert.equal(L.read(['light', 'power'], false).step, 0);
  assert.equal(L.read(tier(1), false).step, 1);
  assert.equal(L.read(tier(2), false).step, 2);
  assert.equal(L.read(tier(3).filter(x => x !== 'cash'), false).step, 0);      // a gap at the bottom holds everything above it
  assert.deepEqual(L.read(tier(1), false).next.map(x => x.id), ['water', 'mask', 'whistle', 'papers', 'meds']);
});

test('a tourniquet counts only with a class in date', () => {
  assert.equal(L.read(tier(4), false).step, 3); assert.equal(L.read(tier(4), false).has('tq'), false);
  const full = L.read(tier(4), true);
  assert.equal(full.step, 4); assert.equal(full.filled, 11); assert.deepEqual(full.next, []);
  assert.equal(L.read(tier(4), false).filled, 10);
});

test('slots fill as their things are carried', () => {
  const r = L.read(['light', 'power', 'cash', 'hat'], false), s = id => r.slots.find(x => x.id === id);
  assert.deepEqual([s('head').full, s('pockets').have, s('pockets').of, s('pockets').full], [true, 3, 6, false]);
  assert.equal(r.filled, 1);
});

test('the household reaches the step its least equipped adult reaches, and an older answer fills in', () => {
  let h = L.household([tier(2), tier(1)], 2, [], false);
  assert.equal(h.step, 1); assert.equal(h.each.length, 2); assert.equal(h.worst, h.each[1]);
  h = L.household(undefined, 2, ['light', 'power', 'cash'], false);
  assert.equal(h.step, 1);
  h = L.household([tier(2)], 2, ['light'], false);
  assert.equal(h.step, 0); assert.equal(h.each[0].step, 2);
  assert.equal(L.household([[]], 1, tier(1), false).step, 0);                  // an adult's own empty list is their own
});

test('ticking and unticking', () => {
  assert.deepEqual(L.toggle(['light'], 'power'), ['light', 'power']);
  assert.deepEqual(L.toggle(['light', 'power'], 'light'), ['power']);
  assert.deepEqual(L.toggle(['light', 'nonsense'], 'bogus'), ['light']);
});
