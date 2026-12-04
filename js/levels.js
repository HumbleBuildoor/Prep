// The level ladder: ten promises a household can keep. It is counted in tens here and shown as a rank.
// A level is earned by what the household can get through, checked from its answers, supplies and gear, never by what it says it has.
// This file is the ladder and the arithmetic. The checks themselves are worked out by the app from the same engine the scenarios use.

export const LEVELS = [
  { n: 10, name: 'Know your home', can: 'Say how the home behaves when water or power stops.' },
  { n: 20, days: 3, name: 'Water for 3 days', can: 'Drink for 3 days with dry taps, pets included.' },
  { n: 30, days: 3, name: 'Three days, power off', can: 'Eat, see and keep phones alive through a 3-day power cut.' },
  { n: 40, days: 3, name: 'Ready to leave', can: 'Be out of the door in minutes and manage 3 days away.' },
  // From here a rank is time: how long the household lasts with taps, power and shops all off. What it takes to cook, to make water
  // safe, to get news or to prove a plan is not a rank of its own: each is a row inside the ranks, where the time depends on it.
  { n: 50, days: 7, name: 'A week', can: 'Last 7 days with taps, power and shops all off.' },
  { n: 60, days: 14, name: 'Two weeks', can: 'Last 14 days with nothing running.' },
  { n: 70, days: 30, name: 'A month', can: 'Last 30 days with nothing running.' },
  { n: 80, days: 90, name: 'Three months', can: 'Last 90 days with nothing running.' },
  { n: 90, days: 365, name: 'A year', can: 'Last a year with nothing running.' },
  { n: 100, days: 365, name: 'Every place maxed', can: 'Every place you have, at the most it can hold and do.' },
];

/**
 * How a level is measured. The 3-day levels use the Bare minimum. From a week up they use Basic, because the Bare minimum
 * (5 L of water and a deliberate shortfall of food) is a way to get through a few days, not a way to live for weeks.
 */
export const yardstick = L => { const d = (L && L.days) || 3; return { days: d, posture: d > 3 ? 'basic' : 'bare' }; };
/** What To do plans for: the days of the level being worked on, so a household on a 3-day level is never asked for a month of supplies. */
export const horizon = v => yardstick((v && v.next) || LEVELS[LEVELS.length - 1]);

/**
 * checks: { 10: [{ id, label, ok, share?, step?, act?, opt? }], 20: [...] } for every level the app can check so far.
 * Levels come in order: a level counts only when every level below it is passed. Work done early is kept and shows as done.
 * A check marked opt belongs to a place only some households have (a vehicle, a safe house). It gives that place its own level
 * and never holds the rank back, so listing one more place cannot cost a household a rank.
 * Returns { passed, score, next, checks, built, share }:
 *   passed  the highest level passed (0 when none)
 *   score   passed, plus the share of the next level's checks that are met, out of 10: the number shown out of 100
 *   next    the level being worked on, or null at the top
 *   checks  that level's checks, or null when the app cannot check it yet (built: false)
 */
export function assess(checks) {
  const must = n => (checks[n] || []).filter(x => !x.opt);
  let passed = 0;
  for (const L of LEVELS) { const c = must(L.n); if (!c.length || !c.every(x => x.ok)) break; passed = L.n; }
  const next = LEVELS.find(L => L.n === passed + 10) || null, mine = next ? must(next.n) : null;
  const part = c => (c.ok ? 1 : Math.max(0, Math.min(0.99, Number(c.share) || 0)));
  const share = mine && mine.length ? mine.reduce((x, c) => x + part(c), 0) / mine.length : 0;
  return { passed, score: Math.min(100, Math.floor(passed + share * 10 + 1e-9)), next, checks: mine && mine.length ? mine : null, built: !!(mine && mine.length), share };
}

// ---------- a level for each thing you can point at ----------
// The ladder above is the master level: the order to do things in, across the whole household. Readiness itself belongs to things:
// the place you stay, what you carry out of the door, the people. Each has a level of its own, built from the very same checks,
// so work on one shows there at once, even while another holds the master level back.

