// The four parts of a home's water, each with a ladder of five rungs. A rung is a test that can be checked, never a brand or a
// price. Some tests the app can check from its own figures (the days stored, what is logged, what could be filled). The rest
// only the household knows, so it says so by tapping the rung. A rung is held when what the app can check is true, and what only
// the household knows has been said.
// Each rung stands in a band (js/three.js): 'low' is makeshift, under the line; 'ess' is Essential, the line; 'longer', 'backup'
// and 'gear' are the three ways of the extra mile; 'grail' is the ultimate setup. The page reads the bands. The tier is the
// rung's place on its ladder, and the grade of the whole is still the lowest tier among the four.
//
// What the app passes in (ctx):
//   drinkL             litres of drinking water at home
//   d3, d7, d14        the ladder's own checks: drinking water for three days, a week, two weeks (or all the home holds)
//   second             three days of water kept at a second place that can be reached
//   fillSaid           what could be filled has been listed
//   fillL, fillDrink   litres that could be filled in all, and of those the litres fit to drink (clean and lidded)
//   D                  litres to drink in a day at home with the power off
//   boil               water can be boiled: a hob that works in a cut, or a stove with fuel
//   has                { filter, tablets, purifier, uv, ro }: what is logged to make water safe, and counts. Chlorine past its
//                      date is not in it, and neither is a reverse osmosis unit that needs the taps
//   stale              chlorine is logged, and all of it is past its date
//   ways               the ways to make water safe that count
//   sources            water near the home has been named
//   carryL, adults     litres of lidded containers to carry water in, and the adults who would carry them
//   canL               litres of water cans and jugs logged as gear: containers made for water
//   trolley, tarp      a trolley or cart, and a tarp or sheet, are logged as gear
//   rainM2             the size of the sheet that would catch rain, when the household has said it
//   chemStage          a purifier is logged whose card says it has a stage with its own claims for chemicals
//
export const LINE_DAYS = 14;      // days: the Essential line. A week stored, and lidded containers that fill the rest
const H = c => c.has || {};
const Lf = v => `${Math.max(0, Math.ceil(v - 1e-9)).toLocaleString('en-US')} L`;
/** The litres of containers still missing to carry the home from what it stores to two weeks. */
const fillGap = c => Math.max(0, LINE_DAYS * (c.D || 0) - (c.drinkL || 0) - (c.fillDrink || 0));
const fills = c => c.D > 0 && fillGap(c) < 1e-9;
const fillNeed = c => (c.D > 0 ? `lidded containers for ${Lf(fillGap(c))} more` : 'say who lives here');
const germs = c => (!!H(c).filter && !!H(c).tablets) || !!H(c).purifier || !!H(c).ro;
const carryNeed = c => 20 * Math.max(1, c.adults || 1);

// What a rung of gear or stock still takes, for its sheet: { need, have, miss, add: [what the button says, where it leads] }.
// The app works it out from what is logged; nobody is asked to say they own a thing.
const ADD = { water: ['Add drinking water', 'add-water'], fill: ['List containers to fill', 'hold'], tabs: ['Add water tablets', 'addgear:water:tablets'], filter: ['Add a water filter', 'addgear:water:filter'],
  purifier: ['Add a purifier', 'addgear:water:purifier'], can: ['Add a water container', 'addgear:water:jerry'], trolley: ['Add a trolley', 'addgear:tools:trolley'], tarp: ['Add a tarp', 'addgear:shelter:tarp'], place: ['Add a second place', 'places'] };
// Litres to one decimal, as the missions say them, so the same amount reads the same in every place.
const L1 = v => `${(Math.round(Math.max(0, v) * 10) / 10).toLocaleString('en-US')} L`;
// c.gaps[days], when the app passes it: the litres that length still asks for by the rank's own check, the day held back included.
const stock = days => c => { const have = c.drinkL || 0, g = c.gaps && c.gaps[days], miss = g > 0 ? g : days * (c.D || 0) - have, need = have + Math.max(0, miss);
  return { need: `${L1(need)} · ${days} days`, have: L1(have), miss: L1(miss), add: ADD.water, cta: `Add ${L1(miss)} of drinking water` }; };
