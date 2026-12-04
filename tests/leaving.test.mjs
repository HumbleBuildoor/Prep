import test from 'node:test';
import assert from 'node:assert/strict';
import * as LV from '../js/leaving.js';
import * as T3 from '../js/three.js';

const by = (list, id) => list.find(c => c.id === id);
const ids = (list, band) => list.filter(c => !band || c.band === band).map(c => c.id);

test('a bag is weighed against the body that carries it: 15% to aim for, 20% at most', () => {
  assert.deepEqual(LV.bagBand(70), { aim: 10.5, max: 14 }); assert.deepEqual(LV.bagBand(55), { aim: 8.3, max: 11 }); assert.equal(LV.bagBand(null), null); assert.equal(LV.bagBand(12), null);
  assert.equal(LV.bagState(null, 70), 'none'); assert.equal(LV.bagState(0, 70), 'none'); assert.equal(LV.bagState(14, 70), 'ok'); assert.equal(LV.bagState(14.1, 70), 'heavy');
  assert.equal(LV.bagState(30, null), 'ok');      // with no body weight known there is nothing to hold it against
  const r = LV.bagsRead([9, 15], [70, 60], 2); assert.deepEqual([r.weighed, r.heavy, r.of, r.ok], [2, 1, 2, false]); assert.deepEqual(r.rows.map(x => x.state), ['ok', 'heavy']);
  assert.equal(LV.bagsRead([9, 11.5], [70, 60], 2).ok, true); assert.equal(LV.bagsRead([9], [70, 60], 2).ok, false); assert.equal(LV.bagsRead([], [], 0).of, 1);
});

test('the line: a bag each by the door, a place, triggers, a way out, the shut-down list and a timed drill', () => {
  const bare = LV.checks({ adults: 2 });
  assert.deepEqual(ids(bare, 'ess'), ['lb1', 'lb3', 'lbd', 'lbw', 'lbc', 'lp', 'lr', 'lt', 'lw', 'ls', 'ld']); assert.equal(bare.filter(c => c.band === 'ess').every(c => !c.ok), true);
  assert.deepEqual([by(bare, 'lb1').fig, by(bare, 'lb1').miss, by(bare, 'lb1').box.miss], ['0 of 2', '2 more grab bags', '2']);
  assert.deepEqual([by(bare, 'lp').miss, by(bare, 'lp').go], ['name one place you would go', 'ask40:c40-place']);
  const named = LV.checks({ adults: 2, place: true }); assert.deepEqual([by(named, 'lp').ok, by(named, 'lp').miss, by(named, 'lp').go], [false, 'ask the people there, and hear a yes', 'tsay:leaving:agreed']);
  // the tank is asked only of a household that leaves by car
  assert.equal(ids(bare).includes('lwt'), false); const car = LV.checks({ adults: 1, byCar: true, ways: 1 });
  assert.deepEqual(['lwt', 'llf', 'lgc'].map(i => ids(car).includes(i)), [true, true, true]); assert.equal(by(car, 'lw').ok, true); assert.equal(by(car, 'lwt').ok, false);
  const full = LV.checks({ adults: 2, bags: 2, packHave: 8, packOf: 8, door: true, weigh: LV.bagsRead([9, 8], [70, 60], 2), carried: true, place: true, triggers: true, ways: 1, byCar: true, tank: true, drill: true, minutes: 6.4,
    said: { agreed: true, routes: true, shut: true } });
  const M = T3.shape(full); assert.equal(M.ess.met, true); assert.deepEqual(M.ess.rows.map(r => r.name), ['A bag each', 'A place to go', 'Your triggers', 'Your way out', 'The shut-down list', 'Timed']);
  assert.equal(by(full, 'ld').fig, '6 min');
  // a bag half packed fills by degrees, and a heavy bag is named
  assert.equal(by(LV.checks({ adults: 2, bags: 2, packHave: 4, packOf: 8 }), 'lb3').share, 0.5); assert.equal(by(LV.checks({ adults: 2, bags: 2, weigh: LV.bagsRead([9, 15], [70, 60], 2) }), 'lbw').miss, 'one bag is too heavy for who carries it');
  // one bag for two adults is makeshift until the line is started
  assert.deepEqual(T3.shape(LV.checks({ adults: 2, bags: 1 })).low.map(r => r.low.name), ['One bag for everyone']);
});

test('the extra mile and the Grail: last longer, a second place and way, better gear, a second home', () => {
  const c = LV.checks({ adults: 1, byCar: true, ways: 2, stocked: true, fuel: true, places: 2, gethome: true, carKit: true, paperMap: true, drybag: true, said: { home2: true, move2: true } });
  for (const id of ['lls', 'llf', 'lk2', 'lkw', 'lkg', 'lgc', 'lgm', 'lgd', 'home2', 'move2']) assert.equal(by(c, id).ok, true, id);
  assert.equal(by(LV.checks({ adults: 1, said: { place2: true } }), 'lk2').ok, true); assert.equal(by(LV.checks({ adults: 1, ways: 1 }), 'lkw').ok, false);
  for (const x of LV.checks({ adults: 2, byCar: true })) { assert.ok(x.id && x.name && x.go && T3.BANDS.includes(x.band), x.id); if (x.band !== 'low') assert.ok(x.miss, x.id); if (x.go.startsWith('tsay:')) assert.ok(LV.SAY[x.go.split(':')[2]], x.id); }
});

test('three rules, a short list for the door, and no trigger made from the app\'s own numbers', () => {
  assert.deepEqual(LV.RULES.map(r => r.name), ['Stay', 'Go early', 'Be quick']); assert.equal(LV.SHUTDOWN.length, 4); assert.equal(LV.SHUTDOWN.every(l => l.length < 90), true);
  assert.equal(by(LV.checks({}), 'lt').go, 'plancard');      // the triggers are the household's own words, on its card
  assert.equal(LV.KNOW.length, 5);
});