/**
 * The things that have a level of their own in any household that has them: the people, the home, the animals. A thing the ladder
 * asks nothing of (pets, in a household without any) is left out. The household's places are added by the app, one thing for each place it lists:
 * { id, kind, name, what }, kind being what the place is. What a place is decides what it is measured against.
 */
export const THINGS = [
  { id: 'you', kind: 'you', name: 'Household', what: 'The people together: what you know about your home, and what you have agreed between you. Each adult’s own page is the Operator’s.' },
  { id: 'home', kind: 'home', name: 'Home', what: 'The place you stay: how long it can carry you with taps, power and shops off.' },
  { id: 'pets', kind: 'pets', name: 'Pets', what: 'Your animals: whether they can come with you, and what is packed for them.' },
];
/** What each kind of place is measured against, in a line. */
export const KIND_WHAT = {
  bag: 'A bag you leave with. It carries its own share of 3 days away, so whoever has it can manage alone.',
  gethome: 'A bag kept at work or in the car, for a day away from home: to wait where you are, or to walk home once it is safe. It is packed for one person.',
  vehicle: 'What you drive out in: fuel to get away, and what gets you moving again when it stops.',
  safehouse: 'Where you go: a way to get there, and water waiting when you arrive.',
};

/**
 * What a rung of a thing is called: the checks that one level of the ladder asks of that kind of thing. Keyed '<kind>:<level>'.
 * A level that asks only one thing lends that thing its own name, so only the shared levels are listed here.
 */
export const RUNGS = {
  'bag:40': { name: 'Packed for 3 days', can: 'Carry its share of 3 days away: water, food, a light and phone power.' },
  'gethome:40': { name: 'Packed for a day', can: 'Carry one person through a day away from home: water, food, a light and phone power.' },
  'you:40': { name: 'A plan to leave', can: 'Know when to go, where to go and where to meet, with papers and cash ready.' },
  'pets:40': { name: 'Ready to travel', can: 'Carry or hold each pet, with 3 days of their food packed.' },
  'pets:50': { name: 'Fed for a week', can: 'Feed each pet for 7 days with the shops shut.' },
  'you:50': { name: 'Somewhere for the rest', can: 'A safe house that holds what the home cannot, for the rest of the week.' },
  'pets:60': { name: 'Fed for two weeks', can: 'Feed each pet for 14 days with the shops shut.' },
  'you:60': { name: 'Somewhere for the rest', can: 'A safe house that holds what the home cannot, for the rest of the two weeks.' },
  'vehicle:40': { name: 'Ready to drive out', can: 'Leave without stopping for fuel, and get moving again after a breakdown.' },
  'safehouse:40': { name: 'A place to go', can: 'Get there, and find 3 days of drinking water waiting.' },
};

/**
 * Each thing's own level, from the same checks as the ladder. checks: { 10: [{ id, t, ok, share? }], ... }, t being the thing a check belongs to.
 * list: the things to measure, [{ id, kind, name, what }]. Left out, it is the two every household has.
 * Returns [{ id, kind, name, what, level, rungs, next, share, opt }], opt marking a thing whose checks never hold the rank back:
 *   rungs  [{ n, from, name, can, checks, ok, done }], in the order of the ladder; from is the level of the ladder the rung belongs to
 *   level  the rungs passed, in order, so a thing climbs the way the ladder does
 *   next   the first rung not passed, or null when every rung the app can check is passed
 *   share  how far through that rung the thing is, 0 to 1
 * A thing the ladder asks nothing of yet has no rungs and is left out.
 */
export function things(checks, list) {
  const part = c => (c.ok ? 1 : Math.max(0, Math.min(0.99, Number(c.share) || 0)));
  return (list || THINGS).map(T => {
    const rungs = [];
    for (const L of LEVELS) {
      const cs = ((checks || {})[L.n] || []).filter(c => c.t === T.id);
      if (!cs.length) continue;
      const r = RUNGS[(T.kind || T.id) + ':' + L.n] || L;
      // A side check on a thing that the rank does wait for is an extra: it is shown, and never holds the thing's own level back.
      const must = cs.filter(c => !c.opt), count = must.length ? must : cs;
      rungs.push({ n: rungs.length + 1, from: L.n, name: r.name, can: r.can, checks: cs, count, ok: count.every(c => c.ok), done: count.filter(c => c.ok).length, of: count.length });
    }
    let level = 0;
    for (const r of rungs) { if (!r.ok) break; level = r.n; }
    const next = rungs[level] || null;
    return { ...T, level, rungs, next, share: next ? next.count.reduce((x, c) => x + part(c), 0) / next.count.length : 1, opt: rungs.length > 0 && rungs.every(r => r.checks.every(c => c.opt)) };
  }).filter(T => T.rungs.length);
}

