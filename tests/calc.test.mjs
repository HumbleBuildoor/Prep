import test from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../js/calc.js';
import { DEFAULT_SETTINGS, DEFAULT_SCENARIOS } from '../js/defaults.js';

const TODAY = '2026-11-27';
const S = { ...DEFAULT_SETTINGS, areas: ['water', 'food', 'fuel', 'power', 'medical', 'hygiene', 'pets'], adults: 2, dogs: 1, cats: 2, flameMinPerDay: 30, flameSet: true };   // a cooking figure of the household's own, so the older tests stand
const scn = id => DEFAULT_SCENARIOS.find(x => x.id === id);
const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} is not within ${tol} of ${b}`);
const food = (o) => ({ area: 'food', qty: 1, location: 'Home', category: 'Rice & Grains', source: 'LABEL', ...o });

test('dates: days left, month arithmetic, status thresholds', () => {
  assert.equal(C.daysLeft('2027-01-01', TODAY), 35);
  assert.equal(C.daysLeft('', TODAY), null);
  assert.equal(C.addMonths('2026-11-30', 3), '2027-02-28');
  assert.equal(C.addMonths('2026-01-15', 12), '2027-01-15');
  assert.equal(C.expiryStatus({ bestBefore: '2026-11-26' }, S, TODAY), 'expired');
  assert.equal(C.expiryStatus({ bestBefore: '2027-02-24' }, S, TODAY), 'eatfirst');   // 89 days
  assert.equal(C.expiryStatus({ bestBefore: '2027-02-25' }, S, TODAY), 'soon');       // exactly 90 is no longer "eat first"
  assert.equal(C.expiryStatus({ bestBefore: '2027-05-26' }, S, TODAY), 'ok');         // exactly 180
  assert.equal(C.expiryStatus({}, S, TODAY), 'nodate');
});

test('next due is the earlier of expiry and the next check', () => {
  assert.deepEqual(C.nextDue({ bestBefore: '2027-06-01', checkEveryMonths: 3, lastChecked: '2026-11-01' }), { date: '2027-02-01', kind: 'check' });
  assert.deepEqual(C.nextDue({ bestBefore: '2027-01-01', checkEveryMonths: 3, lastChecked: '2026-11-01' }), { date: '2027-01-01', kind: 'expiry' });
  assert.deepEqual(C.nextDue({}), { date: '', kind: '' });
});

test('oil cap matches the closed form min(oil, food * cap / (1 - cap))', () => {
  const r = C.applyCaps(63149, [{ have: 35360, cap: 0.1 }]);
  near(r.used[0], 63149 * 0.1 / 0.9, 1e-4);
  near(r.total, 63149 / 0.9, 1e-4);
  const small = C.applyCaps(63149, [{ have: 1000, cap: 0.1 }]);
  assert.equal(small.used[0], 1000);
  assert.equal(C.applyCaps(0, [{ have: 5000, cap: 0.1 }]).total, 0);      // oil alone feeds nobody
  assert.equal(C.applyCaps(100, [{ have: 50, cap: 0 }]).total, 150);      // cap 0 means no cap
});

test('water cut: drinking sets the days, washing is counted beside it, one sealed day is held back', () => {
  const items = [{ area: 'water', qty: 10, cap: 1.5, location: 'Home' }];
  const r = C.evaluate(scn('water-cut'), items, { ...S, noResupplyDays: 0 }, TODAY);        // shops counted on from day one, to look at water alone
  assert.deepEqual(r.needs.map(n => n.id), ['water']);
  const [d, w] = r.needs[0].lines;
  near(d.perDay, 2 * 3 + 3 * 0.3); near(w.perDay, 2 * 2);                // 3 L to drink, 2 L to wash at bare minimum, pets on top
  near(r.minDays, (15 - 6) / 6.9);                                        // 6 L, a day for two people, is the reserve
  assert.equal(w.days, 0); assert.equal(w.soft, true); assert.equal(r.needs[0].limit.key, 'water');
  assert.equal(r.status, 'bad');
  near(r.needs[0].info.stock.reserve, 6);
  near(C.evaluate(scn('water-cut'), items, { ...S, reserveDays: 0, noResupplyDays: 0 }, TODAY).minDays, 15 / 6.9);
});

test('shops closed with power on: kitchen works, so all food counts and fuel is not needed', () => {
  const items = [food({ kcal: 3600, protein: 70, qty: 3, needsCooking: true }), food({ kcal: 800, protein: 40, qty: 4, category: 'Protein (canned)' })];
  const r = C.evaluate(scn('shops-closed'), items, S, TODAY);
  const f = r.needs.find(n => n.id === 'food');
  near(f.lines[0].have, 3 * 3600 + 4 * 800);
  near(f.lines[0].days, 14000 / 3200);
  near(f.lines[1].days, (210 + 160) / 120);
  assert.equal(f.limit.key, 'protein');                                  // protein runs out first here
  const relaxed = C.evaluate(scn('shops-closed'), items, { ...S, proteinLimits: false }, TODAY).needs.find(n => n.id === 'food');
  assert.equal(relaxed.limit.key, 'kcal'); near(relaxed.days, 14000 / 3200);
  assert.ok(!r.needs.some(n => n.id === 'fuel'));
  assert.ok(!r.needs.some(n => n.id === 'water'));
});

test('power off at home: food that needs cooking counts only with a usable stove, fuel, and water to cook in', () => {
  const rice = food({ kcal: 3600, qty: 3, needsCooking: true });         // 10,800 kcal
  const tins = food({ kcal: 800, qty: 4, category: 'Protein (canned)' }); //  3,200 kcal
  const twoCans = { area: 'fuel', qty: 2, cap: 30, location: 'Home' };    // 60 min = 2 days at 30 min a day
  const drink = { area: 'water', type: 'drinking', qty: 40, cap: 5, location: 'Home' };       // enough that none has to be boiled
  const wash = { area: 'water', type: 'washing', qty: 10, cap: 20, location: 'Home' };        // 200 L to wash and cook with
  const all = [rice, tins, twoCans, drink, wash];
  const at = (answers, posture) => ({ ...S, posture: posture || 'basic', situation: { answers } });
  const kcalOf = (items, s) => C.evaluate(scn('all-off'), items, s, TODAY).needs.find(n => n.id === 'food').lines[0].have;
  const stove = { stove: 'yes', stoveWhere: 'balcony' };
  near(kcalOf(all, at({})), 3200);                                        // no word on a stove: the fuel cannot be counted on
  near(kcalOf(all, at({ stove: 'yes', stoveWhere: 'nowhere' })), 3200);   // a stove with nowhere ventilated to stand is no stove
  near(kcalOf([rice, tins, drink, wash], at(stove)), 3200);               // no fuel
  const r = C.evaluate(scn('all-off'), all, at(stove), TODAY);
  near(r.needs.find(n => n.id === 'food').lines[0].have, 3200 + 2 * 4200); // rice for the 2 days the fuel lasts, at 4,200 kcal a day
  near(r.needs.find(n => n.id === 'fuel').days, 2);
  near(kcalOf(all, at(stove, 'bare')), 3200 + 2 * 3200);                  // bare minimum: cooked with part of the drinking water, for the 2 days the fuel lasts, at 3,200 kcal a day
  near(kcalOf([rice, tins, twoCans], at(stove, 'bare')), 3200);            // and with no water at all, nothing can be cooked
  near(kcalOf([rice, tins, twoCans, { ...drink, qty: 25 }], at(stove)), 3200);   // basic, but nothing to cook in: every litre is needed for drinking
  // a gas hob that lights without mains is a working kitchen: all the rice counts and stored fuel is not a need
  const gas = C.evaluate(scn('all-off'), [rice, tins, drink, wash], at({ cooking: ['cylinder'], hobNoMains: 'yes' }), TODAY);
  near(gas.needs.find(n => n.id === 'food').lines[0].have, 14000); assert.ok(!gas.needs.some(n => n.id === 'fuel'));
  near(kcalOf([rice, tins, drink, wash], at({ cooking: ['cylinder'] })), 3200);             // not known whether the hob lights: assume it does not
  near(kcalOf([rice, tins, drink, wash], at({ cooking: ['electric'], hobNoMains: 'yes' })), 3200);
});

test('fuel is shared: boiling drinking water is charged to it before cooking', () => {
  const rice = food({ kcal: 3600, qty: 10, needsCooking: true });
  const cans = { area: 'fuel', qty: 4, cap: 70, location: 'Home' };       // 280 min: at 4 min a litre it could boil 70 L
  const wash = { area: 'water', type: 'washing', qty: 10, cap: 20, location: 'Home' };
  const s = { ...S, posture: 'basic', situation: { answers: { stove: 'yes', stoveWhere: 'window' } } };
  const r = C.evaluate(scn('flood'), [rice, cans, wash], s, TODAY);       // 5 days, nothing bottled: every litre drunk is boiled washing water
  const water = r.needs.find(n => n.id === 'water'), fuel = r.needs.find(n => n.id === 'fuel'), fd = r.needs.find(n => n.id === 'food');
  near(water.lines[0].days, 70 / 8.9);                                    // the fuel, not the 200 L, is the limit
  near(water.info.boiledL, 5 * 8.9);
  near(fuel.lines[0].perDay, 30 + 5 * 8.9 * 4 / 5); near(fuel.info.boilMin, 8.9 * 4);
  near(fd.info.heatDays, (280 - 5 * 8.9 * 4) / 30);                       // what is left of the flame after the water
  // with bottled water in reach nothing is boiled, and all the flame cooks
  const bottled = C.evaluate(scn('flood'), [rice, cans, wash, { area: 'water', type: 'drinking', qty: 40, cap: 5, location: 'Home' }], s, TODAY);
  near(bottled.needs.find(n => n.id === 'fuel').lines[0].perDay, 30); near(bottled.needs.find(n => n.id === 'food').info.heatDays, 280 / 30);
});

test('shops that are open are not counted on for the first days; each need has its own target', () => {
  const r = C.evaluate(scn('water-cut'), [], S, TODAY);
  assert.deepEqual(r.needs.map(n => [n.id, n.target]), [['water', 7], ['food', 3], ['pets', 3]]); assert.equal(r.noShop, 3);
  assert.deepEqual(C.evaluate(scn('power-cut'), [], { ...S, situation: { answers: { tapInCut: 'yes' } } }, TODAY).needs.map(n => n.id), ['food', 'power', 'pets']);
  assert.equal(C.evaluate(scn('shops-closed'), [], S, TODAY).needs.find(n => n.id === 'food').target, 30);
  assert.equal(C.evaluate({ ...scn('water-cut'), days: 2 }, [], S, TODAY).needs.find(n => n.id === 'food').target, 2);
  assert.ok(!C.evaluate({ ...scn('water-cut'), real: true }, [], S, TODAY).needs.some(n => n.id === 'food'));   // live, shops are as reported
  // the limit is the need that fails first
  const items = [{ area: 'water', type: 'drinking', qty: 1, cap: 40.5, location: 'Home' }, food({ kcal: 3200, qty: 2, protein: 240 }),
    { area: 'pets', type: 'dogfood', qty: 1, cap: 30, location: 'Home' }, { area: 'pets', type: 'catfood', qty: 2, cap: 30, location: 'Home' }];
  const x = C.evaluate(scn('water-cut'), items, S, TODAY);
  near(x.needs[0].days, 5); near(x.needs[1].days, 2); assert.equal(x.limiting.id, 'food'); near(x.minDays, 2); near(x.ratio, 2 / 7);   // food fails first, on day 2 of the 7
  const fed = C.evaluate(scn('water-cut'), [items[0], food({ kcal: 3200, qty: 3.5, protein: 420 }), items[2], items[3]], S, TODAY);
  assert.equal(fed.limiting.id, 'water'); near(fed.minDays, 5);           // 3.5 days of food meets its 3-day target, so water at 5 of 7 is the limit
  const g = C.gaps([scn('water-cut')], items, S, TODAY).find(q => q.key === 'food:kcal');
  near(g.short, 3200); assert.equal(g.soonestTarget, 3);                  // one more day of food, not five
});

test('fridge and freezer: all of it counts with the power on, a day or two with it off, none with no way to cook', () => {
  const s = (answers) => ({ ...S, situation: { answers } }), D = 2 * 1600;
  const kcal = (id, answers) => C.evaluate(scn(id), [], s(answers), TODAY).needs.find(n => n.id === 'food').lines[0].have;
  near(kcal('shops-closed', { fridgeDays: 'more' }), 4 * D);
  near(kcal('shops-closed', { fridgeDays: 'none' }), 0); near(kcal('shops-closed', {}), 0);
  const stove = { stove: 'yes', stoveWhere: 'balcony' };
  near(kcal('all-off', { fridgeDays: 'week', freezerFull: 'full', ...stove }), 2 * D);
  near(kcal('all-off', { fridgeDays: 'week', freezerFull: 'half', ...stove }), 1 * D);
  near(kcal('all-off', { fridgeDays: 'some', freezerFull: 'full', ...stove }), 1.5 * D);
  near(kcal('all-off', { fridgeDays: 'week', freezerFull: 'full' }), 0);                    // thawing food has to be cooked
  near(kcal('bags', { fridgeDays: 'week' }), 0);
  // live, what was in the freezer stops counting once the power has been off for as long as it holds
  const liveKcal = offFor => C.evaluate({ ...scn('all-off'), real: true, offFor }, [], s({ fridgeDays: 'week', freezerFull: 'full', ...stove }), TODAY).needs.find(n => n.id === 'food').lines[0].have;
  near(liveKcal(0.5), 1.5 * D); near(liveKcal(3), 0);
});

test('heat: what there is to cook on, by how the household cooks', () => {
  const on = { place: 'home', grid: true }, off = { place: 'home', grid: false };
  assert.deepEqual(C.heatFor(on, {}), { kitchen: true, stove: false, owns: false, assumed: false });
  assert.equal(C.heatFor(off, {}).kitchen, false); assert.equal(C.heatFor(off, {}).assumed, true);                    // nothing answered: assume the worse case
  assert.equal(C.heatFor(off, { cooking: ['electric'] }).kitchen, false); assert.equal(C.heatFor(off, { cooking: ['electric'] }).assumed, false);
  assert.equal(C.heatFor(off, { cooking: ['mains'], hobNoMains: 'yes' }).kitchen, true);
  assert.equal(C.heatFor(off, { cooking: ['mains'], hobNoMains: 'no' }).assumed, false);
  assert.equal(C.heatFor(off, { cooking: ['cylinder'], hobNoMains: 'dk' }).assumed, true);
  assert.equal(C.heatFor(off, { cooking: ['portable'], stoveWhere: 'window' }).stove, true);
  assert.equal(C.heatFor(off, { stove: 'yes' }).stove, false); assert.equal(C.heatFor(off, { stove: 'yes' }).owns, true);
  assert.equal(C.heatFor(off, { stove: 'no', stoveWhere: 'balcony' }).stove, false);
  assert.equal(C.heatFor({ place: 'away' }, {}).stove, true);
});

test('leaving with the bags counts only the chosen locations and uses the active ration', () => {
  const items = [food({ kcal: 280, qty: 2, location: 'Bag 1' }), food({ kcal: 280, qty: 2, location: 'Bag 2' }), food({ kcal: 3600, qty: 3, location: 'Home' })];
  const r = C.evaluate(scn('bags'), items, S, TODAY);
  const f = r.needs.find(n => n.id === 'food');
  near(f.lines[0].have, 1120);
  near(f.lines[0].perDay, 2 * 2700);
  assert.ok(r.needs.some(n => n.id === 'water') && r.needs.some(n => n.id === 'power'));
});

test('ration switch changes the household kcal figure', () => {
  const items = [food({ kcal: 3200, qty: 10 })];
  near(C.evaluate(scn('shops-closed'), items, S, TODAY).needs[0].lines[0].days, 10);
  near(C.evaluate(scn('shops-closed'), items, { ...S, rationLevel: 'standard' }, TODAY).needs[0].lines[0].days, 32000 / 4200);
});

test('expired stock: counted by default, never for medicine, and optional for the rest', () => {
  const old = food({ kcal: 1000, qty: 1, bestBefore: '2026-01-01' });
  near(C.evaluate(scn('shops-closed'), [old], S, TODAY).needs[0].lines[0].have, 1000);
  near(C.evaluate(scn('shops-closed'), [old], { ...S, countExpired: false }, TODAY).needs[0].lines[0].have, 0);
  const med = { area: 'medical', name: 'Tablet A', qty: 1, cap: 30, perDay: 1, location: 'Home', bestBefore: '2026-01-01' };
  const r = C.evaluate(scn('shops-closed'), [med], S, TODAY).needs.find(n => n.id === 'medical');
  assert.equal(r.lines[0].have, 0);
});

test('medical: every regular medicine must be within reach; batches of one medicine add up', () => {
  const a1 = { area: 'medical', name: 'Tablet A', qty: 1, cap: 30, perDay: 2, location: 'Home' };
  const a2 = { area: 'medical', name: 'tablet a', qty: 1, cap: 10, perDay: 2, location: 'Bag 1' };
  const b = { area: 'medical', name: 'Tablet B', qty: 1, cap: 60, perDay: 1, location: 'Home' };
  const plaster = { area: 'medical', name: 'Plasters', qty: 1, location: 'Home' };
  const home = C.evaluate(scn('shops-closed'), [a1, a2, b, plaster], S, TODAY).needs.find(n => n.id === 'medical');
  assert.equal(home.lines.length, 2);
  near(home.days, 20);
  const bags = C.evaluate(scn('bags'), [a1, a2, b, plaster], S, TODAY).needs.find(n => n.id === 'medical');
  near(bags.lines.find(l => l.key === 'med:tablet a').days, 5);
  assert.equal(bags.days, 0);                                             // Tablet B is not in a bag
  assert.ok(!C.evaluate(scn('shops-closed'), [plaster], S, TODAY).needs.some(n => n.id === 'medical'));
});

test('hygiene: the essentials set the days; other types are shown but do not limit', () => {
  const soap = { area: 'hygiene', type: 'soap', qty: 2, cap: 12, location: 'Home' };
  const wipes = { area: 'hygiene', type: 'wipes', qty: 1, cap: 2, location: 'Home' };
  const h = C.evaluate(scn('shops-closed'), [soap, wipes], S, TODAY).needs.find(n => n.id === 'hygiene');
  assert.equal(h.days, 0);                                                // no toilet paper logged
  near(h.lines.find(l => l.key === 'soap').days, 12);
  assert.equal(h.lines.find(l => l.key === 'wipes').essential, false);
});

test('pets: dog and cat food are separate lines, divided by the number of each', () => {
  const dog = { area: 'pets', type: 'dogfood', qty: 1, cap: 20, location: 'Home' };
  const cat = { area: 'pets', type: 'catfood', qty: 2, cap: 15, location: 'Home' };
  const p = C.evaluate(scn('shops-closed'), [dog, cat], S, TODAY).needs.find(n => n.id === 'pets');
  near(p.lines[0].days, 20); near(p.lines[1].days, 15); near(p.days, 15);
  assert.ok(!C.evaluate(scn('shops-closed'), [dog], { ...S, dogs: 0, cats: 0 }, TODAY).needs.some(n => n.id === 'pets'));
});

test('gaps: the largest shortfall of each line across all scenarios', () => {
  const items = [{ area: 'water', qty: 10, cap: 1.5, location: 'Home' }];
  const g = C.gaps(DEFAULT_SCENARIOS, items, S, TODAY);
  const w = g.find(x => x.key === 'water:water');
  // A power cut is a water cut too until the household says its taps keep running.
  assert.deepEqual(w.scenarios.sort(), ['Everything off', 'Flood, stuck at home', 'Power cut at home', 'Water cut at home'].sort());
  near(w.short, 14 * 8.9 - 9);                                            // 15 L less the 6 L reserve
  assert.equal(w.worst, 'Everything off'); near(w.perDay, 8.9); assert.equal(w.where, 'home');
  // What is short in the bags is a gap of its own: water at home cannot close it.
  const bag = g.find(x => x.key === 'water:water@away');
  assert.equal(bag.where, 'away'); assert.equal(bag.line, 'water:water'); assert.deepEqual(bag.locations, ['Bag 1', 'Bag 2']); assert.deepEqual(bag.scenarios, ['Leave with the bags']);
  near(bag.short, 8.9); near(bag.treatShort, 2 * 8.9);                    // the bags carry the first day; a filter or tablets cover the other two
  assert.ok(g.findIndex(x => x.where === 'away') > g.findIndex(x => x.key === 'water:wash'));       // every gap at home comes before the bags
  const wash = g.find(x => x.key === 'water:wash');
  near(wash.short, 14 * 4); assert.equal(wash.label, 'Washing water');
});

test('a scenario with nothing to stock is covered', () => {
  const r = C.evaluate({ days: 3, place: 'home', tap: true, grid: true, shops: true }, [], { ...S, noResupplyDays: 0 }, TODAY);
  assert.equal(r.needs.length, 0); assert.equal(r.status, 'ok');
});

test('missing details and CSV columns', () => {
  assert.deepEqual(C.missing({ area: 'food', name: 'x' }), ['kcal']);
  assert.deepEqual(C.missing({ area: 'food', name: 'x', kcal: 0 }), ['nutrition source']);
  assert.deepEqual(C.missing({ area: 'food', name: 'Salt', kcal: 0, source: 'LABEL' }), []);
  assert.deepEqual(C.missing({ area: 'kit', name: 'Torch' }), []);
  const csv = C.foodCSV([food({ name: 'Rice, "long" grain', brand: 'B', unitSize: 1000, unit: 'g', qty: 3, kcal: 3600, protein: 70, confirmed: true, bestBefore: '2027-01-01', notes: '' }),
    { area: 'water', name: 'w', qty: 1 }], S, TODAY).split('\n');
  assert.equal(csv[0], 'Item,Brand,Category,Unit size,Unit,Qty,Qty confirmed,kcal/unit,Total kcal,Protein/unit,Total protein,Best before,Days left,Status,Location,Notes');
  assert.equal(csv.length, 2);
  assert.equal(csv[1], '"Rice, ""long"" grain",B,Rice & Grains,1000,g,3,Y,3600,10800,70,210,2027-01-01,35,EAT FIRST <90d,Home,');
});

test('meal planner: fills each day to the target, eats the oldest first, respects cooking and the oil cap', () => {
  const stock = [
    food({ id: 'rice', name: 'Rice 1kg', kcal: 3600, protein: 66, qty: 2, needsCooking: true, bestBefore: '' }),
    food({ id: 'tunaOld', name: 'Tuna', kcal: 150, protein: 21, qty: 6, category: 'Protein (canned)', bestBefore: '2027-01-01' }),
    food({ id: 'tunaNew', name: 'Tuna', kcal: 150, protein: 21, qty: 6, category: 'Protein (canned)', bestBefore: '2028-01-01' }),
    food({ id: 'crackers', name: 'Crackers', kcal: 1800, protein: 28, qty: 2, category: 'Crackers & Biscuits', bestBefore: '2027-06-01' }),
    food({ id: 'nuts', name: 'Nuts', kcal: 1040, protein: 30, qty: 2, category: 'Fruit & Snacks', bestBefore: '2027-06-01' }),
    food({ id: 'oil', name: 'Olive oil', kcal: 4120, protein: 0, qty: 1, category: 'Oil & Fat', bestBefore: '2028-01-01' }),
    food({ id: 'salt', name: 'Salt', kcal: 0, qty: 1, category: 'Seasoning' }),
    { area: 'water', id: 'w', qty: 5, cap: 1.5 },
  ];
  const r = C.planMeals(stock, S, TODAY, { kcalPerAdult: 1600 });
  assert.equal(r.target, 3200);
  assert.ok(r.days.length >= 4, 'plans several days');
  const d1 = r.days[0];
  assert.ok(d1.full && d1.kcal <= 3200 * 1.12, `day 1 is near the target, got ${d1.kcal}`);
  assert.deepEqual(d1.meals.map(m => m.name).slice(0, 4), ['Breakfast', 'Lunch', 'Dinner', 'Snack']);
  const ids = d1.meals.flatMap(m => m.lines.map(l => l.id));
  const packsOf = id => d1.meals.reduce((a, m) => a + m.lines.filter(l => l.id === id).reduce((x, l) => x + l.packs, 0), 0);
  assert.ok(ids.includes('tunaOld') && (!ids.includes('tunaNew') || packsOf('tunaOld') === 6), 'the older batch is used up before the newer one is touched');
  assert.ok(d1.proteinMet, `day 1 meets the protein target, got ${d1.protein}`);
  assert.ok(!ids.includes('salt') && !ids.includes('w'), 'only food with calories is planned');
  const oil = d1.meals.find(m => m.name === 'Oil over the meals');
  assert.ok(oil && oil.kcal <= d1.kcal * 0.1 + 1, 'oil stays within 10% of the day');
  const used = {}; for (const d of r.days) for (const m of d.meals) for (const l of m.lines) used[l.id] = (used[l.id] || 0) + l.packs;
  for (const it of stock) if (used[it.id]) assert.ok(used[it.id] <= it.qty + 1e-6, `${it.id} is not over-used`);
  const total = r.days.reduce((a, d) => a + d.kcal, 0) + r.leftoverKcal;
  near(total, stock.reduce((a, i) => a + (i.area === 'food' ? i.qty * (i.kcal || 0) : 0), 0), 1e-3);   // nothing lost or invented
  const noCook = C.planMeals(stock, S, TODAY, { kcalPerAdult: 1600, canCook: false });
  assert.ok(!noCook.days.some(d => d.meals.some(m => m.lines.some(l => l.id === 'rice'))), 'no rice without a way to cook');
  assert.ok(noCook.days.length < r.days.length);
  assert.equal(C.planMeals([], S, TODAY, { kcalPerAdult: 1600 }).days.length, 0);
});

import { normalise, buildPrompt } from '../js/reader.js';
test('label read: category and type are matched to the lists, never invented', () => {
  const types = { pets: [{ id: 'dogfood', label: 'Dog food' }, { id: 'catfood', label: 'Cat food' }] };
  const cats = ['Rice & Grains', 'Protein (canned)'];
  assert.equal(normalise({ area: 'food', category: 'protein (canned) ' }, cats, types).category, 'Protein (canned)');
  assert.equal(normalise({ area: 'food', category: 'Fish' }, cats, types).category, null);
  assert.equal(normalise({ area: 'pets', type: 'Cat food' }, cats, types).type, 'catfood');
  assert.equal(normalise({ area: 'pets', type: 'toiletpaper' }, cats, types).type, null);
  assert.match(buildPrompt(null, cats, types), /"catfood" \(Cat food\)/);
});

import * as ADV from '../js/advisor.js';
test('advice: impossible moves are dropped and quantities are capped', () => {
  const items = [{ id: 'a', name: 'Tuna', qty: 3, location: 'Home' }, { id: 'b', name: 'Rice', qty: 1, location: 'Home' }];
  const locs = ['Home', 'Bag', 'Car'];
  const r = ADV.cleanMoves({ summary: 'x', moves: [
    { item: 1, qty: 2, to: 'bag', why: 'short' }, { item: 1, qty: 5, to: 'Car' },      // second is capped to the 1 that is left
    { item: 2, qty: 1, to: 'Home' }, { item: 9, qty: 1, to: 'Bag' }, { item: 2, qty: 1, to: 'Shed' }, { item: 2, qty: 0, to: 'Bag' },
  ] }, items, locs);
  assert.deepEqual(r.moves.map(m => [m.id, m.qty, m.to]), [['a', 2, 'Bag'], ['a', 1, 'Car']]);
  assert.equal(ADV.cleanMoves(null, items, locs).moves.length, 0);
  assert.equal(ADV.cleanReview({ findings: [{ priority: 'urgent', title: 'T' }, {}] }).findings[0].priority, 'medium');
  assert.match(ADV.itemLines([{ area: 'food', name: 'Tuna', qty: 2, kcal: 151, protein: 20.7, needsCooking: false, location: 'Home' }], () => 'Food'), /#1 \| Food \| Tuna \| qty 2 \| 151 kcal, 20.7 g protein a pack \| no cooking needed \| no date \| kept at Home/);
});

import * as SY from '../js/sync.js';
test('sync: code round trip, same keys on every device, records only open with the right key and id', async () => {
  const code = SY.makeCode('https://prep-relay.example.workers.dev/');
  const p = SY.parseCode(' ' + code + '\n');
  assert.equal(p.url, 'https://prep-relay.example.workers.dev');
  assert.equal(SY.parseCode(code.slice(0, -1)), null);
  assert.equal(SY.parseCode('PREP1.' + Buffer.from('http://evil.example').toString('base64url') + '.' + code.split('.')[2]), null);
  const a = await SY.deriveKeys(p.secret), b = await SY.deriveKeys(SY.parseCode(code).secret);
  assert.equal(a.hh, b.hh); assert.equal(a.auth, b.auth); assert.match(a.hh, /^[a-f0-9]{32}$/);
  const body = await SY.seal(a.key, 'x1', { t: 'item', v: { name: 'Tuna slices' } });
  assert.ok(!body.includes('Tuna') && !Buffer.from(body, 'base64').toString('latin1').includes('Tuna'));
  assert.deepEqual(await SY.unseal(b.key, 'x1', body), { t: 'item', v: { name: 'Tuna slices' } });
  await assert.rejects(SY.unseal(b.key, 'x2', body));
  const other = await SY.deriveKeys(SY.parseCode(SY.makeCode('https://r.example')).secret);
  await assert.rejects(SY.unseal(other.key, 'x1', body));
});

test('sync merge: both devices using stock both count, later edit wins, tombstones stay deleted', () => {
  const item = { id: 'i1', area: 'food', name: 'Rice', qty: 5, updatedAt: '2026-01-02' };
  const local = { items: [{ ...item, qty: 3 }, { id: 'i2', area: 'food', name: 'Old name', qty: 1, updatedAt: '2026-01-01' }],
    events: [{ id: 'e0', itemId: 'i1', delta: 5 }, { id: 'e1', itemId: 'i1', delta: -2 }, { id: 'f0', itemId: 'i2', delta: 1 }], meta: { settings: { at: '2026-01-05', v: { adults: 2 } } } };
  const m = SY.merge(local, [
    { t: 'event', v: { id: 'e0', itemId: 'i1', delta: 5 } }, { t: 'event', v: { id: 'e2', itemId: 'i1', delta: -1 } },
    { t: 'item', v: { ...item, qty: 4, updatedAt: '2026-01-03' } },
    { t: 'item', v: { id: 'i2', area: 'food', name: 'New name', qty: 0, deleted: true, updatedAt: '2026-01-04' } },
    { t: 'item', v: { id: 'i2', area: 'food', name: 'Stale', qty: 9, updatedAt: '2025-12-01' } },
    { t: 'meta', k: 'settings', at: '2026-01-04', v: { adults: 9 } }, { t: 'meta', k: 'scenarios', at: '2026-01-04', v: [] }, { t: 'junk' }, null,
  ]);
  assert.deepEqual(m.events.map(e => e.id), ['e2']);
  assert.equal(m.items.find(i => i.id === 'i1').qty, 2);            // 5 - 2 - 1
  assert.equal(m.items.find(i => i.id === 'i2').deleted, true);
  assert.deepEqual(Object.keys(m.meta), ['scenarios']);             // the older settings do not replace newer local ones
});

import * as SIT from '../js/situation.js';
test('situation: every question and option id is unique, and flags and summary follow the answers', () => {
  const ids = SIT.SECTIONS.flatMap(s => s.qs.map(q => q.id));
  assert.equal(new Set(ids).size, ids.length);
  for (const s of SIT.SECTIONS) for (const q of s.qs) assert.equal(new Set(q.opts.map(o => o[0])).size, q.opts.length, q.id);
  const answers = { containersL: 0, treat: ['boil', 'filter'], rally: 'no' };
  const followUps = SIT.SECTIONS.flatMap(s => s.qs).filter(q => q.when).length;        // only asked when another answer calls for them
  assert.deepEqual(SIT.progress(answers), { done: 3, total: ids.length - followUps });
  assert.equal(SIT.progress({ tapInCut: 'while' }).total, ids.length - followUps + 1);
  assert.deepEqual(SIT.flags(answers).map(f => f.section), ['Water', 'Your plan']);
  const text = SIT.summary({ answers, notes: { water: 'Pool on level 5' }, kinds: { 'Tank 300': 'vehicle' } }, ['Home', 'Tank 300']);
  assert.match(text, /Locations: Tank 300 is a vehicle\./);
  assert.match(text, /Water — .*How could you make water safe to drink\? Boil it, A filter\. Note: Pool on level 5/);
  assert.equal(SIT.summary({}, []), '');
  assert.equal(SIT.progress({}, { cash: 'Gold and USDT' }).done, 1);
  const own = SIT.summary({ answers: { cash: 'days' }, other: { cash: 'Also some foreign notes', fuelType: 'LPG conversion' } }, []);
  assert.match(own, /A few days, in their own words: Also some foreign notes\./);
  assert.match(own, /What does it run on\? in their own words: LPG conversion\./);
});

test('areas switched off are not judged: by default no medical or hygiene need appears', () => {
  const D = { ...DEFAULT_SETTINGS, adults: 2, dogs: 1, cats: 2 };
  const ids = C.evaluate(scn('all-off'), [{ area: 'medical', name: 'Tablet', qty: 1, cap: 30, perDay: 1, location: 'Home' }], D, TODAY).needs.map(n => n.id);
  assert.deepEqual(ids, ['water', 'food', 'power', 'pets']);                // no stored-fuel need until a usable stove is named
  const withStove = C.evaluate(scn('all-off'), [], { ...D, situation: { answers: { stove: 'yes', stoveWhere: 'balcony' } } }, TODAY).needs.map(n => n.id);
  assert.deepEqual(withStove, ['water', 'food', 'fuel', 'power', 'pets']);
  assert.ok(C.evaluate(scn('all-off'), [], S, TODAY).needs.some(n => n.id === 'hygiene'));
});

import * as TD from '../js/todo.js';
test('gaps: drinking water leads, then whatever runs out soonest', () => {
  // Food lasts longest, power runs out at once, water sits between: water still leads, then power, then food.
  const items = [
    { area: 'water', qty: 10, cap: 1.5, location: 'Home' },
    food({ qty: 10, kcal: 3200, protein: 120, location: 'Home' }),
  ];
  const g = C.gaps(DEFAULT_SCENARIOS, items, S, TODAY);
  assert.equal(g[0].key, 'water:water');
  const home = g.filter(x => x.where === 'home'), away = g.filter(x => x.where === 'away');
  for (const part of [home, away]) { const rest = part.slice(1).map(x => x.soonest); assert.deepEqual(rest, rest.slice().sort((a, b) => a - b)); }
  // At home, water fails soonest in a power cut. Nothing is in the bags, and that is told apart: it never sets where the home's water fails.
  near(g[0].soonest, 9 / 8.9); assert.equal(g[0].soonestIn, 'Power cut at home'); assert.equal(g[0].soonestTarget, 3);   // 4 L each with the power off
  assert.equal(away[0].key, 'water:water@away'); assert.equal(away[0].soonest, 0); assert.equal(away[0].soonestIn, 'Leave with the bags');
  const w = C.gaps(DEFAULT_SCENARIOS.filter(x => x.id !== 'bags'), items, S, TODAY)[0];
  near(w.soonest, 9 / 8.9); assert.equal(w.soonestIn, 'Power cut at home'); assert.equal(w.soonestTarget, 3);
});

test('to do: dates are bucketed, checks only in their last days, put-off entries come back', () => {
  const it = (o) => Object.assign({ id: 'x' + Math.random(), area: 'food', qty: 1, name: 'n' }, o);
  const d = TD.dates([
    it({ name: 'old', bestBefore: '2026-11-01' }), it({ name: 'month', bestBefore: '2026-12-10' }), it({ name: 'first', bestBefore: '2027-01-15' }),
    it({ name: 'far', bestBefore: '2028-01-01' }), it({ name: 'none' }), it({ name: 'gone', qty: 0, bestBefore: '2026-11-01' }),
    it({ name: 'bank', area: 'power', checkEveryMonths: 3, lastChecked: '2026-08-31' }),      // due 30 Nov: within 3 days
    it({ name: 'bank2', area: 'power', checkEveryMonths: 3, lastChecked: '2026-11-01' }),     // due Feb: later
  ], S, '2026-11-29');
  assert.deepEqual(d.over.map(e => e.it.name), ['old']);
  assert.deepEqual(d.checks.map(e => e.it.name), ['bank']);
  assert.deepEqual(d.d30.map(e => e.it.name), ['month']);
  assert.deepEqual(d.first.map(e => e.it.name), ['first']);
  assert.deepEqual(d.later.map(e => e.it.name).sort(), ['bank2', 'far']);
  assert.equal(d.undated, 1);
  const off = { a: 'hide', b: '2026-12-06', c: '2026-11-29' };
  assert.equal(TD.isOn(off, 'a', '2026-11-29'), false); assert.equal(TD.isOn(off, 'b', '2026-11-29'), false);
  assert.equal(TD.isOn(off, 'b', '2026-12-06'), true); assert.equal(TD.isOn(off, 'zzz', '2026-11-29'), true);
  assert.deepEqual(TD.tidy(off, '2026-11-29'), { a: 'hide', b: '2026-12-06' });
  assert.equal(TD.dayAfter('2026-12-28', 7), '2027-01-04');
  assert.deepEqual(TD.next([['g1', 'g2', 'g3'], ['d1'], [], ['f1']], 3), ['g1', 'd1', 'f1']);
  assert.deepEqual(TD.next([['g1', 'g2', 'g3'], [], []], 3), ['g1', 'g2', 'g3']);
});

test('situation: "not sure" becomes a job, and key questions wait for an answer', () => {
  const f = SIT.findOuts({ tapInCut: 'dk', cooking: ['cylinder'], stove: 'no', containersL: 40 }, {});
  assert.deepEqual(f.map(x => x.key), ['find:tapInCut', 'find:treat']);
  assert.ok(f[0].unknown && /building management/.test(f[0].text));
  assert.ok(!f[1].unknown && f[1].text.startsWith('Answer: '));
  assert.equal(f[0].step, 2); assert.equal(f[1].step, 3);
  assert.deepEqual(SIT.findOuts({ tapInCut: 'yes', cooking: ['cylinder'], stove: 'no', containersL: 40 }, { treat: 'A still' }), []);
  assert.deepEqual(SIT.findOuts({ tapInCut: 'yes', cooking: ['cylinder'], containersL: 40, treat: ['boil'] }, {}).map(x => x.key), ['find:stove']);
  assert.deepEqual(SIT.findOuts({ tapInCut: 'yes', cooking: ['cylinder'], hobNoMains: 'dk', stove: 'no', containersL: 40, treat: ['boil'] }, {}).map(x => x.key), ['find:hobNoMains']);
  // a follow-up question is a job only while it applies
  assert.deepEqual(SIT.findOuts({ tapInCut: 'while', tapRun: 'dk', cooking: ['cylinder'], stove: 'no', containersL: 0, treat: ['boil'] }, {}).map(x => x.key), ['find:tapRun']);
  assert.deepEqual(SIT.findOuts({ tapInCut: 'yes', tapRun: 'dk', cooking: ['cylinder'], stove: 'no', containersL: 0, treat: ['boil'] }, {}), []);
  // "not sure" no longer doubles as a flag
  assert.deepEqual(SIT.flags({ tapInCut: 'dk' }), []);
  assert.equal(SIT.flags({ containersL: 0 })[0].key, 'flag:containersL:0');
  assert.match(SIT.summary({ answers: { containersL: 60 } }, []), /could you fill\? 60 L\./);
});

import * as WT from '../js/water.js';
const WS = { adults: 2, drinkL: 3, drinkHotL: 4, washBareL: 2, washBasicL: 5, washComfortL: 12, reserveDays: 1, petWaterEach: 0.3 };
const wi = (type, qty, cap, kind) => ({ area: 'water', type, qty, cap, ...(kind ? { kind } : {}) });
const WCUT = { place: 'home', tap: false, grid: true, shops: true }, PCUT = { place: 'home', tap: true, grid: false, shops: true };
const wplan = (scn, items, a, target, s) => WT.plan(scn, items, s || WS, a || {}, { pets: 3, target: target || 7 });

test('water: posture maps from the old food switch and sets washing litres and the ration', () => {
  assert.equal(WT.postureOf({ rationLevel: 'standard' }), 'basic'); assert.equal(WT.postureOf({ rationLevel: 'survival' }), 'bare');
  assert.equal(WT.postureOf({ rationLevel: 'survival', posture: 'comfort' }), 'comfort');
  assert.equal(WT.washLitres(WS, 'basic'), 5); assert.equal(WT.washLitres({ ...WS, posture: 'comfort' }), 12); assert.equal(WT.washLitres({}), 2);
  assert.equal(C.kcalFor({}, { ...S, posture: 'bare' }), 1600); assert.equal(C.kcalFor({}, { ...S, posture: 'basic' }), 2100); assert.equal(C.kcalFor({}, { ...S, posture: 'comfort' }), 2100);
  assert.equal(WT.tapOf({ tap: true }), 'on'); assert.equal(WT.tapOf({ tap: false, tapState: 'unsafe' }), 'unsafe'); assert.equal(WT.tapOf({ tap: false }), 'off'); assert.equal(WT.tapOf({ tap: true, place: 'away' }), 'off');
});

test('water: washing never spends water that drinking needs before the scenario ends', () => {
  const p = wplan(WCUT, [wi('drinking', 40, 1.5)]);                       // 60 L, 6 L held back, 54 L usable
  near(p.D, 6.9); near(p.W, 4); near(p.stock.reserve, 6);
  near(p.drinkDays, 7);                                                   // 48.3 L drunk over the 7 days
  near(p.washDays, 5.7 / 4);                                              // the 5.7 L left over goes to washing
  const more = wplan(WCUT, [wi('drinking', 40, 1.5), wi('washing', 2, 20)]);
  assert.ok(more.washDays >= 7 && more.drinkDays >= 7);
  const little = wplan(WCUT, [wi('drinking', 2, 1.5)]);                   // 3 L: all of it is the reserve
  near(little.stock.reserve, 3); assert.equal(little.drinkDays, 0);
});

test('water: a power cut is a water cut unless the taps keep running', () => {
  const items = [wi('drinking', 40, 1.5)];
  const unknown = wplan(PCUT, items, {}, 3);
  assert.ok(unknown.needed && unknown.tap.assumed && unknown.tap.byPower); near(unknown.D, 8.9);       // 4 L each with the power off
  assert.equal(wplan(PCUT, items, { tapInCut: 'dk' }, 3).tap.assumed, true);
  assert.equal(wplan(PCUT, items, { tapInCut: 'yes' }, 3).needed, false);
  const no = wplan(PCUT, items, { tapInCut: 'no' }, 3);
  assert.equal(no.tap.stopsAfter, 0); assert.equal(no.tap.assumed, false);
  const day = wplan(PCUT, items, { tapInCut: 'while', tapRun: 'day' }, 3);
  assert.equal(day.tap.stopsAfter, 1); near(day.drinkDays - no.drinkDays, 1);                            // one more day before the stock is touched
  assert.equal(wplan(PCUT, items, { tapInCut: 'while', tapRun: 'dk' }, 3).tap.assumed, true);
  // with mains power on, a working tap needs no stock at all
  assert.equal(wplan({ place: 'home', tap: true, grid: true }, items, {}, 3).needed, false);
});

test('water: an unsafe tap washes; drinking comes from stock, then boiling or treatment', () => {
  const UNSAFE = { place: 'home', tap: false, tapState: 'unsafe', grid: true, shops: true };
  const boil = wplan(UNSAFE, []);
  assert.equal(boil.drinkDays, Infinity); assert.equal(boil.washDays, Infinity); assert.equal(boil.washCounted, false);
  const bottled = wplan(UNSAFE, [wi('drinking', 40, 1.5)], { boilOk: 'no' });
  near(bottled.drinkDays, 54 / 6.9);
  near(wplan(UNSAFE, [wi('drinking', 40, 1.5), wi('treatment', 1, 50, 'purifier')], { boilOk: 'no' }).drinkDays, 104 / 6.9);
  // with the power off there is no hob to boil on, so only stock and treatment count
  const dark = wplan({ ...UNSAFE, grid: false }, [wi('treatment', 2, 10, 'uv')], { tapInCut: 'yes' });
  near(dark.drinkDays, 20 / 8.9);
});

test('water: washing stock can be treated for drinking, and drinking takes it first', () => {
  const OFF = { place: 'home', tap: false, grid: false, shops: false };
  const p = wplan(OFF, [wi('washing', 5, 20), wi('treatment', 1, 30, 'purifier')], {}, 14);
  near(p.drinkDays, 30 / 8.9); near(p.washDays, 70 / 4);
  assert.equal(wplan(OFF, [wi('washing', 5, 20)], {}, 14).drinkDays, 0);          // untreated washing water is not drunk
});

test('making water safe: only what covers bacteria, viruses and parasites counts', () => {
  const t = (kind, cap, qty) => ({ area: 'water', type: 'treatment', qty: qty === undefined ? 1 : qty, cap, ...(kind ? { kind } : {}) });
  const of = (...items) => { const s = WT.safeOf(items); return [s.litres, s.gap]; };
  assert.deepEqual(of(), [0, 'none']);
  assert.deepEqual(of(t('filter', 1000)), [0, 'virus']);                    // a filter misses viruses
  assert.deepEqual(of(t('tablets', 25)), [0, 'parasite']);                  // tablets miss Cryptosporidium
  assert.deepEqual(of(t('filter', 1000), t('tablets', 25)), [25, '']);      // together they count, for as long as both last
  assert.deepEqual(of(t('filter', 10), t('tablets', 25, 4)), [10, '']);
  assert.deepEqual(of(t('purifier', 10000)), [10000, '']);                  // tested for all three: counts on its own
  assert.deepEqual(of(t('uv', 50)), [50, '']);
  assert.deepEqual(of(t('uv', 50), t('filter', 1000), t('tablets', 25), t('purifier', 100)), [175, '']);
  assert.deepEqual(of(t('', 100)), [0, 'unknown']);                         // a piece that has not said what it is counts for nothing
  assert.deepEqual(of(t('boiler', 100)), [0, 'unknown']);
  assert.deepEqual(of(t('purifier', null)), [0, 'litres']); assert.deepEqual(of(t('filter', null), t('tablets', 25)), [0, 'litres']);
  assert.deepEqual(of(t('purifier', 100, 0), { ...t('purifier', 100), deleted: true }, { ...t('purifier', 100), area: 'kit' }), [0, 'none']);
  assert.equal(WT.treatKind(t('uv', 1)), 'uv'); assert.equal(WT.treatKind(t('', 1)), ''); assert.equal(WT.treatKind(null), '');
  assert.deepEqual(WT.TREAT_KINDS.map(k => k[0]), ['filter', 'tablets', 'purifier', 'uv', 'ro']);
  // In a plan: with the tap unsafe and no boiling, a filter alone adds no drinking water, and a filter with tablets adds what both can do.
  const UNSAFE = { place: 'home', tap: false, tapState: 'unsafe', grid: true, shops: true }, sealed = wi('drinking', 40, 1.5);
  const alone = wplan(UNSAFE, [sealed, wi('treatment', 1, 1000, 'filter')], { boilOk: 'no' });
  near(alone.drinkDays, 54 / 6.9); assert.equal(alone.stock.treat, 0); assert.equal(alone.safe.gap, 'virus');
  const both = wplan(UNSAFE, [sealed, wi('treatment', 1, 1000, 'filter'), wi('treatment', 2, 25, 'tablets')], { boilOk: 'no' });
  near(both.drinkDays, 104 / 6.9); assert.equal(both.stock.treat, 50); assert.equal(both.safe.gap, '');
  // Washing water is not drunk through a filter alone either. Boiling still counts on its own.
  const OFF = { place: 'home', tap: false, grid: false, shops: false };
  assert.equal(wplan(OFF, [wi('washing', 5, 20), wi('treatment', 1, 1000, 'filter')], {}, 14).drinkDays, 0);
  near(WT.plan(OFF, [wi('washing', 5, 20), wi('treatment', 1, 1000, 'filter')], WS, {}, { pets: 3, target: 14, boil: 30 }).drinkDays, 30 / 8.9);
});

test('fetching: what a day\'s trips bring is the most any outside source gives', () => {
  const sealed = wi('drinking', 40, 1.5), pure = wi('treatment', 1, 1000, 'purifier'), river = { source: ['river'], boilOk: 'no' };
  const free = wplan(WCUT, [sealed, pure], river), tight = wplan(WCUT, [sealed, pure], { ...river, fetchL: 5, fetchTrips: 1 });
  assert.ok(free.drinkDays > 100); assert.equal(free.fetch.day, null);          // with nothing said, a river gives all that can be made safe
  near(tight.drinkDays, 8 + 5 / 6.9); assert.equal(tight.fetch.day, 5);         // the store for 7.8 days, then 5 L a day is short of 6.9
  assert.ok(wplan(WCUT, [sealed, pure], { ...river, fetchL: 10, fetchTrips: 2 }).drinkDays > 100);      // 20 L a day covers the day
  near(wplan(WCUT, [sealed], { source: ['pool'], fetchL: 2, fetchTrips: 1 }).washDays, 2 + 3.7 / 4);      // a pool washes, 2 L a day of the 4: the rest from the 5.7 L drinking spares
  assert.equal(wplan(WCUT, [sealed], { source: ['pool'], fetchL: 5 }).washDays, Infinity);               // one figure alone is not a limit yet
  // A day's carrying is shared. Drinking that a river covers for good goes on taking its 6.9 L of the 8 L every day,
  // so washing has 1.1 L of it and the tubs do the rest: 10 L at 2.9 L a day.
  const shared = wplan(WCUT, [wi('washing', 1, 10)], { source: ['river'], fetchL: 8, fetchTrips: 1 });
  assert.equal(shared.drinkDays, Infinity); near(shared.washDays, 3 + (1.1 + 10 - 3 * 2.9) / 4);
  // The stairs still count when the lifts are out: the smaller of the two is the limit.
  const OFF = { place: 'home', tap: false, grid: false, shops: false }, up = { ...river, homeType: 'condo', floor: 'high', carryL: 3, fetchL: 10, fetchTrips: 2 };
  assert.equal(WT.plan(OFF, [sealed, pure], WS, up, { pets: 3, target: 7 }).fetch.stairs, true);
  near(WT.plan(OFF, [sealed, pure], WS, up, { pets: 3, target: 7 }).drinkDays, WT.plan(OFF, [sealed, pure], WS, { ...up, fetchL: null }, { pets: 3, target: 7 }).drinkDays);
});

test('rain: a poor week of the month, on the household\'s own sheet, for washing and flushing only', () => {
  const time = [], mm = [];
  for (let d = new Date(Date.UTC(2023, 0, 1)); d < new Date(Date.UTC(2025, 0, 1)); d = new Date(d.getTime() + 864e5)) { const m = d.getUTCMonth(); time.push(d.toISOString().slice(0, 10)); mm.push(m === 0 ? 7 : m === 1 ? 0 : m === 2 ? 14 : 3); }
  const st = WT.rainStats(time, mm);
  assert.equal(st.years, 2); assert.deepEqual(st.mean.slice(0, 4), [7, 0, 14, 3]); assert.deepEqual(st.poor.slice(0, 4), [7, 0, 14, 3]);
  assert.deepEqual(st.dry, [0, 29, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);          // February of the leap year: 29 days with no rain
  assert.equal(WT.rainStats(time.slice(0, 200), mm.slice(0, 200)), null);    // less than a year says nothing
  // A week's worth in one day is still a poor week if most weeks get less.
  const burst = WT.rainStats(time, time.map((t, i) => (i % 28 === 0 ? 56 : 0)));
  assert.ok(burst.mean[3] > 1.5 && burst.mean[3] < 2.5); assert.equal(burst.poor[3], 0); assert.ok(burst.dry[3] >= 27);
  assert.equal(WT.RUNOFF, 0.8);
  assert.equal(WT.rainDay(st, 2, '2026-01-15'), 11.2); assert.equal(WT.rainDay(st, 2, '2026-02-15'), 0); assert.equal(WT.rainDay(null, 2, '2026-01-15'), 0); assert.equal(WT.rainDay(st, 0, '2026-01-15'), 0); assert.equal(WT.rainDay(st, 2, ''), 0);
  // In a plan: rain washes before the stock does, never adds a day of drinking, and counts only for a home that said it can catch it.
  const sealed = wi('drinking', 40, 1.5), tubs = wi('washing', 2, 20), a = { source: ['rain'], boilOk: 'no' }, run = (ans, rainL) => WT.plan(WCUT, [sealed, tubs], WS, ans, { pets: 3, target: 7, rainL });
  near(run(a, 0).washDays, 10); near(run(a, 2).washDays, 20.5); assert.equal(run(a, 4).washDays, Infinity);      // 2 L of rain a day: the tubs last twice as long, and rain still does half of the day after
  near(run({ boilOk: 'no' }, 4).washDays, 10); assert.equal(run({ boilOk: 'no' }, 4).rainL, 0);
  near(run(a, 50).drinkDays, 54 / 6.9); assert.equal(run(a, 2).rainL, 2);
  // With a way to make the tubs safe to drink, rain that washes would leave them for drinking: no day of drinking stands on weather.
  const pure = wi('treatment', 1, 1000, 'purifier'), withP = (rainL) => WT.plan(WCUT, [sealed, tubs, pure], WS, a, { pets: 3, target: 7, rainL });
  assert.equal(withP(8).drinkDays, withP(0).drinkDays); assert.ok(withP(8).washDays > withP(0).washDays); assert.equal(withP(8).boiledL, withP(0).boiledL);
  const flush = { ...a, toiletPlan: 'flush', flushL: 4, flushes: 2 };
  assert.equal(run(flush, 12).flushDays, Infinity); assert.equal(run(flush, 12).washDays, Infinity);       // 12 L of rain a day washes and flushes
  near(run(flush, 4).flushDays, 40 / 8);                                     // rain washes, so the tubs are free to flush: 40 L at 8 L a day
  // Through a scenario, the rain comes from the household's own settings: its sheet, and the records read for where it lives.
  const sa = { ...S, rain: st, situation: { answers: { source: ['rain'], rainM2: 2 } } };
  const items = [{ area: 'water', type: 'drinking', name: 'Water', qty: 40, cap: 1.5, location: 'Home', confirmed: true }];
  assert.equal(C.evaluate(scn('water-cut'), items, sa, '2026-01-10').needs.find(n => n.id === 'water').info.rainL, 11.2);
  assert.equal(C.evaluate(scn('water-cut'), items, sa, '2026-02-10').needs.find(n => n.id === 'water').info.rainL, 0);
});

test('rationing: two days on, two days off, lived on what was filled', () => {
  const RAT = { place: 'home', tap: false, tapState: 'ration', grid: true, shops: true }, sealed = wi('drinking', 40, 1.5), dry = 55 / 24;
  assert.deepEqual(WT.RATION, { onH: 41, offH: 55 });
  const none = wplan(RAT, [sealed], {});
  near(none.drinkDays, 3 * 4 + (54 - 3 * 6.9 * dry) / 6.9);                 // the store covers three dry spells, and part of a fourth
  near(none.washDays, 0); assert.equal(none.ration.dryDays, dry); assert.equal(none.ration.cycleDays, 4); near(none.ration.shortD, 6.9 * dry);
  const some = wplan(RAT, [sealed], { containersL: 10 });
  near(some.drinkDays, 9 * 4 + (10 + 54 - 9 * (6.9 * dry - 10)) / 6.9);      // 10 L filled each time stretches the store over nine cycles
  const full = wplan(RAT, [sealed], { containersL: 20, tubL: 10 });
  assert.equal(full.drinkDays, Infinity); assert.equal(full.washDays, Infinity);       // enough to fill for a dry spell: it lasts for as long as the rationing does
  assert.equal(full.fill.way, 'ration'); assert.equal(full.fill.counted, true);
  assert.equal(wplan(RAT, [sealed], { containersL: 20, tubL: 10, warning: 'never' }).drinkDays, Infinity);      // rationing is a schedule: there is always warning
  assert.equal(wplan(RAT, [], { containersL: 20 }).drinkDays, Infinity);      // even with nothing stored
  assert.equal(wplan(RAT, [sealed], { heaterL: 30 }).drinkDays, Infinity);    // a heater's tank is filled by the supply too
  // Flushing takes what is left of what was filled, then the washing store, never before washing.
  const fl = { toiletPlan: 'flush', flushL: 4, flushes: 2 };
  assert.equal(wplan(RAT, [sealed], { ...fl, containersL: 20, tubL: 40 }).flushDays, Infinity);
  near(wplan(RAT, [sealed, wi('washing', 2, 20)], { ...fl, containersL: 20, tubL: 20 }).flushDays, 12 * 4 + (20 + (20 - 6.9 * dry) - 4 * dry + 40 - 12 * (8 * dry - (20 + (20 - 6.9 * dry) - 4 * dry))) / 8);
  near(wplan(RAT, [sealed], { ...fl }).flushDays, 0);
  // A pool or a river washes and flushes. Rain is not counted: rationing comes with drought.
  const pool = wplan(RAT, [sealed], { ...fl, source: ['pool'] });
  assert.equal(pool.washDays, Infinity); assert.equal(pool.flushDays, Infinity);
  const rainy = WT.plan(RAT, [sealed], WS, { source: ['rain'] }, { pets: 3, target: 7, rainL: 50 });
  near(rainy.washDays, 0); assert.equal(rainy.rainL, 0);
  // A scenario reads it like any other.
  const items = [{ area: 'water', type: 'drinking', name: 'Water', qty: 40, cap: 1.5, location: 'Home', confirmed: true }];
  const need = C.evaluate({ id: 'r', name: '', place: 'home', tap: false, tapState: 'ration', grid: true, shops: true, days: 14, ration: 'household' }, items, S, TODAY).needs.find(n => n.id === 'water');
  assert.ok(need.days > 0 && need.days < 14); assert.equal(need.info.ration.cycleDays, 4);
});

test('a tank of days: read against the lengths the ladder asks for', () => {
  assert.deepEqual(WT.MARKS, [3, 7, 14, 30, 90, 365]);
  const t = d => { const x = WT.tank(d); return [x.top, x.marks, x.next, x.prev, x.pct]; };
  assert.deepEqual(t(0), [14, [3, 7, 14], 3, 0, 0]);
  assert.deepEqual(t(1.5), [14, [3, 7, 14], 3, 0, 50]);
  assert.deepEqual(t(4), [14, [3, 7, 14], 7, 3, 25]);                 // a quarter of the way from three days to a week
  assert.deepEqual(t(7), [14, [3, 7, 14], 14, 7, 0]);                 // a mark reached is passed: the next one starts
  assert.deepEqual(t(14), [30, [7, 14, 30], 30, 14, 0]);              // the tank grows once two weeks are passed
  assert.deepEqual(t(60), [90, [14, 30, 90], 90, 30, 50]);
  assert.deepEqual(t(400), [365, [30, 90, 365], null, 365, 100]);
  near(WT.tank(4).fill, 4 / 14); assert.equal(WT.tank(400).fill, 1); assert.equal(WT.tank(null).days, 0); assert.equal(WT.tank(-2).fill, 0);
});

test('the toilet: counted from the household\'s own bucket test, after washing, and never from drinking water', () => {
  const flush = { toiletPlan: 'flush', flushL: 4, flushes: 2 }, sealed = wi('drinking', 40, 1.5), tubs = wi('washing', 2, 20);
  const p = wplan(WCUT, [sealed, tubs], flush);
  assert.equal(p.T, 8); assert.deepEqual(p.toilet, { plan: 'flush', L: 8, open: false }); assert.equal(p.flushCounted, true);
  near(p.drinkDays, 54 / 6.9);                                              // drinking is untouched
  assert.ok(p.washDays >= 7 - 1e-9);                                        // washing and cooking keep what the 7 days need
  near(p.flushDays, 1.5);                                                   // 40 L, less 28 L kept for washing: 12 L of flushing
  assert.ok(wplan(WCUT, [sealed, tubs], {}).washDays > p.washDays);         // with no flushing counted, the tubs wash for longer
  // With only sealed water, nothing flushes: drinking water is never spent on it.
  const dry = wplan(WCUT, [sealed], flush);
  near(dry.drinkDays, 7); near(dry.flushDays, 0); near(dry.washDays, 5.7 / 4);
  // More washing water flushes for longer: 100 L at 12 L a day, washing first, is 8 full days of both.
  near(wplan(WCUT, [sealed, wi('washing', 5, 20)], { ...flush, boilOk: 'no' }).flushDays, 8);
  // A pool flushes for as long as it can be reached. A tap that is only unsafe still flushes.
  assert.equal(wplan(WCUT, [sealed], { ...flush, source: ['pool'] }).flushDays, Infinity);
  const unsafe = wplan({ place: 'home', tap: false, tapState: 'unsafe', grid: true, shops: true }, [sealed], flush);
  assert.equal(unsafe.flushCounted, false); assert.equal(unsafe.flushDays, Infinity);
  // The household's own choice: a dry toilet takes none, and nothing is counted until the plan and both figures are given.
  assert.deepEqual(wplan(WCUT, [sealed], { toiletPlan: 'bags' }).toilet, { plan: 'dry', L: 0, open: false });
  assert.deepEqual(wplan(WCUT, [sealed], { toiletPlan: 'flush', flushL: 4 }).toilet, { plan: 'flush', L: 0, open: true });
  assert.deepEqual(wplan(WCUT, [sealed], { toiletPlan: 'flush', flushL: 'dk', flushes: 3 }).toilet, { plan: 'flush', L: 0, open: true });
  assert.deepEqual(wplan(WCUT, [sealed], {}).toilet, { plan: '', L: 0, open: true });
  assert.deepEqual(wplan(WCUT, [sealed], { toiletPlan: 'none' }).toilet, { plan: '', L: 0, open: true });
  const away = wplan({ place: 'away', tap: false, grid: false, shops: false }, [sealed], flush);
  assert.equal(away.T, 0); assert.equal(away.toilet, null);
  // In a scenario it is a line of its own, which never sets the days, and its shortfall is a gap of its own.
  const items = [{ area: 'water', type: 'drinking', name: 'Water', qty: 40, cap: 1.5, location: 'Home', confirmed: true }], sa = { ...S, situation: { answers: flush } };
  const need = C.evaluate(scn('water-cut'), items, sa, TODAY).needs.find(n => n.id === 'water'), fl = need.lines.find(l => l.key === 'flush');
  assert.equal(fl.soft, true); assert.equal(fl.perDay, 8); assert.equal(fl.label, 'Toilet flushing'); near(need.days, 7);
  assert.ok(C.gaps([scn('water-cut')], items, sa, TODAY).some(g => g.key === 'water:flush'));
  assert.ok(!C.evaluate(scn('water-cut'), items, S, TODAY).needs.find(n => n.id === 'water').lines.some(l => l.key === 'flush'));
});

test('water: a pool washes only, a river can be treated, and stairs cap what is carried', () => {
  const items = [wi('drinking', 40, 1.5)];
  const pool = wplan(WCUT, items, { source: ['pool'] });
  assert.equal(pool.washDays, Infinity); near(pool.drinkDays, 54 / 6.9);          // pool water is never drunk
  const river = wplan(WCUT, items, { source: ['river'] });
  assert.equal(river.drinkDays, Infinity);                                        // boiled on the hob
  near(wplan(WCUT, items, { source: ['river'], boilOk: 'no' }).drinkDays, 54 / 6.9);
  const stairs = wplan(PCUT, items, { tapInCut: 'no', source: ['pool'], floor: 'high' }, 3);
  assert.ok(stairs.washDays < 10);                                                // nothing carried up: washing falls back on spare bottles
  assert.equal(wplan(PCUT, items, { tapInCut: 'no', source: ['pool'], floor: 'high', carryL: 20 }, 3).washDays, Infinity);
  assert.equal(wplan(PCUT, items, { tapInCut: 'no', source: ['pool'], floor: 'ground' }, 3).washDays, Infinity);
});

test('water: away from home there is no reserve and no washing; a heater and the first fill are reported', () => {
  const away = WT.plan({ place: 'away' }, [wi('drinking', 4, 1.5)], WS, {}, { pets: 3, target: 3 });
  near(away.drinkDays, 6 / 8.9); assert.equal(away.stock.reserve, 0); assert.equal(away.W, 0); assert.equal(away.washCounted, false);
  const heater = wplan(WCUT, [], { heaterL: 30 });
  near(heater.drinkDays, 30 / 6.9);
  const fill = wplan(WCUT, [], { containersL: 60, tubL: 150, warning: 'usually' }).fill;
  assert.equal(fill.way, 'warning'); near(fill.drinkDays, 60 / 6.9); near(fill.washDays, 150 / 4);
  assert.equal(wplan(WCUT, [], { containersL: 60, warning: 'never' }).fill.way, 'no');
  assert.equal(wplan(PCUT, [], { containersL: 60, tapInCut: 'while', tapRun: 'hours' }, 3).fill.way, 'running');
  assert.equal(wplan(PCUT, [], { containersL: 60, tapInCut: 'no' }, 3).fill.way, 'no');
  assert.equal(wplan(PCUT, [], { containersL: 60 }, 3).fill.way, 'maybe');
  assert.equal(wplan(WCUT, [], {}).fill, null);
});

test('water in a scenario: the answers reach the calculation, and each level changes the washing figure', () => {
  const items = [{ area: 'water', type: 'drinking', qty: 40, cap: 1.5, location: 'Home' }];
  const withAnswers = a => ({ ...S, situation: { answers: a } });
  assert.ok(C.evaluate(scn('power-cut'), items, S, TODAY).needs.some(n => n.id === 'water'));
  assert.ok(!C.evaluate(scn('power-cut'), items, withAnswers({ tapInCut: 'yes' }), TODAY).needs.some(n => n.id === 'water'));
  const bare = C.evaluate(scn('water-cut'), items, S, TODAY).needs[0], comfort = C.evaluate(scn('water-cut'), items, { ...S, posture: 'comfort' }, TODAY).needs[0];
  near(bare.lines[1].perDay, 4); near(comfort.lines[1].perDay, 24);
  near(bare.days, 7); near(comfort.days, 7);                                      // drinking is the same at every level
  assert.ok(comfort.lines[1].days < bare.lines[1].days);
  const t = C.totals([{ area: 'water', type: 'drinking', qty: 2, cap: 5 }, { area: 'water', type: 'filled', qty: 1, cap: 20 }, { area: 'water', type: 'washing', qty: 3, cap: 10 }, { area: 'water', type: 'treatment', kind: 'purifier', qty: 1, cap: 100 }, { area: 'water', type: 'treatment', kind: 'filter', qty: 1, cap: 5000 }]);
  assert.equal(t.water, 30); assert.equal(t.wash, 30); assert.equal(t.treat, 100);      // the filter alone makes nothing safe
  assert.deepEqual(C.missing({ area: 'water', type: 'treatment', name: 'Tablets' }), ['litres it treats', 'what it is']);
  assert.deepEqual(C.missing({ area: 'water', type: 'treatment', kind: 'tablets', name: 'Tablets', cap: 25 }), []);
});

import * as LV from '../js/live.js';
const T0 = '2026-11-29T01:00:00.000Z', D0 = '2026-11-29';
const liveOf = (o) => LV.start({ name: 'Water cut at home', days: 7, place: 'home', tap: false, grid: true, shops: true, ...o }, 'e1', T0, D0, 'devA');

test('live: an event starts from a scenario, counts its days, and looks ahead over what is left', () => {
  const lv = liveOf();
  assert.deepEqual(lv.state, { tap: 'off', grid: true, shops: true }); assert.equal(lv.on, true); assert.equal(lv.days, 7);
  assert.deepEqual(LV.start(null, 'e0', T0, D0).state, { tap: 'on', grid: true, shops: true });
  assert.equal(LV.start({ tap: false, tapState: 'unsafe', grid: false, shops: false, days: 5, name: 'x' }, 'e2', T0, D0).state.tap, 'unsafe');
  assert.equal(LV.dayNumber(lv, D0), 1); assert.equal(LV.dayNumber(lv, '2026-12-01'), 3);
  assert.equal(LV.daysLeft(lv, D0), 7); assert.equal(LV.daysLeft(lv, '2026-12-01'), 5);
  assert.equal(LV.daysLeft({ ...lv, used: { [D0]: T0 } }, D0), 6);                        // today's water is logged: count from tomorrow
  const scn = LV.scenario(lv, '2026-12-01');
  assert.equal(scn.days, 5); assert.equal(scn.tap, false); assert.equal(scn.real, true); assert.equal(scn.place, 'home');
  near(LV.scenario({ ...lv, state: { ...lv.state, grid: false }, since: { ...lv.since, grid: T0 } }, D0, Date.parse(T0) + 36 * 3600e3).offFor, 1.5); assert.equal(LV.scenario(lv, D0, Date.parse(T0) + 36 * 3600e3).offFor, 0);
  assert.equal(LV.scenario(lv, '2026-12-20').days, 1);                                    // past the expected end: still plan a day ahead
  // live, the tap is as reported: power off with water still running needs no stock, whatever the building usually does
  const dark = LV.scenario({ ...lv, state: { tap: 'on', grid: false, shops: true } }, D0);
  assert.equal(WT.plan(dark, [], WS, {}, { pets: 0, target: 3 }).needed, false);
  assert.equal(WT.plan({ ...dark, real: false }, [], WS, {}, { pets: 0, target: 3 }).needed, true);
});

test('live: two devices merge part by part, in either order, and an end on one ends it on all', () => {
  const base = liveOf();
  const a = { ...base, done: { news: { at: '2026-11-29T03:00:00.000Z', on: true } }, days: 5, daysAt: '2026-11-29T04:00:00.000Z' };
  const b = { ...base, state: { ...base.state, grid: false }, since: { ...base.since, grid: '2026-11-29T05:00:00.000Z' }, done: { fill: { at: '2026-11-29T02:00:00.000Z', on: true } }, used: { [D0]: T0 } };
  const m = LV.merge(a, b);
  assert.ok(LV.same(m, LV.merge(b, a)));
  assert.equal(m.state.grid, false); assert.equal(m.state.tap, 'off'); assert.equal(m.days, 5);
  assert.deepEqual(Object.keys(m.done).sort(), ['fill', 'news']); assert.ok(m.used[D0]);
  assert.ok(LV.same(LV.merge(m, a), m) && LV.same(LV.merge(m, b), m));                    // merging again changes nothing, so devices settle
  const undone = LV.merge(m, { ...base, done: { fill: { at: '2026-11-29T06:00:00.000Z', on: false } } });
  assert.equal(undone.done.fill.on, false);                                               // the later word on a tick wins
  const ended = LV.merge({ ...a, on: false, endedAt: '2026-11-30T00:00:00.000Z' }, b);
  assert.equal(ended.on, false); assert.equal(LV.merge(b, { ...a, on: false, endedAt: '2026-11-30T00:00:00.000Z' }).on, false);
  const later = LV.start(null, 'e9', '2026-12-05T00:00:00.000Z', '2026-12-05');
  assert.equal(LV.merge(a, later).id, 'e9'); assert.equal(LV.merge(later, a).id, 'e9');   // a newer event replaces an older one
  assert.equal(LV.merge(null, a), a); assert.equal(LV.merge(a, null), a);
  const got = SY.merge({ items: [], events: [], meta: { live: { at: '' } } }, [{ t: 'meta', k: 'live', at: T0, v: a }]);
  assert.equal(got.meta.live.v.id, 'e1');
});

test('live: the steps follow what is working, and say how much', () => {
  const items = [wi('drinking', 12, 1.5)];
  const ctx = (lv, a, day) => { const scn = LV.scenario(lv, day || D0); return { answers: a, water: WT.plan(scn, items, WS, { ...a, heaterL: 0 }, { pets: 3, target: scn.days }), left: LV.daysLeft(lv, day || D0) }; };
  const keys = (lv, a, day) => LV.steps(lv, ctx(lv, a, day)).map(x => x.key);
  const a = { containersL: 60, tubL: 150, heaterL: 30 };
  const cut = LV.steps(liveOf(), ctx(liveOf(), a));
  assert.deepEqual(cut.map(x => x.key), ['fill', 'heater', 'news', 'buy', 'washless']);
  assert.equal(cut[0].act, 'fill'); assert.match(cut[0].text, /your clean containers \(60 L\) and the tub and buckets \(150 L\)/);
  assert.match(cut[3].text, /Buy drinking water today: 36\.3 L more covers the 7 days still expected/);   // 7 × 6.9 − (18 − 6)
  assert.deepEqual(keys(liveOf({ shops: false }), a), ['fill', 'heater', 'news', 'stretch', 'hidden', 'washless']);      // shops shut: the clean water a home already holds
  assert.deepEqual(keys(liveOf(), { ...a, source: ['pool'] }), ['fill', 'heater', 'news', 'buy', 'fetch']);
  assert.deepEqual(keys(liveOf({ tap: false, tapState: 'unsafe' }), a), ['nodrink', 'boil', 'news']);          // boiling on the hob covers drinking
  assert.match(LV.steps(liveOf({ tap: false, tapState: 'unsafe' }), ctx(liveOf({ tap: false, tapState: 'unsafe' }), a))[0].detail, /not to use the water at all, set the taps to Off/);
  assert.deepEqual(keys(liveOf({ tap: false, tapState: 'unsafe' }), { ...a, boilOk: 'no' }), ['nodrink', 'news', 'buy']);
  assert.deepEqual(keys(liveOf({ tap: true, grid: false }), a), ['fill', 'fridge', 'eatfresh', 'phones', 'unplug', 'news']);       // power off: the taps may stop, the fridge is on a clock
  assert.deepEqual(keys(liveOf({ tap: true, grid: false }), { ...a, tapInCut: 'yes' }), ['fridge', 'eatfresh', 'phones', 'unplug', 'news']);
  assert.deepEqual(keys(liveOf({ tap: true, grid: false }), { ...a, tapInCut: 'yes', dependence: ['power'] })[0], 'depend');      // someone on powered equipment comes first
  // cooking in a power cut follows how the household cooks
  const dark = liveOf({ tap: true, grid: false }), cook = (ans) => LV.steps(dark, { answers: { tapInCut: 'yes', ...ans }, water: null, left: 3, heat: C.heatFor(LV.scenario(dark, D0), ans), clock: iso => iso.slice(11, 16) });
  assert.deepEqual(cook({ cooking: ['electric'] }).map(x => x.key), ['fridge', 'eatfresh', 'nocook', 'phones', 'unplug', 'news']);
  assert.deepEqual(cook({ cooking: ['electric'], stove: 'yes', stoveWhere: 'balcony' }).map(x => x.key), ['fridge', 'eatfresh', 'stove', 'phones', 'unplug', 'news']);
  assert.match(cook({ cooking: ['electric'], stove: 'yes', stoveWhere: 'balcony' })[2].text, /on the balcony$/);
  assert.match(cook({ cooking: ['electric'], stove: 'yes', stoveWhere: 'window' })[2].detail, /Stay with it and keep the window wide open/);
  assert.match(cook({ cooking: ['electric'] })[5].detail, /Ask your power company or building management/);
  assert.deepEqual(cook({ cooking: ['cylinder'], hobNoMains: 'yes' }).map(x => x.key), ['fridge', 'eatfresh', 'phones', 'unplug', 'news']);
  assert.match(cook({ freezerFull: 'full' })[0].detail, /about 4 hours: until 05:00\. A full freezer holds for about 48 hours: until 01:00\./);    // started 01:00
  assert.deepEqual(keys(liveOf({ tap: true }), a), []);
  assert.equal(keys(liveOf(), a, '2026-12-10')[3], 'longer:7');
});

test('live: a day of water is drawn from filled water first, then bottles, and never from the reserve', () => {
  const items = [
    { id: 'b', area: 'water', type: 'drinking', name: 'Bottle', qty: 6, cap: 1.5, bestBefore: '2027-05-01' },      // 9 L, of which 6 L is the reserve
    { id: 'j', area: 'water', type: 'filled', name: 'Jerry can', qty: 1, cap: 5, lastChecked: '2026-08-01' },
    { id: 'k', area: 'water', type: 'washing', name: 'Bucket', qty: 1, cap: 3 },
  ];
  const lv = liveOf(), scn = LV.scenario(lv, D0), p = WT.plan(scn, items, WS, {}, { pets: 3, target: scn.days });
  const d = LV.dayWater(items, p, 'off');
  assert.deepEqual(d.lines.map(l => [l.id, l.use]), [['j', 'drink'], ['b', 'drink'], ['k', 'wash']]);
  near(d.lines[0].litres, 5); near(d.lines[1].litres, 1.9); near(d.lines[1].units, 1.9 / 1.5); near(d.lines[2].litres, 3);
  near(d.drinkShort, 0); near(d.washShort, 1);
  const thin = LV.dayWater([items[0]], p, 'off');                                                               // 3 L usable against 6.9 L
  near(thin.lines[0].litres, 3); near(thin.drinkShort, 3.9);
  assert.deepEqual(LV.dayWater(items, p, 'on').lines, []);
  assert.ok(LV.dayWater(items, p, 'unsafe').lines.every(l => l.use === 'drink'));                              // an unsafe tap still washes
});

import * as JN from '../js/journey.js';
test('first run: every fact screen asks a real question, words and explains every answer, and has its drawing', () => {
  const qs = new Map(SIT.SECTIONS.flatMap(s => s.qs).map(q => [q.id, q]));
  const facts = JN.ROUTE.filter(st => st.kind === 'fact');
  // 1.93.0: the first run is three screens. The rest are kept whole and asked later, each from its own pillar.
  assert.deepEqual(JN.ROUTE.map(st => st.id), ['start', 'who', 'home', 'taps', 'water', 'care', 'needs', 'cook', 'flame', 'fridge', 'light', 'done']);
  assert.deepEqual(JN.ROUTE.filter(st => st.later).map(st => [st.id, st.pillar || st.part]), [['taps', 'home'], ['care', 'health'], ['needs', 'hygiene'], ['cook', 'food'], ['flame', 'food'], ['fridge', 'food'], ['light', 'power']]);
  for (const st of JN.later({ flame: true })) assert.ok(st.short && st.pillar, st.id);
  assert.deepEqual(JN.later({}).map(st => st.id), ['care', 'needs', 'cook', 'fridge', 'light']);      // the taps are part of the home screen, and the flame waits for a stove
  // The needs screen is not a question with fixed answers: it counts what the household needs to stay well (js/health.js).
  assert.equal(JN.ROUTE.find(st => st.id === 'needs').kind, 'needs');
  // a level's chapter is held to the same standard as the first run
  const chapter = JN.CHAPTERS[40].screens;
  assert.deepEqual(JN.chapterRoute(40, { pets: false }).map(st => st.id), ['c40-bags', 'c40-papers', 'c40-place', 'c40-plan', 'done']);
  assert.equal(JN.chapterRoute(40, { pets: true }).length, 6);
  assert.equal(JN.stepOf('rally'), 'c40-plan'); assert.equal(JN.chapterOf('rally'), 40); assert.equal(JN.chapterOf('tapInCut'), 0); assert.equal(JN.stepOf('dependence'), 'care');
  for (const st of chapter) assert.ok(st.short && st.id.startsWith('c40-'), st.id);
  for (const st of facts.concat(chapter)) {
    if (st.art) assert.ok(JN.ART[st.art] && JN.ART[st.art].startsWith('<svg'), st.id);
    assert.ok(st.title.endsWith('?') && st.why.length > 20, st.id);
    for (const p of [st, st.follow].filter(Boolean)) {
      const q = qs.get(p.q);
      assert.ok(q, p.q);
      assert.deepEqual(Object.keys(p.labels).sort(), q.opts.map(o => o[0]).sort(), p.q);      // every answer has its wording, and no stray ones
      for (const o of q.opts) assert.ok(p.means[o[0]] && p.means[o[0]].length > 20, `${p.q}:${o[0]} says what it means`);
    }
  }
  // the cooking screen: the kitchen answers are the questionnaire's, less the one that listing stoves replaces
  const cook = JN.ROUTE.find(st => st.id === 'cook');
  assert.deepEqual(Object.keys(cook.kitchen).sort(), qs.get('cooking').opts.map(o => o[0]).filter(v => v !== 'portable').sort());
  for (const v of Object.keys(cook.kitchen)) assert.ok(cook.means[v].length > 20);
  assert.deepEqual(Object.keys(cook.follow.labels).sort(), qs.get('hobNoMains').opts.map(o => o[0]).sort());
  for (const k of C.COUNTED_STOVES) assert.ok(JN.STOVES.some(s => s[0] === k), k);
  // a follow-up the questionnaire makes conditional is asked in exactly the same cases
  for (const st of [...facts, cook]) if (st.follow && qs.get(st.follow.q).when) for (const a of [{}, { tapInCut: 'while' }, { tapInCut: 'no' }, { cooking: ['mains'] }, { cooking: ['electric'] }, { fridgeDays: 'none' }, { fridgeDays: 'more' }])
    assert.equal(!!st.follow.when(a), !!qs.get(st.follow.q).when(a), st.follow.q);
  assert.equal(JN.stepOf('tapInCut'), 'taps'); assert.equal(JN.stepOf('tapRun'), 'taps'); assert.equal(JN.stepOf('stoveWhere'), 'flame'); assert.equal(JN.stepOf('hobNoMains'), 'cook'); assert.equal(JN.stepOf('cash'), 'c40-papers'); assert.equal(JN.stepOf('containersL'), '');
  const taps = JN.ROUTE.find(st => st.id === 'taps');
  assert.equal(JN.parts(taps, {}).length, 1); assert.equal(JN.parts(taps, { tapInCut: 'while' }).length, 2);
  assert.equal(JN.answered(taps, { tapInCut: 'yes' }), true); assert.equal(JN.answered(taps, { tapInCut: 'while' }), false); assert.equal(JN.answered(taps, { tapInCut: 'while', tapRun: 'day' }), true);
  assert.ok(JN.parts(taps, { homeType: 'landed' })[0].why.includes('street supply'));         // a house is told about pumps, not roof tanks
  // which screens apply: the welcome only on a new install, the flame screen only with a stove
  assert.deepEqual(JN.route({}).map(st => st.id), ['who', 'home', 'water', 'done']);
  assert.deepEqual(JN.route({ all: true }).map(st => st.id), ['who', 'home', 'taps', 'water', 'care', 'needs', 'cook', 'fridge', 'light', 'done']);
  assert.equal(JN.route({ fresh: true })[0].id, 'start'); assert.ok(JN.route({ flame: true, all: true }).some(st => st.id === 'flame')); assert.ok(!JN.route({ flame: true }).some(st => st.id === 'flame'));
  // the home screen asks the home and its taps together: two questions, each with its follow-up, and it is answered only when both are
  const home = JN.ROUTE.find(st => st.id === 'home');
  assert.equal(home.head, 'Your home and taps');
  assert.deepEqual(JN.parts(home, {}).map(p => p.q), ['homeType', 'tapInCut']);
  assert.deepEqual(JN.parts(home, { homeType: 'highrise', tapInCut: 'while' }).map(p => p.q), ['homeType', 'floor', 'tapInCut', 'tapRun']);
  assert.equal(JN.answered(home, { homeType: 'landed' }), false); assert.equal(JN.answered(home, { homeType: 'landed', tapInCut: 'yes' }), true);
  assert.equal(JN.answered(home, { homeType: 'highrise', tapInCut: 'yes' }), false); assert.equal(JN.answered(home, { homeType: 'highrise', floor: 'mid', tapInCut: 'while', tapRun: 'day' }), true);
  assert.ok(JN.parts(home, { homeType: 'landed' }).find(p => p.q === 'tapInCut').why.includes('street supply'));
  assert.equal(JN.stepOf('homeType'), 'home'); assert.equal(JN.stepOf('floor'), 'home');
});

import * as LVL from '../js/levels.js';
test('levels: in order, out of 100, with the share of the next level added', () => {
  assert.deepEqual(LVL.LEVELS.map(L => L.n), [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
  const ok = { id: 'x', ok: true }, no = share => ({ id: 'y', ok: false, share });
  let v = LVL.assess({ 10: [no(0.5)], 20: [ok], 30: [ok] });
  assert.equal(v.passed, 0); assert.equal(v.score, 5); assert.equal(v.next.n, 10); assert.equal(v.built, true);      // work done early does not skip a level
  v = LVL.assess({ 10: [ok], 20: [no(1.07 / 3)], 30: [ok, ok] });
  assert.equal(v.passed, 10); assert.equal(v.score, 13); assert.equal(v.next.name, 'Water for 3 days');
  v = LVL.assess({ 10: [ok], 20: [ok], 30: [ok, no(0.5), no(0), ok] });
  assert.equal(v.passed, 20); assert.equal(v.score, 26); assert.equal(v.checks.length, 4);
  v = LVL.assess({ 10: [ok], 20: [ok], 30: [ok, no(5)] });
  assert.equal(v.score, 29);                                                                  // a check that is not met never counts as whole
  v = LVL.assess({ 10: [ok], 20: [ok], 30: [ok] });
  assert.equal(v.passed, 30); assert.equal(v.score, 30); assert.equal(v.next.n, 40); assert.equal(v.built, false); assert.equal(v.checks, null);   // level 40 cannot be checked yet
});

test('people: children under 10 count as shares of an adult for water and food, and as heads for washing', () => {
  assert.deepEqual(C.peopleOf({ adults: 2 }), { adults: 2, kids: 0, heads: 2, water: 2, food: 2 });
  const p = C.peopleOf({ adults: 2, kids: { baby: 1, k1: 1, k4: 1, k7: 1, nonsense: 9 } });
  assert.equal(p.heads, 6); assert.equal(p.kids, 4); near(p.water, 2 + 0.45 + 0.6 + 0.75 + 0.95); near(p.food, 2 + (775 + 1252 + 1573 + 1978) / 2100);
  // water: a published child's figure over the adult's, rounded up to the next 0.05. Food: the child's own kcal a day, worldwide figures.
  const up = x => Math.ceil(x * 20 - 1e-9) / 20, water = { baby: 1000, k1: 1300, k4: 1600, k7: 2100 }, food = { baby: 775, k1: 1252, k4: 1573, k7: 1978 };
  for (const [id, , wf, kcal, least] of C.KIDS) { near(wf, up(water[id] / 2250)); assert.equal(kcal, food[id]); near(least, water[id] / 1000); }
  // a child's need is its own: it does not shrink when the adults' figures are fitted lower, and its water is never under its own adequate intake
  near(C.peopleOf({ adults: 2, kids: { k4: 1 }, kcalStandard: 1800 }).food * 1800, 2 * 1800 + 1573);
  near(C.peopleOf({ adults: 2, kids: { k7: 1 }, drinkL: 2 }).water * 2, 2 * 2 + 2.1);
  near(C.peopleOf({ adults: 2, kids: { k7: 1 }, drinkL: 3.6 }).water, 2.95);                 // in heat a child's water follows the adults'
  // in a scenario: one child aged 4 to 6 adds 0.75 of an adult's drinking water, a whole person's washing water, and 1,573 kcal of food
  const S0 = { ...S, adults: 2 }, S1 = { ...S, adults: 2, kids: { k4: 1 } }, off = scn('water-cut');
  const w0 = WT.plan(off, [], S0, {}, { target: 3 }), w1 = WT.plan(off, [], S1, {}, { target: 3 });
  near(w1.D / w0.D, 2.75 / 2); near(w1.W / w0.W, 3 / 2);
  const f0 = C.evaluate(scn('shops-closed'), [], S0, TODAY).needs.find(n => n.id === 'food').lines[0].perDay, f1 = C.evaluate(scn('shops-closed'), [], S1, TODAY).needs.find(n => n.id === 'food').lines[0].perDay;
  near(f1 / f0, (2 + 1573 / 2100) / 2);
});

test('gear: a listed stove is a stove, is never counted as fuel, and never asks for a burn time', () => {
  const off = { place: 'home', grid: false, tap: true, shops: true, days: 3 };
  const cassette = { id: 's1', area: 'fuel', type: 'stove', kind: 'cassette', name: 'Iwatani', qty: 1 }, rocket = { id: 's2', area: 'fuel', type: 'stove', kind: 'wood', name: 'Rocket stove', qty: 1 };
  const torch = { id: 't1', area: 'power', type: 'light', name: 'Torch', qty: 2 };
  assert.equal(C.isGear(cassette), true); assert.equal(C.isGear(torch), true); assert.equal(C.isGear({ area: 'fuel', type: 'butane' }), false);
  assert.deepEqual(C.missing(cassette), []); assert.deepEqual(C.missing(torch), []);
  assert.equal(C.heatFor(off, {}, [cassette]).owns, true); assert.equal(C.heatFor(off, { stoveWhere: 'balcony' }, [cassette]).stove, true);
  assert.equal(C.heatFor(off, { stoveWhere: 'balcony' }, [rocket]).owns, false);           // wood is listed but its fuel is not counted yet
  assert.equal(C.heatFor(off, { stoveWhere: 'balcony' }, [{ ...cassette, deleted: true }]).owns, false);
  // in a scenario: the stove brings the fuel need in, the cans alone do not, and the stove adds no minutes
  const cans = { id: 'c1', area: 'fuel', type: 'butane', name: 'Butane', qty: 4, cap: 70, location: 'Home' }, s = { ...S, situation: { answers: { cooking: ['electric'], stoveWhere: 'balcony' } } };
  const power = scn('power-cut'), ids = items => C.evaluate(power, items, s, TODAY).needs.map(n => n.id);
  assert.equal(ids([cans]).includes('fuel'), false); assert.equal(ids([cans, { ...cassette, location: 'Home' }]).includes('fuel'), true);
  const fuel = C.evaluate(power, [cans, { ...cassette, location: 'Home' }], s, TODAY).needs.find(n => n.id === 'fuel');
  near(fuel.lines[0].have, 280); assert.equal(fuel.logged, true);
  assert.equal(C.evaluate(power, [{ ...cassette, location: 'Home' }], s, TODAY).needs.find(n => n.id === 'fuel').logged, false);   // a stove with no fuel logged
  const pw = C.evaluate(power, [{ ...torch, location: 'Home' }], s, TODAY).needs.find(n => n.id === 'power'); assert.equal(pw.logged, false);   // a torch is not stored power
});

test('water: what an event already put into the containers cannot be filled a second time', () => {
  const cut = { id: 'w', place: 'home', grid: true, tap: false, shops: true, days: 7 }, s = { ...S, dogs: 0, cats: 0 }, a = { containersL: 60, tubL: 150, warning: 'usually' };
  const full = [{ area: 'water', type: 'filled', name: WT.FILLED.drink, qty: 60, cap: 1 }, { area: 'water', type: 'washing', name: WT.FILLED.wash, qty: 100, cap: 1 }];
  const empty = WT.plan(cut, [], s, a, { target: 7 }), after = WT.plan(cut, full, s, a, { target: 7 });
  assert.deepEqual([empty.fill.drink, empty.fill.wash], [60, 150]);
  assert.deepEqual([after.fill.drink, after.fill.wash], [0, 50]);                  // the drinking containers are full; 50 L of the tub is not
  near(after.drinkDays, empty.drinkDays);                                          // the same 60 L, counted once
  const other = WT.plan(cut, [{ area: 'water', type: 'filled', name: 'Jerry can kept full', qty: 2, cap: 20 }], s, a, { target: 7 });
  assert.equal(other.fill.drink, 60);                                              // water kept in other containers takes nothing from what could be filled
});

test('water routes: containers count when there is time to fill them, and only then', () => {
  const cut = scn('water-cut'), s = { ...S, adults: 2, dogs: 0, cats: 0 }, days = (a, sc = cut) => WT.plan(sc, [], s, a, { target: 7 }).drinkDays;
  assert.equal(days({ containersL: 60 }), 0);                                  // no word on warning: filling is a first move, not days
  assert.equal(days({ containersL: 60, warning: 'never' }), 0);
  assert.ok(days({ containersL: 60, warning: 'usually' }) >= 7);               // 60 L at 6 L a day covers the 7 days; the spare goes to washing
  assert.equal(WT.plan(cut, [], s, { containersL: 60, warning: 'usually' }, { target: 7 }).fill.counted, true);
  assert.equal(days({ containersL: 60, warning: 'usually' }, { ...cut, real: true }), 0);   // live: only what has really been filled counts
  const power = scn('power-cut');
  assert.equal(days({ containersL: 60, tapInCut: 'no' }, power), 0);           // taps stop at once: no time to fill
  assert.ok(days({ containersL: 60, tapInCut: 'while', tapRun: 'hours' }, power) >= 7);    // taps run for a while: time to fill
});

import * as JN2 from '../js/journey.js';
import * as ADV2 from '../js/advisor.js';
test('audit: stove advice fits what burns, and Ask Claude is told the coach\'s plan', () => {
  const gas = JN2.flameMeans(true, false), wood = JN2.flameMeans(false, true), both = JN2.flameMeans(true, true);
  assert.match(gas.window, /^Counted, with a warning/); assert.match(gas.window, /carbon monoxide alarm/);
  assert.match(gas.balcony, /door and windows beside it shut/);
  assert.match(wood.window, /^Not indoors/); assert.doesNotMatch(wood.window, /Counted/); assert.match(wood.balcony, /adds no days/);
  assert.match(both.window, /gas stove only/); assert.match(both.balcony, /never indoors/);
  assert.equal(SIT.BABY_FLAG.key, 'flag:children:baby');
  assert.ok(!SIT.SECTIONS.flatMap(x => x.qs).some(q => q.id === 'children'));                      // children are counted in the first run, not asked about twice
  const text = ADV2.context({ settings: DEFAULT_SETTINGS, locations: ['Home'], scenarioLines: '-', note: '', today: TODAY, plan: { rank: '01 Scout', nextRank: '02 Keeper', pct: 30, nextName: 'Water for 3 days. Drink.', mission: 'Add 17.7 L.', store: 36 } });
  assert.match(text, /at most 36 L of stored drinking water/); assert.match(text, /Their rank is 01 Scout\. They are 30% of the way to 02 Keeper, which takes: Water for 3 days/); assert.match(text, /Add 17\.7 L\./); assert.doesNotMatch(text, /Their level is/);
  assert.doesNotMatch(ADV2.context({ settings: DEFAULT_SETTINGS, locations: ['Home'], scenarioLines: '-', note: '', today: TODAY }), /level is/);
  assert.match(ADV2.itemLines([{ area: 'fuel', type: 'stove', name: 'Iwatani', qty: 1, tested: false, location: 'Home' }], () => 'Stove'), /gear, not used up, not tried yet/);
});

test('bags: one day of water carried and a filter or tablets for the rest counts as covered', () => {
  const bags = scn('bags'), inBag = o => Object.assign({ area: 'water', location: 'Bag 1' }, o);
  const days = items => C.evaluate(bags, items, S, TODAY).needs.find(n => n.id === 'water').days;
  const bottles = inBag({ type: 'drinking', qty: 6, cap: 1.5 }), filter = inBag({ type: 'treatment', kind: 'purifier', qty: 1, cap: 1000 });     // 9 L against 8.9 L a day; a purifier counts on its own
  near(days([bottles]), 9 / 8.9);                          // water alone lasts as long as it lasts
  assert.ok(days([bottles, filter]) >= 3);                 // a full first day and a filter: the 3 days are covered
  near(days([filter]), 0);                                 // a filter with no water carried covers nothing yet
  near(days([inBag({ type: 'drinking', qty: 3, cap: 1.5 }), filter]), 4.5 / 8.9);      // under one day carried: the filter does not count yet
  const g = C.gaps([bags], [bottles], S, TODAY).find(q => q.key === 'water:water@away');
  near(g.short, 0); near(g.treatShort, 2 * 8.9); assert.equal(g.treatGap, 'none');           // nothing more to carry, only the way to make water safe is missing
  // A filter alone misses viruses and tablets alone miss a parasite, so neither covers the days after the first. Together they do.
  const only = inBag({ type: 'treatment', kind: 'filter', qty: 1, cap: 1000 }), tabs = inBag({ type: 'treatment', kind: 'tablets', qty: 1, cap: 25 }), old = inBag({ type: 'treatment', qty: 1, cap: 1000 });
  near(days([bottles, only]), 9 / 8.9); near(days([bottles, tabs]), 9 / 8.9); near(days([bottles, old]), 9 / 8.9);
  assert.ok(days([bottles, only, tabs]) >= 3);
  const gapOf = items => C.gaps([bags], items, S, TODAY).find(q => q.key === 'water:water@away').treatGap;
  assert.equal(gapOf([bottles, only]), 'virus'); assert.equal(gapOf([bottles, tabs]), 'parasite'); assert.equal(gapOf([bottles, old]), 'unknown');
  assert.equal(gapOf([bottles, inBag({ type: 'treatment', kind: 'purifier', qty: 1 })]), 'litres');
  assert.ok(!C.gaps([bags], [bottles, filter], S, TODAY).some(q => q.need === 'water'));
  // water kept at home does not count for the bags, filter or not
  near(days([{ area: 'water', type: 'drinking', qty: 40, cap: 1.5, location: 'Home' }, filter]), 0);
});
test('power is counted for each phone, and half as much at Bare minimum', () => {
  near(C.powerFor({ ...S, posture: 'basic', phones: 2 }), 2 * 18 + 10);
  near(C.powerFor({ ...S, posture: 'bare', phones: 2 }), 2 * 9 + 10);
  near(C.powerFor({ ...S, posture: 'bare', phones: null, adults: 3 }), 3 * 9 + 10);     // no count given: one phone for each adult
  near(C.powerFor({ ...S, posture: 'bare', phones: 0 }), 10);
});

test('a level for each thing: the same checks as the ladder, grouped by what they belong to, each climbing in order', () => {
  const c = (id, t, ok, share, opt) => ({ id, t, ok, share, opt });
  const checks = {
    10: [c('run', 'you', true)],
    20: [c('water', 'home', false, 0.5)],
    30: [c('food', 'home', true), c('light', 'home', true)],
    40: [c('bags', 'you', true), c('water@Bag 1', 'loc:Bag 1', false, 0.25), c('light@Bag 1', 'loc:Bag 1', true), c('water@Bag 2', 'loc:Bag 2', true), c('papers', 'you', true), c('plan', 'you', true),
      c('fuel@Car', 'loc:Car', true, 0, true), c('carkit@Car', 'loc:Car', false, 0.5, true)],
  };
  // the household's own places are handed in: one thing for each, its kind deciding what its rung is called
  const list = [...LVL.THINGS, { id: 'loc:Bag 1', kind: 'bag', name: 'Bag 1' }, { id: 'loc:Bag 2', kind: 'bag', name: 'Bag 2' }, { id: 'loc:Car', kind: 'vehicle', name: 'Car' }, { id: 'loc:Cabin', kind: 'safehouse', name: 'Cabin' }];
  const th = LVL.things(checks, list), by = id => th.find(x => x.id === id);
  assert.deepEqual(th.map(x => x.id), ['you', 'home', 'loc:Bag 1', 'loc:Bag 2', 'loc:Car']);      // the cabin has no checks yet, so it is left out
  // the operator has done everything asked of it, although the ladder itself stands at 10
  assert.equal(LVL.assess(checks).passed, 10);
  assert.equal(by('you').level, 2); assert.equal(by('you').next, null); assert.equal(by('you').share, 1);
  assert.deepEqual(by('you').rungs.map(r => [r.n, r.from, r.name]), [[1, 10, 'Know your home'], [2, 40, 'A plan to leave']]);
  // the home climbs in order: its second rung is done, but the first is not, so it stands at 0
  assert.equal(by('home').level, 0); assert.equal(by('home').next.name, 'Water for 3 days'); assert.equal(by('home').share, 0.5);
  assert.equal(by('home').rungs[1].ok, true); assert.equal(by('home').rungs[1].done, 2);
  // each bag has its own level: one is packed, the other is not, and neither waits for the other
  assert.equal(by('loc:Bag 1').level, 0); assert.equal(by('loc:Bag 1').next.name, 'Packed for 3 days'); assert.equal(by('loc:Bag 1').share, (1 + 0.25) / 2);
  assert.equal(by('loc:Bag 2').level, 1); assert.equal(by('loc:Bag 2').next, null);
  // a vehicle has a level too, named for what a vehicle is asked, and it is marked as never holding the rank back
  assert.equal(by('loc:Car').level, 0); assert.equal(by('loc:Car').next.name, 'Ready to drive out'); assert.equal(by('loc:Car').opt, true); assert.equal(by('loc:Bag 1').opt, false); assert.equal(by('you').opt, false);
  // every check of the ladder belongs to exactly one thing, and a shared level has a name for each kind of thing it asks
  assert.equal(th.reduce((n, x) => n + x.rungs.reduce((m, r) => m + r.checks.length, 0), 0), Object.values(checks).flat().length);
  for (const k of Object.keys(LVL.RUNGS)) { const [kind, n] = k.split(':'); assert.ok(['you', 'home', 'pets', 'bag', 'gethome', 'vehicle', 'safehouse'].includes(kind) && LVL.LEVELS.some(L => L.n === Number(n)), k); assert.ok(LVL.RUNGS[k].name && LVL.RUNGS[k].can.length > 20, k); }
  for (const k of ['bag', 'gethome', 'vehicle', 'safehouse']) assert.ok(LVL.KIND_WHAT[k].length > 30 && LVL.RUNGS[k + ':40'], k);
  // with no list, the things a household has without naming a place: the people, the home, and its animals when it has any
  assert.deepEqual(LVL.things(checks).map(x => x.id), ['you', 'home']);
  const withPets = LVL.things({ ...checks, 40: checks[40].concat(c('pets', 'pets', false, 0.5)) });
  assert.deepEqual(withPets.map(x => x.id), ['you', 'home', 'pets']); assert.equal(withPets[2].next.name, 'Ready to travel'); assert.equal(withPets[2].opt, false);
  // nothing checked yet: no things, and nothing breaks
  assert.deepEqual(LVL.things({}), []); assert.deepEqual(LVL.things(null), []);
  // a thing the ladder asks nothing of yet is left out
  assert.deepEqual(LVL.things({ 10: [c('run', 'you', false)] }).map(x => x.id), ['you']);
});

test('a place that only some households have never holds the rank back', () => {
  const c = (id, t, ok, opt) => ({ id, t, ok, opt, share: 0 });
  const base = { 10: [c('run', 'you', true)], 20: [c('water', 'home', true)], 30: [c('food', 'home', true)] };
  // level 40 with every bag packed and the car not ready: the rank is earned, the car keeps its own level
  const withCar = { ...base, 40: [c('water@Bag 1', 'loc:Bag 1', true), c('fuel@Car', 'loc:Car', false, true), c('carkit@Car', 'loc:Car', false, true)] };
  assert.equal(LVL.assess(withCar).passed, 40);
  assert.equal(LVL.things(withCar, [{ id: 'loc:Car', kind: 'vehicle', name: 'Car' }])[0].level, 0);
  // the share shown on the dial counts only what the rank waits for
  const half = { ...base, 40: [c('water@Bag 1', 'loc:Bag 1', true), c('food@Bag 1', 'loc:Bag 1', false), c('fuel@Car', 'loc:Car', false, true)] };
  const v = LVL.assess(half);
  assert.equal(v.passed, 30); assert.equal(v.share, 0.5); assert.deepEqual(v.checks.map(x => x.id), ['water@Bag 1', 'food@Bag 1']);
  // a level that holds nothing but such places is not a level the app can check
  assert.equal(LVL.assess({ ...base, 40: [c('fuel@Car', 'loc:Car', true, true)] }).passed, 30);
  // every mission topic of a place has a briefing
  for (const k of ['40:water', '40:food', '40:light', '40:power', '40:nobag', '40:fuel', '40:carkit', '40:reach', '40:stock']) { const b = LVL.BRIEF[k]; assert.ok(b && b.title && b.go && b.why.length > 30 && b.how.includes('{step}') && b.proof, k); }
});

test('a bag is measured for its share of the household, and stock at a safe house is not at home', () => {
  const s = { ...DEFAULT_SETTINGS, adults: 2, dogs: 1, cats: 2, posture: 'bare' }, T = '2026-11-30';
  const water = (loc, n) => ({ id: 'w' + loc + n, area: 'water', type: 'drinking', name: 'Water', location: loc, qty: n, cap: 1.5, confirmed: true });
  const away = { id: 'x', place: 'away', days: 3, ration: 'household', tap: false, grid: false, shops: false, petsAlong: true };
  const whole = C.evaluate({ ...away, locations: ['Bag 1'] }, [water('Bag 1', 2)], s, T), half = C.evaluate({ ...away, locations: ['Bag 1'], share: 0.5 }, [water('Bag 1', 2)], s, T);
  const need = (r, id, key) => r.needs.find(n => n.id === id).lines.find(l => l.key === key);
  // half the household: half the people's water and half the pets' water, half the food, half the phone power
  assert.ok(Math.abs(need(half, 'water', 'water').perDay - need(whole, 'water', 'water').perDay / 2) < 1e-9);
  assert.ok(Math.abs(need(half, 'food', 'kcal').perDay - need(whole, 'food', 'kcal').perDay / 2) < 1e-9);
  assert.ok(Math.abs(need(half, 'power', 'power').perDay - need(whole, 'power', 'power').perDay / 2) < 1e-9);
  // 3 L carried is short of a day for everyone, and what is short for half is less
  assert.ok(need(whole, 'water', 'water').short > need(half, 'water', 'water').short);
  assert.ok(Math.abs((need(whole, 'water', 'water').short + 3) - 2 * (need(half, 'water', 'water').short + 3)) < 1e-9);
  // a share outside 0 to 1 is the whole household
  for (const bad of [0, 1, 2, -1, 'x', null]) assert.equal(need(C.evaluate({ ...away, locations: ['Bag 1'], share: bad }, [], s, T), 'food', 'kcal').perDay, need(whole, 'food', 'kcal').perDay);
  // water kept at a safe house: a home scenario does not count it, a scenario that names the place does
  const sit = { ...s, situation: { answers: {}, kinds: { Cabin: 'safehouse', 'Store room': 'storage' } } }, home = { id: 'h', place: 'home', days: 3, tap: false, grid: true, shops: true, ration: 'household' };
  const days = (items, scn) => C.evaluate(scn, items, sit, T).needs.find(n => n.id === 'water').lines[0].have;
  assert.equal(C.elsewhere(water('Cabin', 1), sit), true); assert.equal(C.elsewhere(water('Store room', 1), sit), false); assert.equal(C.elsewhere(water('Cabin', 1), s), false);
  // a get-home bag lives at work or in the car: what is in it is not at hand at home either
  assert.equal(C.elsewhere(water('Work bag', 1), { ...s, situation: { kinds: { 'Work bag': 'gethome', 'Bag 1': 'bag' } } }), true); assert.equal(C.elsewhere(water('Bag 1', 1), { ...s, situation: { kinds: { 'Work bag': 'gethome', 'Bag 1': 'bag' } } }), false);
  assert.ok(days([water('Home', 10), water('Store room', 10)], home) > days([water('Home', 10), water('Cabin', 10)], home));
  assert.equal(days([water('Home', 10), water('Cabin', 10)], home), days([water('Home', 10)], home));
  assert.ok(days([water('Cabin', 10)], { ...home, locations: ['Cabin'] }) > 0);
  // the meal plan follows the same rule
  const tin = loc => ({ id: 'f' + loc, area: 'food', name: 'Tuna', location: loc, qty: 10, kcal: 400, protein: 30, confirmed: true });
  const fed = items => C.planMeals(items, sit, T, { kcalPerAdult: 1600 }).fullDays;
  assert.equal(fed([tin('Home'), tin('Cabin')]), fed([tin('Home')]));
});

test('power: the household\'s own daily figure counts at home, the essentials everywhere else', () => {
  const s = { ...DEFAULT_SETTINGS, adults: 2, posture: 'bare' }, T = '2026-11-30';
  const station = { id: 'p', area: 'power', type: 'station', name: 'Station', location: 'Home', qty: 1, cap: 1024, confirmed: true };
  const home = { id: 'h', place: 'home', days: 3, tap: true, grid: false, shops: true, ration: 'household' }, away = { id: 'a', place: 'away', days: 3, tap: false, grid: false, shops: false, ration: 'household', locations: ['Home'] };
  const perDay = (scn, set) => C.evaluate(scn, [station], set, T).needs.find(n => n.id === 'power').lines[0].perDay;
  // the essentials: two phones at half a charge, and a little for light
  assert.equal(C.powerFloor(s), 28); assert.equal(C.powerFor(s), 28); assert.equal(C.powerFloor({ ...s, posture: 'basic' }), 46);
  assert.equal(perDay(home, s), 28);
  // with a figure of its own, the home is counted at that figure, whatever the posture
  const own = { ...s, useWh: 800 };
  assert.equal(C.powerFor(own), 800); assert.equal(C.powerFor({ ...own, posture: 'comfort' }), 800); assert.equal(C.powerFloor(own), 28);
  assert.equal(perDay(home, own), 800);
  assert.ok(Math.abs(C.evaluate(home, [station], own, T).needs.find(n => n.id === 'power').lines[0].days - 1.28) < 1e-9);
  // away from home it is the essentials again, and a bag carries its share of those
  assert.equal(C.powerFor(own, true), 28); assert.equal(perDay(away, own), 28); assert.equal(perDay({ ...away, share: 0.5 }, own), 14);
  // nothing, zero or nonsense means no figure of its own
  for (const bad of [null, undefined, 0, -5, '', 'x']) assert.equal(C.powerFor({ ...s, useWh: bad }), 28, String(bad));
});

test('ranks 5 to 10 are lengths of time, each measured at Basic, with a briefing for every row of a week', () => {
  const L = n => LVL.LEVELS.find(x => x.n === n);
  assert.deepEqual(LVL.LEVELS.map(x => x.n), [10, 20, 30, 40, 50, 60, 70, 80, 90, 100]);
  assert.deepEqual([50, 60, 70, 80, 90, 100].map(n => [L(n).name, L(n).days]), [['A week', 7], ['Two weeks', 14], ['A month', 30], ['Three months', 90], ['A year', 365], ['Every place maxed', 365]]);
  // the lengths never go down, and from a week up the yardstick is Basic
  for (let i = 2; i < LVL.LEVELS.length; i++) assert.ok(LVL.LEVELS[i].days >= LVL.LEVELS[i - 1].days, LVL.LEVELS[i].name);
  for (const n of [20, 30, 40]) assert.deepEqual(LVL.yardstick(L(n)), { days: 3, posture: 'bare' });
  for (const n of [50, 60, 70, 80, 90, 100]) assert.equal(LVL.yardstick(L(n)).posture, 'basic', String(n));
  assert.deepEqual(LVL.horizon({ next: L(50) }), { days: 7, posture: 'basic' });
  // a topic is no longer a rank of its own
  for (const x of LVL.LEVELS) assert.ok(!/cook|informed|proven|brains/i.test(x.name), x.name);
  assert.equal(LVL.RANKS.length, 11); assert.equal(new Set(LVL.RANKS).size, 11); assert.ok(!LVL.RANKS.includes('Signaller'));
  for (const k of ['50:water', '50:limit', '50:more', '50:food', '50:power', '50:pets']) { const b = LVL.BRIEF[k]; assert.ok(b && b.title && b.go && b.why.length > 40 && b.how.includes('{step}') && b.proof, k); }
  assert.ok(LVL.RUNGS['pets:50'].name && LVL.RUNGS['you:50'].name);
  // two weeks has the same rows as a week, each with its own briefing; passing it is the line where the essentials are covered
  for (const k of ['60:water', '60:limit', '60:more', '60:food', '60:power', '60:pets']) { const b = LVL.BRIEF[k]; assert.ok(b && b.title && b.go && b.why.length > 40 && b.how.includes('{step}') && b.proof, k); assert.ok(!/a week|7 days/i.test(b.title + b.proof), k); }
  assert.ok(LVL.RUNGS['pets:60'].name && LVL.RUNGS['you:60'].name);
  assert.equal(LVL.ESSENTIAL, 60); assert.equal(LVL.rankOf(LVL.ESSENTIAL).name, 'Warden'); assert.deepEqual(LVL.horizon({ next: L(60) }), { days: 14, posture: 'basic' });
  // a week is passed by its own rows, and a place that only some households have still never holds it back
  const c = (id, t, ok, opt) => ({ id, t, ok, opt, share: 0 }), base = { 10: [c('run', 'you', true)], 20: [c('water', 'home', true)], 30: [c('food', 'home', true)], 40: [c('bags', 'you', true), c('fuel@Car', 'loc:Car', false, true)] };
  assert.equal(LVL.assess({ ...base, 50: [c('water', 'home', true), c('food', 'home', false)] }).passed, 40);
  assert.equal(LVL.assess({ ...base, 50: [c('water', 'home', true), c('food', 'home', true), c('petfood', 'pets', true)] }).passed, 50);
  // with two weeks checked, a week alone no longer tops out: the rank climbs only when the two-week rows pass too
  const wk = [c('water', 'home', true), c('food', 'home', true)];
  assert.equal(LVL.assess({ ...base, 50: wk, 60: [c('water', 'home', true), c('food', 'home', false)] }).passed, 50);
  assert.equal(LVL.assess({ ...base, 50: wk, 60: [c('water', 'home', true), c('food', 'home', true)] }).passed, 60);
  assert.equal(LVL.assess({ ...base, 50: wk, 60: [c('water', 'home', true), c('food', 'home', true)] }).built, false);      // a month is not checked yet
  const th = LVL.things({ ...base, 50: [c('water', 'home', true), c('petfood', 'pets', false)] });
  assert.equal(th.find(x => x.id === 'home').rungs.at(-1).name, 'A week'); assert.equal(th.find(x => x.id === 'pets').next.name, 'Fed for a week');
});

import * as GEAR from '../js/gear.js';
import { normalise as normaliseRead, buildPrompt as readPrompt } from '../js/reader.js';
import { AREAS, ACTIVE, UI_AREAS } from '../js/defaults.js';

test('gear: ten areas, a tile for every common piece, each one stored where the calculations expect it', () => {
  assert.equal(GEAR.CAPS.length, 10);
  const tiles = Object.entries(GEAR.CATALOG).flatMap(([cap, list]) => list.map(t => ({ cap, ...t })));
  assert.deepEqual(Object.keys(GEAR.CATALOG), GEAR.CAP_IDS);
  for (const t of tiles) {
    assert.ok(t.label && t.icon.startsWith('<') && !t.icon.includes('<svg'), t.key);
    assert.ok(GEAR.CAP_ICON[t.cap], t.cap);
    // a tile's item sorts back into the capability it was added from, and is recognised as that tile again
    const it = { ...t.set, qty: 1 };
    assert.equal(GEAR.capOf(it), t.cap, t.key); assert.equal(GEAR.tileOf(it).key, t.key); assert.ok(GEAR.ofTile(it, t));
    // only gear the calculations already count is stored outside the gear area, and it keeps the type they look for
    if (t.set.area !== 'kit') assert.ok((t.set.area === 'water' && t.set.type === 'treatment') || (t.set.area === 'power' && t.set.type === 'light'), t.key);
    else assert.equal(t.set.type, t.cap);
  }
  assert.equal(new Set(tiles.map(t => t.set.area + ':' + t.set.type + ':' + t.key)).size, tiles.length);
  // the gear area's types are the ten capabilities, and the label reader is never offered the old ones
  const kitTypes = AREAS.find(a => a.id === 'kit').types;
  for (const id of GEAR.CAP_IDS) assert.ok(kitTypes.some(x => x.id === id && !x.old), id);
  assert.ok(ACTIVE.includes('kit') && UI_AREAS.some(a => a.id === 'kit' && a.name === 'Gear'));
});

test('gear: sorted by what it lets a household do, wherever it is stored, with the kit of older versions kept', () => {
  const g = (area, type, extra) => ({ id: area + type + JSON.stringify(extra || {}), area, type, qty: 1, name: 'x', location: 'Home', ...(extra || {}) });
  assert.equal(GEAR.capOf(g('fuel', 'stove')), 'cook'); assert.equal(GEAR.capOf(g('fuel', 'butane')), null);
  assert.equal(GEAR.capOf(g('power', 'light')), 'light'); assert.equal(GEAR.capOf(g('power', 'powerbank')), 'power'); assert.equal(GEAR.capOf(g('power', 'station')), 'power');
  assert.equal(GEAR.capOf(g('water', 'treatment')), 'water'); assert.equal(GEAR.capOf(g('water', 'drinking')), null); assert.equal(GEAR.capOf(g('food', '')), null);
  assert.equal(GEAR.capOf(g('kit', 'shelter')), 'shelter');
  // types the kit area had before: shown where they belong, never lost
  assert.equal(GEAR.capOf(g('kit', 'stove')), 'cook'); assert.equal(GEAR.capOf(g('kit', 'radio')), 'comms'); assert.equal(GEAR.capOf(g('kit', 'tools')), 'tools');
  assert.equal(GEAR.capOf(g('kit', 'documents')), 'other'); assert.equal(GEAR.capOf(g('kit', 'nonsense')), 'other'); assert.equal(GEAR.capOf(null), null);
  // exact identity: a brand or a model
  assert.equal(GEAR.identified({ brand: ' ', model: '' }), false); assert.equal(GEAR.identified({ model: 'Tikkina' }), true);
  assert.equal(GEAR.title({ name: 'Headlamp', brand: 'Petzl', model: 'Tikkina' }), 'Petzl Tikkina'); assert.equal(GEAR.title({ name: 'Headlamp' }), 'Headlamp'); assert.equal(GEAR.title({}), 'Unnamed gear');
  // the board: groups in the order of the sweep, counts for the place being looked at, the split by place for everything
  const items = [g('fuel', 'stove'), g('kit', 'tools', { location: 'Bag 1', brand: 'Leatherman', tested: true }), g('power', 'light', { location: 'Bag 1' }), g('kit', 'documents'), g('food', ''), { ...g('kit', 'aid'), deleted: true }];
  const all = GEAR.board(items, '');
  assert.deepEqual(all.groups.map(x => [x.cap, x.items.length]), [['cook', 1], ['light', 1], ['tools', 1], ['other', 1]]);
  assert.deepEqual([all.total, all.all, all.exact, all.tried], [4, 4, 1, 1]); assert.deepEqual(all.byLoc, { Home: 2, 'Bag 1': 2 });
  const bag = GEAR.board(items, 'Bag 1');
  assert.deepEqual(bag.groups.map(x => x.cap), ['light', 'tools']); assert.deepEqual([bag.total, bag.all], [2, 4]);
  assert.deepEqual(GEAR.board([], '').groups, []); assert.equal(GEAR.board(null, '').total, 0);
});

test('label reader: a model is asked for and kept for equipment, exactly as printed', () => {
  const types = { kit: AREAS.find(a => a.id === 'kit').types.filter(x => !x.old), power: AREAS.find(a => a.id === 'power').types };
  const q = readPrompt('kit', [], types, ACTIVE);
  assert.match(q, /- model: for equipment, the model name or number exactly as printed/); assert.match(q, /"comms" \(News and contact\)/); assert.doesNotMatch(q, /"radio"/);
  const out = normaliseRead({ area: 'kit', name: 'Headlamp', brand: ' Petzl ', model: ' Tikkina ', type: 'light' }, [], types, ACTIVE);
  assert.equal(out.brand, 'Petzl'); assert.equal(out.model, 'Tikkina'); assert.equal(out.type, 'light'); assert.equal(out.area, 'kit');
  assert.equal(normaliseRead({ area: 'food', name: 'Tuna', model: 42 }, [], types, ACTIVE).model, null);      // anything but printed text is dropped
});

test('devices: Wh a day from watts and hours, more on a mains socket, and kept on by posture', () => {
  near(C.deviceWh({ w: 58, h: 8 }), 58 * 8 / 0.9, 1e-9);                         // a mains socket costs more than the device uses
  near(C.deviceWh({ w: 5, h: 10, usb: true }), 50, 1e-9);
  near(C.deviceWh({ w: 150, h: 24, duty: 0.45 }), 150 * 24 * 0.45 / 0.9, 1e-9);   // a motor that cycles
  near(C.deviceWh({ wh: 1000, w: 9, h: 9, n: 2 }), 2000 / 0.9, 1e-9);            // a figure given outright wins, and counts for each one
  assert.equal(C.deviceWh({}), 0); assert.equal(C.deviceWh(null), 0);
  const s = { ...S, posture: 'basic', devices: [{ w: 53, h: 8, keep: 'bare' }, { w: 58, h: 8, keep: 'basic' }, { w: 50, h: 4, keep: 'comfort' }] };
  const cpap = 53 * 8 / 0.9, fan = 58 * 8 / 0.9, tv = 50 * 4 / 0.9, idle = C.IDLE_EST;      // and the socket burns its idle watts for the hours it is on
  near(C.devicesWh(s), cpap + fan + idle * 16, 1e-9); near(C.devicesWh(s, 'bare'), cpap + idle * 8, 1e-9); near(C.devicesWh(s, 'comfort'), cpap + fan + tv + idle * 20, 1e-9);
  assert.equal(C.devicesWh({ ...S, devices: [] }), null); assert.equal(C.devicesWh(S), null);
  near(C.powerFor(s, false), C.powerFloor(s) + cpap + fan + idle * 16, 1e-9);     // at home: the essentials and what is kept on
  near(C.powerFor(s, true), C.powerFloor(s), 1e-9);                              // away: the essentials only
  near(C.powerFor({ ...s, useWh: 5 }, false), C.powerFloor(s) + cpap + fan + idle * 16, 1e-9);   // listed devices take the place of a single figure
  assert.equal(C.powerFor({ ...S, useWh: 800 }, false), 800);                     // with no devices, the single figure still rules
});

test('a motor that cycles draws as much of its rated watts as the household’s own climate makes it', () => {
  const tropic = { climate: { id: 'tropic', hotC: 32, rh: 80 } }, office = { climate: { hotC: 29.5, rh: 80, meanC: 25 } }, mild = { climate: { hotC: 27.5, rh: 50 } }, cold = { climate: { hotC: 12, rh: 70 } }, desert = { climate: { hotC: 50, rh: 10, meanC: 47 } };
  near(C.dutyOf('fridge', tropic), 0.019 * (28 - 4), 1e-9);                      // 0.46: a study chose 0.45 for homes in Southeast Asia
  near(C.dutyOf('fridge', office), 0.386, 0.02);                                 // 0.40 in a 25°C room: an office test measured 0.386
  near(C.dutyOf('fridge', mild), 1 / 3, 1e-9);                                   // a 21.5°C room: the rule of thumb is about one third
  near(C.dutyOf('fridge', cold), 1 / 3, 1e-9); assert.equal(C.dutyOf('fridge', desert), 0.8); assert.equal(C.dutyOf('fridge', {}), 0.4);   // never under a third
  near(C.dutyOf('aircon', office), 0.4, 0.02);                                   // measured: 0.4 with 29 to 30°C outside and 25°C inside
  near(C.dutyOf('aircon', tropic), 0.6, 0.02);                                   // the figure the same study used for homes
  assert.equal(C.dutyOf('aircon', cold), 0.1); assert.equal(C.dutyOf('aircon', desert), 0.95); assert.equal(C.dutyOf('aircon', {}), 0.6);
  assert.equal(C.dutyOf('fan', tropic), null); assert.equal(C.dutyOf(undefined, tropic), null);
  near(C.deviceWh({ kind: 'fridge', w: 150, h: 24, duty: 0.9 }, tropic), 150 * 24 * 0.456 / 0.9, 1e-6);    // the climate, not a figure saved with the device
  near(C.deviceWh({ kind: 'fridge', w: 150, h: 24 }, {}), 150 * 24 * 0.4 / 0.9, 1e-9);
  near(C.deviceWh({ kind: 'fridge', wh: 1000, w: 150, h: 24 }, tropic), 1000 / 0.9, 1e-9);                  // the energy label wins
  near(C.deviceWh({ kind: 'fan', w: 58, h: 8 }, tropic), 58 * 8 / 0.9, 1e-9);                               // any other device is as it was
  near(C.devicesWh({ ...S, ...tropic, posture: 'comfort', devices: [{ kind: 'fridge', w: 150, h: 24, keep: 'comfort' }] }), 150 * 24 * 0.456 / 0.9 + C.IDLE_EST * 24, 1e-6);
});

test('the label reader assumes no country: it is told the usual order where the household is, and the pack comes first', () => {
  const with_ = readPrompt(null, [], {}, null, { order: 'month/day/year' }), without = readPrompt(null, [], {}, null);
  assert.match(with_, /Where the owner lives, dates on packs are usually written month\/day\/year\. Go by the pack itself/);
  assert.match(without, /go by the pack itself/); assert.match(without, /give null for the date/); assert.doesNotMatch(with_ + without, /Malaysia/);
});

test('cooking time is worked out from the meals the food held makes', () => {
  const A = { ...S, flameMinPerDay: null, flameSet: false }, T = '2026-06-01';
  const food = (id, name, category, qty, kcal, protein, cook, extra) => ({ id, area: 'food', name, category, qty, kcal, protein, needsCooking: cook, location: 'Home', bestBefore: '', ...extra });
  const rice = food('r', 'Rice 1 kg', 'Rice & grains', 20, 3600, 70, true), tuna = food('t', 'Tuna', 'Protein (canned)', 120, 150, 20, false), biscuits = food('b', 'Crackers', 'Crackers & biscuits', 60, 500, 10, false);
  assert.deepEqual(C.flameFrom([], A, T, 2100), { min: 30, from: 'standard', days: 0 });                    // nothing logged: the standard 30 minutes
  const none = C.flameFrom([tuna, biscuits], A, T, 2100); assert.equal(none.from, 'plan'); assert.equal(none.min, 0);   // nothing that needs cooking: no flame
  const withRice = C.flameFrom([rice, tuna], A, T, 2100); assert.equal(withRice.from, 'plan'); assert.equal(withRice.min, 50);   // rice in every meal: two pots a day at the most, 25 minutes a pot
  const quick = C.flameFrom([{ ...rice, cookMin: 10 }, tuna], A, T, 2100); assert.equal(quick.min, 20);   // the time on the pack comes first
  assert.equal(C.cookMinOf({ category: 'Rice & grains' }), 25); assert.equal(C.cookMinOf({ category: 'Noodles & porridge' }), 8); assert.equal(C.cookMinOf({ category: 'Something else' }), 12); assert.equal(C.cookMinOf({ category: 'Rice & grains', cookMin: 15 }), 15);
  // a figure the household typed is used as it is; the 30 every household was started on before is not one
  assert.deepEqual(C.flameFrom([rice, tuna], { ...A, flameMinPerDay: 45, flameSet: true }, T, 2100), { min: 45, from: 'own', days: 0 });
  assert.equal(C.flameOwn({ flameMinPerDay: 30 }), null); assert.equal(C.flameOwn({ flameMinPerDay: 30, flameSet: true }), 30); assert.equal(C.flameOwn({ flameMinPerDay: 20 }), 20); assert.equal(C.flameOwn({}), null);
});

test('grab bags as a reserve: supplies in a bag are not counted at home once the household says so; gear always is', () => {
  const it = (area, type, loc, o) => ({ id: area + type + loc, area, type, name: 'x', location: loc, qty: 1, confirmed: true, ...o });
  const kinds = { 'Bag 1': 'bag', Cabin: 'safehouse' }, on = { ...DEFAULT_SETTINGS, bagReserve: true, situation: { kinds } }, off = { ...on, bagReserve: false }, unsaid = { ...on, bagReserve: undefined };
  // what is used up is held back; what is used again is not
  for (const [a, t] of [['water', 'drinking'], ['water', 'filled'], ['food', ''], ['pets', 'dogfood'], ['fuel', 'butane'], ['power', 'powerbank'], ['power', 'station']]) assert.equal(C.reserved(it(a, t, 'Bag 1'), on), true, a + t);
  for (const [a, t] of [['water', 'treatment'], ['fuel', 'stove'], ['power', 'light'], ['kit', 'tools'], ['medical', 'firstaid'], ['hygiene', 'soap']]) assert.equal(C.reserved(it(a, t, 'Bag 1'), on), false, a + t);
  // only in a grab bag, and only once the household has said so
  assert.equal(C.reserved(it('water', 'drinking', 'Home'), on), false); assert.equal(C.reserved(it('water', 'drinking', 'Cabin'), on), false);
  assert.equal(C.reserved(it('water', 'drinking', 'Bag 1'), off), false); assert.equal(C.reserved(it('water', 'drinking', 'Bag 1'), unsaid), false); assert.equal(C.reserved(it('water', 'drinking', 'Bag 1'), null), false);
  assert.equal(C.atHome(it('water', 'drinking', 'Bag 1'), on), false); assert.equal(C.atHome(it('water', 'treatment', 'Bag 1'), on), true); assert.equal(C.atHome(it('water', 'drinking', 'Cabin'), on), false); assert.equal(C.atHome(it('water', 'drinking', 'Home'), on), true);
  // a scenario at home leaves the bag's water and food out; one that names the bag counts them
  const items = [it('water', 'drinking', 'Home', { qty: 2, cap: 10 }), it('water', 'drinking', 'Bag 1', { qty: 1, cap: 5 }), it('food', '', 'Home', { qty: 10, kcal: 400, protein: 20 }), it('food', '', 'Bag 1', { qty: 10, kcal: 400, protein: 20 })];
  const home = { id: 'h', name: '', place: 'home', grid: false, tap: false, shops: false, days: 3, ration: 'household' }, have = (r, id, key) => r.needs.find(n => n.id === id).lines.find(l => l.key === key).have;
  const rOn = C.evaluate(home, items, on, '2026-12-01', () => ''), rOff = C.evaluate(home, items, off, '2026-12-01', () => '');
  assert.equal(have(rOff, 'food', 'kcal') - have(rOn, 'food', 'kcal'), 4000);
  assert.ok(have(rOff, 'water', 'water') - have(rOn, 'water', 'water') > 4.99 && have(rOff, 'water', 'water') - have(rOn, 'water', 'water') < 5.01);
  const away = C.evaluate({ ...home, place: 'away', locations: ['Bag 1'] }, items, on, '2026-12-01', () => '');
  assert.equal(have(away, 'food', 'kcal'), 4000);
  // the app can tell the engine what a grab bag is, beyond the recorded kind
  C.bagsAre(loc => loc === 'Go bag'); assert.equal(C.reserved(it('food', '', 'Go bag'), on), true); assert.equal(C.reserved(it('food', '', 'Bag 1'), on), false);
  C.bagsAre((loc, s) => !!(s && s.situation && s.situation.kinds && s.situation.kinds[loc] === 'bag'));
});

test('a power bank: one way to count it, whether its watt-hours are printed or worked out from mAh', () => {
  const bank = o => ({ area: 'power', type: 'powerbank', qty: 1, ...o });
  assert.deepEqual([C.MAH_VOLTS, C.BANK_GIVES, C.whOfMah(10000), C.whOfMah(20000), C.whOfMah('x')], [3.7, 0.85, 37, 74, 0]);
  assert.equal(C.mahBasis(10000), '10,000 mAh × 3.7 V = 37 Wh stored (estimate; use the Wh printed on the label if there is one).');
  const printed = bank({ cap: 37, basis: 'Wh as printed on the label.' }), worked = bank({ cap: 37, basis: C.mahBasis(10000) }), old = bank({ cap: 31, basis: '10,000 mAh × 3.7 V × 0.85 = 31 Wh (estimate; use the Wh printed on the label if there is one).' });
  assert.deepEqual([printed, worked, old].map(C.whStored), [37, 37, 37]);                     // the same pack stores the same, however it was logged
  assert.deepEqual([printed, worked, old].map(C.whGives), [31, 31, 31]);                     // and gives the same, to the whole watt-hour
  assert.equal(C.whStored(bank({ cap: 63, basis: 'about × 0.85 = 63 Wh' })), 74.1);          // an old figure with no mAh beside it is turned back
  assert.equal(C.whStored(bank({ cap: null })), null); assert.equal(C.whGives(bank({})), null); assert.equal(C.whStored(null), null);
  // a station's loss is counted on the device, at its socket: its watt-hours are not cut here
  assert.equal(C.whGives({ area: 'power', type: 'station', cap: 1000 }), 1000); assert.equal(C.whGives({ area: 'power', type: 'other', cap: 50 }), 50);
  assert.equal(C.totals([printed, old, { area: 'power', type: 'station', qty: 2, cap: 500 }]).power, 31 + 31 + 1000);
});

import * as PL from '../js/ladders.js';
test('home ladders and what treats water: five rungs of tests, and what tablets and a purifier stand on', () => {
  assert.deepEqual(PL.LADDERS.map(l => [l.id, l.max, l.rungs.map(r => r.tier).join('')]), [['station', 5, '12345'], ['stove', 3, '123'], ['lantern', 5, '12345'], ['treatment', 5, '12345'], ['toilet', 4, '1234'],
    ['extinguisher', 4, '234'], ['smoke', 5, '2345'], ['coalarm', 4, '234'], ['receiver', 5, '2345'], ['tarp', 4, '234'], ['bedding', 3, '23'], ['net', 4, '234'], ['fan', 4, '234'], ['trolley', 5, '2345'], ['drybag', 4, '234']]);
  // round four: every ladder names where it was read, every rung says its test, and a note is one plain sentence or none
  for (const l of PL.LADDERS) { assert.match(l.src[1], /^https:\/\//, l.id); assert.equal(l.rungs.every(r => r.name && r.test), true, l.id); assert.equal(typeof l.note, 'string', l.id); }
  assert.deepEqual(PL.LADDERS.filter(l => l.note).map(l => l.id), ['extinguisher', 'coalarm', 'net', 'fan']);
  assert.equal(/warrant|lifetime|premium|guarantee/i.test(JSON.stringify(PL.LADDERS.map(l => l.rungs))), false);      // a rung is a test, never a promise
  assert.equal(PL.rungOf('station', 'lfp').tier, 4); assert.equal(PL.rungOf('station', 'nothing'), null); assert.equal(PL.ladder('nothing'), null);
  assert.equal(PL.LADDERS.every(l => l.src && l.src[1].startsWith('https://') && l.rungs.every(r => r.name && r.test)), true);
  assert.deepEqual(WT.CHEMS.map(k => k[0]), ['clo2', 'chlorine', 'iodine']); assert.deepEqual(WT.PROOFS.map(k => k[0]), ['listed', 'lab', 'maker']);
  assert.equal(WT.chemOf({ kind: 'tablets', chem: 'clo2' }), 'clo2'); assert.equal(WT.chemOf({ kind: 'filter', chem: 'clo2' }), ''); assert.equal(WT.chemOf({ kind: 'tablets', chem: 'x' }), '');
  assert.equal(WT.proofOf({ kind: 'purifier', proof: 'maker' }), 'maker'); assert.equal(WT.proofOf({ kind: 'tablets', proof: 'maker' }), ''); assert.equal(WT.proofOf(null), '');
  // the chemical changes what a pack is said to cover, never what counts: any tablets count with a filter before them
  const safe = chem => WT.safeOf([{ area: 'water', type: 'treatment', kind: 'filter', qty: 1, cap: 100 }, { area: 'water', type: 'treatment', kind: 'tablets', chem, qty: 1, cap: 50 }]).litres;
  assert.deepEqual([safe('clo2'), safe('chlorine'), safe(undefined)], [50, 50, 50]);
});

test('To do dates: toilet bags, litter and soap need no date; sanitiser and medicine do', async () => {
  const TDm = await import('../js/todo.js');
  const it = o => ({ qty: 1, area: 'hygiene', type: 'toiletbag', bestBefore: '', ...o });
  const d = TDm.dates([it({}), it({ type: 'absorb' }), it({ type: 'soap' }), it({ type: 'nappies' }), it({ type: 'sanitiser' }), it({ area: 'medical', type: 'fever' })], S, '2026-12-03');
  assert.equal(d.undated, 2);
});

// ---------- 1.89.0: the rules from the audits ----------
test('a mains socket costs by the size of the load: a small device loses the most', () => {
  // the two figures of the test the rule was fitted to: a 34 W light got 49 to 70% of the label, a 380 W load 90%
  const share = w => w / (w / C.AC_EFF + C.IDLE_EST);
  near(share(34), 0.6, 0.01); near(share(380), 0.86, 0.01); assert.ok(share(12) < 0.4);
  const one = (d, more) => ({ ...S, posture: 'basic', devices: [{ keep: 'basic', ...d }], ...more });
  // a router: 12 W all day. On the wall plug the socket burns more than the router does; on USB or DC it burns nothing
  near(C.devicesWh(one({ kind: 'router', w: 12, h: 24 })), 12 * 24 / 0.9 + 19 * 24, 1e-9);
  near(C.devicesWh(one({ kind: 'router', w: 12, h: 24, usb: true })), 288, 1e-9);
  assert.equal(C.idleWh(one({ kind: 'router', w: 12, h: 24, usb: true })), 0);
  // the household's own idle figure takes the place of the estimate; 0 is a figure
  assert.equal(C.idleW({}), 19); assert.equal(C.idleW({ idleW: 8 }), 8); assert.equal(C.idleW({ idleW: 0 }), 0); assert.equal(C.idleW({ idleW: -3 }), 19); assert.equal(C.idleW({ idleW: '' }), 19);
  near(C.devicesWh(one({ w: 12, h: 24 }, { idleW: 8 })), 12 * 24 / 0.9 + 8 * 24, 1e-9);
  // the socket is on for each device in turn, and never more than a day; a device switched off at this posture does not hold it on
  const many = { ...S, posture: 'basic', devices: [{ w: 12, h: 24, keep: 'basic' }, { w: 58, h: 8, keep: 'basic' }, { w: 50, h: 4, keep: 'comfort' }, { w: 5, h: 10, usb: true, keep: 'bare' }] };
  assert.equal(C.socketHours(many), 24); assert.equal(C.socketHours(many, 'bare'), 0); assert.equal(C.socketHours({ ...many, devices: many.devices.slice(1) }), 8); assert.equal(C.socketHours(S), 0);
  // a figure given outright with no hours is taken as on all day
  assert.equal(C.socketHours(one({ wh: 1000 })), 24);
});

test('a station’s idle watts from one run-down, and the device that would save the most off the socket', () => {
  assert.equal(C.idleFrom(1000, 34, 17.6), 19);                                  // 1,000 Wh ran a 34 W light for 17.6 h: 57 W drawn, 38 of them the light
  assert.equal(C.idleFrom(1000, 380, 2.37), 0);                                  // a little under what the device alone needs: no idle to speak of
  assert.equal(C.idleFrom(1000, 380, 5), null);                                  // longer than the station could have run it: the figures are wrong
  assert.equal(C.idleFrom('', 34, 10), null); assert.equal(C.idleFrom(1000, 0, 10), null); assert.equal(C.idleFrom(1000, 34, 0), null);
  const s = { ...S, posture: 'basic', devices: [{ id: 'r', kind: 'router', w: 12, h: 24, keep: 'basic' }, { id: 'f', kind: 'fan', w: 58, h: 8, keep: 'basic' }, { id: 'l', kind: 'laptop', w: 50, h: 4, keep: 'basic' }] };
  const best = C.usbSaver(s, ['router', 'laptop', 'cpap']);
  assert.equal(best.d.id, 'r');                                                  // the router holds the socket on all day
  near(best.save, 288 / 0.9 - 288 + 19 * 12, 1e-9);                              // its own loss, and the 12 hours the socket no longer has to be on
  assert.equal(C.usbSaver(s, ['fan']).d.id, 'f');                                // only among the kinds named
  assert.equal(C.usbSaver({ ...s, devices: s.devices.map(d => ({ ...d, usb: true })) }, ['router', 'laptop']), null);
  assert.equal(C.usbSaver(S, ['router']), null);
});

test('chlorine goes off: tablets at the date on the pack, bleach a year from the day it was logged', () => {
  const tab = o => ({ area: 'water', type: 'treatment', kind: 'tablets', qty: 1, cap: 50, ...o }), D = '2026-12-04';
  assert.deepEqual(WT.tabsBy(tab({ bestBefore: '2027-06-01' })), { by: '2027-06-01', from: 'pack' });
  assert.deepEqual(WT.tabsBy(tab({})), { by: '', from: '' });                                         // tablets with no date: nothing is known, so nothing is assumed
  assert.deepEqual(WT.tabsBy(tab({ name: 'Plain bleach', createdAt: '2026-01-10T08:00:00.000Z' })), { by: '2027-01-10', from: 'bleach' });
  assert.deepEqual(WT.tabsBy(tab({ bleach: true, createdAt: '2025-11-30' })), { by: '2026-11-30', from: 'bleach' });
  assert.deepEqual(WT.tabsBy(tab({ bleach: true, createdAt: '2025-11-30', bestBefore: '2027-03-01' })), { by: '2027-03-01', from: 'pack' });      // a date given wins
  assert.deepEqual(WT.tabsBy({ area: 'water', type: 'treatment', kind: 'filter', bestBefore: '2020-01-01' }), { by: '', from: '' });
  assert.equal(WT.isBleach(tab({ name: 'Sodium hypochlorite 5%' })), true); assert.equal(WT.isBleach(tab({ name: 'Water tablets' })), false);
  assert.equal(WT.isBleach({ area: 'hygiene', type: 'bleach', name: 'Bleach' }), false);              // bleach kept for cleaning is not water treatment
  assert.equal(WT.tabsOff(tab({ bestBefore: '2026-12-03' }), D), true); assert.equal(WT.tabsOff(tab({ bestBefore: D }), D), false);
  assert.equal(WT.tabsOff(tab({}), D), false); assert.equal(WT.tabsOff(tab({ bestBefore: '2020-01-01' })), false);      // never without a day to read it against
  assert.equal(WT.tabsOff(tab({ bleach: true, createdAt: '2025-11-30' }), D), true);
  // what counts: chlorine past its date is left out, and says so
  const filter = { area: 'water', type: 'treatment', kind: 'filter', qty: 1, cap: 1000 }, old = tab({ bestBefore: '2026-01-01' });
  assert.deepEqual([WT.safeOf([old], D).gap, WT.safeOf([old], D).stale, WT.safeOf([old], D).has.tablets], ['stale', 1, false]);
  assert.deepEqual([WT.safeOf([filter, old], D).litres, WT.safeOf([filter, old], D).gap], [0, 'virus']);      // the filter is alone again
  assert.deepEqual([WT.safeOf([filter, old, tab({ bestBefore: '2028-01-01', cap: 30 })], D).litres, WT.safeOf([filter, old, tab({ bestBefore: '2028-01-01' })], D).stale], [30, 1]);
  assert.equal(WT.safeOf([filter, old]).litres, 50);                             // with no day given, nothing is judged
  // in a plan it never counts, even for a household that counts food past its date
  const UNSAFE = { place: 'home', tap: false, tapState: 'unsafe', grid: true, shops: true, days: 14 }, wash = { area: 'water', type: 'washing', qty: 10, cap: 20 };
  const plan = its => C.evaluate(UNSAFE, [wash, ...its], { ...S, countExpired: true, dogs: 0, cats: 0, situation: { answers: { boilOk: 'no' } } }, D).needs.find(n => n.id === 'water').info.stock.treat;
  assert.equal(plan([filter, tab({ bestBefore: '2028-01-01' })]), 50); assert.equal(plan([filter, old]), 0);
  assert.equal(C.totals([filter, old], D).treat, 0); assert.equal(C.totals([filter, old]).treat, 50);
});

test('reverse osmosis counts only when it runs with no mains and no tap pressure', () => {
  const ro = o => ({ area: 'water', type: 'treatment', kind: 'ro', qty: 1, cap: 400, ...o });
  assert.deepEqual([WT.safeOf([ro({})]).litres, WT.safeOf([ro({})]).gap, WT.safeOf([ro({})]).roTap, WT.safeOf([ro({})]).has.ro], [0, 'tap', true, false]);      // under the sink: it stops when the taps do
  assert.deepEqual([WT.safeOf([ro({ offgrid: true })]).litres, WT.safeOf([ro({ offgrid: true })]).gap, WT.safeOf([ro({ offgrid: true })]).has.ro], [400, '', true]);
  assert.equal(WT.safeOf([ro({ offgrid: true, cap: null })]).gap, 'litres');
  assert.equal(WT.treatKind(ro({})), 'ro');
});

test('long-life food in a warm room is due sooner: the day to rotate it moves, and the days of food do not', () => {
  const D = '2026-12-04', food = o => ({ area: 'food', name: 'Rice, sealed', qty: 4, kcal: 9000, createdAt: '2026-01-01T00:00:00.000Z', bestBefore: '2046-01-01', ...o });
  const kl = { ...S, climate: { id: 'own', hotC: 33, rh: 80, meanC: 29 } };
  assert.equal(C.longLife(food({}), D), true);
  assert.equal(C.longLife(food({ bestBefore: '2029-06-01' }), D), false);        // a tin with three years to run is ordinary stock
  assert.equal(C.longLife(food({ bestBefore: '' }), D), false); assert.equal(C.longLife({ ...food({}), area: 'medical' }, D), false);
  assert.equal(C.longLife(food({ createdAt: '', bestBefore: '2032-01-01' }), D), true);      // no day of logging: counted from today
  // the room: asked, never assumed. Cooled, or not said: the dates stand
  assert.deepEqual([C.foodRoom(kl).said, C.foodRoom(kl).warm, C.foodRoom(kl).factor], ['', false, 1]);
  assert.equal(C.foodRoom({ ...kl, foodCool: 'yes' }).warm, false);
  const warm = C.foodRoom({ ...kl, foodCool: 'no' });
  assert.equal(warm.warm, true); assert.equal(warm.tempC, 29); near(warm.factor, Math.pow(0.5, 5 / 6), 1e-12); near(warm.speed, 1.78, 0.01);
  near(C.foodRoom({ ...kl, foodCool: 'no', climate: { hotC: 34, rh: 80, meanC: 30 } }).factor, 0.5, 1e-12);      // every 6°C over 24 halves it
  assert.equal(C.foodRoom({ ...S, foodCool: 'no', climate: { hotC: 26, rh: 60, meanC: 20 } }).warm, false);      // not cooled, and cool enough
  assert.deepEqual([C.foodRoom({ ...S, climate: null, foodCool: 'no' }).tempC, C.foodRoom({ ...S, climate: null, foodCool: 'no' }).warm], [null, false]);      // no climate: no estimate
  // the day to rotate: the share of its shelf life that is left in that room, from the day it was logged
  assert.equal(C.rotateBy(food({}), { ...kl, foodCool: 'no' }, D), '2037-03-24');
  assert.equal(C.rotateBy(food({}), { ...kl, foodCool: 'yes' }, D), ''); assert.equal(C.rotateBy(food({}), kl, D), '');
  assert.equal(C.rotateBy(food({ bestBefore: '2029-06-01' }), { ...kl, foodCool: 'no' }, D), '');
  // the days of food are not cut: the food counts in full until its own date
  const HOME = { place: 'home', tap: false, grid: false, shops: false, days: 14 }, days = s => C.evaluate(HOME, [food({})], s, D).needs.find(n => n.id === 'food').lines.find(l => l.key === 'kcal').days;
  assert.equal(days({ ...kl, foodCool: 'no' }), days({ ...kl, foodCool: 'yes' })); assert.ok(days({ ...kl, foodCool: 'no' }) > 0);
  // the to-do list carries the earlier day, and says why
  const td = (s, it) => { const b = TD.dates([it], { ...s, eatFirstDays: 60, soonDays: 180 }, D); return [...b.over, ...b.d30, ...b.first, ...b.soon, ...b.later].map(e => [e.kind, e.date, !!e.heat]); };
  assert.deepEqual(td({ ...kl, foodCool: 'no' }, food({})), [['Rotate by', '2037-03-24', true]]);
  assert.deepEqual(td({ ...kl, foodCool: 'yes' }, food({})), [['Best before', '2046-01-01', false]]);
  // bleach with no date falls due a year after it was logged; tablets with no date stay undated
  assert.deepEqual(td(kl, { area: 'water', type: 'treatment', kind: 'tablets', bleach: true, qty: 1, cap: 100, createdAt: '2026-06-01' }), [['Replace by', '2027-06-01', false]]);
  assert.equal(TD.dates([{ area: 'water', type: 'treatment', kind: 'tablets', qty: 1, cap: 100 }], { ...kl, eatFirstDays: 60, soonDays: 180 }, D).undated, 1);
  assert.equal(TD.dates([{ area: 'water', type: 'treatment', kind: 'ro', offgrid: true, qty: 1, cap: 100 }], { ...kl, eatFirstDays: 60, soonDays: 180 }, D).undated, 0);      // a unit is gear: it has no date to go off
});
