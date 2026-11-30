import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../js/monitor.js';

const base = { stops: { water: 9, food: 14, power: 3 }, fuel: { need: true, days: 12 }, pets: { n: 2, days: 5 }, leave: { done: 6, of: 6 }, dates: { over: 0, due: 2 },
  outside: { state: 'on', w: { heat: { level: 'ok', over: 1 }, rain: { level: 'ok' }, wind: { level: 'ok' }, air: { level: 'ok' } } }, online: true, backup: { items: 40, days: 3 }, sync: { on: true, status: '' },
  quake: { state: 'on', level: 'ok', top: null, n: 30 }, space: { state: 'on', level: 'ok', kp: 2.33, g: 0 } };
const lv = (c, id) => M.read(c)[id].level;

test('command centre: with everything in order, every system is green', () => {
  const s = M.read(base), list = M.shown(s, []);
  assert.deepEqual(list.map(x => x.id), ['water', 'food', 'power', 'gas', 'pets', 'leave', 'dates', 'heat', 'rain', 'wind', 'air', 'quake', 'space', 'link', 'backup', 'sync']);
  assert.deepEqual(M.tally(list, s), { ok: 16, watch: 0, warn: 0, off: 0, n: 16 });
});

test('command centre: a store is red under a day, amber under 3 and grey until it is logged', () => {
  for (const id of ['water', 'food', 'power']) {
    const at = d => lv({ ...base, stops: { ...base.stops, [id]: d } }, id);
    assert.deepEqual([at(0), at(0.99), at(1), at(2.9), at(3), at(365), at(null)], ['warn', 'warn', 'watch', 'watch', 'ok', 'ok', 'off'], id);
  }
  assert.equal(lv({ ...base, fuel: { need: true, days: 0.5 } }, 'gas'), 'warn'); assert.equal(lv({ ...base, fuel: { need: true, days: null } }, 'gas'), 'off');
  assert.equal(lv({ ...base, pets: { n: 1, days: 2 } }, 'pets'), 'watch');
});

test('command centre: what does not apply to a household is not offered at all', () => {
  const s = M.read({ ...base, fuel: { need: false, days: null }, pets: { n: 0, days: null } });
  assert.equal(s.gas.na, true); assert.equal(s.pets.na, true);
  assert.deepEqual(M.shown(s, []).map(x => x.id).filter(id => id === 'gas' || id === 'pets'), []);
  assert.equal(M.tally(M.shown(s, []), s).n, 14);
});

test('command centre: red is kept for what cannot wait; the rest is amber at most', () => {
  assert.deepEqual([lv({ ...base, leave: { done: 0, of: 6 } }, 'leave'), lv({ ...base, leave: { done: 5, of: 6 } }, 'leave'), lv({ ...base, leave: { done: 0, of: 0 } }, 'leave')], ['watch', 'watch', 'off']);
  assert.deepEqual([lv({ ...base, dates: { over: 3, due: 0 } }, 'dates'), lv({ ...base, dates: { over: 0, due: 9 } }, 'dates'), lv({ ...base, dates: { none: true } }, 'dates')], ['watch', 'ok', 'off']);
  assert.deepEqual([lv({ ...base, online: false }, 'link'), lv(base, 'link')], ['watch', 'ok']);
  // a backup: amber when it is old or missing, grey while there is little to lose
  const b = (items, days) => lv({ ...base, backup: { items, days } }, 'backup');
  assert.deepEqual([b(40, 0), b(40, 30), b(40, 31), b(40, null), b(4, null), b(0, null)], ['ok', 'ok', 'watch', 'watch', 'off', 'off']);
  const y = (on, status) => lv({ ...base, sync: { on, status } }, 'sync');
  assert.deepEqual([y(true, ''), y(true, 'syncing'), y(true, 'error'), y(true, 'offline'), y(false, '')], ['ok', 'ok', 'watch', 'watch', 'off']);
});

test('command centre: the forecast lights follow the reading, and go grey when there is none', () => {
  const w = { heat: { level: 'warn', over: 6 }, rain: { level: 'watch' }, wind: { level: 'ok' }, air: null };
  const s = M.read({ ...base, outside: { state: 'on', w } });
  assert.deepEqual(['heat', 'rain', 'wind', 'air'].map(id => s[id].level), ['warn', 'watch', 'ok', 'off']);        // a forecast with no air reading: not known
  for (const state of ['off', 'old']) assert.deepEqual(['heat', 'rain', 'wind', 'air'].map(id => lv({ ...base, outside: { state, w } }, id)), ['off', 'off', 'off', 'off'], state);
  // heat is judged against the household's own usual hot day: until that is known, it is not judged at all
  assert.equal(lv({ ...base, outside: { state: 'on', w: { ...w, heat: { level: 'ok', over: null } } } }, 'heat'), 'off');
});

