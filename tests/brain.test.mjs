import test from 'node:test';
import assert from 'node:assert/strict';
import * as BR from '../js/brain.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test('a call is costed from what the reply reports, at the published prices, and a model with no price costs nothing known', () => {
  const u = BR.usageOf({ input_tokens: 5000, cache_read_input_tokens: 1000, output_tokens: 2000, server_tool_use: { web_search_requests: 2 } });
  assert.deepEqual(u, { in: 6000, out: 2000, searches: 2 });
  near(BR.cost('claude-sonnet-5-5', u), (6000 * 2 + 2000 * 10) / 1e6 + 0.02);
  near(BR.cost('claude-opus-5-5', { in: 50000, out: 15000 }), 0.5);                 // the docs' own worked example, less its runtime
  near(BR.cost('claude-haiku-5-5', { in: 100000, out: 1000 }), (100000 * 0.1 + 1000 * 0.5) / 1e6);
  near(BR.cost('claude-haiku-5-5', { in: 100001, out: 1000 }), (100001 * 0.5 + 1000 * 2.5) / 1e6);      // a long prompt pays the higher prices
  assert.equal(BR.cost('some-other-model', u), null); assert.deepEqual(BR.usageOf(null), { in: 0, out: 0, searches: 0 });
  assert.equal(BR.usd(0.004), 'under $0.01'); assert.equal(BR.usd(0.034), '$0.03'); assert.equal(BR.usd(1.2), '$1.20'); assert.equal(BR.usd(null), ''); assert.equal(BR.usd(0), '$0.00');
});

test('an estimate comes from the household\'s own last runs when there are any, and says when it cannot know', () => {
  const rough = BR.estimate({ model: 'claude-sonnet-5-5', chars: 9000 });
  assert.equal(rough.basis, 'rough'); assert.equal(rough.in, 3000); assert.equal(rough.out, 3000); assert.equal(rough.tokens, 6000); near(rough.usd, (3000 * 2 + 3000 * 10) / 1e6); assert.equal(rough.unsure, false);
  assert.equal(BR.estimate({ model: 'claude-sonnet-5-5', chars: 900, images: 2 }).unsure, true);      // photos cannot be sized ahead
  const hist = BR.estimate({ model: 'claude-sonnet-5-5', chars: 9000, images: 2, history: [{ in: 4000, out: 1000 }, { in: 6000, out: 2000 }, { in: 0, out: 0 }] });
  assert.equal(hist.basis, 'history'); assert.equal(hist.in, 5000); assert.equal(hist.out, 1500); assert.equal(hist.unsure, false);
  assert.equal(BR.estimate({ model: 'x', chars: 300 }).usd, null);
});

test('the ledger counts a month and starts again in the next', () => {
  let L = BR.addUse(null, { at: '2026-12-02T10:00:00Z', in: 100, out: 50, searches: 0, usd: 0.01 });
  L = BR.addUse(L, { at: '2026-12-30T10:00:00Z', in: 200, out: 60, searches: 3, usd: null });
  assert.deepEqual(L, { ym: '2026-12', calls: 2, in: 300, out: 110, searches: 3, usd: 0.01, unpriced: 1 });
  assert.deepEqual(BR.addUse(L, { at: '2027-01-01T00:00:01Z', in: 1, out: 1, usd: 0.5 }), { ym: '2027-01', calls: 1, in: 1, out: 1, searches: 0, usd: 0.5, unpriced: 0 });
});

test('no call goes without a yes: every call is asked, unless it is small and small calls are allowed, or its own screen confirmed it', () => {
  const led = { ym: '2026-12', usd: 1 }, est = { tokens: 6000, usd: 0.04, unsure: false }, g = o => BR.gate({ ledger: led, cap: 5, est, mode: 'ask', single: true, confirmed: false, ym: '2026-12', ...o });
  assert.deepEqual(g({}), { ok: true, ask: true, why: '' });
  assert.equal(g({ mode: 'small' }).ask, false);
  assert.equal(g({ mode: 'small', single: false }).ask, true);                                     // a batch always asks
  assert.equal(g({ mode: 'small', est: { tokens: BR.SMALL + 1, usd: 0.1 } }).ask, true);          // not small
  assert.equal(g({ mode: 'small', est: { tokens: 500, usd: null, unsure: true } }).ask, true);     // photos not sized yet: ask
  assert.equal(g({ confirmed: true }).ask, false);
});

test('the cap is a hard stop: nothing goes once it is reached, or when a call would pass it, whatever was confirmed', () => {
  const est = { tokens: 6000, usd: 0.5 }, g = (usd, o) => BR.gate({ ledger: { ym: '2026-12', usd }, cap: 5, est, mode: 'small', single: true, confirmed: true, ym: '2026-12', ...o });
  assert.deepEqual(g(5), { ok: false, ask: false, why: 'cap' });
  assert.deepEqual(g(4.6), { ok: false, ask: false, why: 'over' });
  assert.equal(g(4.4).ok, true);
  assert.equal(g(50, { cap: 0 }).ok, true);                                                         // no cap set
  assert.equal(g(50, { ym: '2027-01' }).ok, true);                                                  // last month's spending is not this month's
  assert.equal(g(4.9, { est: { tokens: 10, usd: null } }).ok, true);                                // a cost that is not known cannot be weighed: only the reached cap stops it
  assert.equal(BR.crossed(3.9, 4.0, 5), true); assert.equal(BR.crossed(4.0, 4.5, 5), false); assert.equal(BR.crossed(1, 9, 0), false);
});

