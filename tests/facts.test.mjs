import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/facts.js';

const kit = (kind, o = {}) => ({ area: 'kit', type: 'x', kind, qty: 1, ...o });
const light = (kind, o = {}) => ({ area: 'power', type: 'light', kind, qty: 1, ...o });

test('every fact answers one of the four questions, and every kind asks only for facts that exist', () => {
  for (const [k, f] of Object.entries(F.FACTS)) { assert.ok(['is', 'needs', 'gives', 'wears'].includes(f.q), k); assert.ok(['num', 'pick', 'multi', 'flag'].includes(f.type), k); assert.ok(f.label, k); if (f.type === 'pick' || f.type === 'multi') assert.ok(f.opts.length > 1, k); }
  for (const kind of ['jerry', 'pot', 'batteries', 'cellcharger', 'solar', 'cables', 'radio', 'firstaid', 'fan', 'backpack', 'extinguisher', 'satnet']) for (const k of F.fieldsOf(kit(kind)).main) assert.ok(F.FACTS[k], `${kind}: ${k}`);
  assert.deepEqual(F.fieldsOf(kit('lighter')), { main: [], more: ['g'] });      // a kind with nothing to ask still has a weight
  assert.deepEqual(F.fieldsOf({ area: 'food' }), { main: [], more: [] });        // and what is not gear has none
  // only what a rule uses today is asked for; the rest of a kind's facts are offered
  assert.deepEqual(F.fieldsOf(light('torch')), { main: ['cell', 'cell_n'], more: ['lumens', 'low_h', 'use_h', 'g'] });
  // once it says it runs on cells it can swap, the hours that turn spare cells into days are asked too
  assert.deepEqual(F.fieldsOf(light('torch', { spec: { cell: 'aa' } })), { main: ['cell', 'cell_n', 'low_h', 'use_h'], more: ['lumens', 'g'] });
  assert.deepEqual(F.fieldsOf(kit('solar')), { main: ['plug_out'], more: ['watts', 'g'] });
  assert.deepEqual(F.fieldsOf(kit('cellcharger')), { main: ['charges', 'plug'], more: ['g'] });
  assert.deepEqual(F.fieldsOf({ area: 'fuel', type: 'stove' }), { main: [], more: ['pot_cm', 'burn', 'g'] });
  assert.deepEqual(F.fieldsOf({ area: 'power', type: 'powerbank' }), { main: [], more: ['plug', 'g'] });
  assert.deepEqual(F.missing({ area: 'power', type: 'powerbank' }), []);
  assert.deepEqual(F.missing(kit('batteries')), ['ctype']);      // not rechargeable is an answer, so the tick is never missing
});

test('a device on a built-in battery is asked how it charges, not how many cells; one on the mains is asked neither', () => {
  assert.deepEqual(F.fieldsOf(kit('radio')).main, ['cell', 'cell_n']);
  assert.deepEqual(F.fieldsOf(kit('radio', { spec: { cell: 'builtin' } })), { main: ['cell', 'plug'], more: ['play_h', 'use_h', 'g'] });
  assert.deepEqual(F.fieldsOf(kit('fan', { spec: { cell: 'mains' } })), { main: ['cell'], more: ['fan_h', 'use_h', 'draw_w', 'g'] });
  assert.deepEqual(F.missing(kit('radio', { spec: { cell: 'aa' } })), ['cell_n', 'play_h', 'use_h']);
  assert.deepEqual(F.missing(kit('radio', { spec: { cell: 'aa', cell_n: 3, play_h: 40, use_h: 4 } })), []);
  assert.deepEqual(F.missing(kit('walkie', { spec: { cell: 'aa', cell_n: 3 } })), []);      // a handset is not asked for hours: it does not burn cells by the hour
});

