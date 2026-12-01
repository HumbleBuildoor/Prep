// The loadout: what each adult carries and wears. Core is the bare essentials, enough to pull through a day away from home.
// Above it the steps show how far a loadout can go: every slot filled is the ceiling. Nothing here holds a rank back.
// Pure functions, so they can be tested in Node. A thing is filled by a real piece of gear, which is an item marked as carried by that
// adult (the app finds those), or by a tick. The ticks are settings.loadout: one list of thing ids for each adult, in order.
// Cash, documents and personal medicine are ticks and nothing more. A tick on anything else was made before pieces could be
// picked: it still counts, so no step is lost, and the page asks for the real piece.

/** The slots of an operator, head to toe, then what is carried. */
export const SLOTS = [['head', 'Head'], ['eyes', 'Eyes'], ['face', 'Face'], ['hands', 'Hands'], ['body', 'Body'], ['feet', 'Feet'], ['wrist', 'Wrist'],
  ['pockets', 'Pockets'], ['tool', 'Tool'], ['medical', 'Medical'], ['carry', 'Carry']].map(([id, name]) => ({ id, name }));
/** The steps, lowest first. Step 1 is what the app asks of everyone; the rest is the ceiling. */
export const STEPS = ['', 'Core', 'Ready', 'Kitted', 'Fully decked out'];
/** Each thing: the slot it fills and the step it belongs to. needs: 'class' counts only once a bleeding-control class is in date. */
export const ITEMS = [
  ['light', 'pockets', 1, 'A light'], ['power', 'pockets', 1, 'Phone power'], ['cash', 'pockets', 1, 'Some cash'],
  ['water', 'carry', 2, 'Water bottle'], ['mask', 'face', 2, 'Mask'], ['whistle', 'pockets', 2, 'Whistle'], ['papers', 'carry', 2, 'ID copy and key numbers'], ['meds', 'medical', 2, 'Plasters and your medicine'],
  ['gloves', 'hands', 3, 'Work gloves'], ['eyes', 'eyes', 3, 'Eye protection'], ['shoes', 'feet', 3, 'Sturdy shoes'], ['outfit', 'body', 3, 'Tough outfit and rain shell'], ['tool', 'tool', 3, 'Multitool'], ['lighter', 'pockets', 3, 'Lighter'],
  ['hat', 'head', 4, 'Cap or hat'], ['watch', 'wrist', 4, 'Watch'], ['radio', 'carry', 4, 'Pocket radio'], ['pen', 'pockets', 4, 'Pen and paper'], ['tq', 'medical', 4, 'Tourniquet and dressing', 'class'],
].map(([id, slot, tier, name, needs]) => ({ id, slot, tier, name, needs: needs || '' }));

/** The things that are a tick and not a piece of gear: nothing to photograph, and nothing to know by brand. */
export const TICKS = ['cash', 'papers', 'meds'];
export const isTick = id => TICKS.includes(id);

/**
 * One adult's loadout: { step, slots, filled, next, has, via }.
 *   via(id) how a thing is filled: 'item' by a real piece, 'tick' by a tick, '' when it is not
 *   held    the ids of the things this adult has a real piece for
 *   step    the highest step whose things, and those of every step below, are all carried (0 to 4)
 *   slots   [{ id, name, items, have, of, full }]      filled   how many slots are full
 *   next    the things of the next step still missing      has(id)   whether a thing counts
 * trained: someone holds a bleeding-control class in date. A tourniquet ticked without one is shown, and does not count.
 */
export function read(ticks, trained, held) {
  const mine = Array.isArray(ticks) ? ticks : [], real = Array.isArray(held) ? held : [], via = id => (real.includes(id) ? 'item' : mine.includes(id) ? 'tick' : '');
  const has = id => { const it = ITEMS.find(x => x.id === id); return !!it && !!via(id) && (it.needs !== 'class' || !!trained); };
  let step = 0;
  for (let n = 1; n < STEPS.length; n++) { if (ITEMS.filter(x => x.tier === n).every(x => has(x.id))) step = n; else break; }
  const slots = SLOTS.map(s => { const items = ITEMS.filter(x => x.slot === s.id), have = items.filter(x => has(x.id)).length; return { ...s, items, have, of: items.length, full: have === items.length }; });
  return { step, slots, filled: slots.filter(s => s.full).length, next: step < 4 ? ITEMS.filter(x => x.tier === step + 1 && !has(x.id)) : [], has, via };
}

