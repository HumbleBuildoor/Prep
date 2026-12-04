// Pets: count them like people.
// Pure, like calc.js: no DOM and no storage, so it can be tested in Node.
//
// The number of the page is the days to the first thing that runs out for the animals: their food, their water, litter for
// cats, and medicine where one of them takes it. Every count comes from the household's own packs: how many days one pack lasts
// one animal is on the pack's own form. The app names no pet medicine and gives no dose. Water is the home's own water, which
// is already fitted to each animal.
//
// The page shows only for a household with animals.

import { dayCheck, LINE } from './three.js';

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const n0 = v => Math.max(0, Math.round(num(v) || 0));
const str = v => String(v ?? '').trim();
/** A gap in whole days, as a step says it: rounded like the number on the page, and never less than one. */
const more1 = gap => { const n = Math.max(1, Math.round(gap)); return `${n} more ${n === 1 ? 'day' : 'days'}`; };

/** The days a stock of pet-days lasts n animals; null when there are no animals of that kind, or no pack says how long it lasts. */
export const shareDays = (petDays, n) => (n0(n) > 0 && num(petDays) !== null && petDays > 0 ? petDays / n0(n) : null);
/**
 * Medicine, in days: the packs of one name are added up, and the first name to run out is the figure. packs: [{ name, days }],
 * days being what one pack holds for the animal that takes it, times the packs. Null when no pack says how long it lasts.
 */
export function medDays(packs) {
  const by = new Map();
  for (const p of packs || []) { const d = num(p && p.days); if (d === null || d <= 0) continue; const k = str(p.name).toLowerCase() || '?'; by.set(k, (by.get(k) || 0) + d); }
  return by.size ? Math.min(...by.values()) : null;
}
/**
 * The supplies of the animals, in days: { lines: [{ id, name, days (null: none logged, or no pack says how long it lasts), add }],
 * first (the line that runs out first; an unlogged line comes before any other), days (its days, or null) }.
 * c: { dogs, cats, dogFood, catFood, litter (pet-days logged at home), meds (bool: one takes medicine), med (medDays), water (the
 * home's days of water, or null) }.
 */
export function supplies(c) {
  const x = c || {}, dogs = n0(x.dogs), cats = n0(x.cats), lines = [];
  if (dogs) lines.push({ id: 'dogfood', name: 'Dog food', days: shareDays(x.dogFood, dogs), add: 'padd:dogfood' });
  if (cats) lines.push({ id: 'catfood', name: 'Cat food', days: shareDays(x.catFood, cats), add: 'padd:catfood' });
  if (dogs + cats) lines.push({ id: 'water', name: 'Water', days: num(x.water), add: 'add-water' });
  if (cats) lines.push({ id: 'litter', name: 'Litter', days: shareDays(x.litter, cats), add: 'padd:litter' });
  if (x.meds && dogs + cats) lines.push({ id: 'petmed', name: 'Medicine', days: num(x.med), add: 'padd:petmed' });
  const first = lines.slice().sort((p, q) => (p.days === null ? -1 : p.days) - (q.days === null ? -1 : q.days))[0] || null;
  return { lines, first, days: first && lines.every(l => l.days !== null) ? first.days : null };
}

/**
 * Pets as checks (js/three.js). c: what supplies() takes, and { carriers (carriers and leads logged), papers (vaccination records
 * are to hand), card (the animals are on the plan card: two places that take them, the vet), said: { id: true } }.
 */
