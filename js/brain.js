// The brain layer: every call to a model goes through here. It decides whether a call may go (the cap, the household's allowance,
// a confirmation), says what it will cost before, counts what it cost after, and keeps the household's place names to itself.
// Pure sums and rules: the app does the asking, the sending and the storing.

// USD per million tokens, as published on 2 December 2026: https://platform.claude.com/docs/en/about-claude/pricing
// A model that is not listed here has no price: its tokens are counted, and its money is not.
export const PRICES_AT = '2026-12-02';
export const PRICES = {
  'claude-opus-5-5': { in: 4, out: 20 },
  'claude-sonnet-5-5': { in: 2, out: 10 },
  'claude-haiku-5-5': { in: 0.1, out: 0.5, over: { at: 100000, in: 0.5, out: 2.5 } },      // a prompt over 100,000 tokens pays the higher prices
};
export const SEARCH_USD = 0.01;      // a web search, on top of its tokens
export const SMALL = 20000;          // tokens: under this, a single call is a small one
const n = v => Math.max(0, Number(v) || 0);

/** What a reply reports it used, as { in, out, searches }. Tokens read from or written to a cache are counted as input. */
export const usageOf = u => { const x = u || {}; return { in: n(x.input_tokens) + n(x.cache_creation_input_tokens) + n(x.cache_read_input_tokens), out: n(x.output_tokens), searches: n((x.server_tool_use || {}).web_search_requests) }; };
/** The money a use costs, in USD, or null when the model has no price here. use: { in, out, searches }. */
export function cost(model, use, prices = PRICES) {
  const p = (prices || {})[model], u = use || {};
  if (!p) return null;
  const t = p.over && n(u.in) > p.over.at ? p.over : p;
  return (n(u.in) * t.in + n(u.out) * t.out) / 1e6 + n(u.searches) * SEARCH_USD;
}
/** Roughly how many tokens a text is. The newer models count about a third more tokens than four characters to one. */
export const tokensOf = text => Math.ceil(String(text || '').length / 3);
/**
 * What a call is likely to use, before it is made. From the household's own last runs of the same job when there are any; otherwise
 * from the length of what is sent and a typical answer. Photos cannot be sized ahead, so a first call with photos says it is unsure.
 * Returns { in, out, tokens, usd, basis: 'history' | 'rough', unsure }.
 */
export function estimate({ model, chars = 0, images = 0, searches = 0, history = [], typicalOut = 3000, prices = PRICES }) {
  const past = (history || []).filter(h => h && n(h.in) + n(h.out) > 0).slice(0, 3);
  const avg = k => Math.round(past.reduce((s, h) => s + n(h[k]), 0) / past.length);
  // Photos and search results cannot be sized before the first run: until then the figure is a guess, and is said to be one.
  const e = past.length ? { in: avg('in'), out: avg('out'), searches: avg('searches'), basis: 'history', unsure: false }
    : { in: tokensOf('x'.repeat(Math.max(0, chars))), out: typicalOut, searches: Math.max(0, n(searches)), basis: 'rough', unsure: images > 0 || searches > 0 };
  return { ...e, tokens: e.in + e.out, usd: cost(model, e, prices) };
}
/** One estimate, so many times over: a run of the same job on several things. */
export const times = (e, k) => ({ ...e, in: e.in * k, out: e.out * k, searches: n(e.searches) * k, tokens: e.tokens * k, usd: e.usd === null || e.usd === undefined ? null : e.usd * k });

/** The month a day belongs to, and an empty ledger for it. */
export const monthOf = iso => String(iso || '').slice(0, 7);
export const emptyLedger = ym => ({ ym, calls: 0, in: 0, out: 0, searches: 0, usd: 0, unpriced: 0 });
/** A ledger with one more call counted. It starts again in a new month. entry: { at, in, out, searches, usd }. */
export function addUse(ledger, entry) {
  const ym = monthOf(entry.at), L = ledger && ledger.ym === ym ? { ...ledger } : emptyLedger(ym);
  L.calls += 1; L.in += n(entry.in); L.out += n(entry.out); L.searches += n(entry.searches);
  if (entry.usd === null || entry.usd === undefined) L.unpriced += 1; else L.usd += n(entry.usd);
  return L;
}
/**
 * Whether a call may go, and whether the household is asked first.
 *   cap        USD a month; 0 or less is no cap
 *   mode       'ask': every call is confirmed. 'small': a single call under SMALL tokens goes without asking.
 *   single     one call, not one of a batch, and with no web search
 *   confirmed  the household has already pressed a button that says what is sent (the job's own screen), or switched it on
 * Returns { ok, ask, why }: why is 'cap' (the cap is reached) or 'over' (this call would pass it) when ok is false.
 */
