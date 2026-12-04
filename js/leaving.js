// Leaving: out of the door in the time you drilled.
// Pure, like calc.js: no DOM and no storage, so it can be tested in Node.
//
// Staying is the default, and the rest of the app is built for it. Leaving is three rules and one number:
//   STAY       unless home is the danger, or a trigger you wrote has fired
//   GO EARLY   to a named place, by a route you know
//   BE QUICK   out of the door in the time you drilled
// The number is the minutes of the household's own door drill (js/proof.js). Nothing here turns the app's figures into a
// trigger: what would make a household leave is its own list, in its own words, on the plan card.
//
// Most of what the page reads is already known: the bags and what is in them (the rank "Ready to leave"), the car and its
// tank, the place, the ways to get there. What only the household can say is asked once and kept with its settings.

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const n0 = v => Math.max(0, Math.round(num(v) || 0));

/** The three rules, in the order they are read. */
export const RULES = [
  { id: 'stay', name: 'Stay', short: 'unless home is the danger', what: 'Unless home is the danger, or a trigger you wrote has fired.' },
  { id: 'early', name: 'Go early', short: 'to a named place', what: 'To a named place, by a route you know.' },
  { id: 'quick', name: 'Be quick', short: 'in the time you drilled', what: 'Out of the door in the time you drilled.' },
];

// ---------- the weight of a bag ----------
/** A packed bag against the body that carries it: aim for AIM of body weight or less, and never more than MAX. */
export const BAG_AIM = 0.15, BAG_MAX = 0.20;
const r1 = v => Math.round(v * 10) / 10;
/** What a bag may weigh for a body of kg: { aim, max } in kg, or null when the weight is not known. */
export function bagBand(kg) { const k = num(kg); return k !== null && k >= 30 && k <= 300 ? { aim: r1(k * BAG_AIM), max: r1(k * BAG_MAX) } : null; }
/** Where a weighed bag stands: 'none' (not weighed), 'heavy' (over the limit for the body), 'ok' (under it, or the body's weight is not known). */
export function bagState(bagKg, bodyKg) {
  const b = num(bagKg), band = bagBand(bodyKg);
  return b === null || b <= 0 ? 'none' : band && b > band.max + 1e-9 ? 'heavy' : 'ok';
}
/**
 * The bags of the adults, weighed: { rows: [{ kg, band, state }], weighed, heavy, ok }. ok: every adult's bag is weighed, and none is
 * over its limit. bags: the weights said, one for each adult. bodies: each adult's own weight, where the app knows it.
 */
export function bagsRead(bags, bodies, adults) {
  const n = Math.max(1, n0(adults) || 1), rows = Array.from({ length: n }, (_, i) => { const kg = num((bags || [])[i]), body = num((bodies || [])[i]); return { kg: kg !== null && kg > 0 ? kg : null, band: bagBand(body), state: bagState(kg, body) }; });
  const weighed = rows.filter(r => r.state !== 'none').length, heavy = rows.filter(r => r.state === 'heavy').length;
  return { rows, weighed, heavy, of: n, ok: weighed === n && heavy === 0 };
}

// ---------- the shut-down list ----------
/** What to do on the way out, for the door: short enough to read with a bag on. */
export const SHUTDOWN = ['Unplug small appliances.', 'Leave the fridge on, unless a flood is coming.', 'Shut off water, gas and power only if there is damage, or you are told to.', 'Lock up. Leave a note that says where you went.'];

/**
 * Leaving as checks (js/three.js). c: {
 *   adults, bags (grab bags listed as places), packHave, packOf (what the rank asks of the bags: held, and asked), packGo (where
 *   the first thing missing from a bag is added), door (the bags are kept by the door), weigh (bagsRead), carried (each bag has
 *   been carried for an hour), place (a place to go is named), triggers (the household's triggers are written on the plan card),
 *   ways (the ways to get there that count), wayTip (what would add one), byCar (one of them is the car), tank (it is kept above
 *   half), carGo (where the car's answers are), drill (the door drill is in date), minutes (its time), stocked (something is
 *   stored at the place), fuel (spare fuel is stored safely), places (places to go that are listed), gethome (a get-home bag is
 *   listed), carKit (the car carries its full kit), paperMap, drybag (logged), said: { id: true } }.
 */
