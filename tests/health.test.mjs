import test from 'node:test';
import assert from 'node:assert/strict';
import * as H from '../js/health.js';
import { LEVELS } from '../js/levels.js';
import * as K from '../js/kits.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} is not ${b}`);
const T = '2026-03-10';

// ---------- the toilet ----------

test('a day at the toilet starts from the review’s medians, marked as an estimate', () => {
  const d = H.toiletDay([{}, {}, {}], {});
  near(d.pees, 18); near(d.poos, 3.3); near(d.bags, 21.3);                  // three people, one use to a bag
  assert.equal(d.est, true); assert.equal(d.estCount, true); assert.equal(d.estBag, true); assert.equal(d.counted, 0);
  assert.deepEqual(H.START, { pee: 6, poo: 1.1, perBag: 1, pads: 15 });
});

test('a household’s own count takes the place of the medians', () => {
  // The worked example of the design: 2 poos and 12 pees, two pees to a bag, is 8 bags a day.
  const d = H.toiletDay([{ pee: 6, poo: 1 }, { pee: 6, poo: 1 }], { peeBag: 2, pooBag: 1 });
  near(d.bags, 8); assert.equal(d.est, false); assert.equal(d.counted, 2);
  // One person counted, one not: the other still starts on the medians, and the whole stays an estimate.
  const mix = H.toiletDay([{ pee: 5, poo: 2 }, {}], { peeBag: 1, pooBag: 1 });
  near(mix.bags, 5 + 2 + 6 + 1.1); assert.equal(mix.estCount, true); assert.equal(mix.estBag, false); assert.equal(mix.est, true);
  // A count of nought is a count. A blank or a negative is not.
  assert.equal(H.toiletDay([{ pee: 0, poo: 0 }], { peeBag: 1, pooBag: 1 }).bags, 0);
  assert.equal(H.toiletDay([{ pee: -1, poo: 1 }], { peeBag: 1, pooBag: 1 }).counted, 0);
});

test('with two buckets pee needs no bag, so only poos count', () => {
  const d = H.toiletDay([{ pee: 7, poo: 1 }, { pee: 5, poo: 2 }, { pee: 6, poo: 1 }], { pooBag: 1, twin: true });
  near(d.bags, 4); assert.equal(d.est, false);                              // pees to a bag is not asked of a household that bags none
  near(H.toiletDay([{ pee: 7, poo: 1 }], { pooBag: 2, twin: true }).bags, 0.5);
});

test('toilet days: bags over bags a day, and flushing water in front of them', () => {
  const people = [{ pee: 6, poo: 1 }, { pee: 6, poo: 1 }], how = { peeBag: 2, pooBag: 1 };
  const r = H.toiletRead({ people, how, bags: 72, plan: 'bags' });
  near(r.days, 9); near(r.bagDays, 9); assert.equal(r.first, 'bags'); assert.deepEqual(r.open, []); assert.equal(r.est, false);
  // Flushing with stored water comes first, and the bags after it.
  near(H.toiletRead({ people, how, bags: 72, plan: 'flush', flushDays: 4 }).days, 13);
  // A flushing plan whose bucket test was never done counts for nothing, and says so.
  const open = H.toiletRead({ people, how, bags: 72, plan: 'flush', flushDays: null });
  near(open.days, 9); assert.deepEqual(open.open, ['flush']);
  // Water that never runs out flushes for good.
  assert.equal(H.toiletRead({ people, how, bags: 0, plan: 'flush', flushDays: Infinity }).days, Infinity);
  // A plan of bags does not count flushing water it does not mean to use.
  near(H.toiletRead({ people, how, bags: 16, plan: 'bags', flushDays: 30 }).days, 2);
  // Nothing held is nought days. Bags nobody has counted are nought too, and the read says what to say.
  assert.equal(H.toiletRead({ people, how, bags: 0, plan: '' }).days, 0);
  assert.deepEqual(H.toiletRead({ people, how, bags: 0, loose: true, plan: 'bags' }).open, ['bags']);
});

test('a child in nappies is counted in nappies, once the household has said how many a day', () => {
  const base = { people: [{ pee: 6, poo: 1 }], how: { peeBag: 1, pooBag: 1 }, bags: 70, plan: 'bags' };
  const r = H.toiletRead({ ...base, nappies: { on: true, perDay: 6, have: 30 } });
  near(r.bagDays, 10); near(r.nappyDays, 5); near(r.days, 5); assert.equal(r.first, 'nappies');
  // Until it has, nappies are not counted (there is no published figure to start from), and the read says so.
  const open = H.toiletRead({ ...base, nappies: { on: true, perDay: null, have: 30 } });
  near(open.days, 10); assert.deepEqual(open.open, ['nappies']);
  near(H.toiletRead({ ...base, nappies: { on: false, perDay: 6, have: 0 } }).days, 10);
});

// ---------- daily medicine ----------

const med = over => ({ name: 'Medicine A', qty: 1, cap: 30, perDay: 1, countedAt: T, ...over });

test('medicine counts down by itself from the day it was counted', () => {
  const [g] = H.medGroups([med()], '2026-03-20');
  near(g.doses, 20); near(g.days, 20); assert.equal(g.open, true); near(g.low, 20);      // no restock date: the lowest point is not known, so today's days stand
  near(H.medGroups([med({ perDay: 2 })], '2026-03-20')[0].days, 5);                       // 30 less 20 taken, at two a day
  near(H.medGroups([med()], '2026-06-01')[0].doses, 0);                                   // it never goes below nought
  near(H.medGroups([med({ countedAt: '2026-04-01' })], T)[0].doses, 30);                  // a count dated ahead is not run down
  near(H.medGroups([med({ countedAt: '', createdAt: '2026-03-05T08:00:00.000Z' })], T)[0].doses, 25);
});

test('the lowest point is the days held today, less the days to the next restock', () => {
  // The worked example of the design: 30 days today, 18 until the restock, is 12.
  const [g] = H.medGroups([med({ restock: '2026-03-28' })], T);
  near(g.days, 30); assert.equal(g.until, 18); near(g.low, 12); assert.equal(g.open, false); assert.equal(g.overdue, false);
  near(H.medGroups([med({ cap: 10, restock: '2026-03-28' })], T)[0].low, 0);              // it runs out before the restock
  // A restock date that has passed counts as today, and is marked overdue.
  const late = H.medGroups([med({ restock: '2026-03-01' })], T)[0];
  assert.equal(late.until, 0); assert.equal(late.overdue, true); near(late.low, 30);
});

