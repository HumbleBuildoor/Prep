// Areas, quick-fill templates, starting settings, preset scenarios and where the default figures come from.
// Nothing personal lives in this file: a household's own data stays in the browser's storage.

export const AREAS = [
  { id: 'water', name: 'Water', short: 'Water', capLabel: 'Litres in one unit', capUnit: 'L',
    types: [{ id: 'drinking', label: 'Sealed drinking water' }, { id: 'filled', label: 'Drinking water you filled' },
      { id: 'washing', label: 'Washing water' }, { id: 'treatment', label: 'Filter, tablets or purifier' }] },
  { id: 'food', name: 'Food', short: 'Food', types: null },
  { id: 'fuel', name: 'Cooking fuel', short: 'Fuel', capLabel: 'Burn time of one unit (minutes)', capUnit: 'min',
    types: [{ id: 'butane', label: 'Butane can' }, { id: 'gas', label: 'Gas cylinder' }, { id: 'other', label: 'Other fuel' }, { id: 'stove', label: 'Stove' }] },
  { id: 'power', name: 'Power', short: 'Power', capLabel: 'Watt-hours in one unit', capUnit: 'Wh',
    types: [{ id: 'powerbank', label: 'Power bank' }, { id: 'station', label: 'Power station' }, { id: 'other', label: 'Other' }, { id: 'light', label: 'Torch or lantern' }] },
  // Health supplies (js/health.js). count: what one pack is counted in, for the types that are counted; the rest are kept or not.
  // The types marked old are the ones these areas had before the Health rules: an item keeps its type, and nothing counts it.
  { id: 'medical', name: 'Medicine', short: 'Medicine', capLabel: 'Doses in one pack', capUnit: 'doses',
    types: [{ id: 'daily', label: 'Medicine taken every day', count: 'Doses' }, { id: 'inhaler', label: 'Inhaler' }, { id: 'allergy', label: 'Severe-allergy kit' },
      { id: 'fever', label: 'Fever medicine', count: 'Doses' }, { id: 'ors', label: 'Rehydration salts', count: 'Sachets' }, { id: 'antiseptic', label: 'Antiseptic' },
      { id: 'dressing', label: 'Waterproof dressings' }, { id: 'repellent', label: 'Mosquito repellent' }, { id: 'other', label: 'Other medicine' },
      { id: 'otc', label: 'Over the counter', old: true }, { id: 'firstaid', label: 'First aid', old: true }] },
  { id: 'hygiene', name: 'Toilet and hands', short: 'Hygiene', capLabel: 'How many in one pack', capUnit: '',
    types: [{ id: 'toiletbag', label: 'Bags that line the toilet', count: 'Bags' }, { id: 'absorb', label: 'Cat litter or sawdust, to soak up' }, { id: 'soap', label: 'Soap' },
      { id: 'sanitiser', label: 'Hand sanitiser, 60% alcohol or more' }, { id: 'toiletpaper', label: 'Toilet paper' }, { id: 'wipes', label: 'Wipes' },
      { id: 'sanitary', label: 'Period supplies' }, { id: 'nappies', label: 'Nappies', count: 'Nappies' }, { id: 'bleach', label: 'Bleach or disinfectant' }, { id: 'other', label: 'Other' },
      { id: 'binbags', label: 'Bin bags', old: true }] },
  { id: 'pets', name: 'Pets', short: 'Pets', capLabel: 'One pack feeds one pet (days)', capUnit: 'pet-days',
    types: [{ id: 'dogfood', label: 'Dog food' }, { id: 'catfood', label: 'Cat food' }, { id: 'litter', label: 'Litter' }, { id: 'other', label: 'Other' }] },
  // Gear: what is owned and used again, sorted by what it lets the household do (js/gear.js). The id is the one older versions
  // know, so a device that has not updated yet still sets these items aside instead of mistaking them for food.
  // The types marked old are the ones this area had before: an item keeps its type, and the form only offers it for that item.
  { id: 'kit', name: 'Gear', short: 'Gear',
    types: [{ id: 'water', label: 'Water' }, { id: 'cook', label: 'Cooking' }, { id: 'light', label: 'Light' }, { id: 'power', label: 'Power' },
      { id: 'comms', label: 'News and contact' }, { id: 'aid', label: 'First aid' }, { id: 'shelter', label: 'Shelter' }, { id: 'tools', label: 'Tools' },
      { id: 'hygiene', label: 'Hygiene' }, { id: 'carry', label: 'Carrying' }, { id: 'other', label: 'Other' },
      { id: 'radio', label: 'Radio', old: true }, { id: 'stove', label: 'Stove', old: true }, { id: 'documents', label: 'Documents', old: true }, { id: 'cash', label: 'Cash', old: true }] },
];

// The areas the app works with today. Cooking fuel is kept as its own kind of item but shown inside Power.
export const ACTIVE = ['water', 'food', 'fuel', 'power', 'pets', 'kit'];
// Health supplies are shown and edited like any supply, but the scenarios never judge them: Home's number stays water, food and
// power. The Health rules read them (js/health.js). Medicine and hygiene are shown together as Health.
export const HEALTH_AREAS = ['medical', 'hygiene'];
export const UI_AREAS = [{ id: 'water', name: 'Water', short: 'Water' }, { id: 'food', name: 'Food', short: 'Food' }, { id: 'power', name: 'Power and fuel', short: 'Power' }, { id: 'pets', name: 'Pets', short: 'Pets' },
  { id: 'health', name: 'Health', short: 'Health' }, { id: 'kit', name: 'Gear', short: 'Gear' }];
export const uiArea = id => (id === 'fuel' ? 'power' : HEALTH_AREAS.includes(id) ? 'health' : id);

export const areaOf = id => AREAS.find(a => a.id === id) || AREAS[1];

export function typeLabel(area, type) {
  const a = areaOf(area);
  const t = (a.types || []).find(x => x.id === type);
  return t ? t.label : (type || 'Other');
}

