import test from 'node:test';
import assert from 'node:assert/strict';
import { deflateRawSync } from 'node:zlib';
import * as IN from '../js/intake.js';

// A made-up household: a home, two grab bags and a car.
const PLACES = [{ name: 'Home', kind: 'home' }, { name: 'Bag 1', kind: 'bag' }, { name: 'Bag 2', kind: 'bag' }, { name: 'Car', kind: 'vehicle' }];
const CTX = { places: PLACES, home: 'Home', unsureTo: 'Home', items: [] };
const one = (row, ctx) => IN.plan({ cols: Object.keys(row), rows: [row] }, { ...CTX, ...(ctx || {}) }).entries[0];

/** A zip archive built by hand, so the reader is tested against stored and deflated files alike. files: [[name, text, deflate]]. */
function zip(files) {
  const parts = [], central = [];
  let off = 0;
  for (const [name, text, deflate] of files) {
    const raw = Buffer.from(text, 'utf8'), data = deflate ? deflateRawSync(raw) : raw, n = Buffer.from(name, 'utf8');
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(deflate ? 8 : 0, 8); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(deflate ? 8 : 0, 10); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(n.length, 28); ch.writeUInt32LE(off, 42);
    parts.push(lh, n, data); central.push(ch, n); off += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, end]);
}

test('headings are matched to what the app knows', () => {
  assert.deepEqual(IN.mapCols(['ref', 'group', 'name', 'model', 'details', 'qty', 'qty_in_words', 'kept', 'bought_on', 'remarks']),
    { name: 'name', model: 'model', qty: 'qty', place: 'kept', cat: 'group', specs: 'details', notes: 'remarks', qtyAlt: 'qty_in_words' });
  assert.deepEqual(IN.mapCols(['Product name', 'Brand', 'How many', 'Where kept', 'Use by']), { name: 'Product name', brand: 'Brand', qty: 'How many', place: 'Where kept', best: 'Use by' });
  assert.deepEqual(IN.mapCols(['Gear', 'Description', 'Qty']), { name: 'Gear', qty: 'Qty', specs: 'Description' });      // a description beside a name is the details
  assert.deepEqual(IN.mapCols(['Description', 'Count']), { name: 'Description', qty: 'Count' });      // alone, it is the name
  assert.deepEqual(IN.mapCols(['Colour', 'Weight']), {});
});

test('delimited text is split into cells, minding quotes', () => {
  assert.deepEqual(IN.cells('a,b\r\n"c, d",2\n\n"say ""hi""",3', ','), [['a', 'b'], ['c, d', '2'], ['say "hi"', '3']]);
  assert.deepEqual(IN.cells('x\t y \t\nz', '\t'), [['x', 'y', ''], ['z']]);
});

test('one thing a line, with its count however it is typed', () => {
  const rows = IN.lineRows('- 2 x Head torch\n* Hand radio x3\n• Tarp (2)\n1. Rope, 4\n[ ] 3 candles\nWhistle\n20000 mAh power bank\n10 L jerry can\n4x4 recovery strap\n2 person tent\n550 paracord\n\n');
  assert.deepEqual(rows.map(r => [r.item, r.quantity]), [['Head torch', '2'], ['Hand radio', '3'], ['Tarp', '2'], ['Rope', '4'], ['candles', '3'], ['Whistle', ''],
    ['20000 mAh power bank', ''], ['10 L jerry can', ''], ['4x4 recovery strap', ''], ['2 person tent', ''], ['550 paracord', '']]);
});

test('a JSON file: every list inside it is found, and the one most like a gear list is picked', () => {
  const file = { title: 'Our kit', counts: { items: 2 }, tags: ['a', 'b', 'c'],
    items: [{ item: 'Head torch', model: 'Lumora H2', quantity: 2, location: 'Bag 1' }, { item: 'Hand radio', model: 'Kestrel R10', quantity: 1, location: 'Home' }],
    todo: [{ item: 'Head torch', question: 'Which bag?' }, { item: 'Tarp', question: 'Bought?' }, { item: 'Rope', question: 'Length?' }] };
  const r = IN.readText(JSON.stringify(file));
  assert.equal(r.kind, 'json');
  assert.deepEqual(r.tables.map(t => [t.name, t.rows.length]), [['tags', 3], ['items', 2], ['todo', 3]]);
  assert.equal(r.tables[IN.best(r.tables)].name, 'items');
  // A bare array, and a list kept as an object of rows.
  assert.equal(IN.readText('[{"name":"Tarp","qty":1}]').tables[0].rows.length, 1);
  assert.equal(IN.readText('{"a":{"name":"Tarp"},"b":{"name":"Rope"},"c":{"name":"Whistle"}}').tables[0].rows.length, 3);
  assert.equal(IN.best([]), -1);
});

test('a backup of the app is not a list', () => {
  assert.deepEqual(IN.readText('{"app":"prep","format":1,"items":[]}'), { backup: true, tables: [] });
});