export function checks(c) {
  c = c || {};
  const said = c.said || {}, adults = Math.max(1, n0(c.adults) || 1), bags = n0(c.bags), lack = Math.max(0, adults - bags), w = c.weigh || { weighed: 0, heavy: 0, of: adults, ok: false };
  const ess = (id, group, groupName, name, ok, miss, go, more) => ({ id, band: 'ess', group, groupName, name, ok: !!ok, miss, go, ...more });
  const say = (id, band, name, miss, more) => ({ id, band, name, ok: !!said[id], miss, go: `tsay:leaving:${id}`, ...more });
  const packOf = n0(c.packOf), packHave = Math.min(packOf, n0(c.packHave));
  const out = [
    { id: 'lbm', band: 'low', group: 'bag', groupName: 'A bag each', name: 'One bag for everyone', ok: bags > 0 && lack > 0, go: 'places' },
    ess('lb1', 'bag', 'A bag each', 'A grab bag for each adult', lack === 0, lack === 1 ? 'one more grab bag' : `${lack} more grab bags`, 'places', { share: Math.min(1, bags / adults), fig: `${Math.min(bags, adults)} of ${adults}`,
      box: { need: String(adults), have: String(bags), miss: String(lack), add: ['Add a grab bag', 'places'] } }),
    ess('lb3', 'bag', 'A bag each', 'Three days in the bags: water, food, a light, phone power', bags > 0 && packOf > 0 && packHave === packOf, bags ? 'three days in each bag' : 'a bag to pack', c.packGo || 'places',
      { share: packOf ? packHave / packOf : 0 }),
    ess('lbd', 'bag', 'A bag each', 'Kept by the door you leave through', c.door, 'hang the bags by the door you leave through', 'tsay:leaving:door'),
    ess('lbw', 'bag', 'A bag each', 'Each bag weighed, and light enough to carry', w.ok, w.heavy ? (w.heavy === 1 ? 'one bag is too heavy for who carries it' : `${w.heavy} bags are too heavy for who carries them`) : 'weigh each packed bag', 'bagweigh',
      { share: w.of ? (w.weighed - w.heavy) / w.of : 0 }),
    ess('lbc', 'bag', 'A bag each', 'Each of you has carried yours for an hour', c.carried, 'walk for an hour with your bag on', 'tsay:leaving:carried'),
    ess('lp', 'place', 'A place to go', 'One named place, and the people there have said yes', c.place && said.agreed, c.place ? 'ask the people there, and hear a yes' : 'name one place you would go', c.place ? 'tsay:leaving:agreed' : 'ask40:c40-place'),
    ess('lr', 'place', 'A place to go', 'Two routes there, saved offline on each phone', said.routes, 'save two routes there on each phone', 'tsay:leaving:routes'),
    ess('lt', 'triggers', 'Your triggers', 'What would make you leave, written on the plan card', c.triggers, 'write what would make you leave', 'plancard', { cta: 'Write your triggers on the plan card' }),
    ess('lw', 'way', 'Your way out', 'A way to get there that works today', n0(c.ways) >= 1, c.wayTip || 'say how you would get there', 'ways:leave'),
    ...(c.byCar ? [ess('lwt', 'way', 'Your way out', 'The tank never under half', c.tank, 'refill at half a tank', c.carGo || 'situation:vehicle')] : []),
    ess('ls', 'shut', 'The shut-down list', 'The shut-down list, by the door', said.shut, 'put the shut-down list by the door', 'shutdown'),
    ess('ld', 'drill', 'Timed', 'The door drill, timed and in date', c.drill, 'run the door drill, and time it', 'proof:door', { fig: c.drill && num(c.minutes) !== null ? `${n0(c.minutes)} min` : '' }),
    { id: 'lls', band: 'longer', name: 'Supplies already at the place', ok: !!c.stocked, miss: 'store water and food at the place you would go', go: 'situation:places' },
    ...(c.byCar ? [{ id: 'llf', band: 'longer', name: 'Spare fuel, stored safely and never inside the cabin', ok: !!c.fuel, miss: 'spare fuel in a container made for it', go: c.carGo || 'situation:vehicle' }] : []),
    { id: 'lk2', band: 'backup', name: 'A second place, in another direction', ok: n0(c.places) >= 2 || !!said.place2, miss: 'a second place, in another direction', go: 'tsay:leaving:place2' },
    { id: 'lkw', band: 'backup', name: 'A second way to travel', ok: n0(c.ways) >= 2, miss: c.wayTip || 'a second way to get there', go: 'ways:leave' },
    { id: 'lkg', band: 'backup', name: 'A get-home bag, at work or in the car', ok: !!c.gethome, miss: 'a bag kept where you spend your days', go: 'places' },
    ...(c.byCar ? [{ id: 'lgc', band: 'gear', name: 'A full car kit: tyre repair, a jump starter, tools, a triangle', ok: !!c.carKit, miss: 'the rest of the car kit', go: c.carGo || 'situation:vehicle' }] : []),
    { id: 'lgm', band: 'gear', name: 'A paper map with your routes marked', ok: !!c.paperMap, miss: 'a paper map of your area', go: 'addgear:comms:map' },
    { id: 'lgd', band: 'gear', name: 'Dry bags for what must stay dry', ok: !!c.drybag, miss: 'a dry bag, or zip bags inside your bag', go: 'addgear:carry:drybag' },
    say('home2', 'grail', 'A second home, stocked: its own water and two weeks of supplies', 'a place of your own, stocked ahead'),
    say('move2', 'grail', 'One tank away by two routes, and the move drilled twice a year', 'drill the whole move, twice a year'),
  ];
  return out;
}

