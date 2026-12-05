import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from '../js/three.js';
import * as WL from '../js/waterladder.js';
import * as H from '../js/health.js';

const ck = (id, band, ok, more = {}) => ({ id, band, group: more.group || id, groupName: more.groupName || id, name: id, ok, miss: `get ${id}`, go: 'x:' + id, ...more });

test('every rung of the water and health ladders stands in a band, and the bands never step back along a ladder', () => {
  for (const [name, parts] of [['water', WL.PARTS], ['health', H.PARTS]]) {
    for (const p of parts) {
      const bands = p.rungs.map(r => (typeof r.band === 'function' ? r.band({}) : r.band));      // one rung moves with what the household said: lids, where dengue occurs
      assert.ok(bands.every(b => T.BANDS.includes(b)), `${name} ${p.id}: ${bands}`);
      assert.equal(bands[0], 'low', `${name} ${p.id} starts under the line`);
      assert.ok(bands.includes('ess'), `${name} ${p.id} has a line`);
      const order = bands.map(T.rankOf);
      assert.deepEqual(order, [...order].sort((a, b) => a - b), `${name} ${p.id} in order: ${bands}`);
      // Makeshift is the first rung alone, and it is the only rung below tier 2.
      assert.deepEqual(p.rungs.filter(r => r.band === 'low').map(r => r.tier), [1]);
    }
  }
  // The line on today's ladders, as the audits set it.
  const at = (parts, b) => parts.flatMap(p => p.rungs).filter(r => r.band === b).map(r => r.id).join(' ');
  assert.equal(at(WL.PARTS, 'ess'), 's2 s3 f2 m2 m3 g2');
  assert.equal(at(WL.PARTS, 'longer'), 'f4 g4');
  assert.equal(at(WL.PARTS, 'backup'), 'f3 g3');
  assert.equal(at(WL.PARTS, 'gear'), 's4 m4');
  assert.equal(at(WL.PARTS, 'grail'), 's5 f5 m5 g5');
  assert.equal(at(H.PARTS, 'ess'), 'a2 a3 a4 b2 b3 m2 m3 p2 p3 p4 i2 i3 i4 t2 t3 h2 h3 y2 y3 w2 w3');
  assert.equal(at(H.PARTS, 'grail'), 'b5 m5 y5');
  assert.equal(H.bandAt('aid', 4), 'ess');
  assert.equal(H.bandAt('aid', 5), 'backup');
  assert.equal(H.bandAt('nothing', 2), '');
});

test('a band in a word, a colour and an order', () => {
  assert.deepEqual(T.BANDS.map(T.word), ['Makeshift', 'Essential', 'Extra mile', 'Extra mile', 'Extra mile', 'Grail']);
  assert.deepEqual(T.BANDS.map(T.tcls), [1, 2, 3, 3, 3, 5]);
  assert.deepEqual(T.WAYS.map(w => w.name), ['Last longer', 'Have a backup', 'Better gear']);
  assert.equal(T.wayName('backup'), 'Have a backup');
  assert.equal(T.word('nothing'), '');
  assert.equal(T.LINE, 14);
});

