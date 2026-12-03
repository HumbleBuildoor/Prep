// Ladders for pieces kept at home that have no slot in a loadout: a power station, a lantern, a piece that makes water safe.
// The tiers and the rule are a loadout's own (loadout.js): Essential, Rated, Pro, then Grail, with makeshift under the line, and a tier is a test that can
// be checked, never a brand or a price. The first four things a rung asks are about the piece: does it do the whole job, how is
// that proven, what does it depend on, will it still work. Whether it is enough for this household is worked out apart, from the
// household's own figures, and is never part of a rung.
// Pure data. grade.js holds the checks of each rung.

export const TIERS = ['', 'Makeshift', 'Essential', 'Rated', 'Pro', 'Grail'];
const rg = (tier, id, name, test) => ({ id, tier, name, test });
const ld = (id, name, src, rungs, note) => ({ id, name, src, rungs, max: rungs[rungs.length - 1].tier, note: note || '' });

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
  // Round four of the audit: pieces kept at home that had no rules. Each rung is something a page can state, because a piece at
  // home is graded only by its facts; what only the household can check is said beside the grade (js/grade.js). note: one line
  // that keeps a household safe whatever the rung, shown with the grade.
  ld('extinguisher', 'Fire extinguisher', ['Consumer Reports, fire extinguishers and fire blankets tested on a pan fire', 'https://www.consumerreports.org/home-garden/fire-extinguishers/fire-extinguishers-and-fire-blankets-review-a7793529833'], [
    rg(2, 'any', 'Any extinguisher', 'Its gauge in the green. In one lab test a fire blanket did not put a pan fire out, and water sprays flared first'),
    rg(3, 'abc', 'ABC powder, certified, about 2 kg', 'Marked for A, B and C fires; certified by a named lab; about 2 kg (4 lb) of powder or more: rated 2-A:10-B:C in North America, 13A in Europe'),
    rg(4, 'metal', 'Rated, plus refillable, with a metal valve and a bracket', 'Can be recharged after use; metal valve and handle; hangs on its bracket on your way out')],
  'Not for a burning lithium battery: no extinguisher is certified for one. Get out and call the fire service.'),
  ld('smoke', 'Smoke alarm', ['NIST, dual photoelectric and ionization smoke alarms in full-scale fire tests', 'https://www.nist.gov/publications/performance-dual-photoelectric-ionization-smoke-alarms-full-scale-fire-tests'], [
    rg(2, 'any', 'Any smoke alarm that sounds when tested', 'Press its button once a month'),
    rg(3, 'listed', 'Certified, with power that will not go missing', 'UL 217, EN 14604 or your country’s standard; a battery sealed for 10 years, or mains with a backup'),
    rg(4, 'newer', 'Passes the newer fire tests, or has both sensors', 'UL 217 8th edition or later (smouldering and flaming foam, and quiet for cooking), or photoelectric and ionisation together'),
    rg(5, 'linked', 'Pro, and linked', 'When one sounds, all sound')]),
  ld('coalarm', 'Carbon monoxide alarm', ['Which?, how carbon monoxide detectors are tested', 'https://www.which.co.uk/reviews/carbon-monoxide-detectors/article/how-we-test-carbon-monoxide-detectors-a6omX2j2oL12'], [
    rg(2, 'any', 'Any carbon monoxide alarm that sounds when tested', 'Worth little with no maker’s name: every unbranded alarm one lab tested failed to detect the gas'),
    rg(3, 'listed', 'Certified, and says when it is spent', 'UL 2034 or EN 50291; an end-of-life signal; a battery or a battery backup'),
    rg(4, 'display', 'Rated, plus a display with a peak memory', 'Shows the level and the highest it has seen: by its standard the alarm stays silent at low levels')],
  'An alarm stays silent at low levels for an hour or more. If it sounds, get out to fresh air, then call.'),
  ld('receiver', 'Radio receiver', ['GearJunkie, emergency radios tested', 'https://gearjunkie.com/best-emergency-radio'], [
    rg(2, 'any', 'Any FM radio with cells that fit it', 'Receives the news with no network'),
    rg(3, 'two', 'Two ways to power it', 'Two of: cells you stock, a built-in battery, a crank, a solar panel; and a telescoping antenna'),
    rg(4, 'three', 'Three ways to power it, and it charges a phone', 'Three of the four, and a USB output'),
    rg(5, 'beyond', 'Pro, plus it hears beyond your country', 'Shortwave, or an alert band where your country has one')]),
  ld('tarp', 'Tarp', ['ICRC and IFRC, plastic sheeting specification', 'https://emergencymanual.iom.int/pdf/11361'], [
    rg(2, 'any', 'Any plastic sheet or tarp, with cord', 'Tie it by wrapping a stone in a corner and knotting the cord round it'),
    rg(3, 'built', 'Built to hold', '170 g/m² or more, or a water column of 2,000 mm or more; reinforced bands, or 8 tie points or more'),
    rg(4, 'sealed', 'Rated, plus sealed seams', 'Seams sealed, taped or welded; a water column of 3,000 mm or more')]),
  ld('bedding', 'Blanket or sleeping bag', ['ISO 23537-1, requirements for sleeping bags', 'https://webstore.ansi.org/standards/iso/iso235372022'], [
    rg(2, 'any', 'A blanket for each person', 'One for each of you'),
    rg(3, 'rated', 'A sleeping bag or quilt with a tested comfort temperature', 'ISO 23537 or EN 13537, with the comfort figure stated')]),
  ld('net', 'Mosquito net', ['Cochrane, insecticide-treated nets for preventing malaria (2018)', 'https://www.cochrane.org/CD000363/INFECTN_insecticide-treated-nets-preventing-malaria'], [
    rg(2, 'any', 'Any net with no holes', 'Reaches the floor or tucks in'),
    rg(3, 'mesh', 'A fine mesh, stated', '156 holes per square inch (25 per cm²) or finer, or a treated net'),
    rg(4, 'treated', 'Insecticide-treated, on the WHO list', 'A long-lasting treated net that WHO has prequalified')],
  'Dengue mosquitoes bite by day. A bed net protects whoever sleeps by day; screens and repellent do more.'),
  ld('fan', 'Battery fan', ['Outdoor Life, camping fans tested', 'https://outdoorlife.com/gear/best-camping-fans'], [
    rg(2, 'any', 'Any fan that runs without the mains', 'It runs'),
    rg(3, 'night', 'Runs a night on one charge', '8 hours or more on its lowest speed'),
    rg(4, 'swap', 'Power you can swap in seconds', 'Runs straight from any power bank, on cells you stock, or on a battery that comes out: it never waits on its own cell')],
  'A fan cools you while the air is under about 35 °C. Hotter than that, wet your skin as well. From 40 °C the WHO says to stop using a fan.'),
  ld('trolley', 'Trolley or cart', ['Bob Vila, hand trucks tested', 'https://www.bobvila.com/articles/bob-vila-radio-diy-dolly/'], [
    rg(2, 'any', 'Any trolley or cart with wheels', 'Its wheels turn'),
    rg(3, 'load', 'A stated load', 'The maker states what it carries'),
    rg(4, 'rough', 'Rated, plus it rolls on rough ground and folds', 'Wheels of 20 cm (8 in) or more, or six wheels; folds flat'),
    rg(5, 'stairs', 'Pro, plus it climbs stairs', 'Three-wheel clusters that turn over each step')]),
  ld('drybag', 'Dry bag', ['OutdoorGearLab, dry bags tested', 'https://www.outdoorgearlab.com/topics/paddling/best-dry-bag'], [
    rg(2, 'any', 'Zip bags inside your bag, or any dry bag', 'Closed, it keeps rain out'),
    rg(3, 'rolltop', 'Roll-top or zip, with welded seams', 'Rolled three times: keeps out rain, splashes and a quick dunk'),
    rg(4, 'submersible', 'Stays dry under water', 'Stated submersible, or IPX7 or IPX8')]),
];
export const ladder = id => LADDERS.find(x => x.id === id) || null;
export const rungOf = (id, rid) => { const L = ladder(id); return (L && L.rungs.find(r => r.id === rid)) || null; };