/**
 * The household's loadouts: one for each adult, and the step they all reach. An adult with no list of their own takes the
 * household's older answer about what is carried every day (legacy), so nothing is ticked twice. heldBy: for each adult, the ids
 * of the things they have a real piece for.
 */
export function household(lists, adults, legacy, trained, heldBy) {
  const n = Math.max(1, Math.round(Number(adults) || 1)), each = Array.from({ length: n }, (_, i) => read(Array.isArray((lists || [])[i]) ? lists[i] : legacy, trained, (heldBy || [])[i]));
  const step = Math.min(...each.map(x => x.step)), worst = each.reduce((a, b) => (b.step < a.step || (b.step === a.step && b.next.length > a.next.length) ? b : a));
  return { each, step, worst, filled: Math.min(...each.map(x => x.filled)) };
}

/** An adult's list with one thing ticked or unticked. */
export const toggle = (ticks, id) => { const mine = (Array.isArray(ticks) ? ticks : []).filter(x => ITEMS.some(i => i.id === x)); return !ITEMS.some(i => i.id === id) ? mine : mine.includes(id) ? mine.filter(x => x !== id) : mine.concat(id); };

// ---------- tiers: how good each piece is ----------
// Every thing has a ladder. Its rungs run from Improvised (something else doing the job), through Basic (a piece made for the
// job: the essentials line), Rated (a published rating you can read on the piece or its box) and Pro (one more capability), to
// Grail (the best of its kind). A tier is a test, never a price or a brand. A ladder ends where real gains end, so not every
// ladder reaches Grail: a slot at the top of its own ladder is maxed, and counts for every higher set.
// Nothing here holds a rank back, and the steps above are untouched. A piece logged before tiers has no rung, and reads as Basic.
// A word on names: in ITEMS above, `tier` is the step a thing belongs to. From here on, a tier is how good a piece is.

/** The tiers by number. 0 is an empty slot. */
export const TIERS = ['', 'Improvised', 'Basic', 'Rated', 'Pro', 'Grail'];
/** The essentials line: a piece made for the job. */
export const BASIC = 2;
/** Where a thing is carried. Worn is on the figure; pockets and the day bag are trays. */
export const LAYERS = [['worn', 'Worn'], ['pockets', 'Pockets'], ['bag', 'Day bag']].map(([id, name]) => ({ id, name }));

// A rung: { id, tier, name, test, needs, flag, none }. needs: 'class' or 'licence' counts only once that is held. flag: 'sat' works
// only where a satellite service covers, 'region' what qualifies differs by country. none: the rung is what a person falls back on
// with nothing carried (their voice, their phone, bare hands): it says what an empty slot means, and is not a piece to pick. A ladder: { id, name, tag, layer, zone, core, needs, flag, src, rungs, max }. tag is the short name on its tile: the part of the
// body for what is worn. Its own needs is for a
// piece with no rung. Its flag: 'blade' a bladed piece carries a warning for public places, 'flight' airline rules apply.
// src is [who, link] for the page the rated rungs rest on, or null where the tests are the app's own.
const rg = (tier, id, name, test, extra) => ({ id, tier, name, test, needs: '', flag: '', none: false, ...extra });
const ld = (id, name, layer, zone, core, src, rungs, extra) => ({ id, name, tag: zone ? zone.charAt(0).toUpperCase() + zone.slice(1) : name, layer, zone, core, needs: '', flag: '', src, ...extra, rungs, max: rungs[rungs.length - 1].tier });
const S_NPS = ['US National Park Service, Ten Essentials', 'https://www.nps.gov/articles/10essentials.htm'];
const S_UPF = ['ARPANSA, sun protective clothing', 'https://www.arpansa.gov.au/understanding-radiation/radiation-sources/more-radiation-sources/sun-protection-clothing'];
const S_ARMY = ['Knapik and Reynolds, Load carriage in military operations', 'https://apps.dtic.mil/sti/pdfs/ADA330082.pdf'];
const S_FDMA = ['Check sheet on the site of Japan’s Fire and Disaster Management Agency, items to carry at all times', 'https://www.fdma.go.jp/relocation/bousai_manual/e/too/pdf/carry.pdf'];

