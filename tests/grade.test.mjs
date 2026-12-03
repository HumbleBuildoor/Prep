import test from 'node:test';
import assert from 'node:assert/strict';
import * as G from '../js/grade.js';
import * as PK from '../js/picks.js';

// Every piece, brand and site here is made up.
const bank = o => ({ id: 'b', area: 'power', type: 'powerbank', qty: 1, cap: 74, basis: '74 Wh as the maker states it.', ...o });
const torch = o => ({ id: 't', area: 'power', type: 'light', kind: 'torch', qty: 1, ...o });
const station = o => ({ id: 's', area: 'power', type: 'station', qty: 1, ...o });
const treat = o => ({ id: 'w', area: 'water', type: 'treatment', qty: 1, location: 'Home', ...o });
const at = g => [g.tier, g.rung && g.rung.id, g.next && g.next.rung.id];

test('a piece is graded on the ladder of what it is', () => {
  assert.deepEqual(G.ladderFor(bank()), { where: 'lo', id: 'power' }); assert.deepEqual(G.ladderFor(torch()), { where: 'lo', id: 'light' });
  assert.deepEqual(G.ladderFor(torch({ kind: 'lantern' })), { where: 'home', id: 'lantern' }); assert.deepEqual(G.ladderFor(station()), { where: 'home', id: 'station' });
  assert.deepEqual(G.ladderFor(treat()), { where: 'home', id: 'treatment' }); assert.equal(G.ladderFor({ area: 'kit' }), null); assert.equal(G.gradeOf({ area: 'food' }), null); assert.equal(G.ladderFor(null), null);
  assert.deepEqual([G.liquid('IPX7'), G.liquid('IP54'), G.liquid('IPX'), G.liquid('')], [7, 4, null, null]);
});

test('a power bank: each rung is held by facts, and the next one names what is missing', () => {
  const est = G.gradeOf(bank({ cap: 63, basis: '20,000 mAh × 3.7 V × 0.85 = 63 Wh (estimate).' }));
  assert.deepEqual(at(est), [2, 'bank', 'wh']); assert.deepEqual(est.next.miss, ['the Wh printed on its label']); assert.equal(est.looked, false);
  const rated = G.gradeOf(bank());
  assert.deepEqual(at(rated), [3, 'wh', 'fast']); assert.deepEqual(rated.next.miss, ['USB-C Power Delivery, with its watts', 'two devices at once']); assert.equal(rated.you, 'its model number against open recall lists');
  const big = G.gradeOf(bank({ cap: 111 }));
  assert.deepEqual(at(big), [2, 'bank', 'wh']); assert.deepEqual(big.next.fails, ['100 Wh or less']); assert.equal(big.next.unknown, false);      // over the airline's line: shown not to hold, not unknown
  const pro = G.gradeOf(bank({ spec: { pd_w: 30, two_out: true, ip: 'IPX4' } }));
  assert.deepEqual(at(pro), [4, 'fast', 'sealed']); assert.deepEqual(pro.next.miss, ['a rating against a dunking (IPX7 or better)', 'a measured run-down of 80% or more']); assert.deepEqual(pro.next.fails, ['a rating against a dunking (IPX7 or better)']);
  const grail = G.gradeOf(bank({ spec: { pd_w: 30, two_out: true, ip: 'IP67', gives_pct: 88 } }));
  assert.deepEqual(at(grail), [5, 'sealed', null]); assert.equal(grail.looked, true);
  // a rung is held only with every rung below it: sealing alone does not lift a bank whose Wh is an estimate
  assert.equal(G.gradeOf(bank({ cap: 63, basis: 'x (estimate)', spec: { pd_w: 30, two_out: true, ip: 'IP67', gives_pct: 88 } })).tier, 2);
});