export function checks(c) {
  c = c || {};
  const said = c.said || {}, dogs = n0(c.dogs), cats = n0(c.cats), n = dogs + cats, S = supplies(c), car = n0(c.carriers), lack = Math.max(0, n - car);
  if (!n) return [];
  const say = (id, band, name, miss, more) => ({ id, band, name, ok: !!said[id], miss, go: `tsay:pets:${id}`, ...more });
  const line = (l, target, band, more) => dayCheck(l.days, target, { id: `p${l.id}${target}`, band, name: `${l.name} for ${target === LINE ? 'two weeks' : target === 30 ? 'a month' : 'three months'}`, go: l.add,
    ...(l.days === null ? { miss: l.id === 'water' ? 'log the water you store' : `log their ${l.name.toLowerCase()}, and how long a pack lasts` }
      : l.days < target ? { cta: `${l.name}: ${more1(target - l.days)}` } : {}), ...more });
  return [
    ...S.lines.map(l => line(l, LINE, 'ess', { group: 'days', groupName: 'Two weeks for every animal' })),
    { id: 'pc', band: 'ess', group: 'carry', groupName: 'A carrier each', name: 'A carrier or a lead for each animal', ok: lack === 0, share: Math.min(1, car / n), fig: `${Math.min(car, n)} of ${n}`, miss: lack === 1 ? 'one more carrier or lead' : `${lack} more carriers or leads`,
      go: 'addgear:carry:petcarrier', box: { need: String(n), have: String(car), miss: String(lack), add: ['Add a carrier or lead', 'addgear:carry:petcarrier'] } },
    say('calm', 'ess', cats ? 'Each one goes in without a fight' : 'Each one walks on its lead, tag on', cats ? 'leave the carrier out, and feed them in it' : 'a tagged collar, and a lead they know', { group: 'carry', groupName: 'A carrier each' }),
    { id: 'pp', band: 'ess', group: 'papers', groupName: 'Papers', name: 'Vaccination record, chip number and a photo of you together, in a zip bag', ok: !!c.papers, miss: 'their papers and a photo of you together, in a zip bag', go: 'tsay:pets:papers' },
    { id: 'pl', band: 'ess', group: 'places', groupName: 'Two places that take them', name: 'Two places that take them, and the vet, on the plan card', ok: !!c.card, miss: 'write two places that take them on the plan card', go: 'plancard', cta: 'Put your pets on the plan card' },
    ...S.lines.filter(l => l.id !== 'water').map(l => line(l, 30, 'longer')),
    say('carrier2', 'backup', 'A second carrier, or a pillowcase set aside', 'a spare carrier, or a pillowcase kept with the bags'),
    say('person', 'backup', 'A named person who would take them', 'ask one person who would take them in'),
    say('cage', 'gear', 'A fold-flat cage that holds the animal, its tray and its bowls', 'a fold-flat cage for a long stay'),
    say('petaid', 'gear', 'A pet first-aid kit', 'a first-aid kit for the animals'),
    ...(cats ? [say('tray', 'gear', 'A travel tray a cat has used at home', 'a small tray, tried at home')] : []),
    ...S.lines.filter(l => l.id !== 'water').map(l => line(l, 90, 'grail')),
    say('chip', 'grail', 'The chip registered and the tag on', 'register the chip, and put the tag on'),
    say('drilled', 'grail', 'The animals have done the door drill', 'run the door drill with them in their carriers'),
  ];
}

/** What only the household can say, as a question and the word for yes. */
export const SAY = {
  calm: ['Does each animal go into its carrier, or onto its lead, without a fight?', 'They do'],
  papers: ['Vaccination record, chip number and a photo of you with each animal: in a zip bag, with the grab bags?', 'In the bag'],
  carrier2: ['A second carrier, or a pillowcase set aside with the bags?', 'We have one'],
  person: ['Is there one named person who has said they would take the animals in?', 'There is'],
  cage: ['A fold-flat cage that holds the animal, its tray and its bowls?', 'We have one'],
  petaid: ['A first-aid kit for the animals?', 'We have one'],
  tray: ['A small travel tray, and has a cat used it at home?', 'Used'],
  chip: ['Is each chip registered to you, and each tag on?', 'Yes'],
  drilled: ['Have the animals done the timed door drill, in their carriers?', 'They have'],
};
export const NOTES = {
  days: 'Count them like people: food, water, litter and medicine in days. One pack’s days for one animal is on the pack’s own form.',
  carry: 'The carrier is a habit, not a box. Keep it out, and feed them in it, so that it is a normal place.',
  papers: 'Papers decide who lets you in. A photo of you together shows the animal is yours if you are split up.',
  places: 'Most shelters and many hotels refuse animals. Find two places that take them now, and write their numbers down.',
};
/** Lines worth knowing. cats, dogs: which of them the household has. */
export function know(c) {
  const x = c || {}, out = [];
  if (n0(x.cats)) out.push(['Litter', 'Litter is the thing owners forget. With indoor cats and none, a home turns dirty fast.'], ['Cats', 'Cats go by car, in a carrier. Never loose, and never on foot.']);
  if (n0(x.dogs)) out.push(['Dogs', 'A dog can walk out with you, on a lead with a tag on.']);
  out.push(['Carriers', 'Keep them in one place, near the way out.'], ['Heat', 'Shade, water and a cool floor. Never leave an animal in a parked car.'], ['Drill', 'Put the animals in the timed door drill.']);
  return out;
}
