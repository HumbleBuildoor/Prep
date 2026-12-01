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

test('a thing is filled by a real piece or by a tick, and only cash, documents and medicine are ticks', async () => {
  assert.deepEqual(L.TICKS, ['cash', 'papers', 'meds']); assert.equal(L.isTick('cash'), true); assert.equal(L.isTick('light'), false);
  assert.ok(L.TICKS.every(id => L.ITEMS.some(x => x.id === id)));
  // real pieces for the light and the power bank, a tick for cash: Core
  const a = L.read(['cash'], false, ['light', 'power']);
  assert.equal(a.step, 1); assert.equal(a.via('light'), 'item'); assert.equal(a.via('cash'), 'tick'); assert.equal(a.via('whistle'), ''); assert.equal(a.has('light'), true);
  // a tick made before pieces could be picked still counts, and a piece is what counts when both are there
  assert.equal(L.read(['light', 'power', 'cash'], false).step, 1); assert.equal(L.read(['light', 'power', 'cash'], false, ['light']).via('light'), 'item');
  // without the piece and without the tick, the step is not reached
  assert.equal(L.read(['cash'], false, ['light']).step, 0);
  // a tourniquet that is really carried still waits for its class
  const all = L.ITEMS.filter(x => !L.isTick(x.id)).map(x => x.id);
  assert.equal(L.read(L.TICKS, false, all).step, 3); assert.equal(L.read(L.TICKS, true, all).step, 4); assert.equal(L.read(L.TICKS, true, all).filled, 11);
  // the household: each adult's own pieces
  const h = L.household([['cash'], ['cash']], 2, [], false, [['light', 'power'], ['light']]);
  assert.deepEqual(h.each.map(x => x.step), [1, 0]); assert.equal(h.step, 0); assert.deepEqual(h.worst.next.map(x => x.id), ['power']);
  // every thing that is not a tick has a tile in the gear catalogue to be added from, or is a power bank
  const G = await import('../js/gear.js');
  for (const [cap, key] of [['comms', 'pen'], ['aid', 'tourniquet'], ['shelter', 'outfit'], ['shelter', 'hat'], ['tools', 'eyewear'], ['tools', 'watch'], ['comms', 'whistle'], ['aid', 'masks'], ['tools', 'workgloves'], ['carry', 'shoes'], ['tools', 'multitool'], ['cook', 'lighter'], ['comms', 'radio'], ['water', 'bottle'], ['light', 'torch'], ['light', 'headlamp']]) {
    const t = G.CATALOG[cap].find(x => x.key === key); assert.ok(t && t.label && t.icon && t.set.kind === key, cap + ':' + key);
  }
});