/** The ladder of every thing, in the order the page shows them: what is worn head to toe, then the pockets, then the day bag. */
export const LADDERS = [
  ld('hat', 'Hat', 'worn', 'head', false, S_UPF, [
    rg(1, 'cap', 'Any cap, or a towel', 'Shades part of the face'),
    rg(2, 'brim', 'Hat with a brim all round, or a cap with a neck flap', 'Shades face, ears and neck'),
    rg(3, 'upf', 'Sun hat with a UPF tag', 'Tag reads UPF 50 or 50+'),
    rg(4, 'stay', 'Rated, and built to stay on', 'Chin cord, packs flat, dries fast')]),
  ld('eyes', 'Eyewear', 'worn', 'eyes', false, ['All About Vision, safety glasses', 'https://www.allaboutvision.com/eye-care/safety/safety-glasses/'], [
    rg(1, 'everyday', 'Everyday glasses or sunglasses', 'Not built to take a hit'),
    rg(2, 'wrap', 'Wraparound sunglasses', 'Covers the sides; the label says it blocks UV'),
    rg(3, 'z87', 'Safety glasses marked Z87+', 'Passed a quarter-inch steel ball at 150 feet per second'),
    rg(4, 'sealed', 'Rated, and sealed', 'Foam seal or goggle against dust and smoke, anti-fog, clear and dark lenses'),
    rg(5, 'ballistic', 'Military ballistic eyewear with a prescription insert', 'The maker states a military ballistic rating')]),
  ld('mask', 'Mask', 'worn', 'face', true, ['US EPA, protect yourself from wildfire smoke and ash', 'https://www.epa.gov/wildfires/protect-yourself-wildfire-smoke-and-ash'], [
    rg(1, 'loose', 'Loose mask with ear loops', 'Does not seal to the face'),
    rg(2, 'n95', 'Respirator marked N95, KN95 or FFP2, sealed in its pack', 'Its class filters at least 94 to 95% of test particles'),
    rg(3, 'straps', 'NIOSH N95 or P100 with two head straps', 'Seal checked on your own face'),
    rg(4, 'hood', 'Fire escape hood to EN 403, type M', 'Covers smoke, carbon monoxide and other fire gases; single use')]),
  ld('neck', 'Neck wrap', 'worn', 'neck', false, S_UPF, [
    rg(1, 'collar', 'Shirt collar', 'Covers little', { none: true }),
    rg(2, 'bandana', 'Cotton bandana or scarf', 'Sun, dust and sweat; a sling or pad in a pinch'),
    rg(3, 'upf', 'Neck gaiter with a UPF tag', 'Tag reads UPF 50 or 50+')]),
  ld('outfit', 'Outfit', 'worn', 'torso', false, S_NPS, [
    rg(1, 'clothes', 'What you are wearing', 'Wet in the first shower', { none: true }),
    rg(2, 'poncho', 'Packable poncho or rain jacket in the bag', 'Keeps rain off for the walk home'),
    rg(3, 'shell', 'Rain shell with taped seams, plus a UPF 50+ layer', 'Waterproof figure and UPF printed on the tags'),
    rg(4, 'seen', 'Rated, plus seen and dry', 'Reflective panel; spare dry layer in a dry bag'),
    rg(5, 'three', 'Three-layer breathable shell', 'Comfort in long rain')]),
  ld('gloves', 'Gloves', 'worn', 'hands', false, ['ANSI, hand protection classification (ANSI/ISEA 105)', 'https://blog.ansi.org/ansi/ansi-isea-105-2024-hand-protection-classification/'], [
    rg(1, 'bare', 'Bare hands', 'Cut by the first broken glass', { none: true }),
    rg(2, 'work', 'Leather or coated work gloves that fit', 'Grip and scrape protection'),
    rg(3, 'cut', 'Gloves with a cut level printed on them', 'ANSI A1 to A9, or EN 388 A to F. For glass and sheet metal: ANSI A4 or higher'),
    rg(4, 'usable', 'Rated, and usable', 'Touchscreen tips, knuckle padding, fine enough to tie a knot; a nitrile pair for first aid')]),
  ld('watch', 'Watch', 'worn', 'wrist', false, ['Federation of the Swiss Watch Industry, water resistance of watches', 'https://www.fhs.swiss/eng/resistancy.html'], [
    rg(1, 'phone', 'Phone clock', 'Time dies with the phone', { none: true }),
    rg(2, 'any', 'Any watch that runs without the phone', 'Keeps time for months on its own cell'),
    rg(3, 'tough', 'Diver-grade or shock-resistant watch', 'Marked 100 m (10 bar) or more; readable in the dark'),
    rg(4, 'sensor', 'Sensor or GPS watch', 'Compass, barometer and altimeter, or GPS with track-back; long battery or solar'),
    rg(5, 'sat', 'Satellite watch', 'Sends an SOS with no phone and no mobile signal', { flag: 'sat' })]),
  ld('shoes', 'Shoes', 'worn', 'feet', false, S_ARMY, [
    rg(1, 'open', 'Sandals, heels or slippers', 'Cannot walk far over debris'),
    rg(2, 'closed', 'Closed shoes and socks', 'You could walk your get-home distance in them'),
    rg(3, 'walked', 'Proven on a real walk', 'You have walked that distance in them'),
    rg(4, 'socks', 'Rated, plus a sock system and protection', 'Thin synthetic liner under a thick wool sock; spare socks; safety shoes at the desk where debris is likely'),
    rg(5, 'resole', 'Boots that can be resoled', 'The sole can be replaced when it wears out')]),
  ld('bag', 'Day bag', 'worn', 'back', false, S_ARMY, [
    rg(1, 'tote', 'Tote, handbag or plastic bag', 'One hand is busy'),
    rg(2, 'pack', 'Any backpack or sling that closes', 'Both hands free'),
    rg(3, 'strap', 'Pack with a padded back and a chest or hip strap', 'Load sits close and stays put; rain cover or water-resistant fabric'),
    rg(4, 'plain', 'Rated, plus fast and plain', 'Quick-access pocket, inner organisation, a look that does not shout gear'),
    rg(5, 'premium', 'Pro, in premium fabric with lifetime repair', 'The maker promises to repair it for life')]),
  ld('light', 'Light', 'pockets', '', true, ['Streamlight, ANSI/PLATO FL1 ratings', 'https://streamlight.com/docs/default-source/ansi-documents/ansistandards_2018.pdf'], [
    rg(1, 'phone', 'Phone torch', 'Drains the device you call for help with', { none: true }),
    rg(2, 'torch', 'Any pocket or keychain torch', 'Lights a stairwell; charged or with a spare cell'),
    rg(3, 'fl1', 'Torch with FL1 figures on the box and a water rating', 'Lumens, run time and beam distance stated; splash-proof or better'),
    rg(4, 'headlamp', 'Rated, plus hands-free', 'A headlamp, a low mode for long run time, USB-C or common cells'),
    rg(5, 'premium', 'Pro, in a premium build', 'Titanium or copper body, high colour-rendering LED, runs on two cell types')]),
  ld('power', 'Power', 'pockets', '', true, ['IATA, guidance to operators on power banks (2026)', 'https://www.iata.org/contentassets/90f8038b0eea42069554b2f4530f49ea/guidance-to-operators---power-banks.pdf'], [
    rg(1, 'cable', 'Cable only', 'Needs a working socket'),
    rg(2, 'bank', 'Power bank that refills the phone once, with its cable', 'Tested: takes your phone from low to full'),
    rg(3, 'wh', 'Capacity printed in watt-hours, 100 Wh or less', 'Flies in carry-on with no approval'),
    rg(4, 'fast', 'Rated, plus fast and complete', 'USB-C fast charging, two outputs, wall plug and short cables')], { flag: 'flight' }),
  ld('cash', 'Cash', 'pockets', '', true, ['De Nederlandsche Bank, cash in your emergency kit', 'https://www.dnb.nl/en/payments/cash-in-your-emergency-kit/'], [
    rg(1, 'cards', 'Cards and e-wallet only', 'Useless when terminals are down', { none: true }),
    rg(2, 'notes', 'Cash on you, in small notes', 'Covers a few days of basics; the amount is yours to set'),
    rg(3, 'split', 'Split and hidden', 'Two places; one is a money belt, neck pouch or hidden pocket'),
    rg(4, 'dry', 'Rated, and kept dry', 'Notes in a waterproof sleeve; a third reserve in the bag')]),
  ld('whistle', 'Whistle', 'pockets', '', true, S_FDMA, [
    rg(1, 'voice', 'Your voice', 'Fails in minutes', { none: true }),
    rg(2, 'pealess', 'Any pealess whistle on the keys', 'Works wet; you have blown it once'),
    rg(3, 'rescue', 'Rescue whistle with a stated loudness', 'The maker states the decibels; lanyard or clip')]),
  ld('tool', 'Tool', 'pockets', '', false, S_NPS, [
    rg(1, 'keys', 'Keys and coins', 'Opens a tin badly', { none: true }),
    rg(2, 'keychain', 'Keychain tool', 'Scissors, screwdriver, opener, tweezers'),
    rg(3, 'pliers', 'Pliers multitool with locking tools', 'Tools lock open; the maker gives a long warranty'),
    rg(4, 'kit', 'Rated, plus a pocket repair kit', 'Bit set, tape wrapped on a card, cord, zip ties'),
    rg(5, 'premium', 'Pro, in premium steel or titanium', 'The maker names the steel grade; a finer build, the same job')], { flag: 'blade' }),
  ld('lighter', 'Fire', 'pockets', '', false, S_NPS, [
    rg(1, 'none', 'Nothing carried', 'No flame', { none: true }),
    rg(2, 'gas', 'Disposable gas lighter', 'Lights first time'),
    rg(3, 'wet', 'Fire that works wet', 'Stormproof matches in a sealed case, or a lighter in a waterproof case, plus tinder'),
    rg(4, 'second', 'Rated, plus a second way', 'Ferro rod and tinder tabs'),
    rg(5, 'metal', 'Refillable metal lighter built to last decades', 'Fuel, flint and wick can all be replaced')]),
  ld('pen', 'Pen and paper', 'pockets', '', false, null, [
    rg(1, 'phone', 'Phone notes', 'Gone when the phone is', { none: true }),
    rg(2, 'pen', 'Any pen, and a card with your key phone numbers', 'Numbers readable without a phone'),
    rg(3, 'wet', 'Writes when wet', 'Pencil or pressurised-ink pen, waterproof paper'),
    rg(4, 'marker', 'Rated, plus a permanent marker', 'Marks bags, doors and tape')], { tag: 'Pen' }),
  ld('water', 'Water', 'bag', '', true, ['US CDC, water treatment when hiking, camping or travelling', 'https://cdc.gov/drinking-water/prevention/water-treatment-hiking-camping-traveling.html'], [
    rg(1, 'buy', 'Buy on the way', 'Shops shut, taps dry', { none: true }),
    rg(2, 'bottle', 'Filled bottle, 500 ml or more', 'Refilled this week'),
    rg(3, 'filter', 'Filter bottle or straw with a stated pore size', '0.3 micron absolute or smaller: removes bacteria and parasites, not viruses'),
    rg(4, 'treat', 'Rated, plus disinfectant, or a metal bottle you can boil in', 'Filter, then chlorine dioxide tablets; or a rolling boil for 1 minute')]),
  ld('papers', 'Papers', 'bag', '', true, ['Tokyo Metropolitan Government, Disaster Preparedness Tokyo (2023)', 'https://www.bousai.metro.tokyo.lg.jp/_res/projects/default_project/_page_/001/029/136/tb2023_e_11.pdf'], [
    rg(2, 'copies', 'Copies of key papers and a contact card', 'On you, not only on the phone'),
    rg(3, 'sealed', 'Sealed and backed up', 'Zip bag or waterproof pouch; an encrypted digital copy; a family photo')]),
  ld('meds', 'Medicine', 'bag', '', true, null, [
    rg(2, 'day', 'A day of your own medicine is on you', 'The app never asks what it is'),
    rg(3, 'dry', 'Kept dry and labelled', 'Waterproof case; a written list that you keep')], { tag: 'Meds' }),
  ld('tq', 'First-aid kit', 'bag', '', false, ['Committee on Tactical Combat Casualty Care, limb tourniquet review (2019)', 'https://jsomonline.org/wp-content/uploads/2024/02/2019427Montgomery.pdf'], [
    rg(1, 'belt', 'Belt or cloth', 'Often fails to stop the flow', { none: true }),
    rg(2, 'aid', 'Pocket first-aid kit', 'Plasters, wipes, gauze, tape'),
    rg(3, 'tq', 'Tourniquet from the CoTCCC list, bought from the maker or an authorised seller', 'CAT Gen 7, SOFTT-W, SAM XT, TMT, RMT-T, TX2 or TX3', { needs: 'class' }),
    rg(4, 'kit', 'Rated, plus a full bleeding kit and a current first-aid certificate', 'Pressure bandage, packing gauze, gloves, shears', { needs: 'class' })], { needs: 'class' , tag: 'Aid kit' }),
  ld('radio', 'Radio', 'bag', '', false, S_FDMA, [
    rg(1, 'phone', 'Phone only', 'Silent when the network is down', { none: true }),
    rg(2, 'fm', 'Pocket AM/FM radio with spare cells', 'Receives news with no network'),
    rg(3, 'pair', 'Pair of licence-free two-way radios', 'On your country’s licence-free band, with its approval label', { flag: 'region' }),
    rg(4, 'ham', 'Amateur radio handheld', 'Needs the exam and the licence', { needs: 'licence' }),
    rg(5, 'sat', 'Two-way satellite messenger', 'Sends and receives with no network', { flag: 'sat' })]),
];
/** The eight core things. A set is made of these: every one of them at a tier, or at the top of its own ladder. */
export const CORE = LADDERS.filter(x => x.core).map(x => x.id);
/** A thing's ladder, or null. */
export const ladder = id => LADDERS.find(x => x.id === id) || null;
/** A rung of a thing's ladder by its id, or null: a rung of another ladder is not one of this ladder's. */
export const rungOf = (id, rid) => { const L = ladder(id); return (L && L.rungs.find(r => r.id === rid)) || null; };