// One tap fills in the fields of a common item. Every value stays editable.
export const TEMPLATES = {
  water: [
    { label: '500 ml bottle', set: { name: 'Water bottle 500 ml', type: 'drinking', unitSize: 500, unit: 'ml', cap: 0.5 } },
    { label: '1.5 L bottle', set: { name: 'Water bottle 1.5 L', type: 'drinking', unitSize: 1500, unit: 'ml', cap: 1.5 } },
    { label: '5 L', set: { name: 'Water 5 L', type: 'drinking', unitSize: 5000, unit: 'ml', cap: 5 } },
    { label: '10 L', set: { name: 'Water 10 L', type: 'drinking', unitSize: 10000, unit: 'ml', cap: 10 } },
    { label: 'Filled container', set: { name: 'Filled water container', type: 'filled', checkEveryMonths: 6, basis: 'Water you fill yourself is replaced every 6 months, so a reminder is set.' } },
    { label: 'Bucket for washing', set: { name: 'Bucket of washing water', type: 'washing' } },
  ],
  fuel: [
    { label: 'Butane can 250 g', set: { name: 'Butane can 250 g', type: 'butane', unitSize: 250, unit: 'g', cap: 70 } },
  ],
  power: [
    { label: 'Power bank 10,000 mAh', set: { name: 'Power bank 10,000 mAh', type: 'powerbank', cap: 37, checkEveryMonths: 3, basis: '10,000 mAh × 3.7 V = 37 Wh stored (estimate; use the Wh printed on the label if there is one).' } },
    { label: 'Power bank 20,000 mAh', set: { name: 'Power bank 20,000 mAh', type: 'powerbank', cap: 74, checkEveryMonths: 3, basis: '20,000 mAh × 3.7 V = 74 Wh stored (estimate; use the Wh printed on the label if there is one).' } },
  ],
  kit: [
    { label: 'Torch', set: { name: 'Torch', type: 'light', checkEveryMonths: 6 } },
    { label: 'Radio', set: { name: 'Radio', type: 'radio', checkEveryMonths: 6 } },
    { label: 'Passport', set: { name: 'Passport', type: 'documents' } },
    { label: 'Cash', set: { name: 'Emergency cash', type: 'cash', checkEveryMonths: 12 } },
  ],
};

export const MODELS = [
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (balanced)' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (fastest, cheapest)' },
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (strongest, dearest)' },
];

export const DEFAULT_SETTINGS = {
  adults: 2, kids: {}, dogs: 0, cats: 0,
  // Who the household is, so its figures can be fitted to it (js/needs.js). people: one { sex, age, kg, state } for each adult.
  // petsBy: { dog: [{ kg, stage }], cat: [...] }. climate: { id, hotC, rh }. fit: { v, figs }, the figures the last fit set.
  people: [], petsBy: {}, climate: null, fit: null,
  rationLevel: 'survival', kcalSurvival: 1600, kcalStandard: 2100, kcalActive: 2700, proteinPerDay: 60, proteinLimits: true,
  // Water, in litres per person a day. Washing follows the posture: bare minimum, basic or comfortable.
  // drinkMoveL is the figure on the move; null means the power-off figure, drinkHotL.
  drinkL: 3, drinkHotL: 4, drinkMoveL: null, washBareL: 2, washBasicL: 5, washComfortL: 12, reserveDays: 1, waterAlertDays: 2, petWaterEach: 0.3,
  waterPerPerson: 4,          // the single figure used before water was split into drinking and washing; kept for older versions
  // Minutes of cooking flame a day. null: worked out from the meals the food held makes (flameFrom in calc.js).
  flameMinPerDay: null, flameSet: false, boilMinPerL: 4,
  // Power: counted for each phone, and less at Bare minimum. phones: null means one for each adult.
  phones: null, phoneWh: 18, otherWh: 10,
  useWh: null,                 // the household's own figure for power used at home in a cut, Wh a day; null means the essentials
  // The devices the household would run in a cut (js/devices.js): [{ id, kind, name, w, h, duty?, wh?, n, keep, usb }]. While there
  // are any, they take the place of useWh, which is then kept equal to their total (useFrom: 'devices') for older versions.
  devices: [], useFrom: null,
  // The water the home can hold, as the household counts it (js/hold.js): { v, space: { c10, c20, extra } | null, fill: [containers] | null }.
  // The engine reads the numbers these add up to: storeL here, and the answers containersL and tubL.
  hold: null,
  // The systems the household has taken off the command centre on Home (js/monitor.js). Kept as what is off, so a new system starts on.
  monitorOff: [],
  powerWhPerDay: 50,          // the single figure used before power was counted by the phone; kept for older versions
  noResupplyDays: 3,           // shops that are open are still not counted on for this many days at the start of an event
  gasMaxG: null,               // the most gas, in grams, the app will ask a household to keep indoors; null means a month of its own cooking (see SOURCES)
  oilCap: 0.1, oilCategory: 'Oil & Fat', sweetCap: 0, sweetCategory: 'Honey & Sweeteners',
  eatFirstDays: 90, soonDays: 180, bagMaxG: 500, bagMaxL: 1.5, bagMinKcal100: 300, areas: ACTIVE.slice(), countExpired: true,
  locations: ['Home', 'Bag 1', 'Bag 2', 'Car'],
  foodCategories: ['Rice & Grains', 'Noodles & Porridge', 'Protein (canned)', 'Soups', 'Vegetables', 'Fruit & Snacks',
    'Crackers & Biscuits', 'Honey & Sweeteners', 'Beverages', 'Oil & Fat', 'Seasoning'],
  hygieneEssentials: ['toiletpaper', 'soap'],
  apiModel: 'claude-sonnet-5-5',
  // How dates on packs are usually written, for a pack that does not make its order clear. null: from the phone's clock and language.
  packDates: null,
};

// tap, grid and shops say what still works. tapState: 'unsafe' marks a tap that runs but must not be drunk untreated.
// "household" ration follows the posture switch on State.
export const DEFAULT_SCENARIOS = [
  { id: 'water-cut', name: 'Water cut at home', days: 7, place: 'home', tap: false, grid: true, shops: true, ration: 'household' },
  { id: 'power-cut', name: 'Power cut at home', days: 3, place: 'home', tap: true, grid: false, shops: true, ration: 'household' },
  { id: 'flood', name: 'Flood, stuck at home', days: 5, place: 'home', tap: false, grid: false, shops: false, ration: 'household' },
  { id: 'bags', name: 'Leave with the bags', days: 3, place: 'away', tap: false, grid: false, shops: false, ration: 'active', locations: ['Bag 1', 'Bag 2'], petsAlong: true },
  { id: 'shops-closed', name: 'Shops closed', days: 30, place: 'home', tap: true, grid: true, shops: false, ration: 'household' },
  { id: 'all-off', name: 'Everything off', days: 14, place: 'home', tap: false, grid: false, shops: false, ration: 'household' },
];

