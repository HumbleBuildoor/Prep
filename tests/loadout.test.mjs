import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/loadout.js';

const tier = n => L.ITEMS.filter(x => x.tier <= n).map(x => x.id);

test('every thing fills a slot, and every slot can be filled', () => {
  assert.equal(L.ITEMS.every(x => L.SLOTS.some(s => s.id === x.slot) && x.tier >= 1 && x.tier <= 4), true);
  assert.equal(L.SLOTS.every(s => L.ITEMS.some(x => x.slot === s.id)), true);
  assert.deepEqual(L.ITEMS.filter(x => x.tier === 1).map(x => x.id), ['light', 'power', 'cash']);
  assert.equal(L.SLOTS.length, 11); assert.equal(L.STEPS[4], 'Fully decked out');
});

test('a step is reached only with everything of it and of the steps below', () => {
  assert.equal(L.read([], false).step, 0); assert.equal(L.read(undefined, false).step, 0);
  assert.equal(L.read(['light', 'power'], false).step, 0);
  assert.equal(L.read(tier(1), false).step, 1);
  assert.equal(L.read(tier(2), false).step, 2);
  assert.equal(L.read(tier(3).filter(x => x !== 'cash'), false).step, 0);      // a gap at the bottom holds everything above it
  assert.deepEqual(L.read(tier(1), false).next.map(x => x.id), ['water', 'mask', 'whistle', 'papers', 'meds']);
});

test('a tourniquet counts only with a class in date', () => {
  assert.equal(L.read(tier(4), false).step, 3); assert.equal(L.read(tier(4), false).has('tq'), false);
  const full = L.read(tier(4), true);
  assert.equal(full.step, 4); assert.equal(full.filled, 11); assert.deepEqual(full.next, []);
  assert.equal(L.read(tier(4), false).filled, 10);
});

test('slots fill as their things are carried', () => {
  const r = L.read(['light', 'power', 'cash', 'hat'], false), s = id => r.slots.find(x => x.id === id);
  assert.deepEqual([s('head').full, s('pockets').have, s('pockets').of, s('pockets').full], [true, 3, 6, false]);
  assert.equal(r.filled, 1);
});

test('the household reaches the step its least equipped adult reaches, and an older answer fills in', () => {
  let h = L.household([tier(2), tier(1)], 2, [], false);
  assert.equal(h.step, 1); assert.equal(h.each.length, 2); assert.equal(h.worst, h.each[1]);
  h = L.household(undefined, 2, ['light', 'power', 'cash'], false);
  assert.equal(h.step, 1);
  h = L.household([tier(2)], 2, ['light'], false);
  assert.equal(h.step, 0); assert.equal(h.each[0].step, 2);
  assert.equal(L.household([[]], 1, tier(1), false).step, 0);                  // an adult's own empty list is their own
});

test('ticking and unticking', () => {
  assert.deepEqual(L.toggle(['light'], 'power'), ['light', 'power']);
  assert.deepEqual(L.toggle(['light', 'power'], 'light'), ['power']);
  assert.deepEqual(L.toggle(['light', 'nonsense'], 'bogus'), ['light']);
});

test('a thing is filled by a real piece or by a tick, and only cash, documents and medicine are ticks', async () => {
  assert.deepEqual(L.TICKS, ['cash', 'papers', 'meds']); assert.equal(L.isTick('cash'), true); assert.equal(L.isTick('light'), false);
  assert.ok(L.TICKS.every(id => L.ITEMS.some(x => x.id === id)));
  // real pieces for the light and the power bank, a tick for cash: Core
  const a = L.read(['cash'], false, ['light', 'power']);
  assert.equal(a.step, 1); assert.equal(a.via('light'), 'item'); assert.equal(a.via('cash'), 'tick'); assert.equal(a.via('whistle'), ''); assert.equal(a.has('light'), true);
  // a tick made before pieces could be picked still counts, and a piece is what counts when both are there
  assert.equal(L.read(['light', 'power', 'cash'], false).step, 1); assert.equal(L.read(['light', 'power', 'cash'], false, ['light']).via('light'), 'item');
  // without the piece and without the tick, the step is not reached
  assert.equal(L.read(['cash'], false, ['light']).step, 0);
  // a tourniquet that is really carried still waits for its class
  const all = L.ITEMS.filter(x => !L.isTick(x.id)).map(x => x.id);
  assert.equal(L.read(L.TICKS, false, all).step, 3); assert.equal(L.read(L.TICKS, true, all).step, 4); assert.equal(L.read(L.TICKS, true, all).filled, 11);
  // the household: each adult's own pieces
  const h = L.household([['cash'], ['cash']], 2, [], false, [['light', 'power'], ['light']]);
  assert.deepEqual(h.each.map(x => x.step), [1, 0]); assert.equal(h.step, 0); assert.deepEqual(h.worst.next.map(x => x.id), ['power']);
  // every thing that is not a tick has a tile in the gear catalogue to be added from, or is a power bank
  const G = await import('../js/gear.js');
  for (const [cap, key] of [['shelter', 'neckwrap'], ['carry', 'backpack'], ['comms', 'pen'], ['aid', 'tourniquet'], ['shelter', 'outfit'], ['shelter', 'hat'], ['tools', 'eyewear'], ['tools', 'watch'], ['comms', 'whistle'], ['aid', 'masks'], ['tools', 'workgloves'], ['carry', 'shoes'], ['tools', 'multitool'], ['cook', 'lighter'], ['comms', 'radio'], ['water', 'bottle'], ['light', 'torch'], ['light', 'headlamp']]) {
    const t = G.CATALOG[cap].find(x => x.key === key); assert.ok(t && t.label && t.icon && t.set.kind === key, cap + ':' + key);
  }
});

