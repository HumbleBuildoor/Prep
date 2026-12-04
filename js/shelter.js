// Shelter: nights you can sleep with the mains off.
// Pure, like calc.js: no DOM and no storage, so it can be tested in Node.
//
// The kit follows what stops sleep where the household lives. In heat it is a fan and, where mosquitoes carry disease, a net for
// each bed, and one cool room: cool the person, not the room. In cold it is bedding for each person and one room that holds
// the warmth. Everywhere it is a sheet, cord and tape for after a break. The household says which nights it has; until it does,
// the app reads it from the climate it already holds, and says that it did.
//
// The number of the page is the nights the fans run. It is no new sum: it is the days of Power, once a fan is listed among what
// the household keeps on, from the fan's own label and the power it has stored. In a cold home nothing runs out, so the page
// has no number and opens on its standing.
//
// Nothing here is a rule about heat against smoke or haze: that is a safety rule, and it waits for its own careful pass.

import { dayCheck, LINE } from './three.js';

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const n0 = v => Math.max(0, Math.round(num(v) || 0));
const lackOf = (n, one, many) => (n === 1 ? one : `${n} ${many}`);
/** A gap put in days, said in nights. */
const nightly = t => String(t || '').replace(/ day more$/, ' night more').replace(/ days more$/, ' nights more');

/** What stops sleep at home with the mains off: the household's own word. */
export const NIGHTS = [['hot', 'Heat'], ['cold', 'Cold'], ['both', 'Both, by season'], ['none', 'Neither']];
/**
 * The app's reading until the household says: the high of its hottest month, in °C. At HOT_C or above the nights are read as
 * hot; at COLD_C or under, as cold. Between the two the app does not guess, and asks. Both figures are the app's own.
 */
export const HOT_C = 30, COLD_C = 18;
/**
 * The app's own reading of the nights: 'hot', 'cold' or '' (it cannot tell).
 * k: { id (a climate picked by hand: tropic, dry, mild, cold), hot (the high of the hottest month) }. heat: the interview's answer
 * to whether the home stays bearable without power ('hot' when it does not).
 */
export function reading(k, heat) {
  const c = k || {}, hot = num(c.hot);
  if (heat === 'hot') return 'hot';
  if (c.id === 'cold') return 'cold';
  if (hot === null) return '';
  return hot >= HOT_C ? 'hot' : hot <= COLD_C ? 'cold' : '';
}
/** The kit for a household: { hot, cold, by: 'said' | 'read' | '' }. What it said wins over what the app reads. */
export function kitFor(said, read) {
  const v = NIGHTS.some(n => n[0] === said) ? said : '', r = v || read || '';
  return { hot: r === 'hot' || r === 'both', cold: r === 'cold' || r === 'both', by: v ? 'said' : read ? 'read' : '' };
}
/** A night with the mains off counts for a year, like the drills at home. */
export const FRESH_DAYS = 365;

/**
 * Shelter as checks (js/three.js). c: {
 *   hot, cold (the kit, from kitFor), beds (beds slept in), heads (people), fans (battery or USB fans logged at home), fanListed
 *   (a fan is among what the household keeps on), nights (the days of Power when a fan is listed; else null), nets, dengue ('yes',
 *   'no', or '' when not said), tarp, cord, tape (logged at home), bedding (blankets and sleeping bags), foil (emergency
 *   blankets), solar (a panel that refills), night (a night was slept with the mains off, within a year), fanTier, netTier,
 *   tarpTier, bedTier (the tier of the best one, by its facts), aircon (an air conditioner is among what is kept on), station
 *   (the tier of the best power station), said: { id: true } (what only the household can say) }.
 */