/** The rung a thing needs to count for a set: the rung at that tier, or the top of its own ladder when the ladder ends below it. */
export const rungFor = (id, T) => { const L = ladder(id); return (L && L.rungs.find(r => r.tier === Math.min(T, L.max))) || null; };
/** What a set looks like: for each core thing, the rung that set asks for. */
export const setLook = T => CORE.map(id => ({ id, rung: rungFor(id, T) }));
/** The next rung worth going for from a tier: Basic from nothing or from improvised, then one up; null at the top of the ladder. */
export const nextRung = (id, tier) => { const L = ladder(id); return (L && L.rungs.find(r => r.tier > Math.max(Number(tier) || 0, BASIC - 1))) || null; };

/**
 * One slot: { id, tier, max, maxed, via, best, graded, blocked }.
 *   pieces   the real pieces carried here, each with the rung it was graded at (rung), or none
 *   ticked   whether the thing is ticked. Cash, papers and medicine are held by the tick, and a piece only says how they are
 *            carried: without the tick it counts for nothing. A tick on anything else was made before pieces could be picked:
 *            it still counts, as Basic.
 *   proof    { class, licence }: what the household holds. A piece on a rung that needs one waits for it, as a tourniquet does.
 *   tier     the tier of the best piece that counts, 0 when nothing does      via   'item', 'tick' or ''
 *   graded   whether that piece was put on a rung. One that was not reads as Basic, and the page can ask which rung it is.
 *   blocked  what a piece here is waiting for, when one is: 'class' or 'licence'
 */