export const SOURCES = [
  { what: 'Figures fitted to you take the place of the standard ones',
    why: 'A standard figure is one answer for anyone anywhere. Once you say your climate and each adult’s sex, age and weight, the app works your own figures out from published equations and uses those. Each standard figure below stays as the reference, and is used until then. Your rank is measured with your fitted figures. Fit them on State, or in Settings under Rations and rules.',
    from: 'The app’s own rule' },
  { what: 'Fitted food: what a body burns at rest, times how active the day is',
    why: 'Resting burn comes from the Oxford equations, by weight, age and sex. They were built from 10,552 measurements, with far more people from the tropics than the older equations, and predict as well from weight alone as from weight and height. It is multiplied by 1.27 at Bare minimum, which the FAO, WHO and UNU called the survival requirement: minimal movement, and not for long. By 1.53 at Normal or Comfortable, their example of a light day. By 2.0 on the move, the bottom of their vigorous range: by the app’s arithmetic, about six hours on foot with a load. Under 18 the equations do not apply, so the standard figure stays.',
    url: 'https://doi.org/10.1079/PHN2005801', from: 'Henry, Public Health Nutrition (2005); FAO/WHO/UNU, Human energy requirements (2001) and Energy and protein requirements (1985)' },
  { what: 'Fitted protein: 0.83 g for each kg of body weight',
    why: 'The safe level set by the WHO, FAO and UNU, and Europe’s reference intake: enough for 97.5% of healthy adults, older adults included.',
    url: 'https://iris.who.int/handle/10665/43411', from: 'WHO/FAO/UNU, Protein and amino acid requirements in human nutrition (2007)' },
  { what: 'Fitted drinking water: the water a body turns over in your climate, of which 85% is drunk or eaten',
    why: 'A study measured how much water 5,604 people, from 8 days to 96 years old, turn over in a day, and gave an equation from weight, age, sex, activity, air temperature and humidity. It explains 47% of the difference between people, so the figure is rough. About 10% of turnover the body makes itself and about 5% comes in through skin and lungs; the app plans the other 85% as water to drink or eat. With the power on it is counted at the average temperature of the day. With the power off or on the move it is counted at the high of a hot day, because there is no cooling. Nobody is planned under Europe’s adequate intake for a mild climate: 2.5 L for a man, 2.0 L for a woman. On the move the figure is on the low side for hours of walking in heat: walk early and late.',
    url: 'https://doi.org/10.1126/science.abm8668', from: 'Yamada and others, Science (2022); EFSA, Dietary reference values for water (2010)' },
  { what: 'A pregnancy or breastfeeding adds to the fitted figures',
    why: 'Europe’s food safety authority adds 500 kcal a day in the last three months of a pregnancy and in the first six months of breastfeeding; 28 g and 19 g of protein; and 0.3 L and 0.7 L of water. The app plans for the last three months of a pregnancy, the highest figures.',
    url: 'https://www.efsa.europa.eu/en/press/news/130110', from: 'EFSA, Dietary reference values for energy (2013), protein (2012) and water (2010)' },
  { what: 'Fitted pets: energy from weight and life stage, water 60 ml for each kg',
    why: 'A pet’s resting need is 70 × its weight in kg to the power 0.75, in kcal a day. The MSD Veterinary Manual multiplies it by 1.6 for a neutered adult dog and 1.2 for a neutered adult cat, 2 for a puppy over four months, 3 for a younger one and 2.5 for a kitten, and calls any such figure a starting point. Water: pet-food makers’ guidelines give 50 to 60 ml for each kg a day, and the manual 44 to 66 ml in mild air. The app uses 60, and half again where a hot day reaches 30°C. That extra is the app’s own estimate, because panting uses water.',
    url: 'https://www.msdvetmanual.com/multimedia/table/daily-maintenance-energy-requirements-for-dogs-and-cats', from: 'MSD Veterinary Manual; FEDIAF nutritional guidelines' },
  { what: 'What is coming where you are: a forecast, not an official warning',
    why: 'With location on and a connection, Home shows where the phone is and the worst of the next three days there. Feels like, rain, wind and the weather words (heavy rain, thunderstorm and so on) are the forecast’s own figures and codes. Air is the United States air quality index as the weather service gives it: up to 50 good, to 100 moderate, to 150 unhealthy for sensitive groups, to 200 unhealthy, to 300 very unhealthy, above that hazardous. Heat is judged against your own usual hot day, from Fit to you, so a place that is always hot is not always on alert: 3°C over it is marked to watch and 5°C as a warning, which are the app’s own lines. Your position is rounded to about 10 km, kept on this phone only and never synced, and sent to the weather service to read the forecast. Gusts are judged on the lines the United States weather service uses: 74 km/h for a wind advisory and 93 km/h for a high wind warning. Its offices set their own lines, and other countries have theirs. The dial on Home has a light for each of these, beside the lights for your own stores, and one pulse from the centre at the end of each scan: green only when the forecast shows nothing for the days it covers, and none at all with no reading. Green is not safe: it is a forecast with nothing in it. Official warnings where you live come first: this does not replace them. Weather data by Open-Meteo.com, under CC BY 4.0, on its free tier for non-commercial use.',
    url: 'https://open-meteo.com/', from: 'Open-Meteo.com (forecast and air quality); United States National Weather Service (wind); the app’s own lines for heat' },
  { what: 'Earthquakes and solar storms: two public lists, worked out on the phone',
    why: 'With a connection, Home downloads the world’s earthquakes of magnitude 4.5 and over from the USGS, and NOAA’s 3-day forecast of the planetary K index. No position is sent for either: the lists come whole, and the rest is worked out on the phone. For each earthquake of the last 3 days the app estimates the shaking where the phone is, from magnitude and distance, with the equation of Allen, Wald and Worden (2012). Amber is light shaking, intensity IV on the Modified Mercalli scale: felt indoors by many. Red is strong, intensity VI: felt by all, with slight damage. The equation was made from earthquakes of magnitude 5.0 to 7.9 within 300 km, spreads about one level either way, and knows nothing of the ground or the building: a tall building can sway for minutes in a great earthquake hundreds of kilometres away (Celebi and others, 2014). So it is a prompt to look, not a measurement, and “nothing felt” is said only while the list is under 6 hours old. A solar storm is amber at NOAA’s level G4 (severe: possible widespread voltage control problems, satellite navigation degraded for hours) and red at G5 (extreme: some grids may collapse). Lower levels are common, G3 on about 130 days in an 11-year cycle, and are shown in green. Neither light is an official warning.',
    url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php', from: 'USGS earthquake feeds; Allen, Wald and Worden (2012), J. Seismology 16: 409-433; NOAA Space Weather Scales' },
  { what: 'Climate: read from where you are, or picked by hand',
    why: 'With location on and a connection, Fit to you asks the Open-Meteo weather service for three years of daily weather where you are, and takes the month that is hottest by day: its average daily high, its average temperature and its humidity, and your altitude. Your position is rounded to about 10 km before it is sent, is sent once, and is not kept. Offline, or with location off, pick a climate instead. Each tile starts from typical figures you can change: 32°C and 80% for hot and humid, 38°C and 25% for hot and dry, 25°C and 60% for mild, 15°C and 70% for cold. For a climate picked by hand the day’s average is taken as 4°C under the high where the air is humid, 6 in between and 7.5 where it is dry, and altitude as 0: those are estimates. Altitude adds 0.47 ml of water turnover for each metre. Weather data by Open-Meteo.com, under CC BY 4.0, on its free tier for non-commercial use.',
    url: 'https://open-meteo.com/', from: 'Open-Meteo.com (weather records); the app’s own estimates for a climate picked by hand' },
  { what: 'Rain you could catch: a poor week of the month, on your own sheet',
    why: 'A millimetre of rain on a square metre is a litre. With location on and a connection, the app asks the Open-Meteo weather service for ten years of daily rain where you are, and for each month takes a poor week: the lower quartile of its seven-day runs. It counts 0.8 of what falls on the sheet you named, for evaporation, spills and the first dirty flush that is thrown away. Rain is counted for washing and flushing only: roof rain is linked to disease, and needs full treatment before it is drunk. It is never counted in rationing, which comes with drought. No day of drinking stands on rain. Your position is rounded to about 10 km before it is sent, is sent only when you tap to read the rain, and is not kept.',
    url: 'https://www.nature.com/articles/s41545-019-0030-5', from: 'Open-Meteo.com (weather records); BRANZ bulletin 503 (the share kept); Hamilton and others, npj Clean Water (2019)' },
  { what: 'Rationing: two days on, two days off',
    why: 'The cycle the Klang Valley lived on for about two months in 2014: 41 hours of supply, then 55 hours dry. A household lives on what it filled, one dry spell at a time, and takes from its store what it could not fill. The Water page shows how long that lasts. It is one place’s history, used as a yardstick.',
    url: 'https://www.malaymail.com/amp/news/malaysia/2014/02/28/list-of-areas-under-second-phase-of-water-rationing-plan/627077', from: 'Malay Mail (2014)' },
  { what: 'Drinking water, 3 litres per person a day, 4 in heat or on the move',
    why: 'Sphere gives 2.5 to 3 L a day for drinking and food as a survival need, more in a hot climate. A WHO technical note gives 3 to 4 L. The app uses 4 L when the power is off or you are on the move.',
    url: 'https://sphereprototype.conted.ox.ac.uk/standards/watersupply/accessAndWaterQuantity.html', from: 'Sphere standards' },
  { what: 'Washing and cooking water: 2, 5 or 12 litres per person a day',
    why: 'Sphere gives 2 to 6 L for basic hygiene and 3 to 6 L for basic cooking. Bare minimum is the low end of hygiene alone, Normal the low ends of both, Comfortable the high ends of both. At Bare minimum, food is cooked with part of the drinking water: Sphere’s 2.5 to 3 L is for “drinking and food”, and a WHO note’s 7 L survival allowance includes preparing food. With drinking that makes 5, 8 and 15 L. Sphere’s minimum total is 7.5 L, so Bare minimum is for a few days only.',
    url: 'https://sphereprototype.conted.ox.ac.uk/standards/watersupply/accessAndWaterQuantity.html', from: 'Sphere standards' },
  { what: 'Water you fill yourself, replaced every 6 months',
    why: 'The CDC says to replace water you stored yourself every six months, and to keep it somewhere cool and out of direct sunlight. Sealed bottles keep to their printed date. Bottled water is used before treated water.',
    url: 'https://www.cdc.gov/water-emergency/about/how-to-create-and-store-an-emergency-water-supply.html', from: 'CDC' },
  { what: 'The water in a storage water heater counts as drinking water',
    why: 'The CDC lists the tank of a tap-water heater among the clean water already inside a home, with melted ice cubes, the liquid in canned fruit and vegetables, and the toilet tank (not the bowl) when it is clear and no cleaner is used in it. Turn the heater off before draining it.',
    url: 'https://www.cdc.gov/water-emergency/about/how-to-find-clean-water-in-an-emergency.html', from: 'CDC' },
  { what: 'A tap that is not safe to drink can still be washed with',
    why: 'Under a boil-water notice the CDC says tap water is for washing hands and bodies, taking care not to swallow it, and that teeth are brushed with boiled or bottled water. A “do not use” notice is different: no contact at all, so set the taps to Off.',
    url: 'https://www.cdc.gov/water-emergency/about/drinking-water-advisories-an-overview.html', from: 'CDC' },
  { what: 'Stored drinking water is capped at 3 days and the reserve',
    why: 'A working rule, not a published figure: the app does not ask a home to hold more water than it reasonably can. The 3 days are counted at the power-off rate, the most a 3-day level asks for. Past the cap it looks for containers to fill, a way to make water safe, and a source nearby. Say what really fits in Water your home holds, on State: the app then uses your figure.',
    url: '', from: 'Working rule. Replace it with your own in Water your home holds.' },
  { what: 'Water to fill when a cut is coming: clean, closed containers to drink from; the tub and buckets to wash with',
    why: 'The CDC says to keep drinking water in food-grade containers, or failing that in one that closes tightly, and never in one that has held a toxic chemical; to label it with the date, keep it out of the sun, and replace it every six months. A bathtub is not such a container: a city water department that tells residents to fill it before a storm says the water is for flushing toilets. So the app counts a tub, buckets and basins as washing water. It counts washing water for drinking only when everything else is gone, and only for what you can boil or treat. That kills germs but takes out no soap or cleaner, so rinse the tub first. The USGS gives 36 US gallons, about 136 L, as a good average for a full tub; the other sizes are the app’s own starting figures, to be corrected from your own containers. Water you could fill never counts toward your rank, or toward what happens if everything stopped today, because it needs warning and running taps. A scenario counts it only when you say a cut usually comes with warning, or that your taps keep running for a while in a power cut. Kept filled, it is stored water, and counts everywhere.',
    url: 'https://cdc.gov/water-emergency/about/how-to-create-and-store-an-emergency-water-supply.html', from: 'CDC; City of Tampa Water Department; USGS Water Science School' },
  { what: 'One sealed day of drinking water held back',
    why: 'A working rule, not a published figure: at home the plan never uses the last sealed day per person, so there is water to leave with. Set it to 0 to count everything.',
    url: '', from: 'Working rule. Change it under Rations and rules.' },
  { what: 'Pool water is for washing only',
    why: 'Health departments list swimming pools among water not to drink. Some guidance allows it after treatment; the app takes the cautious line. Flood water is never used, because sewage and chemicals cannot be boiled out.',
    url: 'https://doh.wa.gov/sites/default/files/legacy/Documents/Pubs/331-115-PrinterFriendly.pdf', from: 'Washington State Department of Health' },
  { what: 'Food at Normal or Comfortable, 2,100 kcal per adult',
    why: 'The planning figure the UN food and refugee agencies use for emergency rations. It is an average per person across a whole population, children included; the app uses it for each adult. Bare minimum (1,600) is a working rule of the app, not a published ration: a deliberate shortfall for a few days.',
    url: 'https://www.unhcr.org/uk/sites/uk/files/legacy-pdf/3b9cbef7a.pdf', from: 'WFP and UNHCR guidelines' },
  { what: 'Protein, 60 g per adult a day',
    why: 'The same guidelines plan a ration with 10 to 12% of its energy from protein. At 2,100 kcal that is 53 to 63 g.',
    url: 'https://ennonline.net/fex/3/summary', from: 'Summary of the WFP and UNHCR guidelines' },
  { what: 'Oil counts for at most 10% of the calories',
    why: 'A working rule, not a published figure: a bottle of oil holds many calories, but nobody lives on oil, so it is capped. The guidelines above take 17% of energy from fat across all the food in a ration.',
    url: '', from: 'Working rule. Change it under Rations and rules.' },
  { what: 'On the move, 2,700 kcal per adult',
    why: 'Midpoint of the "active" estimates for a man (3,000) and a woman (2,400) aged 26 to 30. Carrying a pack on foot can need more.',
    url: 'https://www.fda.gov/media/112972/download', from: 'Dietary Guidelines for Americans' },
  { what: 'The toilet: 6 pees and 1.1 poos a person a day, until you count your own',
    why: 'With no tap, each use of the toilet takes a bag. The app starts each person on the medians a review of the medical literature found, with one use to a bag, and marks the figure as an estimate. Your own count on a normal day, and how many uses you put in one bag, take its place. One use to a bag is the app’s own starting point.',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC4500995/table/T0012', from: 'Rose and others 2015, Critical Reviews in Environmental Science and Technology' },
  { what: 'A toilet with no tap: bags, something that soaks up, soap',
    why: 'A state health department’s instructions for when the toilet cannot be flushed: a strong bag inside the bowl or a bucket, cat litter or similar in it, tied when full and kept away from children and pets, and hands washed after.',
    url: 'https://doh.wa.gov/fj/node/5926', from: 'Washington State Department of Health' },
  { what: 'Hand sanitiser: 60% alcohol or more',
    why: 'Soap and water are best. Where there is none, the US health agency says to use a sanitiser of at least 60% alcohol. It does not work well on hands that are visibly dirty.',
    url: 'https://www.cdc.gov/clean-hands/about/hand-sanitizer.html', from: 'US CDC' },
  { what: 'Daily medicine: its lowest point, not today’s count',
    why: 'The app’s own rule. Medicine runs down between restocks, so what you hold today says little. The app counts your doses down from the day you counted them, and reads the lowest point: the days you hold today, less the days until your next restock. Medicine past its date counts for nothing. The app gives no doses and never asks what a medicine is for.',
    from: 'The app’s own rule' },
  { what: 'Rehydration salts: a floor for your household',
    why: 'The WHO calls three or more loose stools a day diarrhoea. Its plan for treating it at home gives 50 to 300 mL of solution after each loose stool, by body weight, and says to see a health worker when a child is no better in three days. The app multiplies the three for each person, and reads what one sachet makes from your own pack. The combination is the app’s own, and the amounts come from a table for children by weight.',
    url: 'https://medicalguidelines.msf.org/en/viewport/mme/english/appendix-14-plan-rehydration-who-32408338.html', from: 'WHO treatment plan A, as given in the MSF clinical guidelines' },
  { what: 'Floodwater and wounds',
    why: 'The US health agency says floodwater can carry what infects a wound, the skin and the gut: stay out of it, wear boots and gloves if you must go in, wash a wound with soap and clean water and keep it covered.',
    url: 'https://www.cdc.gov/disasters/floods/floodsafety.html', from: 'US CDC' },
  { what: 'Diarrhoea: rehydration salts first',
    why: 'The WHO says the most severe threat of diarrhoea is the water and salts the body loses, and that it is treated with oral rehydration salts.',
    url: 'https://www.who.int/news-room/fact-sheets/detail/Diarrhoeal-Disease', from: 'WHO' },
  { what: 'Heat stroke: cool first',
    why: 'The international first-aid review advises cooling a person with heat stroke at once, by putting them in water up to the neck where that can be done and by any other active cooling where it cannot. The WHO calls heat stroke a medical emergency.',
    url: 'https://costr.ilcor.org/document/first-aid-cooling-techniques-for-heat-stroke-and-exertional-hyperthermia', from: 'ILCOR first aid task force' },
  { what: 'A first-aid kit for every four people',
    why: 'The American Red Cross lists what a first-aid kit for a family of four holds, and says to check it and replace what is out of date. The app asks for one kit for every four people. The scaling is the app’s own.',
    url: 'https://www.redcross.org/get-help/how-to-prepare-for-emergencies/anatomy-of-a-first-aid-kit.html', from: 'American Red Cross' },
  { what: 'Pet water, 0.3 litres per small pet a day',
    why: 'The veterinary maintenance formula (30 × body weight in kg + 70 ml a day) gives about 0.2 L for a 4 to 5 kg animal. 0.3 L adds a margin. Raise it for larger pets.',
    url: 'https://www.merckvetmanual.com/emergency-medicine-and-critical-care/fluid-therapy/maintenance-fluid-plan-in-animals', from: 'Merck Veterinary Manual' },
  { what: 'Butane can, 70 minutes',
    why: 'Makers of common 10,000 BTU cassette stoves quote about 65 to 75 minutes per 250 g can at full flame. A low flame lasts longer. Check your stove.',
    url: 'https://www.mtckitchen.com/iwatani-portable-butane-stove-cassette-feu-ecopremium-epr-a', from: 'Iwatani EPR-A specification (retailer listing)' },
  { what: 'A child under 10 drinks a share of an adult\'s water: 0.45 under 1, 0.6 from 1 to 3, 0.75 from 4 to 6, 0.95 from 7 to 9',
    why: 'EFSA sets adequate daily water intakes of about 1.0 L in the first year, 1.3 L at 2 to 3 years, 1.6 L at 4 to 8, and 2.1 L (boys) at 9 to 13, against 2.5 L for men and 2.0 L for women. Each share is the child\'s figure over the adult average of 2.25 L, rounded up to the next 0.05, so a child\'s water rises with the adults\' in heat. It is never counted under the child\'s own figure, however low the adults\' is set. From 10 years a person counts as an adult.',
    url: 'https://doi.org/10.2903/j.efsa.2010.1459', from: 'EFSA, Dietary reference values for water (2010)' },
  { what: 'A child under 10 eats its own need: 775 kcal a day under 1, 1,252 from 1 to 3, 1,573 from 4 to 6, 1,978 from 7 to 9',
    why: 'The daily energy requirements of the FAO, WHO and UNU, which are worldwide. Each band takes its highest figure: boys at the band’s top age. A child’s need is its own, so it does not shrink when the adults’ figures are fitted lower; it still follows the household when it cuts back or is on the move. From 10 years a person counts as an adult.',
    url: 'https://www.fao.org/3/y5686e/y5686e06.htm', from: 'FAO/WHO/UNU, Human energy requirements (2001)' },
  { what: 'Boiling makes water safe: a rolling boil for 1 minute',
    why: 'It kills bacteria, viruses and parasites. It does not remove fuel or chemicals, so flood water is never used.',
    url: 'https://www.cdc.gov/water-emergency/about/drinking-water-advisories-an-overview.html', from: 'CDC' },
  { what: 'Cooking flame: worked out from the meals your own food makes',
    why: 'The app plans meals from the food you hold, oldest first, for up to 30 days, and counts the flame they take: each food that needs cooking is one pot in each meal it is part of, and at most two pots a day, since a pot is cooked for more than one meal. The average is your minutes a day, so a shelf of rice asks for more gas than a shelf of cans, and food that needs no cooking asks for none. The time printed on a pack comes first: type it on the item. Without it the app uses its own starting figures, from cold and with the water brought to the boil: 25 minutes for rice and grains, 8 for noodles, porridge and soups, 4 for a hot drink, 12 for anything else. They are estimates, not published figures. With no food logged yet the app takes 30 minutes a day. You can type your own figure under Rations and rules; your rank never counts less than your meals need.',
    url: '', from: 'The app’s own working, from your stock. The pack’s own time is better.' },
  { what: 'Boiling a litre of water, about 4 minutes of flame',
    why: 'Arithmetic, not a measurement. Heating a litre from about 28°C to the boil takes roughly 300 kJ; butane holds about 46 MJ a kilogram, and a pot on a small stove captures perhaps 40 to 50% of it. That is 13 to 16 g of gas a litre, about 4 minutes at 70 minutes a can. Time a litre on your own stove and change it.',
    url: '', from: 'Estimate. Change it under Rations and rules.' },
  { what: 'A portable stove counts only with somewhere ventilated to use it',
    why: 'Burning gas, wood or charcoal gives off carbon monoxide. The CDC and Health Canada say never to use a camp stove or charcoal grill indoors, the CDC adds even with windows open, and not outdoors beside an open window either. Singapore’s product-safety office asks only for a well-ventilated place. The app counts a gas stove on a balcony or beside a wide-open window, warns about the window, and never counts a closed room. Wood and charcoal are for the open air only.',
    url: 'https://www.cdc.gov/co/faqs.htm', from: 'CDC' },
  { what: 'Fridge 4 hours, freezer 24 to 48 hours without power',
    why: 'With the doors kept shut, a fridge keeps food safe for about 4 hours, a full freezer for about 48 hours and a half-full one for about 24.',
    url: 'https://www.foodsafety.gov/blog/avoid-foodborne-illness-during-temporary-power-outages', from: 'FoodSafety.gov' },
  { what: 'In a power cut: unplug electronics, and plan for medicine and equipment that need power',
    why: 'The US emergency agency says to disconnect appliances and electronics, because power can return with surges that damage them, and to have a plan for medicine that is kept cold and for medical devices that run on power.',
    url: 'https://www.ready.gov/power-outages', from: 'Ready.gov (FEMA)' },
  { what: 'No shopping for the first 3 days of an event',
    why: 'A working rule, not a published figure: open shops are busiest and emptiest at the start, so food, fuel and pet food are counted for those days even when shops are open. Set it to 0 to count on open shops from day one.',
    url: '', from: 'Working rule. Change it under Rations and rules.' },
  { what: 'Devices you would run in a cut: typical watts to start from, and 15% more on a wall plug',
    why: 'List what you would run, on the Power board. Each device is watts times hours a day, and is kept on at a level: Bare minimum, Normal or Comfortable. A device on a power station’s mains socket costs more than it uses, because the station has to make mains power: makers of power stations plan with 85% of the capacity for this, and say USB and DC outputs lose less. So a wall-plug device is counted at its use divided by 0.85, and a USB or DC one as it is. The typical figures are a start, to be corrected from the label: a stand fan 58 W and a ceiling fan 73 W, a router 5 to 20 W, a laptop 50 W, a 36-inch TV 40 to 60 W, a common CPAP machine 53 W. A fridge and an air-con draw only part of their rated watts, and how much follows your own climate. For a fridge it is 0.019 for each degree between the room and its inside (about 4°C), and never under one third. That line passes close to three published figures: about one third in homes in the United States, 0.386 measured in an office in Malaysia, and the 0.45 the same study chose for homes in Southeast Asia. None of the three gives a room temperature: the app reads them as 21.5°C, 25°C and 28°C. Your room is taken at the average temperature of your hottest month, as there is no cooling in a cut. For an air-con it is 0.087 for each degree a hot day is over 25°C. One study measured 0.4 in an office, with 29 to 30°C outside and 25°C inside, and used 0.6 for homes: the line gives 0.4 at 29.5°C and 0.6 at 32°C. It is the rougher of the two. Until your climate is set, a fridge is taken at 0.4 and an air-con at 0.6. The hours a day are the app’s own starting guesses. Your rank counts the devices you keep on at Bare minimum, because they are what you cannot do without.',
    url: 'https://www.eria.org/RPR_FY2012_No.19_Annex_1.pdf', from: 'ERIA (appliance study, Malaysia); Penn State EGEE 102 appliance table; Virginia Tech energy series; ResMed; power-station makers’ runtime guides' },
  { what: 'Power without a device list: one figure of your own, or 18 Wh a day for each phone, half of that at Bare minimum, and 10 Wh for light',
    why: 'With no devices listed you can type one figure for everything, in Wh a day, on the Power board. Without either the app counts the essentials only, and grab bags always use the essentials. The essentials are an estimate, not a published standard. One full charge of a phone is about 15 to 19 Wh (a 4,000 to 5,000 mAh battery at 3.85 V). At Bare minimum the app counts half a charge a day: low-power mode, and one phone kept for news and calls. 10 Wh runs a small LED lantern for a few hours. A power bank is counted at 85% of the watt-hours stored in it, because some is lost on the way to the phone: bench tests of banks measured 80 to 91%. The watt-hours stored are the figure printed on its label, or mAh × 3.7 V ÷ 1000 when the label gives only mAh.',
    url: '', from: 'Estimate. Change it under Rations and rules to match your devices.' },
  { what: 'Scenario lengths',
    why: 'Three days for a grab bag and two weeks at home follow common public-health advice. The other lengths are planning choices. Change them freely.',
    url: 'https://www.cdc.gov/water-emergency/about/how-to-create-and-store-an-emergency-water-supply.html', from: 'CDC' },
  { what: 'A vehicle: fuel kept above half, and a kit in the car',
    why: 'Ready.gov says to keep at least half a tank at all times, because pumps stop in a power cut and stations may be shut. Its kit for the car lists jumper cables, a reflective triangle, a car phone charger and a map. The pieces it lists for snow and ice are left out.',
    url: 'https://www.ready.gov/car', from: 'Ready.gov (FEMA)' },
  { what: 'Each grab bag is measured on its own, for an equal share of the household',
    why: 'A bag only helps whoever is carrying it, and a household can be split up. So each bag is asked for its share of the 3 days away: with two bags, half each. This is the app’s own rule.',
    from: 'The app’s own rule' },
  { what: 'A vehicle and a safe house never hold the rank back',
    why: 'Not every household has one, and a household is not marked down for owning a car. Each has a level of its own instead. Stock kept at a safe house is not counted at home.',
    from: 'The app’s own rule' },
  { what: 'Ranks by time: 3 days, a week, two weeks, then longer',
    why: 'The American Red Cross asks for a 3-day supply to leave with and a 2-week supply at home. A week, a month, three months and a year are the app’s own steps, not a published standard. From a week up, a rank is measured at Normal, not the Bare minimum.',
    url: 'https://redcross.org/get-help/how-to-prepare-for-emergencies/survival-kit-supplies.html', from: 'American Red Cross' },
  { what: 'Fallbacks: ways that fail differently, two of each at a week',
    why: 'The US Army plans its communications with four ways in order: a primary, an alternate, a contingency and an emergency one, known as PACE. The United States agency for emergency communications gives public-safety agencies the same method, and says that means which depend on the same device and the same network are not separate ways. The app borrows that rule for six jobs in a home: drinking, making water safe, eating, light, phone power and leaving. It lists the ways your household has from your answers and your gear, and counts only those that do not depend on the same thing: an electric hob and a gas hob that needs mains power to light are one way. A way of drinking, eating or charging counts once there is a day of it, measured with your own figures. Candles count when you have them and are never suggested. Asking for two ways at a week, three at a month and four at three months is the app’s own step, not a published standard.',
    url: 'https://www.cisa.gov/resources-tools/resources/leveraging-pace-plan-emergency-communications-ecosystem', from: 'CISA and NCSWIC, Leveraging the PACE Plan into the Emergency Communications Ecosystem (the method; it cites the US Army field manual FM 6-02). The counts are the app’s own' },
  { what: 'Drills: an evening without power, the way out, two days on your stores',
    why: 'A list cannot show a torch that is flat or a bag that is too heavy. A drill can. The app has three, each proving one rank: an evening with no mains power, leaving with the bags against a timer, and two days of living on your stores. One is offered at a time, the smallest first, and only for a rank you hold; no rank waits for a drill. What a drill finds stays on a list until you tick it as fixed. The American Red Cross asks households to practise their way out at least twice a year, so the leaving drill is due again after six months. The two drills at home are due again after a year: that step, and the drills themselves, are the app’s own. The litres of water a household counts during its two days are shown as its own figure, a person a day.',
    url: 'https://www.redcross.org/content/dam/redcross/local/NCCR/148816preparednesshandout.pdf', from: 'American Red Cross, Be Prepared handout (practising the way out twice a year). The drills and the yearly step are the app’s own' },
  { what: 'Classes: valid until the date on the certificate, practised every 90 days',
    why: 'A class counts until its certificate ends. The app does not guess that date: you enter it, or say how many years the certificate is valid for. Hands-on skills fade much sooner than a certificate does. A study of 257 workplace first aiders in Canada found skills falling within 30 to 90 days of a class, and its authors suggest refreshing them about every 90 days. It compared groups by time since their class and did not follow the same people, so it shows a pattern, not a rate. The bar under a class therefore fills over 90 days without practice and turns amber. It is a nudge: no rank waits for it. The American Red Cross asks that at least one person in a household is trained in first aid and CPR, which is what the ladder asks for from Ready to leave.',
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC3044091', from: 'Anderson, Gaetz and Masse, Scandinavian Journal of Trauma, Resuscitation and Emergency Medicine, 2011 (peer reviewed). American Red Cross, Be Prepared handout' },
  { what: 'Away from home: everyday carry, and a get-home bag for one person for one day',
    why: 'Most days a household is not all at home. Tokyo’s disaster guide asks people to carry the least they would need every day, in case something happens while they are out; the app asks for three things from its longer list: a light, phone power and some cash. Tokyo also asks people who cannot get home after a large earthquake not to set off at once: to wait at work or somewhere safe, for up to three days, and to walk home only once it is safe, with walking shoes kept at work and the route checked beforehand. Crowds on the roads block rescue in the first three days, and walking exposes people to aftershocks. A get-home bag follows from that: kept at work or in the car, and measured for one person for one day, with water, food that needs no cooking, a light and phone power from your own figures. One day, and those four things, are the app’s own step. An employer in Tokyo is asked to keep three days of supplies; where yours does not, pack for longer.',
    url: 'https://www.bousai.metro.tokyo.lg.jp/content/e_book_04/guide-english/book/pageindices/index41.html', from: 'Tokyo Metropolitan Government, disaster prevention guide in English, page 41 (people who cannot get home). Shinjuku City, citing Tokyo Bousai pages 90 and 91 (what to carry every day). The one-day test is the app’s own' },
  { what: 'The line in the ranks: the essentials up to two weeks, Mastery above',
    why: 'The ranks have one line. A household that reaches Two weeks has covered the essentials: it can stay home for two weeks with nothing running, leave at short notice, and do each vital job two ways. The app takes that as good enough to pull through. The American Red Cross asks for a 3-day supply to leave with and a 2-week supply at home. The ranks above the line are Mastery: a month, three months, a year, every place at its ceiling. They show how far preparation can go, further than anyone needs. Where the line sits is the app’s own choice, placed at the Red Cross figure for the home. Two weeks is checked by the same rows as a week, at twice the length: water, food, phone power and pet food.',
    url: 'https://www.redcross.org/get-help/how-to-prepare-for-emergencies/survival-kit-supplies.html', from: 'American Red Cross, survival kit supplies (3 days to leave with, 2 weeks at home). The line itself is the app’s own' },
  { what: 'Grab bags: a reserve for leaving, or counted at home',
    why: 'A litre in a grab bag cannot be drunk at home and also carried out of the door. A household can keep what its grab bags hold as a reserve: then their water, food, pet food, cooking fuel and stored power are not counted at home, and the days at home are what the home itself holds. Gear in a bag still counts at home, because a torch, a filter or a stove is not used up by being used. A household that starts today has the reserve from the start. One that started earlier is asked, and sees its days and its rank both ways before it chooses.',
    url: '', from: 'The app’s own rule. Change it under Rations and rules.' },
  { what: 'The loadout: eight essentials, and how far it can go',
    why: 'Each adult has a loadout: a slot for each of 21 things, nine worn, seven in the pockets and five in the day bag. Eight of them are the essentials: a light, phone power, cash, water, a mask, a whistle, papers and medicine. With each of the eight carried, the Basic set is whole. The first three are asked of everyone, every day. Above the Basic set the loadout is extra: the higher sets and the count of slots filled show how far it can go, and no rank waits for any of it. The things come from lists that official bodies publish for an emergency bag: the American Red Cross lists a flashlight, extra cash, a multi-purpose tool, a first-aid kit, a phone charger, contact information and maps; Tokyo adds a whistle, a water bottle, a radio, work gloves, a raincoat and walking shoes. A mask, eye protection, a hat, a watch, a lighter, pen and paper, a tourniquet, something for the neck and the day bag itself are the app’s own additions, from what practitioners carry. A tourniquet counts with or without a bleeding-control class; without one its slot carries a warning, because one put on wrong often fails. A multitool counts with or without a blade: carry a blade only where the law allows it. Which things are essentials is the app’s own choice. The household stands where its least equipped adult stands. A thing is filled by a real piece: an item the household has logged, picked from the gear kept at home or added on the spot, so a loadout shows what is really carried and not what was ticked. Cash, documents and personal medicine hold no piece: a tap on how they are carried is enough. A piece that is carried is still kept with the gear at home, and counts there like everything else at hand; one that is put in a grab bag belongs to the bag. A tick made before pieces could be picked still counts, and the page asks for the real piece.',
    url: 'https://www.redcross.org/get-help/how-to-prepare-for-emergencies/survival-kit-supplies.html', from: 'American Red Cross, survival kit supplies. Shinjuku City, citing Tokyo Bousai. The slots and the sets are the app’s own' },
  { what: 'The loadout’s tiers: a test, never a price or a brand',
    why: 'Each thing of the loadout has a ladder of up to five tiers: Improvised, Basic, Rated, Pro and Grail. A tier is something that can be checked on the piece itself: a rating printed on it, a feature it has, or how it is carried. Improvised is something else doing the job, or what a person falls back on with nothing carried: it does not fill a slot. Basic is the essentials line: a slot is filled at Basic or better. Rated and Pro ask for more: a published standard or a stated figure where there is one, then the features that matter in use. Grail is the top: the most a piece of its kind can do, or the finest build of it. A ladder ends where real gains end, so some stop at Rated or Pro. A piece that has not been graded reads as Basic. A set is whole when every one of the eight essentials is at that tier, or at the top of its own ladder: Basic set, Rated set, Pro set, Grail set. Fully slotted means all 21 slots are filled. Each slot’s sheet names what its tiers are based on; what sits in which tier is the app’s own reading. No rank waits for a tier or a set.',
    url: '', from: 'The app’s own rule. Each slot’s sheet names its source.' },
  { what: 'The loadout’s notes: the law, a flight, a class, a licence',
    why: 'A slot can carry a note, and a note never fills or empties a slot by itself. A tool: a blade in a public place can be an offence, so the app warns and leaves the choice to you. A power bank: the airlines’ rule, and whether what you carry is over 100 Wh. The app goes by the watt-hours stored in the piece, which is what the label reads. A figure worked out from mAh is an estimate, so between 90 and 100 Wh it asks you to read the label. Nothing holds a slot back. A tourniquet counts with no bleeding-control class logged, and an amateur radio with no licence: the app warns, and the slot stays marked until the class or the licence is logged with the classes, with the date it ends. Two-way radios that need no licence differ by country. A satellite watch or messenger works only where its service covers: the app keeps no list of countries for that, because the lists change, and asks you to check before you buy. Where a rule differs by country, the app gives the words that hold anywhere, and adds a line for the country the phone’s clock is set to when it has read that country’s rule: today that is Malaysia, for blades and for radios. Nothing is sent anywhere to learn the country. This is not legal advice.',
    url: '', from: 'The app’s own rule. Each note names where it was read.' },
  { what: 'The loadout’s field view: the condition of what is carried',
    why: 'The Field view shows whether what an adult carries is in order today, from the dates the household gave and nothing else. A piece can have a best-before date, and a check or recharge every so many months: both are set under its details. A best-before date is due soon in its last 30 days, and expired once it has passed. A check is due soon in its last 3 days, and overdue after that. These are the days To do goes by. The bar on a tile is the share of the time that is left: of the check’s interval, or of the time from the day the piece was logged to its date. A piece with no date has nothing to keep up, and the app assumes nothing about it. Medicine has no piece: it can be given the day it is good until, which is the earliest date on what is carried, and the app never asks what it is. That day is listed on To do with the other dates.',
    url: '', from: 'The app’s own rule, on the household’s own dates.' },
  { what: 'Gas kept indoors: no more than a month of your own cooking',
    why: 'The app’s own judgement, not a published figure. Gas you will not burn adds risk and no days, so the app asks for what your plan needs and stops at a month of your own cooking in cans, as worked out from the meals your food makes: about 13 cans of 250 g at 30 minutes of flame a day. It is never sized on less than boiling your drinking water takes, so food that needs no cooking does not bring it to nothing. Past that it looks to a safe house. Published limits differ widely from one country to the next and are shown for reference: fire codes in the United States that follow NFPA 58 allow about 0.9 kg in a home, and Singapore allows 30 kg in a dwelling without a licence. Check the rule where you live; your building may have its own. What does not change is on the can itself: keep it out of the sun and under 50°C, so never in a parked car, and away from the stove. Set your own limit under Rations and rules.',
    url: 'https://codes.ohio.gov/assets/laws/administrative-code/rules/1301/7/1301$7-7-61_eff_1_5_19.pdf', from: 'The app’s own judgement. For reference: the Ohio Fire Code, which follows NFPA 58' },
  { what: 'No generator in a flat',
    why: 'The CDC says a generator is only ever used outdoors, at least 20 feet from windows and doors, because its exhaust holds carbon monoxide. The US environment agency adds: never on a balcony. A flat has nowhere that qualifies, so the app does not plan on one there.',
    url: 'https://www.cdc.gov/nceh/multimedia/infographics/carbon_monoxide_danger.html', from: 'CDC' },
  { what: 'A place cannot be asked for more than it can hold',
    why: 'The app’s own rule. Each place has a ceiling: what it can hold and safely do. Stored water stops at the figure you give for your home. When a home is at its ceiling and still short of a rank, the rank asks for a safe house for the rest. A safe house counts for the days its own water and its own ready-to-eat food cover, once you have said how you would get there.',
    from: 'The app’s own rule' },
  { what: 'The figure on the Operator’s page',
    why: 'The body is the MakeHuman base model, shaped male, female or in between, and drawn by the app’s own tools. Nothing on it is drawn by hand. The model and its shapes are in the public domain (CC0).',
    url: 'https://static.makehumancommunity.org/about/license.html', from: 'MakeHuman Community' },
  { what: 'The icons of the loadout',
    why: 'Icons made by Delapouite, Lorc and Sbed, used as they are. Available on game-icons.net under the Creative Commons Attribution 3.0 licence.',
    url: 'https://game-icons.net', from: 'game-icons.net, CC BY 3.0' },
];

// The household's relay (a Cloudflare Worker). It only ever receives encrypted data. It can be changed when starting sync.
export const RELAY_URL = 'https://prep-relay.joshuamoh9901xs.workers.dev';
