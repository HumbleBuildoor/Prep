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
//
// A rung: { id, tier, band, name, test, auto(ctx) (what the app checks; absent when it can check nothing), ask (the household must
// say it too), either (the household's word is enough when the app cannot see it), need (what is missing, when auto fails),
// say (what to say, when its word is missing) }.

export const LINE_DAYS = 14;      // days: the Essential line. A week stored, and lidded containers that fill the rest
const H = c => c.has || {};
/** The litres of containers still missing to carry the home from what it stores to two weeks. */
const fillGap = c => Math.max(0, LINE_DAYS * (c.D || 0) - (c.drinkL || 0) - (c.fillDrink || 0));
const fills = c => c.D > 0 && fillGap(c) < 1e-9;
const fillNeed = c => (c.D > 0 ? `lidded containers for ${Math.ceil(fillGap(c) - 1e-9).toLocaleString('en-US')} L more` : 'say who lives here');
const germs = c => (!!H(c).filter && !!H(c).tablets) || !!H(c).purifier || !!H(c).ro;

export const PARTS = [
  { id: 'stored', name: 'Stored', what: 'Water kept at home, ready to drink', rungs: [
    { id: 's1', tier: 1, band: 'low', name: 'Some water at home', test: 'Any drinking water logged at home, short of three days', auto: c => c.drinkL > 0, need: 'log your water' },
    { id: 's2', tier: 2, band: 'ess', name: 'Three days, sealed and logged', test: 'Drinking water for three days of dry taps', auto: c => !!c.d3, need: 'three days of water' },
    { id: 's3', tier: 3, band: 'ess', name: 'A week that rotates', test: 'Drinking water for a week, and you drink from it and replace it, the oldest first', auto: c => !!c.d7, ask: true, need: 'a week of water', say: 'say you rotate it' },
    { id: 's4', tier: 4, band: 'gear', name: 'Two weeks, in containers made for it', test: 'Two weeks of drinking water, or all the home can hold, in stackable food-grade containers with a tap', auto: c => !!c.d14, ask: true, need: 'two weeks, or all the home holds', say: 'say what it is kept in' },
    { id: 's5', tier: 5, band: 'grail', name: 'A second place stocked', test: 'The home at two weeks or its ceiling, and three days of water kept at a second place you can reach', auto: c => !!c.d14 && !!c.second, need: 'water at a second place' },
  ] },
  { id: 'fill', name: 'Fill', what: 'What could be filled when a cut is coming', rungs: [
    { id: 'f1', tier: 1, band: 'low', name: 'Pots and pails', test: 'Whatever is in the kitchen, listed as what you would fill', auto: c => !!c.fillSaid && c.fillL > 0, need: 'say what you could fill' },
    { id: 'f2', tier: 2, band: 'ess', name: 'Lidded containers for the rest of two weeks', test: 'Clean, lidded containers, kept empty, that hold the drinking water between what you store and two weeks. With two weeks stored, nothing more is asked', auto: fills, need: fillNeed },
    { id: 'f3', tier: 3, band: 'backup', name: 'Fold-flat, kept empty for this', test: 'The same containers, of a kind that folds flat and is kept empty for the purpose, so filling takes minutes', auto: fills, ask: true, need: fillNeed, say: 'say they are kept empty' },
    { id: 'f4', tier: 4, band: 'longer', name: 'A tub liner or a drum', test: '100 L or more to fill, in a liner that makes the bath hold clean water, or a drum with a pump', auto: c => c.fillL >= 100, ask: true, need: '100 L to fill', say: 'say it is a liner or a drum' },
    { id: 'f5', tier: 5, band: 'grail', name: 'A plumbed reserve tank', test: 'A tank on the supply that fills itself and holds water when the mains stop. For landed homes', ask: true, say: 'say you have one' },
  ] },
  { id: 'safe', name: 'Make safe', what: 'What makes found water safe to drink', rungs: [
    { id: 'm1', tier: 1, band: 'low', name: 'A pot and a stove', test: 'Water at a rolling boil for a minute. It works for as long as there is fuel', auto: c => !!c.boil, need: 'a way to boil water' },
    { id: 'm2', tier: 2, band: 'ess', name: 'Chlorine in date, a UV pen or a purifier', test: 'Plain bleach and a dropper, or tablets, in date and logged with the litres they treat. Bleach counts for a year. A UV pen stands here too, and so does a purifier', auto: c => !!H(c).tablets || !!H(c).uv || !!H(c).purifier || !!H(c).ro,
      need: c => (c.stale ? 'chlorine in date: yours is past it' : 'water tablets') },
    { id: 'm3', tier: 3, band: 'ess', name: 'Every kind of germ, two ways', test: 'A filter and tablets together, or a purifier alone, cover bacteria, viruses and parasites; and the house has two ways to make water safe', auto: c => germs(c) && c.ways >= 2,
      need: c => (germs(c) ? 'a second way to make water safe' : !H(c).filter ? 'a water filter' : c.stale ? 'chlorine in date: yours is past it' : 'water tablets') },
    { id: 'm4', tier: 4, band: 'gear', name: 'A purifier, proven', test: 'One piece tested for all three kinds of germ: NSF P231 or P248, the EPA guide standard, or 2 stars or more from the WHO', auto: c => !!H(c).purifier, need: 'a purifier tested for viruses too' },
    { id: 'm5', tier: 5, band: 'grail', name: 'A stage for chemicals', test: 'A purifier with a stage that has its own claims for chemicals (NSF/ANSI 53 or 58), or a reverse osmosis unit that runs by hand or on its own battery; and spare elements for it', auto: c => !!H(c).purifier || !!H(c).ro, ask: true, need: 'a purifier with a chemical stage, or reverse osmosis that needs no mains', say: 'say you have the stage and spares' },
  ] },
  { id: 'fetch', name: 'Fetch', what: 'Water brought in from outside', rungs: [
    { id: 'g1', tier: 1, band: 'low', name: 'Knowing where to go', test: 'You know where water was handed out last time, or where the nearest source is', auto: c => !!c.sources, either: true, need: 'find water near you' },
    { id: 'g2', tier: 2, band: 'ess', name: 'Two 10 L containers for each adult', test: '20 L of lidded containers to carry water in, for each adult', auto: c => c.adults > 0 && c.carryL >= 20 * c.adults - 1e-9, either: true, need: 'two 10 L containers for each adult' },
    { id: 'g3', tier: 3, band: 'backup', name: 'A trolley, and the stairs tried', test: 'A trolley or cart, and the stairs tried once with a full load', ask: true, say: 'a trolley, and try the stairs' },
    { id: 'g4', tier: 4, band: 'longer', name: 'A rain kit', test: 'A clean sheet, a first-flush cut-off and a tank to catch rain in', ask: true, say: 'a rain kit' },
    { id: 'g5', tier: 5, band: 'grail', name: 'A second place with its own source', test: 'A place you can reach that has a well, a stream or a large tank', ask: true, say: 'a second place with water' },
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
  return { ok, auto: a, said: s, miss, can: !ok && (r.either || (r.ask && a !== false)) };      // can: a tap on the rung would hold it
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