test('a torch and a headlamp: hands-free is the piece itself, the rest is its spec', () => {
  assert.deepEqual(at(G.gradeOf(torch())), [2, 'torch', 'fl1']);
  const s = { lumens: 400, low_h: 120, ip: 'IPX4', usb_c: true, lock: true };
  assert.deepEqual(at(G.gradeOf(torch({ spec: s }))), [3, 'fl1', 'headlamp']); assert.deepEqual(G.gradeOf(torch({ spec: s })).next.miss, ['hands-free: a headlamp, or a clip or stand']);
  assert.deepEqual(at(G.gradeOf(torch({ kind: 'headlamp', spec: s }))), [4, 'headlamp', 'held']);
  assert.deepEqual(at(G.gradeOf(torch({ kind: 'headlamp', spec: { ...s, regulated: true, dual: true, ip: 'IP67', drop_m: 1 } }))), [5, 'held', null]);
  assert.equal(JSON.stringify(G.gradeOf(torch({ kind: 'headlamp', spec: { ...s, body: 'titanium' } }))).includes('itanium'), false);      // a fact no rung tests changes nothing
});

test('pieces kept at home: a station, a lantern, what makes water safe', () => {
  assert.deepEqual(at(G.gradeOf(station())), [0, null, 'any']);
  assert.deepEqual(at(G.gradeOf(station({ cap: 1024 }))), [2, 'any', 'stated']); assert.match(G.gradeOf(station({ cap: 1024 })).you, /try it once/); assert.equal(G.gradeOf(station({ cap: 1024, tested: true })).you, '');
  const s = { out_w: 1800, cells: 'LFP', cycles: 3000, surge_w: 3600, solar_w: 600 };
  assert.deepEqual(at(G.gradeOf(station({ cap: 1024, spec: s }))), [4, 'lfp', 'sun']); assert.equal(G.gradeOf(station({ cap: 1024, spec: s })).next.unknown, true);      // the sun rung cannot be checked yet, and says so
  assert.deepEqual(at(G.gradeOf(station({ cap: 1024, spec: { ...s, cells: 'Li-ion' } }))), [3, 'stated', 'lfp']);
  const small = G.gradeOf(station({ cap: 1024, spec: s }), { needW: 2000 });
  assert.deepEqual(at(small), [3, 'stated', 'lfp']); assert.deepEqual(small.next.fails, ['steady output above your biggest kept-on device (2000 W)']);      // the household's own device, never a fixed figure
  assert.deepEqual(at(G.gradeOf(torch({ kind: 'lantern', spec: { lumens: 600, low_h: 320, crank: true, usb_out: true } }))), [5, 'refills', null]);
  assert.deepEqual(at(G.gradeOf(torch({ kind: 'lantern', spec: { lumens: 600, runtime: 3 } }))), [3, 'stated', 'lasts']);
  // water: a filter alone stops two of three; with chlorine dioxide kept beside it, all three
  const filter = treat({ kind: 'filter' }), clo2 = treat({ id: 'c', kind: 'tablets', chem: 'clo2' }), cl = treat({ id: 'd', kind: 'tablets', chem: 'chlorine' });
  assert.deepEqual(at(G.gradeOf(treat({}))), [0, null, 'two']); assert.deepEqual(at(G.gradeOf(filter, { items: [filter, cl] })), [2, 'two', 'three']);
  assert.deepEqual(at(G.gradeOf(filter, { items: [filter, clo2] })), [3, 'three', 'onestep']); assert.deepEqual(at(G.gradeOf(filter, { items: [filter, { ...clo2, location: 'Car' }] })), [2, 'two', 'three']);
  assert.deepEqual(at(G.gradeOf(clo2, { items: [filter, clo2] })), [3, 'three', 'onestep']); assert.deepEqual(G.gradeOf(cl, { items: [filter, cl] }).next.fails, ['chlorine dioxide, and a filter kept with it']);
  assert.deepEqual(at(G.gradeOf(treat({ kind: 'uv' }))), [3, 'three', 'onestep']); assert.deepEqual(at(G.gradeOf(treat({ kind: 'purifier' }))), [3, 'three', 'onestep']);
  assert.deepEqual(at(G.gradeOf(treat({ kind: 'purifier', proof: 'maker' }))), [4, 'onestep', 'keeps']);
  assert.deepEqual(at(G.gradeOf(treat({ kind: 'purifier', spec: { std: 'NSF P231', backflush: true, eol: true, barrier: true } }))), [5, 'keeps', null]);
});

