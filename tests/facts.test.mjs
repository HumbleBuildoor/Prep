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
  assert.deepEqual(F.fieldsOf(light('torch')), { main: ['cell', 'cell_n'], more: ['lumens', 'low_h', 'g'] });
  assert.deepEqual(F.fieldsOf({ area: 'fuel', type: 'stove' }), { main: [], more: ['pot_cm', 'burn', 'g'] });
  assert.deepEqual(F.fieldsOf({ area: 'power', type: 'powerbank' }), { main: [], more: ['plug', 'g'] });
  assert.deepEqual(F.missing({ area: 'power', type: 'powerbank' }), []);
  assert.deepEqual(F.missing(kit('batteries')), ['ctype']);      // not rechargeable is an answer, so the tick is never missing
});

test('a device on a built-in battery is asked how it charges, not how many cells; one on the mains is asked neither', () => {
  assert.deepEqual(F.fieldsOf(kit('radio')).main, ['cell', 'cell_n']);
  assert.deepEqual(F.fieldsOf(kit('radio', { spec: { cell: 'builtin' } })), { main: ['cell'], more: ['plug', 'g'] });
  assert.deepEqual(F.fieldsOf(kit('fan', { spec: { cell: 'mains' } })), { main: ['cell'], more: ['fan_h', 'g'] });
  assert.deepEqual(F.missing(kit('radio', { spec: { cell: 'aa' } })), ['cell_n']);
  assert.deepEqual(F.missing(kit('radio', { spec: { cell: 'aa', cell_n: 3 } })), []);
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
  assert.deepEqual(row('aa'), { id: 'aa', label: 'AA', devices: 2, need: 9, open: 0, have: 12, sets: 12 / 9, refill: true, state: 'ok' });
  assert.equal(row('aaa').state, 'short'); assert.equal(row('aaa').need, 3); assert.equal(row('aaa').have, 2); assert.equal(row('aaa').refill, false);      // the charger takes AAA, but these are not rechargeable
  assert.equal(row('coin').state, 'none'); assert.equal(row('d').state, 'spare');
  assert.equal(m.unsaid, 1); assert.equal(m.loose, 1);                            // the torch has not said what it runs on; six cells have no type
  // a device that has not said how many cells: the need is not known, and the row does not guess
  const open = F.cellsMatch([kit('radio', { spec: { cell: 'aa' } }), kit('batteries', { qty: 4, spec: { ctype: 'aa' } })]).rows[0];
  assert.equal(open.need, null); assert.equal(open.sets, null); assert.equal(open.open, 1); assert.equal(open.state, 'ok');
  assert.deepEqual(F.cellsMatch([]), { rows: [], unsaid: 0, loose: 0 });
  assert.equal(F.cellsMatch([{ ...kit('radio', { spec: { cell: 'aa', cell_n: 3 } }), deleted: true }]).rows.length, 0);
});