test('rows copied from a spreadsheet, a CSV file, and a table with no headings', () => {
  const tsv = IN.readText('Item\tQty\tWhere\nHead torch\t2\tBag 1\nHand radio\t1\tHome\n');
  assert.equal(tsv.kind, 'table');
  assert.deepEqual(tsv.tables[0].rows, [{ Item: 'Head torch', Qty: '2', Where: 'Bag 1' }, { Item: 'Hand radio', Qty: '1', Where: 'Home' }]);
  const csv = IN.readText('Name;Count\nTarp;1\nRope;4');
  assert.deepEqual(csv.tables[0].rows, [{ Name: 'Tarp', Count: '1' }, { Name: 'Rope', Count: '4' }]);
  const quoted = IN.readText('Item,Brand,Qty\n"Tarp, green",Northfold,1\nKettle,,1\n');
  assert.deepEqual(quoted.tables[0].rows, [{ Item: 'Tarp, green', Brand: 'Northfold', Qty: '1' }, { Item: 'Kettle', Brand: '', Qty: '1' }]);
  const bare = IN.readText('Tarp,1,blue\nRope,4,10 m\nWhistle,2,');
  assert.deepEqual(bare.tables[0].rows, [{ item: 'Tarp', quantity: '1', details: 'blue' }, { item: 'Rope', quantity: '4', details: '10 m' }, { item: 'Whistle', quantity: '2', details: '' }]);
  // A note with a comma here and there is still one thing a line.
  const note = IN.readText('Knife, folding\nTarp\nRope\nWhistle\nKettle');
  assert.equal(note.kind, 'lines');
  assert.equal(note.tables[0].rows[0].item, 'Knife, folding');
});

test('an .xlsx workbook: shared and inline text, numbers, gaps, and the sheet names', async () => {
  const sheet1 = '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="D1" t="s"><v>2</v></c></row>' +
    '<row r="2"><c r="A2" t="s"><v>3</v></c><c r="B2"><v>2</v></c><c r="C2" s="1"/><c r="D2" t="inlineStr"><is><t>Bag 1</t></is></c></row>' +
    '<row r="3"><c r="A3" t="str"><v>Tarp &amp; pegs</v></c><c r="B3"><v>1</v></c></row></sheetData></worksheet>';
  const shared = '<sst><si><t>Item</t></si><si><t>Qty</t></si><si><t>Where</t></si><si><r><t>Head </t></r><r><t xml:space="preserve">torch</t></r></si></sst>';
  const book = '<workbook><sheets><sheet name="Kit list" sheetId="1" r:id="rId1"/><sheet name="Empty" sheetId="2" r:id="rId2"/></sheets></workbook>';
  const rels = '<Relationships><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>';
  const buf = zip([['[Content_Types].xml', '<Types/>', false], ['xl/workbook.xml', book, true], ['xl/_rels/workbook.xml.rels', rels, true], ['xl/sharedStrings.xml', shared, true],
    ['xl/worksheets/sheet1.xml', sheet1, true], ['xl/worksheets/sheet2.xml', '<worksheet><sheetData/></worksheet>', false]]);
  const r = await IN.readXlsx(buf);
  assert.equal(r.tables.length, 1);
  assert.equal(r.tables[0].name, 'Kit list');
  assert.deepEqual(r.tables[0].rows, [{ Item: 'Head torch', Qty: '2', 'Column 3': '', Where: 'Bag 1' }, { Item: 'Tarp & pegs', Qty: '1', 'Column 3': '', Where: '' }]);
  await assert.rejects(IN.readXlsx(Buffer.from('not a workbook at all')));
});

test('order, serial and tracking numbers are left out, and so is anything about a vault', () => {
  assert.equal(IN.scrub('Kestrel R10 radio (as named on order #4411)'), 'Kestrel R10 radio');
  assert.equal(IN.scrub('Brightcell 2 TB drive (BC-2T00-X1), S/N 77A1B2C3D4'), 'Brightcell 2 TB drive (BC-2T00-X1)');
  assert.equal(IN.scrub('Farcall hub kit (Northshop order #990123)'), 'Farcall hub kit');
  assert.equal(IN.scrub('Arrived by DHL 1234567890, in good order'), 'Arrived, in good order');
  assert.equal(IN.scrub('Posted as RR123456789HK. Runs on two AA cells'), 'Posted. Runs on two AA cells');
  assert.equal(IN.scrub('Three slots; 60 g. The code for it is in the vault'), 'Three slots; 60 g.');
  assert.equal(IN.scrub('See the vault notes for where it is'), '');
  assert.equal(IN.scrub('Ask sam@example.org about the manual'), 'Ask about the manual');
  // What is not private stays as it is: a product code, a size, a count.
  assert.equal(IN.scrub('Guardfall purifier (SKU 20417); 3 L/min; 2 ordered, 1 arrived'), 'Guardfall purifier (SKU 20417); 3 L/min; 2 ordered, 1 arrived');
  assert.equal(IN.scrub(''), '');
});

