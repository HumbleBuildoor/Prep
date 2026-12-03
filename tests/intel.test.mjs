import test from 'node:test';
import assert from 'node:assert/strict';
import * as IN from '../js/intel.js';
import * as BR from '../js/brain.js';

// Every product, figure and site here is made up.
const station = { id: 's1', area: 'power', type: 'station', brand: 'Voltar', model: 'Trek 1000', name: 'Power station', cap: '', basis: '' };
const bank = { id: 'b1', area: 'power', type: 'powerbank', brand: 'Voltar', model: 'Slim 20', name: 'Power bank', cap: 63, basis: '20,000 mAh × 3.7 V × 0.85 = 63 Wh (estimate; use the Wh printed on the label if there is one)' };
const filter = { id: 'f1', area: 'water', type: 'treatment', kind: 'purifier', brand: 'Clearway', model: 'Squeeze', name: 'Water filter', cap: '' };
const lamp = { id: 'l1', area: 'power', type: 'light', brand: 'Lumo', model: '', name: 'Lumo camp lantern' };
const knife = { id: 'k1', area: 'kit', type: 'tools', brand: 'Edge', model: 'Field 4', name: 'Knife' };
const page = 'https://www.voltar.example/trek-1000/', shop = 'https://shop.example/p/trek';
const reply = { results: [{ url: page, title: 'Trek 1000' }, { url: 'https://clearway.example/squeeze', title: 'Squeeze' }], cites: [{ url: 'https://voltar.example/trek-1000', text: 'The Trek 1000 stores 1,024Wh and delivers 1800W of AC output.' }] };

test('what is asked depends on what the piece is, and where it stands is read from its own fields', () => {
  assert.deepEqual(IN.asksOf(station), ['wh', 'out_w', 'surge_w', 'cells', 'cycles', 'solar_w', 'car_in']); assert.deepEqual(IN.asksOf(bank), ['wh', 'mah', 'pd_w', 'two_out', 'ip', 'gives_pct']);
  assert.deepEqual(IN.asksOf(filter), ['kind', 'litres', 'pore', 'std', 'backflush', 'eol', 'barrier']); assert.deepEqual(IN.asksOf({ ...filter, kind: '' }).includes('tab'), true); assert.deepEqual(IN.asksOf({ ...filter, kind: 'uv' }), ['kind', 'litres']);
  assert.deepEqual(IN.asksOf(lamp), ['lumens', 'runtime', 'low_h', 'ip', 'regulated', 'dual', 'lock', 'usb_c', 'aa', 'drop_m']); assert.deepEqual(IN.asksOf({ ...lamp, kind: 'lantern' }), ['lumens', 'runtime', 'low_h', 'aa', 'crank', 'solar', 'usb_out']); assert.deepEqual(IN.asksOf(knife), []);
  // every key a piece can be asked for is known, says what to find, and can be read out of quoted words
  for (const it of [station, bank, filter, { ...filter, kind: '' }, lamp, { ...lamp, kind: 'lantern' }]) for (const k of IN.asksOf(it)) assert.ok(IN.KEYS[k] && IN.KEYS[k].say && (IN.KEYS[k].units || IN.KEYS[k].read || IN.KEYS[k].words), k);
  assert.equal(IN.gradable(bank), true); assert.equal(IN.gradable(knife), false);
  assert.equal(IN.stateOf(station), 'none'); assert.equal(IN.stateOf(bank), 'estimate'); assert.equal(IN.stateOf(filter), 'none');
  assert.equal(IN.stateOf({ ...station, cap: 1024, basis: 'On the label.' }), 'ok'); assert.equal(IN.stateOf(knife), 'plain');
});

test('only gear with a brand or a model can be looked up; missing figures first, estimates next, looked-up pieces last', () => {
  const fns = { isGear: it => it.area !== 'food', identified: it => !!(it.brand || it.model) };
  const items = [knife, { ...station, id: 's2', intelAt: '2026-12-01', spec: {} }, bank, { id: 'x', area: 'kit', type: 'tools', name: 'Rope' }, { id: 'r', area: 'food', brand: 'B', name: 'Rice' }, filter, { ...station, deleted: true },
    { ...bank, id: 'b2', cap: '', basis: '', location: 'Lee bag' }, lamp];
  const cs = IN.candidates(items, fns);
  assert.deepEqual(cs.map(c => [c.it.id, c.state, c.title]), [['f1', 'none', 'Clearway Squeeze'], ['b1', 'none', 'Voltar Slim 20'], ['k1', 'plain', 'Edge Field 4'], ['l1', 'plain', 'Lumo · Lumo camp lantern'], ['s2', 'none', 'Voltar Trek 1000']]);
  assert.equal(IN.candidates([{ ...station, intelAt: '2026-12-01', spec: {} }], fns, '2026-12-02')[0].done, true);
  assert.equal(IN.candidates([{ ...station, intelAt: '2026-12-01' }], fns, '2026-12-02')[0].done, false);      // looked up before the ladder's facts were asked for: offered again
  assert.equal(IN.candidates([{ ...knife, intelAt: '2026-12-01' }], fns, '2026-12-02')[0].done, true);         // a piece no ladder tests is done as before
  assert.equal(IN.candidates([{ ...station, intelAt: '2025-11-01' }], fns, '2026-12-02')[0].done, false);      // over a year old: offered again
  assert.deepEqual(cs[1].ids, ['b1', 'b2']);      // the same product in two places is one piece, and stands where its worst item stands
});

test('what is sent for a piece: brand, model, what it is and what to find; its name only when no model is known', () => {
  const p = IN.prompt({ ...station, name: 'Sam\'s big battery', location: 'Sam bag', qty: 2, notes: 'under the bed' }, 'Power station');
  assert.match(p, /^Brand: Voltar\nModel: Trek 1000\nWhat it is: Power station\nFind these, each under its own key:\n- "wh": /);
  assert.ok(!/Sam|under the bed|qty/.test(p));
  assert.match(IN.prompt(lamp, 'Torch or lantern'), /Model: not known\nWhat its owner calls it: Lumo camp lantern\n/);
  assert.match(IN.prompt(knife, 'Tools'), /What it is: Tools\nFind up to 3 other facts/);
});