test('one medicine in two places is one medicine; medicine past its date counts for nothing', () => {
  const g = H.medGroups([med({ qty: 1, cap: 20 }), med({ name: ' medicine a ', qty: 2, cap: 5, countedAt: '2026-03-08' }), med({ name: 'Medicine B', perDay: 3, cap: 30 })], T);
  assert.equal(g.length, 2);
  const a = g.find(x => x.key === 'medicine a');
  near(a.logged, 30); near(a.doses, 28);                                    // counted from the earlier of the two days: two doses taken since
  near(H.medGroups([med({ bestBefore: '2026-03-09' })], T)[0].doses, 0);
  near(H.medGroups([med({ bestBefore: T })], T)[0].doses, 30);                // in date on its last day
  // A thing taken only when needed has no doses a day, and is not a daily medicine.
  assert.equal(H.medGroups([med({ perDay: null }), med({ perDay: 0 })], T).length, 0);
  // The one that runs out first is at the top.
  assert.equal(g[0].name, 'Medicine B');
});

test('doses taken since the count come out of the first pack given, and the rest stay whole', () => {
  const [g] = H.medGroups([med({ id: 'home', cap: 10 }), med({ id: 'bag', cap: 10 })], '2026-03-22');      // 12 days at one a day
  near(g.doses, 8); assert.deepEqual(g.parts, [{ id: 'home', logged: 10, doses: 0 }, { id: 'bag', logged: 10, doses: 8 }]);
  assert.deepEqual(H.medGroups([med({ id: 'home', cap: 10 }), med({ id: 'bag', cap: 10 })], '2026-03-14')[0].parts.map(p => p.doses), [6, 10]);
  assert.deepEqual(H.medGroups([med({ id: 'x', cap: 10, bestBefore: '2026-03-01' }), med({ id: 'y', cap: 10 })], T)[0].parts.map(p => p.doses), [0, 10]);
});

test('the household’s medicine: the first to run out sets the days', () => {
  const g = H.medGroups([med({ restock: '2026-03-28' }), med({ name: 'Medicine B', cap: 60, perDay: 2, restock: '2026-03-20', vital: true })], T);
  const m = H.medRead(g, true);
  assert.equal(m.applies, true); assert.equal(m.n, 2); near(m.days, 12); assert.equal(m.first.name, 'Medicine A'); assert.equal(m.vital, true); assert.equal(m.cold, false);
  // Someone takes medicine and none is logged: nought days, and the read says so.
  const none = H.medRead([], true);
  assert.equal(none.days, 0); assert.equal(none.unlogged, true); assert.equal(none.applies, true);
  // Nobody takes any: it does not apply, and it never holds the number back.
  const off = H.medRead([], false);
  assert.equal(off.applies, false); assert.equal(off.days, Infinity);
  // Logged medicine applies even where the interview was never answered.
  assert.equal(H.medRead(H.medGroups([med()], T), false).applies, true);
});

// ---------- the one number ----------

test('the number is the first of the toilet and the medicine to run out', () => {
  const t = H.toiletRead({ people: [{ pee: 6, poo: 1 }, { pee: 6, poo: 1 }], how: { peeBag: 2, pooBag: 1 }, bags: 72, plan: 'bags' });
  const m = H.medRead(H.medGroups([med({ restock: '2026-03-28' })], T), true);
  const n = H.number(t, m);
  near(n.days, 9); assert.equal(n.first, 'toilet'); assert.deepEqual(n.next, { days: 14, name: 'Two weeks' }); assert.equal(n.pct, 64); assert.equal(n.est, false);
  // Two weeks takes 112 bags, so 40 more.
  assert.deepEqual(H.lift(14, t, m), { days: 14, what: 'bags', add: 40 });
  // With more bags the medicine is first, and the step is doses.
  const t2 = H.toiletRead({ people: [{ pee: 6, poo: 1 }], how: { peeBag: 1, pooBag: 1 }, bags: 700, plan: 'bags' }), n2 = H.number(t2, m);
  near(n2.days, 12); assert.equal(n2.first, 'med');
  assert.deepEqual(H.lift(14, t2, m), { days: 14, what: 'med', add: 2, name: 'Medicine A' });
  assert.equal(H.lift(9, t, m), null);                                       // already there
});

test('the number with nothing to run out, and what is still open', () => {
  const forever = H.toiletRead({ people: [{}], how: {}, bags: 0, plan: 'flush', flushDays: Infinity });
  const n = H.number(forever, H.medRead([], false));
  assert.equal(n.days, Infinity); assert.equal(n.first, ''); assert.equal(n.next, null); assert.equal(n.pct, 100);
  // Marks: three days, a week, two weeks, a month, three months.
  const at = d => H.number({ days: d, est: false, open: [] }, H.medRead([], false));
  assert.equal(at(0).next.days, 3); assert.equal(at(3).next.days, 7); assert.equal(at(13.9).next.days, 14); assert.equal(at(30).next.days, 90); assert.equal(at(90).next, null);
  assert.equal(at(1.5).pct, 50);
  // Medicine taken and not logged holds the number at nought, and is the first thing to do.
  const un = H.number(at(9) && { days: 9, est: true, open: ['bags'] }, H.medRead([], true));
  assert.equal(un.days, 0); assert.equal(un.first, 'med'); assert.deepEqual(un.open, ['bags', 'medicine']); assert.equal(un.est, true);
  assert.deepEqual(H.lift(3, { days: 9, flushDays: 0, bags: 9, day: { bags: 1 }, first: 'bags' }, H.medRead([], true)), { days: 3, what: 'med', add: 0, name: '' });
  // Nappies first: the step is nappies.
  const np = H.toiletRead({ people: [{ pee: 6, poo: 1 }], how: { peeBag: 1, pooBag: 1 }, bags: 700, plan: 'bags', nappies: { on: true, perDay: 5, have: 10 } });
  assert.deepEqual(H.lift(7, np, H.medRead([], false)), { days: 7, what: 'nappies', add: 25 });
});

// ---------- what an illness takes ----------

