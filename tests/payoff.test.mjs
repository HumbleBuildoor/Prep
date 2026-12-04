import test from 'node:test';
import assert from 'node:assert/strict';
import * as PO from '../js/payoff.js';

const base = { rank: { n: 3, name: 'Holder' }, pct: 40, next: 'Ready to leave', days: { water: 4.1, food: 6, power: null }, ways: { treat: { n: 1, to: 'to make water safe' }, light: { n: 2, to: 'to light the home' } },
  things: { home: { level: 2, name: 'Home' }, 'loc:Bag 1': { level: 0, name: 'Bag 1' } }, slots: { have: 3, of: 14 }, set: { n: 0, name: '' }, worn: 0, safeL: 0, caps: { have: 4, of: 12 }, pieces: 6, items: 20, confirm: 0, drafts: 2 };
const after = over => ({ ...base, ...over });
const heads = (a, b) => PO.diff(a, b).map(c => c.head);

test('nothing changed says nothing, and a change for the worse is not a payoff', () => {
  assert.deepEqual(PO.diff(base, base), []); assert.deepEqual(PO.diff(null, base), []);
  assert.deepEqual(PO.diff(base, after({ days: { water: 2, food: 6, power: null }, pct: 10, pieces: 5, slots: { have: 2, of: 14 } })), []);
  assert.equal(PO.size([], base, base), ''); assert.equal(PO.line([]), null);
});

test('each figure that moves is said in the terms that matter, the weightiest first', () => {
  const b = after({ rank: { n: 4, name: 'Ranger' }, pct: 5, days: { water: 6.3, food: 6, power: 9 }, ways: { treat: { n: 2, to: 'to make water safe' }, light: { n: 2, to: 'to light the home' } },
    things: { home: { level: 2, name: 'Home' }, 'loc:Bag 1': { level: 1, name: 'Bag 1' } }, slots: { have: 9, of: 14 }, set: { n: 2, name: 'Basic set' }, caps: { have: 9, of: 12 }, pieces: 40, items: 54, safeL: 1000 });
  const ch = PO.diff(base, b);
  assert.deepEqual(ch.map(c => c.id), ['rank', 'thing:loc:Bag 1', 'water', 'power', 'ways:treat', 'set', 'slots', 'caps', 'pieces']);
  assert.deepEqual(ch.map(c => c.head), ['Rank up: Ranger', 'Bag 1 reached level 1', '2.2 more days of drinking water with the taps off', 'Power is on the board', 'Another way to make water safe',
    'Loadout set: Basic set', '6 more slots of your loadout filled', 'Your gear now covers 9 of 12 jobs', '34 pieces of gear logged']);
  assert.deepEqual(ch.map(c => c.fig), ['Rank 3 → 4', 'Level 0 → 1', '4.1 → 6.3 d', '– → 9 d', '1 → 2 ways', 'None → Basic set', '3 → 9 of 14', '4 → 9', '6 → 40']);
  assert.deepEqual(ch.map(c => c.key), ['rank', '', 'water', 'power', '', '', '', '', '']);
  assert.equal(PO.size(ch, base, b), 'big');
});

test('small things are a line, and the words fit the size of the change', () => {
  assert.deepEqual(heads(base, after({ days: { water: 5.1, food: 6, power: null } })), ['1 more day of drinking water with the taps off']);
  assert.deepEqual(heads(base, after({ days: { water: 400, food: 6, power: null } })), ['Drinking water now lasts past a year']);
  assert.deepEqual(heads(base, after({ days: { water: 4.12, food: 6, power: null } })), []);                       // too small to say
  assert.deepEqual(heads(base, after({ pct: 55 })), ['15% closer to Ready to leave']);
  assert.deepEqual(heads(base, after({ ways: { ...base.ways, drink: { n: 1, to: 'to get drinking water' } } })), ['You now have a way to get drinking water']);
  assert.deepEqual(heads(base, after({ safeL: 50 })), ['You can now make found water safe to drink']);
  assert.deepEqual(heads({ ...base, safeL: 50 }, after({ safeL: 75 })), ['25 L more water you can make safe']);
  assert.deepEqual(PO.diff({ ...base, safeL: 2000 }, after({ safeL: 12000 })).map(c => [c.head, c.fig]), [['10,000 L more water you can make safe', '2,000 → 12,000 L']]);
  assert.deepEqual(heads(base, after({ worn: 1 })), ['1 more carried on you']);
  assert.deepEqual(heads({ ...base, confirm: 5 }, after({ confirm: 2, drafts: 0 })), ['3 fewer to confirm', '2 fewer needing details']);
  const one = PO.diff(base, after({ pct: 55, pieces: 7, items: 21 }));
  assert.equal(PO.size(one, base, after({ items: 21 })), 'line');
  assert.deepEqual(PO.line(one), { head: '15% closer to Ready to leave', fig: '40% → 55% · +1 more' });
});

