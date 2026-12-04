import test from 'node:test';
import assert from 'node:assert/strict';
import * as LD from '../js/loads.js';
import * as C from '../js/calc.js';

const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
// a made-up household: two adults, a CPAP kept on whatever happens, a fan and a router at Normal, a fridge and a laptop when Comfortable
const S = { adults: 2, devices: [
  { id: 'cp', kind: 'cpap', name: 'CPAP', w: 53, h: 8, n: 1, keep: 'bare', usb: false },
  { id: 'fan', kind: 'fan', name: 'Stand fan', w: 45, h: 8, n: 1, keep: 'basic', usb: false },
  { id: 'uf', kind: 'usbfan', name: 'Battery fan', w: 5, h: 8, n: 2, keep: 'basic', usb: true },
  { id: 'rt', kind: 'router', name: 'Router', w: 12, h: 24, n: 1, keep: 'basic', usb: true },
  { id: 'fr', kind: 'fridge', name: 'Fridge', wh: 800, w: 150, h: 24, n: 1, keep: 'comfort', usb: false },
  { id: 'lp', kind: 'laptop', name: 'Laptop', w: 50, h: 4, n: 1, keep: 'comfort', usb: false }] };
const ALL = S.devices.map(d => d.id), idsAt = keep => S.devices.filter(d => C.KEEP.indexOf(d.keep) > C.KEEP.indexOf(keep)).map(d => d.id);

test('the draw is calc.js\'s own sum: with all but Must keep shed it is the figure every rank is measured with', () => {
  for (const posture of C.KEEP) {
    const d = LD.draw(S, idsAt(posture)), floor = C.powerFloor({ ...S, posture: 'bare' });
    // the devices and the socket at that level, exactly as Power counts them; the phones are always counted at Bare minimum here
    assert.ok(near(d.devices + d.idle, C.devicesWh(S, posture)), posture); assert.ok(near(d.floor, floor), posture);
  }
  assert.ok(near(LD.draw(S, idsAt('bare')).wh, C.powerFor({ ...S, posture: 'bare' }, false)));
  // by hand, everything on: phones 2 × 18 × 0.5 + 10 = 28; CPAP 53×8/0.9; fan 45×8/0.9; two USB fans 5×8×2; router 12×24; fridge 800/0.9; laptop 50×4/0.9
  const all = LD.draw(S, []);
  assert.ok(near(all.floor, 28)); assert.ok(near(all.devices, 53 * 8 / 0.9 + 45 * 8 / 0.9 + 80 + 288 + 800 / 0.9 + 200 / 0.9));
  // the socket is on for the hours of what is plugged into it, one after another, and never more than a day: 8 + 8 + 24 + 4 → 24
  assert.equal(all.socketH, 24); assert.ok(near(all.idle, C.IDLE_EST * 24)); assert.ok(near(all.wh, all.floor + all.devices + all.idle)); assert.deepEqual([all.on, all.of], [6, 6]);
  // shedding the fridge takes its hours off the socket as well: 8 + 8 + 4 = 20
  const noFr = LD.draw(S, ['fr']); assert.equal(noFr.socketH, 20); assert.ok(near(all.wh - noFr.wh, 800 / 0.9 + C.IDLE_EST * 4));
  // a household's own idle figure is used
  assert.ok(near(LD.draw({ ...S, idleW: 10 }, []).idle, 240));
  // with every load shed only the phones and a light are left, and the socket is off
  assert.deepEqual([LD.draw(S, ALL).wh, LD.draw(S, ALL).idle, LD.draw(S, ALL).on], [28, 0, 0]);
});

test('with no device listed the household\'s one figure stands, or the phones and a light', () => {
  assert.deepEqual(LD.draw({ adults: 2 }, []), { floor: 28, devices: 0, idle: 0, socketH: 0, wh: 28, on: 0, of: 0, single: false });
  assert.deepEqual([LD.draw({ adults: 2, useWh: 300 }, []).wh, LD.draw({ adults: 2, useWh: 300 }, []).single], [300, true]);
  assert.deepEqual(LD.rows({}), []); assert.deepEqual(LD.rows(null), []);
  assert.deepEqual(LD.rows(S).map(r => r.tier), ['bare', 'basic', 'basic', 'basic', 'comfort', 'comfort']);
  assert.deepEqual(LD.rows(S).map(r => r.socket), [true, true, false, false, true, true]); assert.equal(LD.rows(S)[2].n, 2);
});

