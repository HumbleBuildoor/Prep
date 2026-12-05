// Builds what is sent to Claude for the two advice features, and checks what comes back.
// Nothing here talks to the network: reader.js does that with the owner's own API key.

import { postureOf, washLitres, POSTURES, KIDS } from './water.js';
import { isGear, capLabel, capOf } from './gear.js';
import { deviceWh } from './calc.js';

const line = parts => parts.filter(x => x !== null && x !== undefined && x !== '').join(' | ');

/** One text line per item. The number after # is how Claude refers to the item in its answer. */
export function itemLines(items, kindOf) {
  return items.map((it, i) => line([
    '#' + (i + 1), kindOf(it), it.name, [it.brand, it.model].map(x => String(x || '').trim()).filter(Boolean).join(' '), 'qty ' + (Number(it.qty) || 0),
    it.unitSize ? `${it.unitSize} ${it.unit || ''}`.trim() + ' each' : '',
    it.area === 'food' && it.kcal !== null && it.kcal !== undefined ? `${it.kcal} kcal${it.protein ? `, ${it.protein} g protein` : ''} a pack` : '',
    it.area === 'food' ? (it.needsCooking ? 'needs cooking' : 'no cooking needed') : '',
    it.area !== 'food' && it.cap !== null && it.cap !== undefined ? `${it.area === 'water' && it.type === 'treatment' ? ({ filter: 'a filter (bacteria and parasites, not viruses): filters', tablets: 'tablets or drops (bacteria and viruses, not Cryptosporidium): disinfects', purifier: 'a purifier tested for bacteria, viruses and parasites: makes safe', uv: 'a UV pen (clear water only): makes safe', ro: it.offgrid ? 'a reverse osmosis unit that runs with no mains: makes safe' : 'a reverse osmosis unit that needs the taps (not counted in a cut): treats' }[it.kind] || 'water treatment of a kind not said: treats') : 'gives'} ${it.cap} ${it.capUnit || ''}`.trim() + ' each' : '',
    (it.area === 'fuel' && it.type === 'stove') || (it.area === 'power' && it.type === 'light') || it.area === 'kit'
      ? 'gear' + (it.area === 'kit' && isGear(it) ? ' for ' + capLabel(capOf(it)).toLowerCase() : '') + ', not used up' + (it.tested === true ? ', tried and working' : it.tested === false ? ', not tried yet' : '') : '',
    it.area === 'kit' ? '' : it.bestBefore ? 'best before ' + it.bestBefore : 'no date',
    'kept at ' + (it.location || 'unknown'),
  ])).join('\n');
}

export function context({ settings, locations, scenarioLines, note, today, plan }) {
  const s = settings, p = plan || null;
  return [
    `Today is ${today}.`,
    `Household: ${s.adults} adult(s) (anyone aged 10 or over)${KIDS.filter(k => ((s.kids || {})[k[0]] || 0) > 0).map(k => `, ${(s.kids || {})[k[0]]} × ${k[1].toLowerCase()}`).join('')}, ${s.dogs || 0} dog(s), ${s.cats || 0} cat(s). A child under 10 is counted at its own daily energy need for food, and as a share of an adult for water.`,
    `Their own planning figures, per adult a day, with how far they have chosen to cut back (${POSTURES.find(x => x[0] === postureOf(s))[1]}): ${postureOf(s) === 'bare' ? s.kcalSurvival : s.kcalStandard} kcal, ${s.proteinPerDay} g protein, ` +
      `${s.drinkL ?? 3} L of drinking water (${s.drinkHotL ?? 4} L with the power off or on the move), ${washLitres(s)} L of water for washing and cooking. ` +
      `Washing water can be any clean water. At home, ${s.reserveDays ?? 1} day(s) of sealed drinking water per person is held back and not counted. ` +
      (Number(s.useWh) > 0 ? `At home they plan to use ${Math.round(Number(s.useWh))} Wh of stored power a day in a cut: their own figure, and what the days of power at home are worked out with. Away from home, and for their rank, power is counted for ` : 'Stored power is counted for ') +
      `${s.phones ?? s.adults} phone(s) at ${s.phoneWh ?? 18} Wh each a day (half of that when they cut back to Bare minimum) plus ${s.otherWh ?? 10} Wh for light.`,
    Array.isArray(s.devices) && s.devices.length ? `They have listed the devices they would run from stored power in a cut, each kept on down to a level of cutting back (Bare minimum, Normal or Comfortable) and off below it: ${s.devices.map(d => `${d.name}${Number(d.n) > 1 ? ` × ${d.n}` : ''} (about ${Math.round(deviceWh(d, s))} Wh a day${d.usb ? '' : ' with the tenth that making mains power loses'}, kept on at ${d.keep === 'bare' ? 'Bare minimum' : d.keep === 'comfort' ? 'Comfortable' : 'Basic'}${d.est ? ', watts not yet checked against its label' : ''})`).join('; ')}. The daily figure above is the essentials plus the devices on at their present level.` : '',
    s.fit ? `The food, protein and drinking-water figures above are fitted to this household, not standard rules: worked out from each adult's sex, age and weight${s.climate ? ` and their climate (a hot day of ${s.climate.hotC}°C at ${s.climate.rh}% humidity)` : ''}. On the move, drinking water is counted at ${s.drinkMoveL ?? s.drinkHotL ?? 4} L a person a day.`
      : 'The food and water figures above are standard ones for anyone anywhere. The household can fit them to its own bodies and climate with Fit to you, on the State tab.',
    `For a carried bag they want single items no heavier than ${s.bagMaxG ?? 500} g and water bottles no larger than ${s.bagMaxL ?? 1.5} L.`,
    p && p.store !== undefined && p.store !== null ? `Their home can hold at most ${p.store} L of stored drinking water. That is a hard limit.` : '',
    p ? `The app measures readiness as a rank on a ladder of ten, earned in order. Their rank is ${p.rank}.${p.nextRank ? ` They are ${p.pct}% of the way to ${p.nextRank}, which takes: ${p.nextName}` : ''}${p.mission ? ` Their next step there, in the app's words: ${p.mission}` : ''} Speak of ranks, never of a level out of 100.` : '',
    p && p.places ? `Each thing and each place has a level of its own: ${p.places}. Each grab bag is measured alone, for an equal share of the household. A vehicle and a safe house never hold the rank back, and stock kept at a safe house is not counted at home.` : '',
    'Locations: ' + locations.join(', ') + '.',
    'Scenarios they plan for, with how long the stock they have logged lasts today:',
    scenarioLines,
    note ? 'What the owner says about their locations and situation: ' + note : 'The owner has not described their locations.',
  ].filter(Boolean).join('\n');
}