test('place names stay on the phone: each goes out as a stand-in and comes back as itself', () => {
  const kind = l => ({ Flat: 'home', 'Sam bag': 'bag', 'Lee bag': 'bag', Car: 'vehicle', Cabin: 'safehouse', Shed: 'storage' })[l] || 'other';
  const A = BR.aliasMap(['Flat', 'Sam bag', 'Lee bag', 'Car', 'Cabin', 'Shed'], kind);
  assert.deepEqual(A.of, { Flat: 'Home', 'Sam bag': 'Bag 1', 'Lee bag': 'Bag 2', Car: 'Vehicle 1', Cabin: 'Safe house 1', Shed: 'Place 1' });
  const sent = BR.swap('kept at Sam bag | Car charger kept at Car | Carry it. Locations: Flat, Sam bag, Lee bag, Car.', A.out);
  assert.equal(sent, 'kept at Bag 1 | Vehicle 1 charger kept at Vehicle 1 | Carry it. Locations: Home, Bag 1, Bag 2, Vehicle 1.');
  assert.ok(!/Sam|Lee|Flat/.test(sent));
  assert.equal(BR.swap('Move it from Bag 1 to Vehicle 1. Bag 12 is not a place.', A.back), 'Move it from Sam bag to Car. Bag 12 is not a place.');
  // a place already called by its stand-in needs no swap, and a swap never chains
  const B = BR.aliasMap(['Home', 'Bag 2', 'Bag 1'], l => (l === 'Home' ? 'home' : 'bag'));
  assert.deepEqual(B.of, { Home: 'Home', 'Bag 2': 'Bag 1', 'Bag 1': 'Bag 2' }); assert.equal(BR.swap('Bag 1 and Bag 2', B.out), 'Bag 2 and Bag 1');
  assert.equal(BR.swap('nothing to swap', []), 'nothing to swap');
});

test('a briefing may quote the app\'s numbers and none of its own', () => {
  const facts = 'Water 0.7 days. Food 12.8 days. Power 151 days. Mission: Water for 3 days, + 26.7 L. 2 adults.';
  assert.equal(BR.numbersOk('Water lasts 0.7 days; add 26.7 L.', facts), true);
  assert.equal(BR.numbersOk('Buy 40 L of water.', facts), false);
  assert.equal(BR.numbersOk('No numbers here.', facts), true);
  assert.deepEqual(BR.cleanBrief({ line: 'Water is the gap: 0.7 days against 12.8 of food', points: ['Add 26.7 L first.', 'Store 100 L more.', '  Food is fine  at 12.8 days. ', 'x', 'y'] }, facts),
    { line: 'Water is the gap: 0.7 days against 12.8 of food.', points: ['Add 26.7 L first.', 'Food is fine at 12.8 days.', 'x'] });
  assert.equal(BR.cleanBrief({ line: 'You have 5 days of water.' }, facts), null); assert.equal(BR.cleanBrief({}, facts), null); assert.equal(BR.cleanBrief(null, facts), null);
  assert.equal(BR.mark('a'), BR.mark('a')); assert.notEqual(BR.mark('a'), BR.mark('b'));
});

test('1.96.4: names are swapped with no look-behind, so every phone can do it', async () => {
  const B = await import('../js/brain.js'), src = (await import('node:fs')).readFileSync(new URL('../js/brain.js', import.meta.url), 'utf8');
  assert.equal(src.includes('(?<'), false);
  const pairs = [['Loft', 'Place 1'], ['Go bag', 'Bag 1'], ['Van', 'Car']];
  assert.equal(B.swap('Loft, Go bag and Van. Lofty Vans stay. (Van) Go bag', pairs), 'Place 1, Bag 1 and Car. Lofty Vans stay. (Car) Bag 1');
  assert.equal(B.swap('Van', pairs), 'Car'); assert.equal(B.swap('Van Van', pairs), 'Car Car'); assert.equal(B.swap('MiniVan', pairs), 'MiniVan');
});

test('1.96.4: the review is told that health supplies are held back on purpose, and how mains power is counted', async () => {
  const A = await import('../js/advisor.js'), src = (await import('node:fs')).readFileSync(new URL('../js/advisor.js', import.meta.url), 'utf8');
  assert.match(A.REVIEW_SYSTEM, /Health supplies .* left out of what you are given, on purpose.*never report them as missing/);
  assert.equal(src.includes('15% a wall plug'), false); assert.equal(src.includes('the tenth that making mains power loses'), true);
});
