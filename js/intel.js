// Gear intel: looking a piece of gear up on the web, and the checks a found fact must pass before it is offered.
// The online model searches and reports what pages say. It never works a figure out. The app reads each figure from the words
// the model quotes, checks the unit, checks the page was one the search really returned, and offers it as a draft to tick.
// Pure: nothing here touches the page, the store or the network.

import { MAH_VOLTS, whOfMah, whStored } from './calc.js';

export const MAX_PIECES = 5;      // one run
export const MAX_SEARCH = 2;      // searches for one piece
export const MAX_SPECS = 3;       // other facts for one piece

import * as FX from './facts.js';

const NUMBER = '(\\d[\\d,]*(?:\\.\\d+)?)';
// A unit followed at once by "/", or by "per minute" and the like, is a rate (litres a minute, watt-hours a kilo), not the figure
// asked for. "20,000mAh / 74Wh", with space round the stroke, is two figures side by side.
const RATE = '(?!\\/|\\s+(?:per|a|an|each)\\s+(?:min|minute|hour|hr|h|second|sec|s|day|kg|kilo|kilogram)\\b)';
// Pages write "0.02-micron" and "10,000+ liters": a plus sign or a hyphen may stand between the figure and its unit.
const unit = (words, by = 1) => [new RegExp(NUMBER + '\\+?[\\s-]*(?:' + words + ')' + RATE, 'gi'), by];

/**
 * What can be asked about a piece. say: what the model is told to find. units: how the app reads the figure out of the quoted
 * words, each with what to multiply by (a kilowatt-hour is exactly 1,000 watt-hours; nothing else is converted). feeds: the
 * item's own field the fact fills, for the facts the app's figures stand on. The rest go to the item's notes.
 * grade: the fact is one a ladder tests, so it is also kept on the piece (its spec) for the app to grade it by (grade.js).
 * also: words the quote must hold beside the figure, so that "4 h" is not read as the run time on low unless the quote says low.
 * read: the app reads the value out of the quoted words itself, and takes nothing from the model: [[what to find, the value]].
 * A flag is a read that is true when the words are there. A quote that says no, not or without is not taken as a yes.
 */
