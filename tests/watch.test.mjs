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