test('Essential reads as one row for each part, and fills by its checks', () => {
  const M = T.shape([
    ck('s1', 'low', true, { group: 'stored', groupName: 'Stored' }), ck('s2', 'ess', true, { group: 'stored', groupName: 'Stored' }), ck('s3', 'ess', false, { group: 'stored', groupName: 'Stored' }),
    ck('f1', 'low', true, { group: 'fill', groupName: 'Fill' }), ck('f2', 'ess', false, { group: 'fill', groupName: 'Fill' }),
    ck('m2', 'ess', true, { group: 'safe', groupName: 'Make safe' }),
    ck('s4', 'longer', false), ck('g3', 'backup', true), ck('m4', 'gear', false), ck('s5', 'grail', false),
  ]);
  assert.deepEqual(M.ess.rows.map(r => [r.id, r.name, r.have, r.of, r.ok]), [['stored', 'Stored', 1, 2, false], ['fill', 'Fill', 0, 1, false], ['safe', 'Make safe', 1, 1, true]]);
  assert.equal(M.ess.have, 2); assert.equal(M.ess.of, 4); assert.equal(M.ess.pct, 50); assert.equal(M.ess.met, false);
  // Makeshift stands in only where no Essential check of the part is held.
  assert.deepEqual(M.low.map(r => [r.id, r.low.id]), [['fill', 'f1']]);
  assert.equal(M.ess.rows[0].low, null);
  assert.equal(M.ess.rows[0].held.id, 's2'); assert.equal(M.ess.rows[0].next.id, 's3');
  // Under the line the one next step is the first Essential check missing, whatever is held above it.
  assert.deepEqual([M.next.check.id, M.next.part], ['s3', 'ess']);
  assert.deepEqual([M.stage.id, M.stage.name, M.stage.pct], ['ess', 'Essential', 50]);
  assert.equal(M.rank, 1); assert.equal(T.brief(M), 'Essential 50%'); assert.equal(T.rankName(M.rank), 'Under the line');
  assert.deepEqual(M.ways.map(w => [w.id, w.have, w.of, w.done]), [['longer', 0, 1, false], ['backup', 1, 1, true], ['gear', 0, 1, false]]);
});

test('a check that fills by degrees moves the share, and 100% is kept for the line itself', () => {
  const line = T.dayCheck(13.9, 14, { id: 'd', group: 'days', groupName: 'Two weeks', name: 'Two weeks' });
  assert.equal(line.ok, false); assert.equal(line.fig, '14 of 14 d'); assert.equal(line.miss, '0.1 days more');
  const M = T.shape([line, ck('a', 'ess', true)]);
  assert.equal(M.ess.pct, 99); assert.equal(M.ess.met, false);
  assert.equal(T.shape([T.dayCheck(14, 14, { id: 'd', group: 'days', name: 'Two weeks' }), ck('a', 'ess', true)]).ess.pct, 100);
  const none = T.dayCheck(null, 14, { id: 'd', group: 'days', name: 'Two weeks' });
  assert.deepEqual([none.ok, none.share, none.fig, none.miss], [false, 0, '– of 14 d', '14 days more']);
  assert.equal(T.dayCheck(7, 14, { id: 'd', name: 'x', miss: 'your own words' }).miss, 'your own words');
  assert.equal(T.dayCheck(40, 30, { id: 'm', band: 'longer', name: 'A month' }).band, 'longer');
  assert.equal(T.dayCheck(13, 14, { id: 'd', name: 'x' }).miss, '1 day more');
});

test('past the line the stage is the extra mile, then the Grail, and the next step follows', () => {
  const base = [ck('a', 'ess', true), ck('b', 'ess', true)];
  let M = T.shape([...base, ck('l', 'longer', false), ck('k', 'backup', true), ck('g', 'grail', false)]);
  assert.equal(M.ess.met, true); assert.equal(M.ess.pct, 100); assert.equal(M.rank, 2);
  assert.deepEqual([M.stage.id, M.stage.have, M.stage.of, M.stage.pct], ['xm', 1, 2, 50]);
  assert.deepEqual([M.next.check.id, M.next.part], ['l', 'longer']);
  assert.equal(T.brief(M), 'Extra mile 1 of 2');
  M = T.shape([...base, ck('l', 'longer', true), ck('k', 'backup', true), ck('g', 'grail', false), ck('h', 'grail', true)]);
  assert.deepEqual([M.stage.id, M.stage.have, M.stage.of, M.stage.pct], ['grail', 1, 2, 50]);
  assert.deepEqual([M.next.check.id, M.next.part], ['g', 'grail']);
  assert.equal(T.brief(M), 'Grail 1 of 2');
  M = T.shape([...base, ck('l', 'longer', true), ck('g', 'grail', true)]);
  assert.deepEqual([M.stage.id, M.stage.name, M.next, M.rank, M.grail.met], ['top', 'Grail', null, 3, true]);
  assert.equal(T.brief(M), 'Grail');
  // The Grail can be held before every way of the extra mile is: the rank says so, and the stage still names what is left.
  M = T.shape([...base, ck('l', 'longer', false), ck('g', 'grail', true)]);
  assert.deepEqual([M.rank, M.stage.id, M.next.check.id], [3, 'xm', 'l']);
});