const safeHave = c => ['filter', 'tablets', 'purifier', 'uv', 'ro'].filter(k => H(c)[k]).map(k => ({ filter: 'a filter', tablets: 'chlorine', purifier: 'a purifier', uv: 'a UV pen', ro: 'reverse osmosis' }[k])).join(', ') || 'nothing yet';
const fillBox = c => ({ need: `${Lf(LINE_DAYS * (c.D || 0))} · two weeks`, have: `${Lf(c.drinkL || 0)} stored + ${Lf(c.fillDrink || 0)} to fill`, miss: Lf(fillGap(c)), add: ADD.fill, cta: `List containers to fill: ${Lf(fillGap(c))} more` });

// A rung: { id, tier, band, name, test, auto(ctx) (what the app checks from what is logged), ask (a habit, a drill or a fact of the
// home that only the household knows: it says so with one tap, once the app's own check holds), either (knowledge: its word is
// enough), tick (what that tap says), need (what is missing, when auto fails), say (what to say, when its word is missing),
// gap(ctx) (for gear and stock: what is needed, what is logged, what is missing, and the button that adds it) }.
// Gear and stock are never ticked: they are read from what is logged.
export const PARTS = [
  { id: 'stored', name: 'Stored', what: 'Water kept at home, ready to drink', rungs: [
    { id: 's1', tier: 1, band: 'low', name: 'Some water at home', test: 'Any drinking water logged at home, short of three days', auto: c => c.drinkL > 0, need: 'log your water', gap: stock(3) },
    { id: 's2', tier: 2, band: 'ess', name: 'Three days, sealed and logged', test: 'Drinking water for three days of dry taps', auto: c => !!c.d3, need: 'three days of water', gap: stock(3) },
    { id: 's3', tier: 3, band: 'ess', name: 'A week that rotates', test: 'Drinking water for a week, and you drink from it and replace it, the oldest first', auto: c => !!c.d7, ask: true, tick: 'Tap if you rotate it', need: 'a week of water', say: 'say you rotate it', gap: stock(7) },
    { id: 's4', tier: 4, band: 'gear', name: 'Two weeks, in containers made for it', test: 'Two weeks of drinking water, or all the home can hold, and a water can or jug with a lid logged as gear', auto: c => !!c.d14 && c.canL > 0,
      need: c => (c.d14 ? 'a water can or jug, logged as gear' : 'two weeks, or all the home holds'), gap: c => (c.d14 ? { need: 'a can or jug with a lid', have: Lf(c.canL || 0), miss: 'one container', add: ADD.can } : stock(14)(c)) },
    { id: 's5', tier: 5, band: 'grail', name: 'A second place stocked', test: 'The home at two weeks or its ceiling, and three days of water kept at a second place you can reach', auto: c => !!c.d14 && !!c.second,
      need: c => (c.d14 ? 'water at a second place' : 'two weeks, or all the home holds'), gap: c => (c.d14 ? { need: 'three days at a second place', have: 'none there', miss: 'three days', add: ADD.place } : stock(14)(c)) },
  ] },
  { id: 'fill', name: 'Fill', what: 'What could be filled when a cut is coming', rungs: [
    { id: 'f1', tier: 1, band: 'low', name: 'Pots and pails', test: 'Whatever is in the kitchen, listed as what you would fill', auto: c => !!c.fillSaid && c.fillL > 0, need: 'say what you could fill', gap: fillBox },
    { id: 'f2', tier: 2, band: 'ess', name: 'Lidded containers for the rest of two weeks', test: 'Clean, lidded containers, kept empty, that hold the drinking water between what you store and two weeks. With two weeks stored, nothing more is asked', auto: fills, need: fillNeed, gap: fillBox },
    { id: 'f3', tier: 3, band: 'backup', name: 'Kept empty and ready', test: 'The same containers, kept empty, clean and together, so filling takes minutes', auto: fills, ask: true, tick: 'Tap if they are kept ready', need: fillNeed, say: 'say they are kept ready', gap: fillBox },
    { id: 'f4', tier: 4, band: 'longer', name: 'A tub liner or a drum', test: '100 L or more to fill, listed under what you could fill: a liner that makes the bath hold clean water, or a drum with a pump', auto: c => c.fillL >= 100, need: '100 L to fill',
      gap: c => ({ need: '100 L to fill', have: Lf(c.fillL || 0), miss: Lf(100 - (c.fillL || 0)), add: ADD.fill }) },
    { id: 'f5', tier: 5, band: 'grail', name: 'A plumbed reserve tank', test: 'A tank on the supply that fills itself and holds water when the mains stop. For landed homes', ask: true, tick: 'Tap if your home has one', say: 'say your home has one' },
  ] },
  { id: 'safe', name: 'Make safe', what: 'What makes found water safe to drink', rungs: [
    { id: 'm1', tier: 1, band: 'low', name: 'A pot and a stove', test: 'Water at a rolling boil for a minute. It works for as long as there is fuel', auto: c => !!c.boil, need: 'a way to boil water' },
    { id: 'm2', tier: 2, band: 'ess', name: 'Chlorine in date, a UV pen or a purifier', test: 'Plain bleach and a dropper, or tablets, in date and logged with the litres they treat. Bleach counts for a year. A UV pen stands here too, and so does a purifier', auto: c => !!H(c).tablets || !!H(c).uv || !!H(c).purifier || !!H(c).ro,
      need: c => (c.stale ? 'chlorine in date: yours is past it' : 'water tablets'), gap: c => ({ need: 'chlorine in date', have: c.stale ? 'past its date' : safeHave(c), miss: 'tablets or bleach', add: ADD.tabs }) },
    { id: 'm3', tier: 3, band: 'ess', name: 'Every kind of germ, two ways', test: 'A filter and tablets together, or a purifier alone, cover bacteria, viruses and parasites; and the house has two ways to make water safe', auto: c => germs(c) && c.ways >= 2,
      need: c => (germs(c) ? 'a second way to make water safe' : !H(c).filter ? 'a water filter' : c.stale ? 'chlorine in date: yours is past it' : 'water tablets'),
      gap: c => ({ need: 'a filter with chlorine, and a second way', have: safeHave(c), miss: germs(c) ? 'a second way' : !H(c).filter ? 'a filter' : 'chlorine in date', add: germs(c) ? ['See the ways', 'ways:treat'] : !H(c).filter ? ADD.filter : ADD.tabs }) },
    { id: 'm4', tier: 4, band: 'gear', name: 'A purifier, proven', test: 'One piece tested for all three kinds of germ: NSF P231 or P248, the EPA guide standard, or 2 stars or more from the WHO', auto: c => !!H(c).purifier, need: 'a purifier tested for viruses too',
      gap: c => ({ need: 'a purifier tested for viruses too', have: safeHave(c), miss: 'a purifier', add: ADD.purifier }) },
    { id: 'm5', tier: 5, band: 'grail', name: 'A stage for chemicals', test: 'A purifier with a stage that has its own claims for chemicals (NSF/ANSI 53 or 58), said on its card, or a reverse osmosis unit that runs by hand or on its own battery', auto: c => !!c.chemStage || !!H(c).ro,
      need: 'a purifier with a chemical stage, or reverse osmosis that needs no mains', gap: c => ({ need: 'a stage for chemicals', have: safeHave(c), miss: H(c).purifier ? 'say it on the purifier’s card' : 'a purifier with that stage', add: ADD.purifier }) },
  ] },
  { id: 'fetch', name: 'Fetch', what: 'Water brought in from outside', rungs: [
    { id: 'g1', tier: 1, band: 'low', name: 'Knowing where to go', test: 'You know where water was handed out last time, or where the nearest source is', auto: c => !!c.sources, either: true, tick: 'Tap if you know where', need: 'find water near you' },
    { id: 'g2', tier: 2, band: 'ess', name: 'Two 10 L containers for each adult', test: '20 L of lidded containers to carry water in, for each adult, logged as gear', auto: c => c.adults > 0 && c.carryL >= carryNeed(c) - 1e-9, need: c => `lidded containers for ${Lf(carryNeed(c) - (c.carryL || 0))} more`,
      gap: c => ({ need: `${Lf(carryNeed(c))} · 20 L each adult`, have: Lf(c.carryL || 0), miss: Lf(carryNeed(c) - (c.carryL || 0)), add: ADD.can, cta: `Add water containers: ${Lf(carryNeed(c) - (c.carryL || 0))} more` }) },
    { id: 'g3', tier: 3, band: 'backup', name: 'A trolley, and the stairs tried', test: 'A trolley or cart logged as gear, and the stairs tried once with a full load', auto: c => !!c.trolley, ask: true, tick: 'Tap once you have tried the stairs', need: 'a trolley or cart', say: 'try the stairs once with a full load',
      gap: c => ({ need: 'a trolley or cart', have: 'none logged', miss: 'a trolley', add: ADD.trolley }) },
    { id: 'g4', tier: 4, band: 'longer', name: 'A rain kit', test: 'A clean sheet or tarp logged as gear, with its size said, and a container to catch into', auto: c => !!c.tarp && c.rainM2 > 0, need: c => (c.tarp ? 'say how big your sheet is' : 'a tarp or sheet to catch rain'),
      gap: c => ({ need: 'a tarp, and its size', have: c.tarp ? 'a tarp' : 'none logged', miss: c.tarp ? 'its size' : 'a tarp', add: c.tarp ? ['Say its size', 'situation:water'] : ADD.tarp }) },
    { id: 'g5', tier: 5, band: 'grail', name: 'A second place with its own source', test: 'A place you can reach that has a well, a stream or a large tank', ask: true, tick: 'Tap if you have such a place', say: 'a second place with water' },
  ] },
];
export const part = id => PARTS.find(p => p.id === id) || null;

