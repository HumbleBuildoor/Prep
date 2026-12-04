// Fallbacks: for each vital job, the ways a household has of doing it, and how many of those ways fail differently.
// Supplies say how long a household lasts. Fallbacks say how surely: a job with one way of doing it stops when that way does.
// The idea is the rule the US Army plans its communications by, PACE: a primary, an alternate, a contingency and an emergency way,
// chosen so that one failure does not take out two of them. A phone call and a chat app are one way, not two: both stop with the network.
// The app borrows the rule for jobs at home. How many ways each rank asks for is the app's own step, not a published standard.
//
// This file is the jobs, the ways and the counting. It has no DOM and no storage, so it can be tested in Node.
// The app works the context out from what the household has answered and logged (waysCtx in app.js), with the same rules the
// scenarios use: a stove counts only where there is somewhere ventilated to stand it, a gas hob only if it lights without mains.

/** The six jobs the app can read today, most basic first. News and reaching family wait until the app has a place for comms. */
export const JOBS = [
  { id: 'drink', label: 'Drink', to: 'to get drinking water' },
  { id: 'treat', label: 'Make water safe', to: 'to make water safe' },
  { id: 'eat', label: 'Eat', to: 'to eat' },
  { id: 'light', label: 'Light', to: 'to light the home' },
  { id: 'charge', label: 'Phone power', to: 'to charge a phone' },
  { id: 'leave', label: 'Leave', to: 'to leave' },
];

/** How many ways a rank asks of each job: [level, ways]. Below a week nothing is asked. The steps are the app's own. */
export const TARGETS = [[50, 2], [70, 3], [80, 4]];
export const MAX_WAYS = 4;
/** The ways asked at a level of the ladder. */
export const targetAt = n => TARGETS.reduce((x, [lv, w]) => (Number(n) >= lv ? w : x), 0);

/** What takes a way out, for each thing a way can depend on: it finishes the sentence "Fails when ...". */
export const FAILS = {
  grid: 'the power is cut', tap: 'the taps stop', pipe: 'piped gas stops', cyl: 'the cylinder is empty', cans: 'the gas cans run out',
  water: 'the stored water runs out', food: 'that food runs out', charge: 'the stored charge runs out', batt: 'its batteries run flat',
  wax: 'they burn down', sun: 'there is no sun', car: 'the car has no fuel or the roads are shut', feet: 'someone cannot walk it',
  service: 'the service stops running', source: 'the source is out of reach', place: 'you cannot get there', filter: 'the filter clogs',
  tabs: 'the tablets run out', purifier: 'its cartridge clogs', uv: 'its batteries run flat', ro: 'its membrane clogs', gen: 'its fuel runs out', own: 'that way fails',
};
export const failsText = deps => (deps || []).map(d => FAILS[d]).filter(Boolean).join(', or ');

const list = v => [].concat(v === undefined || v === null || v === '' ? [] : v);
const WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six'];
export const ORD = ['', 'first', 'second', 'third', 'fourth', 'fifth'];
const lower = t => String(t || '').charAt(0).toLowerCase() + String(t || '').slice(1);
const upper = t => String(t || '').charAt(0).toUpperCase() + String(t || '').slice(1);

/**
 * The largest set of ways, among those the household has, in which no two depend on the same thing: the ways that fail differently.
 * Where several sets are as large, the one that keeps the earlier ways wins, so the everyday way is counted before its stand-ins.
 * Returns the ids picked, in order.
 */
export function independent(ways) {
  const have = (ways || []).filter(w => w.have), n = have.length;
  let best = [];
  for (let mask = 1; mask < (1 << n); mask++) {
    const set = [], used = new Set();
    let ok = true;
    for (let i = 0; i < n && ok; i++) {
      if (!(mask & (1 << i))) continue;
      for (const d of have[i].deps || []) { if (used.has(d)) { ok = false; break; } used.add(d); }
      set.push(i);
    }
    if (!ok) continue;
    if (set.length > best.length || (set.length === best.length && set.join(',') < best.join(','))) best = set;
  }
  return best.map(i => have[i].id);
}