test('a row is sorted by the words for the thing', () => {
  const is = (name, model, cat) => { const c = IN.classify(name, model || '', cat || ''); return c.out ? 'out:' + c.out : c.value; };
  const cases = [
    ['Power station', 'Voltrek 600', '', 's:station'], ['USB power bank', '', '', 's:powerbank'], ['Solar power bank', '', '', 's:powerbank'], ['Battery pack', 'Kestrel 10K', '', 's:powerbank'],
    ['Folding solar panel', 'Sunfold 60 W', '', 'k:power:solar'], ['Solar lantern', '', '', 'k:light:solarlight'], ['Head torch', '', '', 'k:light:headlamp'], ['Flashlight', '', '', 'k:light:torch'],
    ['Camping lantern', '', '', 'k:light:lantern'], ['Candles', '', '', 'k:light:candles'], ['AA batteries', 'Everlast', '', 'k:power:batteries'], ['Spare batteries for the scanner', '', '', 'k:power:batteries'],
    ['Rechargeable AAA', '', '', 'k:power:batteries'], ['Cell charger', 'Kestrel C2', '', 'k:power:cellcharger'], ['Battery fan', '', '', 'k:shelter:fan'], ['Torch', '2x AA, 300 lm', '', 'k:light:torch'],
    ['Charging cable', '', '', 'k:power:cables'], ['Tablet lead', 'USB-C cable 1 m', '', 'k:power:cables'], ['Car charger', '', '', 'k:power:carcharger'], ['Inverter', '', '', 'k:power:'],
    ['Pump purifier', 'Guardfall', '', 'k:water:filter'], ['Squeeze bottle', 'Trailsip microfilter', '', 'k:water:filter'], ['Water purification tablets', '', '', 'k:water:tablets'],
    ['Chlorine drops', '', '', 'k:water:tablets'], ['Hydration bladder', '', '', 'k:water:bottle'], ['Water bladder 20 L', '', '', 'k:water:jerry'], ['Bathtub water bladder', '', '', 'k:water:jerry'], ['Water bag', '', '', 'k:water:jerry'], ['Backpack bladder 2 L', '', '', 'k:water:bottle'], ['Jerry can 20 L', '', '', 'k:water:jerry'], ['Bucket', '', '', 'k:water:bucket'],
    ['Bucket toilet', '', '', 'k:hygiene:toilet'], ['Mineral water 1.5 L', '', '', 's:sealed'], ['Vacuum flask', '', '', 'k:cook:flask'],
    ['Tabletop stove', 'Hearthline Mini', '', 's:cassette'], ['Backpacking stove', '', '', 's:canister'], ['Stove', 'screws onto a canister', '', 's:canister'], ['Portable butane stove', '', '', 's:cassette'],
    ['Rocket stove', '', '', 's:wood'], ['Charcoal grill', '', '', 's:charcoal'], ['Spirit burner', '', '', 's:spirit'], ['Gas', 'Butane cans, 8 of them', '', 's:butane'], ['Gas canister 230 g', '', '', 's:fuel'],
    ['Cook set', '', '', 'k:cook:pot'], ['Kettle', '', '', 'k:cook:kettle'], ['Ferro rod', '', '', 'k:cook:lighter'], ['Can opener', '', '', 'k:cook:opener'],
    ['Satellite phone', 'Farcall S1', '', 'k:comms:'], ['Satellite messenger', 'Farcall M2', '', 'k:comms:satmsg'], ['Satellite internet dish', '', '', 'k:comms:satnet'], ['Laptop', 'Slate 16', 'Devices', 'k:comms:library'], ['Laptop cable', '', '', 'k:power:cables'], ['External SSD', '', '', 'k:comms:library'], ['Drone', '', '', 'k:comms:drone'], ['Battery charger', 'for AA and AAA', '', 'k:power:cellcharger'], ['Two-way radios', 'Relay T8', '', 'k:comms:walkie'], ['Shortwave receiver', '', '', 'k:comms:radio'], ['Hand-crank radio', '', '', 'k:comms:radio'],
    ['Paper map', '', '', 'k:comms:map'], ['Whistle', '', '', 'k:comms:whistle'], ['Old phone', '', '', 'k:comms:phone'], ['Notebook', '', '', 'k:comms:pen'],
    ['First aid kit', '', '', 'k:aid:firstaid'], ['First aid pouch', 'empty, belt mount', '', 'k:carry:pouch'], ['Money belt', '', '', 'k:carry:pouch'], ['N95 masks', '', '', 'k:aid:masks'], ['Tourniquet', '', '', 'k:aid:tourniquet'], ['Nitrile gloves', '', '', 'k:aid:gloves'],
    ['Thermometer', '', '', 'k:aid:thermometer'], ['Emergency blanket', '', '', 'k:shelter:foil'], ['Tent', '', '', 'k:shelter:tarp'], ['Sleeping bag', '', '', 'k:shelter:blanket'], ['Rain jacket', '', '', 'k:shelter:poncho'],
    ['Mosquito net', '', '', 'k:shelter:net'], ['Sun hat', '', '', 'k:shelter:hat'], ['Shemagh', '', '', 'k:shelter:neckwrap'], ['Wool socks', '', '', 'k:shelter:outfit'],
    ['Hunting knife', 'Ironwood 5', '', 'k:tools:multitool'], ['Pocket knife', '', '', 'k:tools:multitool'], ['Multitool', 'Forgeman Trek', '', 'k:tools:multitool'], ['Hatchet', '', '', 'k:tools:multitool'],
    ['Knife sheath', '', '', 'k:tools:toolparts'], ['Driver bits', 'Forgeman bit kit', 'Blades & tools', 'k:tools:toolparts'], ['Paracord 30 m', '', '', 'k:tools:cord'], ['Work gloves', '', '', 'k:tools:workgloves'],
    ['Duct tape', '', '', 'k:tools:tape'], ['Safety glasses', '', '', 'k:tools:eyewear'], ['Field watch', '', '', 'k:tools:watch'], ['Pliers', '', '', 'k:tools:wrench'],
    ['Fire extinguisher', '', '', 'k:tools:extinguisher'], ['Smoke alarm', '', '', 'k:tools:alarm'], ['Jump starter', '', '', 'k:tools:jumper'], ['Warning triangle', '', '', 'k:tools:triangle'],
    ['Bin bags', '', '', 's:toiletbag'], ['Hand sanitiser', '', '', 's:sanitiser'], ['Bar soap', '', '', 's:soap'], ['Wet wipes', '', '', 's:wipes'], ['Toilet rolls', '', '', 's:toiletpaper'],
    ['Rucksack (hers)', 'Ridgeline 40', '', 'k:carry:backpack'], ['Dry bag', '', '', 'k:carry:drybag'], ['Wallet', '', '', 'k:carry:'], ['Shoes', 'Hiking boots; sandals', '', 'k:carry:shoes'], ['Dog harness', '', '', 'k:carry:petcarrier'],
    ['Hand trolley', '', '', 'k:carry:trolley'], ['Tablet', 'Slate 11', 'Devices', 'k:other:'], ['Camera', '', '', 'k:other:'], ['House keys', 'second set', 'Home', 'k:other:'], ['Signal mirror', '', 'Comms & signals', 'k:comms:'],
    ['Pickup', 'Trailmaster X, diesel', 'Vehicles', 'out:vehicle'], ['Motorcycle', '', '', 'out:vehicle'], ['Bicycle pump', '', '', 'k:other:'], ['Car keys', '', 'Vehicles', 'k:other:'],
    ['Canned tuna', '', '', 'out:food'], ['Rice 10 kg', '', '', 'out:food'], ['Paracetamol', '', '', 'out:medicine'],
  ];
  for (const [name, model, cat, want] of cases) assert.equal(is(name, model, cat), want, `${name} / ${model}`);
});