const W = [unit('w\\b|watts?\\b')], HOURS = [unit('h\\b|hrs?\\b|hours?\\b')];
const flag = (label, say, re, extra) => ({ label, say: 'whether ' + say + ', only if a page says so', grade: true, flag: true, read: [[re, true]], ...extra });
export const KEYS = {
  wh: { label: 'Energy', unit: 'Wh', feeds: 'cap', lo: 1, hi: 100000, say: 'the rated energy in watt-hours, exactly as the maker states it',
    units: [unit('wh\\b|watt[- ]?hours?\\b'), unit('kwh\\b', 1000)] },
  mah: { label: 'Capacity', unit: 'mAh', feeds: 'cap', lo: 100, hi: 1000000, say: 'the rated capacity in mAh, only if the maker states no watt-hours',
    units: [unit('mah\\b')] },
  out_w: { label: 'Output', unit: 'W', grade: true, lo: 1, hi: 50000, say: 'the continuous AC output in watts', units: W },
  surge_w: { label: 'Surge', unit: 'W', grade: true, lo: 1, hi: 100000, say: 'the surge or peak AC output in watts, quoted with the word surge or peak', units: W, also: /surge|peak|start/i },
  solar_w: { label: 'Solar input', unit: 'W', grade: true, lo: 1, hi: 20000, say: 'the most solar input it accepts in watts, quoted with the word solar', units: W, also: /solar|\bpv\b|panel/i },
  cycles: { label: 'Cycle life', unit: 'cycles', grade: true, lo: 100, hi: 100000, say: 'the cycle life its maker claims, in cycles', units: [unit('\\+?\\s*(?:life\\s+|charge\\s+)?cycles?\\b')] },
  cells: { label: 'Cells', grade: true, say: 'the kind of battery cell inside, in the page\'s own words (LiFePO4 or LFP, NMC, lithium-ion)',
    read: [[/LiFePO4|\bLFP\b|lithium[- ]iron[- ]phosphate/i, 'LFP'], [/\bNMC\b|\bNCM\b|li(?:thium)?[- ]?ion|ternary/i, 'Li-ion']] },
  car_in: flag('Charges from a car socket', 'it can be recharged from a car\'s 12 V socket', /\b(?:car|vehicle|cigarette)\b[^.;]{0,40}(?:charg|input|adapt|socket)|(?:charg|input)[^.;]{0,40}\b(?:car|vehicle|12\s?v|cigarette)\b/i, { not: /\boutputs?\b/i }),      // a 12 V socket that gives power out is not a way to refill it
  pd_w: { label: 'USB-C output', unit: 'W', grade: true, lo: 5, hi: 500, say: 'the most watts one USB-C port gives, quoted with the words Power Delivery, PD or USB-C', units: W, also: /power delivery|\bPD\b|usb[- ]?c|type[- ]?c/i },
  two_out: flag('Charges two devices at once', 'it can charge two or more devices at the same time', /\b(?:two|2|three|3|four|4|dual|multiple|several)[\s-]+(?:usb[- ]?[ac]?[\s-]+|output[\s-]+|charging[\s-]+)*(?:devices?|ports?|outputs?|phones?)\b|simultaneous|at (?:the same time|once)/i),
  gives_pct: { label: 'Delivered', unit: '%', grade: true, lo: 30, hi: 100, say: 'the share of its rated energy an independent tester measured it to deliver, in percent; never the maker\'s own claim',
    units: [unit('%|percent\\b')], also: /deliver|usable|measur|tested|efficien|actual/i },
  ip: { label: 'Sealing', grade: true, say: 'its IP rating against water and dust, such as IPX4 or IP67', read: [[/\bIP\s?([X\d])\s?(\d)\b/i, m => `IP${m[1].toUpperCase()}${m[2]}`]] },
  litres: { label: 'Treats', unit: 'L', feeds: 'cap', lo: 0.1, hi: 10000000, say: 'how many litres one unit treats before it is spent or must be replaced (one cartridge, one tablet, one bottle of drops)',
    units: [unit('l\\b|litres?\\b|liters?\\b')] },
  kind: { label: 'Type', feeds: 'kind', words: ['filter', 'purifier', 'tablets', 'uv'], names: { filter: 'filter (not viruses)', purifier: 'purifier (stops viruses too)', tablets: 'tablets or drops', uv: 'UV pen' },
    say: 'which one it is by the maker\'s own claims: "filter" (bacteria and parasites, no claim for viruses), "purifier" (the maker claims viruses too), "tablets" (tablets or drops), "uv" (a UV light)' },
  tab: { label: 'Chemical', feeds: 'chem', names: { clo2: 'chlorine dioxide', chlorine: 'chlorine', iodine: 'iodine' }, say: 'for tablets or drops, which chemical they are: chlorine dioxide, chlorine (NaDCC and bleach are chlorine) or iodine',
    read: [[/chlorine dioxide|\bClO2\b/i, 'clo2'], [/\biodine\b/i, 'iodine'], [/\bNaDCC\b|dichloroisocyanurate|troclosene|hypochlorite|\bchlorine\b|\bbleach\b/i, 'chlorine']] },
  pore: { label: 'Pore size', unit: 'micron', grade: true, lo: 0.001, hi: 5, say: 'the pore size in microns', units: [unit('microns?\\b|µm|μm|um\\b')] },
  std: { label: 'Tested to', grade: true, say: 'the named test for microbes it passed: NSF P231, NSF P248, the EPA guide standard, or the WHO scheme',
    read: [[/\bP231\b/i, 'NSF P231'], [/\bP248\b/i, 'NSF P248'], [/\bEPA\b[^.;]{0,60}\b(?:guide|standard|protocol)/i, 'EPA guide standard'], [/\bWHO\b|World Health Organi[sz]ation/, 'WHO scheme']] },
  backflush: flag('Can be cleaned in the field', 'it can be backflushed, or cleans itself', /back[- ]?flush|back[- ]?wash|self[- ]clean|cleans itself|field[- ](?:clean|maintain|servic)/i, { neg: false, not: /(?:cannot|can['’]t|not|never) be (?:back|clean)|no way to clean/i }),      // "self-cleaning: no backflushing needed" is a yes
  eol: flag('Shows or stops when spent', 'it stops flowing, or shows clearly, when its cartridge is spent', /stops? (?:flowing|pumping|working)|(?:will not|won\'t|no longer) (?:flow|pump)|fail[- ]?safe|end[- ]of[- ]life|indicator/i, { neg: false }),
  barrier: flag('A barrier, not a medium', 'it filters through hollow fibre or a membrane', /hollow[- ]fib(?:er|re)|ultrafilt|membrane/i),
  cert: { label: 'Certified', grade: true, say: 'the safety certification mark it carries, such as CSA, ETL, AGA, UL, JIA or CE to EN 521',
    read: [[/\bCSA\b/, 'CSA'], [/\bETL\b|\bIntertek\b/i, 'ETL'], [/\bAGA\b/, 'AGA'], [/\bUL\b/, 'UL'], [/\bJIA\b/, 'JIA'], [/\bEN\s?521\b/i, 'EN 521'], [/\bCE\b/, 'CE']] },
  cutoff: flag('Cuts off an overheated can', 'it has a safety device that cuts the gas or ejects the can when the can overheats',
    /over[- ]?pressure|pressure[- ]sens\w+|safety (?:shut|cut)[- ]?off|auto(?:matic)?(?:ally)? (?:shuts?|cuts?)[- ]?off|ejects? the (?:can|cartridge|canister)/i),
  lumens: { label: 'Light', unit: 'lm', grade: true, lo: 1, hi: 1000000, say: 'the brightest setting in lumens', units: [unit('lm\\b|lumens?\\b')] },
  runtime: { label: 'Runs', unit: 'h', grade: true, lo: 0.1, hi: 100000, say: 'the longest run time in hours', units: HOURS },
  low_h: { label: 'Runs on low', unit: 'h', grade: true, lo: 0.1, hi: 100000, say: 'the run time on its lowest setting in hours, quoted with the name of that setting', units: HOURS, also: /\b(?:low|lowest|eco|moonlight|firefly|min(?:imum)?|dim)\b/i },
  drop_m: { label: 'Drop rating', unit: 'm', grade: true, lo: 0.3, hi: 30, say: 'the height in metres it is rated to survive a drop from', units: [unit('m\\b|met(?:er|re)s?\\b')], also: /drop|impact|fall/i },
  regulated: flag('Regulated output', 'its maker says the brightness is regulated or constant as the battery drains', /\b(?:regulated|constant (?:output|brightness|current|lumens?)|consistent brightness)\b/i),
  dual: flag('Takes two kinds of cell', 'it runs on both a rechargeable pack and standard cells such as AA, AAA or CR123',
    /(?:rechargeable|li-?ion|18650|21700)[^.;]{0,80}\b(?:AAA?|CR123A?|alkaline)\b|\b(?:AAA?|CR123A?|alkaline)\b[^.;]{0,80}(?:rechargeable|li-?ion|18650|21700)|dual[- ]fuel|hybrid/i),
  lock: flag('Has a lock', 'it has a lock that stops it switching on in a bag', /\block(?:out|ing|s)?\b/i),
  usb_c: flag('Charges by USB-C', 'it is recharged through a USB-C port', /\b(?:usb[- ]?c|type[- ]?c)\b/i),
  aa: flag('Takes common cells', 'it runs on AA, AAA or D cells', /\bAAA?\b|\bD[- ](?:cells?|batter\w+)/),
  crank: flag('Hand crank', 'it has a hand crank', /\bcrank/i),
  solar: flag('Solar charging', 'it charges from a solar panel of its own', /\bsolar\b/i),
  // A watch
  wr: { label: 'Water rating', unit: 'm', grade: true, lo: 10, hi: 11000, say: 'its water resistance, as a depth in metres or in ATM or bar', units: [unit('m\\b|met(?:er|re)s?\\b'), unit('atm\\b|bar\\b', 10)], also: /water|div(?:e|ing)|swim|depth|\batm\b|\bbar\b/i },
  gps: flag('GPS built in', 'it has a GPS receiver of its own, not one borrowed from a phone', /\bGPS\b|\bGNSS\b|\bGLONASS\b/i, { not: /connected GPS|phone['’]?s? GPS|GPS (?:from|of|on|via) (?:your|the|a) (?:smart)?phone/i }),
  abc: flag('Compass, barometer, altimeter', 'it has a compass, a barometer and an altimeter, all three named in the quoted words', /^(?=[\s\S]*\bcompass)(?=[\s\S]*\bbaromet)(?=[\s\S]*\baltimet)/i),
  batt_d: { label: 'Battery', unit: 'days', grade: true, lo: 0.2, hi: 7300, dp: 1, say: 'its battery life in everyday watch mode, not in GPS mode, quoted with the word battery',
    units: [unit('days?\\b'), unit('weeks?\\b', 7), unit('months?\\b', 30), unit('years?\\b', 365), unit('hours?\\b|hrs?\\b', 1 / 24)], also: /battery|charge/i },
  // A radio, a messenger, a watch that calls for help. "No mobile network" is how such a page talks, so a no is only one that sits right before the word.
  // A watch that finds its place by satellite and also shows the phone's texts does neither: the words must tie the message to the satellite.
  sat: flag('Help by satellite', 'it sends an SOS or messages through satellites with no mobile network, or is a 406 MHz locator beacon',
    /\bsatellite[- ](?:SOS|messag\w*|text\w*|communicat\w*|messenger)|\btwo-way satellite|\b(?:SOS|messag\w*|text\w*)\b[^.;]{0,60}\b(?:via|by|over|through|using)\b[^.;]{0,30}\bsatellites?\b|\b406\s?MHz\b|personal locator beacon/i, { neg: false, not: /\b(?:no|not|without)\b[^.;]{0,20}\bsatellite/i }),
  licfree: flag('Licence-free band', 'it works on a licence-free band such as PMR446 or FRS', /\bPMR\s?446\b|\bFRS\b|licen[cs]e[- ]free|no licen[cs]e (?:is )?(?:required|needed)/i, { neg: false, not: /\bnot\b[^.;]{0,20}licen[cs]e[- ]free/i }),
  ham: flag('Amateur band', 'it transmits on amateur (ham) radio bands', /\bamateur\b|\bham\b/i, { neg: false, not: /\b(?:not|non|no)[- ](?:an? |for )?(?:amateur|ham)\b/i }),      // such a page says "not for unlicensed use"
  // Eyewear
  z87: { label: 'Impact rating', grade: true, say: 'its impact rating in the page\'s own words, such as ANSI Z87+ or Z87.1 high impact',
    read: [[/\bZ87(?:\.1)?(?:-20\d\d)?\s?\+/i, 'Z87+'], [/\bZ87[^.;]{0,40}high[- ](?:impact|velocity)|high[- ](?:impact|velocity)[^.;]{0,40}\bZ87/i, 'Z87+']] },
  milspec: { label: 'Military rating', grade: true, say: 'a military ballistic rating it states, such as MIL-PRF-32432, or a place on the US Army approved list (APEL)',
    read: [[/\bMIL-PRF-32432A?\b/i, 'MIL-PRF-32432'], [/\bMIL-PRF-31013\b/i, 'MIL-PRF-31013'], [/\bAPEL\b/, 'APEL']] },
  seal: flag('Sealed to the face', 'it has a foam seal or gasket against the face, or is itself a goggle', /\bfoam\b|\bgasket\b|\bgoggles?\b/i, { not: /(?:under|over|beneath|with|fits?) (?:your |a |most |any )?goggles/i }),
  antifog: flag('Anti-fog', 'its lenses are anti-fog', /anti[- ]?fog/i),
  lenses: flag('Clear and dark lenses', 'it comes with both clear and dark lenses, or its lenses can be swapped', /interchangeable|clear and (?:smoke|dark|tinted|gr[ae]y)|(?:smoke|dark|tinted|gr[ae]y) and clear|spare lens|lens kit|photochromic/i),
  // Round four of the audit. A fire extinguisher: a rating reads 2-A:10-B:C in North America and 13A 89B C in Europe
  fclass: { label: 'Fires', grade: true, say: 'which classes of fire it is marked for, in the page\'s own words, such as ABC',
    read: [[/\b\d{1,2}-?A[:,\s]+\d{1,3}-?B[:,\s]*C\b/i, 'ABC'], [/\bA[-:, ]{0,2}B[-:, ]{0,2}C\b|\bA, ?B (?:and|&) C\b/, 'ABC'], [/\bB[-:, ]{0,2}C\b/, 'BC']] },
  frating: { label: 'Rating', grade: true, say: 'its fire rating exactly as printed, such as 2-A:10-B:C or 13A 89B C',
    read: [[/\b(\d{1,2})-?A:\s?(\d{1,3})-?B:?\s?C\b/i, m => `${m[1]}-A:${m[2]}-B:C`], [/\b(\d{1,2})-A[,\s]+(\d{1,3})-B[,:\s]*C\b/i, m => `${m[1]}-A:${m[2]}-B:C`], [/\b(\d{1,2})\s?A[,&\s]+(\d{2,3})\s?B/i, m => `${m[1]}A ${m[2]}B`]] },
  agent: { label: 'Powder', unit: 'kg', grade: true, lo: 0.3, hi: 20, dp: 1, say: 'the weight of extinguishing agent it holds, not its total weight',
    units: [unit('kg\\b|kilos?\\b|kilograms?\\b'), unit('lbs?\\b|pounds?\\b', 0.4536)], also: /agent|powder|chemical|capacity|charge|extinguish/i },
  fcert: { label: 'Certified by', grade: true, say: 'the lab or standard it is certified by, such as UL, ULC, CSA, FM, ETL, EN 3 with a Kitemark, or MS 1539',
    read: [[/\bULC\b/, 'ULC'], [/\bUL\b/, 'UL'], [/\bCSA\b/, 'CSA'], [/\bFM\b/, 'FM'], [/\bETL\b/, 'ETL'], [/kitemark|\bEN ?3\b/i, 'EN 3'], [/\bMS ?1539\b|\bSIRIM\b/i, 'MS 1539'], [/\bAS\/?NZS ?1841\b/i, 'AS/NZS 1841']] },
  refill: flag('Refillable', 'it can be recharged or refilled after use', /\brechargeable\b|\brefillable\b|can be (?:recharged|refilled)/i, { not: /non[- ]?rechargeable|not rechargeable|disposable|single[- ]use/i }),
  mvalve: flag('Metal valve', 'its valve, head or handle is metal', /metal (?:valve|head|handle|trigger)|all[- ]metal|(?:aluminium|aluminum|brass|steel) (?:valve|head|handle)/i),
  bracket: flag('Wall bracket', 'it comes with a wall bracket or hanger', /\bbracket\b|wall (?:mount|hook|hanger)|\bhanger\b|mounting (?:strap|hook)/i, { not: /bracket[^.;]{0,20}not included|not included[^.;]{0,20}bracket/i }),
  // An alarm: what it detects is said first, and the tests of each kind follow
  det: { label: 'Detects', feeds: 'det', names: { smoke: 'smoke', co: 'carbon monoxide', both: 'smoke and carbon monoxide' }, say: 'what it detects, in the page\'s own words: smoke, carbon monoxide, or both',
    read: [[/smoke[^.;]{0,60}(?:carbon monoxide|\bCO (?:alarm|detector|sensor|detection|gas)|& CO\b|and CO\b)|(?:carbon monoxide|\bCO\b)[^.;]{0,60}smoke/i, 'both'], [/carbon monoxide|\bCO (?:alarm|detector|sensor|detection|gas)/i, 'co'], [/smoke/i, 'smoke']] },
  sstd: { label: 'Smoke standard', grade: true, say: 'the smoke alarm standard it is certified to, such as UL 217, EN 14604 or AS 3786',
    read: [[/\bUL ?217\b/i, 'UL 217'], [/\bEN ?14604\b/i, 'EN 14604'], [/\bAS ?3786\b/i, 'AS 3786'], [/\bULC[- ]?S531\b/i, 'ULC-S531']] },
  s8: flag('Newer fire tests', 'it is listed to UL 217 8th edition or later', /\b(?:8|9|10)th ed(?:ition)?\b|\b(?:eighth|ninth|tenth) edition\b/i),
  sensor: { label: 'Sensor', grade: true, say: 'its smoke sensor, in the page\'s own words: photoelectric, ionization, or both',
    read: [[/dual[- ]sens\w+|photo[- ]?electric[^.;]{0,40}ioni[sz]ation|ioni[sz]ation[^.;]{0,40}photo[- ]?electric/i, 'dual'], [/photo[- ]?electric|\boptical\b/i, 'photoelectric'], [/ioni[sz]ation/i, 'ionization']] },
  sealed10: flag('Sealed 10-year battery', 'it has a sealed battery that lasts 10 years', /(?:10|ten)[- ]year[^.;]{0,30}(?:sealed|battery|lithium)|sealed[^.;]{0,30}(?:10|ten)[- ]year/i),
  hardwired: flag('Mains with a backup', 'it is wired to the mains and has a battery backup', /hard[- ]?wired[^.;]{0,60}back[- ]?up|mains[^.;]{0,60}back[- ]?up|back[- ]?up[^.;]{0,60}(?:hard[- ]?wired|mains)/i),
  linked: flag('Links to others', 'it links with other alarms so that all sound together', /inter[- ]?connect\w*|inter[- ]?link\w*|wireless(?:ly)? (?:link|connect)\w*/i, { not: /\b(?:not|non|no)[- ]?inter[- ]?(?:connect|link)|stand[- ]?alone/i }),
  costd: { label: 'CO standard', grade: true, say: 'the carbon monoxide alarm standard it is certified to, such as UL 2034, EN 50291 or CSA 6.19',
    read: [[/\bUL ?2034\b/i, 'UL 2034'], [/\bEN ?50291\b/i, 'EN 50291'], [/\bCSA ?6\.19\b/i, 'CSA 6.19']] },
  coeol: flag('Says when it is spent', 'it gives an end-of-life warning', /end[- ]of[- ](?:unit[- ])?life|replace (?:alarm|unit)|sensor life/i, { neg: false }),
  codisp: flag('Shows the level', 'it has a display that shows the carbon monoxide level', /display[^.;]{0,60}(?:ppm|levels?|\bCO\b|carbon monoxide)|(?:ppm|levels?)[^.;]{0,40}display|shows? (?:the )?(?:CO|carbon monoxide) (?:levels?|concentration)/i),
  copeak: flag('Remembers the peak', 'it has a peak-level memory', /peak[- ](?:level[- ])?(?:memory|reading|value)/i),
  cobatt: flag('Works in an outage', 'it runs on a battery, or has a battery backup', /battery[- ](?:powered|operated|backup|back-up)|sealed[^.;]{0,20}battery|\b(?:AA|AAA|9[- ]?V(?:olt)?)\b[^.;]{0,20}batter|back[- ]?up battery|lithium battery/i),
  // A radio that only receives
  sw: flag('Shortwave', 'it receives shortwave broadcasts', /[Ss]hort[- ]?[Ww]ave|\bSW\d?\b/),
  wx: flag('Alert band', 'it receives an official weather or emergency alert band', /\bNOAA\b|weather (?:band|alerts?|radio)|\bWB\b|emergency alerts?/i),
  ant: flag('Telescoping antenna', 'it has a telescoping antenna', /telescop\w+ (?:antenna|aerial)|(?:antenna|aerial)[^.;]{0,20}telescop|extend\w* (?:antenna|aerial)|pull[- ]out (?:antenna|aerial)/i),
  rech: flag('Built-in battery', 'it has a rechargeable battery built in', /rechargeable|built[- ]in[^.;]{0,20}batter|\b\d[\d,]{2,5}\s?mAh\b|lithium[- ]ion/i, { not: /non[- ]?rechargeable|not rechargeable/i }),
  play_h: { label: 'Plays', unit: 'h', grade: true, lo: 1, hi: 2000, say: 'how many hours of radio it plays on one charge or one set of cells, quoted with the word radio or play', units: HOURS, also: /radio|play|listen|broadcast/i },
  // A respirator: what NIOSH prints on an approved one, and what a fake lacks
  niosh: { label: 'NIOSH approval', grade: true, say: 'its NIOSH approval number exactly as printed, such as TC-84A-1234', read: [[/\bTC[- ]?(84A|21C|23C)[- ]?(\d{3,4}[A-Z]?)\b/i, m => `TC-${m[1].toUpperCase()}-${m[2].toUpperCase()}`]] },
  mclass: { label: 'Filter class', grade: true, say: 'its filter class as marked, such as N95, P100, FFP2 or KN95',
    read: [[/\b([NRP](?:95|99|100))\b/, m => m[1]], [/\bFFP ?([123])\b/i, m => `FFP${m[1]}`], [/\bKN95\b/i, 'KN95'], [/\bKF94\b/i, 'KF94']] },
  straps: flag('Head straps', 'it is held by straps round the head, not ear loops', /head[- ]?(?:straps?|bands?)|headbands?|straps? (?:that go |go )?(?:a)?round the head|head harness/i, { not: /ear[- ]?loops?/i }),
  hoodstd: { label: 'Hood standard', grade: true, say: 'for a smoke escape hood, the standard it meets: EN 403 or ASTM E2952', read: [[/\bEN ?403\b/i, 'EN 403'], [/\bASTM ?E ?2952\b/i, 'ASTM E2952']] },
  halfmask: flag('Reusable half mask', 'it is a reusable half-mask respirator that takes filters', /half[- ]?(?:mask|face(?:piece)?)|elastomeric/i, { not: /filtering face ?piece|disposable/i }),
  // A tarp
  gsm: { label: 'Fabric', unit: 'g/m²', grade: true, lo: 20, hi: 1000, dp: 0, say: 'the weight of its fabric in grams per square metre', units: [unit('g\\s?\\/\\s?m\\s?(?:2|²)|gsm\\b|grams? per square met(?:er|re)')] },
  hh: { label: 'Water column', unit: 'mm', grade: true, lo: 300, hi: 60000, say: 'its waterproof rating as a water column (hydrostatic head) in mm', units: [unit('mm\\b')], also: /hydrostatic|water ?column|waterproof|\bHH\b|rating/i },
  ties: { label: 'Tie points', grade: true, lo: 1, hi: 60, say: 'how many tie-out points, loops or grommets it has',
    units: [unit('(?:reinforced |webbing |perimeter |total )?(?:tie[- ]?outs?|tie[- ]?downs?|tie[- ]?points?|guy[- ]?(?:out )?points?|loops?|grommets?|eyelets?|attachment points?)')] },
  bands: flag('Reinforced bands', 'it has reinforcement bands or a reinforced hem', /reinforc\w+ (?:bands?|hems?|edges?|corners?)|(?:bands?|hems?|edges?|corners?)[^.;]{0,20}reinforc/i),
  seams: flag('Sealed seams', 'its seams are sealed, taped or welded', /seam[- ]?(?:sealed|taped)|(?:sealed|taped|welded) (?:ridge ?line|ridge|seams?)|seams? (?:are |is )?(?:fully |factory[- ])?(?:sealed|taped|welded)/i, { not: /un[- ]?sealed|seam[- ]?seal(?:er|ing|ant) (?:is )?(?:recommended|required|needed)/i }),
  // A sleeping bag
  bagstd: flag('Tested rating', 'its temperature rating is tested to ISO 23537 or EN 13537', /\bISO ?23537\b|\bEN ?13537\b/i),
  comfort: { label: 'Comfort', unit: '°C', grade: true, say: 'its comfort temperature, quoted with the word comfort',
    read: [[/comfort[^.;\d-]{0,40}(-?\d+(?:\.\d+)?)\s?°?\s?C\b/i, m => Number(m[1])], [/comfort[^.;\d-]{0,40}(-?\d+(?:\.\d+)?)\s?°?\s?F\b/i, m => Math.round((Number(m[1]) - 32) / 1.8)]] },
  // A mosquito net
  mesh: { label: 'Mesh', unit: 'holes/in²', grade: true, lo: 20, hi: 2000, dp: 0, say: 'its mesh, as holes per square inch or per square centimetre',
    units: [unit('holes?\\s?(?:per|\\/)\\s?(?:sq(?:uare)?\\.?\\s?in(?:ch)?|in(?:ch)?\\s?(?:2|²))|mesh\\b'), unit('holes?\\s?(?:per|\\/)\\s?(?:sq(?:uare)?\\.?\\s?cm|cm\\s?(?:2|²)|square centimet(?:er|re))', 6.4516)] },
  treated: flag('Insecticide-treated', 'it is treated with insecticide', /insecticid\w+|permethrin|deltamethrin|alpha[- ]?cypermethrin|\bLLIN\b|\bITN\b/i, { not: /un[- ]?treated|not treated|insecticide[- ]free|no insecticide/i }),
  whopq: flag('On the WHO list', 'it is prequalified or recommended by WHO', /\bWHO\b[^.;]{0,40}(?:[Pp]requalif\w+|[Rr]ecommend\w+|[Aa]pprov\w+|list)|(?:[Pp]requalif\w+|[Aa]pproved|[Rr]ecommended)[^.;]{0,30}\bWHO\b|\bWHOPES\b/),
  // A fan
  fan_h: { label: 'Runs', unit: 'h', grade: true, lo: 0.5, hi: 500, say: 'how many hours it runs on its lowest speed on one charge or one set of cells', units: HOURS, also: /low|min(?:imum)? speed|up to|run ?time|battery|hours? of/i },
  usbpow: flag('Runs from a power bank', 'it runs straight from a USB power source such as a power bank', /usb[- ]?(?:c[- ])?power(?:ed)?|power(?:ed)? (?:by|via|from|through) (?:a |any )?(?:usb|power ?bank)|(?:while|when) (?:it is |being )?charging/i),
  swap: flag('Battery you can swap', 'its battery can be taken out and swapped', /(?:removable|replaceable|swappable|interchangeable|detachable) batter|tool batter|battery (?:pack )?(?:is |can be )?(?:removable|replaceable|swapp\w+)/i),
  mains: flag('Runs from the mains', 'it also runs from a wall socket', /\bAC (?:power|adapter|adaptor|cord)\b|\bmains\b|wall (?:outlet|socket|plug|adapter|adaptor)|\bcorded\b/i),
  // A trolley
  load: { label: 'Carries', unit: 'kg', grade: true, lo: 5, hi: 2000, dp: 0, say: 'the load it is rated to carry', units: [unit('kg\\b|kilos?\\b|kilograms?\\b'), unit('lbs?\\b|pounds?\\b', 0.4536)], also: /load|capacity|carr|hold|rated|weight limit|max/i },
  wheel: { label: 'Wheels', unit: 'cm', grade: true, lo: 3, hi: 80, dp: 0, say: 'the diameter of its main wheels', units: [unit('cm\\b'), unit('mm\\b', 0.1), unit('in(?:ch(?:es)?)?\\b', 2.54)], also: /wheel|tyre|tire|caster/i },
  six: flag('Six wheels', 'it rolls on six wheels', /\b(?:6|six)[- ]wheel/i),
  folds: flag('Folds', 'it folds flat', /\bfold(?:s|ing|able|ed)?\b|collaps\w+/i, { not: /non[- ]?folding|does not fold/i }),
  stairs: flag('Climbs stairs', 'it has three-wheel clusters that climb stairs', /stair[- ]?climb\w*|tri[- ]?wheel|three[- ]wheel (?:cluster|assembl)\w*|climbs? stairs/i),
  // A dry bag
  rolltop: flag('Roll-top', 'it closes with a roll-top', /roll[- ]?top|roll[- ]down/i),
  zipseal: flag('Waterproof zip', 'it closes with a waterproof zip or a press seal', /water(?:proof|tight)[^.;]{0,20}zip|zip[^.;]{0,30}(?:waterproof|watertight|airtight|submersible)|press[- ]?seal/i),
  welded: flag('Welded seams', 'its seams are welded', /weld(?:ed|ing)/i, { not: /stitched|sewn/i }),
  submersible: flag('Submersible', 'its maker states it can be submerged', /\bsubmersi\w+|\bsubmer[gs]\w+|under ?water|\bimmersion\b/i),
  usb_out: flag('Charges a phone', 'it has a USB output that charges a phone', /\busb\b[^.;]{0,30}\bout(?:put)?\b|charges? (?:a |your |other |small )?(?:phones?|devices?)|power ?bank/i),
  burn: { label: 'Burns', unit: 'g/h', grade: true, lo: 1, hi: 5000, say: 'the gas it burns at full flame, in grams an hour', units: [unit('g\\s*\\/\\s*h\\b')] },
};
/** A maker's claim that makes something a purifier: viruses named, or the purifier test standards. A filter standard alone is not one. */
const PURIFIER_PROOF = /virus|\bP231\b|\bP248\b|microbiological\s+(?:water\s+)?purifier/i;

/** The app's own rule for a power bank that only states mAh, the same one its starting figures use (calc.js). An estimate of the watt-hours stored, and said to be one. */
export { MAH_VOLTS, whOfMah };

const str = v => String(v ?? '').replace(/\s+/g, ' ').trim();
const numOf = v => { const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/,/g, '').match(/-?\d+(?:\.\d+)?/)?.[0] ?? NaN); return Number.isFinite(n) ? n : null; };
const same = (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

// What a piece of kit is asked, by its tile: the facts its ladder tests (grade.js). An alarm is asked what it detects first, and
// then only the tests of that kind; one whose kind nobody has said is asked both sets.
const SMOKE_ASKS = ['sstd', 's8', 'sensor', 'sealed10', 'hardwired', 'linked'], CO_ASKS = ['costd', 'coeol', 'codisp', 'copeak', 'cobatt'];
const KIT_ASKS = {
  watch: ['wr', 'gps', 'abc', 'solar', 'batt_d', 'sat'], eyewear: ['z87', 'milspec', 'seal', 'antifog', 'lenses'], walkie: ['sat', 'licfree', 'ham'],
  radio: ['sat', 'licfree', 'ham', 'sw', 'wx', 'ant', 'aa', 'rech', 'crank', 'solar', 'usb_out', 'play_h'],
  extinguisher: ['fclass', 'frating', 'agent', 'fcert', 'refill', 'mvalve', 'bracket'],
  alarm: it => (it.det === 'smoke' ? SMOKE_ASKS : it.det === 'co' ? CO_ASKS : it.det === 'both' ? [...SMOKE_ASKS, ...CO_ASKS] : ['det', ...SMOKE_ASKS, ...CO_ASKS]),
  masks: ['niosh', 'mclass', 'straps', 'hoodstd', 'halfmask'], tarp: ['gsm', 'hh', 'ties', 'bands', 'seams'], blanket: ['bagstd', 'comfort'], net: ['mesh', 'treated', 'whopq'],
  fan: ['fan_h', 'usbpow', 'aa', 'swap', 'rech', 'mains'], trolley: ['load', 'wheel', 'six', 'folds', 'stairs'], drybag: ['rolltop', 'zipseal', 'welded', 'ip', 'submersible'],
};
/** What is asked about a piece, by what kind of thing it is. A piece of plain kit is asked for other facts only. */
export function asksOf(it) {
  if (!it) return [];
  if (it.area === 'kit') { const a = KIT_ASKS[it.kind]; return typeof a === 'function' ? a(it) : a || []; }
  if (it.area === 'power' && it.type === 'light') return ['lantern', 'solarlight'].includes(it.kind) ? ['lumens', 'runtime', 'low_h', 'aa', 'crank', 'solar', 'usb_out']
    : ['lumens', 'runtime', 'low_h', 'ip', 'regulated', 'dual', 'lock', 'usb_c', 'aa', 'drop_m'];
  if (it.area === 'power') return it.type === 'station' ? ['wh', 'out_w', 'surge_w', 'cells', 'cycles', 'solar_w', 'car_in'] : ['wh', 'mah', 'pd_w', 'two_out', 'ip', 'gives_pct'];
  // Tablets and drops: what one pack treats depends on the pack the household has, so their litres are not asked for as a figure.
  if (it.area === 'water' && it.type === 'treatment') return it.kind === 'tablets' ? ['kind', 'tab'] : it.kind === 'uv' ? ['kind', 'litres']
    : ['kind', 'litres', ...(it.kind ? [] : ['tab']), 'pore', 'std', 'backflush', 'eol', 'barrier'];
  if (it.area === 'fuel' && it.type === 'stove') return ['burn', 'cert', 'cutoff'];
  return [];
}
/**
 * Where a piece stands on the figures the app counts with: 'none' (one is missing), 'estimate' (it stands on an estimate),
 * 'ok' (stated), or 'plain' (nothing about it feeds a figure).
 */
export function stateOf(it) {
  const feeds = asksOf(it).filter(k => KEYS[k].feeds);
  if (!feeds.length) return 'plain';
  const cap = numOf(it.cap);
  if (feeds.some(k => KEYS[k].feeds === 'cap') && (cap === null || !(cap > 0))) return 'none';
  if (feeds.includes('kind') && !str(it.kind)) return 'none';
  if (feeds.includes('det') && !str(it.det)) return 'none';
  return /estimate/i.test(str(it.basis)) ? 'estimate' : 'ok';
}
const ORDER = { none: 0, estimate: 1, plain: 2, ok: 3 };
/** What a piece is sent as, and shown as before it is sent: its brand and model, or its brand and name where no model is known. */
export const sentAs = it => (str(it.model) ? [str(it.brand), str(it.model)].filter(Boolean).join(' ') : [str(it.brand), str(it.name)].filter(Boolean).join(' · '));
/**
 * The pieces that can be looked up: gear with a brand or a model, the ones whose figures are missing first, then the estimates.
 * The same product kept in several places is one piece, looked up once: ids names every item of it, it is the first.
 * A piece looked up before goes last, unless that was over a year ago: then it is offered again. fns: { isGear, identified }.
 */
export const STALE_DAYS = 365;      // a lookup older than this is offered again: makers revise their products and their pages
/** Whether a piece was looked up, and not so long ago that it should be looked up again. today: 'YYYY-MM-DD'. */
export const fresh = (it, today) => !!it.intelAt && (!today || (Date.parse(today) - Date.parse(it.intelAt)) / 864e5 <= STALE_DAYS) && !(gradable(it) && !it.spec);
/** Whether a ladder tests facts about this piece. One looked up before those facts were asked for is offered again. */
export const gradable = it => asksOf(it).some(k => KEYS[k].grade);
export function candidates(items, fns, today) {
  const groups = new Map();
  for (const it of (items || [])) {
    if (!it || it.deleted || !fns.isGear(it) || !fns.identified(it)) continue;
    const key = [it.area, it.type, it.kind || '', sentAs(it)].join('|').toLowerCase(), g = groups.get(key);
    if (g) { g.ids.push(it.id); if (ORDER[stateOf(it)] < ORDER[g.state]) g.state = stateOf(it); g.done = g.done && fresh(it, today); if (!g.at && it.intelAt) g.at = it.intelAt; }
    else groups.set(key, { it, ids: [it.id], asks: asksOf(it), state: stateOf(it), title: sentAs(it), done: fresh(it, today), at: it.intelAt || '' });
  }
  return [...groups.values()].sort((a, b) => (a.done - b.done) || (ORDER[a.state] - ORDER[b.state]) || a.title.localeCompare(b.title));
}

export const SYSTEM = [
  'You look up one piece of equipment for a household that is getting ready for emergencies. Search the web for this exact product and report what the pages say.',
  'Prefer the maker\'s own product page or manual. Use a shop or a review only when the maker\'s pages do not state the fact.',
  'Report only what a page states. Never work a figure out, never convert a unit, never fill a gap from memory. A fact you cannot find on a page is left out.',
  'Many products share a name across versions or generations. If the pages show more than one and the brand and model given do not settle which this is, set "match" to "family" and say in "note" what tells them apart. If you cannot find the product at all, set "match" to "none" and give no facts.',
  'For each fact give the address of the page it is on, and the words on that page that state it, copied exactly: at most 25 words, with the figure and its unit in them.',
  'Reply with one JSON object and nothing else:',
  '{"match": "exact" | "family" | "none", "product": "the full product name as its maker writes it", "note": "at most 140 characters, or empty", "facts": [{"key": "...", "label": "for the key spec only: at most 3 words", "value": "a number for a figure, a few words otherwise", "url": "https://...", "quote": "..."}]}',
].join('\n');

/** What is sent for one piece: its brand and model (its name only when no model is known), what kind of thing it is, and what to find. Nothing about where it is or how many. */
export function prompt(it, what) {
  const asks = asksOf(it);
  return [`Brand: ${str(it.brand) || 'not known'}`, `Model: ${str(it.model) || 'not known'}`, ...(str(it.model) ? [] : [`What its owner calls it: ${str(it.name) || 'not said'}`]), `What it is: ${str(what) || 'a piece of equipment'}`,
    asks.length ? 'Find these, each under its own key:' : '',
    ...asks.map(k => `- "${k}": ${KEYS[k].say}.`),
    `${asks.length ? 'Also up' : 'Find up'} to ${MAX_SPECS} other facts its owner needs in an emergency, each under the key "spec" with a short label: what batteries it takes, how it is recharged and how long that takes, what it does not protect against.`,
    'A figure a page states in another unit is not converted: report it under "spec", in the page\'s own unit.'].filter(Boolean).join('\n');
}

const normUrl = u => { try { const x = new URL(String(u)); if (!/^https?:$/.test(x.protocol)) return ''; return (x.hostname.replace(/^www\./i, '').toLowerCase() + x.pathname.replace(/\/+$/, '') + x.search).toLowerCase(); } catch (e) { return ''; } };
export const hostOf = u => { try { return new URL(String(u)).hostname.replace(/^www\./i, '').toLowerCase(); } catch (e) { return ''; } };

/**
 * A reply from a search call, taken apart. blocks: the content blocks, in order.
 * Returns { text (what the model wrote after its last search), results [{ url, title }], cites [{ url, text }], errors [code], searches }.
 */
export function parseReply(blocks) {
  const bs = Array.isArray(blocks) ? blocks.filter(b => b && typeof b === 'object') : [], results = [], cites = [], errors = [];
  let last = -1, searches = 0;
  bs.forEach((b, i) => {
    if (b.type === 'server_tool_use' && b.name === 'web_search') searches++;
    if (b.type !== 'web_search_tool_result') return;
    last = i;
    if (Array.isArray(b.content)) for (const r of b.content) { if (r && r.type === 'web_search_result' && typeof r.url === 'string') results.push({ url: r.url, title: str(r.title) }); }
    else if (b.content && b.content.type === 'web_search_tool_result_error') errors.push(str(b.content.error_code) || 'unavailable');
  });
  const texts = bs.filter((b, i) => b.type === 'text' && i > last);
  for (const b of bs) if (b.type === 'text' && Array.isArray(b.citations)) for (const c of b.citations) if (c && typeof c.url === 'string') cites.push({ url: c.url, text: str(c.cited_text) });
  return { text: texts.map(b => b.text || '').join(''), results, cites, errors, searches };      // joined with nothing between: a reply with sources arrives cut into pieces
}

/** The figures a piece of text states for a key, each already in the key's own unit. */
function figures(key, text) {
  const out = [];
  const dp = KEYS[key].dp, cut = v => (dp === undefined ? v : Math.round(v * 10 ** dp) / 10 ** dp);      // a figure turned from another unit is kept to the places the key names
  for (const [re, by] of KEYS[key].units || []) { re.lastIndex = 0; let m; while ((m = re.exec(String(text || '')))) { const v = Number(m[1].replace(/,/g, '')); if (Number.isFinite(v)) out.push({ raw: v, v: by === 1 ? v : cut(v * by) }); } }
  return out;
}
// Words that turn a mention into something other than a yes: a denial, or a thing that is extra, apart or only fits.
const NO = /\b(?:no|not|without|lacks?|isn['’]t|doesn['’]t|cannot|can['’]t|never|optional|separately|compatible with)\b/i;
const numbersIn = s => (String(s || '').match(/\d[\d,]*(?:\.\d+)?/g) || []).map(x => x.replace(/,/g, '').replace(/\.0+$/, ''));
const overlap = (a, b) => { const x = str(a).toLowerCase(), y = str(b).toLowerCase(); return x.length >= 12 && y.length >= 12 && (x.includes(y.slice(0, 40)) || y.includes(x.slice(0, 40))); };

/**
 * One fact, checked. Returns the fact as the app will offer it, or { drop: why }.
 * why: 'key' (not asked for), 'source' (the page is not one the search returned), 'quote' (no words quoted), 'unit' (the quoted
 * words do not state the figure in the key's unit), 'range' (not a believable figure), 'proof' (a purifier with no virus claim quoted),
 * 'value' (not one of the words allowed, or a spec whose numbers are not in its quote). clean() adds 'pack' (litres for tablets).
 */
export function checkFact(f, asks, reply) {
  const key = (k => (/spec/i.test(k) && !KEYS[k] ? 'spec' : k))(str(f && f.key).replace(/^key[_ ]/i, '')), K = KEYS[key], spec = key === 'spec';      // the model sometimes writes "key_spec"
  if (!spec && (!K || !asks.includes(key))) return { drop: 'key' };
  const url = str(f.url), nu = normUrl(url), quote = str(f.quote).slice(0, 240);
  if (!nu || !(reply.results || []).some(r => normUrl(r.url) === nu)) return { drop: 'source' };
  if (!quote) return { drop: 'quote' };
  const mine = (reply.cites || []).filter(c => normUrl(c.url) === nu);
  const base = { key, url, host: hostOf(url), quote };
  if (spec) {
    const label = str(f.label).slice(0, 24), value = str(f.value).slice(0, 60), have = new Set(numbersIn(quote));
    if (!label || !value || !numbersIn(value).every(n => have.has(n))) return { drop: 'value' };
    return { ...base, label, value, unit: '', feeds: null, proof: mine.some(c => overlap(c.text, quote)) ? 'page' : 'quote' };
  }
  if (K.read) {
    if (K.flag && ((K.neg !== false && NO.test(quote.replace(/not included/gi, ''))) || (K.not && K.not.test(quote)))) return { drop: 'proof' };
    let value;
    for (const [re, v] of K.read) { const m = re.exec(quote); if (m) { value = typeof v === 'function' ? v(m) : v; break; } }
    if (value === undefined) return { drop: 'proof' };
    return { ...base, label: K.label, value, ...(K.names ? { text: K.names[value] } : {}), unit: K.unit || '', feeds: K.feeds || null, grade: !!K.grade, proof: mine.some(c => overlap(c.text, quote)) ? 'page' : 'quote' };
  }
  if (K.words) {
    const value = str(f.value).toLowerCase();
    if (!K.words.includes(value)) return { drop: 'value' };
    if (value === 'purifier' && !PURIFIER_PROOF.test(quote)) return { drop: 'proof' };
    return { ...base, label: K.label, value, ...(K.names ? { text: K.names[value] } : {}), unit: '', feeds: K.feeds || null, proof: mine.some(c => overlap(c.text, quote) || (value === 'purifier' && PURIFIER_PROOF.test(c.text))) ? 'page' : 'quote' };
  }
  const said = numOf(f.value), found = figures(key, quote), hit = said === null ? null : found.find(x => same(x.v, said) || same(x.raw, said));
  if (!hit) return { drop: 'unit' };
  if (K.also && !K.also.test(quote)) return { drop: 'proof' };
  if (!(hit.v >= K.lo && hit.v <= K.hi)) return { drop: 'range' };
  return { ...base, label: K.label, value: hit.v, unit: K.unit, feeds: K.feeds || null, grade: !!K.grade, proof: mine.some(c => figures(key, c.text).some(x => same(x.v, hit.v))) ? 'page' : 'quote' };
}

/**
 * What a lookup found for one piece, checked: { id, match, product, note, facts, dropped: [{ key, why }] }.
 * A fact for the same key twice keeps the first. The note is kept only if every number in it is in a quote that passed.
 */
export function clean(json, it, reply) {
  const j = json && typeof json === 'object' ? json : {}, asks = asksOf(it), facts = [], dropped = [], seen = new Set();
  const match = j.match === 'exact' ? 'exact' : j.match === 'none' ? 'none' : 'family';
  let specs = 0;
  for (const f of (match === 'none' || !Array.isArray(j.facts) ? [] : j.facts)) {
    const c = checkFact(f, asks, reply || {});
    if (c.drop) { dropped.push({ key: str(f && f.key) || '?', why: c.drop }); continue; }
    if (c.key === 'spec') { if (specs >= MAX_SPECS) continue; specs++; } else { if (seen.has(c.key)) continue; seen.add(c.key); }
    facts.push(c);
  }
  // Watt-hours stated: the mAh is not needed, and an estimate from it must not stand beside the maker's own figure.
  // Found to be tablets or drops: a figure for one tablet says nothing about the pack, so it is not offered as the item's litres.
  const tabs = facts.some(f => f.key === 'kind' && f.value === 'tablets');
  if (tabs && seen.has('litres')) dropped.push({ key: 'litres', why: 'pack' });
  // What a tester measured must come from a tester: a page on the maker's own site is the maker's claim, whatever it says.
  const brand = str(it.brand).toLowerCase().replace(/[^a-z0-9]+/g, ''), own = f => f.key === 'gives_pct' && brand.length >= 3 && f.host.replace(/[^a-z0-9]+/g, '').includes(brand);
  for (const f of facts) if (own(f)) dropped.push({ key: f.key, why: 'maker' });
  const out = facts.filter(f => !(f.key === 'mah' && seen.has('wh')) && !(f.key === 'litres' && tabs) && !own(f));
  const quoted = new Set(out.flatMap(f => numbersIn(f.quote))), note = str(j.note).slice(0, 160);
  return { id: it.id, match, product: str(j.product).slice(0, 80), note: note && numbersIn(note).every(n => quoted.has(n)) ? note : '', facts: out, dropped };
}

/**
 * What a photo of the piece's own label adds to its draft. out: what the label reader returned ({ brand, model, wattHours, mAh,
 * litresPerUnit }). The label names the piece, so the draft's name is offered as read; a figure printed on the label is offered
 * in place of the web's figure for the same thing, which is kept beside it to be seen. Web facts about other things stay.
 * Returns the new draft, or null when the label gave nothing.
 */
export function withLabel(draft, it, out) {
  const o = out || {}, asks = asksOf(it), facts = [], n = k => { const v = numOf(o[k]); return v !== null && v > 0 ? v : null; };
  const add = (key, value) => { const K = KEYS[key]; if (asks.includes(key) && value !== null && value >= K.lo && value <= K.hi) facts.push({ key, label: K.label, value, unit: K.unit, feeds: K.feeds || null, from: 'label', host: '', url: '', quote: '', proof: 'label' }); };
  add('wh', n('wattHours')); if (!facts.length) add('mah', n('mAh'));
  add('litres', n('litresPerUnit'));
  const brand = str(o.brand), model = str(o.model), rename = (brand || model) && (brand !== str(it.brand) || model !== str(it.model)) ? { brand: brand || str(it.brand), model: model || str(it.model) } : null;
  if (!facts.length && !rename) return null;
  const keys = new Set(facts.map(f => f.key)), old = (draft && draft.facts) || [];
  if (keys.has('wh')) keys.add('mah');      // watt-hours on the label: an estimate from the web's mAh must not stand beside them
  for (const f of facts) { const w = old.find(x => x.key === f.key && x.from !== 'label'); if (w && !same(w.value, f.value)) f.web = w.value; }
  return { ...(draft || { id: it.id, dropped: [] }), match: 'label', product: [brand || str(it.brand), model || str(it.model)].filter(Boolean).join(' '), note: '', rename, facts: [...facts, ...old.filter(f => f.from !== 'label' && !keys.has(f.key))] };
}

/** Whether a fact is ticked when it is first shown: an exact match or the piece's own label, and it changes something. A family match waits for a look. */
export function ticked(draft, f, it) {
  if (draft.match !== 'exact' && f.from !== 'label') return false;
  // A maker's watt-hours also take the place of an estimate that happens to agree: the figure stays, its footing changes.
  if (f.feeds === 'cap') { const v = f.key === 'mah' ? whOfMah(f.value) : f.value, cur = it.area === 'power' ? whStored(it) : numOf(it.cap); return cur === null || !same(cur, v) || (f.key === 'wh' && /estimate/i.test(str(it.basis))); }
  if (f.feeds === 'kind') return str(it.kind) !== f.value;
  if (f.feeds === 'chem') return str(it.chem) !== f.value;
  if (f.feeds === 'det') return str(it.det) !== f.value;
  if (f.grade) return !it.spec || it.spec[f.key] !== f.value;
  return true;
}

const fig = v => (Number.isInteger(v) ? v.toLocaleString('en-US') : String(v));
/** How a fact reads in a line: "Energy 1,024 Wh", "Kind purifier", "Takes 3 × AAA". */
export const sayFact = f => (f.value === true ? f.label : `${f.label}${typeof f.value === 'number' ? ' ' + fig(f.value) : ': ' + (f.text || f.value)}${f.unit ? ' ' + f.unit : ''}`);

/**
 * What the ticked facts change on the item: { patch, filled }. iso: the day it was looked up; day: that date as the app writes dates.
 * A figure the app counts with goes into its field, with the quoted words and the site as its basis. A fact the app has a name
 * for is kept on the piece under that name (its spec), where it is shown and can be corrected. Only a fact with no name of its
 * own, found in free words, becomes a line in the notes, which takes the place of the line an earlier lookup wrote.
 */
export function patchOf(it, facts, iso, day) {
  const patch = {}, picked = (facts || []).filter(Boolean), by = k => picked.find(f => f.key === k), basis = [];
  const src = f => (f.from === 'label' ? `printed on its label (your photo, ${day})` : `"${f.quote}" (${f.host}, looked up ${day})`);
  const wh = by('wh'), mah = by('mah'), litres = by('litres'), kind = by('kind'), tab = by('tab'), det = by('det');
  if (wh) { patch.cap = wh.value; basis.push(`${fig(wh.value)} Wh as the maker states it: ${src(wh)}.`); }
  else if (mah) { patch.cap = whOfMah(mah.value); basis.push(`${fig(mah.value)} mAh × ${MAH_VOLTS} V = ${patch.cap} Wh stored (estimate from the maker's mAh: ${src(mah)}).`); }
  if (litres) { patch.cap = litres.value; basis.push(`One unit treats ${fig(litres.value)} L: ${src(litres)}.`); }
  if (kind) { patch.kind = kind.value; basis.push(`Kind "${kind.value}" by the maker's own claims: ${src(kind)}.`); }
  if (tab) { patch.chem = tab.value; basis.push(`Chemical "${tab.text || tab.value}": ${src(tab)}.`); }
  if (det) patch.det = det.value;      // what an alarm detects decides which tests it is graded by
  if (basis.length) patch.basis = basis.join(' ');
  const rest = picked.filter(f => !f.feeds), loose = rest.filter(f => !f.grade || f.key === 'spec');
  if (loose.length) {
    const line = `Gear intel ${day}: ${loose.map(sayFact).join(' · ')} (${[...new Set(loose.map(f => f.host).filter(Boolean))].join(', ')})`;
    const old = String(it.notes || '').split('\n').filter(l => !/^Gear intel /.test(l.trim()) && l.trim());
    patch.notes = [...old, line].join('\n');
  }
  const filled = (wh || mah ? 1 : 0) + (litres ? 1 : 0) + (kind ? 1 : 0) + (tab ? 1 : 0) + (det ? 1 : 0) + rest.length;
  if (filled) patch.intelAt = iso;
  // The facts a ladder tests are kept on the piece, each under its key, beside the ones an earlier lookup found. A piece that
  // was looked up carries the list even when it is empty: that is how the app knows the facts were asked for.
  const graded = picked.filter(f => f.grade && f.key !== 'spec');
  if (filled && (graded.length || gradable({ ...it, ...patch }))) patch.spec = { ...(it.spec || {}), ...Object.fromEntries(graded.map(f => [f.key, f.value])) };
  // "Takes common cells" is a yes or no. The words that prove it usually name the cell and the count: those are kept too, where the piece has none yet.
  const aa = by('aa');
  if (patch.spec && aa && aa.quote && !patch.spec.cell) { const r = FX.readText({ ...it, ...patch }, aa.quote).spec; if (r.cell) Object.assign(patch.spec, { cell: r.cell }, r.cell_n ? { cell_n: r.cell_n } : {}); }
  return { patch, filled };
}

/**
 * A piece's notes with what an earlier lookup wrote there taken out, where the same fact is now kept on the piece itself (its
 * spec). A fact found in free words stays, and so does everything the household wrote. Returns the notes as they should stand.
 */
export function tidyNotes(it) {
  const spec = (it && it.spec) || {}, named = Object.keys(KEYS).filter(k => KEYS[k].grade && k !== 'spec' && spec[k] !== undefined).map(k => KEYS[k].label).sort((a, b) => b.length - a.length);
  return String((it && it.notes) || '').split('\n').map(l => {
    const m = l.trim().match(/^(Gear intel [^:]+): (.*?)( \([^()]*\))?$/);
    if (!m) return l;
    const kept = m[2].split(' · ').filter(p => !named.some(lab => p === lab || p.startsWith(lab + ' ') || p.startsWith(lab + ':')));
    return kept.length ? `${m[1]}: ${kept.join(' · ')}${m[3] || ''}` : null;
  }).filter(l => l !== null && l.trim()).join('\n');
}