test('command centre: the household chooses what is watched, and the count follows', () => {
  const s = M.read({ ...base, stops: { water: 0.5, food: 2, power: null } });
  const list = M.shown(s, ['sync', 'backup', 'dates', 'no such system']);
  assert.deepEqual(list.map(x => x.id), ['water', 'food', 'power', 'gas', 'pets', 'leave', 'heat', 'rain', 'wind', 'air', 'quake', 'space', 'link']);
  assert.deepEqual(M.tally(list, s), { ok: 10, watch: 1, warn: 1, off: 1, n: 13 });
  assert.deepEqual(M.tally(M.shown(s, M.SYSTEMS.map(x => x.id)), s), { ok: 0, watch: 0, warn: 0, off: 0, n: 0 });
});

test('command centre: an earthquake and a solar storm have a light each, grey until there is a reading', () => {
  const q = (state, level) => lv({ ...base, quake: { state, level } }, 'quake'), sp = (state, level) => lv({ ...base, space: { state, level } }, 'space');
  assert.deepEqual([q('on', 'ok'), q('on', 'watch'), q('on', 'warn'), q('noloc', 'off'), q('old', 'off'), q('off', 'off')], ['ok', 'watch', 'warn', 'off', 'off', 'off']);
  assert.deepEqual([sp('on', 'ok'), sp('on', 'watch'), sp('on', 'warn'), sp('old', 'off'), sp('off', 'off')], ['ok', 'watch', 'warn', 'off', 'off']);
  const none = M.read({ ...base, quake: undefined, space: undefined });
  assert.deepEqual([none.quake.level, none.space.level, none.quake.state], ['off', 'off', 'off']);
  // the card gets the reading itself, and the reason when there is none
  const s = M.read({ ...base, quake: { state: 'on', level: 'watch', top: { mag: 6 } }, space: { state: 'old', level: 'off' } });
  assert.equal(s.quake.x.top.mag, 6); assert.equal(s.space.state, 'old'); assert.equal(s.space.x, undefined);
  assert.deepEqual(['quake', 'space'].map(id => M.sysOf(id).group), ['outside', 'outside']);
});

test('command centre: every light has its own place on the dial, clear of the rank and the chevrons', () => {
  const at = M.SYSTEMS.map(x => x.at), P = Math.PI / 180;
  assert.equal(new Set(at).size, M.SYSTEMS.length);
  for (const x of M.SYSTEMS) {
    const up = x.at > 180, sin = Math.sin(x.at * P);
    assert.ok(up ? sin <= -0.44 : sin >= 0.33, `${x.id} sits in the band of the rank's name`);      // the name runs across the middle of the dial, above its centre
    assert.ok(!up || x.at <= 250 || x.at >= 290, `${x.id} sits on the chevrons`);
    assert.ok(M.GROUPS.some(g => g[0] === x.group) && x.name);
  }
  // no two lights closer than 14 degrees, so each has room for a finger
  const round = at.slice().sort((a, b) => a - b);
  assert.ok(round.every((a, i) => i === 0 || a - round[i - 1] >= 14));
  // the household's own stores are on the left, what comes from outside on the right, and its links at the bottom between them
  assert.ok(M.SYSTEMS.filter(x => x.group === 'stores').every(x => Math.cos(x.at * P) < -0.3));
  assert.ok(M.SYSTEMS.filter(x => x.group === 'outside').every(x => Math.cos(x.at * P) > 0.3));
  assert.ok(M.SYSTEMS.filter(x => x.group === 'links').every(x => Math.abs(Math.cos(x.at * P)) < 0.4 && Math.sin(x.at * P) > 0.9));
  // a wider gap where one group ends and the next begins
  const by = id => M.sysOf(id).at;
  assert.ok(by('link') - by('space') >= 20 && by('dates') - by('sync') >= 20);
  assert.equal(M.sysOf('wind').name, 'Wind'); assert.equal(M.sysOf('nothing'), null);
});