test('the picker: every choice makes an item the app knows', () => {
  const all = IN.targets();
  assert.ok(all.length > 70);
  assert.equal(new Set(all.map(t => t.value)).size, all.length);
  for (const t of all) { const g = IN.target(t.value); assert.equal(g.value, t.value); assert.equal(g.label, t.label); assert.ok(g.set.area && g.set.type !== undefined, t.value); }
  assert.deepEqual(IN.target('k:light:torch').set, { area: 'power', type: 'light', kind: 'torch' });
  assert.deepEqual(IN.target('k:water:filter').set, { area: 'water', type: 'treatment', kind: 'filter' });
  assert.deepEqual(IN.target('k:tools:multitool').set, { area: 'kit', type: 'tools', kind: 'multitool' });
  assert.deepEqual(IN.target('s:cassette').set, { area: 'fuel', type: 'stove', kind: 'cassette' });
  assert.deepEqual(IN.target('k:tools:').set, { area: 'kit', type: 'tools', kind: '' });
  assert.equal(IN.target('nonsense').value, 'k:other:');
  assert.equal(IN.target('k:tools:nosuch').value, 'k:tools:');
});

test('figures come from the row itself, and are never made up', () => {
  assert.deepEqual(IN.figures('s:station', '1,152 Wh; AC out 1,800 W; 13 kg'), { cap: 1152, basis: 'Watt-hours as given in your list.', fig: '1,152 Wh' });
  assert.equal(IN.figures('s:station', '1.2 kWh').cap, 1200);
  assert.equal(IN.figures('s:station', 'Big and heavy').cap, undefined);
  const bank = IN.figures('s:powerbank', '10,000 mAh / 37 Wh (under the 100 Wh limit)');
  assert.equal(bank.cap, 37); assert.equal(bank.checkEveryMonths, 3); assert.equal(bank.fig, '37 Wh');
  const est = IN.figures('s:powerbank', '26,800 mAh');
  assert.equal(est.cap, 99); assert.match(est.basis, /estimate/); assert.doesNotMatch(est.basis, /0\.85/);     // the watt-hours stored, not cut
  assert.equal(IN.figures('k:water:filter', 'Purifier to a lab standard; 3 L/min; cartridge 5,000+ L (replace when flow drops below 1 L/min); 510 g').cap, 5000);
  assert.equal(IN.figures('k:water:filter', '0.1 micron; about 1.5 L/min; cartridge about 1,500 L.').cap, 1500);
  assert.equal(IN.figures('k:water:filter', 'Flow 2 L/min, 300 g').cap, undefined);
  assert.equal(IN.figures('k:water:filter', 'Filters 150 L a day').cap, undefined);      // a rate is not a life
  assert.deepEqual(IN.figures('s:sealed', 'Mineral water 1.5 L'), { cap: 1.5, unitSize: 1500, unit: 'ml', fig: '1.5 L' });
  assert.equal(IN.figures('s:sealed', 'Drinking water 600 ml').cap, 0.6);
  const can = IN.figures('s:butane', '227–250 g each; about 1–1.5 h each on full flame');
  assert.equal(can.unitSize, 250); assert.equal(can.cap, 60); assert.match(can.basis, /your list/);
  const std = IN.figures('s:butane', 'Butane cans');
  assert.equal(std.cap, 70); assert.equal(std.unitSize, 250); assert.match(std.basis, /standard figure/);
  assert.equal(IN.figures('s:butane', 'Small can, 125 g').cap, 35);
  assert.equal(IN.figures('s:butane', 'Burns 65 min').cap, 65);
  assert.deepEqual(IN.figures('k:tools:multitool', '2,048 Wh'), {});
});