test('rehydration salts: a floor from the people in the home', () => {
  assert.equal(H.orsNeedMl({ adults: 3 }), 3 * 3 * 3 * 300);                 // 8,100 mL
  assert.equal(H.orsNeedMl({ adults: 1, kids: { baby: 1, k1: 1, k4: 1, k7: 1 } }), 9 * (300 + 100 + 200 + 300 + 300));
  assert.equal(H.orsNeedMl({}), 0);
  // The amount after each loose stool, by weight: the four bands of the WHO's plan for treating diarrhoea at home.
  assert.deepEqual([3, 4.9, 5, 9.9, 10, 20, 20.1, 70].map(H.orsAfter), [50, 50, 100, 100, 200, 200, 300, 300]);
  assert.equal(H.orsAfter(''), null);
  // What is held makes: sachets times what one makes. A pack with no figure is unknown, and never guessed.
  assert.deepEqual(H.orsHave([{ qty: 2, cap: 10, makesMl: 200 }, { qty: 3, cap: null, makesMl: 1000 }]), { ml: 7000, unknown: false });
  assert.deepEqual(H.orsHave([{ qty: 1, cap: 10 }]), { ml: 0, unknown: true });
  assert.equal(H.enough(8100, 8100, false), true); assert.equal(H.enough(7000, 8100, false), false); assert.equal(H.enough(7000, 8100, true), null); assert.equal(H.enough(9000, 8100, true), true);
});

test('fever medicine: courses from the pack’s own daily limit and its own days', () => {
  // 24 doses, at most 8 a day, see a doctor after 3 days: one course.
  near(H.feverCourses([{ qty: 1, cap: 24, maxDay: 8, seeDays: 3 }]).courses, 1);
  near(H.feverCourses([{ qty: 2, cap: 20, maxDay: 4, seeDays: 3 }, { qty: 1, cap: 12, maxDay: 4, seeDays: 3 }]).courses, 40 / 12 + 1);
  assert.deepEqual(H.feverCourses([{ qty: 1, cap: 24 }]), { courses: 0, unknown: true });
  assert.deepEqual(H.feverCourses([{ qty: 1, cap: null, maxDay: 4, seeDays: 3 }]), { courses: 0, unknown: true });
  assert.deepEqual(H.feverCourses([{ qty: 0, cap: 24, maxDay: 4, seeDays: 3 }]), { courses: 0, unknown: false });
});

// ---------- the ladders ----------

const bare = () => ({ held: 3, next: 7, kit: {},
  aid: { heads: 3, adults: 3, kits: 0, kitDated: null, trained: false, trainedN: 0, places: 3, kitPlaces: 0 },
  bleed: { adults: 3, cls: false, trainedN: 0, bags: 0, tqBags: 0 },
  med: { applies: false, daily: 0, some: false, low: Infinity, unlogged: false, open: false, capped: false, spare: '', inBag: false, second: false, cold: false },
  pharm: { kids: 0, fever: false, feverKids: false, ors: false, dated: false, enoughOrs: false, enoughFever: false, bags: 0, bagsWith: 0 },
  ill: { dengue: '', bags: 0, bagsMasks: 0 },
  toilet: { plan: '', flush: false, bagsAny: false, absorb: false, days: 0, own: false, buckets: 0 },
  hands: { soap: false, own: false, days: 0, sanitiser: false, bags: 0, bagsSan: 0 },
  body: { period: '', nappies: '', padsDays: Infinity, nappyDays: Infinity, padsOpen: false },
  waste: { bags: false, own: false, days: 0, open: false, place: false } });
const kitWith = (...ids) => Object.fromEntries(ids.map(i => [i, 'said']));
const tierKit = (part, upTo) => kitWith(...K.KITS.filter(k => k.part === part && k.tier > 0 && k.tier <= upTo).map(k => k.id));
const mk = over => { const c = bare(); for (const [k, v] of Object.entries(over || {})) c[k] = typeof v === 'object' && v ? { ...c[k], ...v } : v; return c; };
const tiers = (c, said, pillar) => Object.fromEntries(H.read(c, said, pillar).parts.map(p => [p.id, p.tier]));

test('nine parts in two pillars, five tiers each, and every rung a test', () => {
  assert.deepEqual(H.PARTS.filter(p => p.pillar === 'health').map(p => p.id), ['aid', 'bleed', 'med', 'pharm', 'ill']);
  assert.deepEqual(H.PARTS.filter(p => p.pillar === 'hygiene').map(p => p.id), ['toilet', 'hands', 'body', 'waste']);
  assert.equal(H.PARTS.length, 9); assert.deepEqual(H.PILLARS, ['health', 'hygiene']);
  for (const p of H.PARTS) { assert.deepEqual(p.rungs.map(r => r.tier), [1, 2, 3, 4, 5]); for (const r of p.rungs) assert.ok(r.name && r.test && !/\.$/.test(r.test) && (r.lack || r.ask), r.id); }
  assert.equal(new Set(H.PARTS.flatMap(p => p.rungs.map(r => r.id))).size, 45);
  // Every rung says which band it stands in: the first is makeshift, under the line, and the next two hold the line.
  for (const p of H.PARTS) assert.deepEqual(p.rungs.slice(0, 3).map(r => r.band), ['low', 'ess', 'ess'], p.id);
  // No rung names a brand, a price, or a number of days above three.
  for (const r of H.PARTS.flatMap(p => p.rungs)) assert.ok(!/\b(7|14|30|90) days\b|a week|two weeks|a month|warrant|premium|RM|\$/.test(r.name + ' ' + r.test), r.id);
});

test('a home with nothing holds no tier; medicine does not apply and never holds the grade back', () => {
  const r = H.read(bare(), {}, 'health'), g = H.read(bare(), {}, 'hygiene');
  assert.deepEqual(tiers(bare(), {}, 'health'), { aid: 0, bleed: 0, med: 0, pharm: 0, ill: 0 }); assert.equal(r.grade, 0); assert.deepEqual(r.weak, ['aid', 'bleed', 'pharm', 'ill']); assert.equal(r.toNext, 0);
  assert.deepEqual(tiers(bare(), {}, 'hygiene'), { toilet: 0, hands: 0, body: 0, waste: 0 }); assert.equal(g.grade, 0);
  assert.deepEqual(g.parts.map(p => p.next.miss), ['bags that line the toilet', 'soap', 'a basin and a cloth, or body wipes', 'rubbish bags']);
  assert.equal(H.read(bare(), {}).parts.length, 9);                              // with no pillar named, every part
  assert.equal(r.parts.find(p => p.id === 'med').applies, false); assert.equal(r.parts.find(p => p.id === 'med').next, null);
  assert.deepEqual(r.parts.filter(p => p.applies).map(p => p.next.miss), ['a first-aid kit at home', 'a tourniquet at home', 'fever medicine', 'masks']);
  // A household that plans to flush is asked for its water and its bucket test instead.
  assert.equal(H.readPart('toilet', { ...bare(), toilet: { ...bare().toilet, plan: 'flush' } }, {}).next.miss, 'water kept for flushing, and your bucket test');
  // The household's word holds the first rung of each of those.
  assert.deepEqual(tiers(bare(), { a1: 1, b1: 1, p1: 1, i1: 1 }, 'health'), { aid: 1, bleed: 1, med: 0, pharm: 1, ill: 1 });
  assert.deepEqual(tiers(bare(), { t1: 1, h1: 1, y1: 1, w1: 1 }, 'hygiene'), { toilet: 1, hands: 1, body: 1, waste: 1 });
});

