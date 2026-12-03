// Gear facts: what the app must know about a piece, whatever it is.
// Every piece answers the same four questions: what it is, what it needs, what it gives, and what wears out. A kind of gear only
// decides which facts under each question apply. A fact is a real value with a unit, kept on the piece (item.spec, or the item's
// own field where one already exists) and shown on it. Nothing the app reasons with is kept in a piece's notes.
//
// A need and a source that use the same word fit each other. Those words are the plugs: the cells a device takes, the port it
// charges by, the fuel it burns. With them the app can match things: the spare cells held against the devices that take them.
//
// Pure, like gear.js: no DOM and no storage, so it can be tested in Node. A lookup (intel.js) writes its findings under the same
// keys, so a looked-up figure and a typed one are the same fact.

const num = v => { if (v === null || v === undefined || v === '') return null; const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/,/g, '')); return Number.isFinite(n) ? n : null; };
const str = v => String(v === null || v === undefined ? '' : v).trim();

/** Cells a device may take, or that are held as spares. */
export const CELLS = [['aa', 'AA'], ['aaa', 'AAA'], ['c', 'C'], ['d', 'D'], ['9v', '9 V'], ['cr123', 'CR123A'], ['coin', 'Coin cell'], ['18650', '18650'], ['21700', '21700']];
/** What a device runs on: one of the cells, or something that is not a cell that can be swapped. */
export const POWERED = [...CELLS, ['pack', 'Its own battery pack'], ['builtin', 'A built-in battery'], ['mains', 'The mains only'], ['none', 'Nothing: no power']];
/** Ports and plugs. */
export const PORTS = [['usbc', 'USB-C'], ['usba', 'USB-A'], ['micro', 'Micro-USB'], ['lightning', 'Lightning'], ['wall', 'Wall socket'], ['car', 'Car socket'], ['barrel', 'DC barrel'], ['xt60', 'XT60'], ['mc4', 'MC4'], ['anderson', 'Anderson']];
/** Fuels a stove may burn. */
export const FUELS = [['cassette', 'Butane cassette'], ['canister', 'Screw-on canister'], ['spirit', 'Alcohol'], ['solid', 'Solid tablets'], ['wood', 'Wood or charcoal'], ['petrol', 'Petrol'], ['diesel', 'Diesel']];
const isCell = id => CELLS.some(c => c[0] === id);
const nameOf = (list, id) => (list.find(x => x[0] === id) || ['', ''])[1];

/**
 * Each fact: label, q (which of the four questions it answers: is | needs | gives | wears), type (num | pick | multi | flag),
 * unit, opts (for a pick), whole (a count), field (the item's own field it lives in, where one exists already).
 */
export const FACTS = {
  cell: { label: 'Runs on', q: 'needs', type: 'pick', opts: POWERED },
  cell_n: { label: 'Cells it takes', q: 'needs', type: 'num', unit: '', whole: true },
  plug: { label: 'Charges by', q: 'needs', type: 'pick', opts: PORTS },
  draw_w: { label: 'Draws', q: 'needs', type: 'num', unit: 'W' },
  ctype: { label: 'Cell type', q: 'is', type: 'pick', opts: CELLS },
  recharge: { label: 'Rechargeable', q: 'is', type: 'flag' },
  charges: { label: 'Cells it charges', q: 'gives', type: 'multi', opts: CELLS },
  watts: { label: 'Watts', q: 'gives', type: 'num', unit: 'W' },
  plug_out: { label: 'Plug out', q: 'gives', type: 'pick', opts: PORTS },
  end_a: { label: 'One end', q: 'is', type: 'pick', opts: PORTS },
  end_b: { label: 'Other end', q: 'is', type: 'pick', opts: PORTS },
  holds: { label: 'Litres each', q: 'gives', type: 'num', unit: 'L', field: 'holdsL' },
  vol: { label: 'Litres', q: 'gives', type: 'num', unit: 'L' },
  wide_cm: { label: 'Width', q: 'is', type: 'num', unit: 'cm' },
  pot_cm: { label: 'Widest pot it takes', q: 'gives', type: 'num', unit: 'cm' },
  burn: { label: 'Gas it burns', q: 'needs', type: 'num', unit: 'g an hour' },
  burn_h: { label: 'Burns for', q: 'gives', type: 'num', unit: 'h each' },
  lumens: { label: 'Light', q: 'gives', type: 'num', unit: 'lm' },
  low_h: { label: 'Runs on low', q: 'gives', type: 'num', unit: 'h' },
  fan_h: { label: 'Runs', q: 'gives', type: 'num', unit: 'h' },
  people: { label: 'Sized for', q: 'gives', type: 'num', unit: 'people', whole: true },
  blade_cm: { label: 'Blade', q: 'is', type: 'num', unit: 'cm' },
  kg: { label: 'Powder', q: 'gives', type: 'num', unit: 'kg' },
  load: { label: 'Carries', q: 'gives', type: 'num', unit: 'kg' },
  g: { label: 'Weight', q: 'is', type: 'num', unit: 'g' },
};