test('what the stores give: a bank at 85% of its label, a station at its label, and a torch is not a store', () => {
  const items = [{ area: 'power', type: 'powerbank', qty: 2, cap: 74 }, { area: 'power', type: 'station', qty: 1, cap: 500 }, { area: 'power', type: 'light', qty: 3, cap: 5 }, { area: 'kit', type: 'power', kind: 'solar', qty: 1 }];
  assert.equal(LD.usable(items), 2 * Math.round(74 * 0.85) + 500); assert.equal(LD.usable([]), 0); assert.equal(LD.usable(null), 0);
  assert.equal(LD.usable(items), items.reduce((x, it) => x + (it.area === 'power' && !C.isGear(it) ? it.qty * C.whGives(it) : 0), 0));
});

test('runtime: stores over the draw, less what the sun puts back', () => {
  assert.deepEqual(LD.runtime(0, 100, 0), { hours: 0, state: 'none' }); assert.deepEqual(LD.runtime(500, 0, 0), { hours: Infinity, state: 'idle' });
  assert.deepEqual(LD.runtime(600, 200, 0), { hours: 72, state: 'run' });                       // 600 Wh at 200 Wh a day: 3 days
  assert.deepEqual(LD.runtime(600, 200, 50), { hours: 96, state: 'helped' });                   // the sun puts back 50: 600 / 150 = 4 days
  assert.deepEqual(LD.runtime(600, 200, 200), { hours: Infinity, state: 'sun' });               // all of it put back, and the stores hold a day
  assert.deepEqual(LD.runtime(100, 200, 400), { hours: 12, state: 'night' });                   // the stores hold half a day: they empty before the sun is back
  assert.deepEqual(LD.runtime(null, null, null), { hours: 0, state: 'none' });
});

test('the sun: the panel\'s own watts, a share of its label, hours of full sun, and heavy cloud at the low end', () => {
  assert.equal(LD.harvest(100, 'good', {}), 100 * LD.PANEL_GIVES * LD.SUN_H); assert.equal(LD.harvest(100, 'good', {}), 280);
  assert.ok(near(LD.harvest(100, 'cloudy', {}), 28)); assert.equal(LD.harvest(100, 'off', {}), 0); assert.equal(LD.harvest(0, 'good', {}), 0); assert.equal(LD.harvest(null, 'good', {}), 0);
  // the household's own hours of sun are used, within reason
  assert.ok(near(LD.harvest(100, 'good', { sunH: 5.5 }), 385)); assert.equal(LD.sunHours({ sunH: 20 }), LD.SUN_H); assert.equal(LD.sunOwn({ sunH: 5 }), true); assert.equal(LD.sunOwn({}), false);
  assert.ok(LD.PANEL_GIVES >= 0.56 && LD.PANEL_GIVES <= 0.88); assert.ok(LD.CLOUD_SHARE >= 0.1 && LD.CLOUD_SHARE <= 0.25);      // inside what was measured and what is given
});

test('a target, how a runtime is read, a load too big for the station, and what to shed next', () => {
  assert.deepEqual(LD.reach(36, 72), { pct: 50, met: false, short: 36 }); assert.deepEqual(LD.reach(72, 72), { pct: 100, met: true, short: 0 });
  assert.deepEqual(LD.reach(Infinity, 168), { pct: 100, met: true, short: 0 }); assert.deepEqual(LD.reach(0, 24), { pct: 0, met: false, short: 24 });
  assert.deepEqual(LD.TARGETS.map(t => [t.id, t.hours]), [['24h', 24], ['3d', 72], ['7d', 168]]);
  assert.deepEqual([LD.tell(5.26), LD.tell(1), LD.tell(47.9), LD.tell(48), LD.tell(250), LD.tell(Infinity)], [{ n: 5.3, unit: 'hrs' }, { n: 1, unit: 'hr' }, { n: 48, unit: 'hrs' }, { n: 2, unit: 'days' }, { n: 10, unit: 'days' }, { n: null, unit: '' }]);
  const R = LD.rows(S), row = id => R.find(r => r.id === id);
  assert.equal(LD.over(row('fr'), 100), true); assert.equal(LD.over(row('fan'), 100), false); assert.equal(LD.over(row('fr'), null), false);      // no station's watts known: no warning
  assert.equal(LD.over({ ...row('rt'), w: 500 }, 100), false);      // on USB or DC it does not go through the inverter
  // shed the heaviest of the heavy draws first, then the heaviest of comfort; Must keep is never offered
  assert.equal(LD.shedNext(S, []).id, 'fr'); assert.equal(LD.shedNext(S, ['fr']).id, 'lp'); assert.equal(LD.shedNext(S, ['fr', 'lp']).id, 'fan'); assert.equal(LD.shedNext(S, ['fr', 'lp', 'fan', 'rt', 'uf']), null);
  assert.deepEqual(LD.TIERS.map(t => t.id), C.KEEP);
});