test('first aid: a kit for the headcount, in date, the kit complete, every adult and every place; the class stands beside the kit', () => {
  assert.equal(tiers(mk({ aid: { kits: 1 } }), {}).aid, 2);
  const five = mk({ aid: { heads: 5, kits: 1 } });
  assert.equal(tiers(five, {}).aid, 1);                                      // one kit is sized for four
  assert.equal(H.readPart('aid', five, {}).next.miss, 'a first-aid kit for every 4 people');
  assert.equal(tiers(mk({ aid: { heads: 5, kits: 2 } }), {}).aid, 2);
  const kit = { kits: 1, kitDated: true, trained: true, trainedN: 1 };
  assert.equal(H.readPart('aid', mk({ aid: { kits: 1 } }), {}).next.miss, 'log the earliest date in your kit');
  assert.equal(H.readPart('aid', mk({ aid: { kits: 1, kitDated: false } }), {}).next.miss, 'replace what is past its date in the kit');
  assert.equal(tiers(mk({ aid: { kits: 1, kitDated: true } }), {}).aid, 3);      // the kit's own rungs ask for no class: a complete kit shows as complete
  assert.equal(tiers(mk({ aid: kit }), {}).aid, 3);
  // Pro is the kit complete: the rung names the first thing of the list that is missing, in the list's own order.
  assert.equal(H.readPart('aid', mk({ aid: kit }), {}).next.miss, 'plasters and gauze pads');
  const all = tierKit('aid', 4), but = id => { const k = { ...all }; delete k[id]; return k; };
  assert.equal(H.readPart('aid', mk({ aid: kit, kit: but('burn') }), {}).next.miss, 'burn gel dressings');
  assert.equal(tiers(mk({ aid: kit, kit: all }), {}).aid, 4);
  assert.equal(tiers(mk({ aid: { kits: 1 }, kit: all }), {}).aid, 2);          // the list does not stand in for the date
  assert.equal(tiers(mk({ aid: { kits: 1, kitDated: true }, kit: all }), {}).aid, 4);      // complete, with nobody trained yet
  // An option of the kit (a splint, a face shield) is never asked for.
  assert.ok(!('splint' in all) && !('shield' in all));
  assert.equal(H.readPart('aid', mk({ aid: kit, kit: all }), {}).next.miss, 'every adult with a first-aid class in date');
  assert.equal(H.readPart('aid', mk({ aid: { ...kit, trainedN: 3 }, kit: all }), {}).next.miss, 'a first-aid kit in every place you keep');
  assert.equal(tiers(mk({ aid: { ...kit, trainedN: 3, kitPlaces: 3 }, kit: all }), {}).aid, 5);
});

test('bleeding: a tourniquet, then gauze and a bandage, then the class, then every bag and two trained', () => {
  assert.equal(tiers(bare(), { b1: 1 }).bleed, 1);                             // pressing with a cloth is the household's to say
  assert.equal(tiers(mk({ kit: kitWith('tq') }), {}).bleed, 2);
  assert.equal(H.readPart('bleed', mk({ kit: kitWith('tq') }), {}).next.miss, 'packing gauze');
  assert.equal(H.readPart('bleed', mk({ kit: kitWith('tq', 'gauze') }), {}).next.miss, 'a pressure bandage');
  const trio = kitWith('tq', 'gauze', 'pressure');
  assert.equal(tiers(mk({ kit: trio }), {}).bleed, 3);
  // Gauze and a bandage with no tourniquet hold nothing above the first rung: the ladder is climbed in order.
  assert.equal(tiers(mk({ kit: kitWith('gauze', 'pressure') }), {}).bleed, 0);
  assert.equal(H.readPart('bleed', mk({ kit: trio }), {}).next.miss, 'a bleeding-control class in date');
  assert.equal(H.readPart('bleed', mk({ kit: trio, bleed: { cls: true, trainedN: 1 } }), {}).next.miss, 'trauma shears');
  const pro = { ...trio, ...kitWith('shears', 'marker') };
  assert.equal(tiers(mk({ kit: pro, bleed: { cls: true, trainedN: 1 } }), {}).bleed, 4);
  assert.equal(tiers(mk({ kit: pro }), {}).bleed, 3);                          // the tools do not stand in for the class
  assert.equal(H.readPart('bleed', mk({ kit: pro, bleed: { cls: true, trainedN: 1 } }), {}).next.miss, 'list your grab bags as places');
  assert.equal(H.readPart('bleed', mk({ kit: pro, bleed: { cls: true, trainedN: 1, bags: 2, tqBags: 1 } }), {}).next.miss, 'a tourniquet in every grab bag');
  assert.equal(H.readPart('bleed', mk({ kit: pro, bleed: { cls: true, trainedN: 1, bags: 2, tqBags: 2 } }), {}).next.miss, 'two adults with a bleeding-control class in date');
  assert.equal(tiers(mk({ kit: pro, bleed: { cls: true, trainedN: 2, bags: 2, tqBags: 2 } }), {}).bleed, 5);
  assert.equal(tiers(mk({ kit: pro, bleed: { adults: 1, cls: true, trainedN: 1, bags: 1, tqBags: 1 } }), {}).bleed, 5);   // one adult cannot be two
  // Chest seals and a blanket are options: holding them changes no tier, and no rung ever names them.
  assert.equal(tiers(mk({ kit: { ...trio, ...kitWith('seal', 'warm') } }), {}).bleed, 3);
  for (const r of H.PARTS.find(p => p.id === 'bleed').rungs) assert.ok(!/seal|blanket/i.test(r.name + r.test), r.id);
});