test('how many: a number, a count in words, or not known', () => {
  assert.deepEqual(IN.quantity(2), { n: 2, sure: true });
  assert.deepEqual(IN.quantity('3'), { n: 3, sure: true });
  assert.deepEqual(IN.quantity('x4'), { n: 4, sure: true });
  assert.deepEqual(IN.quantity(null, '6 (3 twin packs)'), { n: 6, sure: true });
  assert.deepEqual(IN.quantity(null, '2 + 3 pairs'), { n: 5, sure: true });
  assert.deepEqual(IN.quantity('2?'), { n: 2, sure: false });
  assert.deepEqual(IN.quantity(null, 'Count (unverified)'), { n: null, sure: false });
  assert.deepEqual(IN.quantity('', ''), { n: null, sure: false });
  assert.deepEqual(IN.quantity('a few'), { n: null, sure: false });
});

test('where it is kept: a place named outright, a kind of place there is one of, or not sure', () => {
  const at = (text, ctx) => { const p = IN.placeFor(text, { ...CTX, ...(ctx || {}) }); return [p.loc, p.sure]; };
  assert.deepEqual(at('Home'), ['Home', true]);
  assert.deepEqual(at('bag 2, top pocket'), ['Bag 2', true]);
  assert.deepEqual(at('Home (unverified)'), ['Home', false]);
  assert.deepEqual(at('Home / car boot'), ['Home', true]);      // the first place named
  assert.deepEqual(at('Kitchen cupboard'), ['Home', true]);
  assert.deepEqual(at('In the boot'), ['Car', true]);
  assert.deepEqual(at('Packs'), ['Home', false]);      // two bags: which one is not known
  assert.deepEqual(at('Packs', { places: PLACES.slice(0, 2) }), ['Bag 1', true]);      // one bag: it is that one
  assert.deepEqual(at('Everyday carry'), ['Home', true]);      // on a person: kept with the gear at home, and the app asks who carries it
  assert.equal(IN.placeFor('EDC, left pocket', CTX).carry, true); assert.equal(IN.placeFor('Bag 1 pocket', CTX).carry, undefined); assert.equal(IN.placeFor('Home', CTX).carry, undefined);
  assert.deepEqual(at(''), ['Home', false]);
  assert.deepEqual(at('Packs', { unsureTo: 'Bag 2' }), ['Bag 2', false]);
  assert.deepEqual(at('Grab bag', { places: [{ name: 'Home', kind: 'home' }, { name: 'Work bag', kind: 'gethome' }] }), ['Work bag', true]);
});