test('what is carried stands on the better of what its owner said and what its facts show', () => {
  const b = bank({ spec: { pd_w: 30, two_out: true } });
  assert.deepEqual([G.carried('power', b).rung.id, G.carried('power', b).by], ['fast', 'facts']);
  assert.deepEqual([G.carried('power', { ...b, rung: 'sealed' }).rung.id, G.carried('power', { ...b, rung: 'sealed' }).by], ['sealed', 'said']);      // its owner ran it down themselves
  assert.deepEqual([G.carried('power', { ...b, rung: 'wh' }).rung.id, G.carried('power', { ...b, rung: 'wh' }).by], ['fast', 'facts']);
  const plain = bank({ cap: 63, basis: 'x (estimate)' });
  assert.deepEqual([G.carried('power', plain).rung, G.carried('power', plain).by], [null, '']);      // Essential by facts is what an ungraded piece reads as: the page still asks
  assert.deepEqual(G.carried('light', b), { rung: null, by: '' });      // a bank's facts say nothing on the light's ladder
});

test('enough for you: the household\'s own days, and nothing when its figure is not known', () => {
  assert.deepEqual(G.fitOf(bank({ qty: 2 }), { whDay: 28 }), { have: 126, unit: 'Wh', perDay: 28, days: 4.5 });      // 74 Wh stored gives 63
  assert.deepEqual(G.fitOf(station({ cap: 1000 }), { whDay: 500 }), { have: 1000, unit: 'Wh', perDay: 500, days: 2 });
  assert.deepEqual(G.fitOf(treat({ kind: 'filter', cap: 1000 }), { drinkDay: 8 }), { have: 1000, unit: 'L', perDay: 8, days: 125 });
  assert.equal(G.fitOf(bank(), {}), null); assert.equal(G.fitOf(torch(), { whDay: 28 }), null); assert.equal(G.fitOf(bank({ qty: 0 }), { whDay: 28 }), null); assert.equal(G.fitOf(station(), { whDay: 28 }), null);
});

test('the pick mark: Pro or Grail by facts, two independent voices, checked within a year; the list here is empty', () => {
  assert.deepEqual(PK.PICKS, []);
  const it = bank({ brand: 'Voltar', model: 'Slim 20', spec: { pd_w: 30, two_out: true } }), g = G.gradeOf(it);
  const entry = { brand: 'voltar', model: 'slim-20', at: '2026-06-01', sources: [['Tester One', 'https://one.example/a'], ['Tester Two', 'https://two.example/b']] };
  assert.equal(PK.pickOf(it, g, '2026-12-02', [entry]), entry); assert.equal(PK.pickOf(it, g, '2026-12-02'), null);
  assert.equal(PK.pickOf(it, G.gradeOf(bank({ brand: 'Voltar', model: 'Slim 20' })), '2026-12-02', [entry]), null);                                   // loved, but below Pro
  assert.equal(PK.pickOf(it, g, '2026-12-02', [{ ...entry, sources: [['Tester One', 'https://one.example/a'], ['Tester One', 'https://one.example/b']] }]), null);   // one voice twice
  assert.equal(PK.pickOf(it, g, '2027-07-01', [entry]), null); assert.equal(PK.pickOf({ ...it, model: '' }, g, '2026-12-02', [entry]), null);          // out of date; not named exactly
});