export function checks(c) {
  c = c || {};
  const said = c.said || {}, beds = Math.max(1, n0(c.beds) || 1), heads = Math.max(1, n0(c.heads) || 1), fans = n0(c.fans), nets = n0(c.nets), bedding = n0(c.bedding), foil = n0(c.foil);
  const each = (id, group, groupName, name, have, need, one, many, go, add, more) => { const lack = Math.max(0, need - have);
    return { id, band: 'ess', group, groupName, name, ok: lack === 0, share: Math.min(1, have / need), fig: `${Math.min(have, need)} of ${need}`, miss: lackOf(lack, one, many), go,
      box: { need: String(need), have: String(have), miss: String(lack), add: [add, go] }, ...more }; };
  const one = (id, name, have, miss, go, add) => ({ id, band: 'ess', group: 'cover', groupName: 'After a break', name, ok: have > 0, miss, go, box: { need: '1', have: String(Math.min(1, have)), miss: have > 0 ? '0' : '1', add: [add, go] } });
  const say = (id, band, name, miss, more) => ({ id, band, name, ok: !!said[id], miss, go: `tsay:shelter:${id}`, ...more });
  const out = [];
  if (c.hot) {
    out.push({ id: 'sfm', band: 'low', group: 'fan', groupName: 'A fan for each bed', name: 'A mains fan on your stored power', ok: !!c.fanListed, go: 'poweruse' });
    out.push(each('sf', 'fan', 'A fan for each bed', 'A fan that runs without the mains, for each bed', fans, beds, 'one more battery fan', 'more battery fans', 'addgear:shelter:fan', 'Add a battery fan'));
    const n = dayCheck(c.fanListed ? c.nights : null, LINE, { id: 'sn14', group: 'nights', groupName: 'Two weeks of fan nights', name: 'Your fans run for two weeks on your stored power', go: c.fanListed ? 'addpower' : 'poweruse',
      miss: c.fanListed ? '' : 'list your fan in what you keep on', cta: c.fanListed ? '' : 'List your fan in what you keep on' });
    out.push({ ...n, fig: n.fig.replace(/ d$/, ' nights'), miss: nightly(n.miss) });
    // A net is what lets the window open at night. Where the household says no mosquito-borne disease occurs, it is better gear, not the line.
    out.push({ ...each('snet', 'net', 'A net for each bed', 'A mosquito net with no holes, for each bed', nets, beds, 'one more net', 'more nets', 'addgear:shelter:net', 'Add a mosquito net'), band: c.dengue === 'no' ? 'gear' : 'ess' });
  }
  if (c.cold) out.push(each('sbd', 'bed', 'Bedding for the coldest night', 'A blanket or sleeping bag for each person', bedding, heads, 'one more blanket', 'more blankets', 'addgear:shelter:blanket', 'Add a blanket or sleeping bag'));
  out.push(say('room', 'ess', c.hot && c.cold ? 'One room picked to sleep in, for the heat and for the cold' : c.hot ? 'Your coolest room picked, and slept in' : c.cold ? 'One room picked to hold the warmth' : 'One room picked to sleep in',
    c.hot ? 'pick your coolest room: the least afternoon sun, and a cross-breeze' : c.cold ? 'pick one small room, and sleep there together' : 'pick the room you would all sleep in', { group: 'room', groupName: 'One room' }));
  out.push(one('scs', 'A sheet or tarp that covers your largest window', n0(c.tarp), 'a plastic sheet or tarp', 'addgear:shelter:tarp', 'Add a sheet or tarp'));
  out.push(one('scc', 'Cord to tie it', n0(c.cord), 'cord', 'addgear:tools:cord', 'Add cord'));
  out.push(one('sct', 'Wide tape', n0(c.tape), 'wide tape', 'addgear:tools:tape', 'Add tape'));
  out.push({ id: 'snt', band: 'ess', group: 'night', groupName: 'A night tried', name: 'One night slept with the mains off', ok: !!c.night, miss: c.hot ? 'sleep one night with the mains off, and time your fan' : 'sleep one night with the mains off',
    go: 'tsay:shelter:night' });
  if (c.hot) {
    const m = dayCheck(c.fanListed ? c.nights : null, 30, { id: 'sn30', band: 'longer', name: 'A month of fan nights', go: c.fanListed ? 'addpower' : 'poweruse', miss: c.fanListed ? '' : 'list your fan in what you keep on' });
    out.push({ ...m, fig: m.fig.replace(/ d$/, ' nights'), miss: nightly(m.miss) });
    out.push({ id: 'slp', band: 'longer', name: 'A solar panel that puts back by day what the fans use at night', ok: !!c.solar, miss: 'a folding solar panel', go: 'ways:charge' });
    out.push({ id: 'sbf', band: 'backup', name: 'A spare fan, on cells you stock', ok: fans > beds, fig: `${fans} for ${beds} ${beds === 1 ? 'bed' : 'beds'}`, miss: 'one fan more than your beds', go: 'addgear:shelter:fan' });
    out.push(say('spray', 'backup', 'A spray bottle and a hand fan', 'a spray bottle and a hand fan, kept where you sleep'));
    out.push(say('coolplace', 'backup', 'A cooler place with its own power, named ahead', 'name the cooler place you would take someone at risk'));
    out.push({ id: 'sgf', band: 'gear', name: 'A fan that runs a night on one charge', ok: n0(c.fanTier) >= 3, miss: fans ? 'the hours of your fan on its lowest speed' : 'a fan with its hours stated', go: 'gear:shelter' });
    if (c.dengue !== 'no') out.push({ id: 'sgn', band: 'gear', name: 'A fine-mesh or treated net', ok: n0(c.netTier) >= 3, miss: nets ? 'the mesh of your net, or whether it is treated' : 'a treated net', go: 'gear:shelter' });
    out.push(say('shade', 'gear', 'Shade on the glass that takes the sun', 'cover the glass that takes the afternoon sun'));
  }
  if (c.cold) {
    out.push({ id: 'sbo', band: 'backup', name: 'A foil blanket for each person', ok: foil >= heads, fig: `${Math.min(foil, heads)} of ${heads}`, miss: lackOf(Math.max(0, heads - foil), 'one more foil blanket', 'more foil blankets'), go: 'addgear:shelter:foil' });
    out.push(say('warmplace', 'backup', 'A warmer place, named ahead', 'name the warmer place you would take someone at risk'));
    out.push({ id: 'sgb', band: 'gear', name: 'A sleeping bag with a tested comfort figure', ok: n0(c.bedTier) >= 3, miss: bedding ? 'the comfort figure of your sleeping bag' : 'a sleeping bag with a tested comfort figure', go: 'gear:shelter' });
  }
  out.push({ id: 'sgt', band: 'gear', name: 'A tarp built to hold: reinforced bands or eight tie points', ok: n0(c.tarpTier) >= 3, miss: n0(c.tarp) ? 'the facts of your tarp' : 'a tarp with reinforced tie points', go: 'gear:shelter' });
  if (c.hot) {
    out.push({ id: 'sxa', band: 'grail', name: 'One room your own power can hold cool for as long as the sun shines', ok: !!c.aircon && n0(c.station) >= 5,
      miss: c.aircon ? 'a station that a day of sun refills' : 'a small air conditioner, listed in what you keep on', go: c.aircon ? 'gear:power' : 'poweruse' });
    out.push(say('sealed', 'grail', 'Shaded glass, sealed gaps and a purifier with a spare filter', 'shade, sealed gaps and an air purifier for that room'));
  }
  if (c.cold) out.push(say('draught', 'grail', 'A tested sleeping bag each, in a room sealed against draughts', 'seal the draughts of the room you sleep in', { ok: !!said.draught && n0(c.bedTier) >= 3 }));
  return out;
}