/**
 * The line in the ladder. Passing this level means the essentials are covered: the household is good enough to pull through.
 * Every rank above it is Mastery: how far preparation can go, not what anyone needs. Two weeks at home is the figure the American Red Cross gives a household.
 */
export const ESSENTIAL = 60;
// Ranks: one for every level passed. The names are labels only, nothing is checked against them.
export const RANKS = ['Recruit', 'Scout', 'Keeper', 'Holder', 'Ranger', 'Provider', 'Warden', 'Quartermaster', 'Guardian', 'Veteran', 'Sentinel'];
export const rankOf = passed => { const n = Math.max(0, Math.min(10, Math.round((Number(passed) || 0) / 10))); return { n, name: RANKS[n], tag: String(n).padStart(2, '0') }; };

/**
 * The briefing behind each check of a level: why it matters, how to do it, what proves it, and the word on its button.
 * '{step}' is replaced by the check's own next step, which carries this household's numbers.
 */
// What a drill found, whichever drill it was: the same briefing at each of their levels.
const FIX = { title: 'Fix what the drill found', go: 'Open the drill',
  why: 'A drill is only worth its evening if what it found gets fixed. Each thing that failed stays on the list until you tick it.',
  how: ['{step}', 'Fix it, then tick it in the log of the drill.'], proof: 'Everything the drill found is ticked as fixed.' };