test('medicine: the rungs follow the rank held and the next one', () => {
  const on = over => mk({ med: { applies: true, daily: 1, some: true, low: 0, ...over } });
  assert.equal(tiers(on({}), {}).med, 1);
  assert.equal(H.readPart('med', on({}), {}).next.miss, 'three days of medicine left on the day before you restock');
  assert.equal(tiers(on({ low: 3 }), {}).med, 2);
  assert.equal(H.readPart('med', on({ low: 3 }), {}).next.miss, 'say you keep a written list');
  assert.equal(tiers(on({ low: 3 }), { m3: 1 }).med, 3);                     // the rank held is three days
  // The same medicine in a household that holds two weeks: three days is no longer Rated.
  const two = { ...on({ low: 3 }), held: 14, next: 30 };
  assert.equal(tiers(two, { m3: 1 }).med, 2); assert.equal(H.readPart('med', two, { m3: 1 }).next.miss, 'two weeks of medicine left on the day before you restock');
  assert.equal(tiers({ ...on({ low: 14 }), held: 14, next: 30 }, { m3: 1 }).med, 3);
  // Pro: the next rank's days, or all the prescriber allows, and some in a grab bag.
  assert.equal(H.readPart('med', on({ low: 3 }), { m3: 1 }).next.miss, 'a week of medicine left before a restock, or say it is all your prescriber allows');
  assert.equal(H.readPart('med', on({ low: 7 }), { m3: 1 }).next.miss, 'some of it in a grab bag');
  assert.equal(tiers(on({ low: 7, inBag: true }), { m3: 1 }).med, 4);
  assert.equal(tiers(on({ low: 3, capped: true, inBag: true }), { m3: 1 }).med, 4);
  // Grail: a second place, and the cold when something needs it.
  assert.equal(H.readPart('med', on({ low: 7, inBag: true }), { m3: 1 }).next.miss, 'three days of it at a second place');
  assert.equal(tiers(on({ low: 7, inBag: true, second: true }), { m3: 1 }).med, 5);
  const cold = on({ low: 7, inBag: true, second: true, cold: true });
  assert.equal(tiers(cold, { m3: 1 }).med, 4); assert.equal(H.readPart('med', cold, { m3: 1 }).next.miss, 'say how you keep it cold'); assert.equal(tiers(cold, { m3: 1, m5: 1 }).med, 5);
  // Not logged at all: no tier, and the step is to log it.
  assert.equal(tiers(mk({ med: { applies: true, unlogged: true, low: 0 } }), {}).med, 0);
  assert.equal(H.readPart('med', mk({ med: { applies: true, unlogged: true, low: 0 } }), {}).next.miss, 'log your daily medicine');
});

test('medicine: a spare of what someone cannot do without', () => {
  // No daily medicine, but an inhaler is needed: the part applies, and waits for the spare.
  const need = mk({ med: { applies: true, spare: 'a spare inhaler, in date' } });
  assert.equal(tiers(need, {}).med, 0); assert.equal(H.readPart('med', need, {}).next.miss, 'a spare inhaler, in date');
  const got = mk({ med: { applies: true } });
  assert.equal(tiers(got, {}).med, 2); assert.equal(tiers(got, { m3: 1 }).med, 3);
  // With daily medicine, the spare is asked for at Basic.
  const both = mk({ med: { applies: true, daily: 1, some: true, low: 9, spare: 'a spare pair of glasses' } });
  assert.equal(tiers(both, {}).med, 1); assert.equal(H.readPart('med', both, {}).next.miss, 'a spare pair of glasses');
});

test('the toilet: bags and something that soaks up, then bags by the household’s own count for its rank', () => {
  assert.equal(tiers(mk({ toilet: { plan: 'flush', flush: true } }), {}).toilet, 1);
  const basic = { bagsAny: true, absorb: true };
  assert.equal(H.readPart('toilet', mk({ toilet: { bagsAny: true } }), {}).rungs[1].miss, 'something that soaks up: cat litter or sawdust');
  assert.equal(tiers(mk({ toilet: basic }), {}).toilet, 2);
  assert.equal(H.readPart('toilet', mk({ toilet: basic }), {}).next.miss, 'count your pees and poos on a normal day');
  assert.equal(H.readPart('toilet', mk({ toilet: { ...basic, own: true, days: 2 } }), {}).next.miss, 'bags for three days');
  const rated = { ...basic, own: true, days: 3 };
  assert.equal(tiers(mk({ toilet: rated }), {}).toilet, 3);
  assert.equal(tiers({ ...mk({ toilet: rated }), held: 7, next: 14 }, {}).toilet, 2);       // a household that holds a week needs a week of bags
  assert.equal(H.readPart('toilet', mk({ toilet: rated }), {}).next.miss, 'bags for a week');
  assert.equal(H.readPart('toilet', mk({ toilet: { ...rated, days: 7 } }), {}).next.miss, 'a bucket toilet with a seat and lid');
  assert.equal(tiers(mk({ toilet: { ...rated, days: 7, buckets: 1 } }), {}).toilet, 4);
  assert.equal(H.readPart('toilet', mk({ toilet: { ...rated, days: 7, buckets: 1 } }), {}).next.miss, 'a second bucket, so pee and poo stay apart');
  const twin = mk({ toilet: { ...rated, days: 7, buckets: 2 } });
  assert.equal(tiers(twin, {}).toilet, 4); assert.equal(H.readPart('toilet', twin, {}).next.miss, 'a bin with a lid for used bags');
  assert.equal(tiers(mk({ toilet: { ...rated, days: 7, buckets: 2 }, kit: kitWith('usedbin') }), {}).toilet, 5);
  // Soap and sanitiser belong to hands now, and what someone needs each month to the body: neither holds the toilet back.
  for (const r of H.PARTS.find(p => p.id === 'toilet').rungs) assert.ok(!/soap|sanitiser|period|napp/i.test(r.name + r.test), r.id);
  // Paper is an option: many households wash with water.
  assert.equal(K.kitItem('paper').tier, 0);
});

