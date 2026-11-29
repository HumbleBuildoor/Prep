// The level ladder: ten promises a household can keep, shown as a number out of 100.
// A level is earned by what the household can get through, checked from its answers, supplies and gear, never by what it says it has.
// This file is the ladder and the arithmetic. The checks themselves are worked out by the app from the same engine the scenarios use.

export const LEVELS = [
  { n: 10, name: 'Know your home', can: 'Say how the home behaves when water or power stops.' },
  { n: 20, days: 3, name: 'Water for 3 days', can: 'Drink for 3 days with dry taps, pets included.' },
  { n: 30, days: 3, name: 'Three days, power off', can: 'Eat, see and keep phones alive through a 3-day power cut.' },
  { n: 40, days: 3, name: 'Ready to leave', can: 'Be out of the door in minutes and manage 3 days away.' },
  { n: 50, days: 3, name: 'Cook and make water safe', can: 'Cook and treat water when the kitchen is dead.' },
  { n: 60, days: 7, name: 'A week at home', can: 'Last 7 days with water and power off.' },
  { n: 70, days: 7, name: 'Informed and in touch', can: 'Get news and find each other without mobile data.' },
  { n: 80, days: 14, name: 'Two weeks, everything off', can: 'Last 14 days with shops shut and nothing running.' },
  { n: 90, days: 14, name: 'Proven', can: 'Show that it works.' },
  { n: 100, days: 30, name: 'A month, and backup brains', can: 'Last 30 days and solve problems offline.' },
];

/**
 * How a level is measured. The 3-day levels use the Bare minimum. From a week up they use Basic, because the Bare minimum
 * (5 L of water and a deliberate shortfall of food) is a way to get through a few days, not a way to live for weeks.
 */
export const yardstick = L => { const d = (L && L.days) || 3; return { days: d, posture: d > 3 ? 'basic' : 'bare' }; };
/** What To do plans for: the days of the level being worked on, so a household on a 3-day level is never asked for a month of supplies. */
export const horizon = v => yardstick((v && v.next) || LEVELS[LEVELS.length - 1]);

/**
 * checks: { 10: [{ id, label, ok, share?, step?, act? }], 20: [...] } for every level the app can check so far.
 * Levels come in order: a level counts only when every level below it is passed. Work done early is kept and shows as done.
 * Returns { passed, score, next, checks, built, share }:
 *   passed  the highest level passed (0 when none)
 *   score   passed, plus the share of the next level's checks that are met, out of 10: the number shown out of 100
 *   next    the level being worked on, or null at the top
 *   checks  that level's checks, or null when the app cannot check it yet (built: false)
 */
export function assess(checks) {
  let passed = 0;
  for (const L of LEVELS) { const c = checks[L.n]; if (!c || !c.length || !c.every(x => x.ok)) break; passed = L.n; }
  const next = LEVELS.find(L => L.n === passed + 10) || null, mine = next ? checks[next.n] : null;
  const part = c => (c.ok ? 1 : Math.max(0, Math.min(0.99, Number(c.share) || 0)));
  const share = mine && mine.length ? mine.reduce((x, c) => x + part(c), 0) / mine.length : 0;
  return { passed, score: Math.min(100, Math.floor(passed + share * 10 + 1e-9)), next, checks: mine && mine.length ? mine : null, built: !!(mine && mine.length), share };
}

// Ranks: one for every level passed. The names are labels only, nothing is checked against them.
export const RANKS = ['Recruit', 'Scout', 'Keeper', 'Holder', 'Ranger', 'Provider', 'Warden', 'Signaller', 'Guardian', 'Veteran', 'Sentinel'];
export const rankOf = passed => { const n = Math.max(0, Math.min(10, Math.round((Number(passed) || 0) / 10))); return { n, name: RANKS[n], tag: String(n).padStart(2, '0') }; };

/**
 * The briefing behind each check of a level: why it matters, how to do it, what proves it, and the word on its button.
 * '{step}' is replaced by the check's own next step, which carries this household's numbers.
 */
export const BRIEF = {
  '10:run': { title: 'Know your home', go: 'Start',
    why: 'Every plan in this app is worked out for your home: who lives in it, what stops when the water or power stops, and what you already own. Without that, the numbers would be guesses.',
    how: ['Answer one or two questions a screen. It takes about 5 minutes.', 'List the stoves, lights and power banks you own, by name.', 'Finish, and your level is worked out.'],
    proof: 'The first run is finished.' },
  '20:water': { title: 'Water for 3 days', go: 'Log water',
    why: 'When the taps stop, drinking water is the first thing you run short of. Sealed bottles need no treatment and no power, so they are the simplest place to start. This level is measured with the taps dry and the power still on.',
    how: ['{step}', 'Keep the bottles sealed, in a cool place out of direct sun.', 'Log them under Water. A count is enough.'],
    proof: 'The app counts 3 days of drinking water in the home for everyone, pets included, with your reserve kept back.' },
  '30:food': { title: 'Food without power', go: 'Add food',
    why: 'In a power cut the kitchen may not work and the fridge warms up. Food you can eat as it is keeps you going without fuel.',
    how: ['{step}', 'Pick food your household already eats, so it gets used and replaced.', 'Log each pack with a photo. With an API key the app reads the label for you.'],
    proof: 'Food that needs no cooking covers 3 days at the Bare minimum.' },
  '30:water': { title: 'Water in a power cut', go: 'Log water',
    why: 'In your home the taps stop when the power does, and people drink more without fans or air-con.',
    how: ['{step}', 'Keep the bottles sealed, in a cool place out of direct sun.'],
    proof: 'Water covers 3 days of a power cut.' },
  '30:light': { title: 'A light without mains', go: 'List a light',
    why: 'When the power goes at night you need to see to move safely, cook and find things. A phone torch drains the phone you need for news and calls.',
    how: ['{step}', 'Keep it where you can find it in the dark.', 'Try it, then tick that it works on the item.'],
    proof: 'At least one light that works without mains is listed.' },
  '30:power': { title: 'Phone power for 3 days', go: 'List a power bank',
    why: 'Your phone is your news, your backup torch and your way to reach family. It has to last the whole cut.',
    how: ['{step}', 'Keep it charged, and check it when the app reminds you.'],
    proof: 'Stored power covers the phones for 3 days.' },
};