/** What only the household can say, as a question and the word for yes. */
export const SAY = {
  door: ['Are the grab bags kept by the door you leave through?', 'By the door'],
  carried: ['Has each of you walked for an hour with your own bag on?', 'We have'],
  agreed: ['Have the people at that place said yes?', 'They have'],
  routes: ['Two routes there, saved offline on each phone, and driven or walked once?', 'Saved'],
  place2: ['Is there a second place, in another direction, where you would be let in?', 'There is'],
  home2: ['A second home that is already stocked: its own water, and two weeks of supplies?', 'We have one'],
  move2: ['Is it one tank away by two routes, and do you drill the whole move twice a year?', 'Yes'],
};
/** A note for a row's own sheet. */
export const NOTES = {
  bag: 'Minutes, not gear. The bag hangs by the door you leave through, and it is light enough to carry for an hour.',
  place: 'Leaving mostly means a relative’s or a friend’s home. Agree it on a calm day, with the people who live there.',
  triggers: 'Decide on a calm day. Leave when staying is riskier than the trip, and in a slow crisis go early, while you still can.',
  way: 'One way that works today. If it is the car: the tank never under half.',
  shut: 'A short list by the door, read with the bag already on.',
  drill: 'Say go, start a timer, and stop it when everyone is outside with everything. Pets too.',
};
export const KNOW = [
  ['Default', 'Staying is the plan. Leave when home is the danger, or a trigger you wrote has fired.'],
  ['Early', 'In a slow crisis, go early, while roads and fuel still work.'],
  ['Weight', 'Aim for a bag of 15% of your body weight or less. Never more than 20%.'],
  ['Papers', 'Papers, cash and medicine live in the bag, not in a drawer.'],
  ['Fuel', 'Spare fuel is never stored inside the car’s cabin.'],
];