/** The kitchen's hobs, one way for each kind the household cooks on. A gas hob that needs mains power to light fails with the power. */
function hobs(a, boil) {
  const how = list(a.cooking), lit = a.hobNoMains === 'yes', spark = lit ? '' : a.hobNoMains === 'no' ? 'needs mains power to light' : 'taken as needing mains power to light, until you say';
  const name = plain => (boil ? `Boil it on the ${plain}` : upper(plain)), out = [];
  if (how.includes('electric')) out.push({ id: 'hob-electric', label: name('electric hob'), have: true, deps: ['grid'] });
  if (how.includes('mains')) out.push({ id: 'hob-mains', label: name('piped-gas hob'), have: true, deps: lit ? ['pipe'] : ['pipe', 'grid'], note: spark });
  if (how.includes('cylinder')) out.push({ id: 'hob-cylinder', label: name('gas-cylinder hob'), have: true, deps: lit ? ['cyl'] : ['cyl', 'grid'], note: spark });
  if (!out.length && !how.includes('portable')) out.push({ id: 'hob', label: boil ? 'Boil it on your hob' : 'Your kitchen hob', have: false, deps: ['grid'], note: 'say how you cook', go: 'journey:cook', tip: 'say how you cook', ask: true });
  return out;
}
/** A stove that can be carried: a way only once it is owned, there is somewhere ventilated to stand it, and there is fuel for it. */
function stove(c, boil) {
  const nowhere = c.answers.stoveWhere === 'nowhere', fuel = (c.fuelMin || 0) > 0;
  const w = { id: 'stove', label: boil ? 'Boil it on a stove you can carry' : 'A stove you can carry', have: !!c.stove && fuel, deps: ['cans'] };
  if (w.have) return w;
  if (!c.stoveOwned) return { ...w, go: 'journey:cook', tip: 'a gas stove you can carry, with cans', suggest: !nowhere };
  if (!c.stove) return nowhere ? { ...w, note: 'nowhere ventilated to use it', suggest: false } : { ...w, note: 'say where you would use it', go: 'journey:flame', tip: 'say where you would use your stove', ask: true };
  return { ...w, note: 'no fuel logged for it', go: 'bag:fuel', tip: 'gas cans for your stove' };
}

function treat(c) {
  const a = c.answers, said = list(a.treat), bottled = a.boilOk === 'no';
  // Boiling: on the hob and on a stove, unless the household has said it drinks bottled water only.
  const boils = [...hobs(a, true), stove(c, true)].map(w => (bottled ? { id: w.id, label: w.label, have: false, deps: w.deps, note: 'you said bottled water only', suggest: false } : w));
  // A filter misses viruses and tablets miss a tough parasite, so the two are one way together and neither is a way alone (water.js).
  // A purifier tested for all three, and a UV pen, are each a way of their own. A UV pen is counted when owned, and never asked for.
  const fil = c.has('water', 'treatment', 'filter') || said.includes('filter'), tab = c.has('water', 'treatment', 'tablets') || said.includes('tablets');
  const pur = c.has('water', 'treatment', 'purifier') || said.includes('purifier'), uv = c.has('water', 'treatment', 'uv');
  return [...boils,
    { id: 'pair', label: 'A filter, then tablets', have: fil && tab, deps: ['filter', 'tabs'], go: 'gear:water',
      note: fil && !tab ? 'a filter alone misses viruses' : tab && !fil ? 'tablets alone miss a tough parasite' : '',
      tip: fil && !tab ? 'water tablets, to use after your filter' : tab && !fil ? 'a water filter, to use before your tablets' : 'a water filter and tablets, used one after the other' },
    { id: 'purifier', label: 'A purifier', have: pur, deps: ['purifier'], go: 'gear:water', tip: 'a purifier tested for bacteria, viruses and parasites' },
    ...(uv ? [{ id: 'uv', label: 'A UV pen', have: true, deps: ['uv'], note: 'clear water only', suggest: false }] : []),
    // Reverse osmosis is a way only when it runs with no mains and no tap pressure (c.ro). It is counted when owned, and never asked for.
    ...(c.ro ? [{ id: 'ro', label: 'Reverse osmosis, by hand or battery', have: true, deps: ['ro'], suggest: false }] : [])];
}

function drink(c, treatWays) {
  const a = c.answers, day = c.dayL || 0, have = c.waterL || 0, src = list(a.source), near = src.filter(x => x === 'river' || x === 'rain');
  const safe = treatWays.some(w => w.have), tapPower = a.tapInCut !== 'yes';
  const second = (c.seconds || []).find(p => p.reach && p.litres >= day && day > 0), any = (c.seconds || [])[0];
  return [
    { id: 'tap', label: 'Tap water', have: true, deps: tapPower ? ['tap', 'grid'] : ['tap'],
      note: !tapPower ? '' : a.tapInCut === 'no' || a.tapInCut === 'while' ? 'in your building the taps also stop with the power' : 'taken as stopping with the power too, until you say' },
    { id: 'stored', label: 'Stored drinking water', have: day > 0 && have >= day, deps: ['water'], note: have > 0 && have < day ? 'less than a day of it' : '', go: 'add-water', tip: 'a day or more of sealed drinking water' },
    { id: 'source', label: 'Water nearby, made safe', have: near.length > 0 && safe, deps: ['source'],
      ...(near.length ? (safe ? {} : { note: 'needs a way to make it safe', go: 'gear:water', tip: 'a filter or tablets, for the water near your home' })
        : src.includes('none') ? { note: 'you said there is no water nearby', suggest: false } : src.includes('pool') ? { note: 'a pool is for washing, not drinking', suggest: false }
        : { note: 'say what water is near your home', go: 'situation:water', tip: 'say whether there is a river near your home, or rain you could collect', ask: true }) },
    { id: 'second', label: second ? `Water at ${second.name}` : 'Water at a safe house', have: !!second, deps: ['place'],
      ...(second ? {} : any ? (any.reach ? { note: `less than a day of water at ${any.name}`, go: 'thing:loc:' + any.name, tip: `a day of water kept at ${any.name}` } : { note: `say how you would get to ${any.name}`, go: 'thing:loc:' + any.name, tip: `say how you would get to ${any.name}`, ask: true })
        : { go: 'places', tip: 'a safe house, with water kept there' }) },
  ];
}