// A get-home bag's four rows share a reason: the day is spent away from home, and getting back is not rushed.
const DAY_AWAY = 'This bag is for one person for one day away from home. The advice Tokyo gives its commuters holds anywhere: do not set off at once with everyone else. Wait where you are, and walk home once it is safe.';
const DRILL_HOW = ['{step}', 'Run it on an ordinary day. Things going wrong is the point.', 'Log it, with what failed. Each thing becomes a fix to tick off.'];
export const BRIEF = {
  '30:drill': { title: 'Prove it: lights out', go: 'Open the drill',
    why: 'Three days without power is on your shelves. One evening without it shows whether it works: the torch that is flat, the meal you cannot cook. Better to find out on a quiet evening.',
    how: DRILL_HOW, proof: 'The drill is logged, and is not yet due again.' },
  '40:drill': { title: 'Prove it: out the door', go: 'Open the drill',
    why: 'Bags, papers and a place to go are a plan. Fifteen minutes shows whether the plan gets everyone out of the door, and how long it really takes. The Red Cross asks households to practise their way out twice a year.',
    how: DRILL_HOW, proof: 'The drill is logged, and is not yet due again.' },
  '50:drill': { title: 'Prove it: two days on your stores', go: 'Open the drill',
    why: 'A week of supplies is a sum on a screen. Two days of living on them shows what the sum misses: how much water you really use, and the food nobody wants to eat.',
    how: DRILL_HOW, proof: 'The drill is logged, and is not yet due again.' },
  '30:fix': FIX, '40:fix': FIX, '50:fix': FIX,
  '40:gh-water': { title: 'Water for a day away', go: 'Add to this bag', why: DAY_AWAY, how: ['{step}', 'Small bottles pack easily, and one can be drunk on the way.', 'Log it with this bag as its location.'], proof: 'This bag holds a day of drinking water for one person.' },
  '40:gh-food': { title: 'Food for a day away', go: 'Add to this bag', why: DAY_AWAY, how: ['{step}', 'Food that can be eaten as it is: bars, nuts, biscuits.', 'Log it with this bag as its location.'], proof: 'This bag holds a day of ready-to-eat food for one person.' },
  '40:gh-light': { title: 'A light for a day away', go: 'Add to this bag', why: DAY_AWAY, how: ['{step}', 'A headlamp leaves both hands free on a walk home in the dark.', 'Log it with this bag as its location.'], proof: 'A torch or headlamp is logged in this bag.' },
  '40:gh-power': { title: 'Phone power for a day away', go: 'Add to this bag', why: DAY_AWAY, how: ['{step}', 'Keep the cable with the power bank.', 'Check the charge when the app reminds you.'], proof: 'A power bank in this bag covers one phone for a day.' },
  '40:edc': { title: 'Everyday carry', go: 'Open the loadout',
    why: 'Most days you are not at home when something starts. Tokyo’s disaster guide asks people to carry the least they would need, every day. Three things cover most of a day: a light, phone power and some cash. They are the first three things of a loadout’s everyday carry.',
    how: ['{step}', 'Tap a tile on the operator’s page, then pick the real torch and power bank from your gear at home, or add them.', 'A small torch beats the phone’s light: the phone’s battery is for calling and maps.', 'Cash in small notes, for when cards and e-wallets are down. Tap Cash and say how you carry it.'], proof: 'Each adult carries a light, phone power and some cash, every day.', earns: 'The first three things of the everyday carry' },
  '40:edc2': { title: 'Loadout: Essential set', go: 'Open the loadout',
    why: 'Three things get you through the day. Three more make it easier: your papers and numbers, water, and a small first-aid kit; and the medicine you would miss, if someone takes any every day. These are the everyday carry of a loadout: with each of them carried, the Essential set is whole. Everything above it is extra.',
    how: ['{step}', 'Tap a tile on the operator’s page: pick the piece from your gear at home, or add it.', 'A photo of your ID and your key numbers on paper survive a dead phone.'], proof: 'Each adult carries the whole everyday carry.', earns: 'The Essential set: the everyday carry of a loadout' },
  '40:edc3': { title: 'Loadout: fully slotted', go: 'Open the loadout',
    why: 'The essentials are covered. From here on the loadout is extra: it shows how far it can go. Fully slotted means every slot holds a piece made for the job: what you wear and what your hands need when the day turns to work, a tool and a flame, a radio, a first-aid kit, and the bag itself.',
    how: ['{step}', 'Shoes first: nothing else matters if you cannot walk.', 'A pocket first-aid kit fills its slot. A tourniquet fills it once you have practised with it, or taken a bleeding-control class on the model you carry: log either under Proof.', 'A multitool counts with or without a blade. Carry a blade only where the law allows it.'], proof: 'Every slot of every adult is filled.', earns: 'A loadout with every slot filled' },
  '40:edc4': { title: 'Loadout: Rated set', go: 'Open the loadout',
    why: 'A tier is a test you can check on the piece, never a price or a brand. Rated asks for a published standard or a stated figure: a torch with FL1 figures on the box, a power bank with its capacity printed in watt-hours, a water bottle with a filter. With the whole everyday carry at Rated, the Rated set is whole. Extra, not essential.',
    how: ['{step}', 'Tap a tile to see its ladder: each tier says what to look for.', 'A piece you already own may be Rated: check its box and its markings before you buy anything.'], proof: 'Each adult carries the whole everyday carry at Rated, or at the top of each ladder.', earns: 'The Rated set' },
  '40:needgh': { title: 'A get-home bag', go: 'Open Places',
    why: 'A grab bag is for leaving home. A get-home bag is the other way round: kept at work or in the car, packed for one person for one day, to wait where you are or to walk home once it is safe. Tokyo asks its commuters to keep walking shoes at work for exactly that.',
    how: ['{step}', 'Add it as a place, and pick Get-home bag.', 'Pack a day of water and food, a light and phone power. Add walking shoes.'], proof: 'A get-home bag is listed as a place.' },
  '40:skill': { title: 'Someone trained in first aid', go: 'Log a class',
    why: 'When services are stretched, help takes longer to arrive. A first-aid class covers that gap, and a kit is only as good as the person using it. The Red Cross asks for at least one trained person in a household.',
    how: ['{step}', 'Log it with the date on its certificate.', 'Skills fade within months. The bar under a class shows when it is worth practising again.'], proof: 'A first-aid, CPR or bleeding-control class is logged and in date.' },
  '10:run': { title: 'Know your home', go: 'Start',
    why: 'Every plan in this app is worked out for your home: who lives in it, what stops when the water or power stops, and what you already own. Without that, the numbers would be guesses.',
    how: ['Three short screens: who lives here, your home and its taps, and the drinking water you have. About a minute.', 'Finish, and your rank is worked out.', 'The rest (cooking, the fridge, light, health) is asked later, from the page each belongs to.'],
    proof: 'The first run is finished.' },
  '10:more': { title: 'The rest about your home', go: 'Answer one',
    why: 'The first run asked only what your first rank needs. A few more answers make the other numbers yours: what you cook on, what is in the fridge, your lights and phone power, and what your household needs to stay well. None of them holds a rank back.',
    how: ['{step}', 'Each is one short screen. Answer them in any order, from here or from the page each belongs to.'], proof: 'Each of those screens has been answered.' },
  '10:fit': { title: 'Fit the figures to you', go: 'Fit to you',
    why: 'The app starts with standard figures: 3 litres of water and 2,100 kcal for anyone anywhere. Your bodies and your climate are not standard. Fitted, every count of days in the app is yours.',
    how: ['Pick your climate.', 'For each adult: sex, age and weight.', 'For each pet: weight, and whether it is still growing.'],
    proof: 'The climate, every adult and every pet are filled in.' },
  '20:water': { title: 'Water for 3 days', go: 'Log water',
    why: 'When the taps stop, drinking water is the first thing you run short of. Sealed bottles need no treatment and no power, so they are the simplest place to start. The days shown are with everything stopped, when people drink more: the same number Home shows.',
    how: ['{step}', 'Keep the bottles sealed, in a cool place out of direct sun.', 'Log them under Water. A count is enough.'],
    proof: 'The app counts 3 days of drinking water in the home for everyone, pets included, with your reserve kept back.' },
  '30:food': { title: 'Food without power', go: 'Start the cupboard sweep',
    why: 'In a power cut the kitchen may not work and the fridge warms up. Food you can eat as it is keeps you going without fuel. The app can only count food it knows about, so the first job is to log what is already in your cupboard.',
    how: ['{step}', 'Do a cupboard sweep: one shelf at a time, a photo of each pack. With an API key the app reads the label for you.', 'If it falls short, buy food your household already eats, so it gets used and replaced.'],
    proof: 'Food that needs no cooking covers 3 days at the Bare minimum.' },
  '30:water': { title: 'Water in a power cut', go: 'Log water',
    why: 'In your home the taps stop when the power does, and people drink more without fans or air-con.',
    how: ['{step}', 'Keep the bottles sealed, in a cool place out of direct sun.'],
    proof: 'Water covers 3 days of a power cut.' },
  '30:light': { title: 'A light without mains', go: 'List a light',
    why: 'When the power goes at night you need to see to move safely, cook and find things. A phone torch drains the phone you need for news and calls.',
    how: ['{step}', 'Keep it where you can find it in the dark.', 'Try it, then tick that it works on the item.'],
    proof: 'At least one light that works without mains is listed.' },
  '40:bags': { title: 'A bag for each adult', go: 'Answer',
    why: 'When there are minutes to leave, you take what is already packed. One bag for each adult splits the weight, and each of you still has the basics if you get separated.',
    how: ['{step}', 'Keep the bags where you pass them on the way out.', 'Use the bag as the location when you log what is in it, so the app knows what you would leave with.'],
    proof: 'You have told the app that each adult has a bag.' },
  '40:water': { title: 'Water to carry', go: 'Add to this bag',
    why: 'A litre of water weighs a kilogram, so nobody carries three days of it. Each bag carries the first day for its share of the household. A purifier, or a filter followed by tablets, turns water you find on the way into the rest. A filter alone misses viruses, and tablets alone miss a tough parasite.',
    how: ['{step}', 'Bottles of 1.5 L or smaller are easier to pack and to share out.', 'Log it with this bag as its location.'],
    proof: 'This bag holds one day of water for its share of the household, with a way to make the other two days safe to drink: a purifier, or a filter with tablets.' },
  '40:food': { title: 'Food to carry', go: 'Add to this bag',
    why: 'On the move there may be no way to cook. Food that is light for its calories, and can be eaten as it is, keeps you going.',
    how: ['{step}', 'Look for many calories for the weight: nuts, biscuits, bars, dried fruit.', 'Log each pack with this bag as its location.'],
    proof: 'Food in this bag covers 3 days for its share of the household, at the Bare minimum.' },
  '40:light': { title: 'A light to carry', go: 'Add to this bag',
    why: 'You may leave at night, or arrive somewhere with no power. If you get separated, each of you still needs to see.',
    how: ['{step}', 'A headlamp leaves both hands free.', 'Log it with this bag as its location.'],
    proof: 'A torch, headlamp or lantern is logged in this bag.' },
  '40:power': { title: 'Phone power to carry', go: 'Add to this bag',
    why: 'Away from home, your phone is your map, your news and your way to reach family.',
    how: ['{step}', 'Keep the cable with the power bank.', 'Check the charge when the app reminds you.'],
    proof: 'Power banks in this bag cover its share of the phones for 3 days.' },
  '40:bagrule': { title: 'What the grab bags are for', go: 'Decide',
    why: 'Your grab bags hold water, food or power. So far the app has counted that at home as well, so the same litre was counted once for staying and once for leaving. Only you can say which it is for.',
    how: ['{step}', 'Kept as a reserve, the bags stay packed: what counts at home is what the home itself holds.', 'Gear in a bag counts at home either way: a torch, a filter or a stove is not used up by being used.'],
    proof: 'You have said whether the grab bags are a reserve for leaving, or counted at home.' },
  '40:nobag': { title: 'List your grab bags', go: 'Open Places',
    why: 'The app measures each bag on its own, so it has to know which of your places are bags.',
    how: ['{step}', 'One place for each bag. Name it after whoever carries it.'],
    proof: 'At least one place is set as a grab bag.' },
  '40:fuel': { title: 'Half a tank, always', go: 'Answer',
    why: 'In a power cut the pumps stop, and before a storm everyone queues at once. A tank kept above half is a way out that is already paid for.',
    how: ['{step}', 'Refill at half, not at empty. It costs nothing extra.', 'For an electric car, keep the charge above half the same way.'],
    proof: 'You keep this vehicle above half.' },
  '40:carkit': { title: 'A kit in the car', go: 'Open the car',
    why: 'A flat battery or a breakdown on the way out should cost you minutes, not the trip.',
    how: ['{step}', 'Keep it all in one bag or box in the boot.', 'Tap each piece the car carries. A piece is logged as gear kept in the car.'],
    proof: 'A phone charger, jumper cables or a jump starter, a warning triangle and a paper map are logged in this vehicle.' },
  '40:reach': { title: 'A way to get there', go: 'Answer',
    why: 'A place to go only helps if you know how you would reach it when roads are blocked or fuel is short.',
    how: ['{step}', 'Pick every way that would work, not only the usual one.'],
    proof: 'You have said how you would get to this place.' },
  '40:stock': { title: 'Water waiting there', go: 'Log water kept there',
    why: 'You may arrive with only what is in your bags. Sealed water kept at the place means the first days there are covered.',
    how: ['{step}', 'Keep it sealed, in a cool place out of direct sun.', 'Log it with this place as its location.'],
    proof: 'The app counts 3 days of drinking water for everyone at this place.' },
  '40:papers': { title: 'Documents and cash', go: 'Answer',
    why: 'After a fire or a flood, papers are slow to replace and cards may not work. Copies and a little cash cost almost nothing to prepare.',
    how: ['{step}', 'A photo of each document on your phone is already a copy.', 'Keep a printed set and some small notes in a bag.'],
    proof: 'You have copies of your documents, and some cash at home.' },
  '40:place': { title: 'A place to go', go: 'Answer',
    why: 'Leaving is only a plan if there is somewhere to arrive.',
    how: ['{step}', 'Tell the people there, and offer the same in return.', 'Decide how you would travel, and a second way.'],
    proof: 'A place to go is agreed, and you have said how you would reach it.' },
  '40:plan': { title: 'A trigger and a meeting place', go: 'Answer',
    why: 'In a real event, time is lost deciding and looking for each other. Both can be settled tonight, for free.',
    how: ['{step}', 'Make the trigger something you can see or hear.', 'Pick a meeting place near home, and one further away.'],
    proof: 'You have agreed what makes you leave, and where you meet.' },
  '40:pets': { title: 'Pets come too', go: 'Do it',
    why: 'An animal you cannot carry or hold is an animal you cannot take.',
    how: ['{step}', 'Keep carriers and leads with the bags.', 'Pack their food in a bag, and log it there. Any bag will do.'],
    proof: 'Each pet has a carrier or lead, and 3 days of their food is in the bags.' },
  // Two weeks: the same rows as a week, at twice the length. Passing it covers the essentials.
  '60:water': { title: 'Water for two weeks', go: 'Log water',
    why: 'Two weeks is what the American Red Cross asks a household to keep at home. It is twice the water of a week, so room is what decides it. The app never asks for more than your home can hold.',
    how: ['{step}', 'Large sealed containers of 10 or 20 L take the least room.', 'Keep it low, spread out and out of the sun. A litre weighs a kilogram.'],
    proof: 'Drinking water covers 14 days with the taps and the power off, or your home holds all it can.' },
  '60:limit': { title: 'How much water your home can hold', go: 'Answer',
    why: 'The app never asks you to store more water than your home can hold. Two weeks goes past the figure it has assumed. Only you know the real one.',
    how: ['{step}', 'Count the space you would really give it: under a bed, a wardrobe floor, a store room.', 'If two weeks does not fit, the app looks for other ways: containers to fill, a way to make water safe, a safe house.'],
    proof: 'You have said how many litres your home can hold.' },
  '60:more': { title: 'Somewhere for the rest', go: 'Open Places',
    why: 'Your home holds all the water it can and it is short of two weeks. A place cannot do more than its ceiling, so the rest has to be somewhere else you can reach.',
    how: ['{step}', 'Add the place under Places, and say how you would get there.', 'Log what is kept there with that place as its location. It is not counted at home.'],
    proof: 'A safe house you can reach holds enough for the days your home cannot cover.' },
  '60:food': { title: 'Food for two weeks', go: 'Add food',
    why: 'Two weeks of food is a full shelf, not a box. It lasts only if it is food you eat anyway, bought a little ahead and used oldest first.',
    how: ['{step}', 'Buy what your household already eats, so it gets used and replaced.', 'Food that needs cooking only counts for the days you have a way to cook it.'],
    proof: 'Food covers 14 days at the Normal ration, with enough protein.' },
  '60:power': { title: 'Phone power for two weeks', go: 'Add power',
    why: 'Two weeks of news, calls and light is more than power banks hold with ease. A power station, or a way to recharge, starts to make sense here.',
    how: ['{step}', 'A power station, or several power banks, kept charged.', 'Check the charge when the app reminds you.'],
    proof: 'Stored power covers the phones and a light for 14 days.' },
  '60:toilet': { title: 'A toilet for two weeks', go: 'Do it',
    why: 'With no tap, the toilet is the first thing in a home to stop working. Bags, something that soaks up and soap keep it going for very little money, and washed hands are what stop a stomach illness going round.',
    how: ['{step}', 'Line the toilet or a bucket with a strong bag. Add cat litter or sawdust after each use, tie the bag when it is full, and keep it apart from other rubbish.', 'Wash your hands with soap after every use. With no water, use a sanitiser of 60% alcohol or more.'],
    proof: 'Toilet bags, or water kept for flushing, last 14 days by your own count.' },
  '60:meds': { title: 'Daily medicine for two weeks', go: 'Do it',
    why: 'When a pharmacy is shut or a road is flooded, medicine taken every day is the one thing that cannot be improvised. What counts is its lowest point: what is left on the day before you restock.',
    how: ['{step}', 'Ask your doctor or pharmacist how far ahead you may keep it. Restock before you run low, not when you run out.', 'Keep a written list of each medicine and dose, and some of it in a grab bag.'],
    proof: 'Each daily medicine never falls under 14 days, or under all your prescriber allows.' },
  '60:pets': { title: 'Pet food for two weeks', go: 'Add pet food',
    why: 'Pet food is the first thing to sell out, and animals do badly on a sudden change of food.',
    how: ['{step}', 'Keep the kind they already eat, and use the oldest first.', 'Log it under Pets with how many days one pack feeds one animal.'],
    proof: 'Food for each pet covers 14 days.' },
  '50:water': { title: 'Water for a week', go: 'Log water',
    why: 'A week is past what most cuts last, and it is where bottles alone stop being the easy answer: water is heavy and takes room. The app asks first how much your home can hold, and never asks for more than that.',
    how: ['{step}', 'Large sealed containers of 5 or 10 L take less room than small bottles.', 'Keep it low, spread out and out of the sun. A litre weighs a kilogram.'],
    proof: 'Drinking water covers 7 days with the taps and the power off, or your home holds all it can.' },
  '50:limit': { title: 'How much water your home can hold', go: 'Answer',
    why: 'The app never asks you to store more water than your home can hold. So far it has assumed 3 days and a reserve, which a week goes past. Only you know the real figure.',
    how: ['{step}', 'Count the space you would really give it: under a bed, a wardrobe floor, a store room.', 'If a week does not fit, the app looks for other ways: containers to fill, a way to make water safe, a safe house.'],
    proof: 'You have said how many litres your home can hold.' },
  '50:more': { title: 'Somewhere for the rest', go: 'Open Places',
    why: 'Your home holds all the water it can and it is short of a week. A place cannot do more than its ceiling, so the rest of the week has to be somewhere else you can reach.',
    how: ['{step}', 'Add the place under Places, and say how you would get there.', 'Log what is kept there with that place as its location. It is not counted at home.'],
    proof: 'A safe house you can reach holds enough for the days your home cannot cover.' },
  '50:food': { title: 'Food for a week', go: 'Add food',
    why: 'Over a week the fridge is long gone and the shops may be shut. From a week up, food is counted at the full ration, because a short ration is a way to get through days, not weeks.',
    how: ['{step}', 'Buy what your household already eats, so it gets used and replaced.', 'Food that needs cooking only counts for the days you have a way to cook it.'],
    proof: 'Food covers 7 days at the Normal ration, with enough protein.' },
  '50:power': { title: 'Phone power for a week', go: 'Add power',
    why: 'A week of news, calls and light is more than a couple of power banks hold. This counts phones and one light only.',
    how: ['{step}', 'A power station, or several power banks, kept charged.', 'Check the charge when the app reminds you.'],
    proof: 'Stored power covers the phones and a light for 7 days.' },
  '50:pets': { title: 'Pet food for a week', go: 'Add pet food',
    why: 'Pet food is the first thing to sell out, and animals do badly on a sudden change of food.',
    how: ['{step}', 'Keep the kind they already eat, and use the oldest first.', 'Log it under Pets with how many days one pack feeds one animal.'],
    proof: 'Food for each pet covers 7 days.' },
  '50:ways': { title: 'A fallback for every job', go: 'Open fallbacks',
    why: 'A week of supplies still fails if the one way you have of using them does. The US Army plans four ways to keep in contact, chosen so that one failure does not take out two. The app borrows that rule for six jobs at home. A week asks for two ways.',
    how: ['{step}', 'Open the board: each job shows the ways you have, and what each one fails with.', 'Two ways that fail together are one way: an electric hob and a kettle both stop with the power.'],
    proof: 'Each of the six jobs has two ways that fail differently.' },
  '30:power': { title: 'Phone power for 3 days', go: 'List a power bank',
    why: 'Your phone is your news, your backup torch and your way to reach family. It has to last the whole cut.',
    how: ['{step}', 'Keep it charged, and check it when the app reminds you.'],
    proof: 'Stored power covers the phones for 3 days.' },
};
