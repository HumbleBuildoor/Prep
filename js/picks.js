// The Operator's pick: a mark for a named piece that the best-prepared carry. It is not a grade and never changes one.
// A piece earns it only when all three hold: it stands at Pro or Grail by its facts; two independent testers recommend it,
// each with a page to show; and the entry was checked within a year. The list is curated outside this code and is empty here.
// An entry: { brand, model, sources: [[who, link], [who, link]], at: 'YYYY-MM-DD' }.

export const PICKS = [];
export const PICK_DAYS = 365, PICK_TIER = 4, PICK_VOICES = 2;
const norm = v => String(v ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');
/** The entry a piece earns the mark by, or null. g: its grade by facts (grade.js). today: 'YYYY-MM-DD'. */
export function pickOf(it, g, today, list = PICKS) {
  if (!it || !g || !(g.tier >= PICK_TIER) || !norm(it.brand) || !norm(it.model)) return null;
  return (list || []).find(p => p && norm(p.brand) === norm(it.brand) && norm(p.model) === norm(it.model)
    && Array.isArray(p.sources) && new Set(p.sources.filter(s => Array.isArray(s) && /^https:\/\//.test(String(s[1]))).map(s => norm(s[0]))).size >= PICK_VOICES
    && !!today && Date.parse(today) - Date.parse(p.at) <= PICK_DAYS * 864e5 && Date.parse(today) >= Date.parse(p.at)) || null;
}