test('an empty band asks nothing, and nothing held is rank 0', () => {
  const M = T.shape([ck('a', 'ess', false), ck('z', 'low', false, { group: 'a' })]);
  assert.deepEqual([M.rank, M.ess.pct, M.low.length, T.brief(M)], [0, 0, 0, 'Not started']);
  assert.deepEqual([M.grail.met, M.grail.of, M.xm.of, M.xm.done], [false, 0, 0, false]);
  const E = T.shape([ck('a', 'ess', true)]);
  assert.deepEqual([E.stage.id, E.stage.name, E.next, E.rank], ['top', 'Extra mile', null, 2]);
  assert.deepEqual(T.shape([]).ess.met, true);
  assert.deepEqual(T.shape(null).rank, 2);
  // A check with no band, or a band the shape does not know, is left out.
  assert.equal(T.shape([ck('a', 'ess', true), { id: 'x', ok: false }, ck('y', 'nope', false)]).ess.of, 1);
});

test('the checks of a ladder as read: bands kept, parts that do not apply and rungs skipped left out', () => {
  const parts = WL.read({ drinkL: 40, d3: true, d7: false, fillSaid: true, fillL: 20, fillDrink: 0, D: 8, boil: true, has: { tablets: true }, ways: 1, sources: false, adults: 2, carryL: 0 }, {}).parts;
  const all = T.rungChecks(parts, 'wpart'), flat = T.rungChecks(parts, 'wpart', ['f5']);
  assert.equal(all.length, 20); assert.equal(flat.length, 19); assert.ok(!flat.some(c => c.id === 'f5'));
  assert.deepEqual(all.find(c => c.id === 's2'), { id: 's2', band: 'ess', group: 'stored', groupName: 'Stored', name: 'Three days, sealed and logged', ok: true, miss: '', go: 'wpart:stored' });
  const M = T.shape(flat);
  assert.deepEqual(M.ess.rows.map(r => [r.id, r.have, r.of]), [['stored', 1, 2], ['fill', 0, 1], ['safe', 1, 2], ['fetch', 0, 1]]);
  assert.deepEqual(M.low.map(r => r.id), ['fill']);
  assert.equal(M.next.check.id, 's3');
  assert.deepEqual(T.rungChecks([{ id: 'med', name: 'Medicine', applies: false, rungs: [{ id: 'm2', band: 'ess', name: 'x', ok: false }] }], 'hpart'), []);
});

test('Food: the line is two weeks, a no-cook share, a way to cook and the cooking kit', () => {
  const none = T.shape(T.foodChecks({ days: null }));
  assert.deepEqual(none.ess.rows.map(r => [r.id, r.name, r.have, r.of]), [['days', 'Two weeks of food', 0, 1], ['nocook', 'No-cook food', 0, 1], ['cook', 'A way to cook', 0, 1], ['kit', 'The cooking kit', 0, 3]]);
  assert.deepEqual([none.rank, none.ess.pct, none.next.check.id, none.next.check.cta], [0, 0, 'fd14', 'Add 3 days of food']);      // the step names the gap to the next rank's days
  const some = T.shape(T.foodChecks({ days: 7, nocook: true, cook: false, cookLow: true, pot: 1, lighters: 1, openers: 0, ways: 1, stove: 0 }));
  assert.equal(some.ess.pct, Math.floor((0.5 + 1 + 0 + 1 + 0.5 + 0) / 6 * 100));
  assert.deepEqual(some.low.map(r => [r.id, r.low.name]), [['cook', 'A wood, charcoal or spirit stove']]);
  assert.deepEqual(some.ess.rows.find(r => r.id === 'kit').next.miss, 'a second lighter');
  const met = T.shape(T.foodChecks({ days: 31, nocook: true, cook: true, pot: 2, lighters: 2, openers: 2, ways: 2, stove: 3, wayTip: 'a gas cylinder hob' }));
  assert.deepEqual([met.ess.met, met.rank, met.stage.id, met.stage.have, met.stage.of], [true, 2, 'xm', 3, 4]);
  assert.deepEqual(met.ways.map(w => [w.id, w.have, w.of]), [['longer', 1, 2], ['backup', 1, 1], ['gear', 1, 1]]);
  assert.deepEqual([met.next.check.id, met.next.check.miss], ['fd90', '59 days more']);
  assert.deepEqual(met.grail.items.map(c => [c.id, c.ok]), [['fd365', false], ['fw3', false]]);
  assert.equal(T.shape(T.foodChecks({ days: 400, nocook: true, cook: true, pot: 1, lighters: 2, openers: 2, ways: 3, stove: 3 })).rank, 3);
});