test('hands: soap, then soap that lasts the rank by the household’s own use, then a wash point', () => {
  assert.equal(tiers(bare(), { h1: 1 }).hands, 1);
  assert.equal(tiers(mk({ hands: { soap: true } }), {}).hands, 2);
  // How long a bar lasts is the household's to say: the app assumes nothing.
  assert.equal(H.readPart('hands', mk({ hands: { soap: true, days: 99 } }), {}).next.miss, 'say how long one soap lasts you');
  assert.equal(H.readPart('hands', mk({ hands: { soap: true, own: true, days: 2 } }), {}).next.miss, 'soap for three days');
  assert.equal(H.readPart('hands', mk({ hands: { soap: true, own: true, days: 3 } }), {}).next.miss, 'hand sanitiser, 60% alcohol or more');
  const rated = { soap: true, own: true, days: 3, sanitiser: true };
  assert.equal(tiers(mk({ hands: rated }), {}).hands, 3);
  assert.equal(tiers({ ...mk({ hands: rated }), held: 14, next: 30 }, {}).hands, 2);          // a household that holds two weeks needs two weeks of soap
  assert.equal(H.readPart('hands', mk({ hands: rated }), {}).next.miss, 'soap for a week');
  assert.equal(H.readPart('hands', mk({ hands: { ...rated, days: 7 } }), {}).next.miss, 'a container with a tap for washing hands');
  assert.equal(H.readPart('hands', mk({ hands: { ...rated, days: 7 }, kit: kitWith('tap') }), {}).next.miss, 'a basin to catch the water');
  const pro = mk({ hands: { ...rated, days: 7 }, kit: kitWith('tap', 'basin') });
  assert.equal(tiers(pro, {}).hands, 4); assert.equal(H.readPart('hands', pro, {}).next.miss, 'a second wash point where food is made');
  const top = { ...rated, days: 7, bags: 2, bagsSan: 1 };
  assert.equal(H.readPart('hands', mk({ hands: top, kit: kitWith('tap', 'basin', 'tap2') }), {}).next.miss, 'hand sanitiser in every grab bag');
  assert.equal(tiers(mk({ hands: { ...top, bagsSan: 2 }, kit: kitWith('tap', 'basin', 'tap2') }), {}).hands, 5);
});

test('body and teeth: a wash kit, what someone needs for the rank, laundry, the bags', () => {
  assert.equal(tiers(bare(), { y1: 1 }).body, 1);
  assert.equal(H.readPart('body', mk({ kit: kitWith('washkit') }), {}).next.miss, 'a toothbrush and paste for each person');
  const basic = kitWith('washkit', 'teeth');
  assert.equal(tiers(mk({ kit: basic }), {}).body, 2);
  // What someone needs each month or each day is part of Basic, and counted in days from Rated.
  assert.equal(tiers(mk({ kit: basic, body: { period: 'period supplies at home' } }), {}).body, 1);
  assert.equal(H.readPart('body', mk({ kit: basic, body: { nappies: 'nappies at home' } }), {}).next.miss, 'nappies at home');
  assert.equal(H.readPart('body', mk({ kit: basic, body: { padsDays: 2 } }), {}).next.miss, 'period supplies for three days');
  assert.equal(H.readPart('body', mk({ kit: basic, body: { padsDays: 2, padsOpen: true } }), {}).next.miss, 'say how many are in a pack of period supplies');
  assert.equal(H.readPart('body', mk({ kit: basic, body: { padsDays: 30, nappyDays: 1 } }), {}).next.miss, 'nappies for three days');
  assert.equal(H.readPart('body', mk({ kit: basic }), {}).next.miss, 'a towel for each person');           // nobody needs either: nothing is asked
  const rated = { ...basic, ...kitWith('towel') };
  assert.equal(tiers(mk({ kit: rated }), {}).body, 3);
  assert.equal(H.readPart('body', mk({ kit: rated, body: { padsDays: 5 } }), {}).next.miss, 'period supplies for a week');
  assert.equal(H.readPart('body', mk({ kit: rated }), {}).next.miss, 'laundry soap, a line and pegs');
  const pro = { ...rated, ...kitWith('laundry', 'groom') };
  assert.equal(tiers(mk({ kit: pro }), {}).body, 4); assert.equal(tiers(mk({ kit: { ...pro, ...kitWith('bagwash') } }), {}).body, 5);
});

test('waste: bags and a bin, then bags for the rank by the household’s own count and a place, then lids on stored water, then a clean-up kit', () => {
  assert.equal(tiers(bare(), { w1: 1 }).waste, 1);
  assert.equal(H.readPart('waste', mk({ waste: { bags: true } }), {}).next.miss, 'a bin with a lid');
  const basic = mk({ waste: { bags: true }, kit: kitWith('bin') });
  assert.equal(tiers(basic, {}).waste, 2); assert.equal(H.readPart('waste', basic, {}).next.miss, 'say how long one rubbish bag lasts you');
  const w = o => mk({ waste: { bags: true, own: true, ...o }, kit: kitWith('bin') });
  assert.equal(H.readPart('waste', w({ days: 1, open: true }), {}).next.miss, 'say how many are in a pack of rubbish bags');
  assert.equal(H.readPart('waste', w({ days: 1 }), {}).next.miss, 'rubbish bags for three days');
  assert.equal(H.readPart('waste', w({ days: 3 }), {}).next.miss, 'a place away from living space for rubbish that is not collected');
  assert.equal(tiers(w({ days: 3, place: true }), {}).waste, 3);
  assert.equal(H.readPart('waste', w({ days: 3, place: true }), {}).next.miss, 'a lid on everything that holds water');
  const lid = o => mk({ waste: { bags: true, own: true, place: true, ...o }, kit: kitWith('bin', 'lids') });
  assert.equal(tiers(lid({ days: 3 }), {}).waste, 4);                          // a lid is cheap, and does not wait for a clean-up kit
  assert.equal(H.readPart('waste', lid({ days: 3 }), {}).next.miss, 'rubbish bags for a week');
  assert.equal(H.readPart('waste', lid({ days: 7 }), {}).next.miss, 'waterproof boots');
  const kit = kitWith('bin', 'boots', 'wgloves', 'goggles', 'cmask', 'cleaner', 'mop'), pro = mk({ waste: { bags: true, own: true, days: 7, place: true }, kit });
  assert.equal(tiers(pro, {}).waste, 3); assert.equal(H.readPart('waste', pro, {}).next.miss, 'a lid on everything that holds water');      // the clean-up kit does not stand in for the lid
  assert.equal(tiers(mk({ waste: { bags: true, own: true, days: 7, place: true }, kit: { ...kit, ...kitWith('lids') } }), {}).waste, 5);
  // Where dengue occurs, or the household has not said, a lid on stored water is Essential; where it does not, it is better gear.
  const band = dengue => H.readPart('waste', { ...bare(), ill: { ...bare().ill, dengue } }, {}).rungs[3].band;
  assert.deepEqual([band('yes'), band(''), band('no')], ['ess', 'ess', 'gear']);
  assert.deepEqual([H.bandAt('waste', 4, { ill: { dengue: 'no' } }), H.bandAt('waste', 4, { ill: { dengue: 'yes' } }), H.bandAt('waste', 4), H.bandAt('waste', 5)], ['gear', 'ess', 'ess', 'gear']);
});