// The facts a rule of the app uses today: the cells a device takes and the spares held (cellsMatch), and the litres a container
// holds (the water rules). Only these are asked for; every other fact of a kind is offered, and never nagged about.
const RULED = new Set(['cell', 'cell_n', 'ctype', 'recharge', 'charges', 'holds']);
// The facts of each kind of gear. Weight is offered for every piece.
const KIT = {
  jerry: ['holds'], bucket: ['holds'], bottle: ['holds'], pot: ['vol', 'wide_cm'], kettle: ['vol'], flask: ['vol'], candles: ['burn_h'],
  batteries: ['ctype', 'recharge'], cellcharger: ['charges', 'plug'], solar: ['watts', 'plug_out'], carcharger: ['watts', 'plug_out'], charger: ['watts', 'plug_out'], cables: ['end_a', 'end_b', 'watts'], jumper: ['plug'],
  radio: ['cell', 'cell_n'], walkie: ['cell', 'cell_n'], satmsg: ['cell', 'cell_n'], satnet: ['draw_w', 'plug'], phone: ['plug'], library: ['draw_w'],
  thermometer: ['cell', 'cell_n'], firstaid: ['people'], tarp: ['people'], net: ['people'], fan: ['cell', 'cell_n', 'fan_h'],
  multitool: ['blade_cm'], extinguisher: ['kg'], alarm: ['cell', 'cell_n'], watch: ['cell', 'cell_n'], washtap: ['vol'], backpack: ['vol', 'load'], drybag: ['vol'], trolley: ['load'],
};
const LIGHT = ['cell', 'cell_n', 'lumens', 'low_h'];

/** The item's own value of a fact: a number, an id, a list of ids, true, or null when it is not known. */
export function valueOf(it, key) {
  const F = FACTS[key];
  if (!F || !it) return null;
  const raw = F.field ? it[F.field] : (it.spec || {})[key];
  if (F.type === 'num') { const n = num(raw); return n !== null && n >= 0 ? n : null; }
  if (F.type === 'flag') return raw === true ? true : raw === false ? false : null;
  if (F.type === 'multi') { const a = [].concat(raw || []).filter(x => F.opts.some(o => o[0] === x)); return a.length ? a : null; }
  return F.opts.some(o => o[0] === raw) ? raw : null;
}
export const filled = (it, key) => valueOf(it, key) !== null;

/**
 * The facts of a piece: { main (the ones a rule uses today, which are asked for), more (the rest, which are offered) }. A device on
 * a built-in battery or its own pack is offered how it charges, not how many cells it takes; one on the mains, or on nothing, neither.
 */
export function fieldsOf(it) {
  if (!it) return { main: [], more: [] };
  let all = it.area === 'kit' ? KIT[it.kind] || [] : it.area === 'power' && it.type === 'light' ? LIGHT : it.area === 'power' && (it.type === 'powerbank' || it.type === 'station') ? ['plug']
    : it.area === 'fuel' && it.type === 'stove' ? ['pot_cm', 'burn'] : null;
  if (all === null) return { main: [], more: [] };
  if (all.includes('cell')) { const c = valueOf(it, 'cell'); if (c === 'builtin' || c === 'pack') all = all.map(k => (k === 'cell_n' ? 'plug' : k)); else if (c === 'mains' || c === 'none') all = all.filter(k => k !== 'cell_n'); }
  return { main: all.filter(k => RULED.has(k)), more: all.filter(k => !RULED.has(k)).concat('g') };
}
/** The facts a rule uses that the piece has not been given yet. A tick is never missing: unticked is an answer. */
export const missing = it => fieldsOf(it).main.filter(k => FACTS[k].type !== 'flag' && !filled(it, k));

/**
 * What changes on the item when a fact is set. raw: what was typed or picked; '' or null clears it.
 * Returns the fields to merge into the item: { spec } or the item's own field. An answer the fact cannot hold changes nothing.
 */
