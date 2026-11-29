// The guided questions: one question to a screen, with why it matters, a drawing where words are not enough,
// and what each answer means. The answers are the same ones the questionnaire stores (situation.js), so nothing
// else in the app has to know which way a question was answered.
//
// This file holds the screens and their drawings. It has no DOM and no storage, so it can be tested in Node.

// ---------- drawings ----------
// Plain line drawings that take their colours from the page (styles.css: .jart), so they work in light and dark.
const svg = (body, label, box) => `<svg class="jart" viewBox="${box}" role="img" aria-label="${label}">${body}</svg>`;
const tick = (x, y) => `<circle class="ok-f" cx="${x}" cy="${y}" r="10"/><path class="mark" d="M${x - 4.500} ${y + .500}l3 3 6-6.500"/>`;
const cross = (x, y) => `<circle class="bad-f" cx="${x}" cy="${y}" r="10"/><path class="mark" d="M${x - 4} ${y - 4}l8 8M${x + 4} ${y - 4}l-8 8"/>`;
const query = (x, y) => `<circle class="warn-f" cx="${x}" cy="${y}" r="10"/><text class="markt" x="${x}" y="${y + 4.500}" text-anchor="middle">?</text>`;
// A flame whose base sits at (x, y); s is its size, 1 being about 16 px tall.
const flame = (x, y, s = 1) => `<g transform="translate(${(x - 12 * s).toFixed(1)} ${(y - 18.2 * s).toFixed(1)}) scale(${s})"><path class="flame" d="M12 3c.6 3.6 5 5.2 5 10.2a5 5 0 0 1-10 0c0-2 .9-3.4 2-4.400.2 1.800 1 2.800 2 3 .2-3-.6-5.400 1-8.800z"/></g>`;
// A small tabletop stove with its flame, standing on y.
const stove = (x, y) => `<rect class="ink" x="${x - 17}" y="${y - 9}" width="34" height="9" rx="2"/><path class="ink" d="M${x - 9} ${y - 9}v-3h18v3"/>${flame(x, y - 13, .850)}`;