test('the plan: what each row would do, with what the list was unsure of marked to confirm', () => {
  const table = IN.readText(JSON.stringify({ items: [
    { category: 'Power', item: 'Power station', model: 'Voltrek 1000 (Northshop order #55120)', specs: '1,152 Wh; 13 kg. Its code is in the vault notes', quantity: 1, location: 'Home' },
    { category: 'Power', item: 'USB power bank', model: 'Kestrel 10K', specs: '10,000 mAh / 37 Wh', quantity: 3, location: 'Packs (unverified)' },
    { category: 'Water', item: 'Pump purifier', model: 'Guardfall', specs: 'cartridge 5,000+ L', quantity: 1, location: 'Bag 1' },
    { category: 'Light', item: 'AA batteries', model: 'Everlast', specs: '', quantity: null, quantity_text: 'Count (unverified)', location: 'Home (sealed)' },
    { category: 'Vehicles', item: 'Pickup', model: 'Trailmaster X', quantity: 1, location: 'Car park' },
    { category: 'Tools', item: 'Pocket knife', model: 'Ironwood F3, S/N 99887766', quantity: 1, location: 'Everyday carry' },
    { category: 'Other', item: '', model: '', quantity: 1 },
    { category: 'Tools', item: 'Hatchet', model: '', quantity: 0, location: 'Home' },
  ] })).tables[0];
  const { entries } = IN.plan(table, CTX);
  assert.deepEqual(entries.map(e => [e.do, e.on, e.group, e.ask.join('+')]), [
    ['add', true, 'power', ''], ['add', true, 'power', 'place'], ['add', true, 'water', ''], ['add', true, 'power', 'qty'],
    ['out', false, 'out', ''], ['add', true, 'tools', ''], ['out', false, 'out', ''], ['add', false, 'tools', '']]);
  const [station, bank, filter, cells, car, knife, blank, hatchet] = entries;
  assert.deepEqual(station.item, { name: 'Power station', brand: '', model: 'Voltrek 1000', notes: '1,152 Wh; 13 kg.', qty: 1, location: 'Home', bestBefore: '', area: 'power', type: 'station', cap: 1152, basis: 'Watt-hours as given in your list.', spec: { g: 13000 } });      // its weight is a fact of the piece, read from the row's own words
  assert.equal(station.fig, '1,152 Wh · 13 kg');
  assert.equal(bank.item.cap, 37); assert.equal(bank.item.checkEveryMonths, 3); assert.equal(bank.item.location, 'Home'); assert.equal(bank.item.qty, 3);
  assert.equal(filter.item.cap, 5000); assert.equal(filter.item.kind, 'filter'); assert.equal(filter.label, 'Water filter');
  assert.equal(cells.item.qty, 1); assert.equal(cells.item.location, 'Home'); assert.deepEqual(cells.item.spec, { ctype: 'aa' }); assert.equal(cells.label, 'Spare batteries');
  assert.match(car.why, /place, not gear/);
  assert.equal(knife.item.model, 'Ironwood F3'); assert.equal(knife.carry, true); assert.equal(knife.item.location, 'Home'); assert.equal(station.carry, undefined);
  assert.equal(blank.why, 'No name');
  assert.match(hatchet.why, /none/);
  assert.deepEqual(IN.tally(entries), { add: 5, update: 0, out: 3, ask: 2 });
  assert.deepEqual(IN.grouped(entries).map(g => [g.id, g.entries.length]), [['water', 1], ['power', 3], ['tools', 2], ['out', 2]]);
  // With the private numbers kept, the row is as the list has it.
  const raw = IN.plan(table, { ...CTX, privacy: false }).entries;
  assert.equal(raw[0].item.model, 'Voltrek 1000 (Northshop order #55120)');
  assert.match(raw[0].item.notes, /vault/);
});

test('a household with one place is never asked where', () => {
  const solo = { places: [{ name: 'Home', kind: 'home' }], home: 'Home', unsureTo: 'Home' };
  assert.deepEqual(one({ item: 'Tarp', quantity: 1, location: 'Packs (unverified)' }, solo).ask, []);
  assert.deepEqual(one({ item: 'Tarp', quantity: '', location: '' }, solo).ask, ['qty']);
  assert.deepEqual(one({ item: 'Tarp', quantity: 1, location: 'Packs (unverified)' }).ask, ['place']);
});

test('a long model is cut at a word, and the rest goes to the notes', () => {
  const e = one({ item: 'Tablet', model: 'Slate 11-inch Air, K4 chip, 16 GB memory, 512 GB, matte, Storm Blue (built to order), cover until 2031', specs: '480 g' });
  assert.equal(e.item.model, 'Slate 11-inch Air, K4 chip, 16 GB memory, 512 GB, matte');
  assert.equal(e.item.notes, 'Storm Blue (built to order), cover until 2031. 480 g');
  assert.ok(e.item.model.length <= 60);
});

test('a model is never cut inside a bracket', () => {
  const e = one({ item: 'Bit set', model: "Forgeman Bit Kit (shown as 'Bit Kit 1, Yellow' on the parcel label)" });
  assert.equal(e.item.model, 'Forgeman Bit Kit');
  assert.equal(e.item.notes, "(shown as 'Bit Kit 1, Yellow' on the parcel label)");
});

