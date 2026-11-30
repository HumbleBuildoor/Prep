import test from 'node:test';
import assert from 'node:assert/strict';
import * as N from '../js/needs.js';
import * as W from '../js/water.js';
import { DEFAULT_SETTINGS } from '../js/defaults.js';

const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);
// A made-up household: nobody's real figures.
const HOME = { adults: 2, dogs: 1, cats: 2, people: [{ sex: 'm', age: 40, kg: 80 }, { sex: 'f', age: 35, kg: 60 }],
  petsBy: { dog: [{ kg: 10, stage: 'grow' }], cat: [{ kg: 4 }, { kg: 3.5 }] }, climate: { id: 'tropic', hotC: 32, rh: 80 } };

test('water turnover reproduces the worked examples in Yamada et al. 2022', () => {
  near(N.turnover('m', 20, 70, 1.75, 10, 50), 3200, 30);          // a typical man: 3.2 L a day
  near(N.turnover('f', 20, 60, 1.75, 10, 50), 2700, 40);          // a typical woman: 2.7 L a day
  near(N.turnover('m', 20, 70, 2.5, 30, 90) + 1070 + 0.4726 * 2000, 7300, 50);   // an athlete at 2,000 m in heat: 7.3 L a day
});

test('resting burn follows the Oxford equations by sex and age band', () => {
  near(N.bmr('m', 25, 70), 16.0 * 70 + 545, 1e-9);
  near(N.bmr('m', 30, 70), 14.2 * 70 + 593, 1e-9);                 // 30 is in the 30 to 60 band
  near(N.bmr('m', 60, 70), 13.5 * 70 + 514, 1e-9);
  near(N.bmr('f', 29, 55), 13.1 * 55 + 558, 1e-9);
  near(N.bmr('f', 45, 55), 9.74 * 55 + 694, 1e-9);
  near(N.bmr('f', 72, 55), 10.1 * 55 + 569, 1e-9);
});

test('one adult: energy by activity, protein by weight, water by climate', () => {
  const c = N.climateOf(HOME), p = N.person(HOME.people[0], c);
  assert.deepEqual(c, { id: 'tropic', hot: 32, mean: 28, rh: 80, alt: 0 });
  near(p.bmr, 14.2 * 80 + 593, 1e-9);
  near(p.kcal.bare, 1729 * 1.27, 1e-9); near(p.kcal.home, 1729 * 1.53, 1e-9); near(p.kcal.move, 1729 * 2, 1e-9);
  near(p.protein, 0.83 * 80, 1e-9);
  near(p.water.on, N.turnover('m', 40, 80, 1.53, 28, 80) * 0.85 / 1000, 1e-9);
  near(p.water.off, N.turnover('m', 40, 80, 1.53, 32, 80) * 0.85 / 1000, 1e-9);
  near(p.water.move, N.turnover('m', 40, 80, 2, 32, 80) * 0.85 / 1000, 1e-9);
  assert.ok(p.water.on < p.water.off && p.water.off < p.water.move);
  assert.equal(N.person(HOME.people[0], null).water, null);       // no climate: energy and protein only
});

test('nobody is planned under the adequate intake, and under 18 the standard figure stays', () => {
  const cold = N.climateOf({ climate: { hotC: 15, rh: 70 } });
  assert.deepEqual(N.person({ sex: 'f', age: 80, kg: 45 }, cold).water, { on: 2, off: 2, move: 2 });
  assert.equal(N.person({ sex: 'm', age: 16, kg: 60 }, cold), null);
  assert.equal(N.person({ sex: 'm', age: 40 }, cold), null);
  assert.equal(N.person({ sex: 'x', age: 40, kg: 70 }, cold), null);
});

test('a pregnancy or breastfeeding adds to energy, protein and water, for a woman only', () => {
  const c = N.climateOf(HOME), base = N.person({ sex: 'f', age: 30, kg: 55 }, c);
  const preg = N.person({ sex: 'f', age: 30, kg: 55, state: 'preg' }, c), nurse = N.person({ sex: 'f', age: 30, kg: 55, state: 'nurse' }, c);
  near(preg.kcal.home - base.kcal.home, 500, 1e-9); near(preg.protein - base.protein, 28, 1e-9); near(preg.water.off - base.water.off, 0.3, 1e-9);
  near(nurse.kcal.bare - base.kcal.bare, 500, 1e-9); near(nurse.protein - base.protein, 19, 1e-9); near(nurse.water.on - base.water.on, 0.7, 1e-9);
  assert.deepEqual(N.person({ sex: 'm', age: 30, kg: 55, state: 'preg' }, c), N.person({ sex: 'm', age: 30, kg: 55 }, c));
});