/** What only the household can say, as a question and the word for yes. */
export const SAY = {
  room: ['Have you picked the one room you would all sleep in, and slept there?', 'We have'],
  night: ['Have you slept one night with the mains off: no socket, no air-con?', 'We have'],
  spray: ['A spray bottle and a hand fan, kept where you sleep?', 'We have them'],
  coolplace: ['Is there a cooler place with its own power you would take someone at risk, and have you named it?', 'Named'],
  warmplace: ['Is there a warmer place you would take someone at risk, and have you named it?', 'Named'],
  shade: ['Is the glass that takes the afternoon sun covered: a blind, a film, a sheet outside?', 'Covered'],
  sealed: ['Shaded glass, sealed gaps and an air purifier with a spare filter, in the room you sleep in?', 'All three'],
  draught: ['Is the room you sleep in sealed against draughts?', 'Sealed'],
};
/** A note for a row's own sheet: what the row means, in a line or two. */
export const NOTES = {
  fan: 'Cool the person, not the room. A fan on damp skin does the job for a small share of the power an air conditioner takes.',
  nights: 'The nights are the days of Power: your fan’s own label against the power you have stored. List the fan in what you keep on, and the number is yours.',
  net: 'A net is what lets you open the window. Night air is free cooling, and where mosquitoes carry disease it is only safe under a net. If none does where you live, say so on Health, and the net is no longer on the line.',
  bed: 'Bedding first. One small room, slept in together, holds the warmth of the people in it.',
  room: 'One room. The least afternoon sun and a cross-breeze in heat; the smallest room, with the door shut, in cold.',
  cover: 'For after a break: a window gone, a leak. Tape does not protect glass before a storm. Stay away from windows.',
  night: 'One night turns your fan’s hours from a claim into a number, and shows what the room is missing.',
};
/** Lines worth knowing before they are needed. hot, cold: which of them apply. The app's own words; no rule on smoke or haze yet. */
export function know(kit) {
  const k = kit || {}, out = [];
  if (k.hot) out.push(['By day', 'Cover the glass that takes the sun. Lights and electronics off. No cooking in the hot hours.'], ['At night', 'Open up when the air outside is cooler. Nets down.'],
    ['The fan', 'Wet the skin, then use the fan. In very hot air a fan alone stops helping: water on the skin does the work. Drink before you are thirsty.']);
  if (k.cold) out.push(['Never', 'No stove, grill or generator indoors for heat. The gas they make has no smell.']);
  out.push(['At risk', 'People over 65, infants, pregnant women, and anyone with a heart, lung or kidney condition. Know the place you would take them.'], ['Storm', 'Bring in what is on the balcony. Stay away from glass.']);
  return out;
}
