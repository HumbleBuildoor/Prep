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

test('radar: what the forecast shows from today on, for the command centre', () => {
  const T = '2026-06-10', day = (d, o) => ({ day: d, code: 3, hi: 31, feels: 35, rain: 2, gust: 20, ...o });
  const calm = { at: '2026-06-10T01:00:00Z', days: [day('2026-06-10'), day('2026-06-11'), day('2026-06-12')], aqi: 40, aqiDay: '2026-06-10' };
  // nothing in the forecast: a clear scan, with every reading at ok
  const c = W.radar(calm, 32, T);
  assert.deepEqual([c.state, c.level, c.found, c.top, c.span], ['on', 'ok', [], null, 3]);
  assert.deepEqual(['heat', 'rain', 'wind', 'air'].map(k => c.w[k].level), ['ok', 'ok', 'ok', 'ok']);
  // no reading at all, or one that no longer covers today: the app is not watching, and never says that nothing is coming
  assert.deepEqual(W.radar(null, 32, T), { state: 'off', level: null, w: null, found: [], top: null, span: 0 });
  assert.deepEqual(W.radar(calm, 32, '2026-06-13'), { state: 'old', level: null, w: null, found: [], top: null, span: 0 });
  assert.equal(W.radar(calm, 32, '2026-06-11').span, 2);                                                  // read yesterday: two days are still covered
  // a storm the day after tomorrow, bad air today, heat tomorrow and a gale today: each with the days until it, the worst and soonest named
  const rough = { ...calm, days: [day('2026-06-10', { gust: 80 }), day('2026-06-11', { hi: 37.5, feels: 44 }), day('2026-06-12', { code: 95, rain: 48 })], aqi: 160, aqiDay: '2026-06-10' };
  const r = W.radar(rough, 32, T);
  assert.equal(r.level, 'warn');
  assert.deepEqual(r.found.map(b => [b.kind, b.level, b.ahead]), [['heat', 'warn', 1], ['rain', 'watch', 2], ['wind', 'watch', 0], ['air', 'warn', 0]]);
  assert.deepEqual([r.top.kind, r.top.ahead, r.top.word], ['air', 0, 'Unhealthy']);                       // of two warnings, the sooner
  assert.equal(r.found[0].over, 5.5); assert.equal(r.found[1].word, 'Thunderstorm'); assert.equal(r.found[1].day, '2026-06-12');
  // a day that has passed is not counted: read on the 10th, looked at on the 12th
  const later = W.radar(rough, 32, '2026-06-12');
  assert.deepEqual(later.found.map(b => [b.kind, b.ahead]), [['rain', 0]]); assert.equal(later.level, 'watch'); assert.equal(later.w.air, null);
  // a reading kept from before the day of the air reading was recorded: taken as the first day covered
  assert.equal(W.radar({ ...rough, aqiDay: undefined }, 32, T).found.find(b => b.kind === 'air').ahead, 0);
});

test('watch: gusts are judged on the lines of a wind advisory and a high wind warning', () => {
  const at = g => W.summary({ days: [{ day: '2026-06-10', code: 3, hi: 30, feels: 33, rain: 0, gust: g }], aqi: null }, 32);
  assert.deepEqual([at(73).wind.level, at(74).wind.level, at(92).wind.level, at(93).wind.level], ['ok', 'watch', 'watch', 'warn']);
  assert.equal(at(80).level, 'watch'); assert.equal(at(100).level, 'warn');                              // and they count toward the worst of the days
  assert.deepEqual([W.WIND_WATCH, W.WIND_WARN], [Math.round(46 * 1.609344), Math.round(58 * 1.609344)]);
});