test('what is already logged is filled in or left alone, never doubled', () => {
  const have = [
    { id: 'a', area: 'power', type: 'station', name: 'Power station', brand: '', model: '', location: 'Home', qty: 1, cap: 1152 },
    { id: 'b', area: 'power', type: 'powerbank', name: 'Power bank 20,000 mAh', brand: '', model: '', location: 'Bag 1', qty: 1, cap: 63 },
    { id: 'c', area: 'power', type: 'powerbank', name: 'Power bank 20,000 mAh', brand: '', model: '', location: 'Bag 2', qty: 1, cap: 63 },
    { id: 'd', area: 'kit', type: 'tools', kind: 'multitool', name: 'Knife or multitool', brand: 'Forgeman', model: 'Arc', location: 'Home', qty: 1 },
    { id: 'e', area: 'kit', type: 'carry', kind: '', name: 'Wallet', brand: '', model: '', location: 'Home', qty: 1 },
    { id: 'f', area: 'power', type: 'light', kind: 'torch', name: 'Torch', brand: '', model: '', location: 'Home', qty: 1, deleted: true },
  ];
  const table = { cols: ['item', 'model', 'quantity', 'location'], rows: [
    { item: 'Power station', model: 'Voltrek 1000', quantity: 1, location: 'Home' },               // the one logged without a name: filled in
    { item: 'Power station', model: 'Voltrek 600', quantity: 1, location: 'Home' },                // a second one: added
    { item: 'USB power bank', model: 'Kestrel 26K', quantity: 3, location: 'Packs' },              // two logged, which is which is not known: left out
    { item: 'USB power bank', model: 'Kestrel 10K', quantity: 1, location: 'Bag 2' },              // the one in that bag: filled in
    { item: 'Multitool', model: 'Forgeman Arc', quantity: 1, location: 'Home' },                   // logged by that name already
    { item: 'Multitool', model: 'Forgeman Trek', quantity: 1, location: 'Home' },                  // another piece
    { item: 'Wallet', model: '', quantity: 1, location: 'Home' },                                  // the same thing, by name
    { item: 'Torch', model: 'Lumora T1', quantity: 1, location: 'Home' },                          // the torch logged before was deleted
  ] };
  const { entries } = IN.plan(table, { ...CTX, items: have });
  assert.deepEqual(entries.map(e => [e.do, e.on, e.target]), [['update', true, 'a'], ['add', true, null], ['add', false, null], ['update', true, 'c'], ['add', false, null], ['add', true, null], ['add', false, null], ['add', true, null]]);
  assert.match(entries[2].why, /2 of this kind/);
  assert.match(entries[4].why, /Already logged/);
  assert.deepEqual(entries[0].ask, []);
  assert.deepEqual(IN.tally(entries), { add: 3, update: 2, out: 3, ask: 0 });
});

test('changing what a row is reads its figures again', () => {
  const e = one({ item: 'Big battery box', model: 'Voltrek 600', specs: '640 Wh', quantity: 1, location: 'Home' });
  assert.equal(e.value, 'k:other:'); assert.equal(e.item.cap, null); assert.equal(e.item.area, 'kit');
  IN.retarget(e, 's:station');
  assert.equal(e.group, 'power'); assert.equal(e.label, 'Power station'); assert.equal(e.item.cap, 640); assert.equal(e.item.type, 'station'); assert.equal(e.item.kind, undefined);
  IN.retarget(e, 'k:tools:tape');
  assert.deepEqual([e.item.area, e.item.type, e.item.kind, e.item.cap, e.fig], ['kit', 'tools', 'tape', null, '']);
});

test('something that holds water says its litres, or is asked for them', () => {
  assert.deepEqual(IN.figures('k:water:bottle', 'Hydration bladder 3 L'), { holdsL: 3, fig: '3 L each' });
  assert.equal(IN.figures('k:water:bottle', 'Bottle, 750 ml').holdsL, 0.75);
  assert.equal(IN.figures('k:water:jerry', 'Jerry can 20 litres').holdsL, 20);
  assert.deepEqual(IN.figures('k:water:bottle', 'Soft bottles, likely 1–3 L'), {});      // a range is not a size
  assert.deepEqual(IN.figures('k:water:bottle', 'Fills at 2 L/min'), {});
  const known = one({ item: 'Jerry can 20 L', quantity: 2, location: 'Home' }), asked = one({ item: 'Hydration bladder', quantity: 2, location: 'Bag 1' });
  assert.equal(known.item.holdsL, 20); assert.deepEqual(known.ask, []); assert.equal(known.fig, '20 L each');
  assert.equal(asked.item.holdsL, undefined); assert.deepEqual(asked.ask, ['litres']);
  IN.retarget(asked, 'k:tools:tape'); assert.deepEqual(asked.ask, []);
  IN.retarget(asked, 'k:water:bucket'); assert.deepEqual(asked.ask, ['litres']);
});