// ---------- a fan logged as gear ----------
const KINDS = { fan: { id: 'fan', name: 'Stand fan', w: 58, h: 8, keep: 'basic' }, usbfan: { id: 'usbfan', name: 'Battery or USB fan', w: 5, h: 8, keep: 'basic', usb: true } }, CELLS = ['aa', 'aaa', 'd'];
const fan = (o = {}) => ({ id: 'f1', name: 'Desk fan', qty: 2, cell: '', w: null, h: null, ...o });

test('a battery fan logged as gear becomes one load, on the typical figure until its own is known', () => {
  const next = LD.linkFans([], [fan()], KINDS, CELLS);
  assert.deepEqual(next, [{ id: 'gf-f1', gear: 'f1', kind: 'usbfan', name: 'Desk fan', w: 5, h: 8, n: 2, keep: 'basic', usb: true, est: true }]);
  assert.equal(LD.linkFans(next, [fan()], KINDS, CELLS), null);                       // settled: nothing to write
  const own = LD.linkFans(next, [fan({ w: 3.5, qty: 3, name: 'Clip fan' })], KINDS, CELLS);
  assert.deepEqual([own[0].w, own[0].est, own[0].n, own[0].name], [3.5, false, 3, 'Clip fan']);
  assert.deepEqual(LD.linkFans([], [fan({ w: 4, h: 10 })], KINDS, CELLS)[0], { id: 'gf-f1', gear: 'f1', kind: 'usbfan', name: 'Desk fan', w: 4, h: 10, n: 2, keep: 'basic', usb: true, est: false });
});

test('what the household changed on a linked fan stays; only the count and the name follow the gear', () => {
  const mine = [{ id: 'x', kind: 'router', name: 'Router', w: 10, h: 24, n: 1, keep: 'basic' }, { id: 'gf-f1', gear: 'f1', kind: 'usbfan', name: 'Desk fan', w: 7, h: 6, n: 2, keep: 'bare', usb: true, est: false }];
  assert.equal(LD.linkFans(mine, [fan({ w: 3 })], KINDS, CELLS), null);                 // their 7 W stands over the fact
  const more = LD.linkFans(mine, [fan({ qty: 4 })], KINDS, CELLS);
  assert.deepEqual([more[1].n, more[1].w, more[1].h, more[1].keep], [4, 7, 6, 'bare']); assert.equal(more[0], mine[0]);
  assert.deepEqual(LD.linkFans(mine, [], KINDS, CELLS), [mine[0]]);                     // the fan left the gear: its row goes, the rest stays
  assert.deepEqual(LD.linkFans(mine, [fan({ qty: 0 })], KINDS, CELLS), [mine[0]]);
});

test('how the fan is fed decides the load: a socket for a mains fan, none for loose cells or a hand fan', () => {
  assert.equal(LD.fanFeed('mains', CELLS), 'fan'); assert.equal(LD.fanFeed('aa', CELLS), ''); assert.equal(LD.fanFeed('none', CELLS), '');
  for (const c of ['', null, undefined, 'builtin', 'pack']) assert.equal(LD.fanFeed(c, CELLS), 'usbfan');
  const m = LD.linkFans([], [fan({ cell: 'mains', qty: 1 })], KINDS, CELLS)[0];
  assert.deepEqual([m.kind, m.w, m.usb, m.est], ['fan', 58, false, true]);
  assert.equal(LD.linkFans([], [fan({ cell: 'aa' })], KINDS, CELLS), null);
  const usb = LD.linkFans([], [fan()], KINDS, CELLS), now = LD.linkFans(usb, [fan({ cell: 'mains' })], KINDS, CELLS);
  assert.deepEqual([now.length, now[0].kind, now[0].w], [1, 'fan', 58]);               // fed another way: a different load
  assert.deepEqual(LD.linkFans(usb, [fan({ cell: 'd' })], KINDS, CELLS), []);
  assert.equal(LD.linkFans([], [fan({ qty: 99 })], KINDS, CELLS)[0].n, LD.FAN_ROWS);
});
