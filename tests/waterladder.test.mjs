import test from 'node:test';
import assert from 'node:assert/strict';
import * as WL from '../js/waterladder.js';

const none = { drinkL: 0, d3: false, d7: false, d14: false, second: false, fillSaid: false, fillL: 0, fillDrink: 0, D: 8, boil: false, has: {}, ways: 0, sources: false, carryL: 0, canL: 0, adults: 2, trolley: false, tarp: false, rainM2: 0, chemStage: false };
const tiers = (ctx, said) => Object.fromEntries(WL.read(ctx, said).parts.map(p => [p.id, p.tier]));

test('four parts, five rungs each, and every rung a test', () => {
  assert.deepEqual(WL.PARTS.map(p => p.id), ['stored', 'fill', 'safe', 'fetch']);
  for (const p of WL.PARTS) { assert.deepEqual(p.rungs.map(r => r.tier), [1, 2, 3, 4, 5]); for (const r of p.rungs) assert.ok(r.name && r.test && !/\.$/.test(r.test) && (r.auto || r.ask), r.id); }
  assert.equal(new Set(WL.PARTS.flatMap(p => p.rungs.map(r => r.id))).size, 20);
  // Every rung says which band it stands in: the first is makeshift, under the line.
  for (const p of WL.PARTS) assert.deepEqual([p.rungs[0].band, p.rungs[1].band, p.rungs[4].band], ['low', 'ess', 'grail'], p.id);
});

test('a home with nothing holds no tier, and the first step of each part is said', () => {
  const r = WL.read(none, {});
  assert.deepEqual(tiers(none, {}), { stored: 0, fill: 0, safe: 0, fetch: 0 }); assert.equal(r.grade, 0); assert.deepEqual(r.weak, ['stored', 'fill', 'safe', 'fetch']);
  assert.deepEqual(r.parts.map(p => p.next.miss), ['log your water', 'say what you could fill', 'a way to boil water', 'find water near you']);
});

test('stored: the days and the containers are the app\'s to check; only the habit of rotating is the household\'s to say', () => {
  assert.equal(tiers({ ...none, drinkL: 6 }, {}).stored, 1);
  assert.equal(tiers({ ...none, drinkL: 30, d3: true }, {}).stored, 2);
  const week = { ...none, drinkL: 70, d3: true, d7: true };
  assert.equal(tiers(week, {}).stored, 2);                                  // a week is there, but nobody has said it rotates
  assert.equal(WL.readPart('stored', week, {}).next.miss, 'say you rotate it');
  assert.equal(tiers(week, { s3: 1 }).stored, 3);
  assert.equal(tiers({ ...none, drinkL: 30, d3: true }, { s3: 1 }).stored, 2);   // saying so is not enough without the week
  assert.equal(WL.readPart('stored', { ...none, drinkL: 30, d3: true }, { s3: 1 }).next.miss, 'a week of water');
  const two = { ...week, d14: true };
  assert.equal(tiers(two, { s3: 1, s4: 1 }).stored, 3);                     // a word does not stand in for a container: gear is read from what is logged
  assert.equal(WL.readPart('stored', two, { s3: 1 }).next.miss, 'a water can or jug, logged as gear');
  assert.equal(tiers({ ...two, canL: 20 }, { s3: 1 }).stored, 4); assert.equal(tiers({ ...two, canL: 20 }, {}).stored, 4);
  assert.equal(tiers({ ...two, second: true }, {}).stored, 5);              // a second place stocked needs no word: the app sees it
});

test('fill: lidded containers that carry the home from what it stores to two weeks are the line, and the rest is said', () => {
  const week = 7 * 8, two = 14 * 8;                                         // D is 8 L a day
  assert.equal(WL.LINE_DAYS, 14);
  assert.equal(tiers({ ...none, fillSaid: true, fillL: 10, fillDrink: 5 }, {}).fill, 1);
  assert.equal(tiers({ ...none, drinkL: week, fillSaid: true, fillL: 60, fillDrink: week }, {}).fill, 2);      // a week stored, and a week to fill
  assert.equal(tiers({ ...none, drinkL: week, fillSaid: true, fillL: 60, fillDrink: week - 1 }, {}).fill, 1);
  assert.equal(WL.readPart('fill', { ...none, drinkL: week, fillSaid: true, fillL: 60, fillDrink: 40 }, {}).next.miss, 'lidded containers for 16 L more');
  assert.equal(WL.readPart('fill', { ...none, fillSaid: true, fillL: 10, fillDrink: 0 }, {}).next.miss, 'lidded containers for 112 L more');
  assert.equal(tiers({ ...none, drinkL: two }, {}).fill, 2);                // two weeks already stored: nothing more is asked
  assert.equal(tiers({ ...none, drinkL: 30, fillSaid: true, fillL: 90, fillDrink: two - 30 }, { f3: 1 }).fill, 3);
  assert.equal(tiers({ ...none, fillSaid: true, fillL: 150, fillDrink: two }, {}).fill, 4);      // 100 L listed is seen: nothing to say
  assert.equal(tiers({ ...none, drinkL: week, fillSaid: true, fillL: 60, fillDrink: week }, { f4: 1 }).fill, 2);      // a drum is 100 L or more, and a word does not make it so
  assert.equal(tiers(none, { f5: 1 }).fill, 5);                             // a plumbed tank stands on its own
  assert.equal(WL.readPart('fill', { ...none, D: 0, drinkL: 500 }, {}).rungs[1].ok, false);      // nobody counted: nothing can be said
  // no rung is held by what the home "can hold": the line is a figure
  assert.ok(!/all (it|the home) (holds|can hold)/.test(WL.part('fill').rungs.map(r => r.name + r.test).join(' ')));
});