test('a stove: only a gas stove has a ladder, and it ends at certified with a cut-off', () => {
  const stove = o => ({ id: 'v', area: 'fuel', type: 'stove', kind: 'cassette', qty: 1, ...o });
  assert.deepEqual(G.ladderFor(stove()), { where: 'home', id: 'stove' }); assert.equal(G.ladderFor(stove({ kind: 'charcoal' })), null); assert.equal(G.gradeOf(stove({ kind: 'wood' })), null);
  const plain = G.gradeOf(stove());
  assert.deepEqual(at(plain), [2, 'gas', 'safe']); assert.deepEqual(plain.next.miss, ['a certification mark', 'a cut-off for an overheated can', 'its burn rate']); assert.match(plain.you, /cook on it once/);
  assert.match(G.gradeOf(stove({ tested: true })).you, /pans are within the size/);
  const safe = G.gradeOf(stove({ spec: { cert: 'CSA', cutoff: true, burn: 160 } }));
  assert.deepEqual(at(safe), [3, 'safe', null]); assert.match(safe.you, /carbon monoxide alarm/);
  assert.deepEqual(at(G.gradeOf(stove({ spec: { cert: 'CSA', burn: 160 } }))), [2, 'gas', 'safe']);
});

test('kit that fills a slot is graded by its facts too: a watch, eyewear, a radio', () => {
  const kit = (kind, o) => ({ id: 'k', area: 'kit', type: 'tools', kind, qty: 1, ...o });
  assert.deepEqual(G.ladderFor(kit('watch')), { where: 'lo', id: 'watch' }); assert.deepEqual(G.ladderFor(kit('eyewear')), { where: 'lo', id: 'eyes' });
  assert.deepEqual(G.ladderFor(kit('walkie')), { where: 'lo', id: 'radio' }); assert.equal(G.ladderFor(kit('tape')), null);
  // a watch: its water rating, then sensors and a battery that lasts, then a call for help by satellite
  assert.deepEqual(at(G.gradeOf(kit('watch'))), [2, 'any', 'tough']);
  assert.deepEqual(at(G.gradeOf(kit('watch', { spec: { wr: 50 } }))), [2, 'any', 'tough']); assert.deepEqual(G.gradeOf(kit('watch', { spec: { wr: 50 } })).next.fails, ['water resistance of 100 m (10 bar) or more']);
  assert.deepEqual(at(G.gradeOf(kit('watch', { spec: { wr: 200 } }))), [3, 'tough', 'sensor']);
  // the battery line is a figure: a week or more, or solar. A watch that needs a charger every other day stays at Rated, whatever else it has
  const short = G.gradeOf(kit('watch', { spec: { wr: 100, gps: true, batt_d: 1.8, sat: true } }));
  assert.deepEqual(at(short), [3, 'tough', 'sensor']); assert.deepEqual(short.next.fails, ['a battery of 7 days or more, or solar charging']); assert.equal(G.WATCH_DAYS, 7);
  assert.deepEqual(G.gradeOf(kit('watch', { spec: { wr: 100, gps: true } })).next.miss, ['a battery of 7 days or more, or solar charging']); assert.equal(G.gradeOf(kit('watch', { spec: { wr: 100, gps: true } })).next.unknown, true);
  assert.deepEqual(at(G.gradeOf(kit('watch', { spec: { wr: 100, gps: true, solar: true } }))), [4, 'sensor', 'sat']);
  const sw = G.gradeOf(kit('watch', { spec: { wr: 100, abc: true, batt_d: 28, sat: true } }));
  assert.deepEqual(at(sw), [5, 'sat', null]); assert.match(sw.you, /plan is paid up/);
  assert.deepEqual(at(G.gradeOf(kit('watch', { spec: { sat: true } }))), [2, 'any', 'tough']);      // a rung is held only with those below it
  // eyewear: the impact rating, then sealing and lenses, then the military rating
  assert.deepEqual(at(G.gradeOf(kit('eyewear', { spec: { z87: 'Z87+' } }))), [3, 'z87', 'sealed']); assert.deepEqual(at(G.gradeOf(kit('eyewear', { spec: { milspec: 'APEL' } }))), [3, 'z87', 'sealed']);      // the military test is the harder one
  assert.deepEqual(at(G.gradeOf(kit('eyewear', { spec: { z87: 'Z87+', seal: true, antifog: true, lenses: true, milspec: 'APEL' } }))), [5, 'ballistic', null]);
  assert.deepEqual(G.gradeOf(kit('eyewear', { spec: { z87: 'Z87+', seal: true } })).next.miss, ['anti-fog lenses', 'clear and dark lenses']);
  // a radio's rungs are kinds of radio: a satellite messenger is not asked for a licence-free band, and nothing waits for a licence
  assert.deepEqual(at(G.gradeOf(kit('walkie'))), [2, 'fm', 'pair']);      // a walkie-talkie is not licence-free until a page says so
  assert.deepEqual([G.ladderFor(kit('radio')), at(G.gradeOf(kit('radio')))], [{ where: 'home', id: 'receiver' }, [2, 'any', 'two']]);      // a radio nothing says can talk is a receiver
  assert.deepEqual(at(G.gradeOf(kit('walkie', { spec: { licfree: true } }))), [3, 'pair', 'ham']);
  assert.deepEqual(at(G.gradeOf(kit('walkie', { spec: { ham: true } }))), [4, 'ham', 'sat']); assert.match(G.gradeOf(kit('walkie', { spec: { ham: true } })).you, /licence, before you transmit/);
  assert.deepEqual(at(G.gradeOf(kit('radio', { spec: { sat: true } }))), [5, 'sat', null]);
  assert.deepEqual([G.carried('radio', kit('radio', { spec: { sat: true } })).rung.id, G.carried('radio', kit('radio', { spec: { sat: true } })).by], ['sat', 'facts']);
});