test('a piece already logged under other wording is not added twice', () => {
  const have = [
    { id: 'a', area: 'power', type: 'station', brand: 'Voltrek', model: 'Summit 3 Pro', name: 'Power station', cap: 1500, qty: 2, location: 'Home' },
    { id: 'b', area: 'power', type: 'powerbank', brand: 'Kestrel', model: 'PB150', name: 'Power bank', qty: 2, location: 'Home' },
  ];
  const same = one({ item: 'Portable power station', model: 'Voltrek SUMMIT 3 Pro (VT-S3P), with care plan', specs: '1,500 Wh', quantity: 2, location: 'Home' }, { items: have });
  assert.equal(same.on, false); assert.equal(same.do, 'add'); assert.match(same.why, /Looks like the Voltrek Summit 3 Pro you have logged/);
  const bySize = one({ item: 'Power station', model: 'Summit three', specs: '1500Wh', quantity: 1, location: 'Home' }, { items: have });
  assert.equal(bySize.on, false);
  const byCode = one({ item: 'Power bank', model: 'Kestrel PB150 (carbon)', quantity: 2, location: 'Home' }, { items: have });
  assert.equal(byCode.on, false); assert.match(byCode.why, /Kestrel PB150/);
  // Another size, or the same maker with another model, is another piece.
  assert.equal(one({ item: 'Power station', model: 'Voltrek Summit 3', specs: '700 Wh', quantity: 1, location: 'Home' }, { items: have }).on, true);
  assert.equal(one({ item: 'Power bank', model: 'Kestrel Mini', quantity: 1, location: 'Home' }, { items: have }).on, true);
});

test('what makes water safe is sorted by what it stops, and a purifier only on its proof', () => {
  const kind = row => { const e = one({ quantity: 1, location: 'Home', ...row }); return [e.item.type, e.item.kind]; };
  assert.deepEqual(kind({ item: 'Squeeze water filter' }), ['treatment', 'filter']);
  assert.deepEqual(kind({ item: 'Water purifier pump', model: 'Guardfall' }), ['treatment', 'filter']);                  // "purifier" alone is a word on a box
  assert.deepEqual(kind({ item: 'Water purifier pump', model: 'Guardfall', specs: 'NSF P231; cartridge 10,000 L' }), ['treatment', 'purifier']);
  assert.deepEqual(kind({ item: 'Purifier bottle', specs: 'removes viruses, bacteria and cysts' }), ['treatment', 'purifier']);
  assert.deepEqual(kind({ item: 'Purifier bottle', specs: 'does not remove viruses' }), ['treatment', 'filter']);
  assert.deepEqual(kind({ item: 'Purifier bottle', specs: 'bacteria and cysts, not rated for viruses' }), ['treatment', 'filter']);
  assert.deepEqual(kind({ item: 'UV water steriliser pen' }), ['treatment', 'uv']);
  assert.deepEqual(kind({ item: 'Chlorine tablets for water' }), ['treatment', 'tablets']);
  assert.notDeepEqual(kind({ item: 'UV torch' }), ['treatment', 'uv']); assert.notDeepEqual(kind({ item: 'UV marker pen' }), ['treatment', 'uv']);
  const p = one({ item: 'Water purifier pump', specs: 'NSF P231; cartridge 10,000 L', quantity: 1, location: 'Home' });
  assert.equal(p.item.cap, 10000); assert.equal(p.label, 'Purifier (viruses too)'); assert.equal(p.fig, 'treats 10,000 L');
  assert.ok(IN.targets().some(t => t.value === 'k:water:purifier') && IN.targets().some(t => t.value === 'k:water:uv'));
});

test('a plain note becomes a plan too', () => {
  const t = IN.readText('2 x head torch\nhand radio\nwater filter x2\ntarp (1)\nrice 10 kg').tables[0];
  const { entries } = IN.plan(t, CTX);
  assert.deepEqual(entries.map(e => [e.item.name, e.value || e.do, e.item.qty === undefined ? null : e.item.qty, e.ask.join('+')]),
    [['head torch', 'k:light:headlamp', 2, 'place'], ['hand radio', 'k:comms:radio', 1, 'qty+place'], ['water filter', 'k:water:filter', 2, 'place'], ['tarp', 'k:shelter:tarp', 1, 'place'], ['rice 10 kg', 'out', null, '']]);
});

test('what stops a bleed is named in plain words, before the first-aid kit takes "trauma"', () => {
  const is = name => IN.classify(name, '', '').value;
  assert.equal(is('Israeli bandage 6 inch'), 'k:aid:pressure'); assert.equal(is('Emergency trauma dressing'), 'k:aid:pressure');
  assert.equal(is('Vented chest seal twin pack'), 'k:aid:chestseal'); assert.equal(is('Trauma shears'), 'k:aid:shears');
  assert.equal(is('Hemostatic gauze z-fold'), 'k:aid:gauze'); assert.equal(is('Compressed gauze'), 'k:aid:gauze'); assert.equal(is('Splint 36 inch'), 'k:aid:splint');
  assert.equal(is('Trauma kit'), 'k:aid:firstaid'); assert.equal(is('First aid kit'), 'k:aid:firstaid'); assert.equal(is('Tourniquet'), 'k:aid:tourniquet');
});
