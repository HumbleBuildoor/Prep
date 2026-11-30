import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../js/watch.js';

const days = [{ day: '2026-12-01', code: 3, hi: 33, feels: 39, rain: 2, gust: 20 }, { day: '2026-12-02', code: 95, hi: 36, feels: 42, rain: 48, gust: 55 }, { day: '2026-12-03', code: 61, hi: 31, feels: 36, rain: 9, gust: 30 }];

test('the watch takes the worst of the days ahead, and names the day', () => {
  const w = W.summary({ days, aqi: 160 }, 32);
  assert.deepEqual(w.heat, { v: 42, day: '2026-12-02', air: 36, over: 4, level: 'watch' });      // 4°C over the usual hot day
  assert.deepEqual(w.rain, { v: 48, day: '2026-12-02', word: 'Thunderstorm', level: 'watch' });
  assert.deepEqual(w.wind, { v: 55, day: '2026-12-02', level: 'ok' });                           // wind is a number, not a level
  assert.deepEqual(w.air, { v: 160, word: 'Unhealthy', level: 'warn' });
  assert.equal(w.level, 'warn');
});

test('heat is judged against the household’s own hot day, so a hot place is not always on alert', () => {
  assert.equal(W.summary({ days }, 34).heat.level, 'ok');         // 2°C over: its usual heat
  assert.equal(W.summary({ days }, 31).heat.level, 'warn');       // 5°C over
  assert.equal(W.summary({ days }, null).heat.level, 'ok');       // climate not known: the number, and no level
  assert.equal(W.summary({ days }, null).heat.over, null);
});

test('air follows the United States AQI scale, and severe weather the forecast’s own codes', () => {
  assert.deepEqual([40, 50, 51, 100, 101, 150, 151, 200, 201, 300, 301].map(v => W.aqiOf(v)[1]),
    ['Good', 'Good', 'Moderate', 'Moderate', 'Unhealthy for sensitive groups', 'Unhealthy for sensitive groups', 'Unhealthy', 'Unhealthy', 'Very unhealthy', 'Very unhealthy', 'Hazardous']);
  assert.equal(W.summary({ days: [{ day: 'a', code: 82, hi: 30, rain: 90 }] }, null).rain.level, 'warn');      // violent rain showers
  assert.equal(W.summary({ days: [{ day: 'a', code: 63, hi: 30, rain: 20 }] }, null).rain.level, 'ok');        // moderate rain
  assert.equal(W.summary({ days: [{ day: 'a', code: 63, hi: 30, rain: 20 }] }, null).level, 'ok');
  assert.deepEqual(W.summary({ days: [], aqi: null }, 30), { heat: null, rain: null, wind: null, air: null, level: 'ok' });
  assert.deepEqual(W.summary(null, 30).level, 'ok');
});

test('radar: what the dial shows, from the forecast and the household’s own supplies', () => {
  const T = '2026-06-10', day = (d, o) => ({ day: d, code: 3, hi: 31, feels: 35, rain: 2, gust: 20, ...o });
  const calm = { at: '2026-06-10T01:00:00Z', days: [day('2026-06-10'), day('2026-06-11'), day('2026-06-12')], aqi: 40, aqiDay: '2026-06-10' };
  const fine = [{ id: 'water', days: 9 }, { id: 'food', days: 14 }, { id: 'power', days: 3 }];
  // nothing in the forecast and nothing short: a clear scan
  assert.deepEqual(W.radar(calm, 32, T, fine), { state: 'on', level: 'ok', blips: [], top: null, span: 3 });
  // no reading at all, or one that no longer covers today: the radar is not watching, and never says that nothing is coming
  assert.deepEqual(W.radar(null, 32, T, fine), { state: 'off', level: null, blips: [], top: null, span: 0 });
  assert.deepEqual(W.radar(calm, 32, '2026-06-13', fine), { state: 'old', level: null, blips: [], top: null, span: 0 });
  assert.equal(W.radar(calm, 32, '2026-06-11', fine).span, 2);                                            // read yesterday: two days are still covered
  // a storm the day after tomorrow, bad air today, and heat tomorrow: each on its own ring, and the worst and soonest is named
  const rough = { ...calm, days: [day('2026-06-10'), day('2026-06-11', { hi: 37.5, feels: 44 }), day('2026-06-12', { code: 95, rain: 48 })], aqi: 160, aqiDay: '2026-06-10' };
  const r = W.radar(rough, 32, T, fine);
  assert.equal(r.state, 'on'); assert.equal(r.level, 'warn');
  assert.deepEqual(r.blips.map(b => [b.kind, b.own, b.level, b.ring]), [['heat', false, 'warn', 1], ['rain', false, 'watch', 2], ['air', false, 'warn', 0]]);
  assert.deepEqual([r.top.kind, r.top.ring, r.top.word], ['air', 0, 'Unhealthy']);                        // of two warnings, the sooner
  assert.equal(r.blips[0].over, 5.5); assert.equal(r.blips[1].word, 'Thunderstorm'); assert.equal(r.blips[1].day, '2026-06-12');
  // a day that has passed is not on the radar: read on the 10th, looked at on the 12th
  const later = W.radar(rough, 32, '2026-06-12', fine);
  assert.deepEqual(later.blips.map(b => [b.kind, b.ring]), [['rain', 0]]); assert.equal(later.level, 'watch');   // the heat was yesterday; the air reading's day has passed
  // a reading kept from before the day of the air reading was recorded: taken as the first day covered
  assert.deepEqual(W.radar({ ...rough, aqiDay: undefined }, 32, T, fine).blips.find(b => b.kind === 'air').ring, 0);
  // the household's own supplies under 3 days are squares, by the days they last, and are never part of the scan's level
  const low = W.radar(calm, 32, T, [{ id: 'water', days: 0.5 }, { id: 'food', days: 2.9 }, { id: 'power', days: null }, { id: 'pets', days: 0 }]);
  assert.equal(low.level, 'ok'); assert.equal(low.top, null);
  assert.deepEqual(low.blips.map(b => [b.kind, b.own, b.level, b.ring]), [['water', true, 'warn', 0], ['food', true, 'watch', 2]]);
  assert.deepEqual(W.radar(null, null, T, [{ id: 'power', days: 1.2 }]).blips.map(b => [b.kind, b.level, b.ring]), [['power', 'watch', 1]]);   // known without any forecast
  // every kind has its own bearing in the lower half of the dial, outside on the right and the household's own on the left
  const b = W.BEARING; assert.ok(Object.values(b).every(v => v >= 40 && v <= 140)); assert.equal(new Set(Object.values(b)).size, 6);
  assert.ok(['heat', 'rain', 'air'].every(k => b[k] < 90) && ['water', 'food', 'power'].every(k => b[k] > 90));
});
