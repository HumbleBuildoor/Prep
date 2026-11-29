// The level ladder: ten promises a household can keep, shown as a number out of 100.
// A level is earned by what the household can get through, checked from its answers, supplies and gear, never by what it says it has.
// This file is the ladder and the arithmetic. The checks themselves are worked out by the app from the same engine the scenarios use.

export const LEVELS = [
  { n: 10, name: 'Know your home', can: 'Say how the home behaves when water or power stops.' },
  { n: 20, name: 'Water for 3 days', can: 'Drink for 3 days with dry taps, pets included.' },
  { n: 30, name: 'Three days, power off', can: 'Eat, see and keep phones alive through a 3-day power cut.' },
  { n: 40, name: 'Ready to leave', can: 'Be out of the door in minutes and manage 3 days away.' },
  { n: 50, name: 'Cook and make water safe', can: 'Cook and treat water when the kitchen is dead.' },
  { n: 60, name: 'A week at home', can: 'Last 7 days with water and power off.' },
  { n: 70, name: 'Informed and in touch', can: 'Get news and find each other without mobile data.' },
  { n: 80, name: 'Two weeks, everything off', can: 'Last 14 days with shops shut and nothing running.' },
  { n: 90, name: 'Proven', can: 'Show that it works.' },
  { n: 100, name: 'A month, and backup brains', can: 'Last 30 days and solve problems offline.' },
];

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