test('a reply is taken apart: the text after the last search, the pages, the cited words, the errors', () => {
  const r = IN.parseReply([
    { type: 'text', text: 'I will look this up.' }, { type: 'server_tool_use', name: 'web_search', input: { query: 'voltar trek 1000' } },
    { type: 'web_search_tool_result', content: [{ type: 'web_search_result', url: page, title: ' Trek  1000 ', encrypted_content: 'x' }] },
    { type: 'server_tool_use', name: 'web_search', input: { query: 'again' } }, { type: 'web_search_tool_result', content: { type: 'web_search_tool_result_error', error_code: 'max_uses_exceeded' } },
    { type: 'text', text: '{"match": "exact", "facts": [{"key": "wh", ' }, { type: 'text', text: '"value": 1024}]}', citations: [{ type: 'web_search_result_location', url: page, cited_text: 'stores 1,024Wh' }] },
  ]);
  assert.equal(r.text, '{"match": "exact", "facts": [{"key": "wh", "value": 1024}]}');
  assert.deepEqual(r.results, [{ url: page, title: 'Trek 1000' }]); assert.deepEqual(r.cites, [{ url: page, text: 'stores 1,024Wh' }]);
  assert.deepEqual(r.errors, ['max_uses_exceeded']); assert.equal(r.searches, 2);
  assert.deepEqual(IN.parseReply(null), { text: '', results: [], cites: [], errors: [], searches: 0 });
});

test('a figure is read from the quoted words, in the unit asked for, from a page the search returned', () => {
  const f = (key, value, quote, url = page) => IN.checkFact({ key, value, url, quote }, ['wh', 'out_w', 'mah'], reply);
  const ok = f('wh', 1024, 'Capacity: 1,024Wh LFP battery');
  assert.deepEqual({ value: ok.value, unit: ok.unit, feeds: ok.feeds, host: ok.host, proof: ok.proof }, { value: 1024, unit: 'Wh', feeds: 'cap', host: 'voltar.example', proof: 'page' });      // the cited words say it too
  assert.equal(f('wh', '1,024 Wh', 'rated 1024 watt-hours').value, 1024);
  assert.equal(f('wh', 1.024, 'a 1.024 kWh pack').value, 1024);                               // a kilowatt-hour is exactly 1,000 watt-hours
  assert.equal(f('out_w', 1800, 'AC output 1800W (surge 2700W)').value, 1800);
  assert.equal(f('wh', 1100, 'Capacity: 1,024Wh').drop, 'unit');                              // the model's figure is not the page's
  assert.equal(f('wh', 1800, 'AC output 1800W').drop, 'unit');                                // watts are not watt-hours
  assert.equal(f('out_w', 1024, 'stores 1024Wh').drop, 'unit');                               // and the other way round
  assert.equal(f('wh', 180, 'an energy density of 180 Wh/kg').drop, 'unit');                  // a rate is not the figure
  assert.equal(f('wh', 1024, 'Capacity: 1,024Wh', 'https://made-up.example/x').drop, 'source');   // not a page the search returned
  assert.equal(f('wh', 1024, 'Capacity: 1,024Wh', 'javascript:alert(1)').drop, 'source');
  assert.equal(f('wh', 1024, '').drop, 'quote');
  assert.equal(f('wh', 900000, 'stores 900,000 Wh').drop, 'range');
  assert.equal(f('lumens', 300, '300 lm').drop, 'key');                                       // not asked for this piece
  assert.equal(f('wh', 512, 'the smaller pack holds 512Wh').proof, 'quote');                  // quoted by the model only: said so
  assert.equal(f('mah', 20000, '20,000mAh / 74Wh').value, 20000); assert.equal(f('wh', 74, '20,000mAh / 74Wh').value, 74);      // two figures side by side, not a rate
});

test('litres are litres: gallons and flow rates are not read as them', () => {
  const r = { results: [{ url: 'https://clearway.example/squeeze' }], cites: [] }, f = (value, quote) => IN.checkFact({ key: 'litres', value, url: 'https://clearway.example/squeeze/', quote }, ['kind', 'litres'], r);
  assert.equal(f(1000, 'filters up to 1,000 litres per cartridge').value, 1000); assert.equal(f(4000, 'good for 4,000 L (1,000 gal)').value, 4000);
  assert.equal(f(100000, 'guaranteed for 100,000 gallons').drop, 'unit');
  assert.equal(f(2, 'a flow rate of 2 L/min').drop, 'unit'); assert.equal(f(2, 'flows 2 liters per minute').drop, 'unit');
});

test('a purifier is one only on a virus claim; a filter standard alone does not make one', () => {
  const r = { results: [{ url: 'https://clearway.example/squeeze' }], cites: [{ url: 'https://clearway.example/squeeze', text: 'Removes 99.99% of viruses, bacteria and protozoa.' }] };
  const f = (value, quote) => IN.checkFact({ key: 'kind', value, url: 'https://clearway.example/squeeze', quote }, ['kind', 'litres'], r);
  assert.equal(f('purifier', 'Certified to NSF/ANSI 42 and 53').drop, 'proof');
  assert.equal(f('purifier', 'removes viruses, bacteria and protozoa').proof, 'page');
  assert.equal(f('Purifier', 'meets the EPA guide standard, NSF P231, for microbiological purifiers').value, 'purifier');
  assert.equal(f('filter', 'removes bacteria and protozoa').feeds, 'kind'); assert.equal(f('magic', 'x y z').drop, 'value');
});