test('the pharmacy: fever medicine and salts, in date and enough by the household’s own packs, then each job', () => {
  assert.equal(tiers(mk({ pharm: { fever: true } }), {}).pharm, 1);
  assert.equal(H.readPart('pharm', mk({ pharm: { fever: true } }), {}).next.miss, 'rehydration salts');
  const basic = { fever: true, ors: true };
  assert.equal(tiers(mk({ pharm: basic }), {}).pharm, 2);
  // With a child at home, the fever medicine must be one made for children.
  assert.equal(tiers(mk({ pharm: { ...basic, kids: 1 } }), {}).pharm, 1);
  assert.equal(H.readPart('pharm', mk({ pharm: { ...basic, kids: 1 } }), {}).next.miss, 'fever medicine made for children');
  assert.equal(tiers(mk({ pharm: { ...basic, kids: 1, feverKids: true } }), {}).pharm, 2);
  const steps = [[{}, 'log the date on each, and replace what is past it'], [{ dated: true }, 'more rehydration salts'], [{ dated: true, enoughOrs: null }, 'say how much one sachet of rehydration salts makes'],
    [{ dated: true, enoughOrs: true }, 'more fever medicine'], [{ dated: true, enoughOrs: true, enoughFever: null }, 'enter the daily limit and the days from your fever medicine’s pack'], [{ dated: true, enoughOrs: true, enoughFever: true }, 'allergy tablets']];
  for (const [o, miss] of steps) assert.equal(H.readPart('pharm', mk({ pharm: { ...basic, ...o } }), {}).next.miss, miss);
  const rated = { ...basic, dated: true, enoughOrs: true, enoughFever: true };
  assert.equal(tiers(mk({ pharm: rated }), {}).pharm, 3);
  // Each job: a thing held, or the household's word that a medicine is not for it. Only a medicine with a caution can be set aside.
  const jobs = kitWith('antihist', 'antacid', 'itch');
  assert.equal(H.readPart('pharm', mk({ pharm: rated, kit: jobs }), {}).next.miss, 'ibuprofen, or say it is not for you');
  assert.equal(tiers(mk({ pharm: rated, kit: { ...jobs, pain: 'skip', stopper: 'log' } }), {}).pharm, 4);
  assert.deepEqual(K.KITS.filter(k => k.skip).map(k => k.id), ['pain', 'stopper']);
  for (const k of K.KITS.filter(x => x.skip)) assert.ok(k.who, k.id);
  const pro = { ...jobs, pain: 'skip', stopper: 'log' };
  assert.equal(H.readPart('pharm', mk({ pharm: rated, kit: pro }), {}).next.miss, 'antifungal cream');
  const grail = { ...pro, ...kitWith('fungus', 'eyedrops', 'tooth') };
  assert.equal(H.readPart('pharm', mk({ pharm: rated, kit: grail }), {}).next.miss, 'list your grab bags as places');
  assert.equal(H.readPart('pharm', mk({ pharm: { ...rated, bags: 2, bagsWith: 1 }, kit: grail }), {}).next.miss, 'fever medicine and rehydration salts in every grab bag');
  assert.equal(tiers(mk({ pharm: { ...rated, bags: 2, bagsWith: 2 }, kit: grail }), {}).pharm, 5);
});

test('illness: a thermometer and masks, repellent where dengue may occur, a sick-room set, masks in the bags', () => {
  assert.equal(tiers(bare(), { i1: 1 }).ill, 1);
  assert.equal(H.readPart('ill', mk({ kit: kitWith('masks') }), {}).next.miss, 'a thermometer');
  const basic = kitWith('thermo', 'masks');
  assert.equal(tiers(mk({ kit: basic }), {}).ill, 2);
  // Repellent is asked for unless the household says dengue does not occur where it lives. Not said counts as "may occur".
  assert.equal(H.readPart('ill', mk({ kit: basic }), {}).next.miss, 'mosquito repellent');
  assert.equal(H.readPart('ill', mk({ kit: basic, ill: { dengue: 'yes' } }), {}).next.miss, 'mosquito repellent');
  assert.equal(H.readPart('ill', mk({ kit: basic, ill: { dengue: 'no' } }), {}).next.miss, 'say every adult has read the fever lines under “Know this”');
  // The danger signs are the household's to say it has read: the app cannot see that.
  const rep = { ...basic, ...kitWith('repellent') };
  assert.equal(tiers(mk({ kit: rep }), {}).ill, 2); assert.equal(tiers(mk({ kit: rep }), { i3: 1 }).ill, 3);
  assert.equal(tiers(mk({ kit: basic }), { i3: 1 }).ill, 2);                   // its word does not stand in for the repellent
  assert.equal(tiers(mk({ kit: basic, ill: { dengue: 'no' } }), { i3: 1 }).ill, 3);
  assert.equal(H.readPart('ill', mk({ kit: rep }), { i3: 1 }).next.miss, 'bleach or disinfectant');
  const pro = { ...rep, ...kitWith('bleach', 'apart') };
  assert.equal(tiers(mk({ kit: pro }), { i3: 1 }).ill, 4);
  assert.equal(H.readPart('ill', mk({ kit: pro, ill: { bags: 2, bagsMasks: 1 } }), { i3: 1 }).next.miss, 'masks in every grab bag');
  assert.equal(tiers(mk({ kit: pro, ill: { bags: 2, bagsMasks: 2 } }), { i3: 1 }).ill, 5);
});

