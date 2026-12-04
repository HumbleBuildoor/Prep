import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../js/loadout.js';

// The nineteen things a household could tick or carry before the ladders: every one of them still has a ladder.
const OLD = ['light', 'power', 'cash', 'water', 'mask', 'whistle', 'papers', 'meds', 'gloves', 'eyes', 'shoes', 'outfit', 'tool', 'lighter', 'hat', 'watch', 'radio', 'pen', 'tq'];
const gearOf = o => Object.fromEntries(Object.entries(o).map(([k, r]) => [k, [].concat(r).map(rung => (rung ? { rung } : {}))]));
const pick = s => ({ tier: s.tier, via: s.via, maxed: s.maxed });
const brief = g => [g.id, g.have, g.of, g.ok];

test('ticking and unticking', () => {
  assert.deepEqual(L.toggle(['light'], 'power'), ['light', 'power']);
  assert.deepEqual(L.toggle(['light', 'power'], 'light'), ['power']);
  assert.deepEqual(L.toggle(['light', 'nonsense'], 'bogus'), ['light']);
  assert.deepEqual(L.toggle(undefined, 'cash'), ['cash']);
});

test('the goals of a loadout: three things every day, the Essential set, fully slotted, the Rated set', () => {
  assert.deepEqual(L.EVERYDAY, ['light', 'power', 'cash']); assert.equal(L.EVERYDAY.every(id => L.CORE.includes(id)), true);
  assert.deepEqual(L.kit([], {}).goals.map(brief), [['core', 0, 3, false], ['basic', 0, 6, false], ['slotted', 0, 23, false], ['rated', 0, 6, false]]);
  // a light and a power bank logged before tiers, and cash ticked: the three things of every day
  const day = L.kit(['cash'], gearOf({ light: '', power: '' }));
  assert.deepEqual(day.goals.map(brief), [['core', 3, 3, true], ['basic', 3, 6, false], ['slotted', 3, 23, false], ['rated', 0, 6, false]]);
  assert.deepEqual(day.goals[1].next, ['papers', 'water', 'tq']);
  // a tick made before pieces could be picked counts as it did
  assert.equal(L.kit(['light', 'power', 'cash'], {}).goals[0].ok, true);
  assert.equal(L.kit(['cash'], gearOf({ light: '' })).goals[0].ok, false); assert.deepEqual(L.kit(['cash'], gearOf({ light: '' })).goals[0].next, ['power']);
  // the phone's own torch, or a cable with no power bank, is improvised: it does not fill the slot
  assert.deepEqual(L.kit(['cash'], gearOf({ light: 'phone', power: 'cable' })).goals[0].next, ['light', 'power']);
  // the Essential set is the six core things, and it is the set of the grade: a light, power, cash, papers, water, a small first-aid kit
  const basic = L.kit(L.TICKS, gearOf({ light: '', power: '', water: '', mask: '', whistle: '', tq: 'aid' }));
  assert.deepEqual(basic.goals.map(brief), [['core', 3, 3, true], ['basic', 6, 6, true], ['slotted', 11, 23, false], ['rated', 0, 6, false]]);
  assert.equal(basic.grade.set, L.BASIC); assert.equal(basic.goals[2].next.length, 12); assert.equal(basic.goals[2].next.includes('neck'), true);
  // a mask and a whistle are no longer core: without them the Essential set is still whole
  assert.equal(L.kit(L.TICKS, gearOf({ light: '', power: '', water: '', tq: 'aid' })).grade.set, L.BASIC);
  // the Rated set: a short ladder at its own top counts; a tourniquet is Rated in the first-aid slot, and asks for the skill
  const R3 = { light: 'fl1', power: 'wh', cash: 'split', water: 'filter', papers: 'sealed', tq: 'tq' }, rated = L.kit(L.TICKS, gearOf(R3), { class: true });
  assert.deepEqual(rated.goals.map(brief), [['core', 3, 3, true], ['basic', 6, 6, true], ['slotted', 9, 23, false], ['rated', 6, 6, true]]);
  assert.deepEqual([L.kit(L.TICKS, gearOf(R3)).goals[3].next, L.kit(L.TICKS, gearOf(R3)).goals[1].next], [['tq'], ['tq']]);      // with no practice logged the tourniquet fills nothing
  const near = L.kit(L.TICKS, gearOf({ ...R3, water: '' }), { class: true });
  assert.deepEqual([near.goals[3].have, near.goals[3].next], [5, ['water']]);
  // fully slotted: every slot at Essential or better, with no class and no licence; a tourniquet waits for practice or a class
  const all = Object.fromEntries(L.LADDERS.filter(x => !L.isTick(x.id)).map(x => [x.id, x.rungs.find(r => r.tier === L.BASIC).id]));
  assert.deepEqual(L.kit(L.TICKS, gearOf(all)).goals.map(brief), [['core', 3, 3, true], ['basic', 6, 6, true], ['slotted', 23, 23, true], ['rated', 0, 6, false]]);
  assert.deepEqual([L.kit(L.TICKS, gearOf({ ...all, tq: 'tq' })).goals[2].next, L.kit(L.TICKS, gearOf({ ...all, tq: 'tq' })).goals[2].ok], [['tq'], false]);
  assert.equal(L.kit(L.TICKS, gearOf({ ...all, tq: 'tq' }), { class: true }).goals[2].ok, true);
  // 1.96.0 changed the core. An older loadout of the first eight things keeps every slot it filled, and is one short: the first-aid kit
  const old8 = L.kit(OLD.slice(0, 8), {});
  assert.deepEqual([old8.goals[1].have, old8.goals[1].of, old8.goals[1].next, old8.coverage.filled], [5, 6, ['tq'], 8]);
  assert.deepEqual(L.kit(OLD, {}, { class: true }).goals.map(brief), [['core', 3, 3, true], ['basic', 6, 6, true], ['slotted', 19, 23, false], ['rated', 0, 6, false]]);   // the slots added since are still to fill
  assert.deepEqual(L.kit(OLD, {}, { class: true }).goals[2].next, ['neck', 'bag', 'food', 'nav']);
  assert.deepEqual([L.setName(0), L.setName(1), L.setName(2), L.setName(3), L.setName(5), L.setName(6)], ['', '', 'Essential set', 'Rated set', 'Grail set', '']);
});

