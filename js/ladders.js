// Ladders for pieces kept at home that have no slot in a loadout: a power station, a lantern, a piece that makes water safe.
// The tiers and the rule are a loadout's own (loadout.js): Improvised, Basic, Rated, Pro, Grail, and a tier is a test that can
// be checked, never a brand or a price. The first four things a rung asks are about the piece: does it do the whole job, how is
// that proven, what does it depend on, will it still work. Whether it is enough for this household is worked out apart, from the
// household's own figures, and is never part of a rung.
// Pure data. grade.js holds the checks of each rung.

export const TIERS = ['', 'Improvised', 'Basic', 'Rated', 'Pro', 'Grail'];
const rg = (tier, id, name, test) => ({ id, tier, name, test });
const ld = (id, name, src, rungs) => ({ id, name, src, rungs, max: rungs[rungs.length - 1].tier });

export const LADDERS = [
  ld('station', 'Power station', ['Outdoor Life, portable power stations tested (2026)', 'https://www.outdoorlife.com/gear/best-portable-power-stations-2026/'], [
    rg(1, 'car', 'A car, its 12 V socket and a lead', 'Charges a phone for as long as there is petrol'),
    rg(2, 'any', 'A station with its watt-hours printed', 'It runs your essentials, and you have tried it'),
    rg(3, 'stated', 'Watts, cells and delivered share known', 'Steady watts, the kind of cell and its cycle life stated; what it really gives measured by a tester or by your own run-down'),
    rg(4, 'lfp', 'Rated, plus built to last and to refill', 'LFP cells; steady output above your biggest kept-on device, with its start-up surge; a panel or a car lead you own and have tried'),
    rg(5, 'sun', 'Pro, and it lives off the sun', 'A day of sun puts back a day of your use; a stated switch-over time if it backs up equipment')]),
  // A stove's ladder ends at Rated: past a certified stove that cuts off an overheated can, nothing about the stove itself is a real gain.
  ld('stove', 'Stove', ['Health Canada, barbecue and portable butane stove safety', 'https://www.canada.ca/en/health-canada/services/home-garden-safety/barbecue-safety.html'], [
    rg(1, 'open', 'A charcoal grill or a wood stove', 'For the open air only, never indoors'),
    rg(2, 'gas', 'A gas stove you have used', 'It lights, and you have cooked on it'),
    rg(3, 'safe', 'Certified, with a cut-off', 'A certification mark; a cut-off for an overheated can; its burn rate stated')]),
  ld('lantern', 'Lantern', ['Streamlight, ANSI/PLATO FL1 ratings', 'https://www.streamlight.com/resources/learning/ansi-information'], [
    rg(1, 'torch', 'A torch stood on end', 'Pointed at the ceiling, it lights a room badly'),
    rg(2, 'any', 'Any lantern that lights a room', 'Charged, or with its cells'),
    rg(3, 'stated', 'Lumens and run time stated for each level', 'The maker gives both, level by level'),
    rg(4, 'lasts', 'Rated, plus a low level that lasts your nights', 'Cells you can replace, or a second way to charge it'),
    rg(5, 'refills', 'Pro, and it refills itself or something else', 'A hand crank or a panel, and a USB socket that charges a phone')]),
  ld('treatment', 'Water treatment', ['US CDC, a guide to drinking water treatment for backcountry and travel use', 'https://www.cdc.gov/healthywater/pdf/drinking/Backcountry_Water_Treatment-508.pdf'], [
    rg(1, 'pot', 'Something else doing the job', 'A pot to boil in, or plain bleach and a dropper'),
    rg(2, 'two', 'Made for the job, stops two of the three kinds of germ', 'A filter of 0.3 micron or smaller, or chlorine, iodine or chlorine dioxide tablets'),
    rg(3, 'three', 'All three, with a condition', 'A filter and chlorine dioxide kept together; or a UV pen with a pre-filter and a charged battery'),
    rg(4, 'onestep', 'All three in one step', 'A purifier on a named test: NSF P231 or P248, the EPA guide standard, or 2 stars or more from the WHO'),
    rg(5, 'keeps', 'Pro, and it keeps working', 'It cleans itself or can be backflushed; it shows or stops when it is spent; it is a barrier, not a medium that fills up')]),
  // What a household uses when the toilet cannot be flushed. It is not one piece: the Health pillar will read what the household
  // holds against it. It ends at Pro: what emergency managers endorse. Sealed dry toilets wait for testers to agree.
  ld('toilet', 'Toilet', ['Oregon State University Extension, sanitation and waste management', 'https://extension.oregonstate.edu/catalog/pub/em9334'], [
    rg(1, 'flush', 'Your own toilet, flushed with a bucket', 'Works only while the drains do; in a flat, water poured in upstairs can overflow below'),
    rg(2, 'bags', 'Strong bags that line your toilet', 'With something that soaks up; tied, and binned apart from other rubbish'),
    rg(3, 'made', 'Toilet bags made for it', 'With their gelling powder, and enough of them for your household’s days'),
    rg(4, 'twin', 'Two lidded buckets with a seat', 'Pee and poo apart; dry cover material after each use; soap and water, or a sanitiser of 60% alcohol or more, beside it')]),
];
export const ladder = id => LADDERS.find(x => x.id === id) || null;
export const rungOf = (id, rid) => { const L = ladder(id); return (L && L.rungs.find(r => r.id === rid)) || null; };
