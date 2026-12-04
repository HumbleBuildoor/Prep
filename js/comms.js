// Comms: hearing the news, reaching each other and finding the way when the networks are down.
// Pure, like calc.js: no DOM and no storage, so it can be tested in Node.
//
// The number of the page is the jobs covered of three, each by a way that needs no network and no mains:
//   HEAR    a radio that runs with no mains
//   REACH   the plan card on paper, and a place to meet
//   FIND    maps saved on the phones, or a map on paper
// Under it the page reads in three parts like every pillar (js/three.js). Nothing here names a country's stations, bands or
// emergency number: a household tunes its own stations and writes them down, and types the number where it lives. Two-way
// radios carry one plain warning: check your local licence rules. The law only warns.
//
// The plan card is the household's own words: numbers, places, who does what. It is kept like a medical card (on this phone,
// or with the household's settings when it is shared) and is never sent to an online AI. What the app's checks read is not
// the card but five flags the card sets when it is saved, so that every device of the household sees the same line.

const str = v => String(v ?? '').trim();
const num = v => { const n = typeof v === 'number' ? v : parseFloat(v); return Number.isFinite(n) ? n : 0; };
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(String(v || ''));
const dayNum = d => { const [y, m, x] = d.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, x) / 86400000); };

/** The three jobs, in the order they are read. */
export const JOBS = [{ id: 'hear', name: 'Hear', what: 'The news, with no network' }, { id: 'reach', name: 'Reach', what: 'Each other, with no network' }, { id: 'find', name: 'Find', what: 'The way, with no network' }];
/** A drill with the phones off, and a card that has been checked, each count for a year: the app's own step, like the drills at home. */
export const FRESH_DAYS = 365;
/** Whether a day is within the last year. Never for a day that is missing, or after today. */
export const fresh = (date, today) => isDate(date) && isDate(today) && date <= today && dayNum(today) - dayNum(date) <= FRESH_DAYS;

// ---------- the plan card ----------
export const MAX_PEOPLE = 8, MAX_STATIONS = 4;
/**
 * An empty card. people: [{ name, number }]. stations: [{ name, freq }]. Everything else is a line or two of the household's own
 * words. triggers (what would make it leave) and pets (two places that take the animals, the vet) are read by Leaving and Pets; they
 * are not among the five parts Comms counts.
 */
export const blankCard = () => ({ people: [], emergency: '', near: '', far: '', contactName: '', contactNumber: '', jobs: '', other: '', triggers: '', pets: '', stations: [], printed: false, shared: false, updated: '' });
/** A card with nothing but what can be kept: trimmed, cut to length, rows with nothing in them dropped. */
export function cleanCard(c) {
  const x = c && typeof c === 'object' ? c : {}, line = (v, n) => str(v).slice(0, n);
  const rows = (list, a, b, max) => (Array.isArray(list) ? list : []).map(r => ({ [a]: line(r && r[a], 60), [b]: line(r && r[b], 40) })).filter(r => r[a] || r[b]).slice(0, max);
  return { people: rows(x.people, 'name', 'number', MAX_PEOPLE), emergency: line(x.emergency, 40), near: line(x.near, 120), far: line(x.far, 120), contactName: line(x.contactName, 60), contactNumber: line(x.contactNumber, 40),
    jobs: line(x.jobs, 400), other: line(x.other, 400), triggers: line(x.triggers, 400), pets: line(x.pets, 400), stations: rows(x.stations, 'name', 'freq', MAX_STATIONS), printed: !!x.printed, shared: !!x.shared, updated: isDate(x.updated) ? x.updated : '' };
}
/**
 * What a card holds, as the five flags the page reads: { numbers (a number for someone, and the emergency number), places (a
 * place to meet near home and one outside the area), contact (a far contact, with a number), jobs (who texts whom and who
 * fetches whom), stations (a station written down), filled (how many of the five), printed }.
 */