test('a household stands where its least equipped adult stands', () => {
  const a = L.kit(['cash', 'papers', 'meds'], gearOf({ light: 'fl1', power: '', water: '', mask: '', whistle: '', hat: '', tq: 'aid' })), b = L.kit(['cash'], gearOf({ light: '' })), none = L.kit([], {});
  let h = L.squad([a, b]);
  assert.deepEqual(h.goals.map(g => [g.id, g.have, g.of, g.ok, g.who]), [['core', 2, 3, false, 1], ['basic', 2, 6, false, 1], ['slotted', 2, 23, false, 1], ['rated', 0, 6, false, 1]]);
  assert.deepEqual(h.goals[0].next, ['power']); assert.equal(h.set, 0); assert.equal(h.least, 1);
  h = L.squad([a, a]);
  assert.deepEqual([h.goals[0].ok, h.goals[1].ok, h.goals[2].ok, h.set, h.least], [true, true, false, 2, 0]);
  assert.deepEqual([h.goals[3].have, h.goals[3].who], [1, 0]);                                // the first of two who stand alike
  // the least equipped: the lowest set first, then the fewest slots filled
  assert.equal(L.squad([a, L.kit(['cash', 'papers', 'meds'], gearOf({ light: '', power: '', water: '', mask: '', whistle: '' }))]).least, 1);
  assert.equal(L.squad([b, none]).least, 1); assert.equal(L.squad([none, b]).least, 0);
  // each goal names the adult furthest from it, who need not be the same one
  const wide = L.kit(['cash'], gearOf({ light: '', power: '', hat: '', eyes: '', gloves: '', shoes: '', watch: '', bag: '', neck: '' }));   // many slots, few core things
  h = L.squad([a, wide]);
  assert.deepEqual(h.goals.map(g => g.who), [0, 1, 0, 1]); assert.equal(h.least, 1);          // wide is short of the Essential set; a has fewer slots filled
  assert.deepEqual(L.squad([]).goals.map(g => g.ok), [false, false, false, false]); assert.equal(L.squad(undefined).set, 0);
  assert.equal(L.squad([none]).goals.every(g => g.who === 0), true);
});

test('only cash, documents and medicine are ticks, and every other thing can be added as a piece', async () => {
  assert.deepEqual(L.TICKS, ['cash', 'papers', 'meds', 'food', 'nav']); assert.equal(L.isTick('cash'), true); assert.equal(L.isTick('light'), false);
  assert.ok(L.TICKS.every(id => !!L.ladder(id)));
  // every thing that is not a tick has a tile in the gear catalogue to be added from, or is a power bank
  const G = await import('../js/gear.js');
  for (const [cap, key] of [['shelter', 'neckwrap'], ['carry', 'backpack'], ['comms', 'pen'], ['aid', 'tourniquet'], ['shelter', 'outfit'], ['shelter', 'hat'], ['tools', 'eyewear'], ['tools', 'watch'], ['comms', 'whistle'], ['aid', 'masks'], ['tools', 'workgloves'], ['carry', 'shoes'], ['tools', 'multitool'], ['cook', 'lighter'], ['comms', 'radio'], ['water', 'bottle'], ['light', 'torch'], ['light', 'headlamp']]) {
    const t = G.CATALOG[cap].find(x => x.key === key); assert.ok(t && t.label && t.icon && t.set.kind === key, cap + ':' + key);
  }
});

// ---------- tiers ----------