export function gate({ ledger, cap, est, mode, single, confirmed, ym }) {
  const spent = ledger && (!ym || ledger.ym === ym) ? n(ledger.usd) : 0, c = n(cap);
  if (c > 0 && spent >= c) return { ok: false, ask: false, why: 'cap' };
  if (c > 0 && est && est.usd !== null && est.usd !== undefined && spent + est.usd > c) return { ok: false, ask: false, why: 'over' };
  const small = mode === 'small' && single === true && !!est && est.tokens <= SMALL && !est.unsure;
  return { ok: true, ask: !(confirmed === true || small), why: '' };
}
/** Whether a call took the month's spending across four fifths of the cap: the moment to say so, once. */
export const crossed = (before, after, cap) => n(cap) > 0 && n(before) < 0.8 * n(cap) && n(after) >= 0.8 * n(cap);

/** Money for reading: "$0.03", "under $0.01", "$1.20". */
export const usd = v => (v === null || v === undefined ? '' : v > 0 && v < 0.01 ? 'under $0.01' : '$' + v.toFixed(2));

// ---------- place names stay on the phone ----------
const ALIAS = { home: 'Home', bag: 'Bag', gethome: 'Get-home bag', vehicle: 'Vehicle', safehouse: 'Safe house' };
/**
 * A stand-in for each of the household's places: Home, Bag 1, Vehicle 1, Place 1. What is sent to a model carries these, never the
 * names the household gave, which can be people's names. Returns { out: [[real, alias]], back: [[alias, real]] }, longest first.
 */
export function aliasMap(locations, kindOf) {
  const count = {}, pairs = [];
  for (const l of locations || []) {
    const k = kindOf(l), base = ALIAS[k] || 'Place';
    count[base] = (count[base] || 0) + 1;
    pairs.push([l, k === 'home' && count[base] === 1 ? 'Home' : `${base} ${count[base]}`]);
  }
  const long = (a, b) => b[0].length - a[0].length;
  return { out: pairs.filter(p => p[0] !== p[1]).sort(long), back: pairs.filter(p => p[0] !== p[1]).map(p => [p[1], p[0]]).sort(long), of: Object.fromEntries(pairs) };
}
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A text with each name swapped for its pair, whole words only. Done in one pass, so a stand-in is never swapped again. */
export function swap(text, pairs) {
  const P = (pairs || []).filter(p => p[0]);
  if (!P.length) return String(text || '');
  // The character before a name is caught and put back, since some phones cannot look behind in a pattern.
  const map = new Map(P), re = new RegExp(`(^|[^A-Za-z0-9])(${P.map(p => esc(p[0])).join('|')})(?![A-Za-z0-9])`, 'g');
  return String(text || '').replace(re, (m, before, name) => before + map.get(name));
}

// ---------- the briefing ----------
/** Whether every number a model wrote is one it was given. A briefing may quote the app's figures, and never one of its own. */
export function numbersOk(text, facts) {
  const nums = s => (String(s || '').match(/\d+(?:[.,]\d+)*/g) || []).map(x => x.replace(/,/g, '').replace(/\.0+$/, ''));
  const have = new Set(nums(facts));
  return nums(text).every(x => have.has(x));
}
export const BRIEF_SYSTEM = [
  'You brief a household on how ready it is for an emergency, from figures an app worked out. You are given facts and nothing else.',
  'Say what matters most right now and why, in plain short sentences a tired person can act on. No jargon, no greetings.',
  'Use only the facts given. Every number you write must appear in the facts exactly as given. Never invent an item, a figure, a place or a product.',
  'Reply with one JSON object and nothing else: {"line": "one sentence of at most 90 characters", "points": ["up to three sentences, each at most 150 characters"]}.',
].join('\n');
/** A briefing checked: the line and up to three points, each short, each quoting only the app's own numbers. null when the line fails. */
export function cleanBrief(json, facts) {
  const t = (v, max) => String(v || '').replace(/\s+/g, ' ').trim().slice(0, max);
  const line = t(json && json.line, 120);
  if (!line || !numbersOk(line, facts)) return null;
  const points = (Array.isArray(json && json.points) ? json.points : []).map(p => t(p, 200)).filter(p => p && numbersOk(p, facts)).slice(0, 3);
  return { line: /[.!?]$/.test(line) ? line : line + '.', points };
}
/** A short mark of a text, to tell whether what a briefing was made from has changed. */
export const mark = s => { let h = 5381; for (const c of String(s || '')) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; return h.toString(36); };