const COMMON = [
  'Use only the data in the message. Never invent an item, a quantity, a location or a figure.',
  'Any number you state must come from the data given or be simple arithmetic on it. Do not quote outside statistics or guidelines.',
  'If something cannot be judged from the data, say so plainly rather than guessing.',
  'Write in short, plain sentences. No jargon.',
  'Never advise storing more drinking water than the home can hold, when that limit is given. Past it, point to containers they could fill, a way to make water safe, or a source nearby.',
  'Stoves, torches, lanterns and every item marked as gear are owned and used again, with no amount or date to count. Do not report them as missing details. Where a brand and model are given, advice about that piece must fit that exact model; if you are not sure of a fact about it, say so instead of guessing.',
  'When the message gives the rank they are working toward and their next step, what helps that step comes first. Do not ask for a month of supplies from a household still working on three days.',
  'Reply with one JSON object and nothing else.',
].join('\n');

export const PLACE_SYSTEM = [
  'You help a household decide where to keep its emergency supplies across the locations it has listed (for example a home, grab bags, a car).',
  COMMON,
  'Propose moves of items between the listed locations. Each move must make a named scenario last longer, or remove a clear weakness such as all of one need sitting in a single place. Say which in "why".',
  'Go by what the owner says each location is. If they have not said, judge only from which scenario counts that location, and say in the summary that you assumed it.',
  'For a location that is carried: respect the weight and bottle limits, and do not send food that needs cooking unless fuel and a stove are there.',
  'For a location the owner describes as a vehicle or as hot: prefer items that keep well, and add a caution, since you have no temperature data.',
  'Leave an item where it is unless moving it clearly helps. At most 15 moves, most useful first. If nothing should move, return an empty list and say why.',
  'JSON shape: {"summary": "two or three sentences", "moves": [{"item": 12, "qty": 2, "to": "exact location name", "why": "one sentence"}], "cautions": ["..."]}',
  '"item" is the number after # in the list. "qty" is how many units to move and may not exceed what is there.',
].join('\n');

export const REVIEW_SYSTEM = [
  'You review a household\'s emergency stockpile and tell the owner what most deserves attention.',
  COMMON,
  'Look for: needs with nothing logged, the scenario that fails first and why, stock that runs out of date together, too little variety or too much that needs cooking, items with missing details, and anything kept only in one place.',
  'At most 8 findings, most important first. Each needs a concrete next step the owner can take.',
  'Health supplies (medicine, first aid, hygiene) and health answers are tracked in the app and are left out of what you are given, on purpose. Their absence here means nothing: never report them as missing, and do not advise on medicines or doses.',
  'JSON shape: {"summary": "two or three sentences", "findings": [{"priority": "high" | "medium" | "low", "title": "a few words", "detail": "one or two sentences with the figures from the data", "action": "one sentence"}]}',
].join('\n');

const text = (x, max) => (typeof x === 'string' ? x.trim().slice(0, max) : '');

/** Keeps only moves that are possible: a real item, a real and different location, a quantity that exists. */
export function cleanMoves(json, items, locations) {
  const out = [], left = new Map();
  for (const m of Array.isArray(json && json.moves) ? json.moves : []) {
    const it = items[Number(m && m.item) - 1];
    if (!it) continue;
    const to = locations.find(l => l === m.to) || locations.find(l => l.toLowerCase() === String(m.to || '').trim().toLowerCase());
    if (!to || to === it.location) continue;
    const have = left.has(it.id) ? left.get(it.id) : Number(it.qty) || 0;
    const qty = Math.min(have, Math.max(0, Number(m.qty) || 0));
    if (!(qty > 0)) continue;
    left.set(it.id, have - qty);
    out.push({ id: it.id, name: it.name, from: it.location || '', to, qty, why: text(m.why, 300) });
    if (out.length >= 15) break;
  }
  return { summary: text(json && json.summary, 700), moves: out, cautions: (Array.isArray(json && json.cautions) ? json.cautions : []).map(c => text(c, 300)).filter(Boolean).slice(0, 5) };
}

export function cleanReview(json) {
  const findings = (Array.isArray(json && json.findings) ? json.findings : []).map(f => ({
    priority: ['high', 'medium', 'low'].includes(f && f.priority) ? f.priority : 'medium',
    title: text(f && f.title, 80), detail: text(f && f.detail, 500), action: text(f && f.action, 300),
  })).filter(f => f.title || f.detail).slice(0, 8);
  return { summary: text(json && json.summary, 700), findings };
}