test('round four: the pieces kept at home that had no rules are graded by what a page states', () => {
  const kit = (kind, spec, o) => ({ id: 'k', area: 'kit', type: 'tools', kind, qty: 1, ...(spec ? { spec } : {}), ...o });
  const g = (kind, spec, o) => G.gradeOf(kit(kind, spec, o)), T = (kind, spec, o) => at(g(kind, spec, o));
  // a fire extinguisher: ABC powder from a named lab at the home minimum, then one that is refilled and hangs on a bracket
  assert.deepEqual(T('extinguisher'), [2, 'any', 'abc']);
  assert.deepEqual(T('extinguisher', { fclass: 'ABC', fcert: 'UL', frating: '2-A:10-B:C' }), [3, 'abc', 'metal']);
  assert.deepEqual(T('extinguisher', { fcert: 'EN 3', frating: '13A 89B' }), [3, 'abc', 'metal']);            // the European scale; a rating with A and B on it is an ABC unit
  assert.deepEqual(g('extinguisher', { fclass: 'ABC', fcert: 'UL', frating: '1-A:10-B:C' }).next.fails, ['about 2 kg of powder or more: rated 2-A:10-B:C or 13A']);
  assert.deepEqual(g('extinguisher', { fclass: 'ABC', fcert: 'EN 3', frating: '8A 34B' }).next.fails, ['about 2 kg of powder or more: rated 2-A:10-B:C or 13A']);
  assert.deepEqual(T('extinguisher', { fclass: 'ABC', fcert: 'MS 1539', agent: 2 }), [3, 'abc', 'metal']); assert.deepEqual(g('extinguisher', { fclass: 'BC', fcert: 'UL', agent: 2 }).next.fails, ['a mark for A, B and C fires']);
  assert.deepEqual(T('extinguisher', { fclass: 'ABC', fcert: 'UL', frating: '3-A:40-B:C', refill: true, mvalve: true, bracket: true }), [4, 'metal', null]);
  assert.deepEqual([G.fireOK('2-A:10-B:C'), G.fireOK('1-A:10-B:C'), G.fireOK('2A 10B'), G.fireOK('13A 70B'), G.fireOK('5A 34B'), G.fireOK('4-A:60-B:C'), G.fireOK(''), G.FIRE_KG], [true, false, true, true, false, true, null, 1.8]);
  assert.match(g('extinguisher').L.note, /lithium/); assert.match(g('extinguisher', { fclass: 'ABC', fcert: 'UL', frating: '3-A:40-B:C', refill: true, mvalve: true, bracket: true }).you, /gauge is in the green, and it hangs on your way out/);
  // every rung of these ladders says one thing only the household can check
  for (const [k, spec, o] of [['extinguisher', { fclass: 'ABC', fcert: 'UL', frating: '2-A:10-B:C' }], ['alarm', { sstd: 'UL 217', sealed10: true, s8: true }, { det: 'smoke' }], ['radio', { aa: true, crank: true, ant: true }], ['tarp', { hh: 5000, ties: 16, seams: true }],
    ['net', { treated: true, whopq: true }], ['fan', { fan_h: 12 }], ['trolley', { load: 150 }], ['trolley', { load: 150, wheel: 25, folds: true }], ['drybag', { zipseal: true, submersible: true }], ['drybag', { rolltop: true, welded: true }]]) assert.equal(g(k, spec, o).you.length > 10, true, k);
  assert.deepEqual([g('drybag', { zipseal: true, submersible: true }).you, g('drybag', { rolltop: true, welded: true }).you], ['that its zip is pulled fully shut', 'that you roll it three times']);
  // an alarm is graded by what it detects, once that is said
  assert.equal(G.ladderFor(kit('alarm')), null); assert.deepEqual(G.ladderFor(kit('alarm', null, { det: 'co' })), { where: 'home', id: 'coalarm' }); assert.deepEqual(G.ladderFor(kit('alarm', null, { det: 'both' })), { where: 'home', id: 'smoke' });
  const sm = o => ({ det: 'smoke', ...o });
  assert.deepEqual(T('alarm', null, sm()), [2, 'any', 'listed']);
  assert.deepEqual(T('alarm', { sstd: 'UL 217', sealed10: true }, sm()), [3, 'listed', 'newer']); assert.deepEqual(T('alarm', { sstd: 'EN 14604', hardwired: true, sensor: 'photoelectric' }, sm()), [3, 'listed', 'newer']);
  assert.deepEqual(T('alarm', { sstd: 'UL 217', sealed10: true, sensor: 'dual' }, sm()), [4, 'newer', 'linked']); assert.deepEqual(T('alarm', { sstd: 'UL 217', hardwired: true, s8: true, linked: true }, sm()), [5, 'linked', null]);
  assert.deepEqual(g('alarm', { sstd: 'UL 217' }, sm()).next.miss, ['a battery sealed for 10 years, or mains with a backup']);
  // one that detects both must pass both sets
  const both = { det: 'both' }, full = { sstd: 'UL 217', sealed10: true, costd: 'UL 2034', coeol: true };
  assert.deepEqual(g('alarm', { sstd: 'UL 217', sealed10: true }, both).next.miss, ['its carbon monoxide standard: UL 2034 or EN 50291', 'an end-of-life signal']);
  assert.deepEqual(T('alarm', full, both), [3, 'listed', 'newer']); assert.deepEqual(g('alarm', { ...full, s8: true }, both).next.miss, ['a display of the carbon monoxide level']);
  assert.deepEqual(T('alarm', { ...full, s8: true, codisp: true, linked: true }, both), [5, 'linked', null]);
  // a carbon monoxide alarm: its standard, an end-of-life signal and a battery; then a display with a peak memory
  const co = { det: 'co' };
  assert.deepEqual(T('alarm', null, co), [2, 'any', 'listed']); assert.match(g('alarm', null, co).you, /maker’s name/); assert.match(g('alarm', null, co).L.note, /silent at low levels/);
  assert.deepEqual(T('alarm', { costd: 'EN 50291', coeol: true, cobatt: true }, co), [3, 'listed', 'display']);
  assert.deepEqual(T('alarm', { costd: 'UL 2034', coeol: true, cobatt: true, codisp: true, copeak: true }, co), [4, 'display', null]);
  // a radio that only receives: ways to power it, then a phone socket, then stations beyond the country
  assert.deepEqual(T('radio', { aa: true, crank: true, ant: true }), [3, 'two', 'three']); assert.deepEqual(g('radio', { aa: true, ant: true }).next.miss, ['two ways to power it']);
  assert.deepEqual(T('radio', { rech: true, crank: true, solar: true, ant: true, usb_out: true }), [4, 'three', 'beyond']);
  assert.deepEqual(T('radio', { rech: true, crank: true, solar: true, ant: true, usb_out: true, sw: true }), [5, 'beyond', null]);
  assert.deepEqual(G.ladderFor(kit('radio', { sw: true, ham: true })), { where: 'lo', id: 'radio' });      // one that talks is graded on the contact ladder
  // a tarp: fabric or a water column, with bands or tie points; then sealed seams and a deeper column
  assert.deepEqual(T('tarp', { gsm: 190, bands: true }), [3, 'built', 'sealed']); assert.deepEqual(T('tarp', { hh: 2000, ties: 16 }), [3, 'built', 'sealed']);
  assert.deepEqual(g('tarp', { hh: 1500, ties: 6 }).next.fails, ['170 g/m² or more, or a water column of 2,000 mm or more', 'reinforced bands, or 8 tie points or more']);
  assert.deepEqual(T('tarp', { hh: 5000, ties: 16, seams: true }), [4, 'sealed', null]); assert.deepEqual(g('tarp', { hh: 2000, ties: 16, seams: true }).next.fails, ['a water column of 3,000 mm or more']);
  assert.deepEqual([G.TARP_GSM, G.TARP_MM, G.TARP_TIES, G.TARP_PRO_MM, G.NET_MESH, G.FAN_HOURS, G.WHEEL_CM], [170, 2000, 8, 3000, 156, 8, 20]);
  // a sleeping bag: a tested comfort figure, and the ladder ends there
  assert.deepEqual(T('blanket'), [2, 'any', 'rated']); assert.deepEqual(T('blanket', { bagstd: true, comfort: 0 }), [3, 'rated', null]); assert.match(g('blanket', { bagstd: true, comfort: 5 }).you, /coldest night.*mat under it/);
  // a mosquito net: a fine mesh or a treatment, then a treated net on the WHO list
  assert.deepEqual(T('net', { mesh: 156 }), [3, 'mesh', 'treated']); assert.deepEqual(g('net', { mesh: 100 }).next.fails, ['a mesh of 156 holes per square inch or finer, or a treated net']);
  assert.deepEqual(T('net', { mesh: 97, treated: true }), [3, 'mesh', 'treated']); assert.deepEqual(T('net', { treated: true, whopq: true }), [4, 'treated', null]); assert.match(g('net').L.note, /Dengue/);
  // a fan: a night on one charge, then power that swaps. Power that swaps passes the night: there is always another bank
  assert.deepEqual(T('fan', { fan_h: 12 }), [3, 'night', 'swap']); assert.deepEqual(g('fan', { fan_h: 4 }).next.fails, ['8 hours or more on its lowest speed']);
  assert.deepEqual(T('fan', { usbpow: true }), [4, 'swap', null]); assert.deepEqual(T('fan', { fan_h: 5, aa: true }), [4, 'swap', null]); assert.match(g('fan').L.note, /35 °C/);
  // a trolley: a stated load, wheels for rough ground and a fold, then stairs. One that climbs stairs has the wheels
  assert.deepEqual(T('trolley', { load: 150 }), [3, 'load', 'rough']); assert.deepEqual(g('trolley', { load: 150, wheel: 13, folds: true }).next.fails, ['wheels of 20 cm or more, or six wheels']);
  assert.deepEqual(T('trolley', { load: 150, wheel: 25, folds: true }), [4, 'rough', 'stairs']); assert.deepEqual(T('trolley', { load: 120, stairs: true, folds: true }), [5, 'stairs', null]);
  assert.deepEqual(G.fitOf(kit('trolley', { load: 150 }), { heavyKg: 20 }), { have: 150, unit: 'kg', heavy: 20 }); assert.equal(G.fitOf(kit('trolley', { load: 150 }), {}), null); assert.equal(G.fitOf(kit('trolley'), { heavyKg: 20 }), null);
  // a dry bag: a closure with welded seams, then one that stays dry under water
  assert.deepEqual(T('drybag', { rolltop: true, welded: true }), [3, 'rolltop', 'submersible']); assert.deepEqual(g('drybag', { rolltop: true }).next.miss, ['welded seams']);
  assert.deepEqual(T('drybag', { zipseal: true, submersible: true }), [4, 'submersible', null]); assert.deepEqual(T('drybag', { rolltop: true, welded: true, ip: 'IPX7' }), [4, 'submersible', null]);
  assert.deepEqual(g('drybag', { rolltop: true, welded: true, ip: 'IPX6' }).next.fails, ['a maker’s word that it can be submerged, or IPX7 or IPX8']);
  assert.equal(G.ladderFor(kit('tape')), null); assert.equal(G.ladderFor(kit('whistle')), null);
});