test('a fact is set, read and cleared; litres each lives in the item’s own field', () => {
  let it = kit('radio');
  it = { ...it, ...F.patchFor(it, 'cell', 'aa') }; it = { ...it, ...F.patchFor(it, 'cell_n', '3.2') };
  assert.deepEqual(it.spec, { cell: 'aa', cell_n: 3 }); assert.equal(F.valueOf(it, 'cell_n'), 3); assert.equal(F.say(it, 'cell'), '3 × AA'); assert.equal(F.line(it), '3 × AA');
  it = { ...it, ...F.patchFor(it, 'cell_n', '') }; assert.deepEqual(it.spec, { cell: 'aa' }); assert.equal(F.say(it, 'cell'), 'takes AA');
  assert.deepEqual(F.patchFor(it, 'cell', 'plutonium'), { spec: {} });           // an answer the fact cannot hold clears it
  assert.deepEqual(F.patchFor(kit('jerry'), 'holds', '10'), { holdsL: 10 }); assert.deepEqual(F.patchFor(kit('jerry'), 'holds', '0'), { holdsL: null });
  assert.equal(F.say(kit('jerry', { holdsL: 10 }), 'holds'), '10 L each');
  assert.deepEqual(F.patchFor(kit('cellcharger'), 'charges', ['aa', 'aaa', 'aa', 'zz']), { spec: { charges: ['aa', 'aaa'] } });
  assert.equal(F.line(kit('cellcharger', { spec: { charges: ['aa', 'aaa'], plug: 'usbc' } })), 'charges AA, AAA · charges by USB-C');
  assert.equal(F.line(kit('cables', { spec: { end_a: 'usbc', end_b: 'lightning', watts: 27 } })), 'USB-C to Lightning · 27 W');
  assert.equal(F.line(kit('backpack', { spec: { vol: 50, load: 18, g: 2000 } })), '50 L · carries 18 kg · 2 kg');
  assert.equal(F.line(light('headlamp', { spec: { cell: 'builtin', plug: 'usbc', lumens: 350 } })), 'built-in battery · charges by USB-C · 350 lm');
});

test('facts are read from a row’s own words, and only what its kind is asked for', () => {
  assert.deepEqual(F.readText(kit('walkie'), 'NiMH pack included, also runs on 3× AA; USB charging').spec, { cell: 'aa', cell_n: 3 });
  assert.deepEqual(F.readText(kit('batteries'), 'Rechargeable AAA, 930 mAh minimum').spec, { ctype: 'aaa', recharge: true });
  assert.deepEqual(F.readText(kit('satmsg'), '1,800 mAh Li-ion; IP67; 125 g; USB-C').spec, { cell: 'builtin', plug: 'usbc', g: 125 });
  assert.deepEqual(F.readText(kit('solar'), '160 W STC; XT60i output; IP68; 3.8 kg; folded').spec, { watts: 160, g: 3800 });
  assert.deepEqual(F.readText(kit('backpack'), 'Suspended mesh back; 50 L (S/M) or 53 L; about 2.0 kg; carries 11–18 kg').spec, { vol: 50 });
  assert.deepEqual(F.readText({ area: 'fuel', type: 'stove' }, 'uses about 169 g of gas per hour; holds up to 10 kg').spec, {});      // neither is a weight
  assert.deepEqual(F.readText(kit('lighter'), 'takes 2 x AA').spec, {});                                                              // a lighter is not asked what it runs on
  assert.deepEqual(F.readText(kit('thermometer'), 'one CR2032').spec, { cell: 'coin' });
  assert.deepEqual(F.readText(kit('radio'), '3 x AA').said, ['3 × AA']);
});

