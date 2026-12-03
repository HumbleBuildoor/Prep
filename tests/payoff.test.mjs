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

test('the four parts of water, and the grade of the whole, are said when they rise', () => {
  const w = (grade, name, safe, tn) => ({ grade, name, parts: { safe: { tier: safe, tierName: tn, name: 'Make safe' }, fetch: { tier: 1, tierName: 'Improvised', name: 'Fetch' } } });
  const ch = PO.diff({ ...base, water: w(1, 'Improvised', 1, 'Improvised') }, after({ water: w(1, 'Improvised', 3, 'Rated') }));
  assert.deepEqual(ch.map(c => [c.head, c.fig]), [['Make safe is now Rated', 'Improvised → Rated']]);
  const up = PO.diff({ ...base, water: w(0, '', 0, '') }, after({ water: w(1, 'Improvised', 1, 'Improvised') }));
  assert.deepEqual(up.map(c => [c.id, c.head, c.fig, c.key]), [['wgrade', 'Water grade: Improvised', 'None → Improvised', 'water'], ['wpart:safe', 'Make safe is now Improvised', 'None → Improvised', '']]);
  assert.deepEqual(PO.diff({ ...base, water: w(2, 'Basic', 3, 'Rated') }, after({ water: w(1, 'Improvised', 2, 'Basic') })), []);
});

test('health and hygiene: the days, the grade and a part that rises are each said, each pillar on its own; a first reading with no grade says no grade', () => {
  const h = (days, grade, name, parts) => ({ days, grade, name, parts });
  const a = after({ health: h(4, 1, 'Improvised', { med: { tier: 1, tierName: 'Improvised', name: 'Medicine' }, aid: { tier: 2, tierName: 'Basic', name: 'First aid' } }), hygiene: h(3, 0, '', { toilet: { tier: 0, tierName: '', name: 'Toilet' } }) });
  const b = after({ health: h(9, 2, 'Basic', { med: { tier: 3, tierName: 'Rated', name: 'Medicine' }, aid: { tier: 2, tierName: 'Basic', name: 'First aid' } }), hygiene: h(7.5, 2, 'Basic', { toilet: { tier: 2, tierName: 'Basic', name: 'Toilet' } }) });
  const up = PO.diff(a, b).map(c => [c.id, c.head, c.fig]);
  assert.deepEqual(up.filter(x => /^(hgrade|health|hpart:)/.test(x[0])), [['hgrade', 'Health grade: Basic', 'Improvised → Basic'], ['health', '5 more days your daily medicine lasts', '4 → 9 d'], ['hpart:med', 'Medicine is now Rated', 'Improvised → Rated']]);
  assert.deepEqual(up.filter(x => /^(ygrade|hygiene|ypart:)/.test(x[0])), [['ygrade', 'Hygiene grade: Basic', 'None → Basic'], ['hygiene', '4.5 more days your toilet lasts with no tap', '3 → 7.5 d'], ['ypart:toilet', 'Toilet is now Basic', 'None → Basic']]);
  assert.deepEqual(PO.diff(a, a), []);
  // a reading taken before the page existed has days only: the grade is not announced against nothing
  assert.equal(PO.diff(after({ health: { days: 4 } }), b).some(c => c.id === 'hgrade'), false);
  // a part that no longer applies, or falls, is not a payoff
  assert.deepEqual(PO.diff(b, a), []);
});