export const ART = {
  // How water reaches a tap in a building: the mains fill a tank at the bottom, a pump lifts it to the roof, and it falls to the taps.
  taps: svg(`
    <path class="ground" d="M8 150h304"/>
    <rect class="ink" x="126" y="40" width="112" height="110"/>
    <path class="faint" d="M126 62h112M126 84h112M126 106h112M126 128h112"/>
    <rect class="ink" x="156" y="14" width="52" height="26" rx="2"/><rect class="water" x="158" y="24" width="48" height="14"/>
    <rect class="ink" x="56" y="126" width="36" height="24" rx="2"/><rect class="water" x="58" y="136" width="32" height="12"/>
    <path class="pipe" d="M8 140h48"/><path class="arrow" d="M30 136l5 4-5 4"/>
    <path class="pipe" d="M92 140h6M116 140h4V27h36"/><path class="arrow" d="M116 86l4-5 4 5"/>
    <circle class="pump" cx="107" cy="140" r="9"/><path class="bolt" d="M108.500 133.500l-5 7.500h4l-1.500 5.500 5-7.500h-4z"/>
    <path class="pipe" d="M182 40v54h20"/><path class="arrow" d="M178 66l4 5 4-5"/>
    <path class="ink" d="M202 90v8M202 94h10v6"/><circle class="drop" cx="212" cy="105" r="2.200"/>
    <text x="10" y="119">Water</text><text x="10" y="131">supply</text>
    <text x="74" y="121" text-anchor="middle">Tank</text>
    <text class="warn-t" x="107" y="166" text-anchor="middle">Pump: needs power</text>
    <text x="214" y="30">Roof tank</text>
    <text x="222" y="97">Your tap</text>`, 'How water reaches a tap in a building: the water supply fills a tank, a pump that needs power lifts it to the roof tank, and from there it falls to the tap', '0 6 320 166'),

  // Three ways of cooking and what a power cut does to each.
  hobs: svg(`
    <rect class="ink" x="20" y="62" width="76" height="40" rx="5"/><circle class="faint" cx="43" cy="82" r="10"/><circle class="faint" cx="73" cy="82" r="10"/><circle class="faint" cx="43" cy="82" r="4.500"/><circle class="faint" cx="73" cy="82" r="4.500"/>
    ${cross(88, 52)}
    <text x="58" y="124" text-anchor="middle">Electric or</text><text x="58" y="138" text-anchor="middle">induction</text><text class="bad-t" x="58" y="158" text-anchor="middle">Stops</text>
    <rect class="ink" x="122" y="62" width="76" height="40" rx="5"/><circle class="ink" cx="160" cy="84" r="11"/><path class="faint" d="M149 84h-9M171 84h9M160 95v5"/>${flame(160, 74, 1.100)}
    ${query(190, 52)}
    <text x="160" y="124" text-anchor="middle">Gas hob</text><text class="warn-t" x="160" y="158" text-anchor="middle">Works if it lights</text>
    <rect class="ink" x="226" y="78" width="74" height="24" rx="4"/><rect class="faint" x="276" y="83" width="18" height="14" rx="2"/><path class="ink" d="M240 78v-4h24v4"/>${flame(252, 73, 1.100)}
    ${tick(292, 52)}
    <text x="263" y="124" text-anchor="middle">Portable stove</text><text class="ok-t" x="263" y="158" text-anchor="middle">Works</text>`, 'Electric and induction hobs stop in a power cut, a gas hob works if it can be lit, a portable stove works', '0 36 320 130'),

  // Where a portable stove can be used: open air yes, a closed room never, and beside an open window is disputed.
  stove: svg(`
    <path class="ground" d="M10 112h92"/>
    <path class="ink" d="M62 112V80h40M102 80v32"/><path class="faint" d="M72 80v32M82 80v32M92 80v32"/>
    <path class="ink" d="M18 96h34M23 96v16M47 96v16"/>
    <circle class="faint" cx="26" cy="34" r="9"/><path class="faint" d="M60 44c2-6 12-6 13 0 6 0 6 9 0 9H61c-6 0-6-9-1-9z"/>
    ${stove(35, 96)}${tick(92, 26)}
    <text x="56" y="132" text-anchor="middle">Open balcony</text><text class="ok-t" x="56" y="150" text-anchor="middle">Yes</text>
    <rect class="ink" x="118" y="22" width="84" height="90" rx="3"/><rect class="ink" x="134" y="34" width="52" height="34"/><path class="ink" d="M134 34l-10 6v34l10-6M186 34l10 6v34l-10-6"/>
    <path class="air" d="M146 46c4-3 8 3 12 0s8 3 12 0M146 56c4-3 8 3 12 0s8 3 12 0"/>
    <path class="ground" d="M128 100h64"/>${stove(160, 100)}${query(196, 26)}
    <text x="160" y="132" text-anchor="middle">Wide-open window</text><text class="warn-t" x="160" y="150" text-anchor="middle">Advice differs</text>
    <rect class="ink" x="222" y="22" width="84" height="90" rx="3"/><rect class="ink" x="238" y="34" width="52" height="34"/><path class="faint" d="M264 34v34M238 51h52"/>
    <path class="ground" d="M232 100h64"/>${stove(264, 100)}
    <text class="bad-t" x="240" y="86" text-anchor="middle">CO</text><text class="bad-t" x="290" y="80" text-anchor="middle">CO</text>
    ${cross(300, 26)}
    <text x="264" y="132" text-anchor="middle">Closed room</text><text class="bad-t" x="264" y="150" text-anchor="middle">Never</text>`, 'Where a portable stove can be used: on an open balcony, yes. Beside a wide-open window, advice differs. In a closed room, never', '0 10 320 146'),

  // How long food stays safe with the power off and the doors shut.
  fridge: svg(`
    <rect class="ink" x="34" y="12" width="78" height="126" rx="6"/><path class="ink" d="M34 58h78"/>
    <path class="faint" d="M102 24v22M102 70v34"/><path class="ground" d="M24 138h98"/>
    <text x="132" y="32">Freezer</text><text class="ok-t" x="132" y="49">Safe for 24 to 48 hours</text>
    <text x="132" y="88">Fridge</text><text class="warn-t" x="132" y="105">Safe for about 4 hours</text>
    <text x="132" y="134">Only with the doors kept shut</text>`, 'With the power off and the doors shut, food in a freezer stays safe for 24 to 48 hours and food in a fridge for about 4 hours', '0 4 320 142'),
};

