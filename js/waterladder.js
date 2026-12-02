// The four parts of a home's water, each with a ladder of five tiers: the same tiers as a loadout (Improvised, Basic, Rated, Pro,
// Grail), and the same rule. A tier is a test that can be checked, never a brand or a price. Some tests the app can check from
// its own figures (the days stored, what is logged, what could be filled). The rest only the household knows, so it says so by
// tapping the rung. A rung is held when what the app can check is true, and what only the household knows has been said.
// The grade of the whole is the lowest tier among the four, as with a loadout's set: water is as good as its weakest part.
//
// What the app passes in (ctx):
//   drinkL             litres of drinking water at home
//   d3, d7, d14        the ladder's own checks: drinking water for three days, a week, two weeks (or all the home holds)
//   second             three days of water kept at a second place that can be reached
//   fillSaid           what could be filled has been listed
//   fillL, fillDrink   litres that could be filled in all, and of those the litres fit to drink
//   D                  litres to drink in a day at home with the power off
//   boil               water can be boiled: a hob that works in a cut, or a stove with fuel
//   has                { filter, tablets, purifier, uv }: what is logged to make water safe
//   ways               the ways to make water safe that count
//   sources            water near the home has been named
//   carryL, adults     litres of lidded containers to carry water in, and the adults who would carry them
//
// A rung: { id, tier, name, test, auto(ctx) (what the app checks; absent when it can check nothing), ask (the household must
// say it too), either (the household's word is enough when the app cannot see it), need (what is missing, when auto fails),
// say (what to say, when its word is missing) }.

export const TIERS = ['', 'Improvised', 'Basic', 'Rated', 'Pro', 'Grail'];
const GAP_H = 55;      // hours: the dry half of a cycle of two days on and two days off

export const PARTS = [
  { id: 'stored', name: 'Stored', what: 'Water kept at home, ready to drink', rungs: [
    { id: 's1', tier: 1, name: 'Some water at home', test: 'Any drinking water logged at home, short of three days', auto: c => c.drinkL > 0, need: 'log your water' },
    { id: 's2', tier: 2, name: 'Three days, sealed and logged', test: 'Drinking water for three days of dry taps', auto: c => !!c.d3, need: 'three days of water' },
    { id: 's3', tier: 3, name: 'A week that rotates', test: 'Drinking water for a week, and you drink from it and replace it, the oldest first', auto: c => !!c.d7, ask: true, need: 'a week of water', say: 'say you rotate it' },
    { id: 's4', tier: 4, name: 'Two weeks, in containers made for it', test: 'Two weeks of drinking water, or all the home can hold, in stackable food-grade containers with a tap', auto: c => !!c.d14, ask: true, need: 'two weeks, or all the home holds', say: 'say what it is kept in' },
    { id: 's5', tier: 5, name: 'A second place stocked', test: 'The home at two weeks or its ceiling, and three days of water kept at a second place you can reach', auto: c => !!c.d14 && !!c.second, need: 'water at a second place' },
  ] },
  { id: 'fill', name: 'Fill', what: 'What could be filled when a cut is coming', rungs: [
    { id: 'f1', tier: 1, name: 'Pots and pails', test: 'Whatever is in the kitchen, listed as what you would fill', auto: c => !!c.fillSaid && c.fillL > 0, need: 'say what you could fill' },
    { id: 'f2', tier: 2, name: 'Lidded containers for a 55-hour gap', test: 'Clean, lidded containers that hold drinking water for 55 hours: the dry half of two days on, two days off', auto: c => c.D > 0 && c.fillDrink >= c.D * GAP_H / 24 - 1e-9, need: 'containers for 55 hours of drinking' },
    { id: 'f3', tier: 3, name: 'Fold-flat, kept empty for this', test: 'Containers for the 55-hour gap that fold flat and are kept empty for the purpose, so filling takes minutes', auto: c => c.D > 0 && c.fillDrink >= c.D * GAP_H / 24 - 1e-9, ask: true, need: 'containers for 55 hours of drinking', say: 'say they are kept empty' },
    { id: 'f4', tier: 4, name: 'A tub liner or a drum', test: '100 L or more to fill, in a liner that makes the bath hold clean water, or a drum with a pump', auto: c => c.fillL >= 100, ask: true, need: '100 L to fill', say: 'say it is a liner or a drum' },
    { id: 'f5', tier: 5, name: 'A plumbed reserve tank', test: 'A tank on the supply that fills itself and holds water when the mains stop. For landed homes', ask: true, say: 'say you have one' },
  ] },
  { id: 'safe', name: 'Make safe', what: 'What makes found water safe to drink', rungs: [
    { id: 'm1', tier: 1, name: 'A pot and a stove', test: 'Water at a rolling boil for a minute. It works for as long as there is fuel', auto: c => !!c.boil, need: 'a way to boil water' },
    { id: 'm2', tier: 2, name: 'Chlorine added', test: 'Plain bleach and a dropper, or tablets, logged with the litres they treat. A UV pen stands here too', auto: c => !!(c.has || {}).tablets || !!(c.has || {}).uv, need: 'water tablets' },
    { id: 'm3', tier: 3, name: 'A filter, then chlorine', test: 'A filter and tablets together cover bacteria, viruses and parasites, and the house has two ways to make water safe', auto: c => !!(c.has || {}).filter && !!(c.has || {}).tablets && c.ways >= 2, need: c => (!(c.has || {}).filter ? 'a water filter' : !(c.has || {}).tablets ? 'water tablets' : 'a second way to make water safe') },
    { id: 'm4', tier: 4, name: 'A purifier, proven', test: 'One piece tested for all three kinds of germ: NSF P231 or P248, the EPA guide standard, or 2 stars or more from the WHO', auto: c => !!(c.has || {}).purifier, need: 'a purifier tested for viruses too' },
    { id: 'm5', tier: 5, name: 'A stage for chemicals', test: 'A purifier, with a stage that has its own claims for chemicals (NSF/ANSI 53 or 58), spare elements and chlorine test strips', auto: c => !!(c.has || {}).purifier, ask: true, need: 'a purifier tested for viruses too', say: 'say you have the stage and spares' },
  ] },
  { id: 'fetch', name: 'Fetch', what: 'Water brought in from outside', rungs: [
    { id: 'g1', tier: 1, name: 'Knowing where to go', test: 'You know where water was handed out last time, or where the nearest source is', auto: c => !!c.sources, either: true, need: 'find water near you' },
    { id: 'g2', tier: 2, name: 'Two 10 L containers for each adult', test: '20 L of lidded containers to carry water in, for each adult', auto: c => c.adults > 0 && c.carryL >= 20 * c.adults - 1e-9, either: true, need: 'two 10 L containers for each adult' },
    { id: 'g3', tier: 3, name: 'A trolley, and the stairs tried', test: 'A trolley or cart, and the stairs tried once with a full load', ask: true, say: 'a trolley, and try the stairs' },
    { id: 'g4', tier: 4, name: 'A rain kit', test: 'A clean sheet, a first-flush cut-off and a tank to catch rain in', ask: true, say: 'a rain kit' },
    { id: 'g5', tier: 5, name: 'A second place with its own source', test: 'A place you can reach that has a well, a stream or a large tank', ask: true, say: 'a second place with water' },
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
