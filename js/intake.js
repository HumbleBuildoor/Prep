// Intake: reads a list a household already keeps (a spreadsheet, a file, a note typed on a phone) and sorts each row into what
// the app knows: what the thing is, how many there are and where it is kept. Nothing is saved here. The app shows the result
// to be checked first, and whatever the list was unsure about is marked to confirm, never guessed.
//
// A row is sorted by the words a person uses for the thing (a stove, a filter, a torch), never by a brand.
//
// Pure: no DOM and no storage, so it can be tested in Node. Reading an .xlsx file needs DecompressionStream, which browsers
// and Node both have.

import { CATALOG, CAPS, capLabel } from './gear.js';
import * as FX from './facts.js';

const str = v => (v === null || v === undefined ? '' : String(v)).trim();
/** Words only, in lower case: "Multi-tool (4×4)" becomes "multi tool 4x4". */
export const words = s => str(s).toLowerCase().replace(/[×✕]/g, 'x').replace(/[^a-z0-9]+/g, ' ').trim();
const n0 = v => String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const numOf = s => { const n = parseFloat(String(s).replace(/,/g, '')); return Number.isFinite(n) ? n : null; };

// ---------- reading ----------

/** What a column of a list holds, by the words of its heading. The first heading that fits a field takes it. */
export const FIELDS = {
  name: ['item', 'name', 'title', 'product', 'gear', 'equipment', 'thing', 'what', 'description'],
  brand: ['brand', 'make', 'maker', 'manufacturer'],
  model: ['model', 'variant', 'version'],
  qty: ['quantity', 'qty', 'count', 'units', 'amount', 'pcs', 'pieces', 'number', 'how many', 'owned'],
  place: ['location', 'place', 'where', 'stored', 'storage', 'kept', 'room'],
  cat: ['category', 'type', 'group', 'section', 'area', 'class', 'kind'],
  specs: ['specs', 'spec', 'specifications', 'specification', 'details', 'features'],
  notes: ['notes', 'note', 'remarks', 'comments', 'comment', 'memo'],
  best: ['expiry', 'expires', 'expiration', 'best before', 'use by', 'bbe'],
};

/**
 * Which column is which. cols: the headings. Returns { name, brand, model, qty, qtyAlt, place, cat, specs, notes, best }, each a
 * heading or absent. A heading that is exactly a known word wins over one that only contains it. A second quantity column
 * (a count written out in words) is kept as qtyAlt and read when the first has no number.
 */
export function mapCols(cols) {
  const heads = (cols || []).map(c => [c, words(c)]), map = {}, used = new Set();
  const take = (f, test) => { if (map[f]) return; const hit = heads.find(([c, h]) => !used.has(c) && h && test(h)); if (hit) { map[f] = hit[0]; used.add(hit[0]); } };
  for (const f of Object.keys(FIELDS)) take(f, h => FIELDS[f].includes(h));
  for (const f of Object.keys(FIELDS)) take(f, h => FIELDS[f].some(w => h.startsWith(w + ' ') || h.endsWith(' ' + w) || h.includes(' ' + w + ' ')));
  const alt = heads.find(([c, h]) => !used.has(c) && /\b(quantity|qty|count)\b/.test(h));
  if (alt) map.qtyAlt = alt[0];
  if (!map.specs) { const d = heads.find(([c, h]) => !used.has(c) && h === 'description'); if (d) map.specs = d[0]; }
  return map;
}
const mapped = map => Object.keys(map).length;

/** Splits delimited text into rows of cells, minding quotes: "a, b" stays one cell. */
export function cells(text, d) {
  const rows = [];
  let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"' && cell === '') q = true;
    else if (ch === d) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.map(r => r.map(c => c.trim())).filter(r => r.some(c => c !== ''));
}

const isNum = c => /^\d+(\.\d+)?$/.test(str(c));

/**
 * A grid of cells as a table. A first row of headings is used when it names a thing column; without one the first column is
 * the thing, the first column of whole numbers is how many, and the rest is kept as details.
 */
export function gridTable(grid, name) {
  const rows = (grid || []).map(r => r.map(str)).filter(r => r.some(c => c !== ''));
  if (!rows.length) return { name, cols: [], rows: [] };
  const head = rows[0], hm = mapCols(head);
  if ((hm.name || hm.model) && !head.some(isNum)) {
    const cols = head.map((c, i) => c || `Column ${i + 1}`);
    return { name, cols, rows: rows.slice(1).map(r => Object.fromEntries(cols.map((c, i) => [c, r[i] === undefined ? '' : r[i]]))) };
  }
  const width = Math.max(...rows.map(r => r.length)), col = i => rows.map(r => r[i] || '');
  const share = (i, test) => { const c = col(i).filter(x => x !== ''); return c.length ? c.filter(test).length / c.length : 0; };
  let ni = 0, qi = -1;
  for (let i = 0; i < width; i++) if (share(i, x => !isNum(x)) >= 0.7) { ni = i; break; }
  for (let i = 0; i < width; i++) if (i !== ni && share(i, isNum) >= 0.7) { qi = i; break; }
  return { name, cols: ['item', 'quantity', 'details'], map: { name: 'item', qty: 'quantity', specs: 'details' },
    rows: rows.map(r => ({ item: r[ni] || '', quantity: qi < 0 ? '' : r[qi] || '', details: r.filter((c, i) => i !== ni && i !== qi && c).join('; ') })) };
}

// A number in front of a unit is a size, not a count: "20000 mAh power bank", "10 L jerry can".
const UNIT = /^(mah|wh|kwh|w|v|a|ah|l|ml|g|kg|mm|cm|m|in|inch|ft|lm|lumens?|gb|tb|mb|oz|lbs?|litres?|liters?|gallons?|person|man|days?|hours?|hrs?|min|season|way|pack|piece|in1)\b/i;
/** One thing a line, as a person types it: "2 x torch", "torch x2", "torch (2)", "torch, 2", "2 torches". */
export function lineRows(text) {
  const out = [];
  for (const raw of String(text).split(/\r?\n/)) {
    let s = raw.replace(/^\s*(?:[-*•–·]+|\d+[.)]|\[[ xX✓]?\])\s+/, '').trim();
    if (!s) continue;
    let q = '', m;
    if ((m = s.match(/^(\d{1,3})\s*[x×]\s+(.+)$/i))) { q = m[1]; s = m[2]; }
    else if ((m = s.match(/^(.+?)\s*[x×]\s*(\d{1,3})$/i)) && !/\d$/.test(m[1])) { s = m[1]; q = m[2]; }
    else if ((m = s.match(/^(.+?)\s*\((\d{1,3})\)$/))) { s = m[1]; q = m[2]; }
    else if ((m = s.match(/^(.+?)\s*[,:;]\s*(\d{1,3})\s*(?:pcs?|pieces?|units?|nos?)?$/i))) { s = m[1]; q = m[2]; }
    else if ((m = s.match(/^(\d{1,2})\s+(.+)$/)) && !UNIT.test(m[2])) { q = m[1]; s = m[2]; }
    out.push({ item: s.replace(/[\s,;:]+$/, ''), quantity: q });
  }
  return out;
}