// ---------- screens ----------
// q is the id of the question in situation.js; its answers are stored there. labels re-word the answers for a full-width
// button; means says, in a sentence, what picking each one means for this household. A follow-up is asked on the same
// screen, only while its when() holds.
// ---------- the first run ----------
// Screens in order. Four kinds of knowledge, one kind of screen for each:
//   fact   something about the home: one question, why it matters, what each answer means, a follow-up when it applies
//   who    the people and pets, counted
//   stock  what is used up and is in the home now: drinking water
//   gear   what is owned and used again: stoves, lights, power banks. A list, never yes or no
// plus a start screen for a new household and a result at the end.
// Answers to fact screens are the questionnaire's own (situation.js); gear and stock are items; people are settings.

/** Stoves a household may own: [kind, name, what it is]. The app counts fuel for the first two only (calc.COUNTED_STOVES). */
export const STOVES = [
  ['cassette', 'Cassette gas stove', 'The flat tabletop kind that takes a butane can.'],
  ['canister', 'Camping stove on a gas canister', 'A small burner that screws onto a canister.'],
  ['wood', 'Wood or twig stove', 'A rocket stove, for example.'],
  ['charcoal', 'Charcoal grill', ''],
  ['spirit', 'Spirit or solid-fuel stove', ''],
];

