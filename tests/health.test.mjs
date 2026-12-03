import test from 'node:test';
import assert from 'node:assert/strict';
import * as H from '../js/health.js';
import { LEVELS } from '../js/levels.js';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} is not ${b}`);
const T = '2026-03-10';

// ---------- the toilet ----------

test('a day at the toilet starts from the review’s medians, marked as an estimate', () => {
  const d = H.toiletDay([{}, {}, {}], {});
  near(d.pees, 18); near(d.poos, 3.3); near(d.bags, 21.3);                  // three people, one use to a bag
  assert.equal(d.est, true); assert.equal(d.estCount, true); assert.equal(d.estBag, true); assert.equal(d.counted, 0);
  assert.deepEqual(H.START, { pee: 6, poo: 1.1, perBag: 1 });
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

const bare = () => ({ held: 3, next: 7,
  aid: { heads: 3, adults: 3, kits: 0, kitDated: null, trained: false, trainedN: 0, tq: false, bleed: false, places: 3, kitPlaces: 0 },
  med: { applies: false, daily: 0, some: false, low: Infinity, unlogged: false, open: false, capped: false, spare: '', inBag: false, second: false, cold: false },
  toilet: { plan: '', flush: false, bagsAny: false, absorb: false, soap: false, sanitiser: false, days: 0, own: false, buckets: 0, period: '', nappies: '' },
  ill: { kids: 0, fever: false, feverKids: false, thermo: false, ors: false, dated: false, enoughOrs: false, enoughFever: false, masks: false, repellent: false, antiseptic: false, dressing: false, bags: 0, bagsWith: 0 } });
const mk = over => { const c = bare(); for (const [k, v] of Object.entries(over || {})) c[k] = typeof v === 'object' && v ? { ...c[k], ...v } : v; return c; };
const tiers = (c, said) => Object.fromEntries(H.read(c, said).parts.map(p => [p.id, p.tier]));

test('four parts, five tiers each, and every rung a test', () => {
  assert.deepEqual(H.PARTS.map(p => p.id), ['aid', 'med', 'toilet', 'ill']);
  for (const p of H.PARTS) { assert.deepEqual(p.rungs.map(r => r.tier), [1, 2, 3, 4, 5]); for (const r of p.rungs) assert.ok(r.name && r.test && !/\.$/.test(r.test) && (r.lack || r.ask), r.id); }
  assert.equal(new Set(H.PARTS.flatMap(p => p.rungs.map(r => r.id))).size, 20);
  assert.deepEqual(H.TIERS, ['', 'Improvised', 'Basic', 'Rated', 'Pro', 'Grail']);
  // No rung names a brand, a price, or a number of days above three.
  for (const r of H.PARTS.flatMap(p => p.rungs)) assert.ok(!/\b(7|14|30|90) days\b|a week|two weeks|a month|warrant|premium|RM|\$/.test(r.name + ' ' + r.test), r.id);
});

test('a home with nothing holds no tier; medicine does not apply and never holds the grade back', () => {
  const r = H.read(bare(), {});
  assert.deepEqual(tiers(bare(), {}), { aid: 0, med: 0, toilet: 0, ill: 0 }); assert.equal(r.grade, 0); assert.deepEqual(r.weak, ['aid', 'toilet', 'ill']);
  assert.equal(r.parts.find(p => p.id === 'med').applies, false); assert.equal(r.parts.find(p => p.id === 'med').next, null);
  assert.deepEqual(r.parts.filter(p => p.applies).map(p => p.next.miss), ['a first-aid kit at home', 'bags that line the toilet', 'fever medicine']);
  // A household that plans to flush is asked for its water and its bucket test instead.
  assert.equal(H.readPart('toilet', { ...bare(), toilet: { ...bare().toilet, plan: 'flush' } }, {}).next.miss, 'water kept for flushing, and your bucket test');
  // The household's word holds the first rung of each of those.
  assert.deepEqual(tiers(bare(), { a1: 1, t1: 1, i1: 1 }), { aid: 1, med: 0, toilet: 1, ill: 1 });
});

test('first aid: a kit for the headcount, in date, a class, a bleeding kit, every adult and every place', () => {
  assert.equal(tiers(mk({ aid: { kits: 1 } }), {}).aid, 2);
  const five = mk({ aid: { heads: 5, kits: 1 } });
  assert.equal(tiers(five, {}).aid, 1);                                      // one kit is sized for four
  assert.equal(H.readPart('aid', five, {}).next.miss, 'a first-aid kit for every 4 people');
  assert.equal(tiers(mk({ aid: { heads: 5, kits: 2 } }), {}).aid, 2);
  const kit = { kits: 1, kitDated: true, trained: true, trainedN: 1 };
  assert.equal(H.readPart('aid', mk({ aid: { kits: 1 } }), {}).next.miss, 'log the earliest date in your kit');
  assert.equal(H.readPart('aid', mk({ aid: { kits: 1, kitDated: false } }), {}).next.miss, 'replace what is past its date in the kit');
  assert.equal(H.readPart('aid', mk({ aid: { kits: 1, kitDated: true } }), {}).next.miss, 'a first-aid class in date');
  assert.equal(tiers(mk({ aid: kit }), {}).aid, 3);
  assert.equal(H.readPart('aid', mk({ aid: kit }), {}).next.miss, 'a tourniquet at home');
  const bleed = mk({ aid: { ...kit, tq: true, bleed: true } });
  assert.equal(tiers(bleed, {}).aid, 3); assert.equal(H.readPart('aid', bleed, {}).next.miss, 'say a pressure bandage and gauze are with it');
  assert.equal(tiers(bleed, { a4: 1 }).aid, 4);
  assert.equal(tiers(mk({ aid: { ...kit, tq: true } }), { a4: 1 }).aid, 3);  // its word does not stand in for the class
  assert.equal(H.readPart('aid', bleed, { a4: 1 }).next.miss, 'every adult with a first-aid class in date');
  assert.equal(H.readPart('aid', mk({ aid: { ...kit, tq: true, bleed: true, trainedN: 3 } }), { a4: 1 }).next.miss, 'a first-aid kit in every place you keep');
  // Grail is checked by the app alone. Its bleeding kit is still the household's to say, one rung down.
  assert.equal(tiers(mk({ aid: { ...kit, tq: true, bleed: true, trainedN: 3, kits: 1, kitPlaces: 3 } }), { a4: 1 }).aid, 5);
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

test('toilet and hands: bags, then bags by the household’s own count for its rank', () => {
  assert.equal(tiers(mk({ toilet: { plan: 'flush', flush: true } }), {}).toilet, 1);
  const basic = { bagsAny: true, absorb: true, soap: true };
  assert.equal(H.readPart('toilet', mk({ toilet: { bagsAny: true } }), {}).rungs[1].miss, 'something that soaks up: cat litter or sawdust');
  assert.equal(H.readPart('toilet', mk({ toilet: { bagsAny: true, absorb: true } }), {}).rungs[1].miss, 'soap');
  assert.equal(tiers(mk({ toilet: basic }), {}).toilet, 2);
  assert.equal(H.readPart('toilet', mk({ toilet: basic }), {}).next.miss, 'count your pees and poos on a normal day');
  assert.equal(H.readPart('toilet', mk({ toilet: { ...basic, own: true, days: 2 } }), {}).next.miss, 'bags for three days');
  assert.equal(H.readPart('toilet', mk({ toilet: { ...basic, own: true, days: 3 } }), {}).next.miss, 'hand sanitiser, 60% alcohol or more');
  const rated = { ...basic, own: true, days: 3, sanitiser: true };
  assert.equal(tiers(mk({ toilet: rated }), {}).toilet, 3);
  assert.equal(tiers({ ...mk({ toilet: rated }), held: 7, next: 14 }, {}).toilet, 2);       // a household that holds a week needs a week of bags
  assert.equal(H.readPart('toilet', mk({ toilet: rated }), {}).next.miss, 'bags for a week');
  assert.equal(H.readPart('toilet', mk({ toilet: { ...rated, days: 7 } }), {}).next.miss, 'a bucket toilet with a seat and lid');
  assert.equal(tiers(mk({ toilet: { ...rated, days: 7, buckets: 1 } }), {}).toilet, 4);
  assert.equal(H.readPart('toilet', mk({ toilet: { ...rated, days: 7, buckets: 1 } }), {}).next.miss, 'a second bucket, so pee and poo stay apart');
  const twin = mk({ toilet: { ...rated, days: 7, buckets: 2 } });
  assert.equal(tiers(twin, {}).toilet, 4); assert.equal(H.readPart('toilet', twin, {}).next.miss, 'say you keep a container with a tap for hands'); assert.equal(tiers(twin, { t5: 1 }).toilet, 5);
  // What someone needs is part of Basic: period supplies, nappies.
  assert.equal(tiers(mk({ toilet: { ...basic, period: 'period supplies' } }), {}).toilet, 0);
  assert.equal(H.readPart('toilet', mk({ toilet: { ...basic, nappies: 'nappies' } }), {}).rungs[1].miss, 'nappies');
});

test('illness: the basics, then in date and enough by the household’s own packs', () => {
  assert.equal(tiers(mk({ ill: { fever: true } }), {}).ill, 1);
  assert.equal(H.readPart('ill', mk({ ill: { fever: true } }), {}).next.miss, 'a thermometer');
  const basic = { fever: true, thermo: true, ors: true };
  assert.equal(tiers(mk({ ill: basic }), {}).ill, 2);
  // With a child at home, the fever medicine must be one made for children.
  assert.equal(tiers(mk({ ill: { ...basic, kids: 1 } }), {}).ill, 1);
  assert.equal(H.readPart('ill', mk({ ill: { ...basic, kids: 1 } }), {}).next.miss, 'fever medicine made for children');
  assert.equal(tiers(mk({ ill: { ...basic, kids: 1, feverKids: true } }), {}).ill, 2);
  const steps = [[{}, 'log the date on each, and replace what is past it'], [{ dated: true }, 'more rehydration salts'], [{ dated: true, enoughOrs: null }, 'say how much one sachet of rehydration salts makes'],
    [{ dated: true, enoughOrs: true }, 'more fever medicine'], [{ dated: true, enoughOrs: true, enoughFever: null }, 'enter the daily limit and the days from your fever medicine’s pack'], [{ dated: true, enoughOrs: true, enoughFever: true }, 'masks']];
  for (const [o, miss] of steps) assert.equal(H.readPart('ill', mk({ ill: { ...basic, ...o } }), {}).next.miss, miss);
  const rated = { ...basic, dated: true, enoughOrs: true, enoughFever: true, masks: true };
  assert.equal(tiers(mk({ ill: rated }), {}).ill, 3);
  assert.equal(tiers(mk({ ill: { ...rated, repellent: true, antiseptic: true, dressing: true } }), {}).ill, 4);
  assert.equal(H.readPart('ill', mk({ ill: { ...rated, repellent: true, antiseptic: true, dressing: true } }), {}).next.miss, 'list your grab bags as places');
  assert.equal(H.readPart('ill', mk({ ill: { ...rated, repellent: true, antiseptic: true, dressing: true, bags: 2, bagsWith: 1 } }), {}).next.miss, 'fever medicine and rehydration salts in every grab bag');
  assert.equal(tiers(mk({ ill: { ...rated, repellent: true, antiseptic: true, dressing: true, bags: 2, bagsWith: 2 } }), {}).ill, 5);
});

test('the grade is the lowest part that applies', () => {
  const c = mk({ aid: { kits: 1, kitDated: true, trained: true, trainedN: 1 }, toilet: { bagsAny: true, absorb: true, soap: true }, ill: { fever: true, thermo: true, ors: true },
    med: { applies: true, daily: 1, some: true, low: 1 } });
  const r = H.read(c, {});
  assert.deepEqual(tiers(c, {}), { aid: 3, med: 1, toilet: 2, ill: 2 }); assert.equal(r.grade, 1); assert.deepEqual(r.weak, ['med']);
  const off = mk({ aid: { kits: 1 }, toilet: { bagsAny: true, absorb: true, soap: true }, ill: { fever: true, thermo: true, ors: true } });
  assert.equal(H.read(off, {}).grade, 2); assert.deepEqual(H.read(off, {}).weak, ['aid', 'toilet', 'ill']);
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
  const t = mk({ toilet: { plan: 'bags', bagsAny: true, absorb: true, soap: true } });
  assert.equal(H.readPart('toilet', t, {}).tier, 2);
  // and a household that plans on bags is not shown as flushing
  assert.equal(H.readPart('toilet', t, {}).rungs[0].ok, false);
});