/** Whether a rung is held. said: the rung ids the household has claimed. Also says why not: { ok, auto (null when the app checks nothing), said, miss }. */
export function rungState(r, ctx, said) {
  const s = !!(said || {})[r.id], a = r.auto ? !!r.auto(ctx || {}) : null;
  const ok = r.either ? a === true || s : (a === null || a) && (!r.ask || s);
  const need = typeof r.need === 'function' ? r.need(ctx || {}) : r.need;
  // What is missing, in a few words: what the app would have to see first, then what the household would have to say.
  const miss = ok ? '' : a === false && !r.either ? need : r.either ? need : r.say || need || '';
  return { ok, auto: a, said: s, miss, can: !ok && !!(r.either || (r.ask && a !== false)), habit: !!(r.ask || r.either), box: !ok && r.gap && a === false ? r.gap(ctx || {}) : null };      // can: a tap on the rung would hold it
}

/** One part read: { id, name, tier, rungs: [{ ...rung, ok, auto, said, miss, can }], next: the first rung above the tier that is not held }. */
export function readPart(id, ctx, said) {
  const P = part(id);
  if (!P) return null;
  const rungs = P.rungs.map(r => ({ ...r, ...rungState(r, ctx, said) })), tier = rungs.reduce((t, r) => (r.ok ? Math.max(t, r.tier) : t), 0);
  return { id: P.id, name: P.name, what: P.what, tier, rungs, next: rungs.find(r => r.tier > tier && !r.ok) || null };
}

/** All four parts, and the grade of the whole: the lowest tier among them. */
export function read(ctx, said) {
  const parts = PARTS.map(p => readPart(p.id, ctx, said)), grade = Math.min(...parts.map(p => p.tier));
  return { parts, grade, weak: parts.filter(p => p.tier === grade).map(p => p.id) };
}