test('pets: resting need times a life-stage factor, and water by weight with more in heat', () => {
  const hot = N.climateOf(HOME), mild = N.climateOf({ climate: { hotC: 25, rh: 60 } });
  const dog = N.pet('dog', { kg: 5, stage: 'grow' }, hot), cat = N.pet('cat', { kg: 4.5 }, mild);
  near(dog.rer, 70 * Math.pow(5, 0.75), 1e-9); near(dog.kcal, dog.rer * 2, 1e-9); near(dog.waterL, 0.06 * 5 * 1.5, 1e-9);
  near(cat.kcal, 70 * Math.pow(4.5, 0.75) * 1.2, 1e-9); near(cat.waterL, 0.06 * 4.5, 1e-9);
  near(N.pet('dog', { kg: 3, stage: 'young' }, null).factor, 3, 0); near(N.pet('cat', { kg: 1.5, stage: 'grow' }, null).factor, 2.5, 0);
  assert.equal(N.pet('dog', {}, hot), null); assert.equal(N.pet('fish', { kg: 1 }, hot), null);
});

test('the household: figures per adult, rounded, and only the ones that could be fitted', () => {
  const f = N.fit(HOME);
  assert.deepEqual(f.figs, { kcalSurvival: 1910, kcalStandard: 2300, kcalActive: 3010, proteinPerDay: 58, drinkL: 3.3, drinkHotL: 3.7, drinkMoveL: 4.1, petWaterEach: 0.5 });
  assert.ok(f.full); assert.equal(f.fitted, 2); assert.equal(f.petsFitted, 3);
  const noClimate = N.fit({ ...HOME, climate: null });
  assert.deepEqual(Object.keys(noClimate.figs), ['kcalSurvival', 'kcalStandard', 'kcalActive', 'proteinPerDay', 'petWaterEach']);
  assert.equal(noClimate.full, false);
  assert.deepEqual(N.fit({ adults: 2, dogs: 0, cats: 0 }).figs, {});              // nothing said: nothing fitted
  assert.deepEqual(N.fit({ ...DEFAULT_SETTINGS }).figs, {});
});

test('an adult the app knows nothing about counts at the standard figure', () => {
  const half = N.fit({ ...HOME, people: [HOME.people[0]] }), one = N.person(HOME.people[0], N.climateOf(HOME));
  assert.equal(half.fitted, 1); assert.equal(half.full, false);
  assert.equal(half.figs.kcalStandard, Math.round((one.kcal.home + DEFAULT_SETTINGS.kcalStandard) / 2 / 10) * 10);
  assert.equal(half.figs.drinkL, Math.round((one.water.on + DEFAULT_SETTINGS.drinkL) / 2 * 10) / 10);
});

test('water on the move has its own figure, and falls back to the power-off one', () => {
  const scn = { id: 'x', place: 'away', days: 3, tap: false, grid: false };
  const s = { ...DEFAULT_SETTINGS, adults: 2 };
  assert.equal(W.plan(scn, [], s, {}, { target: 3 }).D, 8);                       // 2 × 4 L, as before
  assert.equal(W.plan(scn, [], { ...s, drinkMoveL: 4.5 }, {}, { target: 3 }).D, 9);
  const home = { id: 'y', place: 'home', days: 3, tap: false, grid: false };
  assert.equal(W.plan(home, [], { ...s, drinkMoveL: 4.5 }, {}, { target: 3 }).D, 8);   // at home with the power off: the power-off figure
});

test('a climate read from weather records: the month hottest by day, its own mean, and altitude in the water figure', () => {
  const time = [], tmax = [], tmean = [], tmin = [], rh = [];
  for (let y = 2023; y <= 2025; y++) for (let m = 1; m <= 12; m++) for (let d = 1; d <= 28; d++) {
    time.push(`${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`);
    const hot = m === 5 ? 34 : 31;                                   // May is the hottest month
    tmax.push(hot + (y - 2024)); tmin.push(hot - 9 + (y - 2024)); tmean.push(hot - 4.5 + (y - 2024)); rh.push(m === 5 ? 76 : 82);
  }
  assert.deepEqual(N.climateFrom({ time, tmax, tmean, rh }), { month: 5, hotC: 34, meanC: 29.5, rh: 76 });
  assert.deepEqual(N.climateFrom({ time, tmax, tmin }), { month: 5, hotC: 34, meanC: 29.5, rh: null });    // no mean given: halfway between high and low
  assert.equal(N.climateFrom({ time: time.slice(0, 10), tmax: tmax.slice(0, 10) }), null);                    // too few days to call it a climate
  assert.equal(N.climateFrom(null), null);
  const auto = N.climateOf({ climate: { id: 'auto', hotC: 34, rh: 76, meanC: 29.5, altM: 1500 } });
  assert.deepEqual(auto, { id: 'auto', hot: 34, mean: 29.5, rh: 76, alt: 1500 });                              // its own mean, not the estimated gap
  const low = N.person({ sex: 'm', age: 40, kg: 80 }, { ...auto, alt: 0 }), high = N.person({ sex: 'm', age: 40, kg: 80 }, auto);
  near(high.turn.on - low.turn.on, 0.4726 * 1500, 1e-9);                                                      // 0.47 ml for each metre
});
