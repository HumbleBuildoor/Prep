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

// ---------- earthquakes and solar storms ----------
const NOW = Date.parse('2026-11-30T04:00:00Z'), H = 3600e3, near = (a, b, tol = 0.005) => assert.ok(Math.abs(a - b) <= tol, `${a} is not ${b}`);
const feature = (id, mag, lon, lat, depth, hoursAgo, more = {}) => ({ type: 'Feature', id, properties: { mag, place: `Place ${id}`, time: NOW - hoursAgo * H, tsunami: 0, ...more }, geometry: { type: 'Point', coordinates: [lon, lat, depth] } });

test('sky: distance over the globe', () => {
  near(W.distanceKm(0, 0, 1, 0), 6371 * Math.PI / 180, 0.001);            // one degree up a meridian
  near(W.distanceKm(0, 0, 0, 90), 6371 * Math.PI / 2, 0.001);             // a quarter of the way round
  near(W.distanceKm(10, 20, -10, -160), 6371 * Math.PI, 0.001);           // the far side of the world
  assert.equal(W.distanceKm(3.1, 101.7, 3.1, 101.7), 0);
  near(W.distanceKm(60, 0, 60, 1), 6371 * Math.PI / 180 * 0.5, 0.01);     // a degree of longitude is half as long at 60° north
});

test('sky: the shaking equation, worked by hand from the published coefficients', () => {
  // M 6 at 10 km: rm = -0.209 + 2.042e = 5.3417; 2.085 + 1.428*6 - 1.402 ln(sqrt(100 + 5.3417^2)) = 7.2488
  near(W.mmiAt(6, 10), 7.2488, 0.001);
  // M 6 at 100 km: the same, less 1.402 ln(100.1426), plus the far term 0.078 ln(100 / 50) = 4.2486
  near(W.mmiAt(6, 100), 4.2486, 0.001);
  assert.ok(W.mmiAt(7, 50) > W.mmiAt(6, 50) && W.mmiAt(6, 50) > W.mmiAt(6, 80) && W.mmiAt(6, 80) > W.mmiAt(6, 300));      // stronger with size, weaker with distance
  near(W.mmiAt(6.5, 50), W.mmiAt(6.5, 50.001), 0.001);                    // the far term starts from nothing at 50 km
  assert.ok(Number.isFinite(W.mmiAt(5, 0)) && W.mmiAt(5, 0) === W.mmiAt(5, 1));      // right on top of it: no logarithm of zero
});

test('sky: the words for shaking follow the scale', () => {
  assert.deepEqual([1.9, 2, 3.99, 4, 5, 6, 7, 8, 9, 10, 12].map(W.mmiWord), ['not felt', 'weak', 'weak', 'light', 'moderate', 'strong', 'very strong', 'severe', 'violent', 'extreme', 'extreme']);
  assert.deepEqual([W.MMI_WATCH, W.MMI_WARN].map(W.mmiWord), ['light', 'strong']);      // amber is light shaking, red is strong
});

test('sky: the list of earthquakes keeps the last 3 days, and drops what it cannot place', () => {
  const geo = { type: 'FeatureCollection', features: [feature('a', 5.6, 100.4, -0.9, 80, 2, { tsunami: 1 }), feature('b', 4.7, 140, 36, 10, 71), feature('old', 6.1, 140, 36, 10, 73),
    feature('ahead', 5, 1, 1, 1, -2), { id: 'x', properties: { mag: null, time: NOW }, geometry: { coordinates: [1, 2, 3] } }, { id: 'y', properties: { mag: 5, time: NOW } }, feature('air', 5, 10, 10, -3, 1), null] };
  const got = W.parseQuakes(geo, NOW);
  assert.deepEqual(got.map(q => q.id), ['a', 'b', 'air']);
  assert.deepEqual(got[0], { id: 'a', mag: 5.6, lon: 100.4, lat: -0.9, depth: 80, time: NOW - 2 * H, place: 'Place a', tsunami: true });
  assert.equal(got[2].depth, 0);                                          // a focus above sea level counts as at the surface
  assert.deepEqual(W.parseQuakes(null, NOW), []); assert.deepEqual(W.parseQuakes({ features: 'no' }, NOW), []);
});