test('round four: a mask is graded by what is printed on it, and a hood with a half mask is the top rung', () => {
  const m = (spec, o) => ({ id: 'm', area: 'kit', type: 'aid', kind: 'masks', qty: 1, ...(spec ? { spec } : {}), ...o });
  assert.deepEqual(G.ladderFor(m()), { where: 'lo', id: 'mask' });
  assert.deepEqual(at(G.gradeOf(m())), [2, 'n95', 'straps']); assert.deepEqual(G.gradeOf(m()).next.miss, ['a NIOSH approval number (TC-84A)', 'two head straps, not ear loops']);
  assert.deepEqual(at(G.gradeOf(m({ mclass: 'KN95' }))), [2, 'n95', 'straps']);                    // a mark alone is Essential
  assert.deepEqual(at(G.gradeOf(m({ niosh: 'TC-84A-1234', mclass: 'N95' }))), [2, 'n95', 'straps']);   // an approval number and no word of straps: ear loops are a sign of a fake
  assert.deepEqual(at(G.gradeOf(m({ niosh: 'TC-84A-1234', mclass: 'N95', straps: true }))), [3, 'straps', 'hood']);
  assert.deepEqual(at(G.gradeOf(m({ hoodstd: 'EN 403' }))), [4, 'hood', 'reusable']);                // a hood is not asked for straps or for NIOSH
  assert.deepEqual(at(G.gradeOf(m({ niosh: 'TC-84A-9876', mclass: 'P100', halfmask: true }))), [3, 'straps', 'hood']);   // a half mask alone is a Rated respirator
  // the slot sees the pair: with a hood carried, the half mask stands on the top rung
  const hood = { id: 'h', rung: 'hood' }, half = { id: 'r', rung: 'straps', spec: { niosh: 'TC-84A-9876', halfmask: true } }, n95 = { id: 'n', rung: 'straps', spec: { niosh: 'TC-84A-1234', straps: true } };
  assert.deepEqual(G.together('mask', [hood, half]).map(p => p.rung), ['hood', 'reusable']); assert.deepEqual(G.together('mask', [half, hood]).map(p => p.rung), ['reusable', 'hood']);
  assert.deepEqual(G.together('mask', [half]).map(p => p.rung), ['straps']); assert.deepEqual(G.together('mask', [n95, half]).map(p => p.rung), ['straps', 'straps']);   // no hood, no pair
  assert.deepEqual(G.together('mask', [hood, n95]).map(p => p.rung), ['hood', 'straps']); assert.deepEqual(G.together('light', [hood, half]).map(p => p.rung), ['hood', 'straps']);
  assert.deepEqual(G.together('mask', null), []);
  const lone = { id: 'x', rung: 'hood', spec: { niosh: 'TC-84A-9876', halfmask: true } };      // a half mask its owner called a hood is not its own hood
  assert.deepEqual(G.together('mask', [lone, n95]).map(p => p.rung), ['hood', 'straps']); assert.deepEqual(G.together('mask', [lone, hood]).map(p => p.rung), ['reusable', 'hood']);
});