export function slot(id, pieces, ticked, proof) {
  const L = ladder(id); if (!L) return null;
  const P = proof || {};
  let tier = 0, best = null, blocked = '';
  if (!isTick(id) || ticked) for (const it of Array.isArray(pieces) ? pieces : []) {
    if (!it) continue;
    const r = rungOf(id, it.rung), need = r ? r.needs : L.needs, t = r ? r.tier : BASIC;
    if (need && !P[need]) { blocked = blocked || need; continue; }
    if (t > tier) { tier = t; best = it; }
  }
  let via = best ? 'item' : '';
  if (ticked && tier < BASIC) { if (L.needs && !P[L.needs]) blocked = blocked || L.needs; else { tier = BASIC; via = 'tick'; best = null; } }
  return { id, tier, max: L.max, maxed: tier >= L.max, via, best, graded: !!(best && rungOf(id, best.rung)), blocked };
}

/** Whether a slot reaches a tier: it holds a Basic piece or better, at that tier or at the top of its own ladder. */
const reaches = (s, T) => !!s && s.tier >= BASIC && s.tier >= Math.min(T, s.max);
/**
 * The grade of a loadout, from its slots: { set, goal, have, of, next }.
 *   set    the highest tier every core thing reaches: 2 Basic (essentials covered) to 5 Grail, 0 before that
 *   goal   the next set to work toward, 0 once the Grail set is whole      have, of   core things that reach the goal, of eight
 *   next   the core things still short of the goal
 */
