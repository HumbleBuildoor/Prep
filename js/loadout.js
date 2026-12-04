// The loadout: what each adult carries and wears. Every thing has a slot and a ladder of tiers, and a slot is filled by a piece
// made for the job: Essential or better. The core things, each filled, are the Essential set: the everyday carry, enough to pull
// through a day away from home. They are six: a light, phone power, cash, papers, water and a small first-aid kit; and medicine,
// in a household where someone takes it every day. The page shows them first, and the rest of the loadout under them. Above that, the sets and the slots filled show how far a loadout can go. Nothing here holds a
// rank back.
// Pure functions, so they can be tested in Node. A thing is filled by a real piece of gear, which is an item marked as carried by
// that adult (the app finds those), or by a tick. The ticks are settings.loadout: one list of thing ids for each adult, in order.
// Cash, documents and personal medicine are held by a tick, and how they are carried is their tier. A tick on anything else was
// made before pieces could be picked: it still counts, as Essential, and the page asks for the real piece.

import { daysLeft, checkDue, whStored } from './calc.js';
import { CHECK_DAYS, SOON_DAYS } from './todo.js';

/**
 * The things that are a tick and not a piece of gear: nothing to photograph, and nothing to know by brand. A food bar is eaten and
 * replaced, so it is a tick with a date. The first map is on the phone, so the way it is carried is said, rung by rung.
 */
export const TICKS = ['cash', 'papers', 'meds', 'food', 'nav'];
export const isTick = id => TICKS.includes(id);
/** An adult's list with one thing ticked or unticked. Only things that have a ladder stay in it. */
export const toggle = (ticks, id) => { const mine = (Array.isArray(ticks) ? ticks : []).filter(x => !!ladder(x)); return !ladder(id) ? mine : mine.includes(id) ? mine.filter(x => x !== id) : mine.concat(id); };

// ---------- tiers: how good each piece is ----------
// Every thing has a ladder of three tiers, with a Grail above them. Essential is a piece made for the job: the line. Rated is a
// published rating you can read on the piece or its box. Pro is one more capability. Grail is the best of its kind. Under the
// line, makeshift is something else doing the job: it is shown, and it is not a tier. A tier is a test, never a price or a
// brand. A ladder ends where real gains end, so not every ladder reaches Grail: a slot at the top of its own ladder is maxed,
// and counts for every higher set.
// Nothing here holds a rank back. A piece logged before tiers has no rung, and reads as Essential.