/** The lists inside a JSON value: every array of rows, each under the name it is kept by. */
function jsonTables(data) {
  const out = [];
  const add = (name, arr) => {
    const objs = arr.filter(x => x && typeof x === 'object' && !Array.isArray(x)), strs = arr.filter(x => typeof x === 'string' && x.trim());
    if (objs.length && objs.length >= arr.length * 0.6) {
      const cols = [];
      for (const o of objs) for (const k of Object.keys(o)) if (!cols.includes(k)) cols.push(k);
      out.push({ name, cols, rows: objs });
    } else if (strs.length && strs.length >= arr.length * 0.6) out.push({ name, cols: ['item', 'quantity'], rows: lineRows(strs.join('\n')) });
  };
  const walk = (v, name, depth) => {
    if (Array.isArray(v)) add(name, v);
    else if (v && typeof v === 'object' && depth < 3) {
      const vals = Object.values(v), objs = vals.filter(x => x && typeof x === 'object' && !Array.isArray(x));
      for (const [k, x] of Object.entries(v)) walk(x, k, depth + 1);
      // A list kept as an object of rows, each under its own key.
      if (!out.length && depth === 0 && objs.length >= 3 && objs.length === vals.length) add(name, objs);
    }
  };
  walk(data, 'List', 0);
  return out;
}

/**
 * Reads text: a JSON file, rows copied from a spreadsheet, a CSV file, or one thing a line.
 * Returns { kind, tables: [{ name, cols, rows, map? }] }, or { backup: true } for a backup file of this app, which has its own way in.
 */