export function patchFor(it, key, raw) {
  const F = FACTS[key];
  if (!F) return {};
  let v = null;
  if (F.type === 'num') { const n = num(raw); v = n !== null && n >= 0 ? (F.whole ? Math.round(n) : Math.round(n * 1000) / 1000) : null; if (F.field === 'holdsL' && v === 0) v = null; }
  else if (F.type === 'flag') v = raw === true || raw === 'true' || raw === 'on' ? true : null;
  else if (F.type === 'multi') { const a = [].concat(raw || []).filter(x => F.opts.some(o => o[0] === x)); v = a.length ? [...new Set(a)] : null; }
  else v = F.opts.some(o => o[0] === raw) ? raw : null;
  if (F.field) return { [F.field]: v };
  const spec = { ...((it && it.spec) || {}) };
  if (v === null) delete spec[key]; else spec[key] = v;
  return { spec };
}

const q1 = v => (Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : String(Math.round(v * 10) / 10));
/** One fact in words: "3 × AAA", "Charges by USB-C", "10 L each". '' when it is not known. */
export function say(it, key) {
  const F = FACTS[key], v = valueOf(it, key);
  if (!F || v === null) return '';
  if (key === 'cell') { const n = valueOf(it, 'cell_n'); return isCell(v) ? (n ? `${n} × ${nameOf(CELLS, v)}` : `takes ${nameOf(CELLS, v)}`) : v === 'builtin' ? 'built-in battery' : v === 'pack' ? 'its own pack' : v === 'mains' ? 'mains only' : ''; }
  if (key === 'cell_n') return '';      // said with the cell
  if (key === 'ctype') return nameOf(CELLS, v);
  if (key === 'recharge') return v ? 'rechargeable' : '';
  if (key === 'charges') return 'charges ' + v.map(x => nameOf(CELLS, x)).join(', ');
  if (key === 'plug') return 'charges by ' + nameOf(PORTS, v);
  if (key === 'plug_out') return nameOf(PORTS, v) + ' out';
  if (key === 'end_a') { const b = valueOf(it, 'end_b'); return b ? `${nameOf(PORTS, v)} to ${nameOf(PORTS, b)}` : nameOf(PORTS, v); }
  if (key === 'end_b') return valueOf(it, 'end_a') ? '' : nameOf(PORTS, v);
  if (key === 'holds') return `${q1(v)} L each`;
  if (key === 'people') return `for ${v} ${v === 1 ? 'person' : 'people'}`;
  if (key === 'g') return v >= 1000 ? `${q1(v / 1000)} kg` : `${q1(v)} g`;
  if (key === 'draw_w') return `draws ${q1(v)} W`;
  if (key === 'pot_cm') return `pots to ${q1(v)} cm`;
  if (key === 'burn') return `${q1(v)} g of gas an hour`;
  if (key === 'low_h') return `${q1(v)} h on low`;
  if (key === 'burn_h') return `${q1(v)} h each`;
  if (key === 'wide_cm') return `${q1(v)} cm wide`;
  if (key === 'blade_cm') return `${q1(v)} cm blade`;
  if (key === 'load') return `carries ${q1(v)} kg`;
  return `${q1(v)} ${F.unit}`.trim();
}
/** A piece's facts on one line, the ones a rule uses first. */
export function line(it, max = 3) {
  const f = fieldsOf(it);
  return [...f.main, ...f.more].map(k => say(it, k)).filter(Boolean).slice(0, max).join(' · ');
}

/**
 * Facts read from a piece's own words (an imported row, a typed name): only what the words state plainly, and only the facts its
 * kind is asked for. Returns { spec, holdsL?, said: [what was read, in words] }.
 */