export function cardFlags(card) {
  const c = cleanCard(card), f = { numbers: c.people.some(p => p.number) && !!c.emergency, places: !!c.near && !!c.far, contact: !!c.contactName && !!c.contactNumber, jobs: !!c.jobs, stations: c.stations.some(s => s.name || s.freq) };
  return { ...f, filled: Object.values(f).filter(Boolean).length, of: 5, printed: c.printed };
}
/** The first thing a card still lacks, in a few words; '' when it holds all five. */
export function cardLack(card) {
  const f = cardFlags(card), c = cleanCard(card);
  return !c.people.some(p => p.number) ? 'a phone number for each of you' : !c.emergency ? 'the emergency number where you live' : !f.places ? (c.near ? 'a place to meet outside your area' : 'a place to meet near home')
    : !f.contact ? 'a far contact, with a number' : !f.jobs ? 'who texts whom, and who fetches whom' : !f.stations ? 'your radio stations' : '';
}
/** The card as lines for paper: [[label, text]], leaving out what is empty. */
export function cardLines(card) {
  const c = cleanCard(card), out = [];
  for (const p of c.people) out.push([p.name || 'Number', p.number]);
  if (c.emergency) out.push(['Emergency', c.emergency]);
  if (c.near) out.push(['Meet near home', c.near]);
  if (c.far) out.push(['Meet outside our area', c.far]);
  if (c.contactName || c.contactNumber) out.push(['Far contact', [c.contactName, c.contactNumber].filter(Boolean).join(' · ')]);
  if (c.jobs) out.push(['Who does what', c.jobs]);
  if (c.other) out.push(['School or work plan', c.other]);
  if (c.triggers) out.push(['We leave when', c.triggers]);
  if (c.pets) out.push(['Our animals', c.pets]);
  if (c.stations.length) out.push(['Radio', c.stations.map(s => [s.name, s.freq].filter(Boolean).join(' ')).join(' · ')]);
  return out;
}
/** The line every card carries: a text gets through a busy network when a call does not. */
export const CARD_RULE = 'Text first: a text gets through when a call does not. If nothing gets through, go to the meeting place.';

// ---------- the drill ----------
export const DRILL = { name: 'Phones off', title: 'An evening with the phones off', takes: 'One evening',
  how: ['Pick an evening. Every phone goes into flight mode for three hours.', 'Get the news on your radio: find the stations on your card.', 'Each of you reaches the near meeting place by your own way, with the card in hand.',
    'Back home, write on the card what was missing.'],
  safe: 'Tell someone outside the home before you start. A real emergency ends the drill.' };

// ---------- the three parts ----------
/**
 * The jobs covered: { hear, reach, find, n }. Each by a way that needs no network and no mains.
 * c: what the app can see and what the household has said (see checks).
 */
export function jobs(c) {
  const x = c || {}, j = { hear: !!x.radio, reach: !!x.card && !!x.rally, find: !!x.maps || !!x.paperMap };
  return { ...j, n: [j.hear, j.reach, j.find].filter(Boolean).length };
}
/**
 * Comms as checks (js/three.js). c: {
 *   radio (a radio that runs with no mains: logged, or said in the interview), carRadio (only the car's), stations (stations are
 *   written on the card), card (key numbers are on paper), rally (a place to meet is agreed), far (a far contact), whoDoes (each
 *   knows their jobs), maps (offline maps are saved on the phones), paperMap (a map on paper is logged), whistles, heads, drill
 *   (the phones-off drill is in date), banks, phones (power banks, and the phones kept going), cells (spare cells for the radio
 *   are logged), cardFresh (the card was checked within a year), walkie, mesh (two-way radios, by kind), sparePhone, sat (a
 *   satellite messenger or satellite internet is logged), licence (a radio licence in date), said: { id: true } (what only the
 *   household can say) }.
 */