test('sky: an earthquake is judged by the shaking where the household is', () => {
  const at = new Date(NOW - 10 * 60e3).toISOString(), sky = quakes => ({ quakes, quakesAt: at });
  const q = (mag, lat, lon, depth = 10, hoursAgo = 1, more = {}) => ({ id: `${mag}/${lat}/${lon}`, mag, lat, lon, depth, time: NOW - hoursAgo * H, place: 'Somewhere', tsunami: false, ...more });
  // no list, no position
  assert.deepEqual(W.shake(null, 3.1, 101.7, NOW), { state: 'off', level: 'off', top: null, n: 0 });
  assert.equal(W.shake({ quakes: [] }, 3.1, 101.7, NOW).state, 'off');                 // a list with no time of reading is no reading
  assert.equal(W.shake(sky([q(7, 3, 101)]), null, null, NOW).state, 'noloc');
  // nothing near: green, and nothing to show
  const far = W.shake(sky([q(5, 60, -150), q(6.5, -30, -70)]), 3.1, 101.7, NOW);
  assert.deepEqual([far.state, far.level, far.top, far.n], ['on', 'ok', null, 2]);
  // a magnitude 6 about 100 km off: light shaking, amber
  const mid = W.shake(sky([q(6, 4.0, 101.7)]), 3.1, 101.7, NOW);
  near(mid.top.km, 100.08, 0.05); assert.equal(mid.level, 'watch'); assert.equal(W.mmiWord(mid.top.mmi), 'light'); assert.equal(mid.top.rough, false);
  // the same right underneath: strong, red
  const close = W.shake(sky([q(6, 3.15, 101.7)]), 3.1, 101.7, NOW);
  assert.equal(close.level, 'warn'); assert.ok(close.top.mmi >= 6);
  // weak shaking is shown, in green
  const weak = W.shake(sky([q(6, 6.5, 101.7)]), 3.1, 101.7, NOW);
  assert.equal(weak.level, 'ok'); assert.equal(W.mmiWord(weak.top.mmi), 'weak');
  // depth counts: the same earthquake 150 km down shakes less
  assert.ok(W.shake(sky([q(6, 3.15, 101.7, 150)]), 3.1, 101.7, NOW).top.mmi < close.top.mmi - 2);
  // the one that shook hardest here leads, not the largest
  const two = W.shake(sky([q(8.2, 20, 122, 30, 5, { tsunami: true }), q(5.4, 3.3, 101.7)]), 3.1, 101.7, NOW);
  assert.equal(two.top.mag, 5.4); assert.equal(two.n, 2);
  // outside what the method was built from, the figure is marked rough
  const rough = id => W.shake(sky([id]), 3.1, 101.7, NOW).top.rough;
  assert.deepEqual([rough(q(4.8, 3.2, 101.7)), rough(q(8.4, 3.2, 101.7)), rough(q(7.5, 6.5, 101.7)), rough(q(7.5, 4.5, 101.7))], [true, true, true, false]);
  // only the last 3 days count
  assert.equal(W.shake(sky([q(6, 3.15, 101.7, 10, 73)]), 3.1, 101.7, NOW).top, null);
});

test('sky: what was found stays true, but "nothing reached you" needs a fresh list', () => {
  const q = { id: 'q', mag: 6, lat: 3.15, lon: 101.7, depth: 10, time: NOW - 30 * H, place: 'Near', tsunami: false };
  const old = new Date(NOW - 7 * H).toISOString(), fresh = new Date(NOW - 5.9 * H).toISOString();
  assert.equal(W.shake({ quakes: [q], quakesAt: old }, 3.1, 101.7, NOW).level, 'warn');           // it happened: an old list does not undo it
  assert.deepEqual(W.shake({ quakes: [], quakesAt: old }, 3.1, 101.7, NOW), { state: 'old', level: 'off', top: null, n: 0 });
  assert.equal(W.shake({ quakes: [], quakesAt: fresh }, 3.1, 101.7, NOW).state, 'on');
});

