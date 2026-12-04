import test from 'node:test';
import assert from 'node:assert/strict';
import { TEMPLATES, STARTERS, DEFAULT_SETTINGS, FOOD_NOTE } from '../js/defaults.js';

test('every food staple is a generic figure with per-100 g values, a pack size and a category the app has', () => {
  assert.equal(TEMPLATES.food.length, 8);
  for (const t of TEMPLATES.food) {
    assert.equal(t.set.source, 'GENERIC', t.label); assert.equal(t.set.unit, 'g'); assert.equal(t.set.unitSize, t.per.w);
    assert.ok(DEFAULT_SETTINGS.foodCategories.includes(t.set.category), t.label);
    assert.ok(t.per.k >= 80 && t.per.k <= 620 && t.per.p > 0 && t.per.p < 30 && t.per.w > 0, t.label);
    assert.ok(t.per.p * 4 <= t.per.k, t.label);      // protein cannot give more energy than the food holds
    assert.equal(t.set.kcal, undefined);             // the pack is worked out by the form's own sum, never stored in the list
  }
  assert.match(FOOD_NOTE, /Typical figures.*USDA FoodData Central.*Check/);
});

test('the common things cover water, phone power, a light, a fan and a first aid kit, each as the app itself files it', () => {
  assert.deepEqual(STARTERS.map(t => t.key), ['water', 'bank', 'torch', 'fan', 'aid']);
  const by = Object.fromEntries(STARTERS.map(t => [t.key, t.set]));
  assert.deepEqual([by.water.area, by.water.type, by.water.cap], ['water', 'drinking', 1.5]);
  assert.deepEqual([by.bank.area, by.bank.type], ['power', 'powerbank']); assert.ok(by.bank.cap > 0);
  assert.deepEqual([by.torch.area, by.torch.type, by.torch.kind], ['power', 'light', 'torch']);
  assert.deepEqual([by.fan.area, by.fan.type, by.fan.kind], ['kit', 'shelter', 'fan']);
  assert.deepEqual([by.aid.area, by.aid.type, by.aid.kind], ['kit', 'aid', 'firstaid']);
});