export const ROUTE = [
  { id: 'start', kind: 'start', show: c => c.fresh,
    title: 'Welcome to Prep',
    why: 'Prep works out how long your household can manage when water, power or the shops stop, and tells you the next step to last longer. It starts with a few questions about your home. About five minutes.' },

  { id: 'who', kind: 'who',
    title: 'Who lives here?',
    why: 'Everything the app works out is per person, per day, so this comes first. Children under 10 are counted by age, because they need less water and food than an adult.' },

  { id: 'care', kind: 'fact', q: 'dependence',
    title: 'Does anyone at home depend on medicine or on powered equipment?', pick: 'Tick all that apply.',
    why: 'This comes before supplies. Medicine that runs out, or a machine that stops with the power, becomes an emergency of its own.',
    labels: { no: 'No one', meds: 'Yes, medicine taken every day', power: 'Yes, equipment that runs on power' },
    means: {
      no: 'Then there is nothing extra to plan for here.',
      meds: 'Keep a spare supply at home and in a bag, and watch its dates. The app does not track medicine yet, so this one is yours to keep an eye on.',
      power: 'Backup power for that equipment comes before everything else. In a power cut, the app puts it first on your list.',
    } },

  { id: 'home', kind: 'fact', q: 'homeType',
    title: 'What kind of home is it?',
    why: 'A flat in a tall building and a house on the ground lose water and power in different ways. The next questions follow from this.',
    labels: { highrise: 'A condo or flat', landed: 'A landed house', other: 'Something else' },
    means: {
      highrise: 'Tall buildings lift water with pumps and people with lifts, so a power cut can reach both.',
      landed: 'No lifts to lose, and usually more room for water and for a stove outdoors.',
      other: 'The app treats it like a flat until you tell it more.',
    },
    follow: { q: 'floor', when: a => a.homeType === 'highrise', title: 'Which floor are you on?',
      labels: { ground: 'Ground floor', low: 'Floors 1 to 5', mid: 'Floors 6 to 15', high: 'Floor 16 or above' },
      means: {
        ground: 'No stairs to climb when the lifts are out.',
        low: 'A few flights of stairs when the lifts are out. Water can be carried up in small loads.',
        mid: 'With the lifts out, every trip is by stairs. Plan to keep your water at home, not to carry it up.',
        high: 'With the lifts out, every trip is by stairs. Plan to keep your water at home, not to carry it up.',
      } } },

  { id: 'taps', kind: 'fact', q: 'tapInCut', art: 'taps', artWhen: a => a.homeType !== 'landed',
    title: 'When the power goes off, does water still come out of your taps?',
    why: 'In many buildings an electric pump lifts water to a tank on the roof. No power, no pump: the taps run dry once that tank is empty.',
    whyBy: a => (a.homeType === 'landed' ? 'Some houses take water straight from the street supply and some use an electric pump. With a pump, a power cut can stop the taps.' : ''),
    how: 'To find out, ask the building management, or try a tap the next time the power is off.',
    labels: { yes: 'Yes, they keep running', while: 'For a while, then they stop', no: 'No, they stop', dk: 'Not sure yet' },
    means: {
      yes: 'A power cut on its own does not cost you water, so the app will not count stored water for it.',
      while: 'Your building runs on its tank first. That is your time to fill containers. After that you are on stored water.',
      no: 'For you, a power cut is a water cut from the first minute. The app now counts your stored water in every power cut.',
      dk: 'Until you know, the app plans for the worse case: taps that stop at once. Finding out is now on your To do list.',
    },
    follow: { q: 'tapRun', when: a => a.tapInCut === 'while', title: 'About how long do they keep running?',
      labels: { once: 'They stop almost at once', hours: 'A few hours', day: 'About a day', longer: 'Longer than a day', dk: 'Not sure yet' },
      means: {
        once: 'No time to fill anything. In a power cut, what you have stored is what you have.',
        hours: 'Enough time to fill your containers if you start straight away. The app does not count those hours as water.',
        day: 'The app counts one day of running taps in a power cut, then your stored water.',
        longer: 'The app counts two days of running taps, to stay on the safe side, then your stored water.',
        dk: 'The app assumes they stop at once until you know. Finding out is now on your To do list.',
      } } },

  { id: 'water', kind: 'stock',
    title: 'How much drinking water do you have right now?',
    why: 'Sealed drinking water is what every plan rests on first. Count what is in the home today.' },

  { id: 'cook', kind: 'gear', gear: 'cook', art: 'hobs', q: 'cooking',
    title: 'What can you cook on?', pick: 'Tick everything you have.',
    why: 'List every way you have to cook or boil water. The app works out which of them still work when the power is off.',
    kitchen: { mains: 'A gas hob on piped gas', cylinder: 'A gas hob on a gas cylinder', electric: 'An electric or induction hob' },
    means: {
      mains: 'Gas burns without mains power. Whether your hob can be lit without it is the question below.',
      cylinder: 'Gas burns without mains power. Whether your hob can be lit without it is the question below.',
      electric: 'An electric or induction hob stops with the power. In a power cut you cook on a stove you can carry, or eat food that needs no cooking.',
    },
    counted: 'Listed. It counts once the app knows where you can use it and how much fuel you have.',
    uncounted: 'Listed. The app cannot count wood, charcoal or spirit fuel yet, so this one does not add days.',
    untried: 'Try it once before you need it: light it and boil a litre of water.',
    follow: { q: 'hobNoMains', when: a => [].concat(a.cooking || []).some(x => x === 'mains' || x === 'cylinder'), title: 'With the power off, can your gas hob still be lit?',
      why: 'Many gas hobs make their spark with mains power. Whether yours can be lit without it is in its manual.',
      labels: { yes: 'Yes, it can', no: 'No, it cannot', dk: 'Not sure yet' },
      means: {
        yes: 'Your kitchen keeps working in a power cut. The app will not ask for stored fuel in that case.',
        no: 'A power cut stops your kitchen. A stove you can carry is the fallback.',
        dk: 'Until you know, the app assumes it cannot be lit. Finding out is now on your To do list.',
      } } },

  { id: 'flame', kind: 'fact', q: 'stoveWhere', art: 'stove', show: c => c.flame,
    title: 'Where would you use a stove with a flame?',
    why: 'Burning gas makes carbon monoxide, a gas you cannot see or smell. In open air it blows away. In a closed room it builds up.',
    labels: { balcony: 'On an open balcony', window: 'Indoors, beside a wide-open window', nowhere: 'Nowhere like that' },
    means: {
      balcony: 'Counted. Cooking and boiling water on the stove are now part of your plan when the hob does not work.',
      window: 'Counted, with a warning. US and Canadian health agencies say never indoors, even with windows open. If you do, keep the window wide open and stay with the stove.',
      nowhere: 'Then the app does not count the stove, because a closed room is not safe for it.',
    } },   // the app shows flameMeans() in place of these, so the words fit the stoves that are listed

  { id: 'fridge', kind: 'fact', q: 'fridgeDays', art: 'fridge',
    title: 'How much food is usually in your fridge and freezer?',
    why: 'When the power goes off, this is the food you eat first, and it is on a clock.',
    labels: { none: 'Almost none', some: '1 to 2 days of meals', more: '3 to 5 days of meals', week: 'A week or more' },
    means: {
      none: 'Then a power cut costs you little food. Your plan rests on what is in the cupboard.',
      some: 'In a power cut you eat this first. The app counts it only for as long as the fridge and freezer keep it safe.',
      more: 'In a power cut you eat this first. The app counts it only for as long as the fridge and freezer keep it safe.',
      week: 'In a power cut you eat this first. The app counts it only for as long as the fridge and freezer keep it safe.',
    },
    follow: { q: 'freezerFull', when: a => !!a.fridgeDays && a.fridgeDays !== 'none', title: 'How full is the freezer usually?',
      why: 'A full freezer stays cold about twice as long as one that is half empty.',
      labels: { full: 'Full', half: 'Half full or less' },
      means: { full: 'Counted as safe for about 48 hours with the door kept shut.', half: 'Counted as safe for about 24 hours with the door kept shut.' } } },

  { id: 'light', kind: 'gear', gear: 'light',
    title: 'What do you have for light and for charging phones?', pick: 'Add everything you have.',
    why: 'In a power cut, light and a working phone are what people miss first. List what you have, and say whether it is charged and has been tried.',
    untried: 'Charge it and try it once, so you know it works on the day.' },

  { id: 'done', kind: 'result', title: 'That is the first run' },
];