test('spare cells are matched to the devices that take them', () => {
  const items = [
    kit('radio', { spec: { cell: 'aa', cell_n: 3 } }), kit('walkie', { qty: 2, spec: { cell: 'aa', cell_n: 3 } }), light('headlamp', { spec: { cell: 'aaa', cell_n: 3 } }),
    kit('thermometer', { spec: { cell: 'coin', cell_n: 1 } }), light('torch'), light('lantern', { spec: { cell: 'builtin' } }),
    kit('batteries', { qty: 12, spec: { ctype: 'aa', recharge: true } }), kit('batteries', { qty: 2, spec: { ctype: 'aaa' } }), kit('batteries', { qty: 4, spec: { ctype: 'd' } }), kit('batteries', { qty: 6 }),
    kit('cellcharger', { spec: { charges: ['aa', 'aaa'] } }), kit('pot'),
  ];
  const m = F.cellsMatch(items), row = id => m.rows.find(r => r.id === id);
  assert.deepEqual(m.rows.map(r => r.id), ['coin', 'aaa', 'aa', 'd']);           // none held first, then short, then covered, then cells nothing takes
  assert.deepEqual(row('aa'), { id: 'aa', label: 'AA', devices: 2, need: 9, open: 0, have: 12, sets: 12 / 9, refill: true, burn: null, days: null, hours: 1, state: 'ok' });      // the radio has not said its hours, so no days are worked out
  assert.equal(row('aaa').state, 'short'); assert.equal(row('aaa').need, 3); assert.equal(row('aaa').have, 2); assert.equal(row('aaa').refill, false);      // the charger takes AAA, but these are not rechargeable
  assert.equal(row('coin').state, 'none'); assert.equal(row('d').state, 'spare');
  assert.equal(m.unsaid, 1); assert.equal(m.loose, 1);                            // the torch has not said what it runs on; six cells have no type
  // a device that has not said how many cells: the need is not known, and the row does not guess
  const open = F.cellsMatch([kit('radio', { spec: { cell: 'aa' } }), kit('batteries', { qty: 4, spec: { ctype: 'aa' } })]).rows[0];
  assert.equal(open.need, null); assert.equal(open.sets, null); assert.equal(open.open, 1); assert.equal(open.state, 'ok');
  assert.deepEqual(F.cellsMatch([]), { rows: [], unsaid: 0, loose: 0 });
  assert.equal(F.cellsMatch([{ ...kit('radio', { spec: { cell: 'aa', cell_n: 3 } }), deleted: true }]).rows.length, 0);
});

test('spare cells as days: cells × hours a day ÷ hours a set lasts, over every device that takes the cell', () => {
  const radio = kit('radio', { spec: { cell: 'aa', cell_n: 3, play_h: 40, use_h: 4 } }), lamp = light('lantern', { qty: 2, spec: { cell: 'aa', cell_n: 4, low_h: 100, use_h: 5 } });
  const spare = kit('batteries', { qty: 14, spec: { ctype: 'aa' } }), handset = kit('walkie', { spec: { cell: 'aa', cell_n: 3 } });
  const r = F.cellsMatch([radio, lamp, spare, handset]).rows[0];
  // radio 3 × 4 ÷ 40 = 0.3 a day; two lanterns 4 × 2 × 5 ÷ 100 = 0.4 a day; the handset burns none by the hour
  assert.ok(Math.abs(r.burn - 0.7) < 1e-9); assert.ok(Math.abs(r.days - 20) < 1e-9); assert.equal(r.hours, 0); assert.equal(r.need, 3 + 8 + 3);
  // one device without its hours, and the days are not guessed
  const open = F.cellsMatch([radio, light('lantern', { spec: { cell: 'aa', cell_n: 4, low_h: 100 } }), spare]).rows[0];
  assert.equal(open.days, null); assert.equal(open.burn, null); assert.equal(open.hours, 1);
  // nothing burns by the hour: no days, and none are missing
  const still = F.cellsMatch([handset, spare]).rows[0]; assert.equal(still.days, null); assert.equal(still.hours, 0);
  assert.equal(F.runKey(light('torch')), 'low_h'); assert.equal(F.runKey(kit('radio')), 'play_h'); assert.equal(F.runKey(kit('fan')), 'fan_h'); assert.equal(F.runKey(kit('walkie')), '');
});