// ---------- tiers ----------
const gearOf = o => Object.fromEntries(Object.entries(o).map(([k, r]) => [k, [].concat(r).map(rung => (rung ? { rung } : {}))]));
const pick = s => ({ tier: s.tier, via: s.via, maxed: s.maxed });

test('every thing has a ladder, and every ladder is well formed', () => {
  assert.equal(L.LADDERS.length, 21);
  assert.equal(L.ITEMS.every(x => !!L.ladder(x.id)), true);                                   // nothing the steps know is left out
  assert.deepEqual(L.LADDERS.map(x => x.id).filter(id => !L.ITEMS.some(i => i.id === id)), ['neck', 'bag']);   // the two new slots
  assert.equal(new Set(L.LADDERS.map(x => x.id)).size, 21);
  for (const X of L.LADDERS) {
    assert.equal(L.LAYERS.some(l => l.id === X.layer), true, X.id);
    assert.equal(X.rungs.every((r, i) => r.tier >= 1 && r.tier <= 5 && (i === 0 || r.tier === X.rungs[i - 1].tier + 1)), true, X.id);   // one rung a tier, no gaps
    assert.equal(X.rungs.some(r => r.tier === L.BASIC), true, X.id);                           // the essentials line is on every ladder
    assert.equal(new Set(X.rungs.map(r => r.id)).size, X.rungs.length, X.id);
    assert.equal(X.rungs.every(r => r.name && r.test), true, X.id);
    assert.equal(X.rungs.every(r => r.test.trim().includes(' ')), true, X.id);                // what to look for is said in words, not in one
    assert.equal(X.max, X.rungs.at(-1).tier, X.id);
    assert.equal(X.src === null || (X.src.length === 2 && /^https:\/\//.test(X.src[1])), true, X.id);
    assert.equal(['', 'blade', 'flight'].includes(X.flag) && ['', 'class'].includes(X.needs), true, X.id);
    assert.equal(X.rungs.every(r => ['', 'sat', 'region'].includes(r.flag) && ['', 'class', 'licence'].includes(r.needs)), true, X.id);
    assert.equal(X.rungs.every(r => !r.needs || r.tier > L.BASIC), true, X.id);          // nothing below the line, or on it, waits for a class
    assert.equal(X.rungs.every(r => !r.none || r.tier === 1), true, X.id);               // only a bottom rung can be a state and not a piece
    assert.equal(typeof X.tag === 'string' && X.tag.length > 2 && X.tag.length <= 8, true, X.id);   // the name on its tile is short
  }
  assert.deepEqual(L.LAYERS.map(l => L.LADDERS.filter(x => x.layer === l.id).length), [9, 7, 5]);
  const worn = L.LADDERS.filter(x => x.layer === 'worn');
  assert.equal(new Set(worn.map(x => x.zone)).size, 9); assert.equal(worn.every(x => x.zone), true);
  assert.deepEqual([...L.CORE].sort(), tier(2).sort());                                        // the core is today's Core and Ready
  assert.equal(L.TIERS[L.BASIC], 'Basic'); assert.equal(L.TIERS.length, 6);
  assert.deepEqual(worn.map(x => x.tag), ['Head', 'Eyes', 'Face', 'Neck', 'Torso', 'Hands', 'Wrist', 'Feet', 'Back']);         // what is worn is named by where it sits
  assert.deepEqual(L.LADDERS.filter(x => x.layer !== 'worn').map(x => x.tag), ['Light', 'Power', 'Cash', 'Whistle', 'Tool', 'Fire', 'Pen', 'Water', 'Papers', 'Meds', 'Aid kit', 'Radio']);
  // a bottom rung that is what a person falls back on with nothing carried is not a piece to pick; a cap, a tote or a loose mask is
  assert.deepEqual(L.LADDERS.flatMap(x => x.rungs.filter(r => r.none).map(r => x.id + '.' + r.id)), ['neck.collar', 'outfit.clothes', 'gloves.bare', 'watch.phone', 'light.phone', 'cash.cards', 'whistle.voice', 'tool.keys', 'lighter.none', 'pen.phone', 'water.buy', 'tq.belt', 'radio.phone']);
  assert.equal(L.LADDERS.every(x => x.rungs.some(r => !r.none && r.tier <= L.BASIC)), true);                               // every ladder has a rung at Basic or below that can be picked
});

test('a piece logged before tiers reads as Basic, and so does an old tick', () => {
  assert.deepEqual(pick(L.slot('light', [{ id: 'a' }], false)), { tier: 2, via: 'item', maxed: false });
  assert.deepEqual(pick(L.slot('light', [], true)), { tier: 2, via: 'tick', maxed: false });
  assert.deepEqual(pick(L.slot('light', undefined, false)), { tier: 0, via: '', maxed: false });
  assert.equal(L.slot('light', [{ rung: 'no such rung' }], false).tier, 2);
  assert.equal(L.slot('light', [{ id: 'a' }], false).graded, false); assert.equal(L.slot('light', [{ rung: 'torch' }], false).graded, true);   // the page can ask which rung it is
  assert.equal(L.slot('light', [], true).graded, false);
  assert.equal(L.slot('light', [{ rung: 'sensor' }], false).tier, 2);          // a rung of the watch's ladder is not one of the light's
  assert.equal(L.slot('nothing', [], true), null); assert.equal(L.slot('light', [null, undefined], false).tier, 0);
});

test('the rung sets the tier, and the best piece wins', () => {
  const torch = { id: 't', rung: 'torch' }, lamp = { id: 'h', rung: 'headlamp' }, s = L.slot('light', [torch, lamp], false);
  assert.equal(s.tier, 4); assert.equal(s.best, lamp); assert.equal(s.max, 5); assert.equal(s.maxed, false);
  assert.equal(L.slot('light', [{ rung: 'premium' }], false).maxed, true);
  assert.equal(L.slot('whistle', [{ rung: 'rescue' }], false).maxed, true);    // a short ladder is at its top at Rated
  const phone = L.slot('light', [{ rung: 'phone' }], false);
  assert.equal(phone.tier, 1); assert.equal(phone.via, 'item');                // improvised: it fills the slot, below the line
  assert.equal(L.slot('light', [{ rung: 'phone' }], true).tier, 2);           // an old tick still lifts it to Basic
});

test('cash, papers and medicine are held by the tick; a piece only says how they are carried', () => {
  assert.equal(L.slot('cash', [{ rung: 'split' }], false).tier, 0);           // a money belt with no cash in it
  assert.equal(L.slot('cash', [], true).tier, 2);
  assert.equal(L.slot('cash', [{ rung: 'split' }], true).tier, 3);
  assert.equal(L.slot('papers', [{ rung: 'sealed' }], true).maxed, true);
  assert.equal(L.slot('meds', [], true).via, 'tick');
});

test('a tourniquet waits for the class; a first-aid kit does not', () => {
  const wait = L.slot('tq', [{ rung: 'tq' }], false, {});
  assert.equal(wait.tier, 0); assert.equal(wait.blocked, 'class');
  assert.equal(L.slot('tq', [{ rung: 'tq' }], false, { class: true }).tier, 3);
  assert.equal(L.slot('tq', [{ rung: 'aid' }], false, {}).tier, 2);
  const both = L.slot('tq', [{ rung: 'aid' }, { rung: 'kit' }], false, {});
  assert.equal(both.tier, 2); assert.equal(both.blocked, 'class');             // the kit counts, the tourniquet still waits
  assert.equal(L.slot('tq', [{}], false, {}).tier, 0);                        // logged before tiers: it is a tourniquet
  assert.equal(L.slot('tq', [{}], false, { class: true }).tier, 2);
  assert.equal(L.slot('tq', [], true, {}).tier, 0); assert.equal(L.slot('tq', [], true, { class: true }).tier, 2);   // as the old tick
  assert.equal(L.slot('radio', [{ rung: 'ham' }], false, {}).blocked, 'licence');
  assert.equal(L.slot('radio', [{ rung: 'ham' }], false, { licence: true }).tier, 4);
});

test('a set is every core thing at that tier, or at the top of its own ladder', () => {
  const ticks = ['cash', 'papers', 'meds'];
  assert.deepEqual(L.kit([], {}).grade, { set: 0, goal: 2, have: 0, of: 8, next: L.CORE });
  assert.deepEqual(L.kit(ticks, gearOf({ light: '', power: '', water: '', mask: '', whistle: '' })).grade, { set: 2, goal: 3, have: 0, of: 8, next: L.CORE });
  assert.deepEqual(L.kit(ticks, gearOf({ light: '', power: '', water: '', mask: '' })).grade, { set: 0, goal: 2, have: 7, of: 8, next: ['whistle'] });
  // Rated everywhere: the whistle, papers and medicine are then at the top of their own ladders, and count for every set above
  const rated = L.kit(ticks, gearOf({ light: 'fl1', power: 'wh', cash: 'split', water: 'filter', mask: 'straps', whistle: 'rescue', papers: 'sealed', meds: 'dry' }));
  assert.deepEqual(rated.grade, { set: 3, goal: 4, have: 3, of: 8, next: ['mask', 'light', 'power', 'cash', 'water'] });
  const pro = L.kit(ticks, gearOf({ light: 'headlamp', power: 'fast', cash: 'dry', water: 'treat', mask: 'hood', whistle: 'rescue', papers: 'sealed', meds: 'dry' }));
  assert.deepEqual(pro.grade, { set: 4, goal: 5, have: 7, of: 8, next: ['light'] });
  const grail = L.kit(ticks, gearOf({ light: 'premium', power: 'fast', cash: 'dry', water: 'treat', mask: 'hood', whistle: 'rescue', papers: 'sealed', meds: 'dry' }));
  assert.deepEqual(grail.grade, { set: 5, goal: 0, have: 8, of: 8, next: [] });
  assert.equal(L.kit(ticks, gearOf({ light: 'phone', power: '', water: '', mask: '', whistle: '' })).grade.set, 0);     // improvised is below the line
  assert.equal(L.kit(ticks, gearOf({ light: '', power: '', water: '', mask: '', whistle: '', watch: 'sat', hat: 'stay' })).grade.set, 2);   // extras neither hold a set back nor make one
});

test('coverage counts the slots that hold something, layer by layer', () => {
  const none = L.kit([], {});
  assert.deepEqual(none.coverage, { filled: 0, pinch: 0, of: 21 });
  assert.deepEqual(none.layers.map(l => [l.id, l.slots.length]), [['worn', 9], ['pockets', 7], ['bag', 5]]);
  const some = L.kit(['cash'], gearOf({ light: 'phone', hat: '', tq: 'tq', bag: 'pack' }));
  assert.deepEqual(some.coverage, { filled: 3, pinch: 1, of: 21 });            // an improvised light covers in a pinch and does not fill; a tourniquet with no class is neither
  assert.equal(some.slots.find(s => s.id === 'tq').blocked, 'class');
  assert.equal(L.kit(['cash'], gearOf({ tq: 'tq' }), { class: true }).coverage.filled, 2);
  const full = L.kit(['cash', 'papers', 'meds'], gearOf(Object.fromEntries(L.LADDERS.filter(x => !L.isTick(x.id)).map(x => [x.id, x.rungs.find(r => r.tier === L.BASIC).id]))), {});
  assert.deepEqual(full.coverage, { filled: 21, pinch: 0, of: 21 }); assert.equal(full.grade.set, 2);   // fully slotted at Basic, with no class and no licence
});

test('the steps are untouched by the ladders', () => {
  assert.equal(L.read(tier(2), false).step, 2); assert.equal(L.ITEMS.length, 19); assert.equal(L.SLOTS.length, 11);
});

test('a set can be shown before it is owned, and every slot names its next rung', () => {
  assert.deepEqual(L.setLook(3).map(x => x.rung.id), ['straps', 'fl1', 'wh', 'split', 'rescue', 'filter', 'sealed', 'dry']);
  assert.deepEqual(L.setLook(5).map(x => x.rung.tier), [4, 5, 4, 4, 3, 4, 3, 3]);     // a ladder that ends early gives its top rung
  assert.equal(L.setLook(2).every(x => x.rung.tier === 2), true);
  assert.equal(L.nextRung('light', 0).id, 'torch'); assert.equal(L.nextRung('light', 1).id, 'torch');   // never "improvise" as advice
  assert.equal(L.nextRung('light', 2).id, 'fl1'); assert.equal(L.nextRung('whistle', 3), null); assert.equal(L.nextRung('nothing', 0), null);
});