/**
 * What each answer on the flame screen means, for the stoves this household has listed.
 *   gas:  a gas stove the app counts (cassette or canister) is listed, or the older yes-or-no answer said one is owned
 *   open: a wood, charcoal, spirit or other stove is listed
 * Gas beside a wide-open window is counted with a warning. Wood and charcoal are never for indoors, window or not.
 */
export function flameMeans(gas, open) {
  const door = ' Keep the door and windows beside it shut while it burns, so the fumes stay outside.';
  if (!gas && open) return {
    balcony: 'The right place for it.' + door + ' The app cannot count wood, charcoal or spirit fuel yet, so this adds no days.',
    window: 'Not indoors. Wood and charcoal are for the open air only: health agencies say never to burn them inside, even with the windows open. The app does not count this one.',
    nowhere: 'Then it stays unused. A closed room is never safe for a stove with a flame.',
  };
  return {
    balcony: 'Counted. Cooking and boiling water on the stove are now part of your plan when the hob does not work.' + door + (open ? ' Your wood or charcoal stove belongs out here too, never indoors.' : ''),
    window: 'Counted, with a warning. US and Canadian health agencies say never indoors, even with windows open. If you do: window wide open, stay with the stove, and keep a battery carbon monoxide alarm in the room.' + (open ? ' This is for the gas stove only. Wood and charcoal are never for indoors, not even beside a window.' : ''),
    nowhere: 'Then the app does not count the stove, because a closed room is not safe for it.',
  };
}