function eat(c) {
  const day = c.dayKcal || 0, ready = c.readyKcal || 0;
  return [...hobs(c.answers, false), stove(c, false),
    { id: 'nocook', label: 'Food that needs no cooking', have: day > 0 && ready >= day, deps: ['food'], note: ready > 0 && ready < day ? 'less than a day of it' : '', go: 'add-food', tip: 'a day or more of food that needs no cooking' }];
}

function light(c) {
  const candles = c.has('kit', 'light', 'candles');
  return [
    { id: 'mains', label: 'Mains lights', have: true, deps: ['grid'] },
    { id: 'battery', label: 'Torch, headlamp or lantern', have: (c.lights || 0) > 0, deps: ['batt'], go: 'journey:light', tip: 'a torch or a headlamp' },
    { id: 'solar', label: 'Solar light', have: c.has('power', 'light', 'solarlight'), deps: ['sun'], go: 'gear:light', tip: 'a solar light' },
    // Candles are counted when a household has them, and never suggested: a flame left alone is how a power cut becomes a fire.
    { id: 'candles', label: 'Candles', have: candles, deps: ['wax'], note: candles ? 'a flame: never leave it burning alone' : '', suggest: false },
  ];
}

/** Whether the household has a vehicle, as far as the app has been told: a place that is one, or an answer that says so. */
const hasCar = (c, also) => c.answers.hasCar !== 'no' && ((c.vehicles || 0) > 0 || c.answers.hasCar === 'yes' || c.answers.hasCar === 'two' || !!also);

function charge(c) {
  const a = c.answers, day = c.dayWh || 0, have = c.storedWh || 0, said = list(a.charging).concat(list(a.backup));
  const car = hasCar(c, list(a.charging).includes('car')), plug = c.has('kit', 'power', 'carcharger') || list(a.charging).includes('car');
  const out = [
    { id: 'wall', label: 'Wall socket', have: true, deps: ['grid'] },
    { id: 'stored', label: 'Power bank or power station', have: day > 0 && have >= day, deps: ['charge'], note: have > 0 && have < day ? 'less than a day of phone power' : '', go: 'bag:power', tip: 'a power bank, kept charged' },
    { id: 'solar', label: 'Solar panel', have: c.has('kit', 'power', 'solar') || said.includes('solar'), deps: ['sun'], go: 'gear:power', tip: 'a folding solar panel' },
    { id: 'car', label: 'The car, with a charger', have: car && plug, deps: ['car'], ...(car ? (plug ? {} : { note: 'no car charger listed', go: 'gear:power', tip: 'a phone charger for the car' }) : { suggest: false }) },
  ];
  // A generator is listed only for a household that has one. It counts in a house, and never in a flat, where there is nowhere safe to run it.
  if (list(a.backup).includes('generator')) out.push({ id: 'generator', label: 'Generator', have: a.homeType === 'landed', deps: ['gen'], note: a.homeType === 'landed' ? 'outdoors only, well away from windows' : 'not counted: there is nowhere safe to run one in a flat', suggest: false });
  return out;
}

function leave(c) {
  const a = c.answers, o = c.other || {}, dest = list(a.elsewhere).some(x => x !== 'none') || !!o.elsewhere || (c.seconds || []).length > 0;
  const reach = [...new Set(list(a.reach).concat(...(c.seconds || []).map(p => list(p.how))))], own = String(o.reach || '').trim(), go = 'chapter:40:c40-place';
  const way = (id, label, deps, bar) => (bar ? { id, label, have: false, deps, note: bar, suggest: false } : { id, label, have: dest && reach.includes(id), deps, go, tip: lower(label), ask: true });
  const out = [
    way('car', 'By car', ['car'], a.hasCar === 'no' ? 'no vehicle' : a.drivers === 'none' ? 'nobody drives' : ''),
    way('foot', 'On foot', ['feet'], a.mobility === 'no' ? 'someone cannot walk it' : ''),
    way('public', 'By public transport', ['service'], ''),
    own ? { id: 'own', label: own.length > 40 ? own.slice(0, 39) + '…' : own, have: dest, deps: ['own'], suggest: false }
      : { id: 'own', label: 'Another way, in your own words', have: false, deps: ['own'], go, tip: 'another way, in your own words: someone who would fetch you, a bicycle', ask: true },
  ];
  if (dest) return out;
  // With nowhere to go, no way of getting there is a way yet. One step is asked, not four.
  let asked = false;
  return out.map(w => { const first = !asked && w.suggest !== false; if (first) asked = true;
    return { ...w, have: false, note: w.note || 'agree a place to go first', tip: first ? 'agree a place to go, and say how you would get there' : '' }; });
}