test('a lookup is cleaned: unknown facts go, a second fact for a key goes, mAh gives way to watt-hours, a note may only use quoted numbers', () => {
  const d = IN.clean({ match: 'exact', product: 'Voltar Trek 1000 Portable Power Station', note: 'The 2024 model holds 1024 Wh; an older one held 880.', facts: [
    { key: 'wh', value: 1024, url: page, quote: 'Capacity: 1,024Wh' }, { key: 'wh', value: 1024, url: page, quote: 'again 1024Wh' }, { key: 'mah', value: 320000, url: page, quote: '320,000mAh' },
    { key: 'out_w', value: 1800, url: shop, quote: '1800W' }, { key: 'spec', label: 'Charges in', value: '70 minutes from the wall', url: page, quote: 'a full charge in 70 minutes from a wall socket' },
    { key: 'spec', label: 'Weighs', value: '12 kg', url: page, quote: 'light enough to carry' }, { key: 'lumens', value: 5, url: page, quote: '5 lm' }] }, station, reply);
  assert.equal(d.match, 'exact'); assert.deepEqual(d.facts.map(f => f.key), ['wh', 'spec']); assert.equal(d.note, '');      // 880 is in no quote
  assert.deepEqual(d.dropped, [{ key: 'mah', why: 'key' }, { key: 'out_w', why: 'source' }, { key: 'spec', why: 'value' }, { key: 'lumens', why: 'key' }]);      // a station is not asked for mAh
  assert.equal(IN.clean({ match: 'exact', note: 'Two versions: 1024 Wh.', facts: [{ key: 'wh', value: 1024, url: page, quote: '1024 Wh' }] }, station, reply).note, 'Two versions: 1024 Wh.');
  assert.deepEqual(IN.clean({ match: 'none', facts: [{ key: 'wh', value: 1024, url: page, quote: '1024Wh' }] }, station, reply).facts, []);
  assert.equal(IN.clean({ match: 'probably', facts: [] }, station, reply).match, 'family'); assert.equal(IN.clean(null, station, reply).match, 'family');
  const tabs = IN.clean({ match: 'exact', facts: [{ key: 'kind', value: 'tablets', url: 'https://clearway.example/squeeze', quote: 'chlorine dioxide tablets' }, { key: 'litres', value: 1, url: 'https://clearway.example/squeeze', quote: 'one tablet treats 1 litre' }] }, filter, reply);
  assert.deepEqual(tabs.facts.map(f => f.key), ['kind']); assert.deepEqual(tabs.dropped, [{ key: 'litres', why: 'pack' }]);      // what a pack treats depends on the pack
  assert.deepEqual(IN.asksOf({ ...filter, kind: 'tablets' }), ['kind', 'tab']);
  const b = IN.clean({ match: 'exact', facts: [{ key: 'mah', value: 20000, url: page, quote: '20,000mAh' }] }, bank, reply);
  assert.deepEqual(b.facts.map(f => [f.key, f.value]), [['mah', 20000]]);
});

test('what is ticked at first: an exact match that changes something; a family match waits for a look', () => {
  const wh = { key: 'wh', value: 1024, feeds: 'cap' }, kind = { key: 'kind', value: 'filter', feeds: 'kind' }, spec = { key: 'spec', feeds: null };
  assert.equal(IN.ticked({ match: 'exact' }, wh, station), true); assert.equal(IN.ticked({ match: 'exact' }, wh, { ...station, cap: 1024 }), false);
  assert.equal(IN.ticked({ match: 'family' }, wh, station), false); assert.equal(IN.ticked({ match: 'exact' }, kind, filter), true);
  assert.equal(IN.ticked({ match: 'exact' }, { key: 'mah', value: 20000, feeds: 'cap' }, bank), false);      // 20,000 mAh is the 74 Wh stored that the old 63 Wh stands for
  assert.equal(IN.ticked({ match: 'exact' }, spec, knife), true);
  assert.equal(IN.ticked({ match: 'exact' }, { key: 'wh', value: 74, feeds: 'cap' }, bank), true);        // the maker's figure takes the place of an estimate, even one that agrees
  assert.equal(IN.ticked({ match: 'exact' }, { key: 'wh', value: 74, feeds: 'cap' }, { ...bank, cap: 74, basis: '74 Wh as the maker states it.' }), false);
});