/** The question parts of a fact screen that apply now: the main one, and its follow-up while that is called for. */
export function parts(step, answers) {
  const a = answers || {};
  const out = [{ q: step.q, title: step.title, why: (step.whyBy && step.whyBy(a)) || step.why, how: step.how, pick: step.pick, labels: step.labels, means: step.means }];
  if (step.follow && step.follow.when(a)) out.push(step.follow);
  return out;
}

/** Whether a fact screen has been answered as far as it goes. */
export function answered(step, answers) {
  const has = q => { const v = (answers || {})[q]; return Array.isArray(v) ? v.length > 0 : v !== undefined && v !== ''; };
  return parts(step, answers).every(p => has(p.q));
}

/** The screens that apply to this household, in order. c: { fresh, flame }. */
export const route = c => ROUTE.filter(st => !st.show || st.show(c || {}));

// ---------- chapters ----------
// A level past the first run opens a short chapter of its own: the questions that level turns on, asked the same way as the
// first run, one to a screen, with why it matters and what each answer means. The answers are the questionnaire's own.
// short is the screen's name in the chapter's summary. show(c) leaves a screen out: c is { pets: the household has animals }.
export const CHAPTERS = {
  40: { n: 40, title: 'Ready to leave', done: 'That is the chapter', doneWhy: 'This is what the app knows about leaving. Tap a line to change it.', screens: [
    { id: 'c40-bags', kind: 'fact', q: 'bagEach', short: 'Bags',
      title: 'Does each adult have a grab bag?',
      why: 'A grab bag is the bag you take when there are minutes to leave: a fire in the building, a flood warning, an order to get out. With one for each adult, nobody has to carry everything, and nobody leaves with nothing.',
      labels: { yes: 'Yes, one each', one: 'One bag, shared', no: 'None yet' },
      means: {
        yes: 'Good. The next steps are about what is in them.',
        one: 'One bag is a start. A second one splits the weight, and still works if you get separated.',
        no: 'Any backpack you already own will do to begin with. It does not need to be special.',
      },
      follow: { q: 'bagWhere', when: a => !!a.bagEach && a.bagEach !== 'no', title: 'Where are the bags kept?', pick: 'Tick all that apply.',
        labels: { door: 'By the door', closet: 'Put away at home', car: 'In the car' },
        means: {
          door: 'The best place: you pass it on the way out.',
          closet: 'Make sure everyone knows which cupboard, and that nothing is stacked on top.',
          car: 'Good if you would leave by car. A parked car gets hot, which is hard on food and batteries, so check them more often.',
        } } },
    { id: 'c40-papers', kind: 'fact', q: 'docs', short: 'Documents and cash',
      title: 'Do you have copies of your key documents?', pick: 'Tick all that apply.',
      why: 'Identity cards, passports, insurance and property papers are slow to replace. After a fire or a flood you need them to show who you are and what you own.',
      labels: { paper: 'Paper copies', digital: 'Copies on a phone or online', none: 'None yet' },
      means: {
        paper: 'Keep one set in a grab bag, in a plastic sleeve.',
        digital: 'Good. Make sure they open with no connection, and that more than one of you can get to them.',
        none: 'Photograph each document with your phone today. That is already a copy. Then print a set for a bag.',
      },
      follow: { q: 'cash', when: () => true, title: 'How long would the cash you keep at home last?',
        why: 'When the power or the network is down, card machines and cash machines stop as well. Cash still works.',
        labels: { none: 'No cash at home', days: 'A few days', weeks: 'About two weeks', month: 'A month or more' },
        means: {
          none: 'Start small: enough for a few days of food and transport, in small notes.',
          days: 'Enough to leave with. Keep it in small notes, in a bag.',
          weeks: 'Good. Keep part of it in a bag, in small notes.',
          month: 'Good. Keep part of it in a bag, in small notes.',
        } } },
    { id: 'c40-place', kind: 'fact', q: 'elsewhere', short: 'A place to go',
      title: 'If you had to leave home, where would you go?', pick: 'Tick all that apply.',
      why: 'Leaving is only a plan if there is somewhere to arrive. Deciding it now, and telling the people there, costs nothing.',
      labels: { family: 'Family or friends', second: 'A second home', land: 'Land we own', none: 'Nowhere decided yet' },
      means: {
        family: 'Agree it with them, both ways: one day they may need to come to you.',
        second: 'Good. Keep a few supplies there, so you do not have to carry everything.',
        land: 'Land needs water and shelter before it is a place to stay.',
        none: 'Pick one household of family or friends outside your area and ask them. Offer the same in return.',
      },
      follow: { q: 'reach', when: a => [].concat(a.elsewhere || []).some(x => x !== 'none'), title: 'How would you get there?', pick: 'Tick all that apply.',
        labels: { car: 'By car', foot: 'On foot', public: 'By public transport' },
        means: {
          car: 'Keep the tank above half. When many people leave at once the roads fill up, so leaving early matters.',
          foot: 'Walk part of the way once with a loaded bag. Most first bags turn out too heavy.',
          public: 'Trains and buses may not run in the event that makes you leave. Have a second way.',
        } } },
    { id: 'c40-plan', kind: 'fact', q: 'trigger', short: 'The plan',
      title: 'Have you decided what would make you leave?',
      why: 'In a real event, time is lost deciding. A trigger agreed in advance turns a debate into a signal: when water reaches the car park, or when the order comes, you go.',
      labels: { yes: 'Yes, we have agreed it', rough: 'Roughly', no: 'Not yet' },
      means: {
        yes: 'Good. Say it out loud once a year, so everyone still remembers it.',
        rough: 'Make it exact: what you would see or hear, and who decides if you are apart.',
        no: 'Pick one for the event you think most likely where you live, and agree it tonight.',
      },
      follow: { q: 'rally', when: () => true, title: 'Is there an agreed place to meet if you are apart?',
        why: 'Phones may not connect. A place that everyone knows works without them.',
        labels: { yes: 'Yes', no: 'Not yet' },
        means: {
          yes: 'Good. One near home and one further away is the usual pair.',
          no: 'Pick one near home, such as the lobby or a neighbour, and one further away.',
        } } },
    { id: 'c40-pets', kind: 'fact', q: 'carriers', short: 'Pets', show: c => !!c.pets,
      title: 'Does each pet have a carrier or a lead?',
      why: 'An animal you cannot carry or hold is an animal you cannot take. In a hurry, a frightened cat will not walk beside you.',
      labels: { yes: 'Yes, each of them', some: 'Some of them', no: 'No' },
      means: {
        yes: 'Good. Keep them where the bags are, not in a storeroom.',
        some: 'Count the animals, then the carriers and leads. Each animal needs its own.',
        no: 'A carrier for each cat and a lead for each dog comes before pet food in a bag.',
      } },
  ] },
};

const asks = (x, q) => x.q === q || (x.follow && x.follow.q === q);
/** The id of the screen that asks a given question, counting follow-ups and chapters. '' when none does. */
export const stepOf = q => { const st = ROUTE.concat(Object.values(CHAPTERS).flatMap(c => c.screens)).find(x => asks(x, q)); return st ? st.id : ''; };
/** The level whose chapter asks a given question, or 0 when it is asked in the first run or nowhere. */
export const chapterOf = q => { const c = Object.values(CHAPTERS).find(ch => ch.screens.some(x => asks(x, q))); return c ? c.n : 0; };
/** A chapter's screens that apply, with its summary at the end. */
export const chapterRoute = (n, c) => CHAPTERS[n].screens.filter(st => !st.show || st.show(c || {})).concat([{ id: 'done', kind: 'result', title: CHAPTERS[n].done }]);