test('sky: NOAA’s storm levels from the planetary K index', () => {
  assert.deepEqual([0, 4.33, 4.67, 5.33, 5.67, 6.67, 7.33, 7.67, 8, 8.67, 9].map(W.gOf), [0, 0, 1, 1, 2, 3, 3, 4, 4, 4, 5]);      // 9- (8.67) is still G4
  assert.deepEqual([W.G_WATCH, W.G_WARN].map(g => W.G_WORDS[g]), ['severe', 'extreme']);
});

test('sky: the solar forecast is read in the old form and the new', () => {
  const want = [{ t: Date.parse('2026-11-30T00:00:00Z'), kp: 2.33 }, { t: Date.parse('2026-11-30T03:00:00Z'), kp: 7.67 }];
  assert.deepEqual(W.parseKp([['time_tag', 'kp', 'observed', 'noaa_scale'], ['2026-11-30 03:00:00', '7.67', 'predicted', 'G4'], ['2026-11-30 00:00:00', '2.33', 'observed', null]]), want);
  assert.deepEqual(W.parseKp([{ time_tag: '2026-11-30T03:00:00', kp: 7.67, observed: 'predicted', noaa_scale: 'G4' }, { time_tag: '2026-11-30T00:00:00Z', kp: 2.33 }]), want);
  assert.deepEqual(W.parseKp([{ Time_Tag: '2026-11-30 00:00:00', Kp: 2.33 }]), [want[0]]);
  // what cannot be read is left out, never guessed
  assert.deepEqual(W.parseKp([{ time_tag: 'soon', kp: 5 }, { time_tag: '2026-11-30 00:00:00', kp: 'high' }, { time_tag: '2026-11-30 00:00:00', kp: 12 }, { kp: 4 }, null, 7, [1, 2]]), []);
  assert.deepEqual(W.parseKp({ rows: [] }), []); assert.deepEqual(W.parseKp(null), []);
});

test('sky: the solar storm light takes the strongest of the next 3 days', () => {
  const at = new Date(NOW - H).toISOString(), row = (hours, kp) => ({ t: NOW + hours * H, kp }), st = (rows, kpAt = at) => W.storm({ kp: rows, kpAt }, NOW);
  assert.deepEqual(W.storm(null, NOW), { state: 'off', level: 'off' }); assert.equal(W.storm({ kp: [row(1, 3)] }, NOW).state, 'off');
  assert.deepEqual(st([row(-30, 9), row(-4, 8), row(80, 9)]), { state: 'old', level: 'off' });      // nothing in it reaches the next 3 days
  const quiet = st([row(-40, 8), row(-2, 2.67), row(1, 3.33), row(40, 2)]);
  assert.deepEqual([quiet.state, quiet.level, quiet.kp, quiet.g], ['on', 'ok', 3.33, 0]);          // a storm that is over does not count; the block under way does
  assert.equal(st([row(-2, 6.67), row(5, 2)]).g, 3);
  assert.deepEqual([st([row(5, 6.67)]).level, st([row(5, 7.67)]).level, st([row(5, 8.67)]).level, st([row(5, 9)]).level], ['ok', 'watch', 'watch', 'warn']);
  assert.equal(st([row(10, 5), row(30, 8), row(50, 6)]).t, NOW + 30 * H);
  // a quiet forecast over a day old is not repeated; a storm in it still is
  const stale = new Date(NOW - 25 * H).toISOString();
  assert.deepEqual(st([row(5, 3)], stale), { state: 'old', level: 'off' }); assert.equal(st([row(5, 8)], stale).level, 'watch');
});