test('a kit is data: every thing says why, belongs to a part, and can be found or said', () => {
  const parts = H.PARTS.map(p => p.id);
  assert.equal(new Set(K.KITS.map(k => k.id)).size, K.KITS.length);
  for (const k of K.KITS) {
    assert.ok(parts.includes(k.part) && k.name && k.miss && k.why && /\.$/.test(k.why), k.id);
    assert.ok([0, 2, 3, 4, 5].includes(k.tier), k.id);
    assert.ok(!(k.g && k.s), k.id);
    // No thing names a dose, a brand or a price.
    assert.ok(!/\b\d+ ?(mg|ml|tablets?)\b|\bRM ?\d|\$/i.test([k.name, k.why, k.n, k.who].join(' ')), k.id);
  }
  // What the rules read: gear and stock the app can see are read from the log alone, never from a word; a word stands for what
  // cannot be logged; and only a thing with a caution can be set aside.
  const seen = k => k.id === 'tq' || k.id === 'pain', st = K.kitState(seen, { 'k:tq': true, 'k:gauze': true, 'k:marker': true, 'x:pain': true, 'x:stopper': true, 'x:antacid': true });
  assert.equal(st.tq, 'log'); assert.equal(st.gauze, ''); assert.equal(st.marker, 'said'); assert.equal(st.pain, 'log'); assert.equal(st.stopper, 'skip'); assert.equal(st.antacid, ''); assert.equal(st.pressure, '');
  assert.equal(K.loggable(K.KITS.find(k => k.id === 'gauze')), true); assert.equal(K.loggable(K.KITS.find(k => k.id === 'marker')), false); assert.equal(K.loggable(null), false);
  assert.deepEqual(K.readKit({ kit: st }, 'bleed').map(k => [k.id, k.state, k.need]).slice(0, 3), [['tq', 'log', true], ['gauze', '', true], ['pressure', '', true]]);
  assert.equal(K.readKit({ kit: st }, 'bleed').find(k => k.id === 'seal').need, false);
});

test('the grade is the lowest part that applies, by pillar, with how far it is to the tier above', () => {
  const c = mk({ aid: { kits: 1, kitDated: true, trained: true, trainedN: 1 }, toilet: { bagsAny: true, absorb: true }, hands: { soap: true }, pharm: { fever: true, ors: true }, kit: kitWith('tq', 'thermo', 'masks', 'washkit', 'teeth', 'bin'),
    waste: { bags: true }, med: { applies: true, daily: 1, some: true, low: 1 } });
  const r = H.read(c, {}, 'health');
  assert.deepEqual(tiers(c, {}, 'health'), { aid: 3, bleed: 2, med: 1, pharm: 2, ill: 2 }); assert.equal(r.grade, 1); assert.deepEqual(r.weak, ['med']); assert.equal(r.toNext, 80);
  const off = mk({ aid: { kits: 1 }, pharm: { fever: true, ors: true }, kit: kitWith('tq', 'thermo', 'masks') });
  assert.equal(H.read(off, {}, 'health').grade, 2); assert.deepEqual(H.read(off, {}, 'health').weak, ['aid', 'bleed', 'pharm', 'ill']); assert.equal(H.read(off, {}, 'health').toNext, 0);
  // Hygiene is graded on its own four parts: a weak pharmacy does not hold it back, and a missing toilet does not hold Health back.
  const g = H.read(c, {}, 'hygiene');
  assert.deepEqual(tiers(c, {}, 'hygiene'), { toilet: 2, hands: 2, body: 2, waste: 2 }); assert.equal(g.grade, 2); assert.equal(g.toNext, 0);
  assert.equal(H.read(mk({ aid: { kits: 1 } }), {}, 'hygiene').grade, 0);
});

test('the days of the rank held and of the next one come from the ladder’s own lengths', () => {
  assert.deepEqual(H.spans(LEVELS, 0), { held: 3, next: 7 });
  assert.deepEqual(H.spans(LEVELS, 40), { held: 3, next: 7 });
  assert.deepEqual(H.spans(LEVELS, 50), { held: 7, next: 14 });
  assert.deepEqual(H.spans(LEVELS, 60), { held: 14, next: 30 });
  assert.deepEqual(H.spans(LEVELS, 80), { held: 90, next: 365 });
  assert.deepEqual(H.spans(LEVELS, 100), { held: 365, next: 365 });
  assert.deepEqual(H.MARKS.map(x => x[0]), [3, 7, 14, 30, 90]);
});

test('a ladder is climbed in order: a rung above one that waits for the household’s word is not held', () => {
  // Everything the app can see of Pro is there (a week at its lowest, some in a bag), but nobody has said a written list is kept.
  const c = mk({ med: { applies: true, daily: 1, some: true, low: 7, inBag: true } });
  const P = H.readPart('med', c, {});
  assert.equal(P.tier, 2); assert.equal(P.next.id, 'm3'); assert.equal(P.next.miss, 'say you keep a written list');
  const m4 = P.rungs.find(r => r.id === 'm4');
  assert.equal(m4.ok, false); assert.equal(m4.can, false); assert.equal(m4.miss, 'say you keep a written list');
  // Said, the rungs above it count at once.
  assert.equal(H.readPart('med', c, { m3: '2026-12-03' }).tier, 4);
  // The first rung is another way in: Basic is held without it.
  const t = mk({ toilet: { plan: 'bags', bagsAny: true, absorb: true } });
  assert.equal(H.readPart('toilet', t, {}).tier, 2);
  // and a household that plans on bags is not shown as flushing
  assert.equal(H.readPart('toilet', t, {}).rungs[0].ok, false);
});

test('skill stands beside the kit: a first-aid class, and the tourniquet practised or a bleeding-control class', () => {
  const ck = c => H.skillChecks(c).map(x => [x.id, x.band, x.group, x.ok]);
  assert.deepEqual(ck(bare()), [['sk-aid', 'ess', 'skill', false], ['sk-tq', 'ess', 'skill', false], ['sk-guide', 'ess', 'guide', false]]);
  assert.deepEqual(ck({ aid: { trained: true }, bleed: {} }).map(x => x[3]), [true, false, false]);
  assert.deepEqual(ck({ aid: {}, bleed: { skill: true } }).map(x => x[3]), [false, true, false]);
  assert.deepEqual(ck(undefined).map(x => x[3]), [false, false, false]);
  assert.deepEqual(ck({ guide: '2026-12-04' }).map(x => x[3]), [false, false, true]);      // the offline guide, proven in flight mode: a row of its own
  for (const x of H.skillChecks(bare()).slice(0, 2)) assert.ok(x.name && x.miss && x.cta && x.go === 'proof:skills' && x.groupName === 'Trained hands', x.id);
  const g = H.skillChecks(bare())[2]; assert.ok(g.go === 'guide' && g.groupName === 'Offline first-aid guide' && /opens offline/.test(g.miss) && /no signal/.test(g.name) && !/\d\s?(mg|ml|g)\b/i.test(JSON.stringify(g)));
});