test('what is big: a rank, a level, three weighty figures, or a batch that moved something', () => {
  const big = (over, items) => PO.size(PO.diff(base, after(over)), base, after({ ...over, items: items ?? base.items }));
  assert.equal(big({ rank: { n: 4, name: 'Ranger' } }), 'big');
  assert.equal(big({ things: { ...base.things, home: { level: 3, name: 'Home' } } }), 'big');
  assert.equal(big({ days: { water: 5, food: 7, power: 2 } }), 'big');
  assert.equal(big({ days: { water: 5, food: 6, power: null }, pct: 44 }), 'line');
  assert.equal(big({ pieces: 12 }, 26), 'big');                       // six things logged at once
  assert.equal(big({ pieces: 7 }, 21), 'line');
});

test('logged and nothing moved: said plainly, with what the next rank waits on', () => {
  assert.equal(PO.size([], base, after({ items: 21 })), 'none');
  assert.equal(PO.nothing(base), 'Logged. It moves no number yet: your next rank waits on Ready to leave.');
  assert.equal(PO.nothing({}), 'Logged. It moves no number yet.');
});

test('bookkeeping alone is said as it is: logged, and no day or rank moved', () => {
  assert.equal(PO.quiet(PO.diff(base, after({ pieces: 7, items: 21 }))), true);
  assert.equal(PO.quiet(PO.diff({ ...base, confirm: 3 }, after({ confirm: 1 }))), true);
  assert.equal(PO.quiet(PO.diff(base, after({ pieces: 7, pct: 50 }))), false);
  assert.equal(PO.quiet([]), false);
});

test('a part of water that climbs is named by its band, or by its rung within a band', () => {
  const w = (safe, tn, rung) => ({ parts: { safe: { tier: safe, tierName: tn, rung, name: 'Make safe' }, fetch: { tier: 1, tierName: 'Makeshift', rung: 'Knowing where to go', name: 'Fetch' } } });
  const ch = PO.diff({ ...base, water: w(1, 'Makeshift', 'A pot and a stove') }, after({ water: w(3, 'Essential', 'Every kind of germ, two ways') }));
  assert.deepEqual(ch.map(c => [c.head, c.fig]), [['Make safe is now Essential', 'Makeshift → Essential']]);
  const same = PO.diff({ ...base, water: w(2, 'Essential', 'Chlorine, a UV pen or a purifier') }, after({ water: w(3, 'Essential', 'Every kind of germ, two ways') }));
  assert.deepEqual(same.map(c => [c.id, c.head, c.fig]), [['wpart:safe', 'Make safe: every kind of germ, two ways', 'Essential']]);
  const up = PO.diff({ ...base, water: w(0, '', '') }, after({ water: w(1, 'Makeshift', 'A pot and a stove') }));
  assert.deepEqual(up.map(c => [c.id, c.head, c.fig, c.key]), [['wpart:safe', 'Make safe is now Makeshift', 'None → Makeshift', '']]);
  assert.deepEqual(PO.diff({ ...base, water: w(3, 'Essential', 'x') }, after({ water: w(2, 'Essential', 'y') })), []);
});