export function checks(c) {
  c = c || {};
  const said = c.said || {}, heads = Math.max(1, Math.round(num(c.heads)) || 1), wh = Math.max(0, Math.round(num(c.whistles))), lack = Math.max(0, heads - wh), phones = Math.max(1, Math.round(num(c.phones)) || 1), banks = Math.max(0, Math.round(num(c.banks)));
  const ess = (id, group, groupName, name, ok, miss, go, more) => ({ id, band: 'ess', group, groupName, name, ok: !!ok, miss, go, ...more });
  return [
    { id: 'chc', band: 'low', group: 'hear', groupName: 'Hear', name: 'The car radio', ok: !!c.carRadio, go: 'gear:comms' },
    ess('chr', 'hear', 'Hear', 'A radio that runs with no mains', c.radio, 'a radio that runs on cells', 'gear:comms'),
    ess('chs', 'hear', 'Hear', 'Your stations, tuned and written down', c.stations, 'tune your news stations, and write them on the card', 'plancard'),
    ess('crc', 'reach', 'Reach', 'The plan card, on paper', c.card, 'fill in the plan card, and put it on paper', 'plancard', { cta: 'Fill in the plan card' }),
    ess('crm', 'reach', 'Reach', 'Two places to meet', c.rally, 'a place to meet near home, and one outside your area', 'plancard'),
    ess('crf', 'reach', 'Reach', 'A far contact you would both call', c.far, 'someone outside your area you would both call', 'plancard'),
    ess('crj', 'reach', 'Reach', 'Who texts whom, and who fetches whom', c.whoDoes, 'say who texts whom, and who fetches whom', 'plancard'),
    ess('cfm', 'find', 'Find', 'Offline maps saved on each phone', c.maps, 'save your city and your routes as offline maps', 'csay:maps'),
    ess('csw', 'signal', 'Signal', 'A whistle for each person', lack === 0, lack === 1 ? 'one more whistle' : `${lack} more whistles`, 'gear:comms', { share: Math.min(1, wh / heads), fig: `${Math.min(wh, heads)} of ${heads}` }),
    ess('cdr', 'drill', 'A night tried', 'An evening with the phones off', c.drill, 'run the phones-off drill', 'cdrill'),
    { id: 'clb', band: 'longer', name: 'A power bank for each phone', ok: banks >= phones, fig: `${Math.min(banks, phones)} of ${phones}`, miss: banks >= phones - 1 && banks > 0 ? 'one more power bank' : 'a power bank for each phone', go: 'addpower' },
    { id: 'clc', band: 'longer', name: 'Spare cells for the radio', ok: !!c.cells, miss: 'spare cells that fit your radio', go: 'gear:power' },
    { id: 'cly', band: 'longer', name: 'The card checked this year', ok: !!c.cardFresh, miss: 'read the card through, and save it again', go: 'plancard' },
    { id: 'cbm', band: 'backup', name: 'A map of your area on paper', ok: !!c.paperMap, miss: 'a paper map, with your routes marked', go: 'gear:comms' },
    { id: 'cbw', band: 'backup', name: 'Two-way radios', ok: !!c.walkie || !!c.mesh, miss: 'two-way radios. Check your local licence rules', go: 'csay:walkie' },
    { id: 'cgr', band: 'gear', name: 'A radio that charges by crank or sun, with shortwave', ok: !!said.crank, miss: 'a radio with a crank or a panel, and shortwave', go: 'csay:crank' },
    { id: 'cgp', band: 'gear', name: 'A spare phone, charged and switched off', ok: !!c.sparePhone, miss: 'a spare phone, kept charged', go: 'gear:comms' },
    { id: 'cxs', band: 'grail', name: 'A satellite messenger or satellite internet, with its plan paid', ok: !!c.sat && !!said.satplan, miss: c.sat ? 'say its plan is paid' : 'a satellite messenger', go: c.sat ? 'csay:satplan' : 'gear:comms' },
    { id: 'cxl', band: 'grail', name: 'A licensed radio operator at home', ok: !!c.licence, miss: 'a radio licence, logged with your classes', go: 'proof:skills' },
    { id: 'cxm', band: 'grail', name: 'Mesh radios for the family', ok: !!c.mesh, miss: 'mesh radios. Check your local rules', go: 'csay:mesh' },
  ];
}
/** A note for a row's own sheet: what the row means, in a line or two. */
export const NOTES = {
  hear: 'When phones and internet are down, a radio is the only news. Tune your local FM news stations now, and write them on the card: nobody remembers a frequency in the dark.',
  reach: 'One card, on paper, printed or written by hand, for each of you: the numbers, two places to meet, one far contact. A text gets through when a call does not.',
  find: 'Maps saved on the phone work with no network. Save your city and your routes while you have a connection.',
  signal: 'A whistle carries further than a voice, and for longer.',
  drill: 'One evening shows what the card and the radio are missing.',
};
/** The plain warning two-way radios carry everywhere: the law differs by country, and the app only warns. */
export const LICENCE_NOTE = 'Two-way radios: check your local licence rules before you transmit. Listening is free almost everywhere. The app only warns.';