/** The tiers by number. 0 is an empty slot. 1 is makeshift: under the line, shown, and not a tier. */
export const TIERS = ['', 'Makeshift', 'Essential', 'Rated', 'Pro', 'Grail'];
/** Makeshift, and the Grail: the two ends of a ladder that are not one of its three tiers. */
export const MAKESHIFT = 1, GRAIL = 5;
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
    rg(5, 'ballistic', 'Military ballistic eyewear, with your prescription if you wear one', 'MIL-PRF-32432 stated, or on the US Army’s approved list (APEL): a fragment test about four times as fast as Z87+')]),
  ld('mask', 'Mask', 'worn', 'face', false, ['US EPA, protect yourself from wildfire smoke and ash', 'https://www.epa.gov/wildfires/protect-yourself-wildfire-smoke-and-ash'], [
    rg(1, 'loose', 'Loose mask with ear loops', 'Does not seal to the face'),
    rg(2, 'n95', 'Respirator marked N95, KN95 or FFP2, sealed in its pack', 'Promises 94 to 95% of test particles. Without NIOSH approval, about 6 in 10 fell short when NIOSH tested them'),
    rg(3, 'straps', 'NIOSH N95 or P100 with two head straps', 'NIOSH approval printed on it; seal checked on your own face'),
    rg(4, 'hood', 'Fire escape hood to EN 403 or ASTM E2952', 'Smoke, carbon monoxide and other fire gases for 15 minutes; single use, sealed and in date'),
    rg(5, 'reusable', 'Pro, plus a reusable half mask', 'A NIOSH-approved half mask with P100 filters and a spare pair, seal checked on your own face: for the days of smoke, ash or dust after')]),
  ld('neck', 'Neck wrap', 'worn', 'neck', false, S_UPF, [
    rg(1, 'collar', 'Shirt collar', 'Covers little', { none: true }),
    rg(2, 'bandana', 'Cotton bandana or scarf', 'Sun, dust and sweat; a sling or pad in a pinch'),
    rg(3, 'upf', 'Neck gaiter with a UPF tag', 'Tag reads UPF 50 or 50+')]),
  ld('outfit', 'Outfit', 'worn', 'torso', false, S_NPS, [
    rg(1, 'clothes', 'What you are wearing', 'Wet in the first shower', { none: true }),
    rg(2, 'poncho', 'Packable poncho or rain jacket in the bag', 'Keeps rain off for the walk home'),
    rg(3, 'shell', 'Rain shell with taped seams, plus a UPF 50+ layer', 'Waterproof figure and UPF printed on the tags'),
    rg(4, 'seen', 'Rated, plus seen and dry', 'Reflective panel; spare dry layer in a dry bag'),
    rg(5, 'three', 'Three-layer breathable shell', 'Three-layer fabric; a waterproof figure of 20,000 mm or more stated; vents under the arms')]),
  ld('gloves', 'Gloves', 'worn', 'hands', false, ['ANSI, hand protection classification (ANSI/ISEA 105)', 'https://blog.ansi.org/ansi/ansi-isea-105-2024-hand-protection-classification/'], [
    rg(1, 'bare', 'Bare hands', 'Cut by the first broken glass', { none: true }),
    rg(2, 'work', 'Leather or coated work gloves that fit', 'Grip and scrape protection'),
    rg(3, 'cut', 'Gloves with a cut level printed on them', 'ANSI A1 to A9, or EN 388 A to F. For glass and sheet metal: ANSI A4 or higher'),
    rg(4, 'usable', 'Rated, and usable', 'Touchscreen tips, knuckle padding, fine enough to tie a knot; a nitrile pair for first aid')]),
  ld('watch', 'Watch', 'worn', 'wrist', false, ['Federation of the Swiss Watch Industry, water resistance of watches', 'https://www.fhs.swiss/eng/resistancy.html'], [
    rg(1, 'phone', 'Phone clock', 'Time dies with the phone', { none: true }),
    rg(2, 'any', 'Any watch that runs without the phone', 'Keeps time for months on its own cell'),
    rg(3, 'tough', 'Diver-grade or shock-resistant watch', 'Marked DIVER’S (each watch tested, ISO 6425) or 100 m (10 bar) or more; readable in the dark'),
    rg(4, 'sensor', 'Sensor or GPS watch', 'Compass, barometer and altimeter, or built-in GPS that leads you back; a battery of 7 days or more, or solar'),
    rg(5, 'sat', 'Satellite watch', 'Sends an SOS with no phone and no mobile signal, with its plan paid up', { flag: 'sat' })]),
  ld('shoes', 'Shoes', 'worn', 'feet', false, S_ARMY, [
    rg(1, 'open', 'Sandals, heels or slippers', 'Cannot walk far over debris'),
    rg(2, 'closed', 'Closed shoes and socks', 'You could walk your get-home distance in them'),
    rg(3, 'walked', 'Proven on a real walk', 'You have walked that distance in them'),
    rg(4, 'socks', 'Rated, plus a sock system and protection', 'Thin synthetic liner under a thick wool sock; spare socks; safety shoes at the desk where debris is likely'),
    rg(5, 'ground', 'Pro, plus built for broken ground', 'A lugged sole that grips wet ground, a toe cap, and a plate or thick midsole underfoot')]),
  ld('bag', 'Day bag', 'worn', 'back', false, S_ARMY, [
    rg(1, 'tote', 'Tote, handbag or plastic bag', 'One hand is busy'),
    rg(2, 'pack', 'Any backpack or sling that closes', 'Both hands free'),
    rg(3, 'strap', 'Pack with a padded back and a chest or hip strap', 'Load sits close and stays put; rain cover or water-resistant fabric'),
    rg(4, 'plain', 'Rated, plus fast and plain', 'Quick-access pocket, inner organisation, a look that does not shout gear'),
    rg(5, 'frame', 'Pro, plus a frame and a hip belt that carry', 'A frame sheet or stays, and a padded hip belt that puts the weight on your hips; tried with your full load')]),
  ld('light', 'Light', 'pockets', '', true, ['Streamlight, ANSI/PLATO FL1 ratings', 'https://streamlight.com/docs/default-source/ansi-documents/ansistandards_2018.pdf'], [
    rg(1, 'phone', 'Phone torch', 'Drains the device you call for help with', { none: true }),
    rg(2, 'torch', 'Any pocket torch or headlamp', 'Lights a stairwell; charged or with a spare cell'),
    rg(3, 'fl1', 'Torch with FL1 figures on the box and a water rating', 'Lumens, run time and beam distance stated; splash-proof or better. FL1 run time ends at a tenth of the first brightness'),
    rg(4, 'headlamp', 'Rated, plus hands-free', 'A headlamp, or a light that clips or stands; a low mode for long nights; USB-C or common cells; a lock so it cannot switch on in the bag'),
    rg(5, 'held', 'Pro, plus brightness that holds', 'Regulated output, by the maker or by a tester’s run-time curve; takes two kinds of cell; rated against a dunking (IPX7 or better) and a drop')]),
  ld('power', 'Power', 'pockets', '', true, ['IATA, guidance to operators on power banks (2026)', 'https://www.iata.org/contentassets/90f8038b0eea42069554b2f4530f49ea/guidance-to-operators---power-banks.pdf'], [
    rg(1, 'cable', 'Cable only', 'Needs a working socket'),
    rg(2, 'bank', 'Power bank that refills the phone once, with its cable', 'Tested: takes your phone from low to full'),
    rg(3, 'wh', 'Capacity printed in watt-hours, 100 Wh or less', 'Flies in carry-on with no approval; its model number is on no open recall list'),
    rg(4, 'fast', 'Rated, plus charges at your devices’ speed', 'USB-C Power Delivery in and out at the watts your devices take; two devices at once; wall plug and short cables'),
    rg(5, 'sealed', 'Pro, sealed and measured', 'Rated against a dunking (IPX7 or better); a run-down by you or a tester gave 80% or more of the printed Wh')], { flag: 'flight' }),
  ld('cash', 'Cash', 'pockets', '', true, ['De Nederlandsche Bank, cash in your emergency kit', 'https://www.dnb.nl/en/payments/cash-in-your-emergency-kit/'], [
    rg(1, 'cards', 'Cards and e-wallet only', 'Useless when terminals are down', { none: true }),
    rg(2, 'notes', 'Cash on you, in small notes', 'Covers a few days of basics; the amount is yours to set'),
    rg(3, 'split', 'Split and hidden', 'Two places; one is a money belt, neck pouch or hidden pocket'),
    rg(4, 'dry', 'Rated, and kept dry', 'Notes in a waterproof sleeve; a third reserve in the bag')]),
  ld('whistle', 'Whistle', 'pockets', '', false, S_FDMA, [
    rg(1, 'voice', 'Your voice', 'Fails in minutes', { none: true }),
    rg(2, 'pealess', 'Any pealess whistle on the keys', 'Works wet; you have blown it once'),
    rg(3, 'rescue', 'Whistle tested to the lifejacket standard', 'ISO 12402-8, or accepted for SOLAS or coastguard lifejackets: a maker’s own decibels are not measured the same way; on a lanyard that breaks away')]),
  ld('tool', 'Tool', 'pockets', '', false, S_NPS, [
    rg(1, 'keys', 'Keys and coins', 'Opens a tin badly', { none: true }),
    rg(2, 'keychain', 'Keychain tool', 'Scissors, screwdriver, opener, tweezers'),
    rg(3, 'pliers', 'Pliers multitool with locking tools', 'Pliers, a blade and drivers; the tools lock open, so none folds onto your hand'),
    rg(4, 'kit', 'Rated, plus a pocket repair kit', 'Bit set, tape wrapped on a card, cord, zip ties'),
    rg(5, 'onehand', 'Pro, plus one-hand tools and cutters you can replace', 'Blade and tools open and lock with one hand; wire cutters that swap out when they chip; a bit driver')], { flag: 'blade' }),
  ld('lighter', 'Fire', 'pockets', '', false, S_NPS, [
    rg(1, 'none', 'Nothing carried', 'No flame', { none: true }),
    rg(2, 'gas', 'Disposable gas lighter', 'Lights first time'),
    rg(3, 'wet', 'Fire that works wet', 'Stormproof matches in a sealed case, or a lighter in a waterproof case, plus tinder'),
    rg(4, 'second', 'Rated, plus a second way', 'Ferro rod and tinder tabs')]),
  ld('pen', 'Pen and paper', 'pockets', '', false, null, [
    rg(1, 'phone', 'Phone notes', 'Gone when the phone is', { none: true }),
    rg(2, 'pen', 'Any pen, and a card with your key phone numbers', 'Numbers readable without a phone'),
    rg(3, 'wet', 'Writes when wet', 'Pencil or pressurised-ink pen, waterproof paper'),
    rg(4, 'marker', 'Rated, plus a permanent marker', 'Marks bags, doors and tape')], { tag: 'Pen' }),
  ld('water', 'Water', 'bag', '', true, ['US CDC, water treatment when hiking, camping or travelling', 'https://cdc.gov/drinking-water/prevention/water-treatment-hiking-camping-traveling.html'], [
    rg(1, 'buy', 'Buy on the way', 'Shops shut, taps dry', { none: true }),
    rg(2, 'bottle', 'Filled bottle, 500 ml or more', 'Refilled this week'),
    rg(3, 'filter', 'Bottle, plus a filter or tablets', 'Stops two of the three kinds of germ: a filter of 0.3 micron or smaller misses viruses; chlorine or iodine tablets miss Cryptosporidium'),
    rg(4, 'treat', 'All three kinds of germ', 'A purifier bottle; a filter, then chlorine dioxide tablets; a UV pen with a pre-filter and a charged battery; or a metal bottle to boil in, 1 minute at a rolling boil'),
    rg(5, 'purifier', 'A purifier that keeps working', 'One step for all three, tested to NSF P231 or P248, the EPA guide standard, or 2 stars or more from the WHO; it can be cleaned in the field, and it shows or stops when it is spent')]),
  ld('papers', 'Papers', 'bag', '', true, ['Tokyo Metropolitan Government, Disaster Preparedness Tokyo (2023)', 'https://www.bousai.metro.tokyo.lg.jp/_res/projects/default_project/_page_/001/029/136/tb2023_e_11.pdf'], [
    rg(2, 'copies', 'Copies of key papers and a contact card', 'On you, not only on the phone'),
    rg(3, 'sealed', 'Sealed and backed up', 'Zip bag or waterproof pouch; an encrypted digital copy; a family photo')]),
  ld('meds', 'Medicine', 'bag', '', false, null, [
    rg(2, 'day', 'A day of your own medicine is on you', 'The app never asks what it is'),
    rg(3, 'dry', 'Kept dry and labelled', 'Waterproof case; a written list that you keep')], { tag: 'Meds' }),
  ld('tq', 'First-aid kit', 'bag', '', true, ['Committee on Tactical Combat Casualty Care, limb tourniquet review (2019)', 'https://jsomonline.org/wp-content/uploads/2024/02/2019427Montgomery.pdf'], [
    rg(1, 'belt', 'Belt or cloth', 'Often fails to stop the flow', { none: true }),
    rg(2, 'aid', 'Pocket first-aid kit', 'Plasters, wipes, gauze, tape'),
    rg(3, 'tq', 'Tourniquet from the CoTCCC list, bought from the maker or an authorised seller', 'CAT Gen 7, SOFTT-W, SAM XT, TMT, RMT-T, TX2 or TX3', { needs: 'class', flag: 'real' }),
    rg(4, 'kit', 'Rated, plus a full bleeding kit and a current first-aid certificate', 'Pressure bandage, packing gauze, gloves, shears', { needs: 'class', flag: 'real' }),
    rg(5, 'hemo', 'Pro, plus gauze that helps blood clot', 'Hemostatic gauze on the CoTCCC list, in date: for a wound where a tourniquet cannot go', { needs: 'class', flag: 'real' })], { tag: 'Aid kit' }),
  ld('radio', 'Radio', 'bag', '', false, S_FDMA, [
    rg(1, 'phone', 'Phone only', 'Silent when the network is down', { none: true }),
    rg(2, 'fm', 'Pocket FM radio with spare cells, or one with a hand crank', 'Receives news with no network; AM too, where your country still broadcasts on it'),
    rg(3, 'pair', 'Pair of licence-free two-way radios', 'On your country’s licence-free band, with its approval label', { flag: 'region' }),
    rg(4, 'ham', 'Amateur radio handheld', 'Reaches other operators and repeaters with no network; transmitting needs the exam and the licence', { flag: 'licence' }),
    rg(5, 'sat', 'Reaches rescue with no network', 'A two-way satellite messenger with its plan paid up; or a 406 MHz locator beacon registered in your country', { flag: 'sat' })]),
  ld('food', 'Food bar', 'bag', '', false, S_NPS, [
    rg(1, 'buy', 'Buy on the way', 'Shops shut, cards and cash machines down', { none: true }),
    rg(2, 'bar', 'A sealed bar or snack, 200 kcal or more', 'In date; put back the day it is eaten'),
    rg(3, 'heat', 'Bars that take heat and a crush, 400 kcal or more in all', 'Nothing that melts; still whole after a month in the bag'),
    rg(4, 'day', 'A day of walking food, 1,200 kcal or more', 'Eaten as it is: no water, no cooking; not salty, so it does not add to thirst'),
    rg(5, 'ration', 'Pro, in sealed ration bars made to keep for five years', 'Made for heat and for a long shelf life; the date is written below')], { tag: 'Food' }),
  ld('nav', 'Map and compass', 'bag', '', false, S_NPS, [
    rg(1, 'online', 'Phone map, online only', 'Blank when the network is down', { none: true }),
    rg(2, 'offline', 'Offline map of your area, saved on the phone', 'Opens in flight mode; home and your meeting place are pinned'),
    rg(3, 'paper', 'Paper map of your area, with your routes home marked', 'Readable with a dead phone; kept dry in a zip bag'),
    rg(4, 'compass', 'Rated, plus a baseplate compass', 'The needle settles in seconds and agrees with a landmark you know; you have walked a bearing with it'),
    rg(5, 'sight', 'Pro, with a sighting compass and a waterproof map at walking scale', 'A mirror or lens sight, declination you can set, a needle balanced for your part of the world; map at 1:25,000 to 1:50,000')], { tag: 'Map' }),
];
// ---------- flags: what a slot says about the law, a flight, a class, a licence, the country and satellite cover ----------
// A flag is a note, never a gate: the law only warns (a licence). Skill is the one gate (`needs`): a tourniquet fills its slot
// only once practice with it, or a bleeding-control class, is logged and in date, because one put on wrong often fails. A piece
// carried on a flagged rung marks its slot until what the note asks for is logged. text holds
// anywhere. by: a line for a country whose rule the app has read, with where it was read: [who, link]. No country is assumed: the
// app passes the one the phone's clock is set to, and a country with no line gets the words that hold anywhere.
const ACT357 = 'https://www.moha.gov.my/utama/images/Bahagian%20Keselamatan%20dan%20Ketenteraman%20Awam/AKTA/BAHAN%20KAKISAN/CORROSIVE%20AND%20EXPLOSIVE%20SUBSTANCES%20AND%20OFFENSIVE%20WEAPONS%20ACT%201958.pdf';
export const FLAGS = {
  blade: { name: 'Blade', text: 'A blade in a public place can be an offence. Carry one only where your law allows it.',
    by: { MY: { text: 'Malaysia: carrying anything that is likely to cause hurt as a weapon, in a public place and with no lawful purpose, is an offence with 5 to 10 years in prison. The carrier must prove the purpose.', src: ['Act 357, section 6', ACT357] } } },
  flight: { name: 'Flying', text: 'Carry-on only, at most two for each passenger, not recharged on board. Up to 100 Wh needs no approval.',
    src: ['ICAO, power bank restrictions (2026)', 'https://www.icao.int/news/new-power-bank-restrictions-will-safeguard-international-aviation'] },
  class: { name: 'Skill', text: 'A tourniquet put on wrong often fails. Practise with the model you carry, or take a bleeding-control class on it: the skill does not carry over from one model to another. Until one of the two is logged and in date, the tourniquet does not fill this slot.',
    src: ['McCarty and others, lay people and four tourniquets after a class (2019)', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6659166'] },
  real: { name: 'Genuine', text: 'Copies are common, and their rod bends or snaps. Buy from the maker or a seller the maker names, not a marketplace listing. A real one has a stiff rod with the maker’s mark moulded in. A price far under the maker’s is a copy.',
    src: ['New Hampshire Bureau of EMS, clinical bulletin on counterfeit tourniquets', 'https://www.nh.gov/safety/divisions/fstems/ems/bulletins/documents/EMSBulletin81CounterfeitCATTourniquets.pdf'] },
  licence: { name: 'Licence', text: 'Transmitting on amateur bands needs a licence. The radio counts without one: this only warns.' },
  region: { name: 'Country', text: 'Which radios need no licence differs by country. Look for your country’s approval label.',
    by: { MY: { text: 'Malaysia: PMR446 radios, on 446 MHz at up to 0.5 W, need no licence when they carry a SIRIM or MCMC label.', src: ['MCMC Class Assignment No. 2 of 2025, as a Malaysian operator sums it up', 'https://hamradio.my/2026/05/malaysias-license-free-walkie-talkie-frequencies-the-2025-mcmc-update-you-need-to-know/'] } } },
  sat: { name: 'Satellite', text: 'Works only where its service covers. Check the maker’s list for your country before you buy. A messenger sends nothing without a paid plan. A 406 MHz locator beacon needs no plan: it is registered, free, and sends distress only.',
    src: ['US NOAA, the Cospas-Sarsat partnership', 'https://www.sarsat.noaa.gov/cospas-sarsat-partnership/'],
    by: { MY: { text: 'Malaysia: a locator beacon is registered with the maritime agency (MMEA), and one coded for Malaysia is found faster.', src: ['MMEA, as reported by The Sun', 'https://thesun.my/news/malaysia-news/plb-facilitates-rescue-work-in-the-event-of-emergency-mmea-jb8883685/'] } } },
};
/** The notes of a slot, in the order they are shown: [{ id, rungs }]. rungs: the rungs a note is about; none when it is about the whole slot. */
export function flagsOf(id) {
  const L = ladder(id), out = [];
  if (!L) return out;
  const put = (f, r) => { if (!f || !FLAGS[f]) return; let x = out.find(z => z.id === f); if (!x) out.push(x = { id: f, rungs: [] }); if (r) x.rungs.push(r); };
  put(L.flag); put(L.needs);
  for (const r of L.rungs) { put(r.needs, r.id); put(r.flag, r.id); }
  return out;
}
/** A flag's line for a country: { text, src }, or null when the app has not read that country's rule. */
export const flagNote = (flag, region) => ((FLAGS[flag] || {}).by || {})[String(region || '').toUpperCase()] || null;
/** The airline's line for a power bank with no approval, in Wh, and how many a passenger may carry. */
export const FLY_WH = 100, FLY_MOST = 2;
/**
 * How the power banks carried stand against the airline's line: { n, known, over, near, many }. The line is on the watt-hours
 * stored (calc.js whStored), which is what the label reads. A figure worked out from mAh is an estimate: the cells may sit a
 * little above the 3.7 V it assumes, so one within a tenth under the line is near, and only the label can say.
 */
export function flight(pieces) {
  const all = (Array.isArray(pieces) ? pieces : []).filter(Boolean), wh = all.map(p => ({ w: whStored(p), est: /estimate/i.test(String(p.basis || '')) })).filter(x => x.w > 0);
  return { n: all.length, known: wh.length, over: wh.filter(x => x.w > FLY_WH).length, near: wh.filter(x => x.est && x.w > FLY_WH * 0.9 && x.w <= FLY_WH).length, many: all.length > FLY_MOST };
}

/**
 * The core things, in the order the page shows them: the everyday carry. A set is made of these: every one of them at a tier, or
 * at the top of its own ladder. Medicine joins them in a household where someone takes it every day (coreOf).
 */
export const CORE = ['light', 'power', 'cash', 'papers', 'water', 'tq'];
/** The core for a household. o: { meds } (someone takes medicine every day). */
export const coreOf = o => (o && o.meds ? [...CORE, 'meds'] : CORE);
/** A thing's ladder, or null. */
export const ladder = id => LADDERS.find(x => x.id === id) || null;
// A rung that was taken out of a ladder, and the rung a piece graded on it holds now. The light's old top rung asked for a
// titanium or copper body: that is a finer build, not a better light, so such a piece stands at Pro, which it had to pass.
// The fire ladder's old top rung was a refillable wick lighter: its fuel dries out in weeks, used or not, so it is a lighter like
// any other, at Essential.
// The tool's and the bag's old top rungs were Pro in a finer build (premium steel, a lifetime repair promise): such a piece stands
// at Pro. The shoes' was a boot that can be resoled, which asked for nothing else: closed shoes, at Essential.
const WAS = { light: { premium: 'headlamp' }, lighter: { metal: 'gas' }, tool: { premium: 'kit' }, bag: { premium: 'plain' }, shoes: { resole: 'closed' } };
/** A rung of a thing's ladder by its id, or null: a rung of another ladder is not one of this ladder's. */
export const rungOf = (id, rid) => { const L = ladder(id), now = (WAS[id] || {})[rid] || rid; return (L && L.rungs.find(r => r.id === now)) || null; };

/** The rung a thing needs to count for a set: the rung at that tier, or the top of its own ladder when the ladder ends below it. */
export const rungFor = (id, T) => { const L = ladder(id); return (L && L.rungs.find(r => r.tier === Math.min(T, L.max))) || null; };
/** What a set looks like: for each core thing, the rung that set asks for. */
export const setLook = (T, core) => (core || CORE).map(id => ({ id, rung: rungFor(id, T) }));
/** The next rung worth going for from a tier: Essential from nothing or from makeshift, then one up; null at the top of the ladder. */
export const nextRung = (id, tier) => { const L = ladder(id); return (L && L.rungs.find(r => r.tier > Math.max(Number(tier) || 0, BASIC - 1))) || null; };

/**
 * One slot: { id, tier, max, maxed, via, best, graded, blocked }.
 *   pieces   the real pieces carried here, each with the rung it was graded at (rung), or none
 *   ticked   whether the thing is ticked. Cash, papers and medicine are held by the tick, and a piece only says how they are
 *            carried: without the tick it counts for nothing. A tick on anything else was made before pieces could be picked:
 *            it still counts, as Essential.
 *   proof    what the household holds, for a rung that `needs` something: { class } is practice with a tourniquet or a
 *            bleeding-control class, in date. A licence is a note on the slot (FLAGS), and a radio counts without one.
 *   tier     the tier of the best piece that counts, 0 when nothing does      via   'item', 'tick' or ''
 *   graded   whether that piece was put on a rung. One that was not reads as Essential, and the page can ask which rung it is.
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

/** Whether a slot reaches a tier: it holds a Essential piece or better, at that tier or at the top of its own ladder. */
const reaches = (s, T) => !!s && s.tier >= BASIC && s.tier >= Math.min(T, s.max);
/**
 * The grade of a loadout, from its slots: { set, goal, have, of, next }.
 *   set    the highest tier every core thing reaches: 2 Essential (essentials covered) to 5 Grail, 0 before that
 *   goal   the next set to work toward, 0 once the Grail set is whole      have, of   core things that reach the goal, of them all
 *   next   the core things still short of the goal
 */
export function grade(slots, ids) {
  const by = Object.fromEntries((slots || []).filter(Boolean).map(s => [s.id, s])), core = (ids || CORE).map(id => by[id] || { id, tier: 0, max: ladder(id).max });
  let set = 0;
  for (let T = BASIC; T < TIERS.length; T++) { if (core.every(s => reaches(s, T))) set = T; else break; }
  const goal = set >= TIERS.length - 1 ? 0 : Math.max(BASIC, set + 1), short = goal ? core.filter(s => !reaches(s, goal)) : [];
  return { set, goal, have: core.length - short.length, of: core.length, next: short.map(s => s.id) };
}
/**
 * Coverage: { filled, pinch, of }. A slot is filled by a piece made for the job, Essential or better: every slot filled is fully
 * slotted. pinch counts the slots that only hold something makeshift: covered in a pinch, and not filled.
 */
export const coverage = slots => { const all = (slots || []).filter(Boolean); return { filled: all.filter(s => s.tier >= BASIC).length, pinch: all.filter(s => s.tier > 0 && s.tier < BASIC).length, of: LADDERS.length }; };

/** The three things the app asks every adult to carry every day: the first goal of a loadout. They are core things too. */
export const EVERYDAY = ['light', 'power', 'cash'];
/** What a set is called: 'Essential set'. There is no set below Essential. */
export const setName = T => (T >= BASIC && T < TIERS.length ? `${TIERS[T]} set` : '');
/**
 * The goals of a loadout, in the order they are offered: [{ id, have, of, ok, next }].
 *   core      the three things carried every day, each filled
 *   basic     the Essential set: every core thing filled. This is the essentials line of a loadout.
 *   slotted   fully slotted: every slot filled
 *   rated     the Rated set: every core thing at Rated, or at the top of its own ladder
 * have, of: the things that are there, of those asked for. next: the things still short. No goal holds a rank back.
 */
export function goals(slots, ids) {
  const CORE_ = ids || CORE;
  const by = Object.fromEntries((slots || []).filter(Boolean).map(s => [s.id, s]));
  const goal = (id, ids, T) => { const next = ids.filter(x => !reaches(by[x], T)); return { id, have: ids.length - next.length, of: ids.length, ok: !next.length, next }; };
  return [goal('core', EVERYDAY, BASIC), goal('basic', CORE_, BASIC), goal('slotted', LADDERS.map(x => x.id), BASIC), goal('rated', CORE_, BASIC + 1)];
}

/**
 * One adult's loadout by ladders: { slots, layers, grade, coverage, goals, core, edc, more }. ticks: the adult's list of ticked
 * things. gear: for each thing, the real pieces carried. layers: the three layers, each with its slots in order. o: { meds } (someone
 * in the household takes medicine every day, so medicine is core). core: the core things for this household. edc: the everyday
 * carry as the page counts it, { have, of, done, next }. more: the rest of the loadout, { ids, have, of }.
 */
export function kit(ticks, gear, proof, o) {
  const mine = Array.isArray(ticks) ? ticks : [], g = gear || {}, slots = LADDERS.map(L => slot(L.id, g[L.id], mine.includes(L.id), proof)), core = coreOf(o), G = goals(slots, core);
  const rest = slots.filter(s => !core.includes(s.id));
  return { slots, layers: LAYERS.map(l => ({ ...l, slots: slots.filter(s => ladder(s.id).layer === l.id) })), grade: grade(slots, core), coverage: coverage(slots), goals: G, core,
    edc: { have: G[1].have, of: G[1].of, done: G[1].ok, next: G[1].next }, more: { ids: rest.map(s => s.id), have: rest.filter(s => s.tier >= BASIC).length, of: rest.length } };
}

/**
 * A household's loadouts together, from each adult's kit: { goals, set, least }.
 *   goals   the four goals, each as the adult who is furthest from it stands: { id, have, of, ok, next, who }, who being that
 *           adult's place in the list. A goal is reached once every adult has reached it.
 *   set     the set every adult holds, 0 before the Essential set
 *   least   the place of the least equipped adult: the lowest set, then the fewest slots filled
 */
export function squad(kits) {
  const all = (kits || []).filter(Boolean);
  if (!all.length) return { goals: goals([]).map(g => ({ ...g, who: 0 })), set: 0, least: 0 };
  const G = all[0].goals.map((_, k) => { const who = all.reduce((w, x, i) => (x.goals[k].have < all[w].goals[k].have ? i : w), 0); return { ...all[who].goals[k], who }; });
  const least = all.reduce((w, x, i) => (x.grade.set < all[w].grade.set || (x.grade.set === all[w].grade.set && x.coverage.filled < all[w].coverage.filled) ? i : w), 0);
  return { goals: G, set: Math.min(...all.map(x => x.grade.set)), least };
}

// ---------- the field: the condition of what is carried, from the household's own dates ----------
// A piece can have a best-before date, and a check or recharge every so many months. Nothing else is known about its condition,
// and nothing is assumed: a piece with no date has nothing to keep up. The days that count as soon are To do's own.

/** The conditions of a piece, worst first. A slot can also be 'empty', or 'waits' for a class or a licence. */
export const CONDS = ['expired', 'due', 'soon', 'ready', 'none'];
/** The ticked things that can carry a day they are good until. The app asks for the day, never for what the thing is. */
export const DATED = ['meds', 'food'];
/**
 * How one carried piece stands on its own dates: { state, kind, date, d, share }.
 *   state  expired: its best-before date has passed. due: a check or recharge is overdue. soon: a date falls within the days the
 *          app calls due soon. ready: it has a date, and none is near. none: it has no date, so nothing to keep up.
 *   kind   'expiry' or 'check': the date that asks for a look first. date: that day. d: the days left to it, below zero once passed.
 *   share  how much of its time is left, from 0 to 1: of the check's interval, or of the time from the day the piece was logged
 *          to its best-before date.
 */
export function upkeep(it, today) {
  const none = { state: 'none', kind: '', date: '', d: null, share: 1 };
  if (!it) return none;
  const day = v => String(v || '').slice(0, 10), all = [];
  const add = (kind, date, from, state) => { const d = daysLeft(date, today), span = from ? daysLeft(date, from) : 0; all.push({ state: state(d), kind, date, d, share: Math.max(0, Math.min(1, span > 0 ? d / span : d < 0 ? 0 : 1)) }); };
  if (day(it.bestBefore)) add('expiry', day(it.bestBefore), day(it.createdAt), d => (d < 0 ? 'expired' : d < SOON_DAYS ? 'soon' : 'ready'));
  const due = checkDue(it);
  if (due) add('check', due, day(it.lastChecked) || day(it.createdAt), d => (d < 0 ? 'due' : d <= CHECK_DAYS ? 'soon' : 'ready'));
  if (!all.length) return none;
  return all.sort((a, b) => CONDS.indexOf(a.state) - CONDS.indexOf(b.state) || a.d - b.d)[0];
}

/**
 * The field view of one adult's kit: { slots, look, ready, empty, waits, fix, next }.
 *   slots   [{ id, state, wait, up, pieces }]: state is the worst condition among what the slot carries; 'empty' when it carries
 *           nothing; 'waits' when what it carries waits for a class or a licence (wait says which). up: the upkeep that set it.
 *   look    the slots that need a look: expired, due or soon.      ready   the slots carried and in order: ready, or nothing to keep up.
 *   fix     the pieces that need a look, the worst first: [{ id, it, state, kind, date, d, share }], id being the thing.
 *   next    the piece whose date comes up next among those in order, or null: for a page with nothing to fix.
 * held: for each thing, the pieces carried: the lists the kit was read from.
 */
export function field(k, held, today) {
  const H = held || {}, rank = x => CONDS.indexOf(x), order = (a, b) => rank(a.state) - rank(b.state) || (a.d ?? Infinity) - (b.d ?? Infinity);
  const slots = ((k && k.slots) || []).filter(Boolean).map(sl => {
    if (!sl.tier) return { id: sl.id, state: sl.blocked ? 'waits' : 'empty', wait: sl.blocked || '', up: null, pieces: [] };
    const pieces = (Array.isArray(H[sl.id]) ? H[sl.id] : []).filter(Boolean).map(it => ({ id: sl.id, it, ...upkeep(it, today) })).sort(order), worst = pieces[0];
    return { id: sl.id, state: worst ? worst.state : 'none', wait: '', up: worst && worst.state !== 'none' ? worst : null, pieces };
  });
  const n = st => slots.filter(x => x.state === st).length, all = slots.flatMap(x => x.pieces);
  return { slots, look: n('expired') + n('due') + n('soon'), ready: n('ready') + n('none'), empty: n('empty'), waits: n('waits'),
    fix: all.filter(p => rank(p.state) <= rank('soon')).sort(order), next: all.filter(p => p.state === 'ready').sort((a, b) => a.d - b.d)[0] || null };
}