test('a pillar in three parts: the share of Essential, the line itself, the extra mile and the Grail are each said', () => {
  const t = (rank, name, pct, xm = 0, grail = 0) => ({ three: { water: { rank, name, pct, xm, grail, label: 'Water' }, health: { rank: 1, name: 'Under the line', pct: 40, xm: 0, grail: 0, label: 'Health' } } });
  const pick = (a, b) => PO.diff({ ...base, ...a }, after(b)).filter(c => /^(three|ess|xm|grail):/.test(c.id)).map(c => [c.id, c.w, c.head, c.fig, c.key]);
  assert.deepEqual(pick(t(1, 'Under the line', 40), t(1, 'Under the line', 71)), [['ess:water', 37, 'Water: 71% of Essential', '40% → 71%', 'water']]);
  // Reaching the line is a moment of its own: it is said once, and the share is not said beside it.
  assert.deepEqual(pick(t(1, 'Under the line', 85), t(2, 'Essential', 100)), [['three:water', 86, 'Water: Essential, the line', 'Under the line → Essential', 'water']]);
  assert.equal(PO.size(PO.diff({ ...base, ...t(1, 'Under the line', 85) }, after(t(2, 'Essential', 100))), base, base), 'big');
  assert.deepEqual(pick(t(2, 'Essential', 100, 1, 0), t(2, 'Essential', 100, 3, 1)), [['grail:water', 39, 'Water: closer to the Grail', '0 → 1', 'water'], ['xm:water', 38, 'Water: 2 steps of the extra mile', '1 → 3', 'water']]);
  assert.deepEqual(pick(t(2, 'Essential', 100, 3, 1), t(2, 'Essential', 100, 4, 1)), [['xm:water', 38, 'Water: a step of the extra mile', '3 → 4', 'water']]);
  assert.deepEqual(pick(t(2, 'Essential', 100, 4, 3), t(3, 'Grail', 100, 4, 4)), [['three:water', 88, 'Water: the Grail', 'Essential → Grail', 'water']]);
  assert.deepEqual(pick(t(0, '', 0), t(1, 'Under the line', 12)), [['ess:water', 37, 'Water: 12% of Essential', '0% → 12%', 'water']]);
  // A pillar that is not one of the three readouts carries no key; a fall is not a payoff; a first reading says nothing.
  const h = (rank, pct) => ({ three: { health: { rank, name: rank === 2 ? 'Essential' : 'Under the line', pct, xm: 0, grail: 0, label: 'Health' } } });
  assert.deepEqual(pick(h(1, 40), h(2, 100)), [['three:health', 86, 'Health: Essential, the line', 'Under the line → Essential', '']]);
  assert.deepEqual(pick(t(2, 'Essential', 100, 2), t(1, 'Under the line', 90, 0)), []);
  assert.deepEqual(pick({}, t(2, 'Essential', 100, 2)), []);
});

test('health and hygiene: the days and a part that climbs are each said, each pillar on its own', () => {
  const h = (days, parts) => ({ days, parts });
  const a = after({ health: h(4, { med: { tier: 1, tierName: 'Makeshift', rung: 'Some ahead', name: 'Medicine' }, aid: { tier: 2, tierName: 'Essential', rung: 'A first-aid kit at home', name: 'First aid' } }), hygiene: h(3, { toilet: { tier: 0, tierName: '', rung: '', name: 'Toilet' } }) });
  const b = after({ health: h(9, { med: { tier: 3, tierName: 'Essential', rung: 'Never under your rank, and a list', name: 'Medicine' }, aid: { tier: 3, tierName: 'Essential', rung: 'In date, and one person trained', name: 'First aid' } }), hygiene: h(7.5, { toilet: { tier: 2, tierName: 'Essential', rung: 'Bags and something that soaks up', name: 'Toilet' } }) });
  const up = PO.diff(a, b).map(c => [c.id, c.head, c.fig]);
  assert.deepEqual(up.filter(x => /^(health|hpart:)/.test(x[0])), [['health', '5 more days your daily medicine lasts', '4 → 9 d'], ['hpart:med', 'Medicine is now Essential', 'Makeshift → Essential'], ['hpart:aid', 'First aid: in date, and one person trained', 'Essential']]);
  assert.deepEqual(up.filter(x => /^(hygiene|ypart:)/.test(x[0])), [['hygiene', '4.5 more days your toilet lasts with no tap', '3 → 7.5 d'], ['ypart:toilet', 'Toilet is now Essential', 'None → Essential']]);
  assert.deepEqual(PO.diff(a, a), []);
  // a part that no longer applies, or falls, is not a payoff
  assert.deepEqual(PO.diff(b, a), []);
});