test('every thing has a ladder, and every ladder is well formed', () => {
  assert.equal(L.LADDERS.length, 23);
  assert.equal(OLD.every(id => !!L.ladder(id)), true);                                        // nothing a household could carry before is left out
  assert.deepEqual(L.LADDERS.map(x => x.id).filter(id => !OLD.includes(id)), ['neck', 'bag', 'food', 'nav']);     // the slots added since
  assert.equal(new Set(L.LADDERS.map(x => x.id)).size, 23);
  for (const X of L.LADDERS) {
    assert.equal(L.LAYERS.some(l => l.id === X.layer), true, X.id);
    assert.equal(X.rungs.every((r, i) => r.tier >= 1 && r.tier <= 5 && (i === 0 || r.tier === X.rungs[i - 1].tier + 1)), true, X.id);   // one rung a tier, no gaps
    assert.equal(X.rungs.some(r => r.tier === L.BASIC), true, X.id);                           // the essentials line is on every ladder
    assert.equal(new Set(X.rungs.map(r => r.id)).size, X.rungs.length, X.id);
    assert.equal(X.rungs.every(r => r.name && r.test), true, X.id);
    assert.equal(X.rungs.every(r => r.test.trim().includes(' ')), true, X.id);                // what to look for is said in words, not in one
    assert.equal(X.max, X.rungs.at(-1).tier, X.id);
    assert.equal(X.src === null || (X.src.length === 2 && /^https:\/\//.test(X.src[1])), true, X.id);
    assert.equal(['', 'blade', 'flight'].includes(X.flag) && X.needs === '', true, X.id);
    assert.equal(X.rungs.every(r => ['', 'sat', 'region', 'licence', 'real'].includes(r.flag) && (r.needs === '' || (r.needs === 'class' && X.id === 'tq'))), true, X.id);      // the law is a note; skill with a tourniquet is the one gate
    assert.equal(X.rungs.every(r => (!['real', 'licence'].includes(r.flag) && !r.needs) || r.tier > L.BASIC), true, X.id);          // nothing below the line, or on it, carries such a note or waits
    assert.equal(X.rungs.every(r => !r.none || r.tier === 1), true, X.id);               // only a bottom rung can be a state and not a piece
    assert.equal(typeof X.tag === 'string' && X.tag.length > 2 && X.tag.length <= 8, true, X.id);   // the name on its tile is short
  }
  assert.deepEqual(L.LAYERS.map(l => L.LADDERS.filter(x => x.layer === l.id).length), [9, 7, 7]);
  const worn = L.LADDERS.filter(x => x.layer === 'worn');
  assert.equal(new Set(worn.map(x => x.zone)).size, 9); assert.equal(worn.every(x => x.zone), true);
  assert.deepEqual(L.CORE, ['light', 'power', 'cash', 'papers', 'water', 'tq']); assert.deepEqual(L.coreOf({ meds: true }), [...L.CORE, 'meds']); assert.equal(L.coreOf(), L.CORE);      // the everyday carry; medicine joins it where someone takes it
  assert.deepEqual(L.LADDERS.filter(x => x.core).map(x => x.id).sort(), [...L.CORE].sort()); assert.equal(L.CORE.every(id => OLD.includes(id)), true);
  assert.equal(L.TIERS[L.BASIC], 'Essential'); assert.equal(L.TIERS.length, 6);
  assert.deepEqual(worn.map(x => x.tag), ['Head', 'Eyes', 'Face', 'Neck', 'Torso', 'Hands', 'Wrist', 'Feet', 'Back']);         // what is worn is named by where it sits
  assert.deepEqual(L.LADDERS.filter(x => x.layer !== 'worn').map(x => x.tag), ['Light', 'Power', 'Cash', 'Whistle', 'Tool', 'Fire', 'Pen', 'Water', 'Papers', 'Meds', 'Aid kit', 'Radio', 'Food', 'Map']);
  // a bottom rung that is what a person falls back on with nothing carried is not a piece to pick; a cap, a tote or a loose mask is
  assert.deepEqual(L.LADDERS.flatMap(x => x.rungs.filter(r => r.none).map(r => x.id + '.' + r.id)), ['neck.collar', 'outfit.clothes', 'gloves.bare', 'watch.phone', 'light.phone', 'cash.cards', 'whistle.voice', 'tool.keys', 'lighter.none', 'pen.phone', 'water.buy', 'tq.belt', 'radio.phone', 'food.buy', 'nav.online']);
  assert.equal(L.LADDERS.every(x => x.rungs.some(r => !r.none && r.tier <= L.BASIC)), true);                               // every ladder has a rung at Essential or below that can be picked
});

test('a piece logged before tiers reads as Essential, and so does an old tick', () => {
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
  assert.equal(L.slot('light', [{ rung: 'held' }], false).maxed, true);
  // the old top rung asked for a titanium or copper body: a piece graded on it stands at Pro, which it had to pass
  assert.equal(L.rungOf('light', 'premium').id, 'headlamp'); assert.equal(L.slot('light', [{ rung: 'premium' }], false).tier, 4);
  assert.equal(/titanium|copper|premium build/i.test(JSON.stringify(L.ladder('light'))), false);
  assert.equal(L.slot('whistle', [{ rung: 'rescue' }], false).maxed, true);    // a short ladder is at its top at Rated
  const phone = L.slot('light', [{ rung: 'phone' }], false);
  assert.equal(phone.tier, 1); assert.equal(phone.via, 'item');                // improvised: it fills the slot, below the line
  assert.equal(L.slot('light', [{ rung: 'phone' }], true).tier, 2);           // an old tick still lifts it to Essential
});

test('cash, papers and medicine are held by the tick; a piece only says how they are carried', () => {
  assert.equal(L.slot('cash', [{ rung: 'split' }], false).tier, 0);           // a money belt with no cash in it
  assert.equal(L.slot('cash', [], true).tier, 2);
  assert.equal(L.slot('cash', [{ rung: 'split' }], true).tier, 3);
  assert.equal(L.slot('papers', [{ rung: 'sealed' }], true).maxed, true);
  assert.equal(L.slot('meds', [], true).via, 'tick');
});

test('a tourniquet waits for practice or a class; an amateur radio counts with no licence', () => {
  // one put on wrong often fails: the piece fills its slot only once practice with it, or a bleeding-control class, is in date
  const bare = L.slot('tq', [{ rung: 'tq' }], false, {});
  assert.deepEqual([bare.tier, bare.blocked], [0, 'class']);
  assert.equal(L.slot('tq', [{ rung: 'tq' }], false, { class: true }).tier, 3);
  assert.equal(L.slot('tq', [{ rung: 'aid' }], false, {}).tier, 2);
  const both = L.slot('tq', [{ rung: 'aid' }, { rung: 'kit' }], false, {});
  assert.deepEqual([both.tier, both.blocked], [2, 'class']);                   // the pocket kit counts; the bleeding kit waits
  assert.equal(L.slot('tq', [{ rung: 'aid' }, { rung: 'kit' }], false, { class: true }).tier, 4);
  assert.deepEqual([L.slot('tq', [{ rung: 'hemo' }], false, {}).tier, L.slot('tq', [{ rung: 'hemo' }], false, { class: true }).tier], [0, 5]);
  assert.equal(L.slot('tq', [{}], false, {}).tier, 2);                        // logged before tiers: Essential, as any ungraded piece
  assert.equal(L.slot('tq', [], true, {}).tier, 2);                           // as the old tick
  assert.deepEqual(L.LADDERS.flatMap(X => [X.needs && X.id, ...X.rungs.filter(r => r.needs).map(r => `${X.id}:${r.id}:${r.needs}`)]).filter(Boolean), ['tq:tq:class', 'tq:kit:class', 'tq:hemo:class']);
  assert.match(L.FLAGS.class.text, /does not fill this slot/); assert.match(L.FLAGS.real.text, /stiff rod/); assert.match(L.FLAGS.real.src[1], /^https:\/\//);
  // the law only warns: an amateur radio counts with no licence logged, and nothing waits
  assert.deepEqual([L.slot('radio', [{ rung: 'ham' }], false, {}).tier, L.slot('radio', [{ rung: 'ham' }], false, {}).blocked], [4, '']);
  assert.equal(L.slot('radio', [{ rung: 'ham' }], false, { licence: true }).tier, 4); assert.match(L.FLAGS.licence.text, /counts without one/);
});

test('a set is every core thing at that tier, or at the top of its own ladder', () => {
  const ticks = ['cash', 'papers'], E = { light: '', power: '', water: '', tq: 'aid' };
  assert.deepEqual(L.kit([], {}).grade, { set: 0, goal: 2, have: 0, of: 6, next: L.CORE });
  assert.deepEqual(L.kit(ticks, gearOf(E)).grade, { set: 2, goal: 3, have: 0, of: 6, next: L.CORE });
  assert.deepEqual(L.kit(ticks, gearOf({ light: '', power: '', water: '' })).grade, { set: 0, goal: 2, have: 5, of: 6, next: ['tq'] });
  // Rated everywhere: the papers are then at the top of their own ladder, and count for every set above
  const rated = L.kit(ticks, gearOf({ light: 'fl1', power: 'wh', cash: 'split', water: 'filter', papers: 'sealed', tq: 'tq' }), { class: true });
  assert.deepEqual(rated.grade, { set: 3, goal: 4, have: 1, of: 6, next: ['light', 'power', 'cash', 'water', 'tq'] });
  const pro = L.kit(ticks, gearOf({ light: 'headlamp', power: 'fast', cash: 'dry', water: 'treat', papers: 'sealed', tq: 'kit' }), { class: true });
  assert.deepEqual(pro.grade, { set: 4, goal: 5, have: 2, of: 6, next: ['light', 'power', 'water', 'tq'] });      // the four ladders that reach Grail
  const grail = L.kit(ticks, gearOf({ light: 'held', power: 'sealed', cash: 'dry', water: 'purifier', papers: 'sealed', tq: 'hemo' }), { class: true });
  assert.deepEqual(grail.grade, { set: 5, goal: 0, have: 6, of: 6, next: [] });
  assert.equal(L.kit(ticks, gearOf({ ...E, light: 'phone' })).grade.set, 0);     // improvised is below the line
  assert.equal(L.kit(ticks, gearOf({ ...E, watch: 'sat', hat: 'stay' })).grade.set, 2);   // extras neither hold a set back nor make one
  // where someone takes medicine every day, it is core: seven things, and the set waits for it
  const m0 = L.kit(ticks, gearOf(E), {}, { meds: true }), m1 = L.kit([...ticks, 'meds'], gearOf(E), {}, { meds: true });
  assert.deepEqual([m0.core.length, m0.grade.set, m0.grade.next, m0.edc], [7, 0, ['meds'], { have: 6, of: 7, done: false, next: ['meds'] }]);
  assert.deepEqual([m1.grade.set, m1.edc.done, m1.goals[1].of, m1.goals[3].of], [2, true, 7, 7]);
  // elsewhere medicine ticked is a slot of the full loadout, filled, and never asked for
  const m2 = L.kit([...ticks, 'meds'], gearOf(E));
  assert.deepEqual([m2.core, m2.edc, m2.more.of, m2.more.have, m2.more.ids.includes('meds')], [L.CORE, { have: 6, of: 6, done: true, next: [] }, 17, 1, true]);
  assert.deepEqual([L.kit([], {}).edc, L.kit([], {}).more.of, L.kit([], {}, {}, { meds: true }).more.of], [{ have: 0, of: 6, done: false, next: L.CORE }, 17, 16]);
});

test('coverage counts the slots that hold something, layer by layer', () => {
  const none = L.kit([], {});
  assert.deepEqual(none.coverage, { filled: 0, pinch: 0, of: 23 });
  assert.deepEqual(none.layers.map(l => [l.id, l.slots.length]), [['worn', 9], ['pockets', 7], ['bag', 7]]);
  const some = L.kit(['cash'], gearOf({ light: 'phone', hat: '', tq: 'tq', bag: 'pack' }));
  assert.deepEqual(some.coverage, { filled: 3, pinch: 1, of: 23 });            // an improvised light covers in a pinch and does not fill; a tourniquet with no practice waits
  assert.equal(some.slots.find(s => s.id === 'tq').blocked, 'class');
  assert.deepEqual(L.kit(['cash'], gearOf({ light: 'phone', hat: '', tq: 'tq', bag: 'pack' }), { class: true }).coverage, { filled: 4, pinch: 1, of: 23 });
  assert.equal(L.kit(['cash'], gearOf({ tq: 'tq' })).coverage.filled, 1); assert.equal(L.kit(['cash'], gearOf({ tq: 'tq' }), { class: true }).coverage.filled, 2);
  const full = L.kit(L.TICKS, gearOf(Object.fromEntries(L.LADDERS.filter(x => !L.isTick(x.id)).map(x => [x.id, x.rungs.find(r => r.tier === L.BASIC).id]))), {});
  assert.deepEqual(full.coverage, { filled: 23, pinch: 0, of: 23 }); assert.equal(full.grade.set, 2);   // fully slotted at Essential, with no class and no licence
});

test('a set can be shown before it is owned, and every slot names its next rung', () => {
  assert.deepEqual(L.setLook(3).map(x => x.rung.id), ['fl1', 'wh', 'split', 'sealed', 'filter', 'tq']);
  assert.deepEqual(L.setLook(5).map(x => x.rung.tier), [5, 5, 4, 3, 5, 5]);     // a ladder that ends early gives its top rung
  assert.equal(L.setLook(3, L.coreOf({ meds: true })).length, 7);
  assert.equal(L.setLook(2).every(x => x.rung.tier === 2), true);
  assert.equal(L.nextRung('light', 0).id, 'torch'); assert.equal(L.nextRung('light', 1).id, 'torch');   // never "improvise" as advice
  assert.equal(L.nextRung('light', 2).id, 'fl1'); assert.equal(L.nextRung('whistle', 3), null); assert.equal(L.nextRung('nothing', 0), null);
});

test('a slot carries its notes: the law, a flight, a class, a licence, the country, satellite cover', () => {
  const ids = id => L.flagsOf(id).map(f => f.id);
  assert.deepEqual(ids('tool'), ['blade']); assert.deepEqual(ids('power'), ['flight']); assert.deepEqual(ids('watch'), ['sat']);
  assert.deepEqual(L.flagsOf('tq'), [{ id: 'class', rungs: ['tq', 'kit', 'hemo'] }, { id: 'real', rungs: ['tq', 'kit', 'hemo'] }]);
  // round two of the audit: first aid gains a top rung, the fire ladder loses the wick lighter, and satellite rungs name the plan
  assert.equal(L.ladder('tq').max, 5); assert.equal(L.rungOf('tq', 'hemo').flag, 'real'); assert.equal(L.rungOf('tq', 'hemo').needs, 'class'); assert.match(L.FLAGS.class.text, /model you carry/);
  assert.equal(L.ladder('lighter').max, 4); assert.equal(L.rungOf('lighter', 'metal').id, 'gas'); assert.equal(L.slot('lighter', [{ rung: 'metal' }], false).tier, 2);
  assert.match(L.rungOf('radio', 'sat').test, /plan paid up; or a 406 MHz locator beacon registered/); assert.match(L.rungOf('watch', 'sat').test, /plan paid up/); assert.match(L.rungOf('radio', 'fm').name, /hand crank/);
  assert.match(L.FLAGS.sat.text, /needs no plan/); assert.match(L.flagNote('sat', 'my').text, /^Malaysia: a locator beacon is registered/); assert.equal(L.flagNote('sat', 'SG'), null);
  assert.deepEqual(L.flagsOf('radio'), [{ id: 'region', rungs: ['pair'] }, { id: 'licence', rungs: ['ham'] }, { id: 'sat', rungs: ['sat'] }]);
  assert.deepEqual(ids('light'), []); assert.deepEqual(L.flagsOf('nothing'), []);
  // round three: top rungs written from the top pieces. What a rung rewards is something the piece can do, never its build or a promise
  assert.deepEqual(['tool', 'bag', 'shoes', 'mask', 'outfit', 'eyes'].map(id => L.ladder(id).rungs.at(-1).id), ['onehand', 'frame', 'ground', 'reusable', 'three', 'ballistic']);
  assert.equal(/premium|titanium|lifetime|resole|finer build|for life|warrant|guarantee/i.test(JSON.stringify(L.LADDERS)), false);
  assert.deepEqual([L.rungOf('tool', 'premium').id, L.rungOf('bag', 'premium').id, L.rungOf('shoes', 'resole').id], ['kit', 'plain', 'closed']);      // pieces graded on the old top rungs
  assert.match(L.rungOf('whistle', 'rescue').test, /ISO 12402-8/); assert.equal(/states the decibels/.test(JSON.stringify(L.LADDERS)), false);      // round four: a maker's own decibels are not a test
  assert.match(L.rungOf('mask', 'n95').test, /6 in 10 fell short/); assert.match(L.rungOf('watch', 'sensor').test, /7 days or more, or solar/); assert.match(L.rungOf('mask', 'hood').name, /EN 403 or ASTM E2952/); assert.match(L.rungOf('outfit', 'three').test, /20,000 mm/);
  // every flag and every need a ladder or a rung names has its note, and every note is used
  const used = new Set(L.LADDERS.flatMap(x => [x.flag, x.needs, ...x.rungs.flatMap(r => [r.flag, r.needs])]).filter(Boolean));
  assert.deepEqual([...used].sort(), Object.keys(L.FLAGS).sort());
  for (const [k, F] of Object.entries(L.FLAGS)) {
    assert.equal(typeof F.name === 'string' && F.name.length <= 10 && F.text.length > 20, true, k);
    assert.equal(!F.src || (F.src.length === 2 && /^https:\/\//.test(F.src[1])), true, k);
    for (const [c, N] of Object.entries(F.by || {})) {                       // a country's own line always says where it was read
      assert.equal(/^[A-Z]{2}$/.test(c) && N.text.length > 20 && N.src.length === 2 && /^https:\/\//.test(N.src[1]), true, k + ':' + c);
    }
  }
  // a country with no line gets the words that hold anywhere; no country is assumed
  assert.equal(L.flagNote('blade', 'MY').src[0], 'Act 357, section 6'); assert.equal(L.flagNote('blade', 'my').text.startsWith('Malaysia:'), true);
  assert.equal(L.flagNote('blade', 'SG'), null); assert.equal(L.flagNote('blade', ''), null); assert.equal(L.flagNote('blade', undefined), null);
  assert.equal(L.flagNote('flight', 'MY'), null); assert.equal(L.flagNote('nothing', 'MY'), null);
  assert.equal(/Malaysia|Act 357|SIRIM/.test(Object.values(L.FLAGS).map(F => F.text).join(' ')), false);
});

test('power banks against the airline line: over, under, or only the label can say', () => {
  assert.deepEqual([L.FLY_WH, L.FLY_MOST], [100, 2]);
  assert.deepEqual(L.flight([]), { n: 0, known: 0, over: 0, near: 0, many: false });
  assert.deepEqual(L.flight([{ cap: 37 }, { cap: 74 }]), { n: 2, known: 2, over: 0, near: 0, many: false });
  assert.deepEqual(L.flight([{ cap: 100 }]), { n: 1, known: 1, over: 0, near: 0, many: false });          // a printed 100 Wh is at the line, not over it
  assert.deepEqual(L.flight([{ cap: 99, basis: '26,800 mAh × 3.7 V = 99 Wh stored (estimate).' }, { cap: 90, basis: 'x (estimate)' }]), { n: 2, known: 2, over: 0, near: 1, many: false });   // an estimate just under: only the label can say
  // a figure saved before 1.76 was cut to 85%: the line is on what is stored, so 86 Wh given is 101 Wh stored
  assert.deepEqual(L.flight([{ cap: 86, basis: '27,300 mAh × 3.7 V × 0.85 = 86 Wh (estimate).' }]), { n: 1, known: 1, over: 1, near: 0, many: false });
  assert.deepEqual(L.flight([{ cap: 101 }, {}, { cap: null }]), { n: 3, known: 1, over: 1, near: 0, many: true });
  assert.equal(L.flight(undefined).n, 0); assert.equal(L.flight([null, { cap: 'x' }]).known, 0);
});

// ---------- the field ----------
const D = '2026-12-01';      // the day of these tests; every date below is made up

test('a piece stands on its own dates: expired, due, soon, ready, or nothing to keep up', () => {
  const up = it => { const x = L.upkeep(it, D); return [x.state, x.kind, x.d]; };
  assert.deepEqual(L.CONDS, ['expired', 'due', 'soon', 'ready', 'none']);
  assert.deepEqual(up({}), ['none', '', null]); assert.deepEqual(up(null), ['none', '', null]); assert.deepEqual(up({ rung: 'fl1', createdAt: '2026-01-01T00:00:00Z' }), ['none', '', null]);
  // a best-before date: the last 30 days are soon, as on To do
  assert.deepEqual(up({ bestBefore: '2026-11-22' }), ['expired', 'expiry', -9]);
  assert.deepEqual(up({ bestBefore: '2026-12-01' }), ['soon', 'expiry', 0]);
  assert.deepEqual(up({ bestBefore: '2026-12-30' }), ['soon', 'expiry', 29]);
  assert.deepEqual(up({ bestBefore: '2026-12-31' }), ['ready', 'expiry', 30]);
  // a check every so many months, from the day it was last checked, or the day it was logged: soon in its last 3 days
  assert.deepEqual(up({ checkEveryMonths: 3, lastChecked: '2026-08-17' }), ['due', 'check', -14]);
  assert.deepEqual(up({ checkEveryMonths: 3, lastChecked: '2026-09-04' }), ['soon', 'check', 3]);
  assert.deepEqual(up({ checkEveryMonths: 3, lastChecked: '2026-09-05' }), ['ready', 'check', 4]);
  assert.deepEqual(up({ checkEveryMonths: 3, createdAt: '2026-11-01T08:00:00.000Z' }), ['ready', 'check', 62]);
  assert.deepEqual(up({ checkEveryMonths: 0, lastChecked: '2020-01-01' }), ['none', '', null]);      // no interval, no check
  // with both, the one that asks for a look first speaks
  assert.deepEqual(up({ bestBefore: '2027-06-01', checkEveryMonths: 3, lastChecked: '2026-08-17' }), ['due', 'check', -14]);
  assert.deepEqual(up({ bestBefore: '2026-11-22', checkEveryMonths: 3, lastChecked: '2026-08-17' }), ['expired', 'expiry', -9]);
  assert.deepEqual(up({ bestBefore: '2026-12-20', checkEveryMonths: 3, lastChecked: '2026-11-30' }), ['soon', 'expiry', 19]);
  // the share of its time that is left: of the check's interval, or of the time since it was logged
  assert.equal(L.upkeep({ checkEveryMonths: 3, lastChecked: '2026-12-01' }, D).share, 1);
  assert.equal(Math.round(L.upkeep({ checkEveryMonths: 2, lastChecked: '2026-11-01' }, D).share * 100), 51);      // 31 of 61 days left
  assert.equal(L.upkeep({ checkEveryMonths: 3, lastChecked: '2026-08-17' }, D).share, 0);
  assert.equal(L.upkeep({ bestBefore: '2027-01-30', createdAt: '2026-10-02T00:00:00Z' }, D).share, 0.5);       // logged 60 days before today, 60 days to go
  assert.equal(L.upkeep({ bestBefore: '2027-01-30' }, D).share, 1); assert.equal(L.upkeep({ bestBefore: '2026-11-22' }, D).share, 0);   // no day it was logged: full until it has passed
});

test('the field view: each slot by the worst of what it carries, and what to fix first', () => {
  const held = { light: [{ id: 't', rung: 'fl1' }], power: [{ id: 'p1', checkEveryMonths: 3, lastChecked: '2026-08-17' }, { id: 'p2', checkEveryMonths: 3, lastChecked: '2026-11-20' }],
    mask: [{ id: 'm', bestBefore: '2026-12-10' }], watch: [{ id: 'w', checkEveryMonths: 12, lastChecked: '2026-03-01' }], tq: [{ id: 'q', rung: 'tq' }],
    cash: [{ rung: 'notes', tick: true }], meds: [{ rung: 'day', tick: true, bestBefore: '2026-11-22', createdAt: '2026-06-01' }] };
  const k = L.kit(['cash', 'meds'], held, {}), f = L.field(k, held, D), st = id => f.slots.find(x => x.id === id).state;
  assert.deepEqual(['light', 'power', 'mask', 'watch', 'cash', 'meds', 'tq', 'hat', 'papers'].map(st), ['none', 'due', 'soon', 'ready', 'none', 'expired', 'waits', 'empty', 'empty']);
  assert.equal(f.slots.find(x => x.id === 'tq').wait, 'class'); assert.equal(f.slots.length, 23);       // a tourniquet with no practice waits for it
  assert.deepEqual([f.look, f.ready, f.empty, f.waits], [3, 3, 16, 1]); assert.equal(f.look + f.ready + f.empty + f.waits, 23);
  // the worst first: what has expired, then what is overdue, then what is due soon; a second power bank that is in order is not listed
  assert.deepEqual(f.fix.map(p => [p.id, p.it.id || 'tick', p.state, p.d]), [['meds', 'tick', 'expired', -9], ['power', 'p1', 'due', -14], ['mask', 'm', 'soon', 9]]);
  assert.deepEqual([f.next.id, f.next.it.id, f.next.d], ['power', 'p2', 81]);               // what comes up next among the pieces in order
  assert.equal(f.slots.find(x => x.id === 'power').up.it.id, 'p1'); assert.equal(f.slots.find(x => x.id === 'light').up, null);
  // with the class in date nothing changes for the slot; with nothing dated there is nothing to fix and nothing next
  assert.equal(L.field(L.kit(['cash', 'meds'], held, { class: true }), held, D).slots.find(x => x.id === 'tq').state, 'none');
  const plain = { light: [{ id: 't' }] }, g = L.field(L.kit([], plain), plain, D);
  assert.deepEqual([g.look, g.ready, g.empty, g.waits, g.fix.length, g.next], [0, 1, 22, 0, 0, null]);
  assert.deepEqual(L.field(L.kit([], {}), undefined, D).fix, []); assert.equal(L.field(null, {}, D).slots.length, 0);
  // a tick with nothing behind it is carried with nothing to keep up; medicine and a food bar can be given a day
  assert.equal(L.field(L.kit(['light'], {}), {}, D).slots.find(x => x.id === 'light').state, 'none'); assert.deepEqual(L.DATED, ['meds', 'food']);
});

test('three tiers and a Grail: Essential is the line, makeshift sits under it and is not a tier', () => {
  assert.deepEqual(L.TIERS.slice(L.BASIC, L.GRAIL), ['Essential', 'Rated', 'Pro']); assert.equal(L.TIERS[L.GRAIL], 'Grail'); assert.equal(L.TIERS[L.MAKESHIFT], 'Makeshift');
  assert.deepEqual([L.MAKESHIFT, L.BASIC, L.GRAIL], [1, 2, 5]);
  assert.equal(L.setName(L.MAKESHIFT), '');                                                  // there is no makeshift set
  assert.deepEqual([2, 3, 4, 5].map(L.setName), ['Essential set', 'Rated set', 'Pro set', 'Grail set']);
  // a makeshift rung never fills a slot, on any ladder
  for (const x of L.LADDERS) for (const r of x.rungs.filter(r => r.tier === L.MAKESHIFT && !r.none)) assert.equal(L.slot(x.id, [{ rung: r.id }], false, {}).tier < L.BASIC, true, x.id);
});

// ---------- the two slots added in 1.94.0 ----------

test('a food bar and a map with a compass: two slots of the day bag, each on the four-tier ladder with a Grail', () => {
  for (const id of ['food', 'nav']) {
    const X = L.ladder(id);
    assert.ok(X && X.layer === 'bag' && X.core === false && L.isTick(id), id);
    assert.deepEqual(X.rungs.map(r => r.tier), [1, 2, 3, 4, 5], id);                    // Makeshift, Essential, Rated, Pro, Grail
    assert.equal(X.rungs[0].none, true, id); assert.equal(X.rungs.slice(1).every(r => !r.none && r.name && r.test), true, id);
    assert.equal(X.max, 5, id); assert.ok(Array.isArray(X.src) && /^https:/.test(X.src[1]), id);
  }
  assert.deepEqual(L.ladder('nav').rungs.map(r => r.id), ['online', 'offline', 'paper', 'compass', 'sight']);      // offline map, then a paper map, then a compass
  assert.ok(L.DATED.includes('food') && !L.DATED.includes('nav'));                       // a bar has a date; a map does not
  // an empty slot is Makeshift: nothing carried. A tick fills it, at the rung that was said
  const none = L.kit([], {}), bar = L.kit(['food', 'nav'], { food: [{ tick: true, rung: 'heat' }], nav: [{ tick: true, rung: 'offline' }] });
  assert.deepEqual(['food', 'nav'].map(id => none.slots.find(z => z.id === id).tier), [0, 0]);
  assert.deepEqual(['food', 'nav'].map(id => bar.slots.find(z => z.id === id).tier), [3, 2]);
  assert.equal(bar.coverage.filled, 2);
  // neither is a core thing: a set does not wait for them
  assert.equal(L.CORE.includes('food') || L.CORE.includes('nav'), false); assert.equal(L.CORE.length, 6);
  // a bar past its date is the first thing to fix
  const held = { food: [{ tick: true, rung: 'bar', bestBefore: '2026-11-01', createdAt: '2026-06-01' }] };
  assert.deepEqual(L.field(L.kit(['food'], held), held, '2026-12-04').fix.map(p => [p.id, p.state]), [['food', 'expired']]);
});