test('each device is traced back to what feeds it with the grid off', () => {
  const bank = { area: 'power', type: 'powerbank', qty: 1, name: 'Power bank' }, station = { area: 'power', type: 'station', qty: 1, name: 'Power station' };
  const lamp = { id: 'L', ...light('headlamp', { name: 'Headlamp', spec: { cell: 'builtin', plug: 'usbc' } }) }, radio = { id: 'R', ...kit('radio', { name: 'Radio', spec: { cell: 'aa', cell_n: 3 } }) };
  const st = (items, ctx) => Object.fromEntries(F.powerTrace(items, ctx).devices.map(d => [d.id, d.state])), one = (items, ctx) => F.powerTrace(items, ctx).devices[0];
  // a built-in battery: dead with nothing to charge it from, stored with a power bank, renewed once a panel can refill
  assert.deepEqual(one([lamp]), { id: 'L', name: 'Headlamp', state: 'dead', how: '', fix: 'a power bank' });
  assert.deepEqual(one([lamp, bank]), { id: 'L', name: 'Headlamp', state: 'store', how: 'charged from stored power', fix: 'a solar panel with a USB plug, or a car charger' });
  assert.deepEqual(one([lamp, bank, kit('solar', { spec: { plug_out: 'usbc' } })]), { id: 'L', name: 'Headlamp', state: 'renew', how: 'charged from stored power, refilled by the sun', fix: '' });
  assert.equal(one([lamp, bank, kit('solar')]).fix, 'say what plug your solar panel has');                                  // a panel that has not said its plug renews nothing yet
  assert.equal(one([lamp, bank, kit('carcharger')]).state, 'store'); assert.equal(one([lamp, bank, kit('carcharger')], { vehicle: true }).how, 'charged from stored power, refilled by your vehicle');
  // a station is refilled by a panel with a plug for it, not by a USB one
  assert.equal(one([lamp, station, kit('solar', { spec: { plug_out: 'xt60' } })]).state, 'renew'); assert.equal(one([lamp, station]).state, 'store');
  assert.equal(one([lamp, station, kit('solar', { spec: { plug_out: 'usbc' } })]).state, 'renew');                         // the USB panel charges the headlamp itself
  // cells: dead with none spare, stored with spares, renewed with rechargeable spares, a charger for them, and a way to feed the charger
  assert.deepEqual(one([radio]), { id: 'R', name: 'Radio', state: 'dead', how: '', fix: 'spare AA cells' });
  assert.deepEqual(one([radio, kit('batteries', { qty: 6, spec: { ctype: 'aa' } })]), { id: 'R', name: 'Radio', state: 'store', how: '6 spare AA', fix: 'rechargeable AA cells and a charger for them' });
  const rech = kit('batteries', { qty: 6, spec: { ctype: 'aa', recharge: true } }), ch = kit('cellcharger', { spec: { charges: ['aa'], plug: 'usbc' } });
  assert.equal(one([radio, rech]).fix, 'a charger that takes AA'); assert.equal(one([radio, rech, ch]).fix, 'a power bank'); assert.equal(one([radio, rech, ch, bank]).state, 'store');
  assert.deepEqual(one([radio, rech, ch, bank, kit('solar', { spec: { plug_out: 'usba' } })]), { id: 'R', name: 'Radio', state: 'renew', how: 'rechargeable AA cells, charged from stored power, refilled by the sun', fix: '' });
  assert.equal(one([radio, rech, kit('cellcharger', { spec: { charges: ['aa'] } }), bank]).fix, 'say how your battery charger plugs in');
  // its own crank or panel renews it whatever else is held; the mains only needs a station; what has not said is not judged
  assert.equal(one([{ id: 'C', ...kit('radio', { name: 'Crank radio', spec: { cell: 'builtin', crank: true } }) }]).how, 'charged by its own crank');
  assert.equal(one([{ id: 'F', ...kit('fan', { name: 'Fan', spec: { cell: 'mains' } }) }]).fix, 'a power station: it has a wall socket'); assert.equal(one([{ id: 'F', ...kit('fan', { name: 'Fan', spec: { cell: 'mains' } }) }, station]).state, 'store');
  assert.deepEqual(one([{ id: 'T', ...light('torch', { name: 'Torch' }) }]), { id: 'T', name: 'Torch', state: 'unsaid', how: '', fix: 'say what Torch runs on' });
  assert.equal(one([{ id: 'L', ...light('headlamp', { name: 'Headlamp', spec: { cell: 'builtin' } }) }, bank]).fix, 'say how Headlamp plugs in');
  // stores, chargers, spares and pots are not devices; the first dead end leads
  const all = F.powerTrace([bank, station, rech, ch, kit('pot'), radio, lamp, { id: 'T', ...kit('thermometer', { name: 'Thermometer', spec: { cell: 'coin', cell_n: 1 } }) }]);
  assert.deepEqual(all.devices.map(d => d.id), ['R', 'L', 'T']); assert.deepEqual(all.n, { renew: 0, store: 2, dead: 1, unsaid: 0 }); assert.equal(all.next.id, 'T'); assert.equal(all.next.fix, 'spare coin cells');
  assert.deepEqual(F.powerTrace([], {}), { devices: [], n: { renew: 0, store: 0, dead: 0, unsaid: 0 }, next: null });
});