test('make safe: boiling, chlorine, then both with a filter, then a proven purifier', () => {
  assert.equal(tiers({ ...none, boil: true }, {}).safe, 1);
  assert.equal(tiers({ ...none, has: { tablets: true } }, {}).safe, 2);
  assert.equal(tiers({ ...none, has: { filter: true } }, {}).safe, 0);                       // a filter alone holds no tier: it misses viruses
  assert.equal(tiers({ ...none, boil: true, has: { filter: true, tablets: true }, ways: 2 }, {}).safe, 3);
  assert.equal(tiers({ ...none, has: { filter: true, tablets: true }, ways: 1 }, {}).safe, 2);
  assert.equal(WL.readPart('safe', { ...none, has: { filter: true, tablets: true }, ways: 1 }, {}).next.miss, 'a second way to make water safe');
  assert.equal(WL.readPart('safe', { ...none, has: { tablets: true }, ways: 0 }, {}).next.miss, 'a water filter');
  assert.equal(tiers({ ...none, has: { purifier: true }, ways: 1 }, {}).safe, 4);
  assert.equal(tiers({ ...none, has: { purifier: true }, ways: 1 }, { m5: 1 }).safe, 4);      // the stage for chemicals is said on the purifier's own card, not on the rung
  assert.equal(tiers({ ...none, has: { purifier: true }, chemStage: true, ways: 1 }, {}).safe, 5);
  assert.equal(tiers(none, { m5: 1 }).safe, 0);
});

test('fetch: containers, a trolley and a tarp are read from the gear logged; knowing where, and the stairs tried, are said', () => {
  assert.equal(tiers({ ...none, sources: true }, {}).fetch, 1); assert.equal(tiers(none, { g1: 1 }).fetch, 1);      // knowledge: a word is enough
  assert.equal(tiers({ ...none, carryL: 40 }, {}).fetch, 2); assert.equal(tiers({ ...none, carryL: 39 }, {}).fetch, 0); assert.equal(tiers(none, { g2: 1 }).fetch, 0);      // containers are gear: never ticked
  assert.equal(tiers(none, { g3: 1 }).fetch, 0); assert.equal(tiers({ ...none, trolley: true }, {}).fetch, 0); assert.equal(tiers({ ...none, trolley: true }, { g3: 1 }).fetch, 3);      // the trolley is logged, the stairs are tried
  assert.equal(tiers({ ...none, tarp: true }, { g4: 1 }).fetch, 0); assert.equal(tiers({ ...none, tarp: true, rainM2: 6 }, {}).fetch, 4);
  assert.equal(WL.readPart('fetch', { ...none, tarp: true }, {}).rungs[3].miss, 'say how big your sheet is');
  assert.equal(tiers(none, { g5: 1 }).fetch, 5);
  const s = WL.rungState(WL.part('fetch').rungs[1], none, {});
  assert.deepEqual([s.ok, s.auto, s.said, s.miss, s.can, s.habit], [false, false, false, 'lidded containers for 40 L more', false, false]);
  // what the sheet shows for it: needed for this household, logged, missing, and the button that adds it
  assert.deepEqual(s.box, { need: '40 L · 20 L each adult', have: '0 L', miss: '40 L', add: ['Add a water container', 'addgear:water:jerry'], cta: 'Add water containers: 40 L more' });
  assert.deepEqual(WL.rungState(WL.part('fetch').rungs[1], { ...none, adults: 3, carryL: 25 }, {}).box.miss, '35 L');
  assert.equal(WL.rungState(WL.part('fetch').rungs[1], { ...none, carryL: 40 }, {}).box, null);      // held: nothing to show
  assert.deepEqual(WL.rungState(WL.part('stored').rungs[1], { ...none, drinkL: 10 }, {}).box, { need: '24 L · 3 days', have: '10 L', miss: '14 L', add: ['Add drinking water', 'add-water'], cta: 'Add 14 L of drinking water' });
  assert.equal(WL.rungState(WL.part('stored').rungs[2], { ...none, d7: true }, {}).box, null);      // the week is there: what is left is a habit, and a habit has no gap to buy
  // only habits, knowledge, drills and facts of the home can be ticked, and each says what the tap means
  const ticks = WL.PARTS.flatMap(p => p.rungs.filter(r => r.ask || r.either).map(r => r.id));
  assert.deepEqual(ticks, ['s3', 'f3', 'f5', 'g1', 'g3', 'g5']);
  for (const p of WL.PARTS) for (const r of p.rungs) { if (r.ask || r.either) assert.ok(r.tick && /^Tap /.test(r.tick), r.id); else assert.ok(r.auto && (r.gap || r.id === 'm1'), r.id); }
  assert.equal(WL.rungState(WL.part('stored').rungs[2], none, {}).can, false);              // the week must be there before it can be claimed
  assert.equal(WL.rungState(WL.part('stored').rungs[2], { ...none, d7: true }, {}).can, true);
});