test('Power: the line is two weeks, a light each, stored power, a refill and a night tried', () => {
  const none = T.shape(T.powerChecks({ heads: 2 }));
  assert.deepEqual(none.ess.rows.map(r => [r.id, r.name]), [['days', 'Two weeks of power'], ['light', 'A light each'], ['bank', 'Stored power'], ['refill', 'A spare'], ['drill', 'A night tried']]);
  assert.equal(none.rank, 0);
  const mid = T.shape(T.powerChecks({ days: 3.5, heads: 3, lights: 1, candles: true, stored: true, refill: false, drill: false, lightWays: 1, chargeWays: 2, station: 2, lantern: 0 }));
  assert.deepEqual(mid.ess.rows.map(r => [r.id, r.ok]), [['days', false], ['light', false], ['bank', true], ['refill', false], ['drill', false]]);
  assert.equal(mid.ess.rows[1].fig, '1 of 3'); assert.equal(mid.ess.rows[1].next.miss, '2 more lights');
  assert.equal(mid.ess.pct, Math.floor((0.25 + 1 / 3 + 1) / 5 * 100));
  // Candles are makeshift: they stand in until there is a light for each person, and not after.
  assert.deepEqual(mid.low.map(r => [r.id, r.low.name]), [['light', 'Candles']]);
  assert.deepEqual(T.shape(T.powerChecks({ heads: 2, lights: 2, candles: true })).low, []);
  const top = T.shape(T.powerChecks({ days: 120, heads: 2, lights: 4, stored: true, refill: true, drill: true, lightWays: 3, chargeWays: 3, station: 5, lantern: 4 }));
  assert.deepEqual([top.ess.met, top.xm.done, top.grail.met, top.rank, top.stage.id], [true, true, true, 3, 'top']);
  assert.equal(T.shape(T.powerChecks({ heads: 1, lightWays: 3, chargeWays: 2 })).grail.items.find(c => c.id === 'pw3').go, 'ways:charge');
});

test('the next step names the exact gap in days', () => {
  const cta = (f, c) => T.shape(f(c)).next.check.cta;
  assert.equal(cta(T.foodChecks, { days: 12.8 }), 'Add 1.2 days of food'); assert.equal(cta(T.foodChecks, { days: 13 }), 'Add 1 day of food'); assert.equal(cta(T.foodChecks, { days: 0 }), 'Add 3 days of food'); assert.equal(cta(T.foodChecks, { days: 3 }), 'Add 4 days of food'); assert.equal(cta(T.foodChecks, { days: 7 }), 'Add 7 days of food');
  assert.equal(cta(T.powerChecks, { days: 4.1, heads: 1, lights: 1 }), 'Add 2.9 days of stored power'); assert.equal(cta(T.powerChecks, { days: 8, heads: 1, lights: 1 }), 'Add 6 days of stored power');
  assert.deepEqual([0, 2.9, 3, 6.99, 7, 13.9, 14, 40].map(T.stepFor), [3, 3, 7, 7, 14, 14, 14, 14]);
});

test('Essential power is held by a second store: a spare bank or spare cells, or a way to refill', () => {
  const row = o => T.shape(T.powerChecks({ days: 1, heads: 1, lights: 1, stored: true, ...o })).ess.rows.find(r => r.id === 'refill').ok;
  assert.deepEqual([row({}), row({ spare: true }), row({ refill: true }), row({ spare: true, refill: true })], [false, true, true, true]);
});