export function readText(text) {
  const t = String(text || '').replace(/^﻿/, '');
  if (/^\s*[[{]/.test(t)) {
    let data = null;
    try { data = JSON.parse(t); } catch (e) { data = null; }
    if (data && typeof data === 'object') {
      if (data.app === 'prep' && Array.isArray(data.items)) return { backup: true, tables: [] };
      return { kind: 'json', tables: jsonTables(data) };
    }
  }
  const sample = t.split(/\r?\n/).filter(l => l.trim()).slice(0, 12).join('\n');
  // A table when most lines are split the same way by the same mark, counted outside quotes. Tabs come from a spreadsheet, so they are tried first.
  for (const d of ['\t', ';', '|', ',']) {
    const n = cells(sample, d).map(r => r.length - 1), seen = {};
    if (n.length < 2) break;
    for (const x of n) seen[x] = (seen[x] || 0) + 1;
    const usual = Number(Object.keys(seen).sort((a, b) => seen[b] - seen[a] || b - a)[0]);
    if (usual >= 1 && (seen[usual] / n.length >= 0.8 || (d === '\t' && n.filter(x => x > 0).length / n.length >= 0.8))) return { kind: 'table', tables: [gridTable(cells(t, d), 'List')] };
  }
  return { kind: 'lines', tables: [{ name: 'List', cols: ['item', 'quantity'], map: { name: 'item', qty: 'quantity' }, rows: lineRows(t) }] };
}

/** The table most like a list of things: the one whose headings the app knows most of. Returns its index, or -1. */
export function best(tables) {
  let at = -1, top = 0;
  (tables || []).forEach((tb, i) => {
    if (!tb.rows.length) return;
    const m = tb.map || mapCols(tb.cols), score = (m.name || m.model ? 10 : 0) + 2 * mapped(m) + Math.min(tb.rows.length, 20) / 20;
    if (score > top) { top = score; at = i; }
  });
  return at;
}

// ---------- reading an .xlsx file ----------

const u16 = (b, i) => b[i] | (b[i + 1] << 8), u32 = (b, i) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;
const xmlText = s => String(s).replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(Number(d)))
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const attr = (tag, name) => { const m = tag.match(new RegExp('(?:^|\\s)' + name + '="([^"]*)"')); return m ? xmlText(m[1]) : ''; };

/** The files of a zip archive: { name: bytes }, for the names asked for. An .xlsx file is a zip of XML files. */
async function unzip(buf, want) {
  const b = new Uint8Array(buf), out = {};
  let end = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) if (u32(b, i) === 0x06054b50) { end = i; break; }
  if (end < 0) throw new Error('not a zip');
  const count = u16(b, end + 10);
  let p = u32(b, end + 16);
  for (let k = 0; k < count && u32(b, p) === 0x02014b50; k++) {
    const method = u16(b, p + 10), size = u32(b, p + 20), nameLen = u16(b, p + 28), extra = u16(b, p + 30), comment = u16(b, p + 32), at = u32(b, p + 42);
    const name = new TextDecoder().decode(b.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extra + comment;
    if (!want(name)) continue;
    const start = at + 30 + u16(b, at + 26) + u16(b, at + 28), data = b.subarray(start, start + size);
    if (method === 0) out[name] = new TextDecoder().decode(data);
    else if (method === 8) out[name] = await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  }
  return out;
}

const colIndex = ref => { let n = 0; for (const ch of ref.replace(/\d+/g, '')) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; };

/** Reads an .xlsx workbook. Returns { kind: 'xlsx', tables }, one table for each sheet that holds rows. */
export async function readXlsx(buf) {
  const files = await unzip(buf, n => /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/sheet\d+\.xml)$/.test(n));
  const shared = [];
  for (const si of (files['xl/sharedStrings.xml'] || '').match(/<si\b[\s\S]*?<\/si>/g) || []) {
    shared.push(xmlText((si.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').match(/<t\b[^>]*>[\s\S]*?<\/t>/g) || []).map(t => t.replace(/<[^>]+>/g, '')).join('')));
  }
  // The sheets by the names shown on their tabs: the workbook lists each with an id, and its relations say which file that is.
  const rels = {}, names = {};
  for (const r of (files['xl/_rels/workbook.xml.rels'] || '').match(/<Relationship\b[^>]*>/g) || []) rels[attr(r, 'Id')] = 'xl/' + attr(r, 'Target').replace(/^\/?(xl\/)?/, '');
  for (const s of (files['xl/workbook.xml'] || '').match(/<sheet\b[^>]*>/g) || []) names[rels[attr(s, 'r:id')]] = attr(s, 'name');
  const tables = [];
  const sheets = Object.keys(files).filter(n => n.startsWith('xl/worksheets/')).sort((x, y) => Number(x.match(/\d+/)[0]) - Number(y.match(/\d+/)[0]));
  for (const f of sheets) {
    const grid = [];
    for (const row of files[f].match(/<row\b[\s\S]*?<\/row>/g) || []) {
      const line = [];
      for (const c of row.match(/<c\b[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g) || []) {
        const open = c.match(/^<c\b[^>]*>/)[0], t = attr(open, 't'), at = colIndex(attr(open, 'r') || ''), v = (c.match(/<v\b[^>]*>([\s\S]*?)<\/v>/) || [])[1];
        let val = '';
        if (t === 's') val = shared[Number(v)] || '';
        else if (t === 'inlineStr') val = xmlText((c.match(/<t\b[^>]*>[\s\S]*?<\/t>/g) || []).map(x => x.replace(/<[^>]+>/g, '')).join(''));
        else if (v !== undefined) val = t === 'b' ? (v === '1' ? 'yes' : 'no') : xmlText(v);
        if (at >= 0) line[at] = val; else line.push(val);
      }
      grid.push(Array.from(line, x => x || ''));
    }
    const tb = gridTable(grid, names[f] || `Sheet ${tables.length + 1}`);
    if (tb.rows.length) tables.push(tb);
  }
  return { kind: 'xlsx', tables };
}

// ---------- what is left out ----------

// Numbers that belong to a purchase or to one unit, not to the thing: an order, a serial, a parcel on its way, an address.
const PRIVATE = [
  /\b(?:s\/n|sn|serial(?:\s*(?:no|number))?)\.?\s*[:#]?\s*(?=[A-Z0-9-]*\d)[A-Z0-9][A-Z0-9-]{4,}\b/gi,
  /\b(?:order|invoice|receipt|booking|ref|reference)\s*(?:no\.?|number|id)?\s*[:#]?\s*#?\s*[A-Z]*\d[\w-]{2,}\b/gi,
  /#\s?\d{3,}\b/g,
  /\b(?:dhl|fedex|ups|tnt|usps|royal mail|hk post|pos ?laju|j&t|ninja ?van|gdex|city-?link|sf express|aramex)\b[^,;.)]{0,12}?\b(?=[A-Z0-9]*\d)[A-Z0-9]{8,}\b/gi,
  /\b[A-Z]{2}\d{9}[A-Z]{2}\b/g,
  /\bimei\s*[:#]?\s*\d{14,16}\b/gi,
  /\b[\w.+-]+@[\w-]+(?:\.[\w-]+)+\b/g,
];
// A sentence about where valuables or secrets are kept is left out whole.
const SECRET = /\b(vault|safe deposit|strong ?box|password|passcode|pass ?phrase|seed phrase|recovery (?:phrase|key)|private key|pin code)\b/i;

/** Text with order, serial and tracking numbers taken out, and any sentence about a vault or a password dropped. */
export function scrub(s) {
  let t = str(s);
  if (!t) return '';
  const parts = t.split(/([.;]\s+)/);
  t = '';
  for (let i = 0; i < parts.length; i += 2) if (!SECRET.test(parts[i])) t += parts[i] + (parts[i + 1] || '');
  for (const re of PRIVATE) t = t.replace(re, '\u0001');
  // A bracket that held little more than the number goes with it.
  t = t.replace(/\(([^()]*\u0001[^()]*)\)/g, (m, inner) => { const rest = inner.replace(/\u0001/g, ' ').replace(/[,;]/g, ' ').trim(); return rest.split(/\s+/).filter(Boolean).length > 4 ? `(${rest})` : ''; });
  return t.replace(/\b(?:by|via|per|from|as|on)\s*\u0001/gi, '').replace(/[,;]?\s*\u0001/g, '').replace(/\(\s*\)/g, '').replace(/\s+([,;.)])/g, '$1').replace(/\(\s+/g, '(').replace(/\s{2,}/g, ' ').replace(/^[\s,;.]+|[\s,;]+$/g, '').trim();
}

// ---------- what a row is ----------

const tile = (cap, key) => CATALOG[cap].find(t => t.key === key);
// Things the app counts, which the catalogue of tiles does not hold: stores of power, stoves and their fuel, sealed water.
const SETS = {
  station: { group: 'power', label: 'Power station', set: { area: 'power', type: 'station' } },
  powerbank: { group: 'power', label: 'Power bank', set: { area: 'power', type: 'powerbank' } },
  cassette: { group: 'cook', label: 'Cassette gas stove', set: { area: 'fuel', type: 'stove', kind: 'cassette' } },
  canister: { group: 'cook', label: 'Camping stove on a canister', set: { area: 'fuel', type: 'stove', kind: 'canister' } },
  wood: { group: 'cook', label: 'Wood or twig stove', set: { area: 'fuel', type: 'stove', kind: 'wood' } },
  charcoal: { group: 'cook', label: 'Charcoal grill', set: { area: 'fuel', type: 'stove', kind: 'charcoal' } },
  spirit: { group: 'cook', label: 'Spirit or solid-fuel stove', set: { area: 'fuel', type: 'stove', kind: 'spirit' } },
  butane: { group: 'cook', label: 'Butane can', set: { area: 'fuel', type: 'butane' } },
  fuel: { group: 'cook', label: 'Other fuel', set: { area: 'fuel', type: 'other' } },
  sealed: { group: 'water', label: 'Sealed drinking water', set: { area: 'water', type: 'drinking' } },
  // What is used up to stay clean is a supply, counted under Health: bags, soap, sanitiser, wipes and paper.
  toiletbag: { group: 'hygiene', label: 'Toilet bags', set: { area: 'hygiene', type: 'toiletbag' } },
  soap: { group: 'hygiene', label: 'Soap', set: { area: 'hygiene', type: 'soap' } },
  sanitiser: { group: 'hygiene', label: 'Hand sanitiser', set: { area: 'hygiene', type: 'sanitiser' } },
  wipes: { group: 'hygiene', label: 'Wipes', set: { area: 'hygiene', type: 'wipes' } },
  toiletpaper: { group: 'hygiene', label: 'Toilet paper', set: { area: 'hygiene', type: 'toiletpaper' } },
};
const GROUPS = CAPS.map(c => c.id).concat('other');
// What holds water: its litres are asked for when the list does not give them.
const HOLDS = ['k:water:jerry', 'k:water:bucket', 'k:water:bottle'];
// "Purifier" is a word any maker can print. A row is taken as one only when it also names the proof: the NSF P231 test, or viruses.
// Anything else called a purifier comes in as a filter, which counts once tablets follow it, and its card can say otherwise.
// A row that says it does not stop viruses is not one.
const PROVEN = t => /\bpurif\w*\b/.test(t) && (/\bp ?231\b/.test(t) || (/\bvirus(es)?\b/.test(t) && !/\b(no|not|without|doesn t|does not|cannot|can t|isn t|except|excluding)\b(\s+\w+){0,4}\s+virus/.test(t)));

/** Everything a row can be, for the review's picker: [{ value, label, group }]. */
export function targets() {
  const out = [];
  for (const cap of CAPS.map(c => c.id)) {
    for (const [id, s] of Object.entries(SETS)) if (s.group === cap) out.push({ value: 's:' + id, label: s.label, group: cap });
    for (const t of CATALOG[cap]) out.push({ value: `k:${cap}:${t.key}`, label: t.label, group: cap });
    out.push({ value: `k:${cap}:`, label: `Other: ${capLabel(cap).toLowerCase()}`, group: cap });
  }
  out.push({ value: 'k:other:', label: 'Other gear', group: 'other' });
  return out;
}
/** What a picker value stands for: { value, group, label, set }, set being the fields of the item it makes. */
export function target(value) {
  const [k, a, b] = String(value || '').split(':');
  if (k === 's' && SETS[a]) return { value, group: SETS[a].group, label: SETS[a].label, set: { ...SETS[a].set } };
  if (k === 'k' && a && b && CATALOG[a] && tile(a, b)) { const t = tile(a, b); return { value, group: a, label: t.label, set: { area: t.set.area, type: t.set.type, kind: t.set.kind } }; }
  if (k === 'k' && GROUPS.includes(a)) return { value: `k:${a}:`, group: a, label: a === 'other' ? 'Other gear' : `Other: ${capLabel(a).toLowerCase()}`, set: { area: 'kit', type: a, kind: '' } };
  return target('k:other:');
}

// A holder for a thing is not the thing: an empty medic pouch is no first aid kit, a sheath is no knife.
const HOLDER = /\b(pouch|sheath|holster|case|cover|holder|mount|strap|bracket|bits?|bit (kit|set)|spare parts?|empty)\b/;
// Sorted by the words for the thing. The first rule that fits wins, so the narrow ones come before the wide ones.
const RULES = [
  [/\b(battery|batteries|cell) chargers?\b/, 'k:power:cellcharger', /\b(car|vehicle|jump)\b/],
  [/\bbit (sets?|kits?)\b|\bdriver bits\b|\bsheaths?\b/, 'k:tools:toolparts'],
  [/\bmoney belts?\b|\bpouch(es)?\b/, 'k:carry:pouch', /\bkits?\b/],
  [/\bsat(ellite)? ?(messengers?|communicators?|sos|beacons?)\b|\bpersonal locator\b/, 'k:comms:satmsg'],
  [/\bsat(ellite)? ?(internet|dish|terminal|broadband)\b/, 'k:comms:satnet'],
  [/\b(laptops?|desktops?|computers?|ssd|hard ?drives?|external drives?|usb (sticks?|drives?)|thumb drives?|offline (library|archive))\b/, 'k:comms:library', /\b(cables?|chargers?|sleeves?)\b/],
  [/\bdrones?\b/, 'k:comms:drone'],
  [/\b(spare|extra|backup) batter(y|ies)\b|\bbatteries\b|\bbattery$|\brechargeable (aa|aaa)\b/, 'k:power:batteries', /\b(charger|bank|station|jump|powered|operated)\b/],
  [/\bpower ?stations?\b|\bsolar generator\b|\bportable power\b/, 's:station'],
  [/\bpower ?banks?\b|\bbattery packs?\b|\bportable charger\b/, 's:powerbank'],
  [/\bsolar\b.*\b(panels?|chargers?|blanket)\b|\bpanels?\b.*\bsolar\b/, 'k:power:solar'],
  [/\bsolar (lights?|lamps?|lanterns?)\b/, 'k:light:solarlight'],
  [/\bhead ?(lamps?|torch(es)?|lights?)\b/, 'k:light:headlamp'],
  [/\blanterns?\b/, 'k:light:lantern'],
  [/\b(torch(es)?|flash ?lights?|pen ?lights?)\b/, 'k:light:torch'],
  [/\bcandles?\b/, 'k:light:candles'],
  [/\b(aa|aaa|18650|21700|cr123a?|cr2032)\b/, 'k:power:batteries', /\b(charger|radio|fan|clock)\b/],
  [/\bcar chargers?\b|\b12 ?v (charger|adapter|socket)\b|\bcigarette\b/, 'k:power:carcharger'],
  [/\b(cables?|multi cable|usb c? ?(cable|lead)s?|charging leads?)\b/, 'k:power:cables'],
  [/\b(chargers?|power (adapter|adaptor|brick)|wall plug)\b/, 'k:power:charger'],
  [/\b(generator|inverter)\b/, 'k:power:'],
  // Reverse osmosis comes in as a unit that needs the taps, which is not counted for a cut until its card says it runs with no mains.
  [/\breverse osmosis\b|\bro (water |drinking )?(units?|systems?|filters?|purifiers?|membranes?|machines?)\b/, 'k:water:ro'],
  // A UV pen for water says so: a UV torch or a marking pen is neither.
  [/\b(uv|ultra ?violet)\b.*\b(purifiers?|steril\w*|water)\b|\b(purifiers?|steril\w*|water)\b.*\b(uv|ultra ?violet)\b/, 'k:water:uv', /\b(tablets?|drops|torch|flashlight|bottles? only)\b/],
  [/\b(purifiers?|purifying|micro ?filters?|water filters?|filter (bottles?|straws?|pumps?))\b/, 'k:water:filter', /\b(tablets?|drops)\b/],
  [/\b(tablets?|drops)\b.*\b(water|purif\w*|chlorine|iodine)\b|\b(water|purif\w*|chlorine|iodine)\b.*\b(tablets?|drops)\b/, 'k:water:tablets'],
  [/\b(mineral|drinking|bottled|sealed|spring|distilled) water\b/, 's:sealed'],
  [/\bjerry ?cans?\b|\bwater (containers?|tanks?|carriers?|jugs?|bricks?|drums?|barrels?|storage)\b|\bcarboys?\b|\bcollapsible (water )?containers?\b/, 'k:water:jerry'],
  // A bladder or a water bag stores water like a can. One for a backpack is drunk from on the move, like a bottle: the next rules take it.
  [/\bbladders?\b|\bwater bags?\b/, 'k:water:jerry', /\b(hydration|backpack|rucksack|drinking tube|bite valve)\b/],
  [/\b(bucket|portable|camping|emergency) toilets?\b|\bcommode\b/, 'k:hygiene:toilet'],
  [/\b(buckets?|pails?)\b/, 'k:water:bucket'],
  [/\b(vacuum flasks?|thermos(es)?)\b/, 'k:cook:flask'],
  [/\b(bladders?|hydration|canteens?|water bottles?|bottles?)\b/, 'k:water:bottle'],
  [/\b(wood|twig|rocket) stoves?\b/, 's:wood'],
  [/\b(charcoal|bbq|barbecue)\b.*\b(grills?|stoves?)\b|\bcharcoal grills?\b/, 's:charcoal'],
  [/\b(spirit|alcohol|solid fuel|hexamine) (stoves?|burners?)\b/, 's:spirit'],
  [/\b(canister|camping|backpacking|screw on|regulator) stoves?\b|\bstoves?\b.*\bcanisters?\b/, 's:canister'],
  [/\b(stoves?|cookers?|burners?)\b/, 's:cassette'],
  [/\bbutane\b|\bcassette (cans?|gas)\b|\bgas (cans?|cartridges?)\b/, 's:butane'],
  [/\b(gas canisters?|isobutane|propane|lpg|gas cylinders?|fuel (cans?|canisters?|bottles?)|charcoal|firewood|kerosene|paraffin)\b/, 's:fuel'],
  [/\b(pots?|pans?|cook ?sets?|mess (kits?|tins?)|billy|skillets?|woks?)\b/, 'k:cook:pot'],
  [/\bkettles?\b/, 'k:cook:kettle'],
  [/\b(lighters?|matches|ferro\w*|fire ?starters?|firesteel)\b/, 'k:cook:lighter'],
  [/\b(can|tin) openers?\b/, 'k:cook:opener'],
  [/\bflasks?\b/, 'k:cook:flask'],
  [/\b(walkie|two way|2 way|pmr ?446|frs|gmrs|transceivers?|handheld radios?|ham radios?)\b/, 'k:comms:walkie'],
  [/\b(satellite|sat ?phones?|messengers?|beacons?|plb)\b/, 'k:comms:'],
  [/\b(radios?|shortwave|short wave|world ?band)\b/, 'k:comms:radio'],
  [/\bwhistles?\b/, 'k:comms:whistle'],
  [/\bphones?\b/, 'k:comms:phone'],
  [/\b(maps?|atlas)\b/, 'k:comms:map'],
  [/\b(note ?books?|pens?|pencils?|note ?pads?)\b/, 'k:comms:pen'],
  [/\b(israeli|pressure|emergency|trauma|compression) (bandages?|dressings?)\b/, 'k:aid:pressure'],
  [/\bchest seals?\b/, 'k:aid:chestseal'],
  [/\b(h(a)?emostatic|packing|compressed|clotting|z-?fold(ed)?) gauze\b/, 'k:aid:gauze'],
  [/\b(trauma|emt|medic|paramedic|medical) (shears|scissors)\b|\bshears\b/, 'k:aid:shears'],
  [/\bsplints?\b/, 'k:aid:splint'],
  [/\b(first aid|ifak|trauma|medic|medical) ?(kits?|bags?|packs?)?\b/, 'k:aid:firstaid'],
  [/\bthermometers?\b/, 'k:aid:thermometer'],
  [/\b(n95|kn95|ffp2|ffp3|respirators?|face masks?|masks?)\b/, 'k:aid:masks'],
  [/\btourniquets?\b/, 'k:aid:tourniquet'],
  [/\b(nitrile|latex|disposable|exam) gloves?\b/, 'k:aid:gloves'],
  [/\b(emergency|space|mylar|foil|survival) blankets?\b|\bbiv[vy]y?\b/, 'k:shelter:foil'],
  [/\b(tents?|tarps?|hammocks?|ground ?sheets?)\b/, 'k:shelter:tarp'],
  [/\b(sleeping bags?|blankets?|quilts?|sleeping (mats?|pads?))\b/, 'k:shelter:blanket'],
  [/\b(ponchos?|rain ?(coats?|jackets?|gear|suits?))\b/, 'k:shelter:poncho'],
  [/\b(bandanas?|shemaghs?|scar(f|ves)|neck gaiters?)\b/, 'k:shelter:neckwrap'],
  [/\bmosquito nets?\b|\bbug nets?\b/, 'k:shelter:net'],
  [/\b(hats?|caps?|beanies?)\b/, 'k:shelter:hat'],
  [/\bfans?\b/, 'k:shelter:fan'],
  [/\b(jackets?|trousers|shirts?|clothes|clothing|base layers?|socks)\b/, 'k:shelter:outfit'],
  [/\b(kni(fe|ves)|multi ?tools?|blades?|machetes?|parangs?|axes?|hatchets?|saws?)\b/, 'k:tools:multitool'],
  [/\btape\b/, 'k:tools:tape'],
  [/\b(paracord|ropes?|cordage|cord)\b/, 'k:tools:cord'],
  [/\b(goggles|safety glasses|eye protection)\b/, 'k:tools:eyewear'],
  [/\bwatch(es)?\b/, 'k:tools:watch'],
  [/\bgloves?\b/, 'k:tools:workgloves'],
  [/\b(wrench(es)?|pliers|spanners?|screwdrivers?|hammers?|crowbars?|pry bars?|tool ?(kits?|box(es)?|sets?)|shovels?|spades?)\b/, 'k:tools:wrench'],
  [/\b(extinguishers?|fire blankets?)\b/, 'k:tools:extinguisher'],
  [/\b(smoke|co|carbon monoxide) (alarms?|detectors?)\b/, 'k:tools:alarm'],
  [/\bjump ?starters?\b|\b(jumper|booster) (cables|leads)\b/, 'k:tools:jumper'],
  [/\b(warning|reflective|hazard) triangles?\b/, 'k:tools:triangle'],
  [/\b(bin|trash|garbage|rubbish|toilet|waste) bags?\b/, 's:toiletbag'],
  [/\b(sanitis?er|hand gel)\b/, 's:sanitiser'],
  [/\bsoap\b/, 's:soap'],
  [/\bwipes\b/, 's:wipes'],
  [/\btoilet (paper|rolls?)\b/, 's:toiletpaper'],
  [/\bdry ?(bags?|sacks?)\b/, 'k:carry:drybag'],
  [/\b(back ?packs?|rucksacks?|bug ?out bags?|go ?bags?|day ?packs?|duffe?ls?|duffles?)\b/, 'k:carry:backpack'],
  [/\b(trolleys?|carts?|wagons?)\b/, 'k:carry:trolley'],
  [/\b(boots?|shoes?|footwear|trainers|sandals)\b/, 'k:carry:shoes'],
  [/\b(pet|dog|cat)\b.*\b(carriers?|leash(es)?|leads?|harness(es)?|crates?)\b/, 'k:carry:petcarrier'],
  [/\b(money belts?|wallets?|organi[sz]ers?|storage box(es)?)\b/, 'k:carry:'],
];
// A heading over a list says what its rows are for, when the row's own words do not.
const BY_CAT = [[/\bwater|hydrat/, 'water'], [/\bcook|kitchen|fuel|stove/, 'cook'], [/\blight/, 'light'], [/\bpower|solar|electr|charg|batter/, 'power'], [/\bcomm|radio|contact|signal/, 'comms'],
  [/\bmedic|first aid|health/, 'aid'], [/\bshelter|sleep|cloth|wear/, 'shelter'], [/\btool|kni(fe|ves)|blade/, 'tools'], [/\bhygiene|sanit|toilet|clean/, 'hygiene'], [/\bbag|carry|pack|luggage/, 'carry']];
// Not gear. A vehicle is a place in the app. Food is logged with its label, so its energy is never made up. Medicine is not listed.
const VEHICLE = /\b(4x4|4wd|suv|cars?|trucks?|pickups?|motorcycles?|motorbikes?|scooters?|vans?|vehicles?|bicycles?)\b/, CAR_PART = /\b(chargers?|kits?|jump|jack|cables?|keys?|mount|fridge|inverter|seat|cover|tyres?|tires?|pump|lock|rack|repair|helmet|tools?|lights?|lamp|compressor|spare)\b/;
const FOOD = /\b(rice|noodles?|pasta|canned|tinned|tuna|sardines?|beans|biscuits?|crackers|oats|flour|sugar|salt|cooking oil|milk|coffee|tea|rations?|mres?|freeze dried|energy bars?|snacks?|cereal|honey|peanut butter|luncheon)\b/;
const MEDICINE = /\b(paracetamol|ibuprofen|antihistamines?|medicines?|medication|antibiotics?|insulin|inhalers?|pills?)\b/;

/**
 * What a row is, from its own words, and failing that from the heading it sits under.
 * Returns a target ({ value, group, label, set }), or { out: reason } for something that is not gear.
 */
export function classify(name, model, cat) {
  const own = words(name), t = `${own} ${words(model)}`.trim(), c = words(cat);
  if (VEHICLE.test(own) && !CAR_PART.test(t)) return { out: 'vehicle' };
  if (/\bvehicle|\bcar\b/.test(c) && VEHICLE.test(t) && !CAR_PART.test(t)) return { out: 'vehicle' };
  let value = '';
  for (const [re, v, not] of RULES) if (re.test(t) && !(not && not.test(t))) { value = v; break; }
  if (!value) {
    if (FOOD.test(t) || /\bfood\b|\bpantry\b/.test(c)) return { out: 'food' };
    if (MEDICINE.test(t)) return { out: 'medicine' };
    value = `k:${(BY_CAT.find(([re]) => re.test(c)) || [0, 'other'])[1]}:`;
  }
  const got = target(value);
  // A holder keeps the job of the thing it holds, but never stands for the thing itself.
  if (HOLDER.test(t) && !/\bkits?\b/.test(own) && got.set.kind !== '' && !['toolparts', 'pouch'].includes(got.set.kind)) return target(`k:${got.group}:`);
  return got;
}

/**
 * The figures a counted thing needs, read from the row's own words: the watt-hours of a power bank, the litres a filter treats,
 * the minutes a can of gas burns. Returns the item fields to set and fig, a few words for the review. Nothing is made up: a figure
 * the row does not give stays empty, apart from the two standard figures the app already uses and names as such.
 */
export function figures(value, text) {
  const t = str(text), out = {};
  const first = re => { const m = t.match(re); return m ? numOf(m[1]) : null; };
  if (value === 's:station' || value === 's:powerbank') {
    const kwh = first(/(\d[\d,]*(?:\.\d+)?)\s*kwh\b/i), wh = kwh !== null ? kwh * 1000 : first(/(\d[\d,]*(?:\.\d+)?)\s*wh\b/i), mah = first(/(\d[\d,]*)\s*mah\b/i);
    if (wh !== null && wh > 0) { out.cap = Math.round(wh); out.basis = 'Watt-hours as given in your list.'; }
    else if (mah !== null && mah > 0) { out.cap = Math.round(mah * 3.7 / 1000); out.basis = `${n0(mah)} mAh × 3.7 V = ${out.cap} Wh stored (estimate; use the Wh printed on the label if there is one).`; }
    if (value === 's:powerbank') out.checkEveryMonths = 3;
    if (out.cap) out.fig = `${n0(out.cap)} Wh`;
  } else if (['k:water:filter', 'k:water:tablets', 'k:water:purifier', 'k:water:uv', 'k:water:ro'].includes(value)) {
    const l = first(/(?:cartridges?|filters?|elements?|treats?|purif\w+|life|lifespan|lasts?|capacity|up to|good for|rated)\D{0,30}?(\d[\d,]{2,})\+?\s*(?:l|litres?|liters?)\b(?!\s*\/|\s*per\b|\s*a\b)/i);
    if (l !== null && l > 0) { out.cap = l; out.basis = 'Litres it treats, as given in your list. That is the maker’s figure.'; out.fig = `treats ${n0(l)} L`; }
  } else if (HOLDS.includes(value)) {
    // The litres one container holds. A range ("1 to 3 L") or a rate ("2 L/min") is not a size, so it is left to be asked.
    const m = t.match(/(\d+(?:\.\d+)?)\s*(ml|l|litres?|liters?)\b(?!\s*\/|\s*per\b)/i), before = m ? t.slice(Math.max(0, m.index - 3), m.index) : '';
    if (m && !/[-–]\s*$|\bto\s*$/.test(before)) { const l = /^ml$/i.test(m[2]) ? numOf(m[1]) / 1000 : numOf(m[1]); if (l > 0 && l <= 1000) { out.holdsL = l; out.fig = `${l} L each`; } }
  } else if (value === 's:sealed') {
    const l = first(/(\d+(?:\.\d+)?)\s*(?:l|litres?|liters?)\b/i), ml = first(/(\d+)\s*ml\b/i), cap = l !== null ? l : ml !== null ? ml / 1000 : null;
    if (cap !== null && cap > 0) { out.cap = cap; out.unitSize = Math.round(cap * 1000); out.unit = 'ml'; out.fig = `${cap} L`; }
  } else if (value === 's:butane') {
    const g = first(/(\d{2,4})\s*g\b/i), h = first(/(\d+(?:\.\d+)?)\s*(?:[-–]\s*\d+(?:\.\d+)?\s*)?(?:h|hrs?|hours?)\b/i), min = first(/(\d{2,3})\s*(?:[-–]\s*\d+\s*)?min/i);
    const size = g !== null && g >= 100 && g <= 500 ? g : 250;
    out.unitSize = size; out.unit = 'g';
    if (h !== null && h > 0 && h < 10) { out.cap = Math.round(h * 60); out.basis = `Burn time as given in your list: ${h} h a can.`; }
    else if (min !== null && min > 0) { out.cap = min; out.basis = `Burn time as given in your list: ${min} minutes a can.`; }
    else { out.cap = Math.round(70 * size / 250); out.basis = size === 250 ? 'The standard figure: 70 minutes for a 250 g can.' : `The standard figure, 70 minutes for a 250 g can, scaled to ${size} g.`; }
    out.fig = `${out.cap} min a can`;
  }
  return out;
}

// Words that say the list itself was not sure.
const UNSURE = /\?|\b(unverified|unsure|not sure|unknown|tbc|tbd|to confirm|to be confirmed|approx|maybe|somewhere)\b/i;

/** How many, from the count column, or from a second one written in words: "4 (2 twin packs)" is 4, "1 + 2 pairs" is 3. n is null when there is no number. */
export function quantity(a, b) {
  for (const v of [a, b]) {
    if (typeof v === 'number') { if (Number.isFinite(v) && v >= 0) return { n: v, sure: true }; continue; }
    const s = str(v);
    if (!s) continue;
    const sum = s.match(/^\d+(?:\.\d+)?(?:\s*\+\s*\d+(?:\.\d+)?)+/);
    if (sum) return { n: sum[0].split('+').reduce((x, y) => x + parseFloat(y), 0), sure: !UNSURE.test(s) };
    const m = s.match(/^[x×]?\s*(\d+(?:\.\d+)?)(?![\d.])/i);
    if (m) return { n: parseFloat(m[1]), sure: !UNSURE.test(s) };
  }
  return { n: null, sure: false };
}

const KIND_WORDS = [
  ['bag', /\b(packs?|bags?|back ?packs?|rucksacks?|bug ?out|grab|day ?packs?)\b/],
  ['vehicle', /\b(cars?|vehicles?|trucks?|boot|trunk|glove ?box|4x4|vans?)\b/],
  ['home', /\b(home|house|flat|apartment|condo|kitchen|bedroom|room|cupboard|cabinet|shelf|shelves|drawer|desk|wardrobe|garage|pantry|closet|office|balcony)\b/],
];
// Words for what is on a person every day, and so in no place of the home.
const CARRY_WORDS = /\b(edc|every ?day carry|on (?:me|my person|person|body)|carried (?:daily|every ?day)|pockets?|worn|key ?(?:chain|ring)s?|on (?:my )?(?:belt|wrist))\b/;
/**
 * Where a row is kept, as one of the household's own places. ctx: { places: [{ name, kind }], home, unsureTo }.
 * Words for everyday carry come back as { carry: true }, kept at home: the app then asks who carries it.
 * A place the list names outright is taken. A word for a kind of place (a pack, the car) is taken when the household has
 * exactly one of that kind. Anything else goes to unsureTo and is marked to confirm.
 */
export function placeFor(text, ctx) {
  const c = ctx || {}, places = c.places || [], to = c.unsureTo || c.home || (places[0] || {}).name || '';
  const t = words(text), flagged = UNSURE.test(str(text));
  if (!t) return { loc: to, sure: false };
  let hit = null;
  for (const p of places) {
    const w = words(p.name);
    if (!w) continue;
    const at = (' ' + t + ' ').indexOf(' ' + w + ' ');
    if (at >= 0 && (!hit || at < hit.at || (at === hit.at && w.length > hit.w.length))) hit = { at, w, name: p.name };
  }
  if (hit) return { loc: hit.name, sure: !flagged };
  if (CARRY_WORDS.test(t)) return { loc: c.home || to, sure: !flagged, carry: true };
  let kind = '', at = Infinity;
  for (const [k, re] of KIND_WORDS) { const m = re.exec(t); if (m && m.index < at) { at = m.index; kind = k; } }
  const of = k => places.filter(p => p.kind === k), list = kind === 'home' ? (c.home ? [{ name: c.home }] : of('home')) : kind === 'bag' && !of('bag').length ? of('gethome') : of(kind);
  if (list.length === 1) return { loc: list[0].name, sure: !flagged };
  return { loc: to, sure: false };
}

/** Text cut to n characters at most: at a comma when one is near, else between words, and never inside a bracket. */
function clip(s, n) {
  if (s.length <= n) return s;
  const cut = s.slice(0, n + 1), comma = Math.max(cut.lastIndexOf(', '), cut.lastIndexOf('; ')), at = comma >= n / 2 ? comma : cut.lastIndexOf(' ');
  let out = at > 0 ? s.slice(0, at) : s.slice(0, n);
  const open = out.lastIndexOf('(');
  if (open > 0 && out.indexOf(')', open) < 0) out = out.slice(0, open);
  return out.replace(/[\s,;(]+$/, '');
}
const sameKind = (it, set) => it.area === set.area && (it.type || '') === (set.type || '') && (set.type === 'stove' || set.area === 'kit' || (set.area === 'power' && set.type === 'light') || set.type === 'treatment' ? (it.kind || '') === (set.kind || '') : true);
const exactOf = it => words([it.brand, it.model].map(str).filter(Boolean).join(' '));
// The same piece, worded another way: one written "Maker Model 2" in the app and "Model 2 (AB-12), with cover" in a list.
// The same size in the same kind is the same piece. Otherwise the maker's name alone is not enough: the model's own words must agree.
const alike = (a, b) => {
  const ca = Number(a.cap) || 0, cb = Number(b.cap) || 0;
  if (ca && cb) return Math.abs(ca - cb) <= 0.02 * Math.max(ca, cb);
  const drop = new Set(words(`${str(a.brand)} ${str(b.brand)}`).split(' '));
  const tok = it => new Set(words(`${str(it.brand)} ${str(it.model)}` || str(it.name)).split(' ').filter(w => w && !drop.has(w)));
  const A = tok(a), B = tok(b), both = [...A].filter(w => B.has(w));
  if (both.some(w => /\d/.test(w) && w.length >= 3)) return true;
  const least = Math.min(A.size, B.size);
  return both.length >= 2 && both.length / least >= 0.6;
};
const callIt = it => clip([str(it.brand), str(it.model)].filter(Boolean).join(' ') || str(it.name), 40);

/**
 * The plan for a table: one entry for each row, with what it would do. Nothing is saved.
 * ctx: { places, home, unsureTo, privacy (leave private numbers out, on unless false), items (what is already logged), today }.
 * Returns { map, entries }. An entry: { i, on, do: 'add' | 'update' | 'out', why, value, group, label, fig, ask: ['qty', 'place', 'litres'],
 * target (the id of the item an update fills in), text, item (the fields of the item) }.
 */
export function plan(table, ctx) {
  const c = ctx || {}, map = table.map || mapCols(table.cols), clean = c.privacy === false ? str : scrub;
  const have = (c.items || []).filter(it => it && !it.deleted).map(it => ({ ...it })), taken = new Set();
  const entries = (table.rows || []).map((row, i) => {
    const g = f => (map[f] ? row[map[f]] : undefined);
    let name = str(g('name')), model = str(g('model'));
    const brand = str(g('brand')), cat = str(g('cat')), details = str(g('specs')) || str(g('notes')), where = str(g('place'));
    if (!name && model) { name = model; model = ''; }
    const e = { i, on: true, do: 'add', why: '', value: '', fig: '', ask: [], target: null, text: [name, model, details].filter(Boolean).join(' · '), src: { name, model, where } };
    if (!name) return { ...e, on: false, do: 'out', why: 'No name', group: 'out', label: '', item: { name: '' } };
    const cls = classify(name, [brand, model].join(' '), cat);
    if (cls.out) {
      const why = { vehicle: 'A vehicle is a place, not gear. Add it under Places.', food: 'Food is added under Supplies, from its label.', medicine: 'Medicine is not listed in the app.' }[cls.out];
      return { ...e, on: false, do: 'out', why, group: 'out', label: '', item: { name: clip(clean(name), 80) } };
    }
    const q = quantity(g('qty'), g('qtyAlt')), p = placeFor(where, c), marks = `${str(g('notes'))} ${str(g('qtyAlt'))}`;
    if (!q.sure || /unverified[^.]*\b(qty|quantity|count)\b/i.test(marks)) e.ask.push('qty');
    // With one place there is nothing to ask: it is there.
    if ((c.places || []).length > 1 && (!p.sure || /unverified[^.]*\b(location|place|where)\b/i.test(marks))) e.ask.push('place');
    const m = clean(model), short = clip(m, 60), rest = m.length > short.length ? m.slice(short.length).replace(/^[\s,;]+/, '') : '';
    e.item = { name: clip(clean(name), 80), brand: clip(clean(brand), 60), model: short, notes: clip([rest, clean(details)].filter(Boolean).join('. '), 600),
      qty: q.n === null ? 1 : q.n, location: p.loc, bestBefore: /^\d{4}-\d{2}-\d{2}$/.test(str(g('best'))) ? str(g('best')) : '' };
    if (q.n === 0) { e.on = false; e.why = 'The list says there are none.'; }
    if (p.carry) e.carry = true;
    return retarget(e, cls.value === 'k:water:filter' && PROVEN(words(e.text)) ? 'k:water:purifier' : cls.value);
  });
  // What is already logged: the same piece is not added twice, and a piece logged without its name is filled in, not doubled.
  for (const e of entries) {
    if (e.do === 'out') continue;
    const set = target(e.value).set, exact = exactOf(e.item), like = have.filter(it => sameKind(it, set));
    if (set.area === 'kit' && !set.kind) {
      if (have.some(it => sameKind(it, set) && (exact ? exactOf(it) === exact : words(it.name) === words(e.item.name) && !exactOf(it)))) { e.on = false; e.why = 'Already logged. Tick to add it again.'; }
      continue;
    }
    if (exact && like.some(it => exactOf(it) === exact)) { e.on = false; e.why = 'Already logged. Tick to add it again.'; continue; }
    const near = like.find(it => exactOf(it) && alike(it, e.item));
    if (near) { e.on = false; e.why = `Looks like the ${callIt(near)} you have logged. Tick to add another.`; continue; }
    const blank = like.filter(it => !exactOf(it) && !taken.has(it.id));
    if (!blank.length) continue;
    const here = blank.filter(it => it.location === e.item.location), one = blank.length === 1 ? blank[0] : !e.ask.includes('place') && here.length === 1 ? here[0] : null;
    if (exact && one) { e.do = 'update'; e.target = one.id; e.why = 'Fills in the one you have logged.'; e.ask = []; taken.add(one.id); one.brand = e.item.brand; one.model = e.item.model; }
    else { const units = Math.round(blank.reduce((n, it) => n + (Number(it.qty) || 0), 0)) || blank.length; e.on = false; e.why = `You have ${units === 1 ? 'one' : n0(units)} of this kind logged. Tick to add another.`; }
  }
  return { map, entries };
}

/** Sets what an entry is, and reads the figures that kind of thing needs from the row's own words. */
export function retarget(e, value) {
  const tg = target(value), f = figures(tg.value, e.text);
  e.value = tg.value; e.group = tg.group; e.label = tg.label; e.fig = f.fig || '';
  for (const k of ['area', 'type', 'kind', 'cap', 'unitSize', 'unit', 'basis', 'checkEveryMonths', 'holdsL']) delete e.item[k];
  Object.assign(e.item, tg.set, { cap: f.cap === undefined ? null : f.cap, basis: f.basis || '' }, f.unitSize ? { unitSize: f.unitSize, unit: f.unit } : {}, f.checkEveryMonths ? { checkEveryMonths: f.checkEveryMonths } : {}, f.holdsL ? { holdsL: f.holdsL } : {});
  // The facts its kind is asked for, where the row's own words state them: what it runs on, its watts, its weight.
  const sp = FX.readText(e.item, e.text);
  if (Object.keys(sp.spec).length) { e.item.spec = sp.spec; e.fig = [e.fig, ...sp.said].filter(Boolean).join(' · '); } else delete e.item.spec;
  e.ask = e.ask.filter(a => a !== 'litres');
  if (HOLDS.includes(tg.value) && !f.holdsL) e.ask.push('litres');
  return e;
}

/** The counts over a review: { add, update, out, ask }, ask being the rows that will be marked to confirm. */
export function tally(entries) {
  const t = { add: 0, update: 0, out: 0, ask: 0 };
  for (const e of entries || []) { if (!e.on || e.do === 'out') t.out++; else { t[e.do]++; if (e.ask.length) t.ask++; } }
  return t;
}

/** The entries in the order they are shown: by what they are for, with what is left out last. Returns [{ id, label, entries }]. */
export function grouped(entries) {
  const of = e => (e.do === 'out' ? 'out' : e.group);
  return GROUPS.concat('out').map(id => ({ id, label: id === 'out' ? 'Not gear' : id === 'other' ? 'Other' : capLabel(id), entries: (entries || []).filter(e => of(e) === id) })).filter(g => g.entries.length);
}