test('the grade of the whole is its weakest part', () => {
  const ctx = { ...none, drinkL: 70, d3: true, d7: true, fillSaid: true, fillL: 50, fillDrink: 42, boil: true, has: { purifier: true }, ways: 2, sources: true };      // no containers to carry in
  const r = WL.read(ctx, { s3: 1 });
  assert.deepEqual(tiers(ctx, { s3: 1 }), { stored: 3, fill: 2, safe: 4, fetch: 1 }); assert.equal(r.grade, 1); assert.deepEqual(r.weak, ['fetch']);
  assert.equal(WL.read(ctx, { s3: 1, g2: 1 }).grade, 1); assert.equal(WL.read({ ...ctx, carryL: 40 }, { s3: 1 }).grade, 2);      // containers are logged, not said
  assert.equal(WL.readPart('nope', ctx, {}), null);
});

test('a proven purifier holds the make-safe line with a second way, as a filter and tablets do', () => {
  const part = (has, ways) => WL.readPart('safe', { boil: true, has, ways }, {});
  assert.deepEqual(part({ purifier: true }, 2).rungs.map(r => r.ok), [true, true, true, true, false]);
  assert.equal(part({ purifier: true }, 1).rungs[2].miss, 'a second way to make water safe');
  assert.deepEqual(part({ filter: true, tablets: true }, 2).rungs.map(r => r.ok), [true, true, true, false, false]);
  assert.deepEqual(part({ tablets: true }, 2).rungs.map(r => r.ok), [true, true, false, false, false]);
});

test('make safe: chlorine past its date holds nothing, and reverse osmosis with no mains stands with a purifier', () => {
  const part = (o, said) => WL.readPart('safe', { ...none, boil: true, ...o }, said || {});
  // all the chlorine is past its date: the app says so, and the rung waits
  const stale = part({ has: {}, stale: true, ways: 1 });
  assert.equal(stale.tier, 1); assert.equal(stale.next.miss, 'chlorine in date: yours is past it');
  assert.equal(part({ has: { filter: true }, stale: true, ways: 1 }).rungs[2].miss, 'chlorine in date: yours is past it');
  assert.equal(part({ has: {}, ways: 1 }).next.miss, 'water tablets');
  // a unit that runs by hand or on its own battery covers every kind of germ, and is a stage for chemicals
  assert.deepEqual(part({ has: { ro: true }, ways: 2 }).rungs.map(r => r.ok), [true, true, true, false, true]);
  assert.deepEqual(part({ has: { ro: true }, ways: 2 }).rungs.map(r => [r.ok, r.habit])[4], [true, false]);      // the unit is logged: nothing to say
  assert.equal(part({ has: { ro: true }, ways: 1 }).rungs[2].miss, 'a second way to make water safe');
  assert.equal(part({ has: { filter: true, tablets: true }, ways: 2 }, { m5: 1 }).rungs[4].ok, false);      // no purifier and no such unit: the word alone does not hold the Grail
});

test('stored: the litres asked for are the rank\'s own, when the app passes them, to one decimal', () => {
  const base = { D: 8.3, drinkL: 12, has: {}, ways: 0 }, box = c => WL.readPart('stored', c, {}).rungs.find(r => r.id === 's2').box;
  assert.deepEqual(box({ ...base, gaps: { 3: 18.9 } }), { need: '30.9 L · 3 days', have: '12 L', miss: '18.9 L', add: ['Add drinking water', 'add-water'], cta: 'Add 18.9 L of drinking water' });
  assert.equal(box(base).miss, '12.9 L');                       // with no figure passed: the days at a day's litres, less what is logged
  assert.equal(box({ ...base, gaps: { 3: null } }).miss, '12.9 L');
});