export function grade(slots) {
  const by = Object.fromEntries((slots || []).filter(Boolean).map(s => [s.id, s])), core = CORE.map(id => by[id] || { id, tier: 0, max: ladder(id).max });
  let set = 0;
  for (let T = BASIC; T < TIERS.length; T++) { if (core.every(s => reaches(s, T))) set = T; else break; }
  const goal = set >= TIERS.length - 1 ? 0 : Math.max(BASIC, set + 1), short = goal ? core.filter(s => !reaches(s, goal)) : [];
  return { set, goal, have: core.length - short.length, of: core.length, next: short.map(s => s.id) };
}
/**
 * Coverage: { filled, pinch, of }. A slot is filled by a piece made for the job, Basic or better: every slot filled is fully
 * slotted. pinch counts the slots that only hold something improvised: covered in a pinch, and not filled.
 */
export const coverage = slots => { const all = (slots || []).filter(Boolean); return { filled: all.filter(s => s.tier >= BASIC).length, pinch: all.filter(s => s.tier > 0 && s.tier < BASIC).length, of: LADDERS.length }; };

/**
 * One adult's loadout by ladders: { slots, layers, grade, coverage }. ticks: the adult's list of ticked things. gear: for each
 * thing, the real pieces carried. layers: the three layers, each with its slots in order.
 */
export function kit(ticks, gear, proof) {
  const mine = Array.isArray(ticks) ? ticks : [], g = gear || {}, slots = LADDERS.map(L => slot(L.id, g[L.id], mine.includes(L.id), proof));
  return { slots, layers: LAYERS.map(l => ({ ...l, slots: slots.filter(s => ladder(s.id).layer === l.id) })), grade: grade(slots), coverage: coverage(slots) };
}