export function readText(it, text) {
  const t = str(text).toLowerCase().replace(/[×✕]/g, 'x'), f = fieldsOf(it), keys = [...f.main, ...f.more, 'cell_n', 'plug'], out = { spec: {}, said: [] };
  const has = k => keys.includes(k), CELL_RE = '(aaa|aa|18650|21700|cr123a?|cr2032|cr2025|9 ?v)\\b', idOf = w => (w.startsWith('cr2') ? 'coin' : w.startsWith('cr123') ? 'cr123' : w.replace(' ', ''));
  if (has('cell') || has('ctype')) {
    const many = t.match(new RegExp('\\b(\\d{1,2})\\s*(?:x\\s*)?' + CELL_RE)), one = t.match(new RegExp('\\b' + CELL_RE)), w = many ? many[2] : one ? one[1] : '';
    if (w) {
      if (has('ctype')) out.spec.ctype = idOf(w);
      else { out.spec.cell = idOf(w); if (many && Number(many[1]) > 0 && Number(many[1]) <= 12) out.spec.cell_n = Number(many[1]); }
    } else if (has('cell') && /\b(built-in|internal|integrated)\b[^.;]{0,24}\b(battery|li-?ion|lithium)\b|\b\d[\d,]*\s*mah\b/.test(t)) out.spec.cell = 'builtin';
    if (has('recharge') && /\brechargeable\b|\bnimh\b/.test(t)) out.spec.recharge = true;
  }
  if ((has('plug') && (out.spec.cell === 'builtin' || f.main.includes('plug'))) && /\busb-?c\b/.test(t)) out.spec.plug = 'usbc';
  if (has('watts')) { const m = t.match(/(\d{1,4})\s*w\b(?!h)/); if (m && Number(m[1]) > 0) out.spec.watts = Number(m[1]); }
  if (has('vol')) { const m = t.match(/(\d+(?:\.\d+)?)\s*(?:l|litres?|liters?)\b(?!\s*\/|\s*per\b)/); if (m && Number(m[1]) > 0 && Number(m[1]) <= 200) out.spec.vol = Number(m[1]); }
  // A weight stands on its own in a list of figures ("; 490 g;"), or is called one. "169 g of gas an hour" and "holds 10 kg" are not weights.
  if (has('g')) { const m = t.match(/(?:^|[;,(]\s*|\bweighs?\s+|\bweight:?\s+)(\d[\d,]*(?:\.\d+)?)\s*(kg|g)\b(?!\s*(?:of|per|\/|an?\b|each|load|max))/), v = m ? num(m[1]) * (m[2] === 'kg' ? 1000 : 1) : null; if (v !== null && v > 0 && v < 100000) out.spec.g = Math.round(v); }
  const probe = { ...it, spec: { ...(it.spec || {}), ...out.spec } };
  out.said = Object.keys(out.spec).map(k => say(probe, k)).filter(Boolean);
  return out;
}

/**
 * The spare cells held, against the devices that take them. items: the live gear. Returns
 * { rows: [{ id, label, devices (pieces that take it), need (cells for one full set in every device; null when a device has not said
 *   how many), open (devices that have not said how many), have (spare cells held), sets (have ÷ need), refill (a charger held takes
 *   this cell, and some of the spares are rechargeable), state: 'none' | 'short' | 'ok' | 'spare' (cells no device takes) }],
 *   unsaid (pieces that run on something, and have not said what), loose (spare cells with no type) }.
 * A row is listed where a device takes the cell or a spare is held: the shortest first.
 */
export function cellsMatch(items) {
  const live = (items || []).filter(it => it && !it.deleted && (num(it.qty) || 0) > 0);
  const spares = live.filter(it => it.area === 'kit' && it.kind === 'batteries'), chargers = live.filter(it => it.area === 'kit' && it.kind === 'cellcharger');
  const devices = live.filter(it => !spares.includes(it) && fieldsOf({ ...it, spec: {} }).main.includes('cell'));
  const rows = [];
  for (const [id, label] of CELLS) {
    const dev = devices.filter(it => valueOf(it, 'cell') === id), sp = spares.filter(it => valueOf(it, 'ctype') === id);
    if (!dev.length && !sp.length) continue;
    const open = dev.filter(it => !valueOf(it, 'cell_n')).length, need = dev.reduce((x, it) => x + (valueOf(it, 'cell_n') || 0) * (num(it.qty) || 0), 0);
    const have = sp.reduce((x, it) => x + (num(it.qty) || 0), 0), sets = need > 0 ? have / need : null;
    const refill = sp.some(it => valueOf(it, 'recharge')) && chargers.some(c => (valueOf(c, 'charges') || []).includes(id));
    rows.push({ id, label, devices: dev.length, need: open ? null : need, open, have, sets: open ? null : sets, refill,
      state: !dev.length ? 'spare' : !have ? 'none' : !open && have < need ? 'short' : 'ok' });
  }
  const rank = { none: 0, short: 1, ok: 2, spare: 3 };
  rows.sort((a, b) => rank[a.state] - rank[b.state] || (a.sets ?? 99) - (b.sets ?? 99));
  return { rows, unsaid: devices.filter(it => !filled(it, 'cell')).length, loose: spares.filter(it => !filled(it, 'ctype')).length };
}