test('ticked facts fill the item: a counted figure with its source, the rest as one line of notes', () => {
  const wh = { key: 'wh', label: 'Energy', value: 1024, unit: 'Wh', feeds: 'cap', host: 'voltar.example', quote: 'Capacity: 1,024Wh' };
  const out = { key: 'out_w', label: 'Output', value: 1800, unit: 'W', feeds: null, grade: true, host: 'voltar.example', quote: '1800W' }, spec = { key: 'spec', label: 'Charges in', value: '70 minutes', unit: '', feeds: null, host: 'shop.example', quote: '70 minutes' };
  const a = IN.patchOf({ ...station, notes: 'Bought used.\nGear intel 1 Nov 2026: Output 1,500 W (old.example)' }, [wh, out, spec], '2026-12-02', '2 Dec 2026');
  assert.deepEqual(a, { filled: 3, patch: { cap: 1024, basis: '1,024 Wh as the maker states it: "Capacity: 1,024Wh" (voltar.example, looked up 2 Dec 2026).',
    notes: 'Bought used.\nGear intel 2 Dec 2026: Charges in: 70 minutes (shop.example)', intelAt: '2026-12-02', spec: { out_w: 1800 } } });      // a fact the app has a name for is kept on the piece, not in the notes; only a free fact is a note
  const m = IN.patchOf(bank, [{ key: 'mah', label: 'Capacity', value: 10000, unit: 'mAh', feeds: 'cap', host: 'voltar.example', quote: '10,000mAh' }], '2026-12-02', '2 Dec 2026');
  assert.equal(m.patch.cap, 37); assert.match(m.patch.basis, /^10,000 mAh × 3\.7 V = 37 Wh stored \(estimate from the maker's mAh: /);
  const w = IN.patchOf(filter, [{ key: 'kind', label: 'Kind', value: 'filter', feeds: 'kind', host: 'clearway.example', quote: 'bacteria and protozoa' }, { key: 'litres', label: 'Treats', value: 1000, unit: 'L', feeds: 'cap', host: 'clearway.example', quote: '1,000 litres' }], '2026-12-02', '2 Dec 2026');
  assert.equal(w.patch.kind, 'filter'); assert.equal(w.patch.cap, 1000); assert.equal(w.filled, 2); assert.equal(w.patch.notes, undefined);
  assert.deepEqual(IN.patchOf(station, [], '2026-12-02', '2 Dec 2026'), { patch: {}, filled: 0 });
});

test('a photo of the label names the piece, and a figure printed on it stands in place of the web\'s', () => {
  const web = { id: 'b1', match: 'family', product: 'Voltar Slim', note: 'Two sizes.', dropped: [], facts: [{ key: 'wh', value: 74, unit: 'Wh', feeds: 'cap', url: page, host: 'voltar.example', quote: '74Wh', proof: 'quote' },
    { key: 'mah', value: 20000, unit: 'mAh', feeds: 'cap', url: page, host: 'voltar.example', quote: '20,000mAh', proof: 'quote' }, { key: 'spec', label: 'Charges by', value: 'USB-C', feeds: null, url: page, host: 'voltar.example', quote: 'USB-C', proof: 'quote' }] };
  const d = IN.withLabel(web, bank, { brand: 'Voltar', model: 'Slim 10', wattHours: 37, mAh: 10000 });
  assert.equal(d.match, 'label'); assert.deepEqual(d.rename, { brand: 'Voltar', model: 'Slim 10' }); assert.equal(d.note, '');
  assert.deepEqual(d.facts.map(f => [f.key, f.value, f.from || 'web', f.web]), [['wh', 37, 'label', 74], ['spec', 'USB-C', 'web', undefined]]);      // the web's mAh goes with its watt-hours
  assert.equal(IN.ticked(d, d.facts[0], bank), true); assert.equal(IN.ticked(d, d.facts[1], bank), false);                      // what the web said about another version waits
  assert.equal(IN.withLabel(null, bank, { brand: 'Voltar', model: 'Slim 20', mAh: 20000 }).rename, null);                        // the same name: nothing to rename
  assert.deepEqual(IN.withLabel(null, bank, { mAh: 10000 }).facts.map(f => [f.key, f.value]), [['mah', 10000]]);
  assert.equal(IN.withLabel(web, bank, { brand: '', model: '', wattHours: null }), null); assert.equal(IN.withLabel(null, knife, { wattHours: 50 }), null);      // a knife is not asked for watt-hours
  const p = IN.patchOf(bank, [d.facts[0]], '2026-12-02', '2 Dec 2026');
  assert.deepEqual(p.patch, { cap: 37, basis: '37 Wh as the maker states it: printed on its label (your photo, 2 Dec 2026).', intelAt: '2026-12-02', spec: {} });      // looked up: it carries its list of facts, empty for now
});

test('an estimate can count searches, and a run of several pieces is the one estimate that many times', () => {
  const one = BR.estimate({ model: 'claude-sonnet-5-5', chars: 60000, searches: 2, typicalOut: 3000 });
  assert.equal(one.searches, 2); assert.equal(one.unsure, true); assert.equal(one.usd, (20000 * 2 + 3000 * 10) / 1e6 + 0.02);
  const five = BR.times(one, 5); assert.equal(five.tokens, one.tokens * 5); assert.equal(five.searches, 10); assert.ok(Math.abs(five.usd - one.usd * 5) < 1e-12);
  const hist = BR.estimate({ model: 'claude-sonnet-5-5', searches: 2, history: [{ in: 30000, out: 2000, searches: 1 }, { in: 10000, out: 1000, searches: 3 }] });
  assert.deepEqual({ in: hist.in, out: hist.out, searches: hist.searches, unsure: hist.unsure }, { in: 20000, out: 1500, searches: 2, unsure: false });
  assert.equal(BR.times({ ...one, usd: null }, 3).usd, null);
});

test('facts a ladder tests: the app reads each out of the quoted words, and a quote that says no is not a yes', () => {
  const lampPage = 'https://lumo.example/trail', rep = { results: [{ url: lampPage, title: 'Trail' }, { url: page, title: 'Trek' }], cites: [] };
  const lookup = (it, facts) => IN.clean({ match: 'exact', facts: facts.map(([key, value, quote]) => ({ key, value, url: it === lamp ? lampPage : page, quote })) }, it, rep);
  const l = lookup(lamp, [['ip', 'waterproof', 'Rated IP67 dust and water proof'], ['low_h', 120, 'Low: 5 lm for 120 h'], ['runtime', 4, 'High: 400 lm, 4 h'], ['lock', 'yes', 'Hold both buttons to lock it for travel'],
    ['regulated', 'yes', 'Output is not regulated'], ['aa', 'yes', 'Runs on 3 AAA cells (not included)'], ['drop_m', 2, 'waterproof to 2 m'], ['usb_c', 'yes', 'Micro-USB charging'], ['dual', 'yes', 'Takes the rechargeable pack or 3 AAA cells']]);
  assert.deepEqual(l.facts.map(f => [f.key, f.value, f.grade]), [['ip', 'IP67', true], ['low_h', 120, true], ['runtime', 4, true], ['lock', true, true], ['aa', true, true], ['dual', true, true]]);
  assert.deepEqual(l.dropped, [{ key: 'regulated', why: 'proof' }, { key: 'drop_m', why: 'proof' }, { key: 'usb_c', why: 'proof' }]);      // "not regulated"; 2 m of water is not a drop; micro-USB is not USB-C
  assert.deepEqual(lookup(lamp, [['low_h', 4, 'High: 400 lm, 4 h']]).dropped, [{ key: 'low_h', why: 'proof' }]);      // a run time with no word for the low setting beside it
  assert.equal(IN.sayFact(l.facts[0]), 'Sealing: IP67'); assert.equal(IN.sayFact(l.facts[3]), 'Has a lock'); assert.equal(IN.sayFact(l.facts[1]), 'Runs on low 120 h');
  const s = lookup(station, [['cells', 'lithium', 'LiFePO4 battery rated for 3,000+ cycles to 80%'], ['cycles', 3000, 'LiFePO4 battery rated for 3,000+ cycles to 80%'], ['surge_w', 3600, '1800W output'], ['surge_w', 3600, '3600W surge'], ['solar_w', 600, 'up to 600W of solar'], ['car_in', 'yes', '12V car charging cable included']]);
  assert.deepEqual(s.facts.map(f => [f.key, f.value]), [['cells', 'LFP'], ['cycles', 3000], ['surge_w', 3600], ['solar_w', 600], ['car_in', true]]);
  const b = lookup(bank, [['pd_w', 30, '30W USB-C Power Delivery'], ['two_out', 'yes', 'charge two devices at once'], ['gives_pct', 95, '95% of buyers recommend it'], ['gives_pct', 88, 'we measured 88% of the rated energy delivered']]);
  assert.deepEqual(b.facts.map(f => [f.key, f.value]), [['pd_w', 30], ['two_out', true]]); assert.deepEqual(b.dropped, [{ key: 'gives_pct', why: 'proof' }, { key: 'gives_pct', why: 'maker' }]);      // measured, but on the maker's own site
  const test1 = 'https://tester.example/slim-20', b2 = IN.clean({ match: 'exact', facts: [{ key: 'gives_pct', value: 88, url: test1, quote: 'we measured 88% of the rated energy delivered' }] }, bank, { results: [{ url: test1, title: 'Tested' }], cites: [] });
  assert.deepEqual(b2.facts.map(f => [f.key, f.value]), [['gives_pct', 88]]);
  // a mention is not a yes: a panel sold apart, a 12 V socket that gives power out, two hours of output
  const lan = { ...lamp, kind: 'lantern' }, no = lookup(lan, [['solar', 'yes', 'Works with our solar panel, sold separately'], ['usb_out', 'yes', 'USB output charges a phone'], ['crank', 'yes', 'One minute of cranking gives 10 minutes of light']]);
  assert.deepEqual(no.facts.map(f => f.key), ['usb_out', 'crank']); assert.deepEqual(no.dropped, [{ key: 'solar', why: 'proof' }]);
  assert.deepEqual(lookup(station, [['car_in', 'yes', '12V car port output, 10A']]).dropped, [{ key: 'car_in', why: 'proof' }]);
  assert.deepEqual(lookup(bank, [['two_out', 'yes', '20W output for 2 hours of charging']]).dropped, [{ key: 'two_out', why: 'proof' }]);
  assert.deepEqual(lookup(bank, [['two_out', 'yes', '2 USB-C ports and one USB-A']]).facts.map(f => f.value), [true]);
  const t = lookup({ ...filter, kind: 'tablets' }, [['kind', 'tablets', 'water purification tablets'], ['tab', 'chlorine', 'each tablet releases chlorine dioxide']]);
  assert.deepEqual(t.facts.map(f => [f.key, f.value, f.feeds]), [['kind', 'tablets', 'kind'], ['tab', 'clo2', 'chem']]); assert.equal(IN.sayFact(t.facts[1]), 'Chemical: chlorine dioxide');      // read from the words, not from what the model called it
  const w = lookup(filter, [['std', 'tested', 'meets NSF protocol P231 for microbiological purifiers'], ['pore', 0.02, '0.02 micron hollow fiber'], ['backflush', 'yes', 'backflush it with the syringe'], ['eol', 'yes', 'it stops flowing when the cartridge is spent'], ['barrier', 'yes', '0.02 micron hollow fiber']]);
  assert.deepEqual(w.facts.map(f => [f.key, f.value]), [['std', 'NSF P231'], ['pore', 0.02], ['backflush', true], ['eol', true], ['barrier', true]]);
  // ticked facts are kept on the piece, beside what an earlier lookup found; the chemical goes to its own field
  const p = IN.patchOf({ ...lamp, spec: { lumens: 400 } }, l.facts, '2026-12-02', '2 Dec 2026').patch;
  assert.deepEqual(p.spec, { lumens: 400, ip: 'IP67', low_h: 120, runtime: 4, lock: true, aa: true, dual: true, cell: 'aaa', cell_n: 3 }); assert.equal(p.notes, undefined);      // nothing is written to the notes; the words that prove "takes common cells" also say which, and how many
  assert.equal(IN.tidyNotes({ notes: 'Mine.\nGear intel 1 Nov 2026: Sealing: IP67 · Runs on low 120 h · Has a lock · Made in: Norway (lumo.example)', spec: p.spec }), 'Mine.\nGear intel 1 Nov 2026: Made in: Norway (lumo.example)');
  assert.equal(IN.tidyNotes({ notes: 'Gear intel 1 Nov 2026: Sealing: IP67 · Has a lock (lumo.example)', spec: p.spec }), '');
  assert.equal(IN.tidyNotes({ notes: 'Gear intel 1 Nov 2026: Sealing: IP67 (lumo.example)', spec: {} }), 'Gear intel 1 Nov 2026: Sealing: IP67 (lumo.example)');      // not kept on the piece, so the note stays
  assert.equal(IN.patchOf({ ...filter, kind: 'tablets' }, t.facts, '2026-12-02', '2 Dec 2026').patch.chem, 'clo2');
  assert.equal(IN.ticked({ match: 'exact' }, l.facts[0], lamp), true); assert.equal(IN.ticked({ match: 'exact' }, l.facts[0], { ...lamp, spec: { ip: 'IP67' } }), false);
});

test('what a real run showed: a hyphen or a plus before the unit, a self-cleaning purifier, a mislabelled key, and plain words for the type', () => {
  const u = 'https://shop.example/pump', rep = { results: [{ url: u, title: 'Pump' }], cites: [] }, pump = { id: 'p', area: 'water', type: 'treatment', kind: 'purifier', brand: 'Clearway', model: 'Pump' };
  const d = IN.clean({ match: 'exact', facts: [{ key: 'pore', value: 0.02, url: u, quote: 'a 0.02-micron hollow fiber' }, { key: 'litres', value: 10000, url: u, quote: 'treats 10,000+ liters per cartridge' },
    { key: 'backflush', value: 'yes', url: u, quote: 'Self-cleaning on every stroke: no backflushing or scrubbing needed' }, { key: 'key_spec', label: 'Batteries', value: 'none needed', url: u, quote: 'without the need for batteries' },
    { key: 'kind', value: 'purifier', url: u, quote: 'Effective Against Viruses Yes' }] }, pump, rep);
  assert.deepEqual(d.facts.map(f => [f.key, f.value]), [['pore', 0.02], ['litres', 10000], ['backflush', true], ['spec', 'none needed'], ['kind', 'purifier']]); assert.deepEqual(d.dropped, []);
  assert.equal(IN.sayFact(d.facts[4]), 'Type: purifier (stops viruses too)'); assert.equal(IN.sayFact(d.facts[3]), 'Batteries: none needed'); assert.equal(IN.sayFact(d.facts[1]), 'Treats 10,000 L');
  assert.deepEqual(IN.clean({ match: 'exact', facts: [{ key: 'backflush', value: 'yes', url: u, quote: 'This cartridge cannot be backflushed' }] }, pump, rep).dropped, [{ key: 'backflush', why: 'proof' }]);
});

test('a stove is asked for its mark and its cut-off beside its burn rate, and each is read from the quoted words', () => {
  const stove = { id: 'v', area: 'fuel', type: 'stove', kind: 'cassette', brand: 'Flamo', model: 'S1' }, u = 'https://flamo.example/s1', rep = { results: [{ url: u, title: 'S1' }], cites: [] };
  assert.deepEqual(IN.asksOf(stove), ['burn', 'cert', 'cutoff']);
  const d = IN.clean({ match: 'exact', facts: [{ key: 'burn', value: 160, url: u, quote: 'Gas consumption 160 g/h' }, { key: 'cert', value: 'yes', url: u, quote: 'CSA certified for outdoor use' },
    { key: 'cutoff', value: 'yes', url: u, quote: 'A pressure sensing safety shut-off ejects the canister if it overheats' }] }, stove, rep);
  assert.deepEqual(d.facts.map(f => [f.key, f.value, f.grade]), [['burn', 160, true], ['cert', 'CSA', true], ['cutoff', true, true]]);
  assert.deepEqual(IN.patchOf(stove, d.facts, '2026-12-03', '3 Dec 2026').patch.spec, { burn: 160, cert: 'CSA', cutoff: true });
  assert.deepEqual(IN.clean({ match: 'exact', facts: [{ key: 'cert', value: 'yes', url: u, quote: 'tested for quality' }, { key: 'cutoff', value: 'yes', url: u, quote: 'It has no safety shut-off' }] }, stove, rep).dropped, [{ key: 'cert', why: 'proof' }, { key: 'cutoff', why: 'proof' }]);
});

test('a watch, eyewear and a radio are asked the facts their ladders test, and each is read from the quoted words', () => {
  const u = 'https://kit.example/p', rep = { results: [{ url: u, title: 'P' }], cites: [] }, kit = (kind, o) => ({ id: 'k', area: 'kit', type: 'tools', kind, brand: 'Chronel', model: 'T9', ...o });
  const look = (it, facts) => IN.clean({ match: 'exact', facts: facts.map(([key, value, quote]) => ({ key, value, url: u, quote })) }, it, rep);
  assert.deepEqual(IN.asksOf(kit('watch')), ['wr', 'gps', 'abc', 'solar', 'batt_d', 'sat']); assert.deepEqual(IN.asksOf(kit('eyewear')), ['z87', 'milspec', 'seal', 'antifog', 'lenses']);
  assert.deepEqual(IN.asksOf(kit('walkie')), ['sat', 'licfree', 'ham']); assert.deepEqual(IN.asksOf(kit('tape')), []); assert.equal(IN.gradable(kit('watch')), true); assert.equal(IN.gradable(kit('tape')), false);
  const w = look(kit('watch'), [['wr', 10, 'Water rating: 10 ATM'], ['gps', 'yes', 'Multi-band GPS built in'], ['abc', 'yes', 'altimeter, barometer and compass'], ['solar', 'yes', 'Solar charging lens'],
    ['batt_d', 28, 'Battery life: up to 28 days in smartwatch mode'], ['sat', 'yes', 'Tracks more GPS satellites for accuracy'], ['wr', 3, 'accurate to 3 m']]);
  assert.deepEqual(w.facts.map(f => [f.key, f.value]), [['wr', 100], ['gps', true], ['abc', true], ['solar', true], ['batt_d', 28]]);      // 10 ATM is 100 m; tracking GPS satellites is not calling for help
  assert.deepEqual(w.dropped, [{ key: 'sat', why: 'proof' }, { key: 'wr', why: 'proof' }]);
  const m = look(kit('radio'), [['sat', 'yes', 'With no cell coverage you can still send an SOS by satellite'], ['licfree', 'yes', 'PMR446: no licence required'], ['ham', 'yes', 'Not an amateur radio']]);
  assert.deepEqual(m.facts.map(f => [f.key, f.value]), [['sat', true], ['licfree', true]]); assert.deepEqual(m.dropped, [{ key: 'ham', why: 'proof' }]);
  assert.deepEqual(look(kit('radio'), [['sat', 'yes', 'This model has no satellite messaging']]).dropped, [{ key: 'sat', why: 'proof' }]);
  assert.deepEqual(look(kit('radio'), [['sat', 'yes', '406 MHz personal locator beacon']]).facts.map(f => f.value), [true]);
  for (const q of ['Two-way satellite messaging and interactive SOS', 'Send and receive text messages over a global satellite network', 'Emergency SOS via satellite']) assert.deepEqual(look(kit('watch'), [['sat', 'yes', q]]).facts.map(f => f.value), [true], q);
  assert.deepEqual(look(kit('watch'), [['sat', 'yes', 'Uses several satellite systems for a better fix, and shows texts from your phone']]).dropped, [{ key: 'sat', why: 'proof' }]);
  const e = look(kit('eyewear'), [['z87', 'yes', 'Meets ANSI Z87.1-2020+ high impact'], ['milspec', 'yes', 'Exceeds MIL-PRF-32432A ballistic requirements'], ['seal', 'yes', 'removable foam gasket'], ['antifog', 'yes', 'anti-fog coating'], ['lenses', 'yes', 'ships with clear and smoke lenses']]);
  assert.deepEqual(e.facts.map(f => [f.key, f.value]), [['z87', 'Z87+'], ['milspec', 'MIL-PRF-32432'], ['seal', true], ['antifog', true], ['lenses', true]]);
  assert.deepEqual(look(kit('eyewear'), [['z87', 'yes', 'Meets ANSI Z87.1 basic impact']]).dropped, [{ key: 'z87', why: 'proof' }]);      // the plain mark is not the high-impact one
  // a watch that borrows the phone's GPS has none; one sensor is not three; hours and weeks are turned into days
  assert.deepEqual(look(kit('watch'), [['gps', 'yes', 'Connected GPS uses the GPS of your phone']]).dropped, [{ key: 'gps', why: 'proof' }]);
  assert.deepEqual(look(kit('watch'), [['abc', 'yes', 'with a digital compass']]).dropped, [{ key: 'abc', why: 'proof' }]);
  assert.deepEqual(look(kit('watch'), [['batt_d', 42, 'Battery life: up to 42 hours'], ['wr', 100, 'Water resistant to 100 meters']]).facts.map(f => [f.key, f.value, IN.sayFact(f)]), [['batt_d', 1.8, 'Battery 1.8 days'], ['wr', 100, 'Water rating 100 m']]);
  assert.deepEqual(look(kit('watch'), [['batt_d', 2, 'battery lasts up to 2 weeks']]).facts.map(f => f.value), [14]);
  assert.deepEqual(look(kit('watch'), [['batt_d', 40, 'up to 40 hours of tracking']]).dropped, [{ key: 'batt_d', why: 'proof' }]);      // no word of the battery
  assert.deepEqual(look(kit('walkie'), [['ham', 'yes', 'Requires an amateur radio licence, not for unlicensed use']]).facts.map(f => [f.key, f.value]), [['ham', true]]);
  assert.deepEqual(look(kit('eyewear'), [['seal', 'yes', 'Slim arms fit under goggles and helmets']]).dropped, [{ key: 'seal', why: 'proof' }]);      // worn under a goggle is not a goggle
  assert.deepEqual(look(kit('eyewear'), [['seal', 'yes', 'Low-profile goggle with a face foam']]).facts.map(f => f.value), [true]);
});

test('round four: what Gear intel asks the pieces kept at home, each fact read from the quoted words', () => {
  const u = 'https://kit.example/p', rep = { results: [{ url: u, title: 'P' }], cites: [] }, kit = (kind, o) => ({ id: 'k', area: 'kit', type: 'tools', kind, brand: 'Dowsel', model: 'P2', ...o });
  const read = (it, key, quote, value = 'yes') => { const r = IN.clean({ match: 'exact', facts: [{ key, value, url: u, quote }] }, it, rep); return r.facts.length ? r.facts[0].value : 'DROP:' + r.dropped[0].why; };
  const ex = kit('extinguisher'), al = kit('alarm'), sm = kit('alarm', { det: 'smoke' }), co = kit('alarm', { det: 'co' }), ra = kit('radio'), mk = kit('masks'), tp = kit('tarp'), bl = kit('blanket'), nt = kit('net'), fn = kit('fan'), tr = kit('trolley'), db = kit('drybag');
  assert.deepEqual(IN.asksOf(ex), ['fclass', 'frating', 'agent', 'fcert', 'refill', 'mvalve', 'bracket']);
  assert.deepEqual([IN.asksOf(al).length, IN.asksOf(al)[0], IN.asksOf(sm), IN.asksOf(co), IN.asksOf(kit('alarm', { det: 'both' })).length],
    [12, 'det', ['sstd', 's8', 'sensor', 'sealed10', 'hardwired', 'linked'], ['costd', 'coeol', 'codisp', 'copeak', 'cobatt'], 11]);
  assert.deepEqual(IN.asksOf(ra), ['sat', 'licfree', 'ham', 'sw', 'wx', 'ant', 'aa', 'rech', 'crank', 'solar', 'usb_out', 'play_h']); assert.deepEqual(IN.asksOf(kit('walkie')), ['sat', 'licfree', 'ham']);
  assert.deepEqual([mk, tp, bl, nt, fn, tr, db].map(x => IN.asksOf(x).length), [5, 5, 2, 3, 6, 5, 5]); assert.deepEqual(IN.asksOf(kit('whistle')), []);
  for (const k of Object.keys(IN.KEYS)) assert.equal(typeof IN.KEYS[k].say === 'string' && IN.KEYS[k].say.length > 10 && !!IN.KEYS[k].label, true, k);      // every fact says what is asked, and has a name
  const cases = [
    // a fire extinguisher: both rating scales are read as printed, and an agent weight is not the weight of the whole thing
    [ex, 'fclass', 'Fights Class A, B and C fires', 'ABC'], [ex, 'fclass', 'UL rated 2-A:10-B:C', 'ABC'], [ex, 'fclass', 'ABC dry chemical', 'ABC'], [ex, 'fclass', 'Rated 5-B:C for kitchens', 'BC'],
    [ex, 'frating', 'UL rated 2-A:10-B:C', '2-A:10-B:C'], [ex, 'frating', 'Rating: 2A:10B:C', '2-A:10-B:C'], [ex, 'frating', 'Fire rating 13A 89B C', '13A 89B'], [ex, 'frating', 'A high rating', 'DROP:proof'],
    [ex, 'agent', 'Holds 5 lb of dry chemical agent', 2.3, 5], [ex, 'agent', '2 kg powder charge', 2, 2], [ex, 'agent', 'Weighs 4 kg', 'DROP:proof', 4],
    [ex, 'fcert', 'UL listed and USCG approved', 'UL'], [ex, 'fcert', 'BSI Kitemark certified to BS EN 3', 'EN 3'], [ex, 'fcert', 'Approved to MS 1539 by SIRIM', 'MS 1539'],
    [ex, 'refill', 'Rechargeable by a certified professional', true], [ex, 'refill', 'Non-rechargeable, single use', 'DROP:proof'],
    [ex, 'mvalve', 'Commercial-grade metal valve and trigger', true], [ex, 'bracket', 'Includes a wall bracket', true], [ex, 'bracket', 'Mounting bracket not included', 'DROP:proof'],
    // an alarm: what it detects, then the tests of that kind
    [al, 'det', 'Combination smoke and carbon monoxide alarm', 'both'], [al, 'det', 'Carbon monoxide alarm with digital display', 'co'], [al, 'det', 'Photoelectric smoke alarm', 'smoke'],
    [sm, 'sstd', 'Listed to UL 217', 'UL 217'], [sm, 'sstd', 'Certified to BS EN 14604:2005', 'EN 14604'], [sm, 's8', 'Meets UL 217 8th Edition', true],
    [sm, 'sensor', 'Dual-sensor: photoelectric and ionization', 'dual'], [sm, 'sensor', 'Optical sensor', 'photoelectric'], [sm, 'sensor', 'Ionization sensing', 'ionization'],
    [sm, 'sealed10', '10-year sealed lithium battery', true], [sm, 'hardwired', 'Hardwired with battery backup', true],
    [sm, 'linked', 'Wireless interconnect with up to 24 alarms', true], [sm, 'linked', 'Stand-alone alarm, not interconnectable', 'DROP:proof'],
    [co, 'costd', 'Conforms to UL 2034', 'UL 2034'], [co, 'costd', 'Kitemarked to BS EN 50291-1:2018', 'EN 50291'], [co, 'coeol', 'End-of-life warning after 10 years', true],
    [co, 'codisp', 'Digital display shows CO level in ppm', true], [co, 'copeak', 'Peak level memory', true], [co, 'cobatt', 'Battery operated: 2 AA batteries included', true],
    [co, 'sstd', 'Listed to UL 217', 'DROP:key'],      // a carbon monoxide alarm is not asked the smoke tests
    // a radio that only receives
    [ra, 'sw', 'AM/FM/SW bands', true], [ra, 'sw', 'Shortwave 1-9', true], [ra, 'wx', '7 NOAA weather channels', true], [ra, 'ant', 'Telescopic antenna extends to 14 inches', true],
    [ra, 'rech', 'Built-in 2,600 mAh lithium-ion battery', true], [ra, 'play_h', 'Up to 32 hours of radio play', 32, 32], [ra, 'play_h', 'Charges in 4 hours', 'DROP:proof', 4],
    // a respirator: an approval number is a number, and ear loops are not head straps
    [mk, 'niosh', 'NIOSH approved, TC-84A-9315', 'TC-84A-9315'], [mk, 'niosh', 'NIOSH N95 approved', 'DROP:proof'], [mk, 'mclass', 'N95 particulate respirator', 'N95'], [mk, 'mclass', 'KN95 protective mask GB2626', 'KN95'], [mk, 'mclass', 'FFP2 NR', 'FFP2'],
    [mk, 'straps', 'Two head straps for a secure seal', true], [mk, 'straps', 'Comfortable ear loops, no head straps', 'DROP:proof'], [mk, 'hoodstd', 'Certified to EN 403:2004', 'EN 403'], [mk, 'hoodstd', 'Meets ASTM E2952', 'ASTM E2952'],
    [mk, 'halfmask', 'Reusable half facepiece respirator', true], [mk, 'halfmask', 'Disposable filtering facepiece', 'DROP:proof'],
    // a tarp: a size in millimetres is not a water column
    [tp, 'gsm', 'Fabric weight 190 g/m2', 190, 190], [tp, 'hh', '3,000 mm hydrostatic head', 3000, 3000], [tp, 'hh', 'Measures 3000 mm by 3000 mm', 'DROP:proof', 3000], [tp, 'ties', '19 reinforced tie-out points', 19, 19],
    [tp, 'bands', 'Six reinforcement bands', true], [tp, 'seams', 'Fully taped seams', true], [tp, 'seams', 'Seam sealing is recommended', 'DROP:proof'],
    // a sleeping bag: the comfort figure, in either scale, below zero too
    [bl, 'bagstd', 'Temperature ratings tested to ISO 23537-1', true], [bl, 'comfort', 'Comfort: 5°C / Limit: 0°C', 5], [bl, 'comfort', 'Comfort rating 41°F', 5], [bl, 'comfort', 'Comfort -1 °C', -1], [bl, 'comfort', 'Extreme: -15°C', 'DROP:proof'],
    // a mosquito net
    [nt, 'mesh', '156 holes per square inch', 156, 156], [nt, 'mesh', '25 holes/cm²', 161, 25], [nt, 'treated', 'Long-lasting insecticidal net with deltamethrin', true], [nt, 'treated', 'Untreated polyester net', 'DROP:proof'], [nt, 'whopq', 'WHO prequalified', true],
    // a fan
    [fn, 'fan_h', 'Runs up to 40 hours on low', 40, 40], [fn, 'usbpow', 'USB-C powered: runs from any power bank', true], [fn, 'swap', 'Removable battery pack', true], [fn, 'mains', 'Includes AC adapter', true],
    // a trolley: pounds and inches are turned, and a folded thickness is not a wheel
    [tr, 'load', 'Load capacity 330 lb', 150, 330], [tr, 'load', '150 kg max load', 150, 150], [tr, 'wheel', '10-inch pneumatic wheels', 25, 10], [tr, 'wheel', 'Folds to 10 in thick', 'DROP:proof', 10],
    [tr, 'six', '6-wheel design', true], [tr, 'folds', 'Folds flat for storage', true], [tr, 'stairs', 'Tri-wheel stair climbing system', true],
    // a dry bag
    [db, 'rolltop', 'Roll-top closure with buckle', true], [db, 'zipseal', 'Waterproof zipper keeps water out', true], [db, 'welded', 'RF-welded seams', true], [db, 'welded', 'Stitched and taped seams', 'DROP:proof'],
    [db, 'submersible', 'Fully submersible', true], [db, 'submersible', 'Not designed for submersion', 'DROP:proof'], [db, 'ip', 'Rated IPX7', 'IPX7'],
  ];
  for (const [it, key, quote, want, said] of cases) assert.deepEqual(read(it, key, quote, said === undefined ? 'yes' : said), want, `${key}: ${quote}`);
  // what an alarm detects is kept on the piece, and decides what it is asked next time
  const got = IN.clean({ match: 'exact', facts: [{ key: 'det', value: 'both', url: u, quote: 'Smoke and carbon monoxide alarm' }, { key: 'sstd', value: 'x', url: u, quote: 'Listed to UL 217' }, { key: 'comfort', value: 1, url: u, quote: 'Comfort 5 °C' }] }, al, rep);
  assert.deepEqual(got.facts.map(IN.sayFact), ['Detects: smoke and carbon monoxide', 'Smoke standard: UL 217']); assert.deepEqual(got.dropped, [{ key: 'comfort', why: 'key' }]);
  const { patch } = IN.patchOf(al, got.facts, '2026-12-03', '3 Dec 2026');
  assert.deepEqual([patch.det, patch.spec, patch.intelAt], ['both', { sstd: 'UL 217' }, '2026-12-03']);
  assert.deepEqual([IN.stateOf(al), IN.stateOf({ ...al, det: 'both' }), IN.gradable(al), IN.gradable(kit('tape'))], ['none', 'plain', true, false]);
  assert.equal(IN.sayFact(IN.clean({ match: 'exact', facts: [{ key: 'comfort', value: 5, url: u, quote: 'Comfort: 5°C' }] }, bl, rep).facts[0]), 'Comfort 5 °C');
});