/**
 * Reads the fallbacks. c: {
 *   answers, other      the questionnaire's answers, and those given in the household's own words
 *   has(area, type, kind)   whether such a piece is at hand
 *   dayL, dayKcal, dayWh    a day of drinking water, food and phone power for this household, at the Bare minimum
 *   waterL, readyKcal, storedWh, fuelMin, lights   what is at hand: drinking water, food that needs no cooking, stored power, flame, lights
 *   stove, stoveOwned   a stove that can be carried is usable (owned, with somewhere ventilated to stand it); is owned
 *   vehicles            how many of its places are vehicles
 *   seconds             its safe houses: [{ name, reach: whether it has said how it would get there, how: the ways it named, litres }]
 * }
 * target: the ways asked of each job (see targetAt). Returns { target, met, share, jobs, short }:
 *   jobs   [{ id, label, to, ways, n, picked, ok, next }]. A way is { id, label, have, deps, note?, go?, tip?, ask?, suggest?, counted, with? }: counted when it is
 *          one of the ways that fail differently, and with naming the counted way it fails together with when it is not.
 *          go is where the app opens to add it, and ask marks a way that is opened by an answer and not by a thing to get.
 *   next   the first way worth adding: one the household lacks, can get, and that would not fail with a way already counted. Or null.
 *   short  the first job under the target, or null.
 */
export function read(c, target) {
  c = { answers: {}, other: {}, seconds: [], has: () => false, ...(c || {}) };
  c.answers = c.answers || {};
  const T = Math.max(0, Math.min(MAX_WAYS, Math.round(Number(target) || 0)));
  const tw = treat(c), by = { drink: drink(c, tw), treat: tw, eat: eat(c), light: light(c), charge: charge(c), leave: leave(c) };
  const jobs = JOBS.map(J => {
    const raw = by[J.id], picked = independent(raw);
    const ways = raw.map(w => {
      const counted = picked.includes(w.id), other = w.have && !counted ? raw.find(x => picked.includes(x.id) && (x.deps || []).some(d => (w.deps || []).includes(d))) : null;
      return { ...w, counted, ...(other ? { with: other.label } : {}) };
    });
    const n = picked.length, taken = new Set(ways.filter(w => w.counted).flatMap(w => w.deps || []));
    const next = ways.find(w => !w.have && w.suggest !== false && w.tip && !(w.deps || []).some(d => taken.has(d))) || null;
    return { id: J.id, label: J.label, to: J.to, ways, n, picked, ok: n >= T, next };
  });
  return { target: T, jobs, met: jobs.filter(j => j.ok).length, share: T > 0 ? jobs.reduce((x, j) => x + Math.min(j.n, T) / T, 0) / jobs.length : 1, short: jobs.find(j => !j.ok) || null };
}

/**
 * What to say about a job that is under the target: what to add in a few words, and the step in a sentence or two.
 * The ways named are the household's own, so the words fit what it has.
 */
export function advice(job) {
  if (!job) return { add: '', step: '' };
  const have = job.ways.filter(w => w.counted).map(w => lower(w.label)), taken = new Set(job.ways.filter(w => w.counted).flatMap(w => w.deps || []));
  const options = [...new Set(job.ways.filter(w => !w.have && w.suggest !== false && w.tip && !(w.deps || []).some(d => taken.has(d))).map(w => w.tip))];
  const lost = job.ways.find(w => w.have && !w.counted && w.with);
  const head = job.n ? `${job.label}: ${job.n === 1 ? 'one way that counts' : `${WORD[job.n] || job.n} ways that count`} (${have.join(', ')}).` : `${job.label}: no way yet.`;
  return { add: `+ a ${ORD[Math.min(job.n + 1, 5)]} way ${job.to}`,
    step: head + (lost ? ` ${upper(lost.label)} fails together with ${lower(lost.with)}, so it is not another way.` : '') +
      (options.length ? ` Add ${options.length > 1 ? 'one of these' : 'this'}: ${options.slice(0, 3).join('; ')}.` : ' The app knows no other way for your household yet.') };
}
