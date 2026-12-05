// Prep: the app shell, views and dialogs. Data lives in IndexedDB on this device (see db.js).

import * as C from './calc.js';
import { AREAS, ACTIVE, HEALTH_AREAS, UI_AREAS, uiArea, areaOf, typeLabel, TEMPLATES, STARTERS, FOOD_NOTE, MODELS, DEFAULT_SETTINGS, DEFAULT_SCENARIOS, SOURCES, RELAY_URL, FEEDBACK_URL } from './defaults.js';
import * as DB from './db.js';
import { readLabel, testKey, askJson, askSearch, extractJson, setBrain } from './reader.js';
import * as GI from './intel.js';
import * as BR from './brain.js';
import * as ADV from './advisor.js';
import * as SY from './sync.js';
import * as SIT from './situation.js';
import * as TD from './todo.js';
import * as WT from './water.js';
import * as LV from './live.js';
import * as JN from './journey.js';
import * as LVL from './levels.js';
import * as GEAR from './gear.js';
import * as NEED from './needs.js';
import * as DEV from './devices.js';
import * as WATCH from './watch.js';
import { localeOf, packDates } from './region.js';
import * as HOLD from './hold.js';
import * as CC from './monitor.js';
import * as WAYS from './ways.js';
import * as PROOF from './proof.js';
import * as LO from './loadout.js';
import * as FIG from './figure.js';
import { GLYPH } from './glyphs.js';
import * as IN from './intake.js';
import * as PO from './payoff.js';
import * as WL from './waterladder.js';
import * as OW from './overwatch.js';
import * as CP from './compass.js';
import * as GR from './grade.js';
import * as FX from './facts.js';
import * as PK from './picks.js';
import * as H from './health.js';
import * as KT from './kits.js';
import * as T3 from './three.js';
import * as CM from './comms.js';
import * as KS from './keystore.js';
import * as SH from './shelter.js';
import * as LD from './loads.js';
import * as VA from './vault.js';
import * as FB from './feedback.js';
import * as LVG from './leaving.js';
import * as PT from './pets.js';

const APP_VERSION = '1.96.5';
const MAX_PHOTOS = 3;
/** The kinds of item the label reader may choose between, area by area. */
const READ_TYPES = Object.fromEntries(AREAS.filter(a => a.types && ACTIVE.includes(a.id)).map(a => [a.id, a.types.filter(t => !t.old)]));

// ---------- small helpers ----------
const $ = (sel, root = document) => root.querySelector(sel);
// Dates and numbers are written the way the phone's own region writes them, in English: no country is assumed (region.js).
const LANG = (typeof navigator !== 'undefined' && navigator.language) || 'en';
const LOC = localeOf(LANG);
// How dates on packs are usually written where the household is: its own setting, else what the phone's clock and language say.
const DATE_ORDERS = [['day/month/year', 'Day, month, year'], ['month/day/year', 'Month, day, year'], ['year/month/day', 'Year, month, day']];
let PACK = null;
const phoneDates = () => (PACK || (PACK = packDates(LANG))).order;
/** The country the phone's clock is set to, as two letters: 'MY'. '' when the phone cannot say. Nothing is sent anywhere to learn it. */
const phoneRegion = () => (PACK || (PACK = packDates(LANG))).region || '';
const packOrder = () => (S.settings && S.settings.packDates) || phoneDates();
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const val = v => (v === null || v === undefined ? '' : v);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12));
const nowISO = () => new Date().toISOString();
const n0 = v => Math.round(v).toLocaleString(LOC);
const n1 = v => (Math.round(Number(v) * 10) / 10).toLocaleString(LOC, { maximumFractionDigits: 1 });
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fdate = s => { if (!s) return 'No date'; const [y, m, d] = s.split('-'); return `${Number(d)} ${MON[Number(m) - 1]} ${y}`; };
const fmtDays = d => (!Number.isFinite(d) ? 'n/a' : d >= 100 ? n0(d) : n1(d));
const dayWords = d => (d < 0 ? `${-d} day${d === -1 ? '' : 's'} past` : `${d} day${d === 1 ? '' : 's'} left`);
const plural = (n, word) => `${n} ${Number(n) === 1 ? word : word === 'person' ? 'people' : word + 's'}`;
const round3 = n => Math.round(n * 1000) / 1000;

function amount(v, unit) {
  switch (unit) {
    case 'L': return n1(v) + ' L';
    case 'kcal': return n0(v) + ' kcal';
    case 'g': return n0(v) + ' g';
    case 'min': return n0(v) + ' min';
    case 'Wh': return n0(v) + ' Wh';
    case 'doses': return n0(v) + ' doses';
    default: return n1(v) + ' ' + unit;
  }
}

// ---------- state ----------
const S = {
  items: [], events: [], settings: { ...DEFAULT_SETTINGS }, scenarios: DEFAULT_SCENARIOS.map(x => ({ ...x })), live: null,
  view: 'ready', f: { q: '', area: '', loc: '', st: '', sort: 'due', act: '' },
  wp: { posture: '' },      // the Water page: the yardstick its day and its days are shown at
  op: { i: null, thing: '', flash: '', view: 'armoury', full: null },      // the Operator page: which adult is shown, the slot whose sheet is open, the slot a piece has just gone into, and which view of the loadout is up: 'armoury' or 'field'
  sync: { code: '', since: 0, pushed: new Set(), status: '', error: '', lastAt: '', settingsAt: '', scenariosAt: '', liveAt: '', show: false },
  apiKey: '', keyPlain: false, keyBox: null, deviceId: '', lastBackupAt: '', persisted: null, installEvt: null, swReg: null, updateReady: false, updateRequested: false, error: '',
};
const main = $('#main'), dlg = $('#dlg'), askDlg = $('#ask');
// The panel the pillars open in. A copy of the page from before 1.52 does not have it, so the app makes it when it is missing.
const pilBox = $('#pil') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'pil', className: 'pil', hidden: true }));
// What is shown: the areas the scenarios judge, and the health supplies, which only the Health rules read.
const SHOWN = ACTIVE.concat(HEALTH_AREAS);
const live = () => S.items.filter(i => !i.deleted && SHOWN.includes(i.area));
// Items logged under areas the app no longer shows (medical, hygiene). Kept until the owner decides.
const orphans = () => S.items.filter(i => !i.deleted && !SHOWN.includes(i.area));
const today = () => C.todayStr();
/** Saved settings over the defaults. The areas judged are always the app's own: an older version's list may name areas that are now switched off. */
const withDefaults = saved => ({ ...DEFAULT_SETTINGS, ...(saved || {}), ...(saved && Array.isArray(saved.locations) && saved.locations.some(l => l !== 'Home') && !saved.placesMade ? { placesMade: { bags: true, car: true } } : {})      /* a household that already lists places is never given more */, areas: ACTIVE.slice() });

async function load() {
  await DB.openDB();
  const [items, events, settings, scenarios, apiKey, deviceId, lastBackupAt] = await Promise.all([
    DB.all('items'), DB.all('events'), DB.get('meta', 'settings'), DB.get('meta', 'scenarios'),
    DB.get('meta', 'apiKey'), DB.get('meta', 'deviceId'), DB.get('meta', 'lastBackupAt')]);
  const keyBox = await DB.get('meta', 'apiKeyEnc');
  S.items = items;
  S.events = events.sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  S.settings = withDefaults(settings);
  S.now = (await DB.get('meta', 'now')) || null;      // where this phone is and the forecast there: kept on this phone only, never synced
  S.sky = (await DB.get('meta', 'sky')) || null;      // the world's recent earthquakes and the solar forecast: public lists, kept on this phone only
  S.scenarios = Array.isArray(scenarios) && scenarios.length ? scenarios : DEFAULT_SCENARIOS.map(x => ({ ...x }));
  // The key of the online AI. A key saved by an older version is still on the phone unencrypted, and keeps working: the settings say so.
  // Otherwise it is held for this session only, or stored locked with a passphrase and opened once a session (js/keystore.js).
  S.keyPlain = !!apiKey; S.keyBox = KS.isBox(keyBox) ? keyBox : null;
  S.apiKey = KS.keyOf({ plain: apiKey || '', ses: sesKey() });
  S.lastBackupAt = lastBackupAt || '';
  S.me = C.num(await DB.get('meta', 'me'));      // which of the household's operators this phone belongs to: kept on this phone only, never synced
  S.deviceId = deviceId || uid();
  if (!deviceId) await DB.put('meta', S.deviceId, 'deviceId');
  const [code, since, pushed, lastAt, settingsAt, scenariosAt, liveAt, liveRec] = await Promise.all(['syncCode', 'syncSince', 'syncPushed', 'syncLastAt', 'settingsAt', 'scenariosAt', 'liveAt', 'live'].map(k => DB.get('meta', k)));
  Object.assign(S.sync, { code: code || '', since: Number(since) || 0, pushed: new Set(Array.isArray(pushed) ? pushed : []), lastAt: lastAt || '', settingsAt: settingsAt || '', scenariosAt: scenariosAt || '', liveAt: liveAt || '' });
  S.live = liveRec && liveRec.id && liveRec.state ? liveRec : null;
}

function toast(text) {
  const el = $('#toast');
  el.textContent = text;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { el.textContent = ''; }, 3500);
}

function ask(message, okLabel, danger) {
  return new Promise(resolve => {
    askDlg.innerHTML = `<div class="dlg"><p class="askmsg">${esc(message)}</p><div class="actions">
      <button class="btn" data-v="0">Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-v="1">${esc(okLabel)}</button></div></div>`;
    askDlg.onclick = e => { const b = e.target.closest('[data-v]'); if (b) { askDlg.close(); resolve(b.dataset.v === '1'); } };
    askDlg.oncancel = () => resolve(false);
    askDlg.showModal();
  });
}

/**
 * Asks for a passphrase and tries it. attempt(pass) resolves to a value, or throws an error whose userMessage is shown so the
 * person can try again. Resolves to that value, or to undefined when cancelled. The passphrase is never kept.
 */
function askPass(message, okLabel, attempt) {
  return new Promise(resolve => {
    askDlg.innerHTML = `<form class="dlg" id="ap-form"><p class="askmsg">${esc(message)}</p><label class="f">Passphrase<input id="ap-pass" type="password" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      <div id="ap-err"></div><div class="actions"><button class="btn" type="button" data-v="0">Cancel</button><button class="btn primary" type="submit">${esc(okLabel)}</button></div></form>`;
    const done = v => { askDlg.onclick = null; askDlg.oncancel = null; askDlg.close(); resolve(v); };
    let busy = false;
    askDlg.onclick = e => { if (e.target.closest('[data-v="0"]') && !busy) done(undefined); };
    askDlg.oncancel = () => resolve(undefined);
    askDlg.querySelector('#ap-form').onsubmit = async e => {
      e.preventDefault(); if (busy) return; busy = true;
      const inp = askDlg.querySelector('#ap-pass'), err = askDlg.querySelector('#ap-err');
      try { const v = await attempt(inp.value); done(v); }
      catch (x) { busy = false; err.innerHTML = `<div class="banner bad"><span>${esc(x && x.userMessage ? x.userMessage : 'That did not work.')}</span></div>`; inp.value = ''; inp.focus(); }
    };
    askDlg.showModal(); askDlg.querySelector('#ap-pass').focus();
  });
}

/** Offers a few choices. Resolves to the value picked, or null when cancelled. options: [[value, label], …] */
function choose(message, options, card) {
  return new Promise(resolve => {
    askDlg.innerHTML = `<div class="dlg">${card ? `<div class="askmsg">${card}</div>` : `<p class="askmsg">${esc(message)}</p>`}<div class="choices">${options.map(o => `<button class="btn" data-v="${esc(o[0])}">${esc(o[1])}</button>`).join('')}</div>
      <div class="actions"><button class="btn" data-v="">Cancel</button></div></div>`;
    askDlg.onclick = e => { const b = e.target.closest('[data-v]'); if (b) { askDlg.close(); resolve(b.dataset.v || null); } };
    askDlg.oncancel = () => resolve(null);
    askDlg.showModal();
  });
}

/** Runs a save and tells the person plainly if it failed. */
async function guard(fn) {
  try { await fn(); return true; } catch (e) {
    console.error(e);
    toast(e && e.name === 'QuotaExceededError' ? 'The phone is out of storage space. Free some space and try again.' : 'That did not save. Try again.');
    return false;
  }
}

/** Saves an item together with its log entry, in one step: both are written, or neither. */
async function commit(item, type, delta) {
  PAY.dirty = true;      // something the household did: what it bought is shown once the screen is at rest
  item.updatedAt = nowISO();
  const ev = { id: uid(), itemId: item.id, item: item.name, type, delta: round3(delta || 0), qtyAfter: item.qty, at: item.updatedAt, device: S.deviceId };
  await DB.putAll([['items', item], ['events', ev]]);
  const i = S.items.findIndex(x => x.id === item.id);
  if (i >= 0) S.items[i] = item; else S.items.push(item);
  S.events.unshift(ev);
  scheduleSync();
}

/**
 * Keeps the figures fitted to the household in step with who is in it (js/needs.js). A fitted figure is written into the setting
 * every calculation already reads, so the whole app and older versions on other devices use it. A figure the household has
 * since changed by hand is left alone, unless force is set (saving the Fit to you sheet). Settings fitted by a newer version
 * are not refitted here.
 */
function applyFit(force) {
  const s = S.settings, was = (s.fit && s.fit.figs) || {};
  if (s.fit && C.num(s.fit.v) > NEED.FIT_V) return;
  const figs = NEED.fit(s).figs, same = (a, b) => (a ?? null) === (b ?? null);
  for (const k of NEED.KEYS) {
    if (figs[k] !== undefined) { if (force || same(s[k], was[k]) || (was[k] === undefined && same(s[k], DEFAULT_SETTINGS[k]))) s[k] = figs[k]; }
    else if (was[k] !== undefined && same(s[k], was[k])) s[k] = DEFAULT_SETTINGS[k];      // no longer fitted: back to the standard figure
  }
  s.fit = Object.keys(figs).length ? { v: NEED.FIT_V, figs } : null;
}
/**
 * While the household lists the devices it would run in a cut, they are what its power days are worked out with. The single
 * figure older versions read (useWh) is kept equal to their total at the household's posture, so every device agrees.
 */
function applyUse() {
  const s = S.settings;
  if (Array.isArray(s.devices) && s.devices.length) { s.useWh = Math.round(C.powerFor(s, false)); s.useFrom = 'devices'; }
  else if (s.useFrom === 'devices') { s.useWh = null; s.useFrom = null; }
}
async function saveSettings() { PAY.dirty = true; applyFit(); applyUse(); await DB.put('meta', S.settings, 'settings'); await stampMeta('settings'); }
async function saveScenarios() { await DB.put('meta', S.scenarios, 'scenarios'); await stampMeta('scenarios'); }
async function saveLive() { await DB.put('meta', S.live, 'live'); await stampMeta('live'); }
// Settings and scenarios carry the time they last changed, so the newest version wins when devices sync.
async function stampMeta(k) { S.sync[k + 'At'] = nowISO(); await DB.put('meta', S.sync[k + 'At'], k + 'At'); scheduleSync(); }

// ---------- sync between devices ----------
const SYNC = { keys: null, url: '', busy: false, run: Promise.resolve(false), timer: null };
function scheduleSync(ms = 1500) {
  if (!S.sync.code) return;
  clearTimeout(SYNC.timer);
  SYNC.timer = setTimeout(() => { syncNow(); }, ms);
}
function syncText() {
  const y = S.sync;
  if (!y.code) return 'Off';
  if (y.status === 'syncing') return 'Syncing…';
  if (y.status === 'offline') return 'Offline. Will sync when connected.';
  if (y.status === 'error') return y.error || 'Sync failed.';
  if (!y.lastAt) return 'On';
  const d = new Date(y.lastAt);
  return 'Synced ' + d.toLocaleString(LOC, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
}
function paintSync() { const e = $('#sync-state'); if (e) { e.textContent = syncText(); e.className = 'note' + (S.sync.status === 'error' ? ' d-expired' : ''); } }
function localRecords() {
  const out = [], done = S.sync.pushed;
  for (const e of S.events) if (!done.has(e.id)) out.push({ id: e.id, rec: { t: 'event', v: e } });
  for (const it of S.items) { const id = it.id + ':' + (it.updatedAt || ''); if (!done.has(id)) out.push({ id, rec: { t: 'item', v: it } }); }
  for (const k of ['settings', 'scenarios', 'live']) {
    const at = S.sync[k + 'At'];
    if (at && S[k] && !done.has(k + ':' + at)) out.push({ id: k + ':' + at, rec: { t: 'meta', k, at, v: S[k] } });
  }
  return out;
}
async function applyIncoming(incoming) {
  const y = S.sync;
  const m = SY.merge({ items: S.items, events: S.events, meta: { settings: { at: y.settingsAt }, scenarios: { at: y.scenariosAt }, live: { at: y.liveAt } } }, incoming);
  await DB.putAll(m.events.map(e => ['events', e]).concat(m.items.map(i => ['items', i])));
  for (const it of m.items) { const i = S.items.findIndex(x => x.id === it.id); if (i >= 0) S.items[i] = it; else S.items.push(it); }
  if (m.events.length) S.events = S.events.concat(m.events).sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
  if (m.meta.settings && m.meta.settings.v && typeof m.meta.settings.v === 'object') {
    S.settings = withDefaults(m.meta.settings.v); y.settingsAt = m.meta.settings.at;
    await DB.put('meta', S.settings, 'settings'); await DB.put('meta', y.settingsAt, 'settingsAt');
  }
  if (m.meta.scenarios && Array.isArray(m.meta.scenarios.v)) {
    S.scenarios = m.meta.scenarios.v.filter(x => x && typeof x.id === 'string' && typeof x.name === 'string'); y.scenariosAt = m.meta.scenarios.at;
    await DB.put('meta', S.scenarios, 'scenarios'); await DB.put('meta', y.scenariosAt, 'scenariosAt');
  }
  if (m.meta.live && m.meta.live.v && m.meta.live.v.id && m.meta.live.v.state) {
    // The live record is merged part by part, so a tick on this device and a switch on another both survive.
    const merged = LV.merge(S.live, m.meta.live.v);
    S.live = merged;
    await DB.put('meta', S.live, 'live');
    if (LV.same(merged, m.meta.live.v)) { y.liveAt = m.meta.live.at; await DB.put('meta', y.liveAt, 'liveAt'); }
    else await stampMeta('live');                         // this device knew something the other did not: send the merged record back
  }
  return m.items.length + m.events.length + Object.keys(m.meta).length;
}
function syncNow(opts = {}) {
  if (!S.sync.code) return Promise.resolve(false);
  // One exchange at a time. A caller that arrives mid-exchange waits for it, then a fresh one picks up what it missed.
  if (SYNC.busy) return SYNC.run.then(() => syncNow(opts));
  SYNC.run = syncOnce(opts);
  return SYNC.run;
}
async function syncOnce(opts) {
  const y = S.sync;
  if (!navigator.onLine) { y.status = 'offline'; paintSync(); return false; }
  SYNC.busy = true; y.status = 'syncing'; paintSync();
  let changed = 0, ok = false;
  try {
    if (!SYNC.keys) {
      const p = SY.parseCode(y.code);
      if (!p) throw new SY.SyncError('code', 'The saved code is not valid. Stop syncing and enter it again.');
      SYNC.url = p.url; SYNC.keys = await SY.deriveKeys(p.secret);
    }
    const k = SYNC.keys, queue = localRecords();
    let create = !!opts.create, more = false, rounds = 0;
    do {
      const batch = queue.splice(0, 100), push = [];
      for (const b of batch) push.push({ id: b.id, body: await SY.seal(k.key, b.id, b.rec) });
      const res = await SY.post(SYNC.url, '/v1/sync', { hh: k.hh, auth: k.auth, since: y.since, create, ...(create && opts.key ? { key: opts.key } : {}), push });
      create = false;
      batch.forEach(b => y.pushed.add(b.id));
      const incoming = [];
      for (const c of Array.isArray(res.changes) ? res.changes : []) {
        if (y.pushed.has(c.id)) continue;
        try { incoming.push(await SY.unseal(k.key, c.id, c.body)); } catch (e) { /* not ours or damaged: leave it */ }
        y.pushed.add(c.id);
      }
      if (incoming.length) {
        changed += await applyIncoming(incoming);
        // Merging can leave this device holding something newer than what it received (a live record with ticks from both sides): send it in this same exchange.
        for (const x of localRecords()) if (!queue.some(q => q.id === x.id)) queue.push(x);
      }
      y.since = Number(res.cursor) || y.since; more = !!res.more;
      await DB.put('meta', y.since, 'syncSince'); await DB.put('meta', [...y.pushed], 'syncPushed');
    } while ((queue.length || more) && ++rounds < 1000);
    y.lastAt = nowISO(); y.status = 'ok'; y.error = ''; ok = true;
    await DB.put('meta', y.lastAt, 'syncLastAt');
  } catch (x) {
    y.status = 'error'; y.error = x && x.userMessage ? x.userMessage : 'Sync failed. It will try again.'; y.errorCode = x && x.code;
    if (!(x instanceof SY.SyncError)) console.error(x);
  } finally {
    SYNC.busy = false;
    if (changed && !dlg.open) refresh(); else if (changed) { renderBanner(); }
    paintSync();
  }
  return ok;
}
async function syncEnable(code, create, key) {
  const y = S.sync;
  Object.assign(y, { code, since: 0, pushed: new Set(), status: '', error: '', lastAt: '', show: create });
  SYNC.keys = null;
  if (create) { for (const k of ['settings', 'scenarios', 'live']) if (!y[k + 'At'] && S[k]) { y[k + 'At'] = nowISO(); await DB.put('meta', y[k + 'At'], k + 'At'); } }
  else { y.settingsAt = ''; y.scenariosAt = ''; y.liveAt = ''; for (const k of ['settingsAt', 'scenariosAt', 'liveAt']) await DB.put('meta', '', k); }   // joining: the household's settings win
  await DB.put('meta', code, 'syncCode'); await DB.put('meta', 0, 'syncSince'); await DB.put('meta', [], 'syncPushed');
  render();
  const ok = await syncNow({ create, key });
  if (!ok && ['unknown', 'code', 'key'].includes(y.errorCode)) { const msg = y.error; await syncDisable(); toast(msg); return false; }
  if (ok && create && key) await DB.put('meta', key, 'relayKey');      // kept on this device, so the code can be changed later without typing it again
  render();
  return ok;
}
async function syncDisable() {
  Object.assign(S.sync, { code: '', since: 0, pushed: new Set(), status: '', error: '', lastAt: '', show: false });
  SYNC.keys = null; clearTimeout(SYNC.timer);
  for (const k of ['syncCode', 'syncSince', 'syncPushed', 'syncLastAt']) await DB.del('meta', k);
  render();
}

async function keepStorage() {
  // Ask the browser not to clear this app's data when the phone runs low on space.
  try {
    if (navigator.storage && navigator.storage.persist) S.persisted = (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch (e) { /* not supported */ }
}

// ---------- images ----------
async function shrink(file, max, quality = 0.82) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bmp.width * scale));
  c.height = Math.max(1, Math.round(bmp.height * scale));
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  if (bmp.close) bmp.close();
  return new Promise((resolve, reject) => c.toBlob(b => (b ? resolve(b) : reject(new Error('image'))), 'image/jpeg', quality));
}

async function thumbOf(blob) {
  const bmp = await createImageBitmap(blob);
  const side = Math.min(bmp.width, bmp.height);
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  c.getContext('2d').drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 96, 96);
  if (bmp.close) bmp.close();
  return c.toDataURL('image/jpeg', 0.7);
}

const blobToDataURL = blob => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result));
  r.onerror = () => reject(r.error);
  r.readAsDataURL(blob);
});

function dataURLToBlob(dataUrl) {
  const comma = dataUrl.indexOf(',');
  const mime = (dataUrl.slice(0, comma).match(/^data:([^;]+)/) || [])[1] || 'image/jpeg';
  const bin = atob(dataUrl.slice(comma + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function download(text, name, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// ---------- icons ----------
const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;
const AREA_ICON = {
  water: '<path d="M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11z"/>',
  food: '<path d="M7 3v18M4.5 3v4.5a2.5 2.5 0 0 0 5 0V3M17 21V3c-2.2 1.6-3 4.6-3 7.5 0 1.6 1.2 2.5 3 2.5"/>',
  fuel: '<path d="M12 3c.6 3.6 5 5.2 5 10.2a5 5 0 0 1-10 0c0-2 .9-3.4 2-4.4.2 1.8 1 2.8 2 3 .2-3-.6-5.4 1-8.8z"/>',
  power: '<path d="M13 2 5 14h6l-1 8 8-12h-6z"/>',
  medical: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>',
  hygiene: '<path d="M10 3h4v3h-4zM8 9a3 3 0 0 1 3-3h2a3 3 0 0 1 3 3v10a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2zM8 13h8"/>',
  pets: '<circle cx="6.5" cy="11" r="1.6"/><circle cx="10" cy="6.8" r="1.6"/><circle cx="14" cy="6.8" r="1.6"/><circle cx="17.5" cy="11" r="1.6"/><path d="M12 12c-2.6 0-4.6 2.3-4.6 4.4 0 1.7 1.5 2.6 2.9 2.2.9-.3 2.5-.3 3.4 0 1.4.4 2.9-.5 2.9-2.2 0-2.1-2-4.4-4.6-4.4z"/>',
  kit: '<rect x="3.5" y="8" width="17" height="11.5" rx="2"/><path d="M9 8V5.5h6V8M3.5 13h17"/>',
};
AREA_ICON.health = AREA_ICON.medical;
const areaIcon = id => svg(AREA_ICON[id] || AREA_ICON.kit);
const ICON = {
  home: '<path d="M3.5 11 12 4l8.5 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5.5h4V20"/>',
  bags: '<rect x="5" y="8.5" width="14" height="12" rx="4"/><path d="M9 8.5V7a3 3 0 0 1 6 0v1.5"/><path d="M9 14h6v3H9z"/>',
  you: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-3.9 3.1-6.5 7-6.500s7 2.6 7 6.5"/>',
  light: '<path d="M9.5 18h5M10.5 21h3"/><path d="M12 3a6 6 0 0 0-3.6 10.800c.7.6 1.1 1.300 1.1 2.200h5c0-.9.4-1.600 1.1-2.200A6 6 0 0 0 12 3z"/>',
  papers: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',
  place: '<path d="M12 21s6-5.600 6-10.500a6 6 0 0 0-12 0C6 15.400 12 21 12 21z"/><circle cx="12" cy="10.500" r="2.200"/>',
  plan: '<path d="M6 21V4M6 5h11l-2.500 3.500L17 12H6"/>',
  run: '<path d="M10 6h10M10 12h10M10 18h10"/><path d="M4 6l1.200 1.200L7 5M4 12l1.200 1.200L7 11M4 18l1.200 1.200L7 17"/>',
  car: '<path d="M4 16v-3.500l2-5.500h12l2 5.500V16z"/><path d="M4 12.500h16"/><circle cx="7.500" cy="16.500" r="1.800"/><circle cx="16.500" cy="16.500" r="1.800"/>',
  second: '<path d="M3 20V10l5-4 5 4v10z"/><path d="M13 20v-7h8v7M6.500 20v-4h3v4M16 16h2"/>',
  store: '<path d="M4 8.500 12 5l8 3.500V19H4z"/><path d="M4 12.500h16M4 16h16M9.500 19v-6.500M14.500 19v-6.500"/>',
  fuel: '<path d="M5 20V6a2 2 0 0 1 2-2h5a2 2 0 0 1 2 2v14M4 20h11M7.500 8h4v3.500h-4z"/><path d="M14 10h2a2 2 0 0 1 2 2v4.500a1.500 1.500 0 0 0 3 0V9l-2.500-2.500"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};
ICON.fit = ICON.you; ICON.more = ICON.second; ICON.bag = ICON.bags; ICON.vehicle = ICON.carkit = ICON.car; ICON.safehouse = ICON.second; ICON.storage = ICON.other = ICON.store; ICON.reach = ICON.place; ICON.nobag = ICON.bags;
// Fallbacks: one line in that becomes three ways out, and a picture for each job.
ICON.ways = '<path d="M3 12h5M8 12c3 0 3-6 7-6h5M8 12c3 0 3 6 7 6h5M8 12h12"/><path d="M18 4l2 2-2 2M18 10l2 2-2 2M18 16l2 2-2 2"/>';
// Proof: a stopwatch for a drill, a first-aid case for a class, a spanner for what a drill found, and a picture for each drill.
ICON.gethome = '<path d="M4 10.5 12 4l8 6.500"/><rect x="7.500" y="11.500" width="9" height="8" rx="2"/><path d="M10 11.500V10a2 2 0 0 1 4 0v1.500"/>';
ICON.needgh = ICON.gethome;
ICON.edc = '<rect x="8" y="3.500" width="8" height="17" rx="2"/><path d="M11 17.500h2M4.500 9v6M19.500 9v6"/>';
ICON.drill = '<circle cx="12" cy="13.5" r="7"/><path d="M12 13.5V9.5M9.5 3.5h5M12 3.5v3M17.6 7.4l1.4-1.4"/>';
ICON.skill = '<rect x="4" y="7" width="16" height="12.5" rx="2.5"/><path d="M9 7V4.5h6V7M12 10.5v5.500M9.250 13.250h5.500"/>';
ICON.toilet = '<path d="M6 10h12l-1.5 10h-9z"/><ellipse cx="12" cy="10" rx="7" ry="2.5"/>';
ICON.meds = '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="M12 8v8M8 12h8"/>';
ICON.fix = '<path d="M15 5.5a4 4 0 0 0-4.7 5.3l-5.800 5.800 2.900 2.900 5.800-5.800A4 4 0 0 0 18.500 9l-2.300 2.300-2.200-.6-.6-2.200z"/>';
ICON.proof = '<path d="M12 3 5 6v6c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6z"/><path d="m9 12 2 2 4-4"/>';
const DRILL_ICON = { dark: '<path d="M19 14.5A7.500 7.500 0 0 1 9.500 5a7.500 7.500 0 1 0 9.500 9.500z"/>',
  door: '<path d="M5 20.500v-16h9.500v16M3 20.500h18M11.500 12.500h.01"/><path d="M17.500 9.500l3 3-3 3"/>',
  stores: '<path d="M3.5 8 12 3.5 20.5 8v8L12 20.5 3.5 16z"/><path d="M3.5 8 12 12.5 20.5 8M12 12.5v8"/>' };
const JOB_ICON = { drink: AREA_ICON.water, treat: GEAR.CATALOG.water[0].icon, eat: AREA_ICON.food, light: ICON.light, charge: AREA_ICON.power, leave: ICON.place };
/** The picture for a mission: what it is about, at a glance. */
const missionIcon = c => { const k = c.topic || c.id; return svg(ICON[k] || AREA_ICON[k === 'stock' ? 'water' : k] || AREA_ICON.kit); };
const thingIcon = t => { const k = thingKind(t); return svg(ICON[k] || AREA_ICON[k] || AREA_ICON.kit); };
/** The picture for a piece of gear: the tile it was added from, or what it lets the household do. */
const gearIcon = it => { const t = GEAR.tileOf(it); return svg((t && t.icon) || GEAR.CAP_ICON[GEAR.capOf(it)] || GEAR.CAP_ICON.other); };
const CAMERA = '<path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>';
const FILTER = '<path d="M4 6h16M7 12h10M10 18h4"/>';
const HELP = '<circle cx="12" cy="12" r="8.5"/><path d="M9.6 9.6a2.5 2.5 0 1 1 3.6 2.3c-.8.4-1.2 1-1.2 1.8M12 16.8h.01"/>';
const FLAG = '<path d="M6 21V4M6 4.500h11l-2 4 2 4H6"/>';

// Which folded sections are open, remembered for the session so a save or redraw does not close them.
const OPEN = new Set(['backup']);
try { const o = sessionStorage.getItem('prep.open'); if (o !== null) { OPEN.clear(); o.split(',').filter(Boolean).forEach(x => OPEN.add(x)); } } catch (e) { /* storage not available */ }
document.addEventListener('toggle', e => {
  const k = e.target.dataset && e.target.dataset.open;
  if (!k) return;
  if (e.target.open) OPEN.add(k); else OPEN.delete(k);
  try { sessionStorage.setItem('prep.open', [...OPEN].join(',')); } catch (x) { /* ignore */ }
}, true);
const fold = (key, title, state, body, tag = 'div', attrs = '') =>
  `<details class="card fold2" data-open="${key}"${OPEN.has(key) ? ' open' : ''}><summary><h2>${title}</h2><span class="state">${state || ''}</span></summary><${tag} class="fold-body"${attrs}>${body}</${tag}></details>`;

const CHECK_DAYS = TD.CHECK_DAYS;

// ---------- item display ----------
/** Gear that is owned and used again: no amount to use up and no date to run out on. A filter, a purifier and a UV pen are; tablets are used up and do expire. */
const reusable = it => C.isGear(it) || it.area === 'kit' || (it.area === 'water' && it.type === 'treatment' && ['filter', 'purifier', 'uv', 'ro'].includes(it.kind));
/**
 * What to do so that water which is not known to be safe counts as drinkable, for what is already there. gap is water.js's own
 * word for what is missing. loc is the bag it is about ("Bag 1", "the bags"), or '' for the home.
 */
const treatStep = (gap, loc) => (gap === 'virus' ? `${loc ? `The water filter in ${loc}` : 'Your water filter'} misses viruses, so it is not counted on its own. Add water tablets to use after it. If it is a purifier tested for viruses too, say so on its card.`
  : gap === 'parasite' ? `Water tablets alone miss a tough parasite, so they are not counted on their own. Add a water filter${loc ? ` in ${loc}` : ''}, to use before them.`
  : gap === 'unknown' ? `Say what ${loc ? `the water treatment in ${loc}` : 'your water treatment'} is: a filter, tablets, a purifier or a UV pen. Until then it is not counted.`
  : gap === 'litres' ? `Add the litres ${loc ? `the water treatment in ${loc}` : 'your water treatment'} can treat, from its label, so that it counts.`
  : gap === 'stale' ? `${loc ? `The chlorine in ${loc}` : 'Your chlorine'} is past its date, so it is not counted. Replace it: tablets by the date on the pack, bleach every year.`
  : gap === 'tap' ? `${loc ? `The reverse osmosis unit in ${loc}` : 'Your reverse osmosis unit'} works only while the taps run, so it is not counted for a cut. Add a purifier, or a filter with tablets.`
  : loc ? `Put a way to make water safe in ${loc}: a purifier, or a filter with tablets.` : 'Get a way to make water safe: a purifier, or a filter with tablets.');
const treatAdd = gap => ({ virus: '+ water tablets', parasite: '+ a water filter', unknown: 'say what it is', litres: '+ its litres', stale: '+ chlorine in date' }[gap] || '+ a purifier, or filter and tablets');
function dueInfo(it) {
  const due = C.nextDue(it);
  if (!due.date) {
    // Gear has no date to run out on. What matters is whether it has been tried. A filter is gear too; tablets do expire.
    if (reusable(it)) return { cls: '', label: '', text: it.tested === true ? 'Tried and working' : it.tested === false ? 'Not tried yet' : C.isGear(it) ? 'Gear' : '', days: null, kind: '', date: '' };
    return { cls: 'nodate', label: 'No date', text: 'No date on record', days: null, kind: '', date: '' };
  }
  const d = C.daysLeft(due.date, today());
  if (due.kind === 'check') {
    const cls = d < 0 ? 'expired' : d <= CHECK_DAYS ? 'eatfirst' : 'ok';
    return { cls, label: d < 0 ? 'Check overdue' : d <= CHECK_DAYS ? 'Check soon' : 'OK', text: `Check by ${fdate(due.date)} · ${dayWords(d)}`, days: d, kind: 'check', date: due.date };
  }
  const st = C.expiryStatus(it, S.settings, today());
  const label = { expired: 'Past date', eatfirst: it.area === 'food' ? 'Eat first' : 'Use first', soon: 'Soon', ok: 'OK' }[st];
  return { cls: st, label, text: `${fdate(due.date)} · ${dayWords(d)}`, days: d, kind: 'expiry', date: due.date };
}

function capText(it) {
  const c = C.num(it.cap);
  switch (it.area) {
    case 'food': return C.num(it.kcal) !== null ? `${n0(it.kcal)} kcal a pack` : '';
    case 'water': return c === null ? '' : it.type === 'treatment' ? ({ filter: `filters ${n0(c)} L each`, tablets: `disinfects ${n0(c)} L each`, purifier: `makes ${n0(c)} L safe each`, uv: `makes ${n0(c)} L safe each`, ro: it.offgrid ? `makes ${n0(c)} L safe each` : `treats ${n0(c)} L each, while the taps run` }[it.kind] || `treats ${n0(c)} L each`) : `${n1(c)} L each`;
    case 'fuel': return c !== null ? `${n0(c)} min each` : '';
    case 'power': return c !== null ? `${n0(C.whStored(it))} Wh each` : '';
    case 'medical': case 'hygiene': return healthMeta(it);
    case 'pets': return c !== null ? `feeds one pet ${n1(c)} days` : '';
    default: return '';
  }
}

// ---------- gear facts ----------
// What the app must know about a piece (js/facts.js): what it is, what it needs, what it gives, what wears out. Each fact is a
// field on the piece, set here, on its card in the sweep, by an import or by a lookup. None of it is kept in the piece's notes.
/** One fact as a field: a number, a pick, a tick, or a tick for each of several. Every control carries class jfx and its fact's key. */
function factInput(it, k) {
  const F0 = FX.FACTS[k], v = FX.valueOf(it, k);
  return F0.type === 'pick' ? `<label class="f jfxf">${esc(F0.label)}<select class="jfx" data-k="${k}">${opt('', 'Not said', v || '')}${F0.opts.map(o => opt(o[0], o[1], v || '')).join('')}</select></label>`
    : F0.type === 'flag' ? `<label class="c jfxf"><input class="jfx" data-k="${k}" type="checkbox"${v ? ' checked' : ''}><span>${esc(F0.label)}</span></label>`
    : F0.type === 'multi' ? `<fieldset class="jfxm"><legend>${esc(F0.label)}</legend><div class="jfxo">${F0.opts.map(o => `<label class="c"><input class="jfx" data-k="${k}" data-o="${o[0]}" type="checkbox"${(v || []).includes(o[0]) ? ' checked' : ''}><span>${esc(o[1])}</span></label>`).join('')}</div></fieldset>`
    : `<label class="f jfxf">${esc(F0.label)}${F0.unit ? ` (${esc(F0.unit)})` : ''}<input class="jfx" data-k="${k}" type="number" inputmode="decimal" min="0" step="any" value="${esc(val(v))}"></label>`;
}
/** What a control of a fact holds now, as patchFor takes it. box: the element that holds the piece's controls. */
function factRaw(box, el) {
  const k = el.dataset.k, F0 = FX.FACTS[k];
  return F0.type === 'multi' ? [...box.querySelectorAll(`.jfx[data-k="${k}"]`)].filter(x => x.checked).map(x => x.dataset.o) : F0.type === 'flag' ? el.checked : el.value;
}
/**
 * Power for the household's gear with the mains off (js/facts.js). First, each device traced back to what feeds it: how many can be
 * refilled, how many last only while what is stored lasts, and which are dead ends, with the one to see to first. Then the spare
 * batteries held against the devices that take them, as bars, with the days they last where the household has said its hours.
 */
function cellsStrip() {
  const gear = live().filter(GEAR.isGear), m = FX.cellsMatch(gear), t = FX.powerTrace(gear, { vehicle: locsOf('vehicle').length > 0 });
  if (!m.rows.length && !m.loose && !t.devices.length) return '';
  const cap = x => x.replace(/^./, c => c.toUpperCase()), days = r => (r.days === null ? '' : `about ${fmtDays(r.days)} ${fmtDays(r.days) === '1' ? 'day' : 'days'} at your hours`);
  const said = r => (r.state === 'spare' ? `${r.have} held, and nothing logged takes them` : `${r.have ? r.have + ' spare' : 'none spare'}, ${r.need === null ? `${plural(r.devices, 'piece')} ${r.devices === 1 ? 'takes' : 'take'} them: say how many each` : `${r.need} to fill every device`}${r.days !== null ? `, ${days(r)}` : ''}${r.refill ? ', and you can recharge them' : ''}`);
  const row = r => `<div class="cellrow c-${r.state}" role="img" aria-label="${esc(r.label)}: ${esc(said(r))}."><b>${esc(r.label)}</b><span class="cbar" aria-hidden="true"><i style="width:${r.state === 'spare' ? 100 : r.need ? Math.round(Math.min(1, r.have / r.need) * 100) : r.have ? 100 : 0}%"></i></span>
      <small>${r.state === 'spare' ? `${r.have} held · nothing takes them` : `${r.have} spare · ${r.need === null ? 'say how many each takes' : `${r.need} to fill every device`}${r.days !== null ? ` · <b>${days(r)}</b>` : r.hours && r.have ? ` · say the hours of ${plural(r.hours, 'device')} for days` : ''}${r.refill ? ' · can recharge' : ''}`}</small></div>`;
  const chip = (k, word) => (t.n[k] ? `<span class="ptc c-${k}"><b>${t.n[k]}</b>${word}</span>` : ''), x = t.next;
  const sum = t.devices.length ? `<div class="pt-sum" role="img" aria-label="With the mains off: ${t.n.renew} can be refilled, ${t.n.store} last while what is stored lasts, ${t.n.dead} ${t.n.dead === 1 ? 'is a dead end' : 'are dead ends'}, ${t.n.unsaid} ${t.n.unsaid === 1 ? 'has' : 'have'} not said.">${chip('renew', 'refilled')}${chip('store', 'stored only')}${chip('dead', t.n.dead === 1 ? 'dead end' : 'dead ends')}${chip('unsaid', 'not said')}</div>` : '';
  const next = !x ? '' : `<button class="pt-next s-${x.state}" type="button" data-act="edit" data-id="${esc(x.id)}" aria-label="${esc(x.name)}: ${x.state === 'dead' ? 'a dead end' : x.state === 'store' ? 'not refilled with the mains off' : 'not said'}. ${esc(cap(x.fix))}. Open it.">
      <span class="mono">${x.state === 'dead' ? 'Dead end' : x.state === 'store' ? 'Stored only' : 'Not said'}</span><b>${esc(x.name)}</b>
      <small>${x.state === 'dead' ? (x.fix.startsWith('say ') ? esc(cap(x.fix)) + '.' : `Nothing here feeds it once it is empty. Add ${esc(x.fix)}.`) : x.state === 'store' ? `${esc(cap(x.how))}. ${x.fix.startsWith('say ') ? esc(cap(x.fix)) + '.' : `To keep it going with the mains off: ${esc(x.fix)}.`}` : esc(cap(x.fix)) + '.'}</small><i aria-hidden="true">›</i></button>`;
  return `<section class="cells" aria-label="Power for your gear with the mains off"><span class="mono">Power for your gear · mains off</span>${sum}${next}${m.rows.map(row).join('')}
      ${m.unsaid ? `<p class="note">${plural(m.unsaid, 'piece')} ${m.unsaid === 1 ? 'has' : 'have'} not said what ${m.unsaid === 1 ? 'it runs' : 'they run'} on. Open ${m.unsaid === 1 ? 'it' : 'one'} to say.</p>` : ''}${m.loose ? `<p class="note">${plural(m.loose, 'pack')} of spare batteries ${m.loose === 1 ? 'has' : 'have'} no type yet.</p>` : ''}</section>`;
}

const SOURCE_PILL = { LABEL: ['p-label', 'Label'], ONLINE: ['p-ref', 'Similar product'], GENERIC: ['p-ref', 'Generic figure'] };
function sourcePill(source) {
  const [cls, label] = SOURCE_PILL[source] || ['p-estimate', 'Estimate'];
  return `<span class="pill ${cls}">${label}</span>`;
}

function isLow(it) {
  const q = C.num(it.qty) || 0, m = C.num(it.minQty);
  return q === 0 || (m !== null && q < m);
}

function rowHTML(it) {
  const di = dueInfo(it), miss = C.missing(it), q = C.num(it.qty) || 0;
  const gear = GEAR.isGear(it), exact = gear && GEAR.identified(it);
  const thumb = it.thumb ? `<img class="thumb" alt="" src="${esc(it.thumb)}">` : `<span class="thumb a-${esc(it.area)}">${it.area === 'kit' ? gearIcon(it) : areaIcon(it.area)}</span>`;
  const flags = [
    miss.length ? '<span class="pill p-draft">Needs details</span>' : '',
    isLow(it) ? `<span class="pill p-expired">${q === 0 ? 'Out' : 'Low'}</span>` : '',
    askOf(it).length ? '<span class="pill p-estimate">To confirm</span>' : '',
    it.spec ? (g => (g && g.tier ? `<span class="pill p-tier t${g.tier}" title="Graded by its facts">${esc(GR.TIERS[g.tier])}</span>` : ''))(GR.gradeOf(it, gradeCtx())) : '',
    it.intelAt ? `<span class="pill p-intel" title="Looked up by Gear intel">AI looked up · ${esc(fdate(it.intelAt))}</span>` : '',
    gear && FX.missing(it).length ? `<span class="pill p-fact">${plural(FX.missing(it).length, 'fact')} to add</span>` : '',
    it.area === 'food' && C.num(it.kcal) !== null && !['LABEL', 'ONLINE', 'GENERIC'].includes(it.source) ? '<span class="pill p-estimate">Estimate</span>' : '',
  ].join('');
  // A piece of gear known exactly is called by its brand and model, with what kind of thing it is underneath.
  const hq = isHealth(it) ? healthQty(it) : null;
  const meta = [exact && it.name ? esc(it.name) : '', gear ? esc(FX.line(it)) : '', (it.area === 'water' && it.type === 'treatment') || hq ? esc(capText(it)) : '', di.text && di.cls !== 'nodate' ? `<span class="d-${di.cls}">${esc(di.text)}</span>` : '', it.location ? esc(it.location) : '', isCarried(it) ? `carried by ${esc(opName(it.op))}` : ''].filter(Boolean).join(' · ');
  return `<li class="row s-${di.cls || 'plain'}"><button class="row-main" data-act="edit" data-id="${esc(it.id)}">${thumb}
    <span class="row-text"><span class="nm">${esc(gear ? GEAR.title(it) : it.name)}</span>${meta ? `<span class="mt">${meta}</span>` : ''}${flags ? `<span class="chips">${flags}</span>` : ''}</span></button>
    ${hq ? `<button class="qty" data-act="edit" data-id="${esc(it.id)}" aria-label="${esc(hq[0])} ${esc(hq[1])}. Open it"><b>${esc(hq[0])}</b><small>${esc(hq[1])}</small></button>`
      : reusable(it) ? `<button class="qty" data-act="edit" data-id="${esc(it.id)}" aria-label="${esc(n1(q))} owned. Open it"><b>${esc(n1(q))}</b><small>owned</small></button>`
      : `<button class="qty" data-act="use" data-id="${esc(it.id)}" aria-label="${esc(n1(q))} in stock. Use or add"><b>${esc(n1(q))}</b><small>use / add</small></button>`}</li>`;
}

const opt = (v, label, cur) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(label)}</option>`;

// ---------- view: Ready ----------
function scenarioKcal(scn) { return C.kcalFor(scn, S.settings); }

function scenarioView(scn, r) {
  const logged = r.needs.filter(n => n.logged), unlogged = r.needs.filter(n => !n.logged);
  // The limit is whichever logged need fails first. A need that lasts its own target (food until the shops can be counted on) lasts the scenario.
  let lim = null;
  for (const n of logged) if (!lim || C.cover(n, r.target) < C.cover(lim, r.target)) lim = n;
  const v = { cls: 'ok', days: null, of: r.target, ratio: 1, limit: '', unlogged, covered: false };
  const missing = 'Not logged: ' + unlogged.map(n => areaOf(n.id).short).join(', ');
  if (!r.needs.length) { v.limit = 'Nothing to stock'; v.covered = true; return v; }
  if (!logged.length) { v.cls = 'none'; v.ratio = 0; v.limit = missing; return v; }
  const d = C.cover(lim, r.target);
  if (d < r.target) {
    v.days = d; v.ratio = r.target > 0 ? d / r.target : 1; v.cls = v.ratio >= 0.5 ? 'short' : 'bad';
    const many = lim.lines.filter(l => l.essential !== false && !l.soft).length > 1;
    v.limit = lim.name + (many && lim.limit ? ' (' + lim.limit.label.toLowerCase() + ')' : '') + (unlogged.length ? ` · ${unlogged.length} not logged` : '');
  } else if (unlogged.length) { v.cls = 'none'; v.ratio = 0; v.limit = missing; }       // nothing logged falls short, but the days cannot be claimed
  else {
    v.days = d; v.limit = 'Covered'; v.covered = true;
    const soft = logged.flatMap(n => n.lines.filter(l => l.soft && l.days < n.target));
    if (soft.length) { v.covered = false; v.cls = 'short'; v.limit = soft[0].label + ' is short'; }
  }
  return v;
}

function ring(ratio, cls, big) {
  const R = 27, C_ = 2 * Math.PI * R, on = Math.max(0, Math.min(1, ratio)) * C_;
  return `<svg class="ring r-${cls}" viewBox="0 0 64 64" aria-hidden="true"><circle class="track" cx="32" cy="32" r="${R}"/>
    ${on > 0.5 ? `<circle class="arc" cx="32" cy="32" r="${R}" stroke-dasharray="${on.toFixed(1)} ${C_.toFixed(1)}" transform="rotate(-90 32 32)"/>` : ''}</svg><span class="ring-n">${big}</span>`;
}

function gapAmount(g) {
  const adults = C.num(S.settings.adults) || 1;
  // Calories and grams mean little on their own, so they come with the days they stand for in the scenario that is shortest.
  const d = g.perDay > 0 ? g.short / g.perDay : null, more = what => (d === null ? '' : `, about ${fmtDays(d)} more ${fmtDays(d) === '1' ? 'day' : 'days'} of ${what}`);
  if (g.unit === 'kcal') return `${n0(g.short)} kcal${more('food')}`;
  if (g.unit === 'g') return `${n0(g.short)} g${more('protein')}`;
  if (g.unit === 'min') return `${n0(g.short)} minutes of flame`;
  if (g.unit === 'person-days') return `${n0(g.short / adults)} more days for ${plural(adults, 'adult')}`;
  if (g.unit === 'pet-days') { const n = Math.max(1, C.num(g.line === 'pets:dogfood' ? S.settings.dogs : S.settings.cats) || 1); return `${n0(Math.ceil(g.short / n))} days for ${plural(n, g.line === 'pets:dogfood' ? 'dog' : 'cat')}`; }
  return amount(g.short, g.unit);
}

// ---------- now: where the household is, and what is coming ----------
// With location on and a connection, Home starts with where the phone is and the next three days there: heat, rain, wind and air.
// The position is rounded to about 10 km, kept on this phone only and never synced; it is sent to the weather service to read the
// forecast. Offline, the last reading stays, with its age. It is a forecast, not an official warning.
const FORECAST = 'https://api.open-meteo.com/v1/forecast', AIRQ = 'https://air-quality-api.open-meteo.com/v1/air-quality', WATCH_STALE = 3 * 3600e3;
async function fetchWatch(lat, lon) {
  const q = `latitude=${lat}&longitude=${lon}&timezone=auto&forecast_days=3`;
  const [w, a] = await Promise.all([
    fetch(`${FORECAST}?${q}&daily=weather_code,temperature_2m_max,apparent_temperature_max,precipitation_sum,wind_gusts_10m_max`).then(r => (r.ok ? r.json() : Promise.reject(new Error('forecast ' + r.status)))),
    fetch(`${AIRQ}?${q}&hourly=us_aqi`).then(r => (r.ok ? r.json() : null)).catch(() => null),      // the air forecast is a bonus: the rest works without it
  ]);
  const d = w.daily || {}, at = k => i => C.num(d[k] && d[k][i]);
  const days = (d.time || []).map((day, i) => ({ day, code: at('weather_code')(i), hi: at('temperature_2m_max')(i), feels: at('apparent_temperature_max')(i), rain: at('precipitation_sum')(i), gust: at('wind_gusts_10m_max')(i) }));
  const hours = a && a.hourly && Array.isArray(a.hourly.us_aqi) ? a.hourly.us_aqi.map(C.num) : [], aq = hours.filter(v => v !== null);
  if (!days.length) throw new Error('no forecast');
  const worst = aq.length ? Math.max(...aq) : null, when = worst === null ? null : ((a.hourly.time || [])[hours.indexOf(worst)] || '').slice(0, 10) || null;      // the day of the worst hour
  return { lat, lon, alt: C.num(w.elevation) === null ? null : Math.max(0, Math.round(w.elevation)), at: new Date().toISOString(), days, aqi: worst, aqiDay: when };
}
let watchBusy = false;
/** Reads the position and the forecast. ask: the household tapped, so the phone may ask for permission; without it, only when permission is already given. */
async function refreshWatch(ask) {
  if (watchBusy || !navigator.geolocation || navigator.onLine === false) return false;
  if (!ask) { try { if ((await navigator.permissions.query({ name: 'geolocation' })).state !== 'granted') return false; } catch (e) { return false; } }
  watchBusy = true;
  try {
    const pos = await new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: false, timeout: 20000, maximumAge: 3600000 }));
    const r1 = v => Math.round(v * 10) / 10;
    S.now = await fetchWatch(r1(pos.coords.latitude), r1(pos.coords.longitude));
    await DB.put('meta', S.now, 'now');
    return true;
  } finally { watchBusy = false; }
}
const coordText = n => `${Math.abs(n.lat).toFixed(1)}°${n.lat >= 0 ? 'N' : 'S'} ${Math.abs(n.lon).toFixed(1)}°${n.lon >= 0 ? 'E' : 'W'}`;
const dayName = iso => new Date(iso + 'T12:00:00').toLocaleDateString(LOC, { weekday: 'short' });
const agoText = iso => { const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000)); return m < 2 ? 'now' : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`; };
const usualHot = () => C.num((S.settings.climate || {}).hotC);

// Earthquakes and solar storms. Two public lists are downloaded whole: the world's earthquakes of magnitude 4.5 and over (USGS)
// and the 3-day forecast of the planetary K index (NOAA). No position is sent; what they mean where the phone is gets worked out
// on the phone (watch.js). Each is read when Home is in view with a connection and its last reading has aged: earthquakes after
// 15 minutes, the solar forecast after 3 hours. A list whose light the household has taken off the command centre is not read.
const QUAKES = 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/', KP = 'https://services.swpc.noaa.gov/products/noaa-planetary-k-index-forecast.json', QUAKE_STALE = 15 * 60e3;
const SKY = { busy: false, triedAt: 0 };
// A browser driven by a test harness has no outside network to call: there, the lists are read only when the test says so.
const skyAllowed = () => { try { return !navigator.webdriver || sessionStorage.getItem('prep.sky') === '1'; } catch (e) { return true; } };
const skyDue = () => {
  const s = S.sky || {}, now = Date.now(), off = new Set(S.settings.monitorOff || []), aged = (at, ms) => !at || now - Date.parse(at) > ms;
  return { quakes: !off.has('quake') && aged(s.quakesAt, QUAKE_STALE), kp: !off.has('space') && aged(s.kpAt, WATCH_STALE) };
};
async function refreshSky(due) {
  if (SKY.busy || navigator.onLine === false || !(due.quakes || due.kp)) return false;
  SKY.busy = true; SKY.triedAt = Date.now();
  try {
    const now = Date.now(), old = S.sky || {}, at = new Date(now).toISOString(), sky = { ...old };
    const json = url => fetch(url).then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))));
    // Read within the last 20 hours: the day's list fills the gap. Otherwise the week's, cut to the 3 days that count.
    const recent = Array.isArray(old.quakes) && !!old.quakesAt && now - Date.parse(old.quakesAt) < 20 * 3600e3;
    const [q, k] = await Promise.allSettled([due.quakes ? json(QUAKES + (recent ? '4.5_day' : '4.5_week') + '.geojson') : Promise.reject(new Error('not due')), due.kp ? json(KP) : Promise.reject(new Error('not due'))]);
    let got = false;
    if (q.status === 'fulfilled' && q.value && Array.isArray(q.value.features)) {
      const fresh = WATCH.parseQuakes(q.value, now), ids = new Set(fresh.map(x => x.id));
      // The day's list is the truth for its day, so only older earthquakes are carried over from the last reading.
      sky.quakes = fresh.concat((recent ? old.quakes : []).filter(x => x && !ids.has(x.id) && now - x.time > 23 * 3600e3 && now - x.time <= WATCH.QUAKE_HOURS * 3600e3));
      sky.quakesAt = at; got = true;
    }
    if (k.status === 'fulfilled') { const rows = WATCH.parseKp(k.value); if (rows.length) { sky.kp = rows; sky.kpAt = at; got = true; } }
    if (!got) return false;
    sky.at = at; S.sky = sky; await DB.put('meta', sky, 'sky');
    return true;
  } finally { SKY.busy = false; }
}
/** Reads what is due, quietly: at most one try every 10 minutes, so a service that does not answer is not asked over and over. */
function maybeSky() {
  if (!skyAllowed() || navigator.onLine === false || Date.now() - SKY.triedAt < 600e3) return;
  const due = skyDue();
  if (!due.quakes && !due.kp) return;
  refreshSky(due).then(ok => { if (ok && S.view === 'ready') render(); }).catch(() => {});
}

/** The strip at the top of Home: where the phone is, whether it is online, and the worst of the next three days. */
function nowStrip() {
  const n = S.now, online = navigator.onLine !== false;
  if (!n) return navigator.geolocation ? `<button class="nowstrip off" type="button" data-act="watch-on">${svg(PIN_ICON)}<span><b>Turn on location</b><small>Heat, rain, wind and air where you are, for the next 3 days.</small></span><i aria-hidden="true">›</i></button>` : '';
  if (online && Date.now() - Date.parse(n.at) > WATCH_STALE) refreshWatch(false).then(ok => { if (ok && S.view === 'ready') render(); }).catch(() => {});
  const w = WATCH.summary(n, usualHot());
  const cell = (k, label, big, small) => `<span class="nw lv-${w[k] ? w[k].level : 'ok'}"><span class="mono">${label}</span><b>${big}</b><small>${small}</small></span>`;
  const said = [w.heat ? `feels like ${n0(w.heat.v)}°${w.heat.over !== null && w.heat.over >= WATCH.HEAT_WATCH ? `, ${n0(w.heat.over)}° over your usual hot day` : ''}` : '', w.rain ? `rain up to ${n0(w.rain.v)} mm${w.rain.word ? `, ${w.rain.word.toLowerCase()}` : ''}` : '', w.wind ? `gusts to ${n0(w.wind.v)} km/h` : '', w.air ? `air AQI ${n0(w.air.v)}, ${w.air.word.toLowerCase()}` : ''].filter(Boolean).join(', ');
  return `<button class="nowstrip lv-${w.level}" type="button" data-act="watch" aria-label="Where you are: ${coordText(n)}${n.alt !== null ? `, ${n0(n.alt)} m up` : ''}. ${online ? 'Online' : 'Offline'}, read ${agoText(n.at)}. Next 3 days: ${said}. Open the forecast.">
      <span class="now-top"><span class="mono">${svg(PIN_ICON)}${coordText(n)}${n.alt !== null ? ` · ${n0(n.alt)} m` : ''}</span><span class="mono">${online ? 'online' : 'offline'} · ${agoText(n.at)}</span></span>
      <span class="now-grid">${cell('heat', 'Feels like', w.heat ? `${n0(w.heat.v)}°` : '–', w.heat ? `${dayName(w.heat.day)}${w.heat.over !== null && w.heat.over >= WATCH.HEAT_WATCH ? `<br>+${n0(w.heat.over)}° on usual` : w.heat.air !== null ? `<br>air ${n0(w.heat.air)}°` : ''}` : '')}
        ${cell('rain', 'Rain', w.rain ? `${n0(w.rain.v)}<i>mm</i>` : '–', w.rain ? `${dayName(w.rain.day)}${w.rain.word ? `<br>${esc(w.rain.word)}` : ''}` : '')}
        ${cell('wind', 'Wind', w.wind ? `${n0(w.wind.v)}<i>km/h</i>` : '–', w.wind ? `${dayName(w.wind.day)}<br>gusts` : '')}
        ${cell('air', 'Air', w.air ? n0(w.air.v) : '–', w.air ? esc(w.air.word) : 'no reading')}</span></button>`;
}

/** Asks the phone where it is and reads the next three days. The reading shows on Home, so anywhere else says so. */
async function watchOn() {
  try { if (await refreshWatch(true)) { refresh(); if (S.view !== 'ready') toast('Location is on. The next 3 days are on Home.'); } }
  catch (err) { toast(err && err.code === 1 ? 'Location is switched off for this app. Allow it in your browser settings.' : 'Could not read the forecast. Try again with a connection.'); }
}
/** The next three days, day by day, with the way to refresh the reading or to forget the position. */
function openWatch() {
  openDlg(() => {
    const paint = () => {
      const n = S.now;
      if (!n) return dlg.close();
      const w = WATCH.summary(n, usualHot()), hot = usualHot();
      dlg.innerHTML = `<div class="dlg wsheet"><div class="dlg-head"><h2>Next 3 days</h2><button class="btn small" type="button" data-x="close">Close</button></div>
        <p class="note">${svg(PIN_ICON, ' width="16" height="16"')} ${coordText(n)}${n.alt !== null ? `, ${n0(n.alt)} m up` : ''}. Read ${agoText(n.at)}.</p>
        <div class="wdays">${n.days.map(d => { const s = WATCH.SEVERE[d.code]; return `<div class="wd${s ? ' lv-' + s[1] : ''}"><span class="mono">${dayName(d.day)}</span><b>${d.feels !== null ? n0(d.feels) : d.hi !== null ? n0(d.hi) : '–'}°</b><small>air ${d.hi !== null ? n0(d.hi) + '°' : '–'}</small><span>${d.rain !== null ? n0(d.rain) : '–'} mm</span><span>${d.gust !== null ? n0(d.gust) : '–'} km/h</span><em>${s ? esc(s[0]) : ''}</em></div>`; }).join('')}</div>
        ${w.air ? `<div class="wair lv-${w.air.level}"><span class="mono">Air</span><b>AQI ${n0(w.air.v)}</b><span>${esc(w.air.word)}</span></div>` : ''}
        ${w.heat && w.heat.over !== null ? `<p class="note">Your usual hot day is ${n0(hot)}°. The hottest of these days is ${n0(w.heat.air)}° in the air: ${w.heat.over >= 0.5 ? `${n0(w.heat.over)}° over it` : 'no hotter than that'}.</p>` : '<p class="note">Fit the figures to you, and heat is judged against your own usual hot day.</p>'}
        <p class="note">A forecast, not an official warning. Feels like is the highest the day reaches; rain is the day’s total; wind is the strongest gust. Your position is rounded to about 10 km, kept on this phone only, and sent to the weather service to read this. Weather data by Open-Meteo.com.</p>
        <div class="dlg-foot"><button class="btn small" type="button" data-x="forget">Forget my location</button><button class="btn primary grow" type="button" data-x="refresh">Refresh</button></div></div>`;
    };
    paint();
    dlg.onclick = async e => {
      const x = (e.target.closest('[data-x]') || {}).dataset;
      if (!x) return;
      if (x.x === 'close') return dlg.close();
      if (x.x === 'forget') { S.now = null; await DB.put('meta', null, 'now'); dlg.close(); refresh(); return toast('Location forgotten.'); }
      if (x.x === 'refresh') {
        try { if (await refreshWatch(true)) { paint(); refresh(); toast('Forecast read.'); } else toast(navigator.onLine === false ? 'You are offline.' : 'Still reading. Try again in a moment.'); }
        catch (err) { toast(err && err.code === 1 ? 'Location is switched off for this app. Allow it in your browser settings.' : 'Could not read the forecast. Try again with a connection.'); }
      }
    };
  });
}

/** The scenarios, each judged against what is logged: { views, covered, weak, cls }. */
function scenarioState() {
  const s = S.settings, items = live();
  const views = S.scenarios.map(scn => ({ scn, v: scenarioView(scn, C.evaluate(scn, items, s, today(), typeLabel)) }));
  const covered = views.filter(x => x.v.covered).length;
  let weak = null;
  for (const x of views) if (!x.v.covered && (!weak || x.v.ratio < weak.v.ratio)) weak = x;
  return { views, covered, weak, cls: !S.scenarios.length || covered === S.scenarios.length ? 'ok' : covered === 0 ? 'bad' : 'short' };
}
const weakLine = weak => (weak ? `Weakest: <b>${esc(weak.scn.name)}</b>, ${weak.v.days === null ? esc(weak.v.limit.toLowerCase()) : `${fmtDays(weak.v.days)} of ${plural(weak.v.of, 'day')}`}` : 'Everything you have logged covers every scenario.');

// Home answers three things, in this order: is anything coming, how long do we last, what do we do next.
// What the app knows about the household is on State; the scenarios are one tap away.
function viewReady() {
  const items = live(), sc = scenarioState();
  maybeSky();
  // The first screen is the rank, the three figures and one mission. The rest is one tap down: the level of each thing, the ranks,
  // fallbacks and proof, the scenarios, and what the command centre watches.
  const more = {}, strips = sureStrips();
  owAuto();
  let h = payCard() + (S.now ? nowStrip() : '') + levelCard(more);
  const scn = `<a class="scnlink h-${sc.cls}" href="#scenarios" aria-label="Scenarios: ${sc.covered} of ${S.scenarios.length} covered. Open them."><span class="scn-n"><b>${sc.covered}</b><small>/${S.scenarios.length}</small></span>
      <span class="scn-t"><span class="mono">Scenarios covered</span><span>${weakLine(sc.weak)}</span></span><i aria-hidden="true">›</i></a>`;
  return h + fold('home', 'More detail', `levels · ranks · ${strips ? 'fallbacks · ' : ''}scenarios`, `<div class="hmore">${more.things || ''}${more.rungs || ''}${strips}${scn}${more.scan || ''}</div>`);
}

/** The scenarios page: what each event would do to this household, at the level it would cut back to. */
function viewScenarios() {
  const s = S.settings, sc = scenarioState(), views = sc.views, covered = sc.covered, hh = whoText(s);
  let h = `<a class="backlink mono" href="#ready">‹ Home</a><h2 class="sect">Scenarios</h2><section class="hero h-${sc.cls}"><div class="hero-ring">${ring(S.scenarios.length ? covered / S.scenarios.length : 1, 'hero', `${covered}<small>/${S.scenarios.length}</small>`)}</div>
      <div class="hero-text"><div class="eyebrow">Scenarios covered</div>
        <div class="hero-line">${weakLine(sc.weak)}</div>
        <div class="hero-sub">${esc(hh)}</div></div></section>`;
  h += postureBlock();
  h += '<ul class="tilegrid">' + views.map(({ scn, v }) =>
    `<li><button class="scn t-${v.cls}" data-act="scn" data-id="${esc(scn.id)}"><span class="ringbox">${ring(v.ratio, v.cls, v.days === null ? '–' : v.days === Infinity ? '✓' : fmtDays(v.days))}</span>
      <span class="t-of">of ${plural(v.of, 'day')}</span><span class="t-name">${esc(scn.name)}</span><span class="t-lim">${esc(v.limit)}</span></button></li>`).join('') +
    `<li><button class="scn t-add" data-act="scn-new"><span class="t-plus" aria-hidden="true">+</span><span class="t-name">Add scenario</span></button></li></ul>`;
  return h;
}
/** How far the household would cut back, and what a person then gets a day. It decides every scenario, so it is shown with them and on State. */
/** Fallbacks and proof, a strip each: how surely the household lasts, and what a drill has shown. Shown once the first run is done. */
function sureStrips() {
  const iv = { js: journeyState() };
  return `${iv.js.finished ? (wy => `<button class="wstrip" type="button" data-act="ways" aria-label="Fallbacks: ${wy.met} of ${wy.jobs.length} jobs have ${wy.target} ways that fail differently. Open the board.">
      <span class="ws-h"><span class="mono">Fallbacks</span><b>${wy.met}<small>/${wy.jobs.length}</small></b></span>
      <span class="ws-jobs">${wy.jobs.map(j => `<span class="ws-j${j.ok ? ' ok' : ''}">${svg(JOB_ICON[j.id])}${wayDots(j, wy.target)}</span>`).join('')}</span></button>`)(waysNow()) : ''}
    ${iv.js.finished ? ((pf, held) => `<button class="wstrip pstrip" type="button" data-act="proof" aria-label="Proof: ${pf.of ? `${pf.done} of ${plural(pf.of, 'drill')} in date` : 'no drill to run yet'}, ${pf.trained ? 'someone trained in first aid' : 'nobody trained in first aid yet'}. Open it.">
      <span class="ws-h"><span class="mono">Proof</span><b>${pf.of ? `${pf.done}<small>/${pf.of}</small>` : '<small>none yet</small>'}</b></span>
      <span class="ws-jobs">${pf.all.map(x => `<span class="ws-j${x.fresh ? ' ok' : held(x.drill.level) ? '' : ' dim'}">${svg(DRILL_ICON[x.drill.id])}<span class="wdots"><i class="${x.fresh ? 'on' : held(x.drill.level) ? 'ask' : ''}"></i></span></span>`).join('')}
        <span class="ws-j${pf.trained ? ' ok' : held(40) ? '' : ' dim'}">${svg(ICON.skill)}<span class="wdots"><i class="${pf.trained ? 'on' : held(40) ? 'ask' : ''}"></i></span></span></span></button>`)(proofNow(), (p => n => n <= p)(levelNow().passed)) : ''}`;
}
function postureBlock() {
  const s = S.settings, pos = WT.postureOf(s);
  return `<div class="posture"><span class="mono">How far you would cut back</span><div class="seg" role="group" aria-label="How far you would cut back">${WT.POSTURES.map(p =>
      `<button data-act="posture" data-v="${p[0]}" aria-pressed="${pos === p[0]}">${p[1]}</button>`).join('')}</div>
      <div class="posture-line"><span class="note">A person a day: ${n0(C.kcalFor({}, s))} kcal, ${n1(s.drinkL ?? 3)} L to drink, ${n1(WT.washLitres(s))} L to wash and cook.</span>
      <button class="chip fitchip${s.fit ? ' on' : ''}" data-act="fit">${s.fit ? 'Fitted to you' : 'Fit to you'}</button></div></div>`;
}

// ---------- the key of the online AI: where it is kept ----------
const SES_KEY = 'prep.key';
function sesKey() { try { return sessionStorage.getItem(SES_KEY) || ''; } catch (e) { return ''; } }
function sesKeySet(k) { try { if (k) sessionStorage.setItem(SES_KEY, k); else sessionStorage.removeItem(SES_KEY); } catch (e) { /* no session storage: the key lasts until the page is closed */ } }
const keyMode = () => KS.modeOf({ plain: S.keyPlain ? S.apiKey : '', box: S.keyBox, ses: S.keyPlain ? '' : S.apiKey });
/** What to say where a key is needed and there is none to use: a locked one is opened, not added. */
const keyAsk = add => (keyMode() === 'locked' ? 'Your key is locked. Unlock it in Settings, under Claude.' : add);
/**
 * Keeps a key the way that was chosen, and forgets every other copy of it. keep: session, pass (locked with a passphrase) or plain.
 * Only one form is ever stored: a key that moves to the session or behind a passphrase is deleted from where it lay unencrypted.
 */
async function keyKeep(key, keep, pass) {
  if (keep === 'pass') {
    const box = await KS.seal(key, pass);
    await DB.put('meta', box, 'apiKeyEnc'); await DB.del('meta', 'apiKey');
    S.keyBox = box; S.keyPlain = false; sesKeySet(key);
  } else if (keep === 'plain') {
    await DB.put('meta', key, 'apiKey'); await DB.del('meta', 'apiKeyEnc');
    S.keyBox = null; S.keyPlain = true; sesKeySet('');
  } else {
    await DB.del('meta', 'apiKey'); await DB.del('meta', 'apiKeyEnc');
    S.keyBox = null; S.keyPlain = false; sesKeySet(key);
  }
  S.apiKey = key;
}
async function keyForget() { await DB.del('meta', 'apiKey'); await DB.del('meta', 'apiKeyEnc'); S.keyBox = null; S.keyPlain = false; S.apiKey = ''; sesKeySet(''); }

// ---------- view: State ----------
const COG_ICON = '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>';
/**
 * What is left to answer in the interviews: the first run, a screen added to it since, and each level's chapter. n is what the
 * State tab's badge shows: the questions moved out of the first run are listed on State, and they are not counted there. Each has
 * its own prompt on its pillar's page, and none of them holds a rank back. open is everything still to answer, for the list's own line.
 */
function interviewsLeft() {
  const js = journeyState(), added = js.finished ? js.steps.filter(st => !screenKnown(st, journeyCtx())) : [], left = js.finished ? chaptersLeft() : [], later = js.finished ? laterLeft() : [];
  // A level's chapter is due once that level is the household's next one, or is behind it: a chapter three ranks ahead is listed, not counted.
  const passed = left.length ? levelNow().passed : 0, nextN = (LVL.LEVELS.find(l => l.n > passed) || { n: Infinity }).n, due = left.filter(c => c.n <= nextN);
  return { js, added, left, later, due, open: (js.finished ? 0 : 1) + added.length + left.length + later.length, n: (js.finished ? 0 : 1) + added.length + due.length };
}
/** The screens asked after the first run, each with whether it has been answered: [{ st, known }]. */
function laterAll() { const c = journeyCtx(); return JN.later(c).map(st => ({ st, known: screenKnown(st, c) })); }
/** Those still to answer. They never hold a rank back: each makes a number the household's own. */
const laterLeft = () => laterAll().filter(x => !x.known).map(x => x.st);
/**
 * On a pillar's page: the questions of that pillar still to answer, one tap each. Health needs is offered on Health and on
 * Hygiene, since it sets a number on both.
 */
function askNote(pillar) {
  const mine = laterLeft().filter(st => st.pillar === pillar || (st.id === 'needs' && pillar === 'health'));
  if (!mine.length) return '';
  return `<section class="tp-ask" aria-label="${plural(mine.length, 'short question')} for ${esc(TP_NAME[pillar])}: ${esc(mine.map(st => st.short).join(', '))}."><span class="mono">${mine.length === 1 ? 'One short question makes' : `${mine.length} short questions make`} this page yours</span>
      <span class="tp-ask-b">${mine.map(st => `<button class="chip" type="button" data-act="journey" data-v="${st.id}">${esc(st.short)}<i aria-hidden="true">›</i></button>`).join('')}</span></section>`;
}
/**
 * State: everything the app knows about the household, at one look. Each tile is one thing it knows, says where that stands, and
 * opens the place to change it. The interviews are here too. Settings and backup are behind the button at the top.
 */
function viewYou() {
  const s = S.settings, items = live(), t = C.totals(items), f = NEED.fit(s), cl = s.climate, a = (s.situation || {}).answers || {};
  const iv = interviewsLeft(), devs = devsOf(), own = ownUse();
  const tile = (act, icon, title, value, sub, known, v, cls, say) => `<button class="st-tile${known ? ' known' : ''}${cls ? ' ' + cls : ''}" type="button" data-act="${act}"${v ? ` data-v="${v}"` : ''} aria-label="${esc(title)}: ${esc(say || value)}. ${esc(sub)}. Change it."><span class="st-ico">${svg(icon)}</span><span class="mono">${esc(title)}</span><b>${esc(value)}</b><small>${esc(sub)}</small><i class="st-dot" aria-hidden="true"></i></button>`;
  const fitAll = f.of > 0 && f.fitted === f.of && f.petsFitted === f.petsOf;
  const home = { highrise: 'Condo or flat', landed: 'Landed house', other: 'Other home' }[a.homeType];
  const hold = HOLD.read(s), fillL = (x => x.drink + x.wash)(fillLeft(hold.fill)), limSet = C.num(s.storeL) !== null;
  // Each thing the app can be told about says how far its questions are answered. A place also says its level.
  const said = p => `${p.done} of ${p.total} answered`, full = p => p.total > 0 && p.done >= p.total;
  const hp = aboutProgress('home'), pp = aboutProgress('house'), lp = aboutProgress('plan'), levels = thingsNow();
  // A figure of the home: what it is like outside, the water it can hold, the power it uses. Each opens the place to change it.
  const fig = (act, icon, title, value, sub, known, short, word) => `<button class="st-fig${known ? ' known' : ''}" type="button" data-act="${act}" aria-label="${esc(title)}: ${esc(value)}. ${esc(sub)}. Change it.">${svg(icon)}<b>${esc(short)}</b><small>${esc(word)}</small></button>`;
  const place = p => { const pr = aboutProgress(p.id), T = levels.find(x => x.id === p.id);
    return `<button class="st-tile st-place${full(pr) ? ' known' : ''}" type="button" data-act="about" data-v="${esc(p.id)}" aria-label="${esc(KIND_NAME[p.kind])}: ${esc(p.name)}.${T ? ` Level ${T.level}.` : ''} ${said(pr)}. Open it."><span class="st-ico">${thingIcon(p.id)}</span><span class="mono">${esc(KIND_NAME[p.kind])}</span><b>${esc(p.name)}</b>${T ? `<small>Level ${T.level}</small>` : ''}<i class="st-dot" aria-hidden="true"></i></button>`; };
  // Under the title, the one thing the app is still guessing about this household that matters most, and the way to settle it.
  const dx = !cl ? ['Climate not set, so your water figure is a guess', 'Set it', 'fit', ''] : !limSet ? ['How much water your home can hold is assumed', 'Say it', 'hold', '']
    : !fitAll ? ['Food and water are standard figures, not yours', 'Fit them', 'fit', ''] : !full(hp) ? ['Your home still has questions open', 'Answer', 'about', 'home']
    : !full(lp) ? ['Your plan to leave still has questions open', 'Answer', 'about', 'plan'] : !full(pp) ? ['There is more to say about your household', 'Answer', 'about', 'house'] : null;
  let h = `<div class="st-head"><h2 class="sect">Current state</h2><a class="btn small" href="#more">${svg(COG_ICON, ' width="18" height="18"')}Settings</a></div>
    ${dx ? `<button class="st-dx" type="button" data-act="${dx[2]}"${dx[3] ? ` data-v="${dx[3]}"` : ''} aria-label="${esc(dx[0])}. ${dx[1]}."><span class="st-dx-t"><span class="mono">What the app is guessing</span><b>${esc(dx[0])}</b></span><span class="st-dx-go">${dx[1]} ›</span></button>`
      : '<p class="st-dx ok" role="note"><span class="st-dx-t"><span class="mono">Nothing guessed</span><b>The app knows what it needs about you</b></span></p>'}
    <h3 class="mono st-sect">People</h3>
    <div class="st-grid">
      ${tile('fit', ICON.you, 'People and pets', whoText(s), fitAll ? 'figures fitted to you' : f.fitted || f.petsFitted ? `${f.fitted} of ${plural(f.of, 'adult')} fitted` : 'standard figures', fitAll)}
      ${tile('about', ICON.papers, 'About you', full(pp) ? 'All answered' : 'More to answer', 'health, skills, money, pets', full(pp), 'house', '', said(pp))}
      ${(d => tile('journey', ICON.meds, 'Health needs', Number.isFinite(d.days) ? `${fmtDays(d.days)} ${fmtDays(d.days) === '1' ? 'day' : 'days'}` : 'Nothing runs out', d.est ? 'no pharmacy, no tap · an estimate' : 'no pharmacy, no tap', !d.est && !d.open.length, 'needs'))(healthDays().n)}
      ${(k => tile('cards', ICON.papers, 'Medical cards', k ? plural(k, 'card') : 'None', k ? 'for a clinic or a rescuer to read' : 'optional', k > 0))(cardsAll().length)}
    </div>
    <h3 class="mono st-sect">Places</h3>
    <div class="st-home${full(hp) ? ' known' : ''}">
      <button class="st-home-h" type="button" data-act="about" data-v="home" aria-label="Home: ${esc(home || 'Not described')}. ${said(hp)}. Open it."><span class="st-ico">${svg(ICON.home)}</span><span class="st-home-t"><span class="mono">Home</span><b>${esc(home || 'Not described')}</b></span><i class="st-dot" aria-hidden="true"></i></button>
      <div class="st-figs">
        ${fig('fit', CLIM_ICON[cl && CLIM_ICON[cl.id] ? cl.id : 'tropic'], 'Climate', cl ? `${n0(cl.hotC)}° by day, ${n0(cl.rh)}% humid` : 'Not set', cl ? (cl.id === 'auto' ? `from your location${C.num(cl.altM) !== null ? `, ${n0(cl.altM)} m up` : ''}` : (NEED.CLIMATES.find(k => k.id === cl.id) || { name: 'your own figures' }).name.toLowerCase()) : 'needed for your water figure', !!cl, cl ? `${n0(cl.hotC)}° · ${n0(cl.rh)}%` : 'Not set', 'climate')}
        ${fig('hold', AREA_ICON.water, 'Water you can hold', `${n0(storeLimit())} L${fillL > 0 ? ` · +${n0(fillL)} L` : ''}`, !limSet ? 'assumed: say what fits' : hold.fill === null ? 'stored; say what you could fill' : fillL > 0 ? 'stored, and to fill when a cut is coming' : 'stored; nothing to fill', limSet && hold.fill !== null, `${n0(storeLimit())} L${fillL > 0 ? ` +${n0(fillL)}` : ''}`, limSet ? 'water it holds' : 'water, assumed')}
        ${fig('poweruse', AREA_ICON.power, 'Power you use', `${n0(C.powerFor(s, false))} Wh a day`, devs.length ? plural(devs.length, 'device') + ' listed' : own ? 'your own figure' : 'phones and one light', devs.length > 0 || own > 0, `${n0(C.powerFor(s, false))} Wh`, 'power a day')}
      </div>
    </div>
    <div class="st-grid">
      ${placeList().slice(1).map(place).join('')}
      <button class="st-tile st-add" type="button" data-act="places" aria-label="Places: ${plural(s.locations.length, 'location')} in all. Add a place, or say what each one is.">
        <span class="st-ico">${svg('<path d="M12 5v14M5 12h14"/>')}</span><span class="mono">Places</span><b>Add a place</b><small>${plural(s.locations.length, 'location')} in all</small></button>
    </div>
    <h3 class="mono st-sect">Plan</h3>
    <div class="st-grid">
      ${tile('about', ICON.place, 'Your plan', full(lp) ? 'All answered' : 'More to answer', 'when to leave, where to meet, what you leave with', full(lp), 'plan', 'wide', said(lp))}
    </div>`;
  // The interviews: what is left to answer, then the way back into each.
  const dots = (done, total) => `<span class="dots">${Array.from({ length: Math.min(12, total) }, (_, i) => `<i class="${i < Math.round(done / total * Math.min(12, total)) ? 'on' : ''}"></i>`).join('')}</span>`;
  const row = (attrs, label, title, extra) => `<button class="snap" ${attrs}><span class="snap-t"><span class="mono">${label}</span><b>${esc(title)}</b>${extra || ''}</span><i aria-hidden="true">›</i></button>`;
  let ivs = '<div class="st-ivs">';
  if (!iv.js.finished) ivs += row(`data-act="journey" aria-label="Interview: the first run. ${iv.js.done} of ${plural(iv.js.steps.length, 'step')} done."`, 'Interview · first run', iv.js.done ? 'Continue setting up' : 'Set up your household', dots(iv.js.done, iv.js.steps.length || 1));
  if (iv.added.length) ivs += row(`data-act="journey" aria-label="Interview: ${plural(iv.added.length, 'new step')}. ${esc(iv.added[0].title)}"`, 'Interview · new', iv.added[0].title);
  for (const c of iv.left) ivs += row(`data-act="chapter" data-v="${c.n}" aria-label="Interview: ${esc(c.title)}. ${c.left} of ${plural(c.total, 'step')} left."`, 'Interview', c.title, dots(c.total - c.left, c.total));
  for (const c of Object.values(JN.CHAPTERS)) if (!iv.left.some(x => x.n === c.n) && iv.js.finished) ivs += row(`data-act="chapter" data-v="${c.n}" aria-label="Interview: ${esc(c.title)}. Answered. Open it."`, 'Answered', c.title);
  for (const x of iv.js.finished ? laterAll() : []) ivs += row(`data-act="journey" data-v="${x.st.id}" aria-label="${esc(x.st.short)}: ${x.known ? 'answered. Open it.' : 'one short question, not answered yet.'}"`, x.known ? 'Answered' : 'To answer', x.st.short);
  if (iv.js.finished) ivs += row('data-act="journey" data-v="done" aria-label="Your first-run answers. Open them."', 'Answered', 'Your first-run answers');
  h += fold('ivs', 'Interviews', iv.n ? `${iv.n} to finish` : iv.open ? `${iv.open} open` : 'answered', ivs + '</div>');
  return h;
}

// ---------- view: Supplies ----------
function filtered() {
  const f = S.f, q = f.q.trim().toLowerCase();
  const list = live().filter(it => {
    if (it.area === 'kit') return false;                         // gear is on its own tab
    if (f.area && uiArea(it.area) !== f.area) return false;
    if (f.loc && it.location !== f.loc) return false;
    if (q && ![it.name, it.brand, it.model, it.notes, it.barcode, it.category].join(' ').toLowerCase().includes(q)) return false;
    if (f.st === 'draft') return C.missing(it).length > 0;
    if (f.st === 'uncounted') return !it.confirmed;
    if (f.st === 'low') return isLow(it);
    if (f.st === 'estimate') return it.area === 'food' && C.num(it.kcal) !== null && !['LABEL', 'ONLINE', 'GENERIC'].includes(it.source);
    if (f.st === 'notlabel') return it.area === 'food' && C.num(it.kcal) !== null && it.source !== 'LABEL';
    if (f.st) return dueInfo(it).cls === f.st;
    return true;
  });
  const dueKey = it => C.nextDue(it).date || '9999';
  const sorters = {
    due: (a, b) => dueKey(a).localeCompare(dueKey(b)) || String(a.name).localeCompare(String(b.name)),
    name: (a, b) => String(a.name).localeCompare(String(b.name)),
    recent: (a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')),
  };
  return list.sort(sorters[f.sort] || sorters.due);
}

/**
 * The Gear board: every piece the household owns, by what it lets them do. The ten squares at the top are the snapshot:
 * lit where there is gear, dark where there is none. The toggle under them looks at one place at a time.
 */
function viewGear() {
  const f = S.f, s = S.settings, loc = s.locations.includes(f.gloc) ? f.gloc : '', b = GEAR.board(live(), loc), locs = s.locations.filter(l => b.byLoc[l]);
  const count = cap => (b.groups.find(g => g.cap === cap) || { items: [] }).items.length;
  const only = GEAR.CAP_IDS.includes(f.gcap) && count(f.gcap) > 0 ? f.gcap : '', onlyCap = GEAR.CAPS.find(c => c.id === only), groups = only ? b.groups.filter(g => g.cap === only) : b.groups;
  const covered = GEAR.CAPS.filter(c => count(c.id) > 0).length, pc = n => (b.total ? Math.round(n / b.total * 100) : 0);
  // The head of the tab is the tally: how much there is, how many of the ten jobs it covers, how much of it is known exactly and tried.
  return `<div class="ghero" role="img" aria-label="${plural(b.total, 'piece')} of gear${loc ? ` in ${esc(loc)}` : ''}. ${covered} of ${GEAR.CAPS.length} areas covered. ${b.exact} known exactly. ${b.tried} tried.">
      <div class="gh-n"><b>${b.total}</b><span class="mono">${b.total === 1 ? 'piece' : 'pieces'}${loc ? ` · ${esc(loc)}` : ''}</span></div>
      <div class="gh-m"><div class="gm"><span class="mono">Areas</span><span class="segs">${GEAR.CAPS.map(c => `<i style="--f:${count(c.id) ? 1 : 0}"></i>`).join('')}</span><b>${covered}/${GEAR.CAPS.length}</b></div>
        <div class="gm"><span class="mono">Exact</span><span class="bar"><i style="width:${pc(b.exact)}%"></i></span><b>${b.exact}</b></div>
        <div class="gm"><span class="mono">Tried</span><span class="bar"><i style="width:${pc(b.tried)}%"></i></span><b>${b.tried}</b></div></div></div>
    <div class="capgrid" role="group" aria-label="Gear by what it is for">${GEAR.CAPS.map(c => { const n = count(c.id);
      return n ? `<button class="capsq on${only === c.id ? ' sel' : ''}" data-act="gcap" data-v="${c.id}" aria-pressed="${only === c.id}" aria-label="${esc(c.label)}: ${plural(n, 'piece')}. ${only === c.id ? 'Showing only these. Tap to show all.' : 'Show only these.'}">${svg(GEAR.CAP_ICON[c.id])}<span>${esc(c.label)}</span><b>${n}</b></button>`
        : `<button class="capsq" data-act="gearadd" data-v="${c.id}" aria-label="${esc(c.label)}: nothing logged. Add some.">${svg(GEAR.CAP_ICON[c.id])}<span>${esc(c.label)}</span><b>${n}</b></button>`; }).join('')}</div>
    ${locs.length > 1 ? `<span class="locbar" aria-hidden="true">${locs.map((l, i) => `<i class="lb${i % 4}${loc && loc !== l ? ' dim' : ''}" style="flex:${b.byLoc[l]}"></i>`).join('')}</span>` : ''}
    ${b.all ? `<div class="chiprow" role="group" aria-label="Where it is kept"><button class="chip" data-act="gloc" data-v="" aria-pressed="${!loc}">All<b>${b.all}</b></button>${locs.map(l => `<button class="chip" data-act="gloc" data-v="${esc(l)}" aria-pressed="${loc === l}">${esc(l)}<b>${b.byLoc[l]}</b></button>`).join('')}</div>` : ''}
    <div class="actions start"><button class="btn primary small" data-act="chapter" data-v="45">${b.all ? 'Gear sweep' : 'Start the gear sweep'}</button><button class="btn small" data-act="intake">Import a list</button></div>
    ${loc || only ? '' : cellsStrip()}
    ${f.gfrom && TP_NAME[f.gfrom] ? `<a class="backlink backbar mono" href="#${f.gfrom}">‹ Back to ${esc(TP_NAME[f.gfrom])}</a>` : ''}${only ? `<div class="gfilter"><span class="mono">Only ${esc(onlyCap.label)}</span><button class="btn small" data-act="gearadd" data-v="${only}">+ Add ${esc(onlyCap.label.toLowerCase())} gear</button><button class="link" data-act="gcap" data-v="${only}">Show all</button></div>` : ''}
    ${groups.map(g => `<h2 class="sect gcap">${svg(GEAR.CAP_ICON[g.cap] || GEAR.CAP_ICON.other)}${esc(g.label)}<span>${g.items.length}</span></h2><ul class="rows">${g.items.map(rowHTML).join('')}</ul>`).join('')
      || `<p class="empty">${b.all ? 'No gear is kept here.' : 'No gear is logged yet. The sweep takes it one area at a time: tap what you own.'}</p>`}`;
}

/**
 * The board at the head of Water, Food and Power: how much there is, how long it would last at home if everything stopped, and where
 * it is kept. A tap on a place shows only what is there. The days are for the whole home, so they show only with every place in view.
 */
/** The household's own figure for the power it uses at home in a cut, in Wh a day, or 0 when it has not given one. */
const ownUse = () => { const n = C.num(S.settings.useWh); return S.settings.useFrom !== 'devices' && !devsOf().length && n !== null && n > 0 ? n : 0; };
/** The devices the household has listed to run in a cut. */
const devsOf = () => (Array.isArray(S.settings.devices) ? S.settings.devices : []);

/** Sets the daily power figure: one number, with a small sum beside it for anyone who knows watts and hours. */
// ---------- fit to you ----------
// Who the household is and where it lives, so that its figures are worked out for it (js/needs.js) instead of taken from a rule.
const CLIM_ICON = {
  tropic: '<circle cx="9" cy="9" r="3.5"/><path d="M9 2v1.5M9 14.5V16M2 9h1.5M14.5 9H16M4.1 4.1l1 1M12.9 12.9l1 1M4.1 13.9l1-1M12.9 5.1l1-1"/><path d="M18.5 13s2.6 3 2.6 5a2.6 2.6 0 0 1-5.2 0c0-2 2.6-5 2.6-5z"/>',
  dry: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  mild: '<path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 11.1 3.5 3.5 0 0 0 7 18z"/>',
  cold: '<path d="M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5"/>',
};
const r10 = v => Math.round(v / 10) * 10, n2 = v => (Math.round(Number(v) * 100) / 100).toLocaleString(LOC, { maximumFractionDigits: 2 });
const petName = p => `${p.kind === 'dog' ? 'Dog' : 'Cat'} ${p.i + 1}`;

/**
 * The figures in view, for the settings as they would be: what the household needs a day, the number first. Behind a tap on each:
 * the working, how sure it is, and the standard figure it takes the place of.
 */
function fitFigures(d) {
  const f = NEED.fit(d), D = DEFAULT_SETTINGS, pp = C.peopleOf(d), g = f.figs, L = v => n1(v) + ' L', K = v => n0(r10(v)) + ' kcal';
  const unit = x => { const i = x.lastIndexOf(' '); return `${x.slice(0, i)} <i>${x.slice(i + 1)}</i>`; };      // the number big, its unit small
  const tile = (key, icon, big, label, fitted, std, body) => `<details class="fig" data-fig="${key}"><summary><span class="fig-ico">${svg(icon)}</span><span class="fig-main"><b>${unit(big)}</b><small>${label}</small></span>` +
    `<span class="fig-std${fitted ? '' : ' plain'}">${fitted ? `<small>standard</small>${std}` : 'standard'}</span><span class="fig-chev" aria-hidden="true">›</span></summary><div class="fig-body">${body}</div></details>`;
  const rows = list => `<div class="fig-rows">${list.map(([k, v]) => `<span><small>${k}</small><b>${v}</b></span>`).join('')}</div>`;
  const P = (h, text) => `<p><b>${h}</b> ${text}</p>`;
  const rest = f.of - f.fitted, left = rest > 0 && f.fitted ? ` ${plural(rest, 'adult')} still at the standard figure.` : '';

  const wFit = g.drinkL !== undefined, wOn = g.drinkL ?? D.drinkL, wOff = g.drinkHotL ?? D.drinkHotL, wMove = g.drinkMoveL ?? wOff;
  const turns = f.adults.map((a, i) => (a && a.turn ? `adult ${i + 1} about ${n1(a.turn.on / 1000)} L` : '')).filter(Boolean).join(', ');
  const water = tile('water', AREA_ICON.water, L(pp.water * wOn), 'water to drink', wFit, L(pp.water * D.drinkL),
    rows([['Power on', L(pp.water * wOn)], ['Power off', L(pp.water * wOff)], ['On the move', L(pp.water * wMove)]]) +
    (wFit ? P('Working.', `A body turns water over every day: more when it is bigger, male or active, and when the air is hot or humid. Here, on a normal day: ${turns}. About 85% of that is drunk or eaten. The body makes the rest.${left}`) +
        P('How sure.', 'Rough. Body, age and climate explain about half of the difference between people. Drink to thirst and keep urine pale. Never ration water. On the move it is on the low side for hours of walking in heat: walk early and late.')
      : P('Not fitted yet.', f.climate ? 'Fill in an adult above.' : 'Pick your climate above, and fill in an adult.')) +
    P('The standard figure.', '3 L a person, 4 L with the power off or on the move. It is the same for anyone anywhere.'));

  const kFit = g.kcalStandard !== undefined, kB = g.kcalSurvival ?? D.kcalSurvival, kS = g.kcalStandard ?? D.kcalStandard, kA = g.kcalActive ?? D.kcalActive, pr = g.proteinPerDay ?? D.proteinPerDay;
  const burns = f.adults.map((a, i) => (a ? `adult ${i + 1} ${n0(r10(a.bmr))} kcal` : '')).filter(Boolean).join(', ');
  const food = tile('food', AREA_ICON.food, K(pp.food * kS), 'food', kFit, K(pp.food * D.kcalStandard),
    rows([['Bare minimum', K(pp.food * kB)], ['Normal or Comfortable', K(pp.food * kS)], ['On the move', K(pp.food * kA)], ['Protein', n0(pp.food * pr) + ' g']]) +
    (kFit ? P('Working.', `What a body burns at rest, from weight, age and sex: ${burns}. Times how active the day is: 1.27 to get by, 1.53 for a light day at home, 2.0 for about six hours on foot with a pack. Protein is 0.83 g for each kg of body weight.${left}`) +
        P('How sure.', 'Good at rest: within about a tenth for most adults. How active you are is the bigger unknown. Bare minimum is for days, not weeks.')
      : P('Not fitted yet.', 'Fill in an adult above.')) +
    P('The standard figure.', '2,100 kcal an adult, 1,600 at Bare minimum, 2,700 on the move, and 60 g of protein: an average across a whole population.'));

  let pets = '';
  if (f.pets.length) {
    const pFit = g.petWaterEach !== undefined, pw = g.petWaterEach ?? D.petWaterEach;
    pets = tile('pets', AREA_ICON.pets, n2(f.pets.length * pw) + ' L', 'water for pets', pFit, n2(f.pets.length * D.petWaterEach) + ' L',
      (pFit ? rows(f.pets.filter(p => p.fit).map(p => [petName(p), `${n0(r10(p.fit.kcal))} kcal · ${n2(p.fit.waterL)} L`])) +
          P('Working.', `A pet’s resting need is 70 × its weight in kg to the power 0.75, in kcal. An adult dog eats 1.6 times that, an adult cat 1.2, a growing animal 2 to 3 times. Water is 60 ml for each kg${f.pets.some(p => p.fit && p.fit.hot) ? ', and half again in your heat' : ''}.`) +
          P('Pet food.', 'Divide the kcal in a pack by the kcal a day here. That is how many days one pack feeds that pet.') +
          P('How sure.', 'Rough: a starting point. Watch the animal’s weight and how fast the bowl empties. The extra for heat is an estimate.')
        : P('Not fitted yet.', 'Type a weight above.')) +
      P('The standard figure.', '0.3 L of water a pet.'));
  }
  return `<span class="mono">Your household, a day</span>${water}${food}${pets}`;
}

const WEATHER = 'https://archive-api.open-meteo.com/v1/archive';
/**
 * The climate where the phone is, read from three years of daily weather: the month that is hottest by day, and the altitude.
 * The position is rounded to about 10 km before it leaves the phone, and is not kept.
 */
async function fetchClimate(lat, lon) {
  const r1 = v => Math.round(v * 10) / 10, y = new Date().getFullYear();
  const ask = async daily => {
    const res = await fetch(`${WEATHER}?latitude=${r1(lat)}&longitude=${r1(lon)}&start_date=${y - 3}-01-01&end_date=${y - 1}-12-31&daily=${daily}&timezone=auto`);
    if (res.status === 400) return null;      // the service does not take one of those names
    if (!res.ok) throw new Error('weather ' + res.status);
    return res.json();
  };
  // Mean temperature and humidity when the service has them; the plain highs and lows if it does not take those names.
  const j = (await ask('temperature_2m_max,temperature_2m_mean,relative_humidity_2m_mean')) || (await ask('temperature_2m_max,temperature_2m_min'));
  const d = j && j.daily, c = d && NEED.climateFrom({ time: d.time, tmax: d.temperature_2m_max, tmean: d.temperature_2m_mean, tmin: d.temperature_2m_min, rh: d.relative_humidity_2m_mean });
  if (!c) throw new Error('no climate');
  return { ...c, altM: C.num(j.elevation) === null ? null : Math.max(0, Math.round(j.elevation)) };
}
/**
 * The rain where the phone is, from ten years of daily totals: for each month the average, a poor week, and the longest dry run
 * (water.js). The position is rounded to about 10 km before it leaves the phone, and is not kept.
 */
async function fetchRain(lat, lon) {
  const r1 = v => Math.round(v * 10) / 10, y = new Date().getFullYear();
  const res = await fetch(`${WEATHER}?latitude=${r1(lat)}&longitude=${r1(lon)}&start_date=${y - 10}-01-01&end_date=${y - 1}-12-31&daily=precipitation_sum&timezone=auto`);
  if (!res.ok) throw new Error('weather ' + res.status);
  const j = await res.json(), d = j && j.daily, st = d && WT.rainStats(d.time, d.precipitation_sum);
  if (!st) throw new Error('no rain');
  return { ...st, at: today() };
}
/** Asks the phone where it is, once, and reads the rain there. True when the figures were saved. */
async function pullRain() {
  if (!navigator.geolocation) { toast('This browser cannot give a location.'); return false; }
  toast('Finding where you are…');
  let pos;
  try { pos = await new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: false, timeout: 20000, maximumAge: 3600000 })); }
  catch (e) { toast(e && e.code === 1 ? 'Location is switched off for this app. Allow it in your browser settings.' : 'Could not find where you are.'); return false; }
  toast('Reading ten years of rain there…');
  try { S.settings.rain = await fetchRain(pos.coords.latitude, pos.coords.longitude); }
  catch (e) { toast(navigator.onLine === false ? 'You are offline. Try again with a connection.' : 'Could not reach the weather service. Try again later.'); return false; }
  return guard(saveSettings);
}
const PIN_ICON = '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>';

function openFit() {
  const s = S.settings, count = k => Math.max(0, Math.round(C.num(s[k]) || 0)), nP = { dog: count('dogs'), cat: count('cats') };
  // A working copy: nothing changes until Save.
  const w = {
    climate: s.climate ? { ...s.climate } : null,
    people: Array.from({ length: count('adults') }, (_, i) => ({ ...((s.people || [])[i] || {}) })),
    petsBy: Object.fromEntries(['dog', 'cat'].map(k => [k, Array.from({ length: nP[k] }, (_, i) => ({ ...(((s.petsBy || {})[k] || [])[i] || {}) }))])),
  };
  const draft = () => ({ ...s, climate: w.climate, people: w.people, petsBy: w.petsBy });
  const v = x => esc(x === undefined || x === null ? '' : x), young = p => C.num(p.age) !== null && C.num(p.age) >= 10 && C.num(p.age) < 18;
  openDlg(() => {
    const err = m => { const e = $('#fit-err', dlg); e.textContent = m || ''; e.hidden = !m; };
    // A figure opened for its working stays open while the answers above it change.
    const openFigs = new Set(), remember = () => { const box = $('#fit-out', dlg); if (box && box.children.length) { openFigs.clear(); box.querySelectorAll('details.fig[open]').forEach(e => openFigs.add(e.dataset.fig)); } };
    const out = () => {
      const d = draft(), f = NEED.fit(d);
      f.adults.forEach((a, i) => { const el = $('#fo-' + i, dlg); if (el) el.textContent = a ? `${n0(r10(a.kcal.home))} kcal · ${a.water ? n1(a.water.on) + ' L · ' : ''}${n0(a.protein)} g` : young(w.people[i]) ? 'Under 18: standard figure' : ''; });
      f.pets.forEach(p => { const el = $(`#fp-${p.kind}-${p.i}`, dlg); if (el) el.textContent = p.fit ? `${n0(r10(p.fit.kcal))} kcal · ${n2(p.fit.waterL)} L` : ''; });
      remember();
      $('#fit-out', dlg).innerHTML = fitFigures(d);
      openFigs.forEach(k => { const e = dlg.querySelector(`details.fig[data-fig="${k}"]`); if (e) e.open = true; });
    };
    // The climate from the phone's own location, when it has one and is online. The tiles stay as the way to do it by hand.
    let locMsg = '', locBad = false;
    const say = (m, bad) => { locMsg = m || ''; locBad = !!bad; const e = $('#fit-loc', dlg); if (e) { e.textContent = locMsg; e.hidden = !locMsg; e.classList.toggle('bad', locBad); } };
    const locate = async () => {
      if (!navigator.geolocation) return say('This browser cannot give a location. Pick a climate below.', true);
      say('Finding where you are…');
      let pos;
      try { pos = await new Promise((res, rej) => navigator.geolocation.getCurrentPosition(res, rej, { enableHighAccuracy: false, timeout: 20000, maximumAge: 3600000 })); }
      catch (e) { return say(e && e.code === 1 ? 'Location is switched off for this app. Allow it in your browser, or pick a climate below.' : 'Could not find where you are. Pick a climate below.', true); }
      say('Reading the climate there…');
      try {
        const c = await fetchClimate(pos.coords.latitude, pos.coords.longitude);
        w.climate = { id: 'auto', hotC: c.hotC, rh: c.rh ?? (w.climate ? C.num(w.climate.rh) : null), meanC: c.meanC, altM: c.altM, month: c.month };
        locMsg = c.rh === null ? 'Temperature filled in. Humidity was not available: type it.' : ''; locBad = false;
        if (dlg.querySelector('.dlg.fit')) paint();
      } catch (e) { say(navigator.onLine === false ? 'You are offline. Pick a climate below.' : 'Could not reach the weather service. Pick a climate below.', true); }
    };
    const paint = () => {
      const c = w.climate, auto = !!c && c.id === 'auto';
      remember();
      dlg.innerHTML = `<div class="dlg fit"><div class="dlg-head"><h2>Fit to you</h2><button class="btn small" type="button" data-x="close">Close</button></div>
        <span class="mono">Your climate</span>
        ${navigator.geolocation ? `<button class="btn locbtn${auto ? ' on' : ''}" type="button" data-x="locate">${svg(PIN_ICON)}${auto ? 'From your location' : 'Use my location'}</button>` : ''}
        <p class="note floc${locBad ? ' bad' : ''}" id="fit-loc"${locMsg ? '' : ' hidden'}>${esc(locMsg)}</p>
        ${auto ? `<p class="note">The hottest month where you are is ${new Date(2024, (C.num(c.month) || 1) - 1, 1).toLocaleDateString(LOC, { month: 'long' })}${C.num(c.altM) !== null ? `, and you are ${n0(c.altM)} m above the sea` : ''}. Your position was rounded to about 10 km, sent once, and not kept. Weather data by Open-Meteo.com.</p>` : ''}
        <div class="ftiles" role="group" aria-label="Your climate">${NEED.CLIMATES.map(k => `<button class="ftile" type="button" data-clim="${k.id}" aria-pressed="${!!c && c.id === k.id}"><span class="ft-ico">${svg(CLIM_ICON[k.id])}</span><b>${esc(k.name)}</b></button>`).join('')}</div>
        ${c ? `<div class="fclim"><label class="f">A hot day, °C<input id="ft-hot" type="number" inputmode="decimal" min="-20" max="50" step="1" value="${v(c.hotC)}"></label><label class="f">Humidity, %<input id="ft-rh" type="number" inputmode="decimal" min="5" max="100" step="5" value="${v(c.rh)}"></label></div>` : ''}
        <span class="mono">Adults</span>
        ${w.people.map((p, i) => `<div class="fper"><div class="fper-h"><b>Adult ${i + 1}</b><span class="fper-out" id="fo-${i}"></span></div>
          <div class="fper-in"><div class="seg" role="group" aria-label="Adult ${i + 1}, sex">${[['m', 'Male'], ['f', 'Female']].map(([id, label]) => `<button type="button" data-sex="${id}" data-i="${i}" aria-pressed="${p.sex === id}">${label}</button>`).join('')}</div>
            <label class="f">Age<input type="number" inputmode="numeric" min="10" max="110" step="1" data-pa="${i}" value="${v(p.age)}" aria-label="Adult ${i + 1}, age"></label>
            <label class="f">Weight, kg<input type="number" inputmode="decimal" min="30" max="300" step="0.5" data-pk="${i}" value="${v(p.kg)}" aria-label="Adult ${i + 1}, weight in kg"></label></div>
          ${p.sex === 'f' ? `<div class="chips">${[['preg', 'Pregnant'], ['nurse', 'Breastfeeding']].map(([id, label]) => `<button class="chip" type="button" data-st="${id}" data-i="${i}" aria-pressed="${p.state === id}">${label}</button>`).join('')}</div>` : ''}</div>`).join('')}
        ${['dog', 'cat'].some(k => nP[k]) ? '<span class="mono">Pets</span>' : ''}
        ${['dog', 'cat'].map(k => w.petsBy[k].map((p, i) => `<div class="fper"><div class="fper-h"><b>${petName({ kind: k, i })}</b><span class="fper-out" id="fp-${k}-${i}"></span></div>
          <div class="fper-in pet"><label class="f">Weight, kg<input type="number" inputmode="decimal" min="0.3" max="120" step="0.1" data-wk="${k}:${i}" value="${v(p.kg)}" aria-label="${petName({ kind: k, i })}, weight in kg"></label>
            <div class="seg" role="group" aria-label="${petName({ kind: k, i })}, age">${NEED.PET_STAGES[k].map(([id, label]) => `<button type="button" data-stage="${id}" data-pet="${k}:${i}" aria-pressed="${(p.stage || 'adult') === id}">${label}</button>`).join('')}</div></div></div>`).join('')).join('')}
        <button class="link" type="button" data-x="who">Change who lives here</button>
        <div id="fit-out" class="fit-out"></div>
        <p class="note">Kept on your devices. Clear a box to go back to the standard figure. Any figure can still be changed under Rations and rules.</p>
        <p class="err" id="fit-err" hidden></p>
        <div class="dlg-foot"><button class="btn primary grow" type="button" data-x="save">Save</button></div></div>`;
      out();
    };
    paint();
    dlg.oninput = e => {
      const t = e.target, n = C.num(t.value), set = (o, k) => { if (n === null) delete o[k]; else o[k] = n; };
      if (t.id === 'ft-hot' && w.climate) { const c = w.climate, old = C.num(c.hotC); if (C.num(c.meanC) !== null && old !== null && n !== null) c.meanC = Math.round((c.meanC + n - old) * 10) / 10; c.hotC = n; }      // a climate read from records keeps its gap between high and mean
      else if (t.id === 'ft-rh' && w.climate) w.climate.rh = n;
      else if (t.dataset.pa !== undefined) set(w.people[+t.dataset.pa], 'age');
      else if (t.dataset.pk !== undefined) set(w.people[+t.dataset.pk], 'kg');
      else if (t.dataset.wk) { const [k, i] = t.dataset.wk.split(':'); set(w.petsBy[k][+i], 'kg'); }
      else return;
      err(''); out();
    };
    dlg.onclick = async e => {
      const b = e.target.closest('button'), x = b && b.dataset;
      if (!x) return;
      if (x.x === 'close') return dlg.close();
      if (x.x === 'who') { dlg.close(); return openJourney('who'); }
      if (x.x === 'locate') return locate();
      if (x.clim) { const k = NEED.CLIMATES.find(c => c.id === x.clim); w.climate = w.climate && w.climate.id === k.id ? null : { id: k.id, hotC: k.hotC, rh: k.rh }; return paint(); }
      if (x.sex) { const p = w.people[+x.i]; if (p.sex === x.sex) delete p.sex; else p.sex = x.sex; if (p.sex !== 'f') delete p.state; return paint(); }
      if (x.st) { const p = w.people[+x.i]; if (p.state === x.st) delete p.state; else p.state = x.st; return paint(); }
      if (x.stage) { const [k, i] = x.pet.split(':'); w.petsBy[k][+i].stage = x.stage; return paint(); }
      if (x.x !== 'save') return;
      if (w.climate && (C.num(w.climate.hotC) === null || C.num(w.climate.rh) === null)) return err('Type a hot day’s temperature and the humidity.');
      for (const [i, p] of w.people.entries()) {
        const any = p.sex || C.num(p.age) !== null || C.num(p.kg) !== null;
        if (any && !young(p) && !NEED.personOk(p)) return err(`Adult ${i + 1}: pick a sex, and type an age and a weight in kg. Or clear them to keep the standard figure.`);
      }
      for (const k of ['dog', 'cat']) for (const [i, p] of w.petsBy[k].entries()) {
        if (C.num(p.kg) !== null && !NEED.pet(k, p, null)) return err(`${petName({ kind: k, i })}: type its weight in kg, from 0.3 to 120.`);
      }
      s.climate = w.climate ? { id: w.climate.id || '', hotC: C.num(w.climate.hotC), rh: C.num(w.climate.rh), ...(w.climate.id === 'auto' ? Object.fromEntries(['meanC', 'altM', 'month'].filter(k => C.num(w.climate[k]) !== null).map(k => [k, C.num(w.climate[k])])) : {}) } : null;
      s.people = w.people.map(p => (NEED.personOk(p) ? { sex: p.sex, age: C.num(p.age), kg: C.num(p.kg), ...(p.sex === 'f' && p.state ? { state: p.state } : {}) } : young(p) ? { age: C.num(p.age) } : {}));
      s.petsBy = Object.fromEntries(['dog', 'cat'].map(k => [k, w.petsBy[k].map(p => (C.num(p.kg) !== null ? { kg: C.num(p.kg), stage: p.stage || 'adult' } : {}))]));
      const before = LVL.assess(levelChecks()).passed;
      applyFit(true);
      if (!(await guard(saveSettings))) return;
      // The rank is measured with the fitted figures, so it can move. Say so, and why.
      const after = LVL.assess(levelChecks()).passed, rank = LVL.rankOf(after).name;
      dlg.close(); refresh();
      toast(!s.fit ? 'Back to the standard figures.' : after < before ? `Fitted to you. You need more than the standard figures, so your rank is now ${rank}.` : after > before ? `Fitted to you. You need less than the standard figures: your rank is now ${rank}.` : 'Fitted to you.');
    };
  });
}

// ---------- power you use in a cut ----------
/** Days of stored power at home with everything off, at one posture. null when no stored power is logged. */
const powerDays = posture => { const d = (stopDays({ posture }).find(x => x.id === 'power') || {}).days; return d === null || d === undefined ? null : d; };
const PLUG = '<path d="M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0zM12 16v5"/>';
/**
 * What the mains socket costs, at the first level of cutting back where a wall-plug device runs: { pos, at (that level in a
 * word, '' at Bare minimum), idle (Wh a day), hours, saver (the device that would save the most on USB or DC, or null) }. Null
 * when nothing listed runs from a wall plug.
 */
function socketNow() {
  const s = S.settings, pos = C.KEEP.find(p => C.idleWh(s, p) > 0);
  return pos ? { pos, at: pos === 'bare' ? '' : (DEV.KEEPS.find(k => k[0] === pos) || ['', ''])[1], idle: C.idleWh(s, pos), hours: C.socketHours(s, pos), saver: C.usbSaver(s, DEV.DC_KINDS, pos) } : null;
}
const KEEP_NOTE = { bare: 'On whatever happens. It counts toward your rank.', basic: 'Off at Bare minimum.', comfort: 'On only when Comfortable.' };
/** What a listed device is set to, in a few words: 58 W × 8 h, or the Wh a day it was given outright. */
const devSpec = d => { const duty = C.dutyOf(d.kind, S.settings) ?? C.num(d.duty); return (C.num(d.wh) !== null ? `${n0(d.wh)} Wh a day` : `${n0(d.w)} W × ${n1(d.h)} h${duty !== null ? ` × ${Math.round(duty * 100)}%` : ''}`) + (d.usb ? ' · USB or DC' : ''); };

/**
 * The devices the household would run in a cut. The picture first: how many days its stored power lasts at each level of
 * cutting back. Then what runs, and tiles to add from. With no devices listed, one figure can be typed instead.
 */
function openPowerUse(at) {
  const s = S.settings;
  // Opened from the Loads page it goes straight to one thing and closes when that is done: a device, a new one of a kind, the
  // socket's own cost, or the sun on the panel.
  const solo = !!at, kind0 = at && at.add ? DEV.kindOf(at.add) : null, dev0 = at && at.dev ? devsOf().find(d => d.id === at.dev) : null;
  let edit = dev0 ? { ...dev0 } : kind0 ? { id: uid(), kind: kind0.id, name: kind0.id === 'other' ? '' : kind0.name, w: kind0.w, h: kind0.h, n: 1, keep: kind0.keep, usb: !!kind0.usb, est: kind0.w !== null } : at && at.idle ? { idle: true } : at && at.sun ? { sun: true } : null;      // the device being added or changed; null while the list is shown
  openDlg(() => {
    const el = id => $('#' + id, dlg), err = (id, m) => { const e = el(id); if (e) { e.textContent = m || ''; e.hidden = !m; } };
    // The rank counts the devices kept on at Bare minimum, so saving one can move it. Say so.
    const rankNow = () => LVL.assess(levelChecks()).passed;
    const store = async (msg, before) => {
      const ok = await guard(saveSettings);
      if (!ok) return false;
      const after = rankNow();
      refresh(); toast(msg + (after < before ? ` It counts toward your rank: now ${LVL.rankOf(after).name}.` : after > before ? ` Your rank is now ${LVL.rankOf(after).name}.` : ''));
      return true;
    };
    const list = () => {
      const devs = devsOf(), own = ownUse(), pos = WT.postureOf(s), at = C.KEEP.indexOf(pos), own0 = C.num(s.idleW) !== null, sock = socketNow(), saver = sock && sock.saver;
      const rows = DEV.KEEPS.map(([id, name]) => ({ id, name, wh: C.powerFor({ ...s, posture: id }, false), days: powerDays(id) }));
      const top = Math.max(0.0001, ...rows.map(r => r.days || 0)), logged = rows.some(r => r.days !== null);
      dlg.innerHTML = `<div class="dlg puse"><div class="dlg-head"><h2>Power you use in a cut</h2><button class="btn small" type="button" data-x="close">Close</button></div>
        <span class="mono">Days your stored power lasts</span>
        <div class="pladder" role="img" aria-label="${rows.map(r => `${r.name}: ${r.days === null ? 'no stored power logged' : readDays(r.days) + ' days'} at ${n0(r.wh)} Wh a day`).join('. ')}. Your household is set to ${rows[Math.max(0, at)].name}.">
          ${rows.map(r => `<div class="pl-row${r.id === pos ? ' now' : ''}"><span class="mono">${r.name}</span><span class="bar"><i style="width:${r.days === null ? 0 : Math.max(2, Math.round(r.days / top * 100))}%"></i></span><b>${readDays(r.days)} d</b><small>${n0(r.wh)} Wh</small></div>`).join('')}</div>
        ${logged ? '' : '<p class="note">Log a power bank or a power station to see days.</p>'}
        <span class="mono">What runs</span>
        <ul class="pdevs"><li class="pdev fixed"><span class="pd-ico">${svg(AREA_ICON.power)}</span><span class="pd-main"><b>Phones and one light</b><small>always on</small></span><b class="pd-wh">${n0(C.powerFloor(s))} Wh</b></li>
          ${devs.map(d => { const off = Math.max(0, C.KEEP.indexOf(d.keep)) > at, n = Math.max(1, Math.round(C.num(d.n) || 1)), keep = (DEV.KEEPS.find(k => k[0] === d.keep) || DEV.KEEPS[1])[1];
            return `<li><button class="pdev${off ? ' off' : ''}" type="button" data-dev="${esc(d.id)}" aria-label="${esc(d.name)}${n > 1 ? `, ${n} of them` : ''}: ${n0(C.deviceWh(d, s))} Wh a day, kept on at ${keep}${off ? ', so off now' : ''}. Change it."><span class="pd-ico">${svg(DEV.kindOf(d.kind).icon)}</span>
              <span class="pd-main"><b>${esc(d.name)}${n > 1 ? ` × ${n}` : ''}</b><small>${esc(devSpec(d))} · ${keep}${d.est ? ' · typical' : ''}</small></span><b class="pd-wh">${n0(C.deviceWh(d, s))} Wh</b><i aria-hidden="true">›</i></button></li>`; }).join('')}
          ${devs.some(d => !d.usb) ? `<li><button class="pdev idle" type="button" data-x="idle" aria-label="Making mains power: ${n0(C.idleWh(s))} Wh a day. Your station's socket burns ${n0(C.idleW(s))} watts for the ${n1(C.socketHours(s))} hours it is on${own0 ? '' : ', a typical figure'}. Change it."><span class="pd-ico">${svg(PLUG)}</span>
              <span class="pd-main"><b>Making mains power</b><small>${n0(C.idleW(s))} W × ${n1(C.socketHours(s))} h socket on${own0 ? '' : ' · typical'}</small></span><b class="pd-wh">${n0(C.idleWh(s))} Wh</b><i aria-hidden="true">›</i></button></li>` : ''}</ul>
        ${saver ? `<p class="note pnudge">${svg(TP_ICON.sun)}<span>On USB or DC, ${esc(saver.d.name)} would save <b>${n0(saver.save)} Wh</b> a day${sock.at ? ` at ${esc(sock.at)}` : ''}.</span></p>` : ''}
        <span class="mono">Add a device</span>
        <div class="ptiles">${DEV.KINDS.map(k => `<button class="ptile" type="button" data-add="${k.id}">${svg(k.icon)}<b>${esc(k.name)}</b></button>`).join('')}</div>
        ${devs.length ? '' : `<span class="mono">Or type one figure</span>
          <div class="pownrow"><label class="f">Wh a day, for everything<input id="pu-wh" type="number" inputmode="decimal" min="0" step="1" placeholder="${n0(C.powerFloor({ ...s, posture: 'bare' }))}" value="${esc(own || '')}" aria-describedby="pu-err"></label>
            ${own ? '<button class="btn small" type="button" data-x="clear">Clear</button>' : ''}<button class="btn" type="button" data-x="save">Save</button></div>
          <p class="err" id="pu-err" hidden></p>`}
        <div class="dlg-foot"><button class="btn primary grow" type="button" data-x="close">Done</button></div></div>`;
    };
    const out = () => {
      const o = el('pd-out');
      if (o && edit) o.innerHTML = `<b>${n0(C.deviceWh(edit, s))} Wh</b><span>a day from your stored power${edit.usb ? '' : ', with the 10% a wall plug loses. The socket itself is counted once, in the list'}</span>`;
    };
    const editor = () => {
      const d = edit, k = DEV.kindOf(d.kind), isNew = !devsOf().some(x => x.id === d.id), kwh = C.num(d.wh) !== null ? Math.round(d.wh * 365 / 100) / 10 : '';
      dlg.innerHTML = `<div class="dlg puse pedit"><div class="dlg-head"><span class="thg-h"><span class="th-ico">${svg(k.icon)}</span><h2>${esc(isNew ? k.name : d.name)}</h2></span><button class="btn small" type="button" data-x="back">Back</button></div>
        <div class="pd-out" id="pd-out" role="status"></div>
        <label class="f">Name<input id="pd-name" type="text" maxlength="40" value="${esc(d.name)}"></label>
        <div class="grid2"><label class="f">Watts<input id="pd-w" type="number" inputmode="decimal" min="0" step="1" value="${esc(val(d.w))}"></label>
          <label class="f">Hours a day<input id="pd-h" type="number" inputmode="decimal" min="0" max="24" step="0.5" value="${esc(val(d.h))}"></label></div>
        ${k.kwh ? `<label class="f">Or kWh a year, from its energy label<input id="pd-kwh" type="number" inputmode="decimal" min="0" step="1" value="${esc(kwh)}"></label>` : ''}
        <label class="f">How many<input id="pd-n" type="number" inputmode="numeric" min="1" max="20" step="1" value="${esc(Math.max(1, Math.round(C.num(d.n) || 1)))}"></label>
        <span class="mono">Keep it on at</span>
        <div class="seg keepseg" role="group" aria-label="Keep it on at">${DEV.KEEPS.map(([id, name]) => `<button type="button" data-keep="${id}" aria-pressed="${d.keep === id}">${name}</button>`).join('')}</div>
        <p class="note">${KEEP_NOTE[d.keep] || ''}</p>
        <span class="mono">It runs from</span>
        <div class="seg" role="group" aria-label="It runs from"><button type="button" data-usb="0" aria-pressed="${!d.usb}">Wall plug</button><button type="button" data-usb="1" aria-pressed="${!!d.usb}">USB or DC</button></div>
        <p class="note">${esc(k.note)}${k.cycles && C.num(d.wh) === null ? ` ${NEED.climateOf(s) ? 'In your climate' : 'Until your climate is set'}: ${Math.round(C.dutyOf(k.id, s) * 100)}% of its rated watts.` : ''}${d.est ? ' Correct it from the label, or from the watts your power station shows while it runs.' : ''}</p>
        <p class="err" id="pd-err" hidden></p>
        ${d.gear ? '<p class="note">From the fan in your gear. It leaves this list when the fan leaves your gear.</p>' : ''}
        <div class="dlg-foot">${isNew || d.gear ? '' : '<button class="btn small danger" type="button" data-x="remove">Remove</button>'}<button class="btn primary grow" type="button" data-x="keep">Save</button></div></div>`;
      out();
    };
    // The sun on the panel: the hours of full sun in a good day, the household's own or a typical figure.
    const suner = () => {
      const own = LD.sunOwn(s);
      dlg.innerHTML = `<div class="dlg puse pedit"><div class="dlg-head"><span class="thg-h"><span class="th-ico">${svg(TP_ICON.sun)}</span><h2>Sun on your panel</h2></span><button class="btn small" type="button" data-x="back">Back</button></div>
        <div class="pd-out" role="status"><b>${n1(LD.sunHours(s))} h</b><span>of full sun in a good day${own ? ' · your own figure' : ' · a typical figure'}</span></div>
        <div class="pidle" role="img" aria-label="Of the watts on a panel's label, the app counts ${Math.round(LD.PANEL_GIVES * 100)}% in good sun and ${Math.round(LD.PANEL_GIVES * LD.CLOUD_SHARE * 100)}% under heavy cloud.">${[[LD.PANEL_GIVES, 'Good sun'], [LD.PANEL_GIVES * LD.CLOUD_SHARE, 'Heavy cloud']].map(([v, nm]) => `<span class="mono">${nm}</span><span class="bar"><i style="width:${Math.round(v * 100)}%"></i></span><b>${Math.round(v * 100)}%</b>`).join('')}</div>
        <p class="note">A panel’s label is its watts in full sun on a test bench. In one test, folding panels gave 56 to 88% of it: the app counts ${Math.round(LD.PANEL_GIVES * 100)}%. Under heavy cloud a panel gives 10 to 25% of a sunny day: the app counts ${Math.round(LD.CLOUD_SHARE * 100)}%. Hours of full sun differ by place and season, from about 2 to 7 a day. All three are estimates.</p>
        <label class="f">Hours of full sun in a good day<input id="ps-h" type="number" inputmode="decimal" min="${LD.SUN_SPAN[0]}" max="${LD.SUN_SPAN[1]}" step="0.5" placeholder="${LD.SUN_H}" value="${own ? esc(s.sunH) : ''}"></label>
        <p class="err" id="ps-err" hidden></p>
        <div class="dlg-foot">${own ? '<button class="btn small" type="button" data-x="sun-clear">Use typical</button>' : ''}<button class="btn primary grow" type="button" data-x="sun-save">Save</button></div></div>`;
    };
    // The socket's own cost: the household's figure for its station, from the manual or from one run-down.
    const idler = () => {
      const mine = C.num(s.idleW), st = live().filter(i => i.area === 'power' && i.type === 'station' && (C.num(i.qty) || 0) > 0 && C.num(i.cap) !== null), cap = st.length === 1 ? C.whStored(st[0]) : '';
      dlg.innerHTML = `<div class="dlg puse pedit"><div class="dlg-head"><span class="thg-h"><span class="th-ico">${svg(PLUG)}</span><h2>Making mains power</h2></span><button class="btn small" type="button" data-x="back">Back</button></div>
        <div class="pd-out" role="status"><b>${n0(C.idleW(s))} W</b><span>burned for every hour the mains socket is on${mine === null ? ' · a typical figure' : ' · your own figure'}</span></div>
        <div class="pidle" role="img" aria-label="In one test a 34 watt light got 60% of a station's stored power, and a 380 watt load got 86%. The smaller the device, the more the socket costs.">${[[34, 'A 34 W light'], [380, 'A 380 W load']].map(([w, nm]) => { const sh = Math.round(w / (w / C.AC_EFF + C.idleW(s)) * 100); return `<span class="mono">${nm}</span><span class="bar"><i style="width:${sh}%"></i></span><b>${sh}%</b>`; }).join('')}</div>
        <p class="note">A power station burns a few watts for every hour its mains socket is on, whatever is plugged in. Small devices lose the most. Three tested stations burned about ${C.IDLE_SPAN[0]}, ${C.IDLE_EST} and ${C.IDLE_SPAN[1]} W. Yours is in its manual as idle or no-load power.</p>
        <label class="f">Idle watts of your station<input id="pi-w" type="number" inputmode="decimal" min="0" max="200" step="1" placeholder="${C.IDLE_EST}" value="${esc(mine === null ? '' : mine)}"></label>
        <details class="why"><summary class="mono">Or work it out from one run-down</summary>
          <p class="note">Charge the station full. Run one device on its mains socket until it stops, and time it.</p>
          <div class="grid2"><label class="f">Station, Wh<input id="pi-cap" type="number" inputmode="decimal" min="0" step="1" value="${esc(cap)}"></label><label class="f">Device, watts<input id="pi-load" type="number" inputmode="decimal" min="0" step="1"></label></div>
          <label class="f">Hours it ran<input id="pi-h" type="number" inputmode="decimal" min="0" step="0.1"></label>
          <button class="btn small" type="button" data-x="idle-calc">Work it out</button></details>
        <p class="err" id="pi-err" hidden></p>
        <div class="dlg-foot">${mine === null ? '' : '<button class="btn small" type="button" data-x="idle-clear">Use typical</button>'}<button class="btn primary grow" type="button" data-x="idle-save">Save</button></div></div>`;
    };
    const paint = () => (edit && edit.idle ? idler() : edit && edit.sun ? suner() : edit ? editor() : list());
    /** Done with what the sheet was opened for: back to the list, or closed when it was opened at one thing. */
    const done = () => { if (solo) dlg.close(); else paint(); };
    paint();
    dlg.oninput = e => {
      const id = e.target.id, n = C.num(e.target.value);
      if (id === 'pu-wh') return err('pu-err', '');
      if (id.startsWith('pi-')) return err('pi-err', '');
      if (id === 'ps-h') return err('ps-err', '');
      if (!edit || edit.idle || edit.sun) return;
      if (id === 'pd-name') edit.name = e.target.value;
      else if (id === 'pd-w') { edit.w = n; delete edit.wh; if (el('pd-kwh')) el('pd-kwh').value = ''; }
      else if (id === 'pd-h') edit.h = n;
      else if (id === 'pd-n') edit.n = n;
      else if (id === 'pd-kwh') { if (n !== null && n > 0) edit.wh = Math.round(n * 1000 / 365); else delete edit.wh; }
      else return;
      err('pd-err', ''); out();
    };
    dlg.onclick = async e => {
      const b = e.target.closest('button'), x = b && b.dataset;
      if (!x) return;
      if (x.x === 'close') return dlg.close();
      if (x.x === 'back') { if (solo) return dlg.close(); edit = null; return paint(); }
      if (x.x === 'sun-clear' || x.x === 'sun-save') {
        const raw = el('ps-h').value.trim(), v = C.num(raw);
        if (x.x === 'sun-save' && raw !== '' && (v === null || v < LD.SUN_SPAN[0] || v > LD.SUN_SPAN[1])) return err('ps-err', `Type the hours, from ${LD.SUN_SPAN[0]} to ${LD.SUN_SPAN[1]}.`);
        if (x.x === 'sun-clear' || raw === '') delete s.sunH; else s.sunH = Math.round(v * 10) / 10;
        edit = null;
        if (await guard(saveSettings)) { refresh(); toast(LD.sunOwn(s) ? `Your ${n1(s.sunH)} hours of sun are now counted.` : `Back to the typical ${LD.SUN_H} hours.`); done(); }
        return;
      }
      if (x.x === 'idle') { edit = { idle: true }; return paint(); }
      if (x.x === 'idle-calc') { const v = C.idleFrom(el('pi-cap').value, el('pi-load').value, el('pi-h').value); if (v === null) return err('pi-err', 'Check the three figures: the device alone would have used more than the station holds.'); el('pi-w').value = v; return err('pi-err', ''); }
      if (x.x === 'idle-clear' || x.x === 'idle-save') {
        const raw = el('pi-w').value.trim(), v = C.num(raw), before = rankNow();
        if (x.x === 'idle-save' && raw !== '' && (v === null || v < 0 || v > 200)) return err('pi-err', 'Type the watts, from 0 to 200.');
        if (x.x === 'idle-clear' || raw === '') delete s.idleW; else s.idleW = Math.round(v * 10) / 10;
        edit = null;
        if (await store(C.num(s.idleW) === null ? `Back to the typical ${C.IDLE_EST} W.` : `Your station's ${n0(s.idleW)} W is now counted.`, before)) done();
        return;
      }
      if (x.add) { const k = DEV.kindOf(x.add); edit = { id: uid(), kind: k.id, name: k.id === 'other' ? '' : k.name, w: k.w, h: k.h, n: 1, keep: k.keep, usb: !!k.usb, est: k.w !== null }; return paint(); }
      if (x.dev) { const d = devsOf().find(d => d.id === x.dev); if (d) { edit = { ...d }; paint(); } return; }
      if (x.keep && edit) { edit.keep = x.keep; return paint(); }
      if (x.usb !== undefined && edit) { edit.usb = x.usb === '1'; return paint(); }
      if (x.x === 'remove' && edit) { const name = edit.name, before = rankNow(); s.devices = devsOf().filter(d => d.id !== edit.id); edit = null; if (await store(`${name} removed.`, before)) done(); return; }
      if (x.x === 'keep' && edit) {
        const d = edit, k = DEV.kindOf(d.kind), name = String(d.name || '').trim(), w = C.num(d.w), h = C.num(d.h), wh = C.num(d.wh), n = Math.round(C.num(d.n) || 0);
        if (!name) return err('pd-err', 'Give it a name.');
        if (wh === null && (w === null || w <= 0 || h === null || h <= 0 || h > 24)) return err('pd-err', 'Type its watts, and the hours a day from 0 to 24.');
        if (n < 1 || n > 20) return err('pd-err', 'How many: from 1 to 20.');
        const had = ownUse(), first = !devsOf().length, before = rankNow();
        const rec = { id: d.id, kind: k.id, name: name.slice(0, 40), w, h, n, keep: C.KEEP.includes(d.keep) ? d.keep : 'basic', usb: !!d.usb, est: k.w !== null && w === k.w && wh === null, ...(d.gear ? { gear: d.gear } : {}),
          ...(wh !== null ? { wh } : {}), ...(C.num(d.duty) !== null && wh === null && !k.cycles ? { duty: C.num(d.duty) } : {}) };
        s.devices = devsOf().some(x => x.id === rec.id) ? devsOf().map(x => (x.id === rec.id ? rec : x)) : devsOf().concat(rec);
        edit = null;
        if (await store(first && had ? `${rec.name} saved. Your devices now take the place of the single figure.` : `${rec.name} saved.`, before)) done();
        return;
      }
      // One figure for everything, for a household that lists no devices.
      const put = async v => { s.useWh = v; s.useFrom = null; if (await guard(saveSettings)) { dlg.close(); refresh(); toast(v ? `Daily use set to ${n0(v)} Wh.` : 'Back to phones and one light.'); } };
      if (x.x === 'clear') return put(null);
      if (x.x === 'save') {
        const raw = el('pu-wh').value.trim(), n = C.num(raw);
        if (raw === '') return put(null);
        if (n === null || n <= 0) return err('pu-err', 'Type a number above 0, or leave it blank for phones and one light.');
        return put(Math.round(n));
      }
    };
  });
}

function supplyBoard(area) {
  const s = S.settings, all = live().filter(it => uiArea(it.area) === area), loc = s.locations.includes(S.f.loc) ? S.f.loc : '';
  const amt = its => { const t = C.totals(its); return area === 'water' ? t.water : area === 'food' ? t.kcal : t.power; };
  const unit = area === 'water' ? 'L' : area === 'food' ? 'kcal' : 'Wh', said = area === 'water' ? 'litres of drinking water' : area === 'food' ? 'kcal of food' : 'Wh of stored power';
  const mine = loc ? all.filter(it => it.location === loc) : all, t = C.totals(mine, today()), n = amt(mine), fmt = v => (area === 'water' ? n1(v) : n0(v));
  const by = s.locations.map(l => ({ l, n: all.filter(it => it.location === l).length, a: amt(all.filter(it => it.location === l)) })).filter(x => x.n);
  const d = (stopDays().find(x => x.id === area) || {}).days, days = readDays(d);
  const lights = mine.filter(it => it.area === 'power' && it.type === 'light').length;
  const side = area === 'water' ? [['Washing', n1(t.wash), 'L'], ['Can make safe', n0(t.treat), 'L']] : area === 'food' ? [['Protein', n0(t.protein), 'g'], ['Packs', String(mine.length), '']] : [['Burn time', n0(t.fuel), 'min'], ['Lights', String(lights), '']];
  const sum = by.reduce((x, y) => x + y.a, 0);
  return `<div class="ghero sboard" role="img" aria-label="${fmt(n)} ${said}${loc ? ` in ${esc(loc)}` : `. Lasts ${days === '–' ? 'an unknown number of' : days} days at home if everything stopped, at the Bare minimum`}. ${side.map(x => `${x[0]}: ${x[1]} ${x[2]}`.trim()).join('. ')}.">
      <div class="gh-n"><b>${fmt(n)}</b><span class="mono">${unit}${loc ? ` · ${esc(loc)}` : ''}</span></div>
      <div class="gh-m">${loc ? '' : `<div class="gm"><span class="mono">Lasts</span><span class="bar"><i style="width:${d ? Math.round(Math.min(1, d / 14) * 100) : 0}%"></i></span><b>${days} d</b></div>`}
        ${side.map(x => `<div class="gm"><span class="mono">${x[0]}</span><span></span><b>${x[1]}${x[2] ? ' ' + x[2] : ''}</b></div>`).join('')}</div></div>
    ${by.length > 1 && sum > 0 ? `<span class="locbar" aria-hidden="true">${by.filter(x => x.a > 0).map((x, i) => `<i class="lb${i % 4}${loc && loc !== x.l ? ' dim' : ''}" style="flex:${x.a}"></i>`).join('')}</span>` : ''}
    ${area === 'power' ? (() => {
      const own = ownUse(), devs = devsOf(), bare = { ...s, posture: 'bare' }, use = C.powerFor(bare, false), kept = devs.filter(d => d.keep === 'bare').length;
      const dOf = over => { const d = (stopDays(over).find(x => x.id === 'power') || {}).days; return d === null || d === undefined ? null : d; }, fd = own ? dOf({ useWh: null }) : null;
      const what = devs.length ? `phones, one light and ${kept ? `${kept} of your ${plural(devs.length, 'device')}` : `none of your ${plural(devs.length, 'device')}`}, at Bare minimum` : own ? 'your own figure' : 'phones and one light';
      const note = devs.length ? [['Normal', 'basic'], ['Comfortable', 'comfort']].map(([name, p]) => { const d = dOf({ posture: p }); return `${name}: ${d === null ? 'not covered yet' : readDays(d) + ' d'}`; }).join(' · ') + '.'
        : own ? `Phones and one light alone${fd === null ? ' are not covered yet' : ` would last ${readDays(fd)} days`}.` : 'List what you would run in a cut, and the days follow it.';
      return `<button class="usebtn" type="button" data-act="poweruse" aria-label="Daily use: ${n0(use)} Wh a day, ${what}. Change it."><span class="mono">Daily use</span><b>${n0(use)} Wh</b><small>${devs.length ? plural(devs.length, 'device') : own ? 'yours' : 'phones and one light'}</small><i aria-hidden="true">›</i></button>
        <p class="note sbnote">${note}</p>`; })() : ''}
    ${area === 'water' && S.f.from !== 'water' ? `<button class="usebtn" type="button" data-act="go" data-v="#water" aria-label="Open the Water page: the days, a day's water and the four parts."><span class="mono">Water</span><b>The page</b><small>days, a day, four parts</small><i aria-hidden="true">›</i></button>` : ''}
    ${area === 'food' && all.length ? `<button class="usebtn" type="button" data-act="meals" aria-label="Plan meals from the food you hold."><span class="mono">Meals</span><b>Plan meals</b><small>from what you hold</small><i aria-hidden="true">›</i></button>` : ''}
    ${by.length ? `<div class="chiprow" role="group" aria-label="Where it is kept"><button class="chip" data-act="sloc" data-v="" aria-pressed="${!loc}">All<b>${all.length}</b></button>${by.map(x => `<button class="chip" data-act="sloc" data-v="${esc(x.l)}" aria-pressed="${loc === x.l}">${esc(x.l)}<b>${x.n}</b></button>`).join('')}</div>` : ''}`;
}

// ---------- view: Water ----------
// Water has a page of its own, in the loadout's pattern: one number first, then the parts that make it. The number is the days of
// drinking water at home with the taps and the power off, which is what the ranks measure, read against the lengths the ladder asks
// for. Under it: what a day here takes, the four parts (what is stored, what could be filled, what makes water safe, what could be
// fetched), and the four ways a tap stops. Each part's ladder, and the field view, come in later steps.
const MARK_NAME = { 3: 'Three days', 7: 'A week', 14: 'Two weeks', 30: 'A month', 90: 'Three months', 365: 'A year' };
const WP_ICON = { stored: (GEAR.CATALOG.water.find(t => t.key === 'bottle') || {}).icon, fill: (GEAR.CATALOG.water.find(t => t.key === 'bucket') || {}).icon,
  safe: GEAR.CATALOG.water[0].icon, fetch: (GEAR.CATALOG.water.find(t => t.key === 'jerry') || {}).icon };
/** What the four ladders of water are read from (waterladder.js): the app's own figures, and nothing the household has not logged or said. */
function waterCtx() {
  const s = S.settings, a = (s.situation || {}).answers || {}, all = levelChecks(), ok = n => (all[n] || []).some(c => c.id === 'water' && c.ok);
  const items = live(), home = items.filter(i => i.area === 'water' && C.atHome(i, s)), hold = HOLD.read(s), sums = HOLD.fillSums(hold.fill || []);
  const tj = (waysNow().jobs || []).find(j => j.id === 'treat') || { n: 0, ways: [] }, sf = WT.safeOf(home, today());
  // The litres each length of days still asks for, as the rank's own check and Home say them: one figure in every place.
  const gapOf = n => { const c = (all[n] || []).find(x => x.id === 'water'); return !c ? null : c.ok ? 0 : C.num(c.gapL) ?? C.num((c.goal || {}).gapL) ?? null; };
  return { drinkL: C.totals(home).water, d3: ok(20), d7: ok(50), d14: ok(60), gaps: { 3: gapOf(20), 7: gapOf(50), 14: gapOf(60) }, second: Object.values(all).flat().some(c => String(c.id).startsWith('stock@') && c.ok),
    fillSaid: hold.fill !== null, fillL: sums.drink + sums.wash, fillDrink: sums.drink, D: waterDay().D, boil: tj.ways.some(w => w.have && (w.id === 'stove' || String(w.id).startsWith('hob'))), has: sf.has, stale: sf.stale > 0 && !sf.has.tablets, ways: tj.n,
    sources: [].concat(a.source || []).some(x => ['pool', 'river', 'rain'].includes(x)), adults: adultsN(),
    carryL: items.filter(i => GEAR.holdsWater(i) && i.kind !== 'bottle').reduce((x, i) => x + (C.num(i.qty) || 0) * (C.num(i.holdsL) || 0), 0),
    canL: items.filter(i => GEAR.holdsWater(i) && i.kind === 'jerry').reduce((x, i) => x + (C.num(i.qty) || 0) * (C.num(i.holdsL) || 0), 0),
    trolley: items.some(i => i.area === 'kit' && i.type === 'tools' && i.kind === 'trolley' && (C.num(i.qty) || 0) > 0), tarp: items.some(i => i.area === 'kit' && i.type === 'shelter' && i.kind === 'tarp' && (C.num(i.qty) || 0) > 0),
    rainM2: C.num(a.rainM2) || 0, chemStage: home.some(i => i.type === 'treatment' && i.kind === 'purifier' && i.stage && (C.num(i.qty) || 0) > 0) };
}
const waterLadder = () => WL.read(waterCtx(), S.settings.waterSaid || {});
/**
 * A part's own sheet, in the pattern of a loadout's slot: its ladder, where the home stands on it, and what would hold the next rung.
 * What the app can check it has checked. What only the household knows is said by a tap on the rung, and unsaid by another.
 */
function openWaterPart(id) {
  if (!WL.part(id)) return;
  openDlg(() => {
    let busy = false;
    const TOOL = { stored: ['wp-items', 'Open the list of water'], fill: ['hold', 'What you could fill'], safe: ['ways', 'Ways to make water safe'], fetch: ['wp-ask', 'Water near your home'] };
    const paint = () => {
      const P = WL.readPart(id, waterCtx(), S.settings.waterSaid || {}), top = dlg.scrollTop, aim = partAim(P, ((S.settings.situation || {}).answers || {}).homeType === 'landed' ? [] : ['f5']);      // a plumbed tank is for landed homes
      // Gear and stock are read from what is logged: such a rung is never tapped. A habit, a drill or something known is one tap.
      const lineHeld = !P.rungs.some(r => r.band === 'ess' && !r.ok), above = r => r.band !== 'low' && r.band !== 'ess';      // a tick above the line waits until the line is held
      const row = r => { const next = !!aim && aim.id === r.id, tap = r.habit && (r.said || r.can) && (lineHeld || !above(r));
        const inner = `<i></i><span class="rg-t"><span class="mono">${esc(T3.word(r.band))}${r.ok ? ' · yours' : ''}${next ? '<em>Next</em>' : ''}${tap && !r.ok ? `<em class="rg-flag">${esc(r.tick || 'Tap if it is so')}</em>` : ''}</span><b>${esc(r.name)}</b><small>${esc(r.test)}.</small></span>`;
        return tap ? `<button class="rg t${T3.tcls(r.band)}${r.ok ? ' mine' : ''}${next ? ' next' : ''}" type="button" data-rung="${r.id}" aria-pressed="${r.said}" aria-label="${esc(T3.word(r.band))}: ${esc(r.name)}. ${esc(r.test)}.${r.ok ? ' Yours.' : ` ${esc(r.tick || 'Tap if it is so')}.`}">${inner}</button>`
          : `<div class="rg t${T3.tcls(r.band)}${r.ok ? ' mine' : ' ref'}${next ? ' next' : ''}">${inner}</div>`; };
      dlg.innerHTML = `<div class="dlg slt wps t${T3.tcls(bandOfPart(P))}"><div class="dlg-head"><span class="thg-h"><span class="th-ico">${svg(WP_ICON[id])}</span><h2>${esc(P.name)}</h2></span><button class="btn small" type="button" data-x="close">Close</button></div>
        <p class="note slt-for">${esc(P.what)} · <b class="slt-tier">${esc(bandNow(P))}</b></p>
        ${bandTrack(P)}
        ${aim ? `<p class="wps-next"><span class="mono">Next</span><b>${esc(aim.miss.replace(/^./, c => c.toUpperCase()))}</b></p>` : '<p class="wps-next"><span class="mono">Top of its ladder</span></p>'}
        ${aim && aim.box ? gapBox(aim.box) : ''}
        ${partFacts(id, P)}
        ${P.rungs.some(r => r.habit && (r.said || r.can) && (lineHeld || !above(r))) ? '<span class="mono slt-ask">Tap what you do or know</span>' : ''}
        <div class="slt-rungs" role="group" aria-label="The ladder of ${esc(P.name.toLowerCase())}">${P.rungs.map((r, k) => row(r) + lineAfter(P, k)).join('')}</div>
        <p class="note slt-src">A step is a test you can check, never a brand or a price. The steps are the app’s own reading of its water research.</p>
        <div class="dlg-foot"><button class="btn${aim && aim.box ? '' : ' primary'} grow" type="button" data-x="tool">${TOOL[id][1]}</button></div></div>`;
      dlg.scrollTop = top;
    };
    paint();
    dlg.onclick = async e => {
      const b = e.target.closest('[data-x], [data-rung], [data-go]');
      if (!b || busy) return;
      if (b.dataset.x === 'close') return dlg.close();
      if (b.dataset.go) return hop(() => tpGo(b.dataset.go), () => openWaterPart(id));
      if (b.dataset.x === 'ask') return hop(() => openSituation(SIT.SECTIONS.findIndex(x => x.id === 'water') + 1), () => openWaterPart(id));
      if (b.dataset.x === 'rain') { busy = true; b.disabled = true; const got = await pullRain(); busy = false; if (got) { refresh(); toast('Rain read for where you are.'); } if (dlg.querySelector('.dlg.wps')) paint(); return; }
      if (b.dataset.x === 'tool') { const [act] = TOOL[id];
        if (act === 'wp-items') { dlg.close(); toList('water'); } else hop(() => (act === 'hold' ? openHold() : act === 'ways' ? openWays('treat') : openSituation(SIT.SECTIONS.findIndex(x => x.id === 'water') + 1)), () => openWaterPart(id));
        return; }
      const now = WL.readPart(id, waterCtx(), S.settings.waterSaid || {}), r = now.rungs.find(x => x.id === b.dataset.rung);
      if (!r) return;
      if (!r.habit || (!r.said && !r.can) || (now.rungs.some(x => x.band === 'ess' && !x.ok) && r.band !== 'low' && r.band !== 'ess')) { toast(`First: ${r.miss || 'the Essential rungs'}.`); return; }
      const said = { ...(S.settings.waterSaid || {}) };
      if (r.said) delete said[r.id]; else said[r.id] = today();
      S.settings.waterSaid = said; busy = true; const ok = await guard(saveSettings); busy = false;
      if (ok) { refresh(); paint(); }
    };
  });
}
/** What a health rung is missing that is stock or gear, and where it is logged: [what the rung says, s:area:type or g:area:kind, the button]. */
const HADD = [[/^bags (that line|for )/, 's:hygiene:toiletbag', 'toilet bags'], [/^something that soaks up/, 's:hygiene:absorb', 'cat litter or sawdust'], [/bucket/, 'g:hygiene:toilet', 'a bucket toilet'],
  [/^a first-aid kit/, 'g:aid:firstaid', 'a first-aid kit'], [/^fever medicine/, 's:medical:fever', 'fever medicine'], [/^rehydration salts/, 's:medical:ors', 'rehydration salts']];
/** The rung a part's sheet works on: the first of the line that is not held, then the first above it that is not held. */
const partAim = (P, skip) => (P.applies === false ? null : P.rungs.find(r => r.band === 'ess' && !r.ok) || P.rungs.find(r => r.tier > 1 && !r.ok && !(skip || []).includes(r.id)) || null);
/** What a rung of gear or stock still takes: needed for this household, logged, missing, and the button that adds it. */
const gapBox = b => `<div class="gapbox" role="group" aria-label="Needed: ${esc(b.need)}. Logged: ${esc(b.have)}. Missing: ${esc(b.miss)}."><div><span class="mono">Needed</span><b>${esc(b.need)}</b></div><div><span class="mono">Logged</span><b>${esc(b.have)}</b></div><div class="miss"><span class="mono">Missing</span><b>${esc(b.miss)}</b></div></div>
  <button class="btn primary gap-add" type="button" data-go="${esc(b.add[1])}">+ ${esc(b.add[0])}</button>`;
/**
 * The figures behind a part, on its sheet. Fill: what is stored and what could be filled against two weeks, the line; then what
 * one dry spell of rationing takes, against what could be filled. Fetch: what a
 * day's trips bring, against a day here, and the rain a poor week of this month gives. Both from the household's own answers.
 */
function partFacts(id, P) {
  const s = S.settings, lineHeld = !P || !P.rungs.some(r => r.band === 'ess' && !r.ok), a = (s.situation || {}).answers || {}, L = v => (v >= 100 || Math.abs(v - Math.round(v)) < 0.05 ? n0(v) : n1(v));
  const w = waterNow(WT.postureOf(s)), fact = (k, v, small = '', cls = '') => `<div class="wf${cls ? ' ' + cls : ''}"><span class="mono">${k}</span><b>${v}</b>${small ? `<small>${small}</small>` : ''}</div>`;
  if (id === 'fill') {
    const sums = HOLD.fillSums(HOLD.read(s).fill || []), dry = WT.RATION.offH / 24, nd = w.D * dry, nw = (w.W + w.T) * dry, bar = (have, need) => `<span class="wf-bar" aria-hidden="true"><i style="width:${need > 0 ? Math.round(Math.min(1, have / need) * 100) : 100}%"></i></span>`;
    const wc = waterCtx(), two = WL.LINE_DAYS * wc.D, got = wc.drinkL + wc.fillDrink;
    return `${two > 0 ? `<div class="wfacts" role="group" aria-label="Two weeks of drinking water is ${L(two)} litres. You store ${L(wc.drinkL)} and could fill ${L(wc.fillDrink)} in clean, lidded containers.">
      <span class="mono wf-h">The line · two weeks to drink</span>${fact('Stored + to fill', `${L(wc.drinkL)} + ${L(wc.fillDrink)} / ${L(two)} L`, bar(got, two), got >= two - 0.05 ? 'ok' : 'short')}</div>` : ''}
    <div class="wfacts" role="group" aria-label="Rationing, two days on and two days off: a dry spell of 55 hours takes ${L(nd)} litres to drink and ${L(nw)} litres to wash${w.T > 0 ? ' and flush' : ''}. You could fill ${L(sums.drink)} litres to drink and ${L(sums.wash)} litres to wash.">
      <span class="mono wf-h">Rationing · a 55-hour dry spell</span>
      ${fact('To drink', `${L(sums.drink)} / ${L(nd)} L`, bar(sums.drink, nd), sums.drink >= nd - 0.05 ? 'ok' : 'short')}${fact(w.T > 0 ? 'To wash, flush' : 'To wash', `${L(sums.wash)} / ${L(nw)} L`, bar(sums.wash, nw), sums.wash >= nw - 0.05 ? 'ok' : 'short')}</div>`;
  }
  if (id === 'fetch') {
    const day = w.D + w.W + w.T, fd = w.fetchDay, hasRain = [].concat(a.source || []).includes('rain'), m2 = C.num(a.rainM2), st = s.rain, mo = new Date().getMonth(), month = new Date(2024, mo, 1).toLocaleDateString(LOC, { month: 'long' });
    const hand = fd ? fact('By hand', `${L(fd)} L a day`, `${L(C.num(a.fetchL))} L a trip × ${n0(C.num(a.fetchTrips))} · ${fd >= day - 0.05 ? 'more than a day here takes' : `${Math.round(fd / day * 100)}% of a day here`}`)
      : !lineHeld ? '' : `${fact('By hand', 'Not said')}<button class="btn small" type="button" data-x="ask">Say what a trip brings</button>`;
    const rain = !hasRain || (!lineHeld && !(m2 > 0 && st)) ? '' : !(m2 > 0) ? `${fact('Rain', 'Sheet not said')}<button class="btn small" type="button" data-x="ask">Say how big your sheet is</button>`
      : !st ? `${fact('Rain', 'Not read yet', `${L(m2)} m² sheet`)}<button class="btn small" type="button" data-x="rain">Read the rain where you are</button><p class="note">Your position is rounded to about 10 km, sent once to the weather service, and not kept.</p>`
      : `${fact('Rain', `${L(WT.rainDay(st, m2, today()))} L a day`, `a poor ${esc(month)} week on ${L(m2)} m² · longest dry run ${n0(st.dry[mo] || 0)} d · to wash and flush only`)}<button class="link" type="button" data-x="rain">Moved? Read the rain again</button>`;
    if (!hand && !rain) return '';
    return `<div class="wfacts" role="group" aria-label="What fetching and rain bring">${hand}${rain}${fd ? '<p class="note">If water is handed out nearby, this is what your trips bring. Whether it comes is not yours to decide, so no day counts on it.</p>' : ''}</div>`;
  }
  if (id === 'safe') {
    const tj = (waysNow().jobs || []).find(j => j.id === 'treat') || { ways: [] }, sf = WT.safeOf(live().filter(i => i.area === 'water' && C.atHome(i, s)), today()), has = sf.has, whole = tj.ways.some(x => x.have);
    const germ = [['Bacteria', whole || has.filter || has.tablets], ['Viruses', whole || has.tablets], ['Parasites', whole || has.filter], ...(has.ro ? [['Salt, some chemicals', true]] : [])];
    const off = [sf.stale ? `${plural(sf.stale, 'pack')} of chlorine past ${sf.stale === 1 ? 'its' : 'their'} date: not counted. Replace ${sf.stale === 1 ? 'it' : 'them'}.` : '', sf.roTap ? 'Your reverse osmosis unit works only while the taps run: not counted for a cut.' : ''].filter(Boolean);
    return `<div class="wfacts wf-germ" role="group" aria-label="What your ways to make water safe stop: ${germ.map(([g, ok]) => `${g.toLowerCase()} ${ok ? 'yes' : 'no'}`).join(', ')}."><span class="mono wf-h">What it stops</span><span class="wp-germ" aria-hidden="true">${germ.map(([g, ok]) => `<i class="${ok ? 'ok' : ''}">${g}</i>`).join('')}</span></div>${off.map(t => `<div class="banner warn wf-off"><span>${esc(t)}</span></div>`).join('')}`;
  }
  return '';
}
/** The first check of the rank ladder that still asks for drinking water at home: { n: its level, c: the check, key }. Null when none does. */
function waterNext() {
  const all = levelChecks();
  for (const n of Object.keys(all).map(Number).sort((x, y) => x - y)) { const c = (all[n] || []).find(x => x.id === 'water' && !x.ok); if (c) return { n, c, key: `${n}:water` }; }
  return null;
}
/**
 * What the Water page shows, at one yardstick. days: drinking water at home with taps and power off (null with nothing logged).
 * wash: the days washing and cooking are covered, when they are counted. D, W, T: a day's litres to drink, to wash and cook, to flush.
 * cases: the four ways a tap stops, each with its days of drinking water.
 */
function waterNow(posture) {
  const ys = yardSettings(posture), items = live(), mine = (S.settings.situation || {}).answers || {};
  const scn = (id, over) => ({ id, name: '', place: 'home', grid: false, tap: false, shops: false, days: READ_MAX, ration: 'household', ...over });
  const water = (sc, set) => C.evaluate(sc, items, set, today(), typeLabel).needs.find(n => n.id === 'water');
  const daysOf = n => (!n || !n.logged ? null : Math.min(READ_MAX, C.cover(n, READ_MAX)));
  const off = water(scn('wp-off'), ys), p = (off && off.info) || {}, wl = off ? off.lines.find(l => l.key === 'wash') : null;
  // A warned cut is the one where there is time to fill: the household's own containers and tub count, as if warning were sure.
  const warned = { ...ys, situation: { ...(ys.situation || {}), answers: { ...((ys.situation || {}).answers || {}), containersL: mine.containersL, tubL: mine.tubL, warning: 'usually' } } };
  const cases = [['warned', 'Warned', water(scn('wp-warned', { grid: true }), warned)], ['sudden', 'Sudden', water(scn('wp-sudden', { grid: true }), ys)],
    ['power', 'Power cut', water(scn('wp-power', { tap: true }), ys)], ['unsafe', 'Unsafe tap', water(scn('wp-unsafe', { grid: true, tapState: 'unsafe' }), ys)],
    ['ration', 'Rationed', water(scn('wp-ration', { grid: true, tapState: 'ration' }), warned)]]      // rationing is a schedule, so what could be filled is filled
    .map(([id, name, n]) => ({ id, name, days: !n ? READ_MAX : daysOf(n) }));
  return { posture, days: daysOf(off), wash: wl ? Math.min(READ_MAX, wl.days) : null, D: p.D || 0, W: p.W || 0, T: p.T || 0, toilet: p.toilet || null, stock: p.stock || {}, cases,
    fetchDay: p.fetch ? p.fetch.day : null, rainL: p.rainL || 0 };
}
/** The tank: its water to the level of the days, the marks it is read against, and a tick on each one passed. */
function tankSVG(t, logged) {
  const X = 10, Y = 10, Wd = 58, H = 196, y = d => Y + H - H * Math.min(1, d / t.top), top = y(t.days), wave = logged && t.days > 0.02;
  const ticks = Array.from({ length: 21 }, (_, k) => `<path class="tk" d="M${X + Wd - (k % 5 ? 6 : 10)} ${(Y + H * k / 20).toFixed(1)}h${k % 5 ? 6 : 10}"/>`).join('');
  const marks = t.marks.map(m => { const my = y(m).toFixed(1), hit = logged && t.days >= m - 1e-9;
    return `<g class="mk${hit ? ' hit' : ''}${m === 14 ? ' ess' : ''}"><path d="M${X - 4} ${my}H${X + Wd + 12}"/><text x="${X + Wd + 18}" y="${(Number(my) + 2).toFixed(1)}">${m} D${hit ? ' ✓' : ''}</text><text class="nm" x="${X + Wd + 18}" y="${(Number(my) + 14).toFixed(1)}">${esc((m === 14 ? 'Essentials' : MARK_NAME[m]).toUpperCase())}</text></g>`; }).join('');
  return `<svg class="wp-tank" viewBox="0 0 168 216" aria-hidden="true"><defs><clipPath id="wp-clip"><rect x="${X}" y="${Y}" width="${Wd}" height="${H}" rx="9"/></clipPath></defs>
    <g clip-path="url(#wp-clip)"><rect class="gl" x="${X}" y="${Y}" width="${Wd}" height="${H}"/>${wave ? `<path class="wt" d="M${X} ${top.toFixed(1)}q${Wd / 8} -5 ${Wd / 4} 0t${Wd / 4} 0t${Wd / 4} 0t${Wd / 4} 0V${Y + H}H${X}z"/>` : ''}${ticks}</g>
    <rect class="rim" x="${X}" y="${Y}" width="${Wd}" height="${H}" rx="9"/>${marks}</svg>`;
}
function viewWater() {
  // The days are the ones Home shows: read at the Bare minimum, so the same household never sees two numbers. What a day takes,
  // and how long washing lasts, are shown at the household's own level of cutting back, or at the one picked here to compare.
  const wp = S.wp, pos = wp.posture || WT.postureOf(S.settings), w0 = waterNow('bare'), wd = pos === 'bare' ? w0 : waterNow(pos), w = { ...w0, wash: wd.wash, D: wd.D, W: wd.W, T: wd.T, toilet: wd.toilet };
  const a = (S.settings.situation || {}).answers || {}, logged = w.days !== null, t = WT.tank(w.days || 0);
  const pName = (WT.POSTURES.find(p => p[0] === pos) || WT.POSTURES[1])[1], dayL = w.D + w.W + w.T;
  const dn = d => (d === null ? '–' : d >= READ_MAX ? READ_MAX + '+' : fmtDays(d)), L = v => (v >= 100 || Math.abs(v - Math.round(v)) < 0.05 ? n0(v) : n1(v));
  const washShort = logged && w.wash !== null && w.wash < w.days - 0.05;
  const hero = `<section class="wp-hero" aria-label="${logged ? `${dn(w.days)} days of drinking water at home with the taps and the power off. ${t.next ? `${t.pct}% of the way to ${MARK_NAME[t.next].toLowerCase()}` : 'Past a year'}.${w.wash !== null ? ` Washing and cooking are covered for ${dn(w.wash)} days at ${pName}.` : ''}` : 'No drinking water logged at home yet.'}">
      ${tankSVG(t, logged)}
      <div class="wp-fig"><span class="mono">Taps and power off${logged ? '<button class="whyb" type="button" data-act="explain" data-v="water" aria-label="Why this number? Overwatch explains.">Why ›</button>' : ''}</span>
        <div class="wp-n"><b>${dn(w.days)}</b><span>${w.days !== null && Math.abs(w.days - 1) < 0.05 ? 'day' : 'days'}</span></div>
        ${logged ? `<span class="wp-bar" aria-hidden="true"><i style="width:${t.pct}%"></i></span><p class="wp-to">${t.next ? `<b>${t.pct}%</b> to ${esc(MARK_NAME[t.next])}` : 'Past a year'}</p>` : '<p class="wp-to">Nothing logged yet</p>'}
        ${w.wash !== null && logged ? `<p class="wp-sub${washShort ? ' short' : ''}"><i class="dot w" aria-hidden="true"></i>Wash, cook <b>${dn(w.wash)} d</b></p>` : ''}</div></section>`;
  // A day here: what the household drinks, what washing and cooking take at the yardstick chosen, and the toilet by its own plan.
  const tl = w.toilet || { plan: '', open: true }, seg = (cls, v, label) => (v > 0 ? `<i class="${cls}" style="flex:${v}">${label}</i>` : '');
  const toiletSaid = tl.plan === 'dry' ? 'Toilet: dry, 0 L' : w.T > 0 ? `Toilet ${L(w.T)} L` : tl.plan === 'flush' ? 'Toilet: say your flush' : 'Toilet: no plan yet';
  const day = `<section class="wp-day" aria-label="A day here at ${pName}: ${L(w.D)} litres to drink, ${L(w.W)} litres to wash and cook${w.T > 0 ? `, ${L(w.T)} litres to flush` : ''}. ${L(dayL)} litres in all.">
      <div class="wp-daybar" aria-hidden="true">${seg('d', w.D, L(w.D))}${seg('w', w.W, L(w.W))}${w.T > 0 ? seg('t', w.T, L(w.T)) : tl.plan === 'dry' ? '' : '<i class="t ask" style="flex:0 0 18%">?</i>'}</div>
      <div class="wp-legend"><span><i class="dot d" aria-hidden="true"></i>Drink</span><span><i class="dot w" aria-hidden="true"></i>Wash, cook</span>${tl.plan === 'dry' || w.T > 0 ? `<span><i class="dot t" aria-hidden="true"></i>${toiletSaid}</span>` : `<button class="wp-tlink" type="button" data-act="wp-ask" data-v="toilet"><i class="dot t" aria-hidden="true"></i>${toiletSaid}</button>`}</div>
      <div class="lo-seg wp-post" role="group" aria-label="The yardstick for a day">${WT.POSTURES.map(([id, nm]) => `<button type="button" data-act="wp-posture" data-v="${id}" aria-pressed="${id === pos}">${id === 'bare' ? 'Bare' : id === 'comfort' ? 'Comfort' : esc(nm)}</button>`).join('')}</div></section>`;
  // The parts, as figures beside their rows. Each part stands on its own ladder (waterladder.js); the page reads its bands (three.js).
  const st = w.stock, drinkL = (st.sealed || 0) + (st.filled || 0), hold = HOLD.read(S.settings), fl = fillLeft(hold.fill), fillL = fl.drink + fl.wash;
  const tw = (waysNow().jobs || []).find(j => j.id === 'treat') || { n: 0 }, src = [].concat(a.source || []).filter(x => ['pool', 'river', 'rain'].includes(x)), SRC = { pool: 'A pool', river: 'River or lake', rain: 'Rain' };
  const figs = { stored: `${L(drinkL)} L`, fill: hold.fill === null ? 'Not said' : `${L(fillL)} L`, safe: plural(tw.n, 'way'), fetch: w.fetchDay ? `${L(w.fetchDay)} L a day` : src.length ? src.map(x => SRC[x]).join(', ') : '' };
  const cases = `<section class="wp-cases" aria-label="When the tap stops"><div class="wp-case-row">${w.cases.map(c => `<div class="wp-case" role="img" aria-label="${c.name}: ${c.days === null ? 'nothing logged' : c.days >= READ_MAX ? 'covered for as long as it lasts' : `${dn(c.days)} days`}">${c.days !== null && c.days >= READ_MAX ? `<b class="ok">${svg('<path d="m5 12.5 4.500 4.500L19 7.500"/>')}</b>` : `<b>${dn(c.days)}</b>`}<span class="mono">${c.name}</span></div>`).join('')}</div></section>`;
  return `<div class="wpage tpage" data-pillar="water"><div class="wp-head"><h1>Water</h1><div class="lo-seg" role="group" aria-label="Which view of water"><button type="button" aria-pressed="true">Plan</button><button type="button" data-act="wp-items" aria-pressed="false">Items</button></div></div>
    ${hero}${tpBody('water', threeNow('water', { w: w0 }), { figs, icons: WP_ICON })}${fold('wp-day', 'What a day takes', `${L(dayL)} L`, day)}${fold('wp-cases', 'When the tap stops', 'days to drink', cases)}</div>`;
}

// ---------- a pillar in three parts ----------
// Every pillar's page has one shape (js/three.js): Essential, the line; the extra mile, three ways to go further in any order; the
// Grail, the ultimate setup. Makeshift sits under the line. One renderer draws them all: a pillar hands in its number as a hero,
// its checks, a figure and an icon for each row, and its own folds. What is behind a row is one tap away: a part's ladder, a list.
const TP_NAME = { water: 'Water', food: 'Food', power: 'Power', health: 'Health', hygiene: 'Hygiene', shelter: 'Shelter', comms: 'Comms', leaving: 'Leaving', pets: 'Pets' };
/** The animals of the household. Pets is a pillar only where there are some. */
const petsN = () => Math.max(0, Math.round(C.num(S.settings.dogs) || 0)) + Math.max(0, Math.round(C.num(S.settings.cats) || 0));
/** The pillars with a page in three parts, for this household. */
const tpIds = () => Object.keys(TP_NAME).filter(id => id !== 'pets' || petsN() > 0);
const TP_ICON = { longer: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>', backup: '<path d="M4 12h5l3.500-5H20M9 12l3.500 5H20M17.500 4.500 20 7l-2.500 2.500M17.500 14.500 20 17l-2.500 2.500"/>',
  gear: '<path d="M14.700 6.300a4 4 0 0 0-5 5L4 17v3h3l5.700-5.700a4 4 0 0 0 5-5l-2.400 2.400-2.300-.7-.7-2.300z"/>', grail: '<path d="M12 3l8 9-8 9-8-9z"/>', ess: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  lock: '<rect x="6" y="11" width="12" height="9" rx="2"/><path d="M9 11V8a3 3 0 0 1 6 0v3"/>', kit: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  bowl: '<path d="M4 11h16a8 8 0 0 1-16 0zM9 4.500v3M12 3.500v4M15 4.500v3"/>', sun: '<circle cx="12" cy="12" r="3.500"/><path d="M12 3v2.500M12 18.500V21M3 12h2.500M18.500 12H21M5.600 5.600l1.800 1.800M16.600 16.600l1.800 1.800M5.600 18.400l1.800-1.800M16.600 7.400l1.800-1.800"/>',
  moon: '<path d="M20 14.500A8 8 0 0 1 9.500 4a8 8 0 1 0 10.500 10.500z"/>' };
/** The icon of each Essential row of Food and Power, by its group. */
const TP_ROW = { food: { nocook: TP_ICON.bowl, cook: GEAR.CAP_ICON.cook, kit: AREA_ICON.kit }, power: { light: GEAR.CAP_ICON.light, refill: TP_ICON.sun, drill: TP_ICON.moon } };
/** The band a part stands in: that of the highest rung it holds. '' when it holds none. */
// Where a part stands, as a band. Essential is the line: while a rung of it is not held, the part stands no higher than the line,
// whatever is held above it.
const bandOfPart = P => { const all = (P && P.rungs) || [], open = all.some(x => x.band === 'ess' && !x.ok), r = all.filter(x => x.ok && (!open || x.band === 'low' || x.band === 'ess')).sort((x, y) => y.tier - x.tier)[0]; return r ? r.band : ''; };
const bandNow = P => T3.word(bandOfPart(P)) || 'Not started';
/** The line, drawn after the last makeshift rung of a part's ladder. */
const lineAfter = (P, k) => (P.rungs[k].band === 'low' && P.rungs[k + 1] && P.rungs[k + 1].band !== 'low' ? '<p class="slt-line" role="separator"><span class="mono">The line · Essential starts here</span></p>' : '');
/** The rung a part stands on, in a word and by name, for what an action bought. */
const partStand = p => { const r = (p.rungs || []).filter(x => x.ok).sort((x, y) => y.tier - x.tier)[0]; return { tier: p.tier, tierName: r ? T3.word(r.band) : '', rung: r ? r.name : '', name: p.name }; };

/** Health or Hygiene in three parts, from a reading already made. The line is two weeks where something runs out; where nothing does, the parts alone. */
function threeCare(pillar, c, R) {
  const hyg = pillar === 'hygiene', { t, m } = c.hd, n = careNumber(pillar, c.hd), fin = Number.isFinite(n.days);
  const up = fin && n.days < T3.LINE - 1e-9 ? H.lift(T3.LINE, hyg ? t : null, hyg ? null : m) : null;
  const line = !fin ? [] : [T3.dayCheck(n.days, T3.LINE, hyg
    ? { id: 'yd14', group: 'line', groupName: 'Two weeks at the toilet', name: 'A toilet that works for two weeks with no tap', go: up && up.what === 'nappies' ? 'health:nappies' : 'health:bags',
      cta: up ? `Two weeks takes ${n0(up.add)} more ${up.what === 'nappies' ? 'nappies' : 'bags'}` : '' }
    : { id: 'hd14', group: 'line', groupName: 'Two weeks of medicine', name: 'Daily medicine for two weeks with no pharmacy', go: 'meditem', cta: up && up.add ? `Two weeks takes ${n0(up.add)} more doses` : '' })];
  const far = !fin ? [] : hyg ? [T3.dayCheck(t.days, 365, { id: 'yd365', band: 'grail', name: 'A year at the toilet', go: 'health:bags' })]
    : [T3.dayCheck(m.days, 90, { id: 'hd90', band: 'grail', name: 'Three months of daily medicine', go: 'meditem' })];
  return T3.shape([...line, ...T3.rungChecks(R.parts, 'hpart'), ...(hyg ? [] : H.skillChecks(c)), ...far]);
}
/**
 * A pillar's three parts today, from the app's own figures. Nothing here is guessed: a check the app cannot see is one the household says.
 * pre: readings a caller has already made, so they are not made twice: { w: waterNow('bare') }.
 */
function threeNow(pillar, pre = {}) {
  const s = S.settings, a = (s.situation || {}).answers || {}, qty = i => C.num(i.qty) || 0;
  if (pillar === 'water') {
    // The line: a week stored and ready to drink, lidded containers kept empty that fill the rest of two weeks, a way to make
    // water safe and a way to carry it (js/waterladder.js). Two weeks already stored is the first step of lasting longer. The
    // step for what is stored comes from the rank ladder, which knows the litres.
    const w = pre.w || waterNow('bare'), WLr = waterLadder(), needL = w.days !== null && w.D > 0 ? Math.max(0, (T3.LINE - w.days) * w.D) : 0;
    const checks = T3.rungChecks(WLr.parts, 'wpart', a.homeType === 'landed' ? [] : ['f5']);      // a plumbed tank is for landed homes
    // A rung of gear or stock names its own gap, and its step leads straight to where the gap is closed.
    for (const c of checks) { const r = WLr.parts.flatMap(p => p.rungs).find(x => x.id === c.id); if (r && r.box && !c.ok) Object.assign(c, { cta: r.box.cta || r.box.add[0], go: r.box.add[1] }); }
    const M = T3.shape([T3.dayCheck(w.days, T3.LINE, { id: 'wd14', band: 'longer', name: 'Two weeks already stored', go: 'add-water', miss: needL >= 1 ? `${n0(Math.ceil(needL))} L more stored` : '' }), ...checks]);
    for (const r of M.ess.rows) r.go = 'wpart:' + r.id;      // a row opens its part
    return M;
  }
  if (pillar === 'health' || pillar === 'hygiene') { const c = healthCtx(); return threeCare(pillar, c, H.read(c, s.healthSaid || {}, pillar)); }
  if (pillar === 'comms') { const M = T3.shape(CM.checks(pre.c || commsCtx())); for (const r of M.ess.rows) r.go = 'tpg:' + r.id; return M; }      // a row opens its own short list
  if (pillar === 'shelter' || pillar === 'leaving' || pillar === 'pets') {
    const M = T3.shape(pillar === 'shelter' ? SH.checks(pre.c || shelterCtx()) : pillar === 'leaving' ? LVG.checks(pre.c || leavingCtx()) : PT.checks(pre.c || petsCtx()));
    for (const r of M.ess.rows) r.go = 'tpg:' + r.id;
    return M;
  }
  const home = live().filter(i => qty(i) > 0 && C.atHome(i, s)), jobs = waysNow().jobs || [], job = id => jobs.find(j => j.id === id) || { n: 0, ways: [], next: null }, gc = gradeCtx();
  const days = (stopDays().find(r => r.id === pillar) || {}).days ?? null, tierOf = id => home.reduce((x, i) => { const at = GR.ladderFor(i); return at && at.where === 'home' && at.id === id ? Math.max(x, (GR.gradeOf(i, gc) || {}).tier || 0) : x; }, 0);
  if (pillar === 'food') {
    const eat = job('eat'), sw = eat.ways.find(w => w.id === 'stove'), kitN = kind => home.filter(i => i.area === 'kit' && i.type === 'cook' && i.kind === kind).reduce((x, i) => x + qty(i), 0);
    return T3.shape(T3.foodChecks({ days, nocook: eat.ways.some(w => w.id === 'nocook' && w.have), cook: eat.ways.some(w => w.have && w.id !== 'nocook' && !(w.deps || []).includes('grid')),
      cookLow: home.some(i => i.area === 'fuel' && i.type === 'stove' && !GR.ladderFor(i)), pot: kitN('pot'), lighters: kitN('lighter'), openers: kitN('opener'), ways: eat.n, wayTip: eat.next ? eat.next.tip : '', cookTip: sw && !sw.have ? sw.tip || '' : '', stove: tierOf('stove') }));
  }
  if (pillar === 'power') {
    const lj = job('light'), cj = job('charge'), dark = proofNow().all.find(x => x.drill.id === 'dark');
    return T3.shape(T3.powerChecks({ days, heads: Math.max(1, Math.round(C.peopleOf(s).heads)), lights: home.filter(i => i.area === 'power' && i.type === 'light').reduce((x, i) => x + qty(i), 0),
      candles: home.some(i => i.area === 'kit' && i.type === 'light' && i.kind === 'candles'), stored: cj.ways.some(w => w.id === 'stored' && w.have), refill: cj.ways.some(w => (w.id === 'solar' || w.id === 'car') && w.have),
      spare: home.filter(i => i.area === 'power' && (i.type === 'powerbank' || i.type === 'station')).reduce((x, i) => x + qty(i), 0) >= 2 || home.some(i => i.area === 'kit' && i.kind === 'batteries'),
      drill: !!(dark && dark.fresh), lightWays: lj.n, chargeWays: cj.n, lightTip: lj.next ? lj.next.tip : '', chargeTip: cj.next ? cj.next.tip : '', station: tierOf('station'), lantern: tierOf('lantern') }));
  }
  return T3.shape([]);
}
/** What makes the number of the page true, where the pillar has such a step. */
const tpFirst = pillar => (pillar === 'health' || pillar === 'hygiene' ? careFirst(healthCtx(), pillar) : null);
/** The one next step of a pillar's page: { text, tail, go | run }. What makes the number true comes first; then the first thing missing, by stage. */
function tpNext(pillar, M, first) {
  if (first) return first;
  const nx = M.next;
  if (!nx) return null;
  const c = nx.check, tail = nx.part === 'ess' ? 'Essential' : nx.part === 'grail' ? 'Grail' : T3.wayName(nx.part);
  return { text: c.cta || (nx.part === 'ess' && c.groupName && c.miss ? `${c.groupName}: ${c.miss}` : c.name), tail, go: c.go };
}
/** Where a tap on a row leads: a part's ladder, a list, or one of the app's own actions. */
function tpGo(go) {
  const [act, arg] = String(go || '').split(':');
  if (act === 'wpart') openWaterPart(arg);
  else if (act === 'hpart') openHealthPart(arg);
  else if (act === 'lvl') { const key = String(go).slice(4), c = checkOf(key); if (c) goAct(c.act, key); }      // a check of the rank ladder, by its key
  else if (act === 'poweruse') openPowerUse();
  else if (act === 'tpg') openTpList(S.view, 'g:' + arg);
  else if (act === 'addgear') { const t = (GEAR.CATALOG[arg] || []).find(k => k.key === String(go).split(':')[2]); if (t) openItem(null, { ...t.set }); }
  else if (act === 'plancard') openPlanCard();
  else if (act === 'guide') openGuide();
  else if (act === 'cdrill') openCommsDrill();
  else if (act === 'csay') return commsSay(arg);
  else if (act === 'tsay') return pillarSay(arg, String(go).split(':')[2]);
  else if (act === 'bagweigh') openBagWeigh();
  else if (act === 'shutdown') openShutdown();
  else if (act === 'padd') openItem(null, { area: 'pets', type: arg });
  else if (act === 'togear') toGear(arg);
  else if (act === 'ask40') openJourney(arg, { chapter: 40, solo: true });      // one question of that interview, on its own: no step count
  else if (act === 'addpower') openItem(null, null, 'power');
  else if (act === 'board') toList(arg);
  else if (act === 'gearpage') location.hash = '#gear';
  else if (act === 'meditem') { const g = healthDays().m.first; if (g && g.parts && g.parts[0]) openHealthItem(g.parts[0].id); else openHealthItem(null, { area: 'medical', type: 'daily' }); }
  else if (go) goAct(go);
}
/** Everything behind a pillar, as a list: each part's ladder and kit, each list of items. */
function tpKit(pillar) {
  const row = (name, small, go, icon) => ({ name, small, go, icon });
  if (pillar === 'water') return [...WL.PARTS.map(p => row(p.name, p.what, 'wpart:' + p.id, WP_ICON[p.id])), row('Every water item', 'The list, in Supplies', 'board:water', AREA_ICON.water)];
  if (pillar === 'health' || pillar === 'hygiene') return [...H.PARTS.filter(p => p.pillar === pillar).map(p => row(p.name, p.what, 'hpart:' + p.id, HP_ICON[p.id])), row('Every health and hygiene item', 'The list, in Supplies', 'board:health', AREA_ICON.medical)];
  if (pillar === 'comms') return [row('The plan card', 'Numbers, two places to meet, a far contact', 'plancard', CM_ICON.card), row('Phones off', 'The drill, and when it was last run', 'cdrill', TP_ICON.moon), row('Comms gear', 'Radio, whistles, maps', 'gear:comms', GEAR.CAP_ICON.comms),
    row('Classes and licences', 'A radio licence is logged here', 'proof:skills', ICON.skill)];
  if (pillar === 'shelter') return [row('What you keep on', 'Your fan, in watts and hours: it sets the nights', 'poweruse', AREA_ICON.power), row('Shelter gear', 'Fans, nets, tarp, bedding', 'gear:shelter', GEAR.CAP_ICON.shelter),
    row('Every shelter item', 'The list, in All gear', 'togear:shelter', NAV_ICON.gear)];
  if (pillar === 'leaving') return [row('Places and bags', 'Grab bags, the car, a place to go', 'places', ICON.place), row('The plan card', 'Your triggers, in your own words', 'plancard', CM_ICON.card), row('The shut-down list', 'For the door', 'shutdown', LV_ICON.shut),
    row('Weigh the bags', 'Against who carries them', 'bagweigh', LV_ICON.bag), row('Out the door', 'The timed drill', 'proof:door', LV_ICON.drill), row('Ways to leave', 'What still works', 'ways:leave', TP_ICON.backup)];
  if (pillar === 'pets') return [row('The plan card', 'Two places that take them, and the vet', 'plancard', CM_ICON.card), row('Carriers and leads', 'In All gear', 'gear:carry', GEAR.CAP_ICON.carry), row('Every pet item', 'The list, in Supplies', 'board:pets', AREA_ICON.pets)];
  if (pillar === 'food') return [row('Ways to eat', 'What still works in a power cut', 'ways:eat', TP_ICON.backup), row('Cooking gear', 'Stove, pot, lighters, openers', 'gear:cook', GEAR.CAP_ICON.cook), row('Every food item', 'The list, in Supplies', 'board:food', AREA_ICON.food)];
  return [row('What you keep on', 'Your devices, in watts and hours', 'poweruse', AREA_ICON.power), row('Ways to light the home', 'What still works in a power cut', 'ways:light', GEAR.CAP_ICON.light), row('Ways to charge a phone', 'What still works in a power cut', 'ways:charge', TP_ICON.backup),
    row('Lights and power gear', 'Torches, lanterns, cells, panels', 'gear:power', AREA_ICON.kit), row('Every power item', 'The list, in Supplies', 'board:power', AREA_ICON.power)];
}
/**
 * A pillar's standing as a track, in the pattern of a loadout slot's: makeshift under the line, the line, Essential filling as
 * its checks are held, the three ways of the extra mile, then the Grail.
 */
function tpTrack(M) {
  const Y = 15, dia = (x, r) => `M${x} ${Y - r}L${x + r} ${Y}L${x} ${Y + r}L${x - r} ${Y}Z`, s = M.stage.id, x0 = 44, x1 = 196, xe = 208, xs = [250, 276, 302], xg = 344, low = M.low.length > 0;
  return `<svg class="slt-track tp-track" viewBox="0 0 358 46" aria-hidden="true"><path class="tk-l t1 low${low ? ' on' : ''}" d="M21 ${Y}H27"/><path class="tk-bar" d="M33 ${Y - 11}V${Y + 11}"/>
    <path class="tk-l t2" d="M${x0} ${Y}H${x1}"/>${M.ess.pct > 0 ? `<path class="tk-l t2 on" d="M${x0} ${Y}H${(x0 + (x1 - x0) * M.ess.pct / 100).toFixed(1)}"/>` : ''}
    <path class="tk-l t3${M.ess.met ? ' on' : ''}" d="M${xe + 11} ${Y}H${xs[0] - 8}"/><path class="tk-l t5${M.grail.met ? ' on' : ''}" d="M${xs[2] + 8} ${Y}H${xg - 11}"/>
    <path class="tk-n t1 low${low ? ' on' : ''}" d="${dia(14, 4.5)}"/><path class="tk-n t2${M.ess.met ? ' on' : ''}${s === 'ess' ? ' nx' : ''}" d="${dia(xe, s === 'ess' ? 8.5 : 6.5)}"/>
    ${M.ways.map((w, k) => `<path class="tk-n t3${M.ess.met && w.done ? ' on' : M.ess.met && w.have ? ' part' : ''}" d="${dia(xs[k], 5)}"/>`).join('')}<path class="tk-n t5${M.grail.met ? ' on' : ''}${s === 'grail' ? ' nx' : ''}" d="${dia(xg, s === 'grail' || s === 'top' ? 8.5 : 6.5)}"/>
    <text class="tk-t t1 low" x="6" y="${Y + 26}" text-anchor="start">MAKESHIFT</text><text class="tk-t t2${s === 'ess' ? ' me' : ''}" x="${xe}" y="${Y + 26}" text-anchor="middle">ESSENTIAL</text>
    <text class="tk-t t3${s === 'xm' ? ' me' : ''}" x="${xs[1]}" y="${Y + 26}" text-anchor="middle">EXTRA MILE</text><text class="tk-t t5${s === 'grail' || s === 'top' ? ' me' : ''}" x="352" y="${Y + 26}" text-anchor="end">GRAIL</text></svg>`;
}
/**
 * A part's ladder as a track, by stage: makeshift under the line, Essential filling as its rungs are held, then one mark for the
 * extra mile and one for the Grail, each named. Nothing past the line is lit before the line is held.
 */
function bandTrack(P) {
  const on = P.applies !== false, of = w => P.rungs.filter(r => T3.word(r.band) === w), held = l => (on ? l.filter(r => r.ok).length : 0);
  const low = of('Makeshift'), ess = of('Essential'), xm = of('Extra mile'), gr = of('Grail'), met = ess.length > 0 && held(ess) === ess.length, share = ess.length ? held(ess) / ess.length : 0;
  const Y = 15, dia = (x, r) => `M${x} ${Y - r}L${x + r} ${Y}L${x} ${Y + r}L${x - r} ${Y}Z`, x0 = 44, x1 = 196, xe = 208, xx = 276, xg = 344, mk = held(low) > 0 && !held(ess);
  const st = !met ? 'ess' : xm.length && held(xm) < xm.length ? 'xm' : 'grail', xmOn = met && xm.length && held(xm) === xm.length, xmPart = met && held(xm) > 0 && !xmOn, grOn = met && gr.length && held(gr) === gr.length;
  return `<svg class="slt-track tp-track" viewBox="0 0 358 46" role="img" aria-label="${on ? `Essential: ${held(ess)} of ${ess.length} held.${xm.length ? ` Extra mile: ${held(xm)} of ${xm.length}.` : ''}${gr.length ? ` Grail: ${held(gr)} of ${gr.length}.` : ''}` : 'Not needed.'}">
    ${low.length ? `<path class="tk-l t1 low${mk ? ' on' : ''}" d="M21 ${Y}H27"/><path class="tk-bar" d="M33 ${Y - 11}V${Y + 11}"/><path class="tk-n t1 low${mk ? ' on' : ''}" d="${dia(14, 4.5)}"/><text class="tk-t t1 low" x="6" y="${Y + 26}" text-anchor="start">MAKESHIFT</text>` : ''}
    <path class="tk-l t2" d="M${x0} ${Y}H${x1}"/>${share > 0 ? `<path class="tk-l t2 on" d="M${x0} ${Y}H${(x0 + (x1 - x0) * share).toFixed(1)}"/>` : ''}
    <path class="tk-n t2${met ? ' on' : ''}${st === 'ess' ? ' nx' : ''}" d="${dia(xe, st === 'ess' ? 8.5 : 6.5)}"/><text class="tk-t t2${st === 'ess' ? ' me' : ''}" x="${xe}" y="${Y + 26}" text-anchor="middle">ESSENTIAL</text>
    ${xm.length ? `<path class="tk-l t3${met ? ' on' : ''}" d="M${xe + 11} ${Y}H${xx - 9}"/><path class="tk-n t3${xmOn ? ' on' : xmPart ? ' part' : ''}${st === 'xm' ? ' nx' : ''}" d="${dia(xx, st === 'xm' ? 8.5 : 6)}"/><text class="tk-t t3${st === 'xm' ? ' me' : ''}" x="${xx}" y="${Y + 26}" text-anchor="middle">EXTRA MILE</text>` : ''}
    ${gr.length ? `<path class="tk-l t5${xmOn || (met && !xm.length) ? ' on' : ''}" d="M${(xm.length ? xx : xe) + 11} ${Y}H${xg - 11}"/><path class="tk-n t5${grOn ? ' on' : ''}${st === 'grail' ? ' nx' : ''}" d="${dia(xg, st === 'grail' ? 8.5 : 6.5)}"/><text class="tk-t t5${st === 'grail' ? ' me' : ''}" x="352" y="${Y + 26}" text-anchor="end">GRAIL</text>` : ''}</svg>`;
}
/**
 * The three parts of a pillar's page, under its hero. Above the fold: where the pillar stands, and one next step. Then Essential
 * as one row for each part, with what is makeshift under the line; the three ways of the extra mile, once Essential is met; the
 * Grail; and everything behind the pillar, one tap away. o: { figs, icons (for each row, by its group), first (what makes the number true) }.
 */
function tpBody(pillar, M, o = {}) {
  const icons = o.icons || {}, figs = o.figs || {}, title = TP_NAME[pillar], s = M.stage, nx = tpNext(pillar, M, o.first), ico = id => svg(icons[id] || pillarIcon(pillar), ' class="tp-ico"');
  const fig = s.id === 'ess' ? `${s.pct}%` : s.id === 'top' ? '✓' : `${s.have} of ${s.of}`;
  const said = s.id === 'ess' ? `${s.pct}% of the way to Essential, the line` : s.id === 'xm' ? `Essential is held. Extra mile: ${s.have} of ${s.of}` : s.id === 'grail' ? `The extra mile is done. Grail: ${s.have} of ${s.of}` : M.grail.of ? 'The Grail is held' : 'Everything is held';
  const stage = `<section class="tp-stage s-${s.id} t${s.id === 'ess' ? 2 : s.id === 'xm' ? 3 : 5}" aria-label="${title}: ${said}.${M.low.length ? ` Makeshift, under the line: ${esc(M.low.map(r => r.name.toLowerCase()).join(', '))}.` : ''}">
      <div class="tp-st-h"><span class="mono">${s.id === 'ess' ? 'To Essential · the line' : s.id === 'top' ? (M.grail.of ? 'Grail held' : 'All held') : esc(s.name)}</span><b>${fig}</b></div>${tpTrack(M)}</section>`;
  const cta = nx ? `<button class="wp-cta" type="button" data-act="tp-next"><b>${esc(nx.text.replace(/^./, x => x.toUpperCase()))}</b><span>${nx.tail ? esc(nx.tail) + ' ' : ''}›</span></button>` : '';
  const pips = (have, of, min = 2) => (of >= min ? `<span class="wp-pips" aria-hidden="true">${Array.from({ length: of }, (_, k) => `<i class="${k < have ? 'on' : ''}"></i>`).join('')}</span>` : '');
  const row = r => { const st = r.ok ? 'ok' : r.have || r.share > 0 ? 'part' : 'none', fg = figs[r.id] || r.fig || '', small = r.ok ? (r.held && r.held.name !== r.name ? r.held.name : 'Held') : `Next: ${r.next.miss}`;
    return `<button class="tp-row t2 ${st}" type="button" data-act="tp-go" data-v="${esc(r.go || '')}" data-g="${r.id}" aria-label="${esc(r.name)}: ${r.ok ? 'held' : `${r.have} of ${r.of} held.${r.low ? ` Makeshift for now: ${esc(r.low.name.toLowerCase())}.` : ''} Next: ${esc(r.next.miss)}`}.${fg ? ` ${esc(fg)}.` : ''} Open it.">${ico(r.id)}<span class="tp-r-t"><b>${esc(r.name)}</b><small>${esc(small)}</small></span><span class="tp-r-f">${fg ? `<em class="mono">${esc(fg)}</em>` : ''}${pips(r.have, r.of)}</span><i aria-hidden="true">›</i></button>`; };
  const lowRow = r => `<div class="tp-row t1 low" role="img" aria-label="${esc(r.name)}: makeshift, ${esc(r.low.name.toLowerCase())}. Covered in a pinch, under the line.">${ico(r.id)}<span class="tp-r-t"><b>${esc(r.name)}</b><small>${esc(r.low.name)}</small></span><span class="tp-r-f"><em class="mono">Makeshift</em></span></div>`;
  const rows = `<div class="tp-rows">${M.ess.rows.map(row).join('')}</div>${M.low.length ? `<p class="slt-line" role="separator"><span class="mono">The line · makeshift below</span></p><div class="tp-rows tp-low">${M.low.map(lowRow).join('')}</div>` : ''}`;
  const ess = !M.ess.of ? '' : M.ess.met ? fold('tp-ess', 'Essential', `✓ ${M.ess.of} of ${M.ess.of}`, rows, 'div', ' data-tp="ess"')
    : `<section class="tp-ess" aria-label="Essential, the line: ${M.ess.have} of ${M.ess.of} held"><div class="tp-h"><span class="mono">Essential · the line</span><em class="mono">${M.ess.have} of ${M.ess.of}</em></div>${rows}</section>`;
  const tile = w => `<button class="tp-tile t3${w.done ? ' done' : w.have ? ' on' : ''}" type="button" data-act="tp-list" data-v="${w.id}" aria-label="${w.name}: ${w.have} of ${w.of} held. ${w.next ? `Next: ${esc(w.next.name)}.` : w.of ? 'All held.' : 'Nothing to add yet.'} Open the list.">
      <span class="tp-t-h">${svg(TP_ICON[w.id])}<span class="mono">${w.name}</span></span><span class="tp-t-n"><b>${w.have}</b><small>of ${w.of}</small></span><small class="tp-t-x">${w.next ? esc(w.next.name) : w.of ? 'All held' : '–'}</small>${pips(w.have, w.of, 1)}</button>`;
  const xm = !M.xm.of ? '' : M.ess.met ? `<section class="tp-xm" aria-label="The extra mile: three ways, in any order. ${M.xm.have} of ${M.xm.of} held."><div class="tp-h"><span class="mono">Extra mile · any order</span><em class="mono">${M.xm.have} of ${M.xm.of}</em></div><div class="tp-tiles">${M.ways.map(tile).join('')}</div></section>`
    : `<section class="tp-xm locked" aria-label="The extra mile opens when Essential is met: last longer, have a backup, better gear."><div class="tp-h"><span class="mono">Extra mile</span><em class="mono">${svg(TP_ICON.lock)}Opens at Essential</em></div>
      <div class="tp-locks" aria-hidden="true">${T3.WAYS.map(w => `<span>${svg(TP_ICON[w.id])}<span class="mono">${w.name}</span></span>`).join('')}</div></section>`;
  const g = M.grail, grail = !g.of ? '' : `<button class="tp-grail t5${g.met ? ' on' : ''}${M.ess.met ? '' : ' far'}" type="button" data-act="tp-list" data-v="grail" aria-label="The Grail, the ultimate setup: ${g.have} of ${g.of} held. ${g.next ? `Next: ${esc(g.next.name)}.` : 'All held.'} Open the list.">
      ${svg(TP_ICON.grail)}<span class="tp-g-t"><span class="mono">Grail · the ultimate setup</span><b>${g.next ? esc(g.next.name) : 'Held'}</b></span><em class="mono">${g.have} of ${g.of}</em><i aria-hidden="true">›</i></button>`;
  const kit = `<button class="tp-kit" type="button" data-act="tp-list" data-v="kit">${svg(TP_ICON.kit)}<span>Full kit lists</span><i aria-hidden="true">›</i></button>`;
  return `${stage}${cta}${o.ask || ''}${ess}${xm}${grail}${kit}`;      // one number, one next step, then the questions that make the page the household's own
}
/** A list of a pillar's page as a sheet: one way of the extra mile, the Grail, or everything behind the pillar. A tap on a row goes there. */
function openTpList(pillar, key) {
  if (!TP_NAME[pillar]) return;
  openDlg(() => {
    const M = threeNow(pillar), way = M.ways.find(w => w.id === key), grp = String(key).startsWith('g:') ? String(key).slice(2) : '', gRow = grp ? M.ess.rows.find(r => r.id === grp) : null;
    const items = key === 'grail' ? M.grail.items : way ? way.items : gRow ? M.ess.units.filter(c => c.group === grp) : [], have = items.filter(c => c.ok).length;
    const head = key === 'kit' ? 'Full kit lists' : key === 'grail' ? 'Grail' : way ? way.name : gRow ? gRow.name : '', what = key === 'kit' ? `Everything behind ${TP_NAME[pillar]}` : key === 'grail' ? 'The ultimate setup' : way ? way.what : gRow ? 'Essential · the line' : '';
    const gNote = gRow ? ({ comms: CM.NOTES, shelter: SH.NOTES, leaving: LVG.NOTES, pets: PT.NOTES }[pillar] || {})[grp] || '' : '', lic = pillar === 'comms' && items.some(c => c.id === 'cbw' || c.id === 'cxm') ? CM.LICENCE_NOTE : '';
    const rows = key === 'kit' ? tpKit(pillar).map(k => `<button class="tp-row" type="button" data-go="${esc(k.go)}">${svg(k.icon || AREA_ICON.kit, ' class="tp-ico"')}<span class="tp-r-t"><b>${esc(k.name)}</b><small>${esc(k.small)}</small></span><span></span><i aria-hidden="true">›</i></button>`)
      : items.map(c => `<button class="tp-row t${T3.tcls(c.band)} ${c.ok ? 'ok' : 'none'}" type="button" data-go="${esc(c.go || '')}" aria-label="${esc(c.name)}: ${c.ok ? 'held' : `not yet. Next: ${esc(c.miss)}`}.">${svg(c.ok ? TP_ICON.ess : (gRow ? '<circle cx="12" cy="12" r="7.500"/>' : TP_ICON[key] || TP_ICON.grail), ' class="tp-ico"')}<span class="tp-r-t"><b>${esc(c.name)}</b><small>${c.ok ? 'Held' : `Next: ${esc(c.miss)}`}</small></span><span class="tp-r-f">${c.fig ? `<em class="mono">${esc(c.fig)}</em>` : ''}</span><i aria-hidden="true">›</i></button>${c.box && !c.ok ? gapBox(c.box) : ''}`);
    dlg.innerHTML = `<div class="dlg slt tpl t${key === 'grail' ? 5 : key === 'kit' ? 0 : gRow ? 2 : 3}"><div class="dlg-head"><span class="thg-h"><span class="th-ico">${svg(gRow ? (TP_ROW[pillar] || {})[grp] || ({ shelter: SH_ICON, leaving: LV_ICON, pets: PT_ICON }[pillar] || {})[grp] || TP_ICON.ess : TP_ICON[key] || TP_ICON.kit)}</span><h2>${esc(head)}</h2></span><button class="btn small" type="button" data-x="close">Close</button></div>
      <p class="note slt-for">${esc(what)}${key === 'kit' ? '' : ` · <b class="slt-tier">${have} of ${items.length}</b>`}</p>${gNote ? `<p class="note tpl-note">${esc(gNote)}</p>` : ''}<div class="tp-rows">${rows.join('')}</div>
      ${lic ? `<div class="banner warn tpl-lic"><span>${esc(lic)}</span></div>` : ''}
      ${key === 'kit' || gRow ? '' : `<p class="note slt-src">${key === 'grail' ? 'The Grail is the far end. Nothing here is needed to hold the line.' : 'Pick any, in any order. A step is a test you can check, never a brand or a price.'}</p>`}</div>`;
    dlg.onclick = e => { const b = e.target.closest('[data-x], [data-go]'); if (!b) return; if (b.dataset.x === 'close') return dlg.close(); if (b.dataset.go) hop(() => tpGo(b.dataset.go), () => openTpList(pillar, key)); };
  });
}
/** The number of a pillar that counts days at home, as a hero: Food with the shops shut, Power with the mains off. */
function daysHero(pillar, d) {
  const logged = d !== null && d !== undefined, t = WT.tank(logged ? d : 0), dn = readDays(logged ? d : null), what = pillar === 'food' ? 'food at home with the shops shut' : 'power for what you keep on';
  return `<section class="wp-hero" aria-label="${logged ? `${dn} days of ${what}. ${t.next ? `${t.pct}% of the way to ${MARK_NAME[t.next].toLowerCase()}` : 'Past a year'}.` : `No ${pillar} logged at home yet.`}">
      ${lifeBar(logged ? d : 0, t.top)}
      <div class="wp-fig"><span class="mono">${pillar === 'food' ? 'Shops shut' : 'Mains off'}${logged ? `<button class="whyb" type="button" data-act="explain" data-v="${pillar}" aria-label="Why this number? Overwatch explains.">Why ›</button>` : ''}</span>
        <div class="wp-n"><b>${dn}</b><span>${logged && Math.abs(d - 1) < 0.05 ? 'day' : 'days'}</span></div>
        ${logged ? `<span class="wp-bar" aria-hidden="true"><i style="width:${t.pct}%"></i></span><p class="wp-to">${t.next ? `<b>${t.pct}%</b> to ${esc(MARK_NAME[t.next])}` : 'Past a year'}</p>` : '<p class="wp-to">Nothing logged yet</p>'}</div></section>`;
}
/**
 * One note under the number of Food or Power, when the household's own state calls for one. Power: what the mains socket burns,
 * and the one device that would save the most on USB or DC. Food: the room long-life food is kept in, asked only when such food
 * is logged; a warm room moves the day to rotate it, and never the days of food.
 */
function daysNote(pillar) {
  const s = S.settings, note = (cls, icon, b, small, tail) => `<span class="tp-n-i">${svg(icon)}</span><span class="tp-n-t"><b>${b}</b><small>${small}</small></span>${tail || ''}`;
  if (pillar === 'power') {
    const k = socketNow();
    if (!k) return '';
    const sv = k.saver, small = `${k.at ? `At ${k.at}. ` : ''}${sv ? `${esc(sv.d.name)} on USB or DC saves ${n0(sv.save)} Wh` : `The socket is on ${n1(k.hours)} h. Run things together, then switch it off`}`;
    return `<button class="tp-note" type="button" data-act="poweruse" aria-label="Making mains power takes ${n0(k.idle)} Wh a day. ${small}. Open what you keep on.">${note('', PLUG, `${n0(k.idle)} Wh a day makes mains power`, small, '<i aria-hidden="true">›</i>')}</button>`;
  }
  const t = today(), ll = live().filter(i => (C.num(i.qty) || 0) > 0 && C.atHome(i, s) && C.longLife(i, t));
  if (!ll.length) return '';
  const room = C.foodRoom(s), HEAT = '<path d="M10 14.500V5a2 2 0 0 1 4 0v9.500a4 4 0 1 1-4 0z"/><path d="M12 9v8"/>', change = '<button class="link" type="button" data-act="food-room" data-v="">Change</button>';
  if (!room.said) return `<section class="tp-note ask" aria-label="Is your long-life food kept in a cooled room? Heat ages it.">${note('', HEAT, 'Is your long-life food kept cool?', `${plural(ll.length, 'pack')} with five years or more to run. Heat ages it`)}
      <span class="tp-n-b" role="group" aria-label="The room it is kept in"><button class="chip" type="button" data-act="food-room" data-v="yes">Cooled room</button><button class="chip" type="button" data-act="food-room" data-v="no">Not cooled</button></span></section>`;
  if (room.said === 'yes') return `<section class="tp-note ok" aria-label="Your long-life food is kept in a cooled room, so its dates stand.">${note('', HEAT, 'Long-life food: kept cool', 'Its dates stand', change)}</section>`;
  if (room.tempC === null) return `<section class="tp-note warn" aria-label="Your long-life food is not kept cool. Fit the app to your climate to see what heat costs it.">${note('', HEAT, 'Long-life food: not cooled', 'Fit the app to your climate to see what heat costs it', '<button class="link" type="button" data-act="fit">Fit it</button>')}</section>`;
  if (!room.warm) return `<section class="tp-note ok" aria-label="Your long-life food is not cooled, and your hottest month averages ${n0(room.tempC)} degrees, so its dates stand.">${note('', HEAT, `Not cooled · about ${n0(room.tempC)}°C`, 'Cool enough: its dates stand', change)}</section>`;
  const first = ll.map(i => C.rotateBy(i, s, t)).filter(Boolean).sort()[0];
  return `<section class="tp-note warn" aria-label="Warm room, about ${n0(room.tempC)} degrees. Long-life food ages about ${n1(room.speed)} times faster here. Rotate the first by ${first ? fdate(first) : 'its date'}. The days of food are not cut.">
      ${note('', HEAT, `Warm room · about ${n0(room.tempC)}°C`, `Long-life food ages about ${n1(room.speed)}× faster. Rotate the first by ${first ? esc(fdate(first)) : 'its date'}`, change)}</section>`;
}
/** Food or Power: the days at home, then the three parts. The list of items is one tap away. */
function viewDays(pillar) {
  const d = (stopDays().find(r => r.id === pillar) || {}).days ?? null, title = TP_NAME[pillar];
  return `<div class="wpage hpage tpage" data-pillar="${pillar}"><div class="wp-head"><h1>${title}</h1><div class="lo-seg${pillar === 'food' || pillar === 'power' ? ' three' : ''}" role="group" aria-label="Which view of ${title.toLowerCase()}"><button type="button" aria-pressed="true">Plan</button>${pillar === 'food' ? '<button type="button" data-act="meals" aria-pressed="false">Meals</button>' : pillar === 'power' ? '<button type="button" data-act="go" data-v="#loads" aria-pressed="false">Loads</button>' : ''}<button type="button" data-act="tp-items" data-v="${pillar}" aria-pressed="false">Items</button></div></div>
    ${daysHero(pillar, d)}${daysNote(pillar)}${tpBody(pillar, threeNow(pillar), { icons: TP_ROW[pillar], ask: askNote(pillar) })}</div>`;
}

// ---------- the Comms page ----------
// One number first: the jobs covered of three, with the networks down (js/comms.js). Hear the news, reach each other, find the
// way. Under it the three parts, on the shared renderer. The plan card is the household's own words, kept like a medical card: on
// this phone, or with the settings when it is shared, and never sent to an online AI. The page's checks read the six answers the
// interview already holds, which the card sets when it is saved, so every device of the household sees the same line.
const CM_ICON = { hear: GEAR.CAP_ICON.comms, reach: '<path d="M6 3h12v18H6z"/><path d="M9 8h6M9 12h6M9 16h4"/>', find: '<path d="M3.500 6.500 9 4l6 2.500L20.500 4v13.500L15 20l-6-2.500-5.500 2.500z"/><path d="M9 4v13.500M15 6.500V20"/>',
  signal: '<circle cx="9" cy="14" r="5"/><path d="M13 10h8v4h-7"/><path d="M9 14v.5"/>', drill: TP_ICON.moon, card: '<path d="M6 3h12v18H6z"/><path d="M9 8h6M9 12h6M9 16h4"/>' };
TP_ROW.comms = CM_ICON;
const PLAN_KEY = 'prep.plan';
const CS = () => { const c = S.settings.comms; return c && typeof c === 'object' ? c : {}; };
/** The household's plan card: the shared one when there is one, else the one kept on this phone, else an empty one. */
function planCard() {
  const sh = S.settings.plan;
  if (sh && typeof sh === 'object') return { ...CM.cleanCard(sh), shared: true };
  try { const x = JSON.parse(localStorage.getItem(PLAN_KEY) || 'null'); if (x && typeof x === 'object') return { ...CM.cleanCard(x), shared: false }; } catch (e) { /* storage blocked: an empty card */ }
  return CM.blankCard();
}
/** What the Comms checks are read from: the interview's answers, the gear logged, the classes, and what the household said on the page. */
function commsCtx() {
  const s = S.settings, a = (s.situation || {}).answers || {}, cs = CS(), t = today(), q = i => C.num(i.qty) || 0, two = [].concat(a.twoWay || []);
  const mine = live().filter(i => q(i) > 0 && !C.elsewhere(i, s)), kit = k => mine.filter(i => i.area === 'kit' && i.type === 'comms' && i.kind === k), n = list => list.reduce((x, i) => x + q(i), 0);
  return { radio: a.radio === 'yes' || kit('radio').length > 0, carRadio: a.radio === 'car', stations: !!cs.stations, card: a.paperContacts === 'yes', rally: a.rally === 'yes', far: a.outContact === 'yes', whoDoes: a.whoDoes === 'yes',
    maps: a.offlineMaps === 'yes', paperMap: kit('map').length > 0, whistles: n(kit('whistle')), heads: Math.max(1, Math.round(C.peopleOf(s).heads)), drill: CM.fresh(cs.drill, t),
    banks: n(mine.filter(i => i.area === 'power' && i.type === 'powerbank')), phones: Math.max(1, Math.round(C.num(s.phones) ?? adultsN())), cells: mine.some(i => i.area === 'kit' && i.type === 'power' && i.kind === 'batteries'),
    cardFresh: CM.fresh(cs.cardAt, t), walkie: two.includes('walkie') || kit('walkie').length > 0, mesh: two.includes('mesh'), sparePhone: kit('phone').length > 0, sat: kit('satmsg').length > 0 || kit('satnet').length > 0,
    licence: proofNow().skills.some(k => k.kind === 'radio' && k.fresh), said: cs.said || {} };
}
/** Something only the household can say, from a row of the Comms page: asked once, kept with the settings, and taken back the same way. */
async function commsSay(id) {
  const s = S.settings, sit = s.situation = s.situation || {}, a = sit.answers = { ...(sit.answers || {}) }, cs = { ...CS(), said: { ...(CS().said || {}) } };
  const two = [].concat(a.twoWay || []).filter(x => x !== 'none'), put = v => { a.twoWay = v.length ? v : ['none']; };
  const Q = { maps: ['Offline maps of your city and your routes, saved on each phone?', 'Saved', () => a.offlineMaps === 'yes', on => { a.offlineMaps = on ? 'yes' : 'no'; }],
    walkie: [`Two-way radios at home, charged and tried? ${CM.LICENCE_NOTE}`, 'We have them', () => two.includes('walkie'), on => put(on ? [...two, 'walkie'] : two.filter(x => x !== 'walkie'))],
    mesh: [`Mesh radios for each of you, set up and tried? ${CM.LICENCE_NOTE}`, 'We have them', () => two.includes('mesh'), on => put(on ? [...two, 'mesh'] : two.filter(x => x !== 'mesh'))],
    crank: ['A radio that charges by crank or sun, and receives shortwave?', 'We have one', () => !!cs.said.crank, on => { if (on) cs.said.crank = true; else delete cs.said.crank; }],
    satplan: ['Is its plan paid, and has it sent a test message?', 'Yes', () => !!cs.said.satplan, on => { if (on) cs.said.satplan = true; else delete cs.said.satplan; }] }[id];
  if (!Q) return;
  const was = Q[2]();
  if (!(await ask(was ? 'You said yes to this. Take it back?' : Q[0], was ? 'Take it back' : Q[1]))) return;
  Q[3](!was); s.comms = cs;
  if (await guard(saveSettings)) refresh();
}
/** The plan card on paper: only the card prints, in black on white, with the one rule every card carries. */
/** The plan card to read, not to fill in: numbers, the two places to meet, the far contact. For when it is happening. */
function openPlanView() {
  openDlg(() => {
    const card = planCard(), lines = CM.cardLines(card);
    dlg.innerHTML = `<div class="dlg planview"><div class="dlg-head"><span class="thg-h"><span class="th-ico">${svg(CM_ICON.card)}</span><h2>Plan card</h2></span><button class="btn small" type="button" data-x="close">Close</button></div>
      ${lines.length ? `<dl class="pv">${lines.map(([k, val]) => `<div><dt class="mono">${esc(k)}</dt><dd>${esc(val)}</dd></div>`).join('')}</dl><p class="note">${esc(CM.CARD_RULE)}</p>` : '<p class="empty">Nothing is on the card yet.</p>'}
      <div class="dlg-foot"><button class="btn${lines.length ? '' : ' primary'} grow" type="button" data-x="edit">${lines.length ? 'Change the card' : 'Fill it in'}</button></div></div>`;
    dlg.onclick = e => { const b = e.target.closest('[data-x]'); if (!b) return; if (b.dataset.x === 'close') return dlg.close(); if (b.dataset.x === 'edit') hop(() => openPlanCard(), () => openPlanView()); };
  });
}
function printPlan(card) {
  let box = document.getElementById('printbox');
  if (!box) { box = document.createElement('div'); box.id = 'printbox'; document.body.appendChild(box); }
  const lines = CM.cardLines(card), one = `<section class="pp"><h1>Our plan</h1><table>${lines.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v).replace(/\n/g, '<br>')}</td></tr>`).join('')}</table><p class="pp-rule">${esc(CM.CARD_RULE)}</p><p>Updated ${esc(fdate(today()))}</p></section>`;
  box.innerHTML = one + one;      // two to a sheet: cut along the middle, and print again for more
  document.body.classList.add('print-card');
  const off = () => { document.body.classList.remove('print-card'); box.innerHTML = ''; window.removeEventListener('afterprint', off); };
  window.addEventListener('afterprint', off);
  try { window.print(); } catch (e) { off(); toast('This device cannot print from here.'); }
}
/** The plan card: the numbers, two places to meet, a far contact, who does what, the stations. Saved, it sets what the Comms page reads. */
function openPlanCard() {
  let c = planCard();
  const rowsOf = (list, max) => { const r = list.slice(0, max); if (r.length < max) r.push({}); return r; };
  const read = () => {
    const g = id => ($('#' + id, dlg) || {}).value || '', pairs = (cls, a, b) => [...dlg.querySelectorAll('.' + cls)].map(el => ({ [a]: el.querySelector('[data-a]').value, [b]: el.querySelector('[data-b]').value }));
    c = { ...CM.cleanCard({ people: pairs('pc-person', 'name', 'number'), emergency: g('pc-emergency'), near: g('pc-near'), far: g('pc-far'), contactName: g('pc-cname'), contactNumber: g('pc-cnum'), jobs: g('pc-jobs'), other: g('pc-other'), triggers: g('pc-triggers'), pets: g('pc-pets'),
      stations: pairs('pc-station', 'name', 'freq'), printed: !!($('#pc-printed', dlg) || {}).checked, shared: !!($('#pc-share', dlg) || {}).checked }) };
  };
  const meter = () => { const f = CM.cardFlags(c), lack = CM.cardLack(c);
    return `<div class="pc-meter" role="img" aria-label="${f.filled} of ${f.of} parts filled in.${lack ? ` Next: ${esc(lack)}.` : ''}"><span class="wp-pips">${Array.from({ length: f.of }, (_, k) => `<i class="${k < f.filled ? 'on' : ''}"></i>`).join('')}</span><b>${f.filled} of ${f.of}</b><small>${lack ? `Next: ${esc(lack)}` : 'Filled in. Print it.'}</small></div>`; };
  /** What is typed is read without drawing the sheet again, so the field in hand keeps its place: only the meter and the ticks move. */
  const sync = () => { read(); const f = { ...CM.cardFlags(c), triggers: !!c.triggers, pets: !!c.pets }, m = dlg.querySelector('.pc-meter'); if (m) m.outerHTML = meter(); for (const el of dlg.querySelectorAll('.pc-sec')) el.classList.toggle('ok', !!f[el.dataset.sec]); };
  const paint = () => {
    const f = CM.cardFlags(c), top = dlg.scrollTop, sec = (k, on, title, body) => `<fieldset class="pc-sec${on ? ' ok' : ''}" data-sec="${k}"><legend><span class="mono">${title}</span>${svg(TP_ICON.ess)}</legend>${body}</fieldset>`;
    const more = (x, label) => `<button class="link pc-more" type="button" data-x="${x}">${label}</button>`;
    const pair = (cls, r, la, lb, pa, pb, tb) => `<div class="grid2 ${cls}"><label class="f">${la}<input data-a maxlength="60" value="${esc(r[pa] || '')}" autocomplete="off"></label><label class="f">${lb}<input data-b maxlength="40" inputmode="${tb}" value="${esc(r[pb] || '')}" autocomplete="off"></label></div>`;
    dlg.innerHTML = `<form class="dlg plancard" id="plan-form" novalidate><div class="dlg-head"><span class="thg-h"><span class="th-ico">${svg(CM_ICON.card)}</span><h2>Plan card</h2></span><button class="btn small" type="button" data-x="close">Close</button></div>
      ${meter()}
      ${sec('numbers', f.numbers, 'Numbers', `${rowsOf(c.people, CM.MAX_PEOPLE).map(r => pair('pc-person', r, 'Name', 'Number', 'name', 'number', 'tel')).join('')}${c.people.length < CM.MAX_PEOPLE ? more('more', '+ Another number') : ''}
        <label class="f">The emergency number where you live<input id="pc-emergency" maxlength="40" inputmode="tel" value="${esc(c.emergency)}" autocomplete="off"></label>`)}
      ${sec('places', f.places, 'Two places to meet', `<label class="f">Near home<input id="pc-near" maxlength="120" value="${esc(c.near)}" autocomplete="off"></label><label class="f">Outside your area<input id="pc-far" maxlength="120" value="${esc(c.far)}" autocomplete="off"></label>`)}
      ${sec('contact', f.contact, 'A far contact you would both call', `<div class="grid2"><label class="f">Name<input id="pc-cname" maxlength="60" value="${esc(c.contactName)}" autocomplete="off"></label><label class="f">Number<input id="pc-cnum" maxlength="40" inputmode="tel" value="${esc(c.contactNumber)}" autocomplete="off"></label></div>`)}
      ${sec('jobs', f.jobs, 'Who does what', `<label class="f">Who texts whom, and who fetches whom<textarea id="pc-jobs" rows="2" maxlength="400">${esc(c.jobs)}</textarea></label>
        <label class="f"><span>The plan of a school or workplace <small>(optional)</small></span><textarea id="pc-other" rows="2" maxlength="400">${esc(c.other)}</textarea></label>`)}
      ${sec('stations', f.stations, 'Radio stations', `<p class="note">Tune your local FM news stations now, and write them down.</p>${rowsOf(c.stations, CM.MAX_STATIONS).map(r => pair('pc-station', r, 'Station', 'Frequency', 'name', 'freq', 'decimal')).join('')}${c.stations.length < CM.MAX_STATIONS ? more('more', '+ Another station') : ''}`)}
      ${sec('triggers', !!c.triggers, 'What would make us leave', `<label class="f">Your triggers, in your own words<textarea id="pc-triggers" rows="2" maxlength="400" placeholder="Water in the street. The building is not safe. We are told to go.">${esc(c.triggers)}</textarea></label>`)}
      ${petsN() ? sec('pets', !!c.pets, 'Our animals', `<label class="f">Two places that take them, with their numbers, and the vet<textarea id="pc-pets" rows="2" maxlength="400">${esc(c.pets)}</textarea></label>`) : `<input type="hidden" id="pc-pets" value="${esc(c.pets)}">`}
      <label class="c"><input id="pc-printed" type="checkbox"${c.printed ? ' checked' : ''}><span>On paper (printed or written): a copy for each of us, and one by the door</span></label>
      <label class="c"><input id="pc-share" type="checkbox"${c.shared ? ' checked' : ''}><span>Share it with my household’s devices</span></label>
      <p class="note">${S.sync.code ? 'Shared, it travels through your encrypted sync and is in backup files.' : 'Shared, it is kept with your settings and is in backup files.'} Not shared, it stays on this phone only. It is never sent to an online AI.</p>
      <div class="dlg-foot"><button class="btn small" type="button" data-x="print">Print</button><button class="btn primary grow" type="submit">Save</button></div></form>`;
    dlg.scrollTop = top;
  };
  /** Keeps the card where its owner chose, and sets what the page reads: a part that is filled in is a yes; an empty one changes nothing. */
  const keep = async () => {
    const s = S.settings, t = today(), card = { ...c, updated: t }, f = CM.cardFlags(card), sit = s.situation = s.situation || {}, a = sit.answers = { ...(sit.answers || {}) };
    delete card.shared;
    try { if (c.shared) localStorage.removeItem(PLAN_KEY); else localStorage.setItem(PLAN_KEY, JSON.stringify(card)); }
    catch (e) { if (!c.shared) { toast('This phone would not keep the card. Its storage is blocked or full.'); return false; } }
    if (c.shared) s.plan = card; else delete s.plan;
    if (f.places) a.rally = 'yes';
    if (f.contact) a.outContact = 'yes';
    if (f.jobs) a.whoDoes = 'yes';
    a.paperContacts = f.numbers && c.printed ? 'yes' : c.printed ? a.paperContacts || 'no' : 'no';
    s.comms = { ...CS(), stations: f.stations, cardAt: t };
    // What Leaving and Pets read: not the words, which stay where the card is kept, but whether they are written.
    if (c.triggers) a.trigger = 'yes';
    s.leaving = { ...pillarState('leaving'), triggers: !!c.triggers };
    s.petcare = { ...pillarState('pets'), card: !!c.pets };
    return guard(saveSettings);
  };
  openDlg(() => {
    paint();
    dlg.onchange = sync; dlg.oninput = sync;
    dlg.onsubmit = async e => { e.preventDefault(); read(); if (await keep()) { dlg.close(); refresh(); toast(c.shared ? 'Plan card saved, and shared with your household.' : 'Plan card saved on this phone.'); } };
    dlg.onclick = e => { const b = e.target.closest('[data-x]'); if (!b) return; if (b.dataset.x === 'close') return dlg.close(); if (b.dataset.x === 'more') { read(); return paint(); } if (b.dataset.x === 'print') { read(); if (!CM.cardLines(c).length) return toast('Fill in the card first.'); printPlan(c); } };
  });
}
/** The drill with the phones off: what to do, and the day it was last run. It counts for a year. */
function openCommsDrill() {
  openDlg(() => {
    const paint = () => {
      const at = CS().drill, ok = CM.fresh(at, today()), D = CM.DRILL;
      dlg.innerHTML = `<div class="dlg prf cdr"><div class="dlg-head"><span class="thg-h"><span class="th-ico">${svg(TP_ICON.moon)}</span><h2>${esc(D.name)}</h2></span><button class="btn small" type="button" data-x="close">Close</button></div>
        <p class="note slt-for">${esc(D.title)} · ${esc(D.takes)} · <b class="slt-tier">${ok ? `Run on ${esc(fdate(at))}` : at ? `Last run ${esc(fdate(at))}: due again` : 'Not run yet'}</b></p>
        <ol class="cdr-how">${D.how.map(h => `<li>${esc(h)}</li>`).join('')}</ol><p class="note">${esc(D.safe)}</p>
        <div class="dlg-foot">${at ? '<button class="btn small" type="button" data-x="undo">Not run</button>' : ''}<button class="btn primary grow" type="button" data-x="done">We ran it today</button></div></div>`;
    };
    paint();
    dlg.onclick = async e => {
      const x = (e.target.closest('[data-x]') || { dataset: {} }).dataset.x;
      if (x === 'close') return dlg.close();
      if (x !== 'done' && x !== 'undo') return;
      const cs = { ...CS() }; if (x === 'done') cs.drill = today(); else delete cs.drill;
      S.settings.comms = cs;
      if (await guard(saveSettings)) { refresh(); if (x === 'done') { dlg.close(); toast('Phones-off drill logged. It counts for a year.'); } else paint(); }
    };
  });
}
/** Comms: the jobs covered with the networks down, then the three parts. */
function viewComms() {
  const c = commsCtx(), j = CM.jobs(c), M = threeNow('comms', { c }), nextJob = CM.JOBS.find(x => !j[x.id]), f = CM.cardFlags(planCard());
  const tile = x => `<span class="cm-job${j[x.id] ? ' on' : ''}">${svg(CM_ICON[x.id])}<b>${x.name}</b><i aria-hidden="true">${j[x.id] ? '✓' : '–'}</i></span>`;
  const hero = `<section class="wp-hero cm-hero" aria-label="${j.n} of 3 jobs covered with the networks down: ${CM.JOBS.map(x => `${x.name.toLowerCase()} ${j[x.id] ? 'yes' : 'no'}`).join(', ')}.">
      <div class="cm-jobs" aria-hidden="true">${CM.JOBS.map(tile).join('')}</div>
      <div class="wp-fig"><span class="mono">Networks down</span><div class="wp-n"><b>${j.n}</b><span>of 3 jobs</span></div><p class="wp-to">${nextJob ? `Next: <b>${nextJob.name}</b> · ${esc(nextJob.what.toLowerCase())}` : 'Hear, reach and find: covered'}</p></div></section>`;
  const card = `<button class="tp-note cm-card${f.filled === f.of && f.printed ? ' ok' : ''}" type="button" data-act="tp-go" data-v="plancard" aria-label="The plan card: ${f.filled} of ${f.of} parts filled in${f.printed ? ', on paper' : ', not on paper yet'}. Open it."><span class="tp-n-i">${svg(CM_ICON.card)}</span><span class="tp-n-t"><b>The plan card</b><small>${f.filled} of ${f.of} filled in · ${f.printed ? 'on paper' : 'not on paper yet'}</small></span><i aria-hidden="true">›</i></button>`;
  return `<div class="wpage hpage tpage" data-pillar="comms"><div class="wp-head"><h1>Comms</h1></div>${hero}${card}${tpBody('comms', M, { icons: CM_ICON })}</div>`;
}

// ---------- keeping what is logged ----------
// Everything lives in this browser's storage. A browser may clear the storage of a site it has not seen for a while; an app on the
// Home Screen is kept, and a backup file is the household's own copy whatever happens. Until both are done, Home says so once.
const KEEP_LATER = 'prep.keep.later', KEEP_DAYS = 7;
const isInstalled = () => { try { return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true; } catch (e) { return false; } };
const keepLater = () => { try { const d = localStorage.getItem(KEEP_LATER); return !!d && d > today(); } catch (e) { return false; } };
/** What is still to do: { install, backup }. Nothing is asked before the first run is finished. */
const keepNeeds = () => { const done = !!((S.settings.journey || {}).finished); return { install: done && !isInstalled(), backup: done && !S.lastBackupAt }; };
const keepDue = () => { const k = keepNeeds(); return (k.install || k.backup) && !keepLater(); };
function openKeep() {
  const k = keepNeeds(), ua = navigator.userAgent || '', ios = /iPhone|iPad|iPod/.test(ua), tick = svg('<path d="m5 12.5 4.500 4.500L19 7.500"/>');
  const how = ios ? '<ol class="kp-how"><li>Tap <b>Share</b>, the square with an arrow.</li><li>Tap <b>Add to Home Screen</b>.</li><li>Open Prep from its icon from then on.</li></ol>'
    : S.installEvt ? '<div class="actions start"><button class="btn primary" type="button" data-x="install">Install Prep</button></div>'
    : '<ol class="kp-how"><li>Open your browser’s menu.</li><li>Tap <b>Install app</b> or <b>Add to Home screen</b>.</li><li>Open Prep from its icon from then on.</li></ol>';
  openDlg(() => {
  dlg.innerHTML = `<div class="dlg kp"><div class="dlg-head"><h2>Keep your data</h2><button class="btn small" type="button" data-x="close">Close</button></div>
      <p class="note">What you log lives only on this phone, in this browser. Two steps keep it.</p>
      <section class="kp-step${k.install ? '' : ' done'}" aria-label="Step 1: put Prep on your Home Screen. ${k.install ? 'Not done yet' : 'Done'}."><span class="kp-n" aria-hidden="true">${k.install ? '1' : tick}</span><div><b>Put Prep on your Home Screen</b>
        <small>${k.install ? 'A browser can clear a site it has not seen for a while. An app on the Home Screen is kept, and opens with no connection.' : 'Done: this is the installed app.'}</small>${k.install ? how : ''}</div></section>
      <section class="kp-step${k.backup ? '' : ' done'}" aria-label="Step 2: save a backup file. ${k.backup ? 'Not done yet' : 'Done'}."><span class="kp-n" aria-hidden="true">${k.backup ? '2' : tick}</span><div><b>Save a backup file</b>
        <small>${k.backup ? 'Your own copy if the phone is lost, and how you move to another one. Lock it with a passphrase.' : `Done: last saved ${esc(fdate(S.lastBackupAt.slice(0, 10)))}.`}</small>
        ${k.backup ? '<div class="actions start"><button class="btn primary" type="button" data-x="backup">Open Backup</button></div>' : ''}</div></section>
      <div class="dlg-foot">${k.install || k.backup ? '<button class="btn small" type="button" data-x="later">Remind me in a week</button>' : ''}<button class="btn primary grow" type="button" data-x="close">Done</button></div></div>`;
  dlg.onclick = e => { const b = e.target.closest('[data-x]'); if (!b) return; const x = b.dataset.x;
    if (x === 'close') { dlg.close(); renderBanner(); }
    else if (x === 'later') { try { localStorage.setItem(KEEP_LATER, new Date(Date.now() + KEEP_DAYS * 864e5).toISOString().slice(0, 10)); } catch (z) { /* asked again next time */ } dlg.close(); renderBanner(); }
    else if (x === 'backup') { dlg.close(); OPEN.add('backup'); try { sessionStorage.setItem('prep.open', [...OPEN].join(',')); } catch (z) { /* ignore */ } if (location.hash === '#more') render(); else location.hash = '#more'; }
    else if (x === 'install' && S.installEvt) { const ev = S.installEvt; S.installEvt = null; ev.prompt(); dlg.close(); renderBanner(); } };
  });
}

// ---------- feedback ----------
/** Opens the household's way to report something, with the version line and nothing about the household. */
async function sendFeedback() {
  let build = '';
  try { const r = await fetch('./version.json', { cache: 'force-cache' }); if (r.ok) build = String((await r.json()).build || ''); } catch (e) { /* the line goes without its build */ }
  const line = FB.about({ version: APP_VERSION, build, ua: navigator.userAgent, installed: isInstalled() }), L = FB.link(FEEDBACK_URL, line);
  if (!L) return;
  if (!L.filled) { try { await navigator.clipboard.writeText(line); toast('Version line copied. Paste it into the form.'); } catch (e) { toast(line); } }
  if (L.kind === 'mail') location.href = L.href; else window.open(L.href, '_blank', 'noopener');
}

// ---------- places the household says it has ----------
/**
 * A new household starts with its home only. A grab bag becomes a place when it says it has one for each adult, or one to share;
 * a vehicle when it says it has one. Each is made once: a place the household then removes is not brought back.
 */
function settlePlaces() {
  const s = S.settings, sit = s.situation || {}, a = sit.answers || {}, made = { ...(s.placesMade || {}) };
  if (S.error || SYNC.busy) return false;
  const add = [];
  if (!made.bags && (a.bagEach === 'yes' || a.bagEach === 'one')) { made.bags = true;
    if (!locsOf('bag').length) { const n = a.bagEach === 'yes' ? Math.max(1, Math.min(2, adultsN())) : 1; for (let k = 1; k <= n; k++) if (!s.locations.includes('Bag ' + k)) add.push('Bag ' + k); } }
  if (!made.car && (a.hasCar === 'yes' || a.hasCar === 'two')) { made.car = true; if (!locsOf('vehicle').length && !s.locations.includes('Car')) add.push('Car'); }
  if (JSON.stringify(made) === JSON.stringify(s.placesMade || {})) return false;
  s.placesMade = made;
  if (add.length) s.locations = [...s.locations, ...add];
  return true;
}

// ---------- Power: the loads, and what shedding them buys ----------
// The same list as "What you keep on" (settings.devices), read as three tiers that can be shed (js/loads.js). A load switched off
// here is a what-if for this visit: the runtime on the page moves, and nothing that is saved does. Watts, hours and the tier of a
// load are changed in its own sheet, and saved.
const LOADS = { off: new Set(), target: '3d', sky: 'off' };
/**
 * A fan logged as gear is a load too. Each battery or USB fan kept at home has a row of its own in what the household keeps on,
 * made and kept by the app, so that it is never typed twice: Shelter's nights and Power's loads read the same row. The row starts
 * from the fan's own facts where it has them (what it draws, the hours a day it would run), and from a typical figure that says so
 * where it has none. From then on the row is the household's to change. It leaves when the fan leaves the gear.
 * A household that typed one figure for everything is left alone: a row here would take that figure's place.
 */
function settleLoads() {
  const s = S.settings;
  if (S.error || SYNC.busy || ownUse() > 0) return false;
  const q = i => C.num(i.qty) || 0, fans = live().filter(i => i.area === 'kit' && i.type === 'shelter' && i.kind === 'fan' && q(i) > 0 && !C.elsewhere(i, s));
  const next = LD.linkFans(devsOf(), fans.map(it => ({ id: it.id, name: it.name, qty: q(it), cell: FX.valueOf(it, 'cell'), w: FX.valueOf(it, 'draw_w'), h: FX.valueOf(it, 'use_h') })),
    { fan: DEV.kindOf('fan'), usbfan: DEV.kindOf('usbfan') }, FX.CELLS.map(c => c[0]));
  if (!next) return false;
  s.devices = next;
  return true;
}
/** What the Loads page is read from: the stores as Power counts them, the panels and their watts, the best station's steady watts. */
function loadsCtx() {
  const s = S.settings, a = (s.situation || {}).answers || {}, q = i => C.num(i.qty) || 0, home = live().filter(i => q(i) > 0 && C.atHome(i, s));
  const pn = stopEval().needs.find(n => n.id === 'power'), usable = pn && pn.lines && pn.lines[0] ? pn.lines[0].have : 0;      // the same stores as Power's days
  const panels = home.filter(i => i.area === 'kit' && i.type === 'power' && i.kind === 'solar'), panelW = panels.reduce((x, p) => x + q(p) * (FX.valueOf(p, 'watts') || 0), 0);
  const stations = home.filter(i => i.area === 'power' && i.type === 'station'), outW = stations.reduce((m, i) => Math.max(m, C.num((i.spec || {}).out_w) || 0), 0) || null;
  const off = [...LOADS.off], D = LD.draw(s, off), sky = panelW > 0 ? LOADS.sky : 'off', sun = LD.harvest(panelW, sky, s), run = LD.runtime(usable, D.wh, sun);
  const T = LD.TARGETS.find(t => t.id === LOADS.target) || LD.TARGETS[1], R = LD.rows(s), kinds = R.map(r => r.d.kind);
  return { s, usable, station: stations.length > 0, logged: !!(pn && pn.logged), panels, panelW, panelOpen: panels.find(p => !(FX.valueOf(p, 'watts') > 0)) || null, outW, off, D, sky, sun, run, T, reach: LD.reach(run.hours, T.hours), R,
    must: LD.runtime(usable, LD.draw(s, R.filter(r => r.tier !== 'bare').map(r => r.id)).wh, 0),
    ask: { medical: [].concat(a.dependence || []).includes('power') && !kinds.some(k => k === 'cpap' || k === 'medical'), fridge: !!a.fridgeDays && a.fridgeDays !== 'none' && !kinds.includes('fridge') } };
}
const ldTell = hours => { const t = LD.tell(hours); return t.n === null ? { n: '∞', unit: '', said: 'as long as the sun does' } : { n: t.n >= 10 ? n0(t.n) : n1(t.n), unit: t.unit, said: `${t.n >= 10 ? n0(t.n) : n1(t.n)} ${t.unit === 'hrs' ? 'hours' : t.unit === 'hr' ? 'hour' : 'days'}` }; };
/** Power, as loads: what the stores give, how long they last with what is switched on, and what each load costs. */
function viewLoads() {
  const c = loadsCtx(), s = c.s, t = ldTell(c.run.hours), none = c.run.state === 'none', next = !c.reach.met && !none ? LD.shedNext(s, c.off) : null;
  const gain = next ? LD.runtime(c.usable, LD.draw(s, [...c.off, next.id]).wh, c.sun).hours - c.run.hours : 0, g = ldTell(gain);
  const seg = (list, cur, act, label) => `<div class="seg ld-seg" role="group" aria-label="${label}">${list.map(([v, nm]) => `<button type="button" data-act="${act}" data-v="${v}" aria-pressed="${cur === v}">${nm}</button>`).join('')}</div>`;
  const state = none ? 'No stored power logged yet' : c.run.state === 'sun' ? 'The sun puts back what you use' : c.run.state === 'night' ? 'Your stores hold less than a day of this: they empty before the sun is back' : c.reach.met ? `Reaches ${c.T.name}` : `<b>${c.reach.pct}%</b> of ${c.T.name}`;
  const hero = `<section class="wp-hero ld-hero" aria-label="${none ? 'No stored power logged yet.' : `Estimated runtime: ${t.said}, with what is switched on. ${c.reach.met ? `It reaches ${c.T.name}` : `${c.reach.pct}% of ${c.T.name}`}. Usable: ${n0(c.usable)} watt-hours. Draw: ${n0(c.D.wh)} watt-hours a day${c.sun > 0 ? `. The sun puts back ${n0(Math.min(c.sun, c.D.wh))}` : ''}.`}">
      <svg class="ld-batt${c.reach.met ? ' met' : ''}" viewBox="0 0 120 168" aria-hidden="true"><rect class="cap" x="44" y="4" width="32" height="10" rx="3"/><rect class="rim" x="14" y="14" width="92" height="148" rx="12"/>
        <rect class="fill" x="20" y="${(20 + 136 * (1 - c.reach.pct / 100)).toFixed(1)}" width="80" height="${(136 * c.reach.pct / 100).toFixed(1)}" rx="7"/>
        <text class="bw" x="60" y="82" text-anchor="middle">${n0(c.usable)}</text><text class="bu" x="60" y="100" text-anchor="middle">Wh usable</text></svg>
      <div class="wp-fig"><span class="mono">Runtime · estimate</span><div class="wp-n"><b>${none ? '–' : t.n}</b><span>${none ? '' : t.unit}</span></div>
        <span class="wp-bar" aria-hidden="true"><i style="width:${c.reach.pct}%"></i></span><p class="wp-to">${state}</p></div></section>
    <div class="ld-set"><div><span class="mono">Target</span>${seg(LD.TARGETS.map(x => [x.id, x.name]), c.T.id, 'ld-target', 'The runtime to reach')}</div>
      ${c.panels.length ? `<div><span class="mono">Sun</span>${c.panelW > 0 ? seg(LD.SKIES, c.sky, 'ld-sky', 'The sky') : `<button class="link" type="button" data-act="edit" data-id="${esc(c.panelOpen.id)}">Add your panel’s watts to count the sun ›</button>`}</div>` : ''}</div>
    <div class="ld-facts" role="group" aria-label="The sum"><span><span class="mono">Usable</span><b>${n0(c.usable)} Wh</b></span><span><span class="mono">Draw</span><b>${n0(c.D.wh)} Wh/day</b></span>${c.panelW > 0 && c.sky !== 'off' ? `<button type="button" data-act="ld-sun" aria-label="The sun puts back ${n0(c.sun)} watt-hours a day: ${n0(c.panelW)} watts of panel, ${Math.round(LD.PANEL_GIVES * 100)}% of the label, ${n1(LD.sunHours(s))} hours of full sun${LD.sunOwn(s) ? '' : ', a typical figure'}${c.sky === 'cloudy' ? ', under heavy cloud' : ''}. Change the hours."><span class="mono">Sun${LD.sunOwn(s) ? '' : ' · typical'}</span><b>+${n0(c.sun)} Wh/day ›</b></button>` : ''}</div>`;
  const cta = none ? '<button class="wp-cta" type="button" data-act="tp-go" data-v="addpower"><b>Log a power bank or a power station</b><span>›</span></button>'
    : next ? `<button class="wp-cta" type="button" data-act="ld-toggle" data-v="${esc(next.id)}"><b>Shed ${esc(next.d.name)}: +${g.n} ${g.unit}</b><span>${esc((LD.TIERS.find(x => x.id === next.tier) || {}).name || '')} ›</span></button>` : '';
  // The rows. A load is a switch and a row: the switch is the what-if, the row opens the load's own sheet.
  // Two warnings, and neither moves a number: a load that draws more than the station can give, and a mains load with no station to plug into.
  const row = r => { const on = !LOADS.off.has(r.id), d = r.d, big = LD.over(r, c.outW), bare = !big && r.socket && !c.station && c.usable > 0 && (r.w || 0) > 0;
    return `<li class="ld-row${on ? '' : ' off'}${big || bare ? ' warn' : ''}"><button class="ld-sw" type="button" role="switch" aria-checked="${on}" data-act="ld-toggle" data-v="${esc(r.id)}" aria-label="${esc(d.name)}: ${on ? 'on' : 'off'}. Switch it ${on ? 'off' : 'on'}, to see the runtime."><i></i></button>
      <button class="ld-main" type="button" data-act="ld-edit" data-v="${esc(r.id)}" aria-label="${esc(d.name)}${r.n > 1 ? `, ${r.n} of them` : ''}: ${esc(devSpec(d))}, ${n0(r.wh)} watt-hours a day${d.est ? ', a typical figure' : ''}${big ? `. It draws more than your station’s ${n0(c.outW)} watts` : bare ? '. It needs a mains socket, and no power station is logged: a power bank cannot run it' : ''}. Change it."><span class="pd-ico">${svg(DEV.kindOf(d.kind).icon)}</span>
        <span class="ld-t"><b>${esc(d.name)}${r.n > 1 ? ` × ${r.n}` : ''}</b><small>${esc(devSpec(d))}${d.est ? ' · typical' : ''}${d.gear ? ' · from your gear' : ''}</small>${big ? `<em>Over your station’s ${n0(c.outW)} W</em>` : bare ? '<em>Needs a mains socket: no power station logged</em>' : ''}</span><b class="ld-wh">${n0(r.wh)} Wh</b><i aria-hidden="true">›</i></button></li>`; };
  const prompt = (kind, text) => `<li class="ld-row ask"><span class="ld-sw none" aria-hidden="true"></span><button class="ld-main" type="button" data-act="ld-add" data-v="${kind}"><span class="pd-ico">${svg(DEV.kindOf(kind).icon)}</span><span class="ld-t"><b>${text}</b><small>Its watts and hours, from its label</small></span><b class="ld-wh">+</b><i aria-hidden="true">›</i></button></li>`;
  const phones = Math.max(0, C.num(s.phones) ?? Math.round(C.peopleOf(s).adults)), lock = `<span class="ld-sw lock" aria-hidden="true">${svg(TP_ICON.lock)}</span>`, ico = `<span class="pd-ico">${svg(AREA_ICON.power)}</span>`;
  const floorRow = c.D.single ? `<li class="ld-row fixed">${lock}<button class="ld-main" type="button" data-act="ld-add" data-v="" aria-label="Your one figure for everything: ${n0(c.D.floor)} watt-hours a day. List your devices instead, to shed them one by one.">${ico}<span class="ld-t"><b>Your one figure for everything</b><small>List your devices to shed them</small></span><b class="ld-wh">${n0(c.D.floor)} Wh</b><i aria-hidden="true">›</i></button></li>`
    : `<li class="ld-row fixed">${lock}<a class="ld-main" href="#more" aria-label="Phones and one light: ${n0(c.D.floor)} watt-hours a day, always on. ${plural(phones, 'phone')} in low-power mode, and a little for light. The figures are in Settings.">${ico}<span class="ld-t"><b>Phones and one light</b><small>${plural(phones, 'phone')} × ${n0((C.num(s.phoneWh) ?? 18) / 2)} Wh + ${n0(C.num(s.otherWh) ?? 10)} Wh light</small></span><b class="ld-wh">${n0(c.D.floor)} Wh</b><i aria-hidden="true">›</i></a></li>`;
  const tier = T => { const mine = c.R.filter(r => r.tier === T.id), sum = mine.filter(r => !LOADS.off.has(r.id)).reduce((x, r) => x + r.wh, 0) + (T.id === 'bare' ? c.D.floor : 0);
    const asks = (T.id === 'bare' && c.ask.medical ? prompt('medical', 'Add your medical equipment') : '') + (T.id === 'comfort' && c.ask.fridge ? prompt('fridge', 'Add your fridge') : '');
    return `<section class="ld-tier t-${T.id}" aria-label="${T.name}: ${n0(sum)} watt-hours a day switched on"><div class="tp-h"><span class="mono">${T.name}<small> · ${T.what}</small></span><em class="mono">${n0(sum)} Wh</em></div>
      <ul class="ld-rows">${T.id === 'bare' ? floorRow : ''}${mine.map(row).join('')}${asks}${!mine.length && !asks && T.id !== 'bare' ? '<li class="ld-none mono">Nothing listed</li>' : ''}</ul></section>`; };
  const sock = c.D.idle > 0 ? `<button class="tp-note" type="button" data-act="ld-idle" aria-label="Making mains power: ${n0(c.D.idle)} watt-hours a day. Your station’s socket burns ${n0(C.idleW(s))} watts for the ${n1(c.D.socketH)} hours it is on${C.num(s.idleW) === null ? ', a typical figure' : ''}. Change it."><span class="tp-n-i">${svg(PLUG)}</span><span class="tp-n-t"><b>${n0(c.D.idle)} Wh a day makes mains power</b><small>${n0(C.idleW(s))} W × ${n1(c.D.socketH)} h socket on${C.num(s.idleW) === null ? ' · typical' : ''}. On USB or DC a load skips it</small></span><i aria-hidden="true">›</i></button>` : '';
  return `<div class="wpage hpage tpage ldpage" data-pillar="power"><div class="wp-head"><h1>Power</h1><div class="lo-seg three" role="group" aria-label="Which view of power"><button type="button" data-act="go" data-v="#power" aria-pressed="false">Plan</button><button type="button" aria-pressed="true">Loads</button><button type="button" data-act="tp-items" data-v="power" aria-pressed="false">Items</button></div></div>
    ${hero}${cta}${LD.TIERS.map(tier).join('')}${sock}
    <div class="ld-foot"><button class="btn" type="button" data-act="ld-add" data-v="">+ Add a load</button>${c.off.length ? '<button class="link" type="button" data-act="ld-reset">Switch all back on</button>' : ''}</div>
    <p class="note ld-plan">A switch here is a what-if: nothing is saved. Plan and your rank count Must keep only${none ? '' : `: <b>${readDays(c.must.hours / 24)} ${readDays(c.must.hours / 24) === '1' ? 'day' : 'days'}</b>`}.</p></div>`;
}

// ---------- Shelter, Leaving and Pets ----------
// Three pillars on the page every pillar has (js/three.js), each read from what the app already holds: Shelter from the gear at
// home, the climate and the fans among what is kept on (js/shelter.js); Leaving from the bags, the car, the place and the door
// drill (js/leaving.js); Pets from the animals' own packs (js/pets.js). What only the household can say is asked once, on a row
// of its own, and kept with the settings: settings.shelter, settings.leaving, settings.petcare.
const SH_ICON = { fan: '<circle cx="12" cy="9.500" r="6.500"/><path d="M12 9.500V5.200M12 9.500l3.700 2.100M12 9.500l-3.700 2.100"/><path d="M12 16v4M8.500 20h7"/>', nights: TP_ICON.moon,
  net: '<path d="M4 20V11a8 8 0 0 1 16 0v9M4 15h16M9 3.700V20M15 3.700V20"/>', bed: '<path d="M3 18v-6h14a3 3 0 0 1 3 3v3M3 15h17M3 18v2M20 18v2M6 12V9h5v3"/>', room: '<path d="M5 20V4.500h9V20M14 7.500l5 1.500v11M3 20h18M11 12.500h.01"/>',
  cover: GEAR.CAP_ICON.shelter, night: TP_ICON.moon };
const LV_ICON = { bag: GEAR.CAP_ICON.carry, place: ICON.place, triggers: '<path d="M12 3.500 21 19.500H3z"/><path d="M12 10v4.500M12 17h.01"/>',
  way: '<path d="M4 16.500h16M6 16.500l1.400-5a2 2 0 0 1 1.900-1.500h5.400a2 2 0 0 1 1.900 1.500l1.400 5"/><circle cx="8" cy="17" r="1.500"/><circle cx="16" cy="17" r="1.500"/>', shut: TP_ICON.kit,
  drill: '<circle cx="12" cy="13.500" r="7"/><path d="M12 9.500v4l2.500 2M9.500 3.500h5"/>', stay: '<path d="M4 11.500 12 4l8 7.500M6 10v10h12V10M10 20v-5h4v5"/>', early: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l-3 2"/>' };
const PT_ICON = { days: AREA_ICON.pets, carry: GEAR.CAP_ICON.carry, papers: CM_ICON.reach, places: ICON.place };
const PS_KEY = { shelter: 'shelter', leaving: 'leaving', pets: 'petcare' };
const pillarState = p => { const v = S.settings[PS_KEY[p]]; return v && typeof v === 'object' ? v : {}; };
const saidOf = p => { const v = pillarState(p).said; return v && typeof v === 'object' ? v : {}; };
/**
 * Something only the household can say, from a row of Shelter, Leaving or Pets: asked once, kept with the settings with the day it
 * was said, and taken back the same way. Three of them are answers the interview already holds: they are read and written there,
 * so that the two never disagree.
 */
async function pillarSay(pillar, id) {
  const q = (({ shelter: SH.SAY, leaving: LVG.SAY, pets: PT.SAY })[pillar] || {})[id];
  if (!q) return;
  const s = S.settings, sit = s.situation = s.situation || {}, a = sit.answers = { ...(sit.answers || {}) }, st = { ...pillarState(pillar), said: { ...saidOf(pillar) } };
  const ANS = { 'leaving:door': ['bagWhere', 'door', 'closet'], 'leaving:carried': ['bagCarried', 'yes', 'no'], 'pets:papers': ['petRecords', 'yes', 'no'] }[`${pillar}:${id}`];
  const was = ANS ? a[ANS[0]] === ANS[1] : !!st.said[id];
  if (!(await ask(was ? 'You said yes to this. Take it back?' : q[0], was ? 'Take it back' : q[1]))) return;
  if (ANS) a[ANS[0]] = was ? ANS[2] : ANS[1]; else if (was) delete st.said[id]; else st.said[id] = today();
  s[PS_KEY[pillar]] = st;
  if (await guard(saveSettings)) refresh();
}

/** What Shelter is read from (js/shelter.js). Nothing is guessed: the kit follows what the household says of its nights, or what the app reads from its climate until then. */
function shelterCtx() {
  const s = S.settings, a = (s.situation || {}).answers || {}, st = pillarState('shelter'), said = saidOf('shelter'), t = today(), q = i => C.num(i.qty) || 0;
  const mine = live().filter(i => q(i) > 0 && !C.elsewhere(i, s)), kit = (type, kind) => mine.filter(i => i.area === 'kit' && i.type === type && i.kind === kind), n = list => list.reduce((x, i) => x + q(i), 0);
  const cl = NEED.climateOf(s), read = SH.reading(cl ? { id: cl.id, hot: cl.hot } : null, a.heat), K = SH.kitFor(st.nights, read);
  const heads = Math.max(1, Math.round(C.peopleOf(s).heads)), own = C.num(st.beds), beds = own !== null && own >= 1 ? Math.round(own) : heads;
  const devs = devsOf(), isFan = d => ['fan', 'ceilfan', 'usbfan'].includes(d.kind) && (C.num(d.h) || 0) > 0 && (C.num(d.w) || 0) > 0, fanListed = devs.some(isFan);
  // The nights: Power's own days at the bare minimum, with the fans kept on. The same sum as Home's, on the household's own watts and hours.
  const nights = K.hot && fanListed ? needDays(stopEval({ devices: devs.map(d => (isFan(d) ? { ...d, keep: 'bare' } : d)) }), 'power') : null;
  const gc = gradeCtx(), tier = id => mine.reduce((x, i) => { const at = GR.ladderFor(i); return at && at.where === 'home' && at.id === id ? Math.max(x, (GR.gradeOf(i, gc) || {}).tier || 0) : x; }, 0);
  const dg = HS().dengue, cj = (waysNow().jobs || []).find(j => j.id === 'charge') || { ways: [] };
  return { ...K, nightsSaid: K.by === 'said' ? st.nights : '', beds, bedsEst: !(own !== null && own >= 1), heads, fans: n(kit('shelter', 'fan')), fanListed, nights, nets: n(kit('shelter', 'net')), dengue: dg === 'yes' || dg === 'no' ? dg : '',
    tarp: n(kit('shelter', 'tarp')), cord: n(kit('tools', 'cord')), tape: n(kit('tools', 'tape')), bedding: n(kit('shelter', 'blanket')), foil: n(kit('shelter', 'foil')), solar: cj.ways.some(w => w.id === 'solar' && w.have),
    night: CM.fresh(said.night, t), fanTier: tier('fan'), netTier: tier('net'), tarpTier: tier('tarp'), bedTier: tier('bedding'), aircon: devs.some(d => d.kind === 'aircon'), station: tier('station'), said };
}
async function shelterBeds(step) {
  const c = shelterCtx(), next = Math.max(1, Math.min(20, c.beds + step));
  if (next === c.beds && !c.bedsEst) return;
  S.settings.shelter = { ...pillarState('shelter'), beds: next };
  if (await guard(saveSettings)) refresh();
}
async function shelterNights(v) {
  if (!SH.NIGHTS.some(n => n[0] === v)) return;
  S.settings.shelter = { ...pillarState('shelter'), nights: v };
  if (await guard(saveSettings)) refresh();
}
/** Shelter: the nights the fans run where the nights are hot, then the three parts. The beds and the nights are the household's own, one tap each. */
function viewShelter() {
  const c = shelterCtx(), M = threeNow('shelter', { c }), d = c.nights, logged = c.hot && c.fanListed && d !== null, t = WT.tank(logged ? d : 0), dn = readDays(logged ? d : null);
  const hero = c.hot ? `<section class="wp-hero" aria-label="${logged ? `${dn} nights your fans run on your stored power. ${t.next ? `${t.pct}% of the way to ${MARK_NAME[t.next].toLowerCase()}` : 'Past a year'}.` : 'No nights counted yet: list your fan in what you keep on.'}">
      ${lifeBar(logged ? d : 0, t.top)}
      <div class="wp-fig"><span class="mono">Mains off</span><div class="wp-n"><b>${dn}</b><span>${logged && Math.abs(d - 1) < 0.05 ? 'night' : 'nights'}</span></div>
        ${logged ? `<span class="wp-bar" aria-hidden="true"><i style="width:${t.pct}%"></i></span><p class="wp-to">${t.next ? `<b>${t.pct}%</b> to ${esc(MARK_NAME[t.next])}` : 'Past a year'}</p>` : `<p class="wp-to">${c.fanListed ? 'No stored power logged yet' : 'List your fan to count the nights'}</p>`}</div></section>`
    : `<p class="note tp-none">${c.cold ? 'Nothing runs out in a cold home: bedding lasts.' : c.by ? 'Neither heat nor cold stops sleep here. What is left is the cover, the room and one night tried.' : 'Say what your nights are like, and the kit fits them.'}</p>`;
  const chip = ([v, name]) => `<button class="chip${c.nightsSaid === v || (!c.nightsSaid && c.by === 'read' && ((v === 'hot' && c.hot) || (v === 'cold' && c.cold))) ? ' on' : ''}" type="button" data-act="sh-nights" data-v="${v}" aria-pressed="${c.nightsSaid === v}">${name}</button>`;
  const set = `<section class="sh-set" aria-label="Your nights: ${c.beds} ${c.beds === 1 ? 'bed' : 'beds'} slept in${c.bedsEst ? ', the app’s count from your people' : ''}. What stops sleep: ${c.by === 'said' ? esc((SH.NIGHTS.find(n => n[0] === c.nightsSaid) || ['', ''])[1].toLowerCase()) : c.by === 'read' ? `${c.hot ? 'heat' : 'cold'}, read from your climate` : 'not said yet'}.">
      <div class="sh-beds"><span class="mono">Beds slept in${c.bedsEst ? ' · the app’s count' : ''}</span><span class="sh-step"><button class="btn small" type="button" data-act="sh-beds" data-v="-1" aria-label="One bed fewer"${c.beds <= 1 ? ' disabled' : ''}>−</button><b>${c.beds}</b><button class="btn small" type="button" data-act="sh-beds" data-v="1" aria-label="One bed more">+</button>${c.bedsEst ? '<button class="link" type="button" data-act="sh-beds" data-v="0">That is right</button>' : ''}</span></div>
      <div class="sh-nights" role="group" aria-label="What stops sleep with the mains off"><span class="mono">What stops sleep, mains off${c.by === 'read' ? ' · read from your climate' : ''}</span><span class="sh-chips">${SH.NIGHTS.map(chip).join('')}</span></div></section>`;
  const KN = SH.know(c), know = `<ul class="hp-know">${KN.map(([k, line]) => `<li><span class="mono">${k}</span><span>${esc(line)}</span></li>`).join('')}</ul>`;
  return `<div class="wpage hpage tpage" data-pillar="shelter"><div class="wp-head"><h1>Shelter</h1><div class="lo-seg" role="group" aria-label="Which view of shelter"><button type="button" aria-pressed="true">Plan</button><button type="button" data-act="tp-gear" data-v="shelter" aria-pressed="false">Items</button></div></div>
    ${hero}${tpBody('shelter', M, { icons: SH_ICON, ask: set })}${fold('sh-know', 'Know this', plural(KN.length, 'line'), know)}</div>`;
}

/** What Leaving is read from (js/leaving.js): the bags and what the rank asks of them, the car, the place, the ways to get there, the door drill. */
function leavingCtx() {
  const s = S.settings, a = (s.situation || {}).answers || {}, st = pillarState('leaving'), q = i => C.num(i.qty) || 0, all = live().filter(i => q(i) > 0), lc = levelChecks(), flat = Object.values(lc).flat();
  const bags = bagLocs(), pack = (lc[40] || []).filter(x => !x.opt && x.loc && bags.includes(x.loc)), open = pack.find(x => !x.ok), cars = locsOf('vehicle'), seconds = locsOf('safehouse');
  const lj = (waysNow().jobs || []).find(j => j.id === 'leave') || { n: 0, ways: [], next: null }, door = proofNow().all.find(x => x.drill.id === 'door') || {};
  const of = id => flat.filter(x => String(x.id).startsWith(id + '@')), elsewhere = [].concat(a.elsewhere || []).some(x => x !== 'none'), carKit = [].concat(a.carKit || []);
  return { adults: adultsN(), bags: bags.length, packHave: pack.filter(x => x.ok).length, packOf: pack.length, packGo: open ? `lvl:40:${open.id}` : 'places', door: a.bagWhere === 'door',
    weigh: LVG.bagsRead(st.bagKg, (s.people || []).map(p => C.num((p || {}).kg)), adultsN()), carried: a.bagCarried === 'yes', place: elsewhere || seconds.length > 0, triggers: !!st.triggers,
    ways: lj.n, wayTip: lj.next ? lj.next.tip : '', byCar: lj.ways.some(w => w.id === 'car' && w.have), tank: cars.length ? of('fuel').some(x => x.ok) : a.tank === 'half', carGo: cars.length ? `thing:loc:${cars[0]}` : 'situation:vehicle',
    drill: !!door.fresh, minutes: door.last && C.num(door.last.n) !== null ? C.num(door.last.n) : null, drillAt: door.at || '', stocked: of('stock').some(x => x.ok) || a.stocked === 'yes', fuel: a.spareFuel === 'yes',
    places: seconds.length || (elsewhere ? 1 : 0), gethome: locsOf('gethome').length > 0, carKit: cars.length ? of('carkit').some(x => x.ok) : ['tools', 'jump', 'tyre'].every(k => carKit.includes(k)),
    paperMap: all.some(i => i.area === 'kit' && i.type === 'comms' && i.kind === 'map'), drybag: all.some(i => i.area === 'kit' && i.type === 'carry' && i.kind === 'drybag'), stay: a.mobility === 'no', said: saidOf('leaving') };
}
/** Leaving: the three rules and the minutes of the household's own door drill, then the three parts. The places and bags are one tap away. */
function viewLeaving() {
  const c = leavingCtx(), M = threeNow('leaving', { c }), timed = c.minutes !== null;
  const RI = { stay: LV_ICON.stay, early: LV_ICON.early, quick: LV_ICON.drill };
  const hero = `<section class="wp-hero cm-hero lv-hero" aria-label="${timed ? `${n0(c.minutes)} minutes out of the door, timed on ${fdate(c.drillAt)}${c.drill ? '' : ': due again'}.` : 'Not timed yet: run the door drill.'} Three rules: ${LVG.RULES.map(r => `${r.name}. ${r.what}`).join(' ')}">
      <ol class="lv-rules" aria-hidden="true">${LVG.RULES.map(r => `<li>${svg(RI[r.id])}<span><b>${r.name}</b><small>${esc(r.short)}</small></span></li>`).join('')}</ol>
      <div class="wp-fig"><span class="mono">Out of the door</span><div class="wp-n"><b>${timed ? n0(c.minutes) : '–'}</b><span>min</span></div><p class="wp-to">${timed ? `Timed ${esc(fdate(c.drillAt))}${c.drill ? '' : ' · due again'}` : 'Not timed yet'}</p></div></section>`;
  const stay = c.stay ? `<section class="tp-note warn" aria-label="Someone here cannot walk far, so the plan is to stay. Stock medicine and backup power at home."><span class="tp-n-i">${svg(LV_ICON.stay)}</span><span class="tp-n-t"><b>Someone here cannot walk far: the plan is to stay</b><small>Stock medicine and backup power at home. Leave by car, and early</small></span></section>` : '';
  const know = `<ul class="hp-know">${LVG.KNOW.map(([k, line]) => `<li><span class="mono">${k}</span><span>${esc(line)}</span></li>`).join('')}</ul>`;
  return `<div class="wpage hpage tpage" data-pillar="leaving"><div class="wp-head"><h1>Leaving</h1><div class="lo-seg" role="group" aria-label="Which view of leaving"><button type="button" aria-pressed="true">Plan</button><button type="button" data-act="places" aria-pressed="false">Places</button></div></div>
    ${hero}${stay}${tpBody('leaving', M, { icons: LV_ICON })}${fold('lv-know', 'Know this', plural(LVG.KNOW.length, 'line'), know)}</div>`;
}
/** The packed bags, weighed: each against the adult who carries it, where the app knows that adult's weight. */
function openBagWeigh() {
  openDlg(() => {
    const s = S.settings, bodies = (s.people || []).map(p => C.num((p || {}).kg)), n = adultsN(), kg = Array.from({ length: n }, (_, i) => C.num((pillarState('leaving').bagKg || [])[i]));
    const paint = () => {
      const R = LVG.bagsRead(kg, bodies, n);
      dlg.innerHTML = `<form class="dlg bgw" id="bag-form" novalidate><div class="dlg-head"><span class="thg-h"><span class="th-ico">${svg(LV_ICON.bag)}</span><h2>Weigh the bags</h2></span><button class="btn small" type="button" data-x="close">Close</button></div>
        <p class="note">Packed, with water in. Stand on a scale with the bag and without it. Aim for ${Math.round(LVG.BAG_AIM * 100)}% of your body weight or less, and never more than ${Math.round(LVG.BAG_MAX * 100)}%.</p>
        ${R.rows.map((r, i) => `<div class="bgw-row ${r.state}"><label class="f">${esc(opName(i))}: bag, kg<input class="bgw-kg" data-i="${i}" type="number" inputmode="decimal" min="0" max="60" step="0.1" value="${r.kg ?? ''}"></label>
          <span class="bgw-band">${r.band ? `<b>${n1(r.band.aim)} kg</b> or less<small>never over ${n1(r.band.max)} kg</small>` : '<small>Add this adult’s weight in Fit to you, and the app gives a limit</small>'}</span>
          <em class="mono">${r.state === 'heavy' ? 'Too heavy' : r.state === 'ok' ? (r.band && r.kg > r.band.aim ? 'Under the limit' : 'Good') : 'Not weighed'}</em></div>`).join('')}
        <div class="dlg-foot"><button class="btn primary grow" type="submit">Save</button></div></form>`;
    };
    paint();
    // What is typed is read without drawing the sheet again, so the field in hand keeps its place: only each row's standing moves.
    const word = r => (r.state === 'heavy' ? 'Too heavy' : r.state === 'ok' ? (r.band && r.kg > r.band.aim ? 'Under the limit' : 'Good') : 'Not weighed');
    dlg.oninput = () => { for (const el of dlg.querySelectorAll('.bgw-kg')) { const v = C.num(parseFloat(el.value)); kg[Number(el.dataset.i)] = v !== null && v > 0 && v <= 60 ? Math.round(v * 10) / 10 : null; }
      LVG.bagsRead(kg, bodies, n).rows.forEach((r, i) => { const box = dlg.querySelectorAll('.bgw-row')[i]; if (!box) return; box.className = `bgw-row ${r.state}`; box.querySelector('em').textContent = word(r); }); };
    dlg.onclick = e => { const b = e.target.closest('[data-x]'); if (b && b.dataset.x === 'close') dlg.close(); };
    dlg.onsubmit = async e => { e.preventDefault(); for (const el of dlg.querySelectorAll('.bgw-kg')) { const v = C.num(parseFloat(el.value)); kg[Number(el.dataset.i)] = v !== null && v > 0 && v <= 60 ? Math.round(v * 10) / 10 : null; }
      S.settings.leaving = { ...pillarState('leaving'), bagKg: kg.slice() };
      if (await guard(saveSettings)) { dlg.close(); refresh(); const R = LVG.bagsRead(kg, bodies, n); toast(R.ok ? 'Bags weighed: each light enough to carry.' : R.heavy ? 'Saved. A bag is too heavy for who carries it.' : 'Saved.'); } };
  });
}
/** The shut-down list: four lines for the door. It prints on its own, and one tick says it is there. */
function openShutdown() {
  openDlg(() => {
    const paint = () => {
      const on = !!saidOf('leaving').shut;
      dlg.innerHTML = `<div class="dlg gd shd"><div class="dlg-head"><span class="thg-h"><span class="th-ico">${svg(LV_ICON.shut)}</span><h2>Shut-down list</h2></span><button class="btn small" type="button" data-x="close">Close</button></div>
        <p class="note">Essential · Leaving. Read at the door, with the bag already on.</p>
        <ol class="gd-steps shd-steps">${LVG.SHUTDOWN.map((l, k) => `<li><span class="gd-n mono">${k + 1}</span><span></span><span><b>${esc(l)}</b></span></li>`).join('')}</ol>
        <button class="gd-tick${on ? ' on' : ''}" type="button" data-x="tick" aria-pressed="${on}"><i aria-hidden="true">${on ? '✓' : ''}</i><span><b>It is by the door</b><small>${on ? 'Tap to untick.' : 'Printed, or written by hand.'}</small></span></button>
        <div class="dlg-foot"><button class="btn grow" type="button" data-x="print">Print</button></div></div>`;
    };
    paint();
    dlg.onclick = async e => {
      const b = e.target.closest('[data-x]');
      if (!b) return;
      if (b.dataset.x === 'close') return dlg.close();
      if (b.dataset.x === 'print') return printShutdown();
      if (b.dataset.x !== 'tick') return;
      const st = { ...pillarState('leaving'), said: { ...saidOf('leaving') } }, was = !!st.said.shut;
      if (was) delete st.said.shut; else st.said.shut = today();
      S.settings.leaving = st;
      if (await guard(saveSettings)) { refresh(); paint(); if (!was) toast('The shut-down list is by the door.'); }
    };
  });
}
function printShutdown() {
  let box = document.getElementById('printbox');
  if (!box) { box = document.createElement('div'); box.id = 'printbox'; document.body.appendChild(box); }
  const one = `<section class="pp"><h1>Before we leave</h1><table>${LVG.SHUTDOWN.map((l, k) => `<tr><th>${k + 1}</th><td>${esc(l)}</td></tr>`).join('')}</table><p class="pp-rule">Bags, papers, keys, phones, shoes. Pets in their carriers.</p></section>`;
  box.innerHTML = one + one;
  document.body.classList.add('print-card');
  const off = () => { document.body.classList.remove('print-card'); box.innerHTML = ''; window.removeEventListener('afterprint', off); };
  window.addEventListener('afterprint', off);
  try { window.print(); } catch (e) { off(); toast('This device cannot print from here.'); }
}

/** What Pets is read from (js/pets.js): the animals' own packs at home, in the days one pack lasts one animal; the home's water; the carriers logged. */
function petsCtx() {
  const s = S.settings, a = (s.situation || {}).answers || {}, st = pillarState('pets'), q = i => C.num(i.qty) || 0, all = live().filter(i => q(i) > 0), home = all.filter(i => i.area === 'pets' && C.atHome(i, s));
  const pd = type => home.filter(i => i.type === type).reduce((x, i) => x + q(i) * (C.num(i.cap) || 0), 0);
  return { dogs: Math.max(0, Math.round(C.num(s.dogs) || 0)), cats: Math.max(0, Math.round(C.num(s.cats) || 0)), dogFood: pd('dogfood'), catFood: pd('catfood'), litter: pd('litter'), meds: a.petMeds === 'yes',
    med: PT.medDays(home.filter(i => i.type === 'petmed').map(i => ({ name: i.name, days: q(i) * (C.num(i.cap) || 0) }))), water: (stopDays().find(r => r.id === 'water') || {}).days ?? null,
    carriers: all.filter(i => i.area === 'kit' && i.type === 'carry' && i.kind === 'petcarrier').reduce((x, i) => x + q(i), 0), papers: a.petRecords === 'yes', card: !!st.card, said: saidOf('pets') };
}
/** Pets: the days to the first thing that runs out for the animals, each supply beside it, then the three parts. */
function viewPets() {
  const c = petsCtx(), M = threeNow('pets', { c }), P = PT.supplies(c), d = P.days, logged = d !== null, t = WT.tank(logged ? d : 0), dn = readDays(d);
  const line = l => `<button class="pt-l${P.first && l.id === P.first.id ? ' first' : ''}${l.days === null ? ' none' : ''}" type="button" data-act="tp-go" data-v="${esc(l.add)}" aria-label="${esc(l.name)}: ${l.days === null ? 'not counted yet' : `${readDays(l.days)} days`}. Add some."><span class="mono">${esc(l.name)}</span><b>${l.days === null ? '–' : readDays(l.days)}</b><small>${l.days === null ? 'log it' : 'days'}</small></button>`;
  const hero = `<section class="wp-hero" aria-label="${logged ? `${dn} days until the first thing runs out for your animals: ${esc(P.first.name.toLowerCase())}.` : `No number yet: ${esc(P.first ? P.first.name.toLowerCase() : 'nothing')} is not counted.`}">
      ${lifeBar(logged ? d : 0, t.top)}
      <div class="wp-fig"><span class="mono">First to run out</span><div class="wp-n"><b>${dn}</b><span>${logged && Math.abs(d - 1) < 0.05 ? 'day' : 'days'}</span></div>
        ${logged ? `<span class="wp-bar" aria-hidden="true"><i style="width:${t.pct}%"></i></span><p class="wp-to"><b>${esc(P.first.name)}</b> runs out first${t.next ? ` · ${t.pct}% to ${esc(MARK_NAME[t.next])}` : ''}</p>` : `<p class="wp-to">${P.first ? `Log their ${esc(P.first.name.toLowerCase())} to see the number` : ''}</p>`}</div></section>
    <div class="pt-lines" role="group" aria-label="Each supply, in days">${P.lines.map(line).join('')}</div>`;
  const ask = c.meds || (((S.settings.situation || {}).answers || {}).petMeds === 'no') ? '' : `<section class="tp-note ask" aria-label="Does any of them take medicine every day?"><span class="tp-n-i">${svg(HP_ICON.med)}</span><span class="tp-n-t"><b>Does any of them take medicine every day?</b><small>It is counted in days, like their food</small></span>
      <span class="tp-n-b" role="group" aria-label="Daily medicine"><button class="chip" type="button" data-act="pt-meds" data-v="yes">Yes</button><button class="chip" type="button" data-act="pt-meds" data-v="no">No</button></span></section>`;
  const KN = PT.know(c), know = `<ul class="hp-know">${KN.map(([k, line2]) => `<li><span class="mono">${k}</span><span>${esc(line2)}</span></li>`).join('')}</ul>`;
  return `<div class="wpage hpage tpage" data-pillar="pets"><div class="wp-head"><h1>Pets</h1><div class="lo-seg" role="group" aria-label="Which view of pets"><button type="button" aria-pressed="true">Plan</button><button type="button" data-act="tp-items" data-v="pets" aria-pressed="false">Items</button></div></div>
    ${hero}${tpBody('pets', M, { icons: PT_ICON, ask })}${fold('pt-know', 'Know this', plural(KN.length, 'line'), know)}</div>`;
}

// ---------- the Health page ----------
// One number first, like Water: the days with no pharmacy and no tap (js/health.js), on a bar of one segment a day, read against
// the lengths of the ranks. Under it one next step, then the parts, each on its own ladder with its kit (js/kits.js). Home's
// number is not touched. The toilet stays here until Hygiene has a page of its own.
const HP_ICON = { aid: '<rect x="3.5" y="7" width="17" height="13" rx="2"/><path d="M9 7V4.500h6V7M12 10.500v6M9 13.500h6"/>',
  med: '<rect x="2.5" y="8.5" width="19" height="7" rx="3.5" transform="rotate(-38 12 12)"/><path d="M12 8.500v7" transform="rotate(-38 12 12)"/>',
  toilet: '<path d="M6 10h12l-1.500 10h-9z"/><ellipse cx="12" cy="10" rx="7" ry="2.5"/>', ill: '<path d="M10 14.500V5a2 2 0 0 1 4 0v9.500a4 4 0 1 1-4 0z"/><path d="M12 9v8"/>',
  bleed: '<path d="M12 3.5s6 6.5 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z"/><path d="M9.500 15a2.500 2.500 0 0 0 2.500 2.500"/>',
  pharm: '<rect x="6" y="8" width="12" height="12.5" rx="2"/><path d="M8 4.500h8V8H8zM12 11.500v5M9.500 14h5"/>',
  hands: '<path d="M12 3.500s4.500 5 4.500 8.500a4.500 4.500 0 0 1-9 0c0-3.500 4.500-8.500 4.500-8.500z"/><path d="M4 18.500c2-1.500 4-1.500 6 0s4 1.500 6 0 3-1.200 4-.5"/>',
  body: '<circle cx="12" cy="6" r="2.5"/><path d="M7 20v-5.500a5 5 0 0 1 10 0V20M10 20v-4M14 20v-4"/>',
  waste: '<path d="M4.500 7h15M9 7V4.500h6V7M6.500 7l1 13h9l1-13M10 11v6M14 11v6"/>' };
const hpDays = d => (!Number.isFinite(d) || d >= 90 ? '90+' : fmtDays(d));
/**
 * What the four ladders of health are read from (js/health.js): what is logged, what the interview was told, the classes in date
 * and the places kept. Nothing here is guessed. hd: the days themselves. facts: the figures a part's sheet shows.
 */
function healthCtx() {
  const s = S.settings, tdy = today(), st = healthStock(), hd = healthDays(), t = hd.t, m = hd.m, needs = healthNeeds(), sp = spareState(), all = live();
  const P = C.peopleOf(s), heads = Math.max(1, Math.round(P.heads)), adults = adultsN(), span = H.spans(LVL.LEVELS, levelNow().passed);
  const qty = it => C.num(it.qty) || 0, past = it => !!it.bestBefore && it.bestBefore < tdy, at = (it, kinds) => kinds.includes(kindOf(it.location));
  // first aid
  const kitsAll = all.filter(it => it.area === 'kit' && it.type === 'aid' && it.kind === 'firstaid' && qty(it) > 0), kitsHome = kitsAll.filter(it => !C.elsewhere(it, s));
  const kitDated = !kitsHome.length ? null : kitsHome.some(past) ? false : kitsHome.every(it => it.bestBefore) ? true : null;
  const fresh = proofNow().skills.filter(k => k.fresh), fa = fresh.filter(k => k.kind === 'firstaid');
  const trainedN = Math.min(adults, new Set(fa.filter(k => k.who).map(k => String(k.who).trim().toLowerCase())).size + fa.filter(k => !k.who).length);
  const placeLocs = PLACE_KINDS.flatMap(k => locsOf(k));
  const aid = { heads, adults, kits: kitsHome.reduce((x, it) => x + qty(it), 0), kitDated, trained: fa.length > 0, trainedN,
    places: 1 + placeLocs.length, kitPlaces: (kitsAll.some(it => !PLACE_KINDS.includes(kindOf(it.location))) ? 1 : 0) + placeLocs.filter(l => kitsAll.some(it => it.location === l)).length };
  // the full kit: what is logged, what the household says it has, and what it says is not for it
  const kit = KT.kitState(k => (k.g ? st.kit(k.g[0], k.g[1]).length > 0 : k.s ? st.sup(k.s[0], k.s[1]).length > 0 : false), s.healthSaid || {});
  // bleeding: the class, and a tourniquet where each adult is
  const bags = bagLocs(), bl = fresh.filter(k => k.kind === 'bleed'), tqs = all.filter(it => it.area === 'kit' && it.type === 'aid' && it.kind === 'tourniquet' && qty(it) > 0);
  const bleed = { adults, cls: bl.length > 0, skill: fresh.some(k => PROOF.TQ.includes(k.kind)), trainedN: Math.min(adults, new Set(bl.filter(k => k.who).map(k => String(k.who).trim().toLowerCase())).size + bl.filter(k => !k.who).length),
    bags: bags.length, tqBags: bags.filter(l => tqs.some(it => it.location === l)).length, tqN: tqs.filter(it => !C.elsewhere(it, s)).reduce((x, it) => x + qty(it), 0) };
  // medicine: the daily ones, and the spares someone cannot do without
  const groups = medGroupsNow(), spareNeed = ['inhaler', 'allergy', 'glasses'].filter(k => needs.includes(k)), lack = spareNeed.find(k => !sp[k]);
  const SPARE = { inhaler: 'a spare inhaler at home, in date', allergy: 'a spare severe-allergy kit at home, in date', glasses: 'a spare pair of glasses or lenses' };
  const spares = all.filter(it => it.area === 'medical' && (it.type === 'inhaler' || it.type === 'allergy') && qty(it) > 0 && !past(it));
  const spareAt = kinds => ['inhaler', 'allergy'].filter(k => needs.includes(k)).every(k => spares.some(it => it.type === k && at(it, kinds)));
  const key = groups.some(g => g.vital) ? groups.filter(g => g.vital) : groups, byId = id => all.find(x => x.id === id) || {};
  const away = all.filter(it => it.area === 'medical' && it.type === 'daily' && qty(it) > 0 && !past(it) && at(it, ['safehouse', 'gethome']));
  const med = { applies: m.applies || spareNeed.length > 0, daily: groups.length > 0 || m.unlogged, some: m.some, low: m.days, unlogged: m.unlogged, open: m.open, capped: !!HS().medCap, spare: lack ? SPARE[lack] : '', cold: m.cold,
    inBag: groups.length ? key.every(g => g.parts.some(p => p.doses > 0 && at(byId(p.id), ['bag']))) : spareAt(['bag', 'gethome']),
    second: groups.length ? groups.every(g => away.filter(it => medKey(it.name) === g.key).reduce((x, it) => x + qty(it) * (C.num(it.cap) || 0), 0) >= H.FLOOR * g.perDay - 1e-9) : spareAt(['safehouse', 'gethome']) };
  // hygiene. The toilet: cat litter kept for a pet soaks up as well as any.
  const has = (area, type) => st.sup(area, type).length > 0, h = HS();
  const toilet = { plan: t.plan, flush: t.plan === 'flush' && t.flushDays > 0, bagsAny: t.bagsAny, absorb: has('hygiene', 'absorb') || st.home.some(it => it.area === 'pets' && it.type === 'litter' && qty(it) > 0), days: t.days, own: !t.est, buckets: t.buckets };
  // What is used up is counted in days by how long one lasts this household: its own word, never an assumed figure.
  const packs = type => { const its = st.sup('hygiene', type); return { n: its.reduce((x, it) => x + qty(it) * (C.num(it.cap) || 0), 0), open: its.some(it => !(C.num(it.cap) > 0)), any: its.length > 0 }; };
  const soapN = [...st.sup('hygiene', 'soap'), ...st.kit('hygiene', 'soap')].reduce((x, it) => x + qty(it), 0), soapLast = C.num(h.soapLast) || 0, sans = all.filter(it => it.area === 'hygiene' && it.type === 'sanitiser' && qty(it) > 0);
  const hands = { soap: soapN > 0, own: soapLast > 0, days: soapN * soapLast, units: soapN, last: soapLast, sanitiser: has('hygiene', 'sanitiser'), bags: bags.length, bagsSan: bags.filter(l => sans.some(it => it.location === l)).length };
  const pads = packs('sanitary'), padsMonth = C.num(h.padsMonth) || H.START.pads, needPads = needs.includes('period'), needNap = needs.includes('nappies');
  const body = { period: needPads && !sp.period ? 'period supplies at home' : '', nappies: !needNap ? '' : t.nappyPer === null ? 'say how many nappies a day' : t.nappyHave > 0 ? '' : 'nappies at home',
    padsDays: needPads ? pads.n / (padsMonth / 30) : Infinity, padsOpen: needPads && pads.open, padsEst: needPads && !C.num(h.padsMonth), padsMonth, pads: pads.n, needPads, nappyDays: needNap && t.nappyPer !== null ? t.nappyDays : Infinity };
  const rub = packs('rubbish'), rubLast = C.num(h.rubbishLast) || 0;
  const waste = { bags: rub.any, own: rubLast > 0, days: rub.n * rubLast, open: rub.open, n: rub.n, last: rubLast, place: (((s.situation || {}).answers || {}).waste) === 'room' };
  // the pharmacy, and illness
  const fever = st.sup('medical', 'fever'), ors = st.sup('medical', 'ors'), illAll = st.home.filter(it => it.area === 'medical' && (it.type === 'fever' || it.type === 'ors') && qty(it) > 0);
  const oh = H.orsHave(ors), fc = H.feverCourses(fever), orsNeed = H.orsNeedMl({ adults, kids: s.kids || {} });
  const pharm = { kids: Math.round(P.kids), fever: fever.length > 0, feverKids: fever.some(it => it.forKids), ors: ors.length > 0,
    dated: illAll.length > 0 && illAll.every(it => it.bestBefore && !past(it)), enoughOrs: H.enough(oh.ml, orsNeed, oh.unknown), enoughFever: H.enough(fc.courses, heads, fc.unknown),
    bags: bags.length, bagsWith: bags.filter(l => fever.some(it => it.location === l) && ors.some(it => it.location === l)).length };
  const masks = all.filter(it => it.area === 'kit' && it.type === 'aid' && it.kind === 'masks' && qty(it) > 0), dg = HS().dengue;
  const ill = { dengue: dg === 'yes' || dg === 'no' ? dg : '', bags: bags.length, bagsMasks: bags.filter(l => masks.some(it => it.location === l)).length };
  return { held: span.held, next: span.next, guide: /^\d{4}-\d{2}-\d{2}$/.test(String((s.healthSaid || {}).offguide || '')) ? s.healthSaid.offguide : '', kit, aid, bleed, med, pharm, ill, toilet, hands, body, waste, hd, facts: { oh, fc, orsNeed, heads, groups, kitsNeed: Math.max(1, Math.ceil(heads / H.KIT_FOR)) } };
}
/** The bar: one segment a day up to the next mark (thirty at most, each then standing for more), lit from the bottom, with the marks beside it. */
function lifeBar(days, top) {
  const X = 10, Y = 10, Wd = 58, Hh = 196, n = top <= 30 ? top : 30, per = top / n, h = Hh / n, gap = h >= 9 ? 3 : h >= 6 ? 2 : 1.2, lit = Math.min(n, Math.floor((Number.isFinite(days) ? days : top) / per + 1e-9));
  const segs = Array.from({ length: n }, (_, k) => `<rect class="sg${k < lit ? ' on' : ''}" x="${X + 5}" y="${(Y + Hh - h * (k + 1) + gap / 2).toFixed(1)}" width="${Wd - 10}" height="${(h - gap).toFixed(1)}" rx="${Math.min(5, (h - gap) / 2).toFixed(1)}"/>`).join('');
  let last = -99;
  const marks = H.MARKS.map(x => x[0]).filter(x => x <= top).reverse().filter(x => { const y = Y + Hh - Hh * x / top; if (y - last < 27) return false; last = y; return true; }).map(x => {
    const y = (Y + Hh - Hh * x / top).toFixed(1), hit = days >= x - 1e-9;
    return `<g class="mk${hit ? ' hit' : ''}${x === 14 ? ' ess' : ''}"><path d="M${X - 4} ${y}H${X + Wd + 12}"/><text x="${X + Wd + 18}" y="${(Number(y) + 2).toFixed(1)}">${x} D${hit ? ' ✓' : ''}</text><text class="nm" x="${X + Wd + 18}" y="${(Number(y) + 14).toFixed(1)}">${esc(MARK_NAME[x].toUpperCase())}</text></g>`; }).join('');
  return `<svg class="wp-tank hp-bar" viewBox="0 0 168 216" aria-hidden="true"><rect class="gl" x="${X}" y="${Y}" width="${Wd}" height="${Hh}" rx="9"/>${segs}<rect class="rim" x="${X}" y="${Y}" width="${Wd}" height="${Hh}" rx="9"/>${marks}</svg>`;
}
/** Which of the two pillars a page shows: Hygiene on its own route, Health otherwise. */
const carePillar = () => (location.hash.replace(/^#/, '').split('/')[0] === 'hygiene' ? 'hygiene' : 'health');
/**
 * The number a pillar opens with. Hygiene: the days the toilet lasts with no tap. Health: the days daily medicine lasts with no
 * pharmacy, at its lowest point. Where nothing runs out (nobody takes medicine every day; flushing water that lasts), there is
 * no number, and the page opens with the grade instead.
 */
const careNumber = (pillar, hd) => (pillar === 'hygiene' ? H.number(hd.t, null) : H.number(null, hd.m));
/** What runs out first at the toilet, in a word or two. */
const toiletFirst = t => (t.first === 'nappies' ? 'nappies' : t.plan === 'flush' && !t.bags ? 'flushing water' : 'toilet bags');
/** What makes a pillar's number true, which comes before what makes it bigger: { text, tail, run }. Null when the number already stands. */
function careFirst(c, pillar) {
  const { t, m } = c.hd, g = m.first;
  if (pillar === 'hygiene') {
    if (t.open.includes('flush')) return { text: 'Try one flush with a bucket', tail: 'then it counts', run: () => openSituation(SIT.SECTIONS.findIndex(x => x.id === 'toilet') + 1) };
    if (t.est) return { text: 'Count your toilet use for one day', tail: 'the bags are an estimate', run: () => openJourney('needs', { solo: true }) };
  } else {
    if (m.unlogged) return { text: 'Log your daily medicine', run: () => openHealthItem(null, { area: 'medical', type: 'daily' }) };
    if (g && g.open) return { text: `Say when you restock ${g.name}`, run: () => openHealthItem(g.parts[0].id) };
  }
  return null;
}
/**
 * Whether pee is kept apart from poo, in its own lidded bucket, so that only poo takes a bag. That is where a household starts: it
 * is how an emergency toilet is run, and bagging every pee asks for six times the bags. It stays so until the household says it
 * would put every use in a bag, or has counted how many pees it puts in one bag, which is the same thing said with a number.
 */
const peeApart = h => (h || {}).twin === true || ((h || {}).twin === undefined && !(C.num((h || {}).peeBag) > 0));
/** A day at the toilet as a sum, in the household's own figures. */
function toiletSum(t) {
  const h = HS(), d = t.day, q = v => (Math.abs(v - Math.round(v)) < 0.05 ? n0(v) : n1(v)), pb = C.num(h.peeBag) || H.START.perBag, qb = C.num(h.pooBag) || H.START.perBag;
  return `${d.twin ? `${q(d.poos)} poos${qb > 1 ? ` ÷ ${q(qb)}` : ''}, pee in its own bucket` : pb === 1 && qb === 1 ? `${q(d.poos)} poos + ${q(d.pees)} pees, one use to a bag` : `${q(d.poos)} poos${qb > 1 ? ` ÷ ${q(qb)}` : ''} + ${q(d.pees)} pees${pb > 1 ? ` ÷ ${q(pb)}` : ''}`} = ${q(d.bags)} bags`;
}
/** A pillar's page, Health or Hygiene: its number where something runs out, then its three parts (three.js). */
function viewCare(pillar) {
  const hyg = pillar === 'hygiene', title = hyg ? 'Hygiene' : 'Health', c = healthCtx(), R = H.read(c, S.settings.healthSaid || {}, pillar), { t, m } = c.hd, n = careNumber(pillar, c.hd);
  const fin = Number.isFinite(n.days), top = n.next ? n.next.days : 90, per = t.day.bags >= 10 ? n0(t.day.bags) : n1(t.day.bags), first = hyg ? toiletFirst(t) : m.first ? m.first.name : 'daily medicine';
  const numHero = () => `<section class="wp-hero" aria-label="${hpDays(n.days)} ${hyg ? 'days the toilet lasts with no tap' : 'days your daily medicine lasts with no pharmacy'}${n.est ? ', an estimate until you count your own day' : ''}. ${n.next ? `${n.pct}% of the way to ${n.next.name.toLowerCase()}` : 'Past three months'}. Runs out first: ${esc(first)}.">
      ${lifeBar(n.days, top)}
      <div class="wp-fig"><span class="mono">${hyg ? 'No tap' : 'No pharmacy'}<button class="whyb" type="button" data-act="hp-why" aria-label="Why this number? Overwatch explains.">Why ›</button></span>
        <div class="wp-n"><b>${hpDays(n.days)}</b><span>${Math.abs(n.days - 1) < 0.05 ? 'day' : 'days'}</span>${n.est ? '<em class="hp-est mono">Estimate</em>' : ''}</div>
        <span class="wp-bar" aria-hidden="true"><i style="width:${n.next ? n.pct : 100}%"></i></span><p class="wp-to">${n.next ? `<b>${n.pct}%</b> to ${esc(n.next.name)}` : 'Past three months'}</p>
        <p class="wp-sub"><i class="dot hdot" aria-hidden="true"></i>Runs out first <b>${esc(first)}</b></p></div></section>`;
  // Where nothing runs out there is no number: the page opens on its standing, and says why.
  const hero = fin ? numHero() : `<p class="note tp-none">${hyg ? 'Nothing runs out: your flushing water lasts.' : 'Nobody here takes medicine every day, so nothing runs out.'}</p>`;
  const a = c.aid, kitN = id => { const k = KT.readKit(c, id).filter(x => x.need && !(x.id === 'repellent' && c.ill.dengue === 'no')); return [k.filter(x => x.state).length, k.length]; };
  const [phN, phOf] = kitN('pharm'), [ilN, ilOf] = kitN('ill'), [bdN, bdOf] = kitN('body'), trio = ['tq', 'gauze', 'pressure'].filter(x => c.kit[x]).length, hn = c.hands, ws = c.waste;
  // Each part's own figure, beside its row.
  const figs = hyg ? { toilet: `${hpDays(t.days)} d`, hands: hn.own && hn.soap ? `${hpDays(hn.days)} d` : '', body: `${bdN} of ${bdOf}`, waste: ws.own && ws.bags ? `${hpDays(ws.days)} d` : '' }
    : { aid: a.kits ? plural(a.kits, 'kit') : '', skill: a.trainedN ? `${a.trainedN} trained` : '', bleed: c.kit.tq ? (trio === 3 ? 'Kit of three' : 'Tourniquet') : '', med: c.med.daily ? `${hpDays(m.days)} d` : '', pharm: `${phN} of ${phOf}`, ill: `${ilN} of ${ilOf}` };
  const groups = c.facts.groups, row = (k, b, small) => `<div class="hp-row"><span class="mono">${k}</span><span><b>${b}</b>${small ? `<small>${small}</small>` : ''}</span></div>`;
  const day = hyg ? `<div class="hp-rows">${row('Toilet', esc(toiletSum(t)), `${t.est ? 'The app’s estimate, until you count a normal day.' : 'Your own count for a normal day.'} <button class="link" type="button" data-act="hp-count">${t.est ? 'Count it' : 'Change it'}</button>`)}
      ${t.nappyPer !== null ? row('Nappies', `${n1(t.nappyPer)} a day · ${n0(t.nappyHave)} held = ${hpDays(t.nappyDays)} d`) : ''}
      ${hn.soap ? row('Soap', hn.own ? `${n0(hn.units)} × ${n0(hn.last)} days each = ${hpDays(hn.days)} d` : `${n0(hn.units)} held`, hn.own ? '' : 'Say how long one lasts you, and it counts in days. <button class="link" type="button" data-act="hp-count">Say it</button>') : ''}
      ${ws.bags ? row('Rubbish', ws.own ? `${n0(ws.n)} bags × ${n0(ws.last)} ${ws.last === 1 ? 'day' : 'days'} each = ${hpDays(ws.days)} d` : `${n0(ws.n)} bags held`, ws.own ? '' : 'Say how long one bag lasts you, and it counts in days. <button class="link" type="button" data-act="hp-count">Say it</button>') : ''}
      ${c.body.needPads ? row('Period supplies', `${n0(c.body.pads)} held ÷ ${n0(c.body.padsMonth)} a month = ${hpDays(c.body.padsDays)} d`, c.body.padsEst ? 'A month is the app’s estimate until you change it. <button class="link" type="button" data-act="hp-count">Change it</button>' : '') : ''}</div>`
    : `<div class="hp-rows">${groups.slice(0, 6).map(g => row(esc(g.name), `${fmtDays(g.low)} days at its lowest point`, `${fmtDays(g.days)} days today${g.open ? '. Say when you restock, to find the lowest point.' : `, less ${g.until} until your next restock.`}`)).join('')}</div>`;
  const KNOW = hyg ? HYGIENE_KNOW : HEALTH_KNOW, know = `<ul class="hp-know">${KNOW.map(([k, line]) => `<li><span class="mono">${k}</span><span>${esc(line)}</span></li>`).join('')}</ul>`;
  return `<div class="wpage hpage tpage" data-pillar="${pillar}"><div class="wp-head"><h1>${title}</h1><div class="lo-seg" role="group" aria-label="Which view of ${title.toLowerCase()}"><button type="button" aria-pressed="true">Plan</button><button type="button" data-act="hp-items" aria-pressed="false">Items</button></div></div>
    ${hero}${tpBody(pillar, threeCare(pillar, c, R), { ask: askNote(pillar), figs, icons: { ...HP_ICON, guide: GUIDE_ICON, skill: '<circle cx="12" cy="9" r="5"/><path d="M9.200 13.200 7.500 21l4.500-2.500 4.500 2.500-1.700-7.800"/>' }, first: careFirst(c, pillar) })}${hyg ? fold('hp-day', 'What a day takes', `${per} bags`, day) : groups.length ? fold('hp-day', 'Your daily medicine', plural(groups.length, 'medicine'), day) : ''}${fold('hp-know', 'Know this', plural(KNOW.length, 'line'), know)}</div>`;
}
/** Five lines for Hygiene. Each stands on a source listed under Sources. */
const HYGIENE_KNOW = [
  ['Hands', 'Soap and water after the toilet and before food. Sanitiser is for when there is no water.'],
  ['Toilet', 'Tie each used bag, and keep it in a bin with a lid, away from food and water.'],
  ['Flood', 'Floodwater is dirty water. Clean up in boots and gloves, and never mix bleach with another cleaner.'],
  ['Damp', 'After water gets in, dry the home within a day or two. Mould starts after that.'],
  ['Water', 'Once a week, empty, scrub or cover anything that holds water. Mosquitoes breed in it.'],
];
/** Five lines worth knowing before they are needed. Each stands on a source listed under Sources. The app gives no doses. */
const HEALTH_KNOW = [
  ['Flood', 'Stay out of floodwater. If you must go in: boots, gloves, and every wound covered.'],
  ['Wound', 'Wash it with soap and clean water, then cover it. Deep or dirty: a clinic, when one is open.'],
  ['Gut', 'Diarrhoea: rehydration salts first. Losing water is the danger.'],
  ['Fever', 'Where dengue occurs: paracetamol for a fever, never aspirin or ibuprofen. Belly pain, vomiting or bleeding in the two days after the fever goes: hospital, at once.'],
  ['Heat', 'Very hot and confused: cool the person with water at once, and get help.'],
];
/** Why the number is what it is: the two sums behind it, with the one that sets it marked. Worked out on the phone; nothing is sent. */
function openHealthWhy(pillar) {
  openDlg(() => {
    const hd = healthDays(), { t, m } = hd, n = careNumber(pillar, hd), hyg = pillar === 'hygiene', g = m.first, q = v => (v >= 100 || Math.abs(v - Math.round(v)) < 0.05 ? n0(v) : n1(v)), fin = Number.isFinite(n.days);
    const eq = (x, xs, op, y, ys, r, sets, say) => `<div class="ow-eq${sets ? ' sets' : ''}" role="img" aria-label="${esc(say)}"><span><b>${x}</b><small>${xs}</small></span><em aria-hidden="true">${op}</em><span><b>${y}</b><small>${ys}</small></span><em aria-hidden="true">=</em><span${sets ? ' class="res"' : ''}><b>${r}</b><small>days</small></span></div>`;
    const head = (label, sets) => `<span class="mono ow-sec">${label}${sets ? ' · sets the number' : ''}</span>`;
    const tSets = fin && hyg, mSets = fin && !hyg, nap = t.first === 'nappies';
    const toilet = `${head('Toilet', tSets && !nap)}${eq(q(t.bags), 'bags', '÷', q(t.day.bags), 'bags a day', hpDays(t.bagDays), tSets && !nap, `${q(t.bags)} bags, divided by ${q(t.day.bags)} bags a day, is ${hpDays(t.bagDays)} days.`)}
      <div class="ow-steps"><div class="ow-step"><span>A day: ${esc(toiletSum(t))}</span><b>${t.est ? 'estimate' : 'your count'}</b></div>
      ${t.flushDays > 0 ? `<div class="ow-step"><span>Flushing with stored water comes first</span><b>+ ${hpDays(t.flushDays)} d</b></div>` : t.open.includes('flush') ? '<div class="ow-step"><span>Flushing is your plan, but not tried with a bucket yet</span><b>not counted</b></div>' : ''}
      ${t.open.includes('bags') ? '<div class="ow-step"><span>Bags are logged with no count</span><b>not counted</b></div>' : ''}</div>
      ${t.nappyPer !== null ? `${head('Nappies', tSets && nap)}${eq(q(t.nappyHave), 'nappies', '÷', q(t.nappyPer), 'a day', hpDays(t.nappyDays), tSets && nap, `${q(t.nappyHave)} nappies, divided by ${q(t.nappyPer)} a day, is ${hpDays(t.nappyDays)} days.`)}` : ''}`;
    const med = !m.applies ? '' : m.unlogged ? `${head('Medicine', true)}<p class="note">Someone takes medicine every day, and none is logged. Until it is, the number is nought.</p>`
      : g ? `${head(g.name, mSets)}${eq(q(g.days), 'days today', '−', g.open ? '?' : q(g.until), 'days to restock', fmtDays(g.low), mSets, `${q(g.days)} days today, less ${g.open ? 'an unknown number of' : q(g.until)} days until the next restock, is ${fmtDays(g.low)} days at its lowest point.`)}
        <div class="ow-steps"><div class="ow-step"><span>${q(g.doses)} doses ÷ ${q(g.perDay)} a day</span><b>${q(g.days)} d</b></div>${g.open ? '<div class="ow-step"><span>No restock date yet, so today’s count stands in for the lowest point</span><b>open</b></div>' : ''}</div>` : '';
    dlg.innerHTML = `<div class="dlg ow owx"><div class="dlg-head"><span class="ow-h">${OW_MARK}<h2>Overwatch</h2></span><button class="btn small" type="button" data-x="close">Close</button></div>
      <span class="ow-brain" role="note"><i aria-hidden="true"></i>Rules engine · instant, on this phone</span>
      <p class="ow-q">${fin ? `Why ${hpDays(n.days)} days with no ${hyg ? 'tap' : 'pharmacy'}?` : 'Why does nothing run out?'}</p>
      <p class="note">${hyg ? (fin ? 'The number is how long the toilet lasts: stored water for flushing first, then bags.' : 'Your flushing water lasts past three months.') : fin ? 'The number is your daily medicine at its lowest point: what is left on the day before you restock.' : 'Nobody here takes medicine every day.'}</p>
      ${hyg ? toilet : med}
      <div class="actions start"><button class="btn primary" type="button" data-x="count">${hyg ? (t.est ? 'Count your own day' : 'Change your count') : 'Your medicine and restock'}</button></div></div>`;
    dlg.onclick = e => { const b = e.target.closest('[data-x]'); if (!b) return; dlg.close(); if (b.dataset.x === 'count') openJourney('needs', { solo: true }); };
  });
}
/** The figures behind a part, on its sheet: all of them the household's own. */
function healthFacts(id, c) {
  const { t } = c.hd, f = c.facts, q = v => (v >= 100 || Math.abs(v - Math.round(v)) < 0.05 ? n0(v) : n1(v));
  const fact = (k, v, small = '', cls = '') => `<div class="wf${cls ? ' ' + cls : ''}"><span class="mono">${k}</span><b>${v}</b>${small ? `<small>${small}</small>` : ''}</div>`;
  const bar = (have, need) => `<span class="wf-bar" aria-hidden="true"><i style="width:${need > 0 ? Math.round(Math.min(1, have / need) * 100) : 100}%"></i></span>`;
  if (id === 'toilet') return `<div class="wfacts" role="group" aria-label="The toilet in figures">${fact('A day', `${q(t.day.bags)} bags`, esc(toiletSum(t)) + (t.est ? ' · an estimate' : ''))}${fact('Held', `${n0(t.bags)} bags`, `${hpDays(t.bagDays)} days${t.flushDays > 0 ? `, after ${hpDays(t.flushDays)} days of flushing` : ''}`, t.days >= c.held - 1e-9 ? 'ok' : 'short')}</div>`;
  if (id === 'med') return f.groups.length ? `<div class="wfacts" role="group" aria-label="Each daily medicine at its lowest point">${f.groups.map(g => fact(esc(g.name), `${fmtDays(g.low)} d`, `${fmtDays(g.days)} d today${g.open ? ' · restock not said' : ` · restock in ${g.until} d`}`, g.low >= c.held - 1e-9 ? 'ok' : 'short')).join('')}</div>` : '';
  if (id === 'ill') return '';
  if (id === 'hands') return `<div class="wfacts" role="group" aria-label="Soap in figures">${fact('Soap held', n0(c.hands.units), c.hands.own ? `one lasts you ${plural(c.hands.last, 'day')}` : 'say how long one lasts you', c.hands.soap ? '' : 'short')}${c.hands.own ? fact('It lasts', `${hpDays(c.hands.days)} d`, '', c.hands.days >= c.held - 1e-9 ? 'ok' : 'short') : ''}</div>`;
  if (id === 'waste') return `<div class="wfacts" role="group" aria-label="Rubbish bags in figures">${fact('Rubbish bags', n0(c.waste.n), c.waste.own ? `one lasts you ${plural(c.waste.last, 'day')}` : 'say how long one lasts you', c.waste.bags ? '' : 'short')}${c.waste.own ? fact('They last', `${hpDays(c.waste.days)} d`, '', c.waste.days >= c.held - 1e-9 ? 'ok' : 'short') : ''}</div>`;
  if (id === 'body') return c.body.needPads || t.nappyPer !== null ? `<div class="wfacts" role="group" aria-label="What someone needs, in figures">${c.body.needPads ? fact('Period supplies', `${hpDays(c.body.padsDays)} d`, `${n0(c.body.pads)} held · ${n0(c.body.padsMonth)} a month${c.body.padsEst ? ', an estimate' : ''}`, c.body.padsDays >= c.held - 1e-9 ? 'ok' : 'short') : ''}${t.nappyPer !== null ? fact('Nappies', `${hpDays(t.nappyDays)} d`, `${n0(t.nappyHave)} held · ${n1(t.nappyPer)} a day`, t.nappyDays >= c.held - 1e-9 ? 'ok' : 'short') : ''}</div>` : '';
  if (id === 'bleed') return `<div class="wfacts" role="group" aria-label="Bleeding in figures">${fact('Tourniquets at home', `${n0(c.bleed.tqN)}`, c.bleed.bags ? `${c.bleed.tqBags} of ${plural(c.bleed.bags, 'grab bag')} hold one` : '', c.bleed.tqN > 0 ? 'ok' : 'short')}${fact('Bleeding-control class in date', `${c.bleed.trainedN} / ${Math.min(2, c.bleed.adults)}`, c.bleed.adults === 1 ? 'adult' : 'adults', c.bleed.trainedN >= Math.min(2, c.bleed.adults) ? 'ok' : c.bleed.trainedN ? '' : 'short')}${fact('Tourniquet practised', c.bleed.skill ? 'In date' : 'Not yet', c.bleed.skill ? 'practice or a class' : 'log a practice with yours, or a class', c.bleed.skill ? 'ok' : 'short')}</div>`;
  if (id === 'pharm') return `<div class="wfacts" role="group" aria-label="Enough for one illness each">
      ${fact('Rehydration salts', `${q(f.oh.ml / 1000)} / ${q(f.orsNeed / 1000)} L`, bar(f.oh.ml, f.orsNeed) + (f.oh.unknown ? 'One pack has no figure for what a sachet makes.' : ''), f.oh.ml >= f.orsNeed - 1e-9 ? 'ok' : 'short')}
      ${fact('Fever medicine', `${q(f.fc.courses)} / ${f.heads}`, bar(f.fc.courses, f.heads) + (f.fc.unknown ? 'One pack has no daily limit or days entered.' : 'courses: one person through one illness, by your own packs'), f.fc.courses >= f.heads - 1e-9 ? 'ok' : 'short')}</div>`;
  return `<div class="wfacts" role="group" aria-label="First aid in figures">${fact('Kits at home', `${c.aid.kits} / ${f.kitsNeed}`, '', c.aid.kits >= f.kitsNeed ? 'ok' : 'short')}${fact('First-aid class in date', `${c.aid.trainedN} / ${c.aid.adults}`, c.aid.adults === 1 ? 'adult' : 'adults', c.aid.trainedN >= c.aid.adults ? 'ok' : c.aid.trainedN ? '' : 'short')}</div>`;
}
/**
 * A part's own sheet, in the pattern of Water's: its ladder, where the household stands on it, and what would hold the next rung.
 * What the app can check it has checked. What only the household knows is said by a tap on the rung, and unsaid by another.
 */
function openHealthPart(id) {
  if (!H.part(id)) return;
  openDlg(() => {
    let busy = false;
    const TOOL = { aid: [['skills', 'Classes'], ['gear', 'Open your gear']], bleed: [['skills', 'Classes'], ['gear', 'Open your gear']], med: [['needs', 'Your medicine and restock']], pharm: [['items', 'The list'], ['add', 'Add a supply']],
      ill: [['gear', 'Open your gear'], ['add', 'Add a supply']], toilet: [['needs', 'Count your day'], ['add', 'Add a supply']], hands: [['needs', 'Your own use'], ['add', 'Add a supply']], body: [['needs', 'Your own use'], ['add', 'Add a supply']],
      waste: [['needs', 'Your own use'], ['add', 'Add a supply']] };
    const ADD = { toilet: ['hygiene', 'toiletbag'], hands: ['hygiene', 'soap'], body: ['hygiene', 'wipes'], waste: ['hygiene', 'rubbish'], ill: ['medical', 'repellent'] };
    const KS = { log: 'Logged', said: 'Yours', skip: 'Not for us' };
    const paint = () => {
      const c = healthCtx(), P = H.readPart(id, c, S.settings.healthSaid || {}), top = dlg.scrollTop, aim = partAim(P);
      const hLine = !P.rungs.some(r => r.band === 'ess' && !r.ok);
      const HTICK = { m3: 'Tap if you keep the list', m5: 'Tap if you can keep it cold', i3: 'Tap once every adult has read them' }, tickOf = r => HTICK[r.id] || (r.band === 'low' ? 'Tap if this is your way' : 'Tap if it is so');
      const row = r0 => { const r = P.applies ? r0 : { ...r0, ok: false, can: false, said: false, auto: null }, next = !!aim && aim.id === r.id, tap = P.applies && ((typeof r.ask === 'function' ? r.ask(c) : r.ask) || r.either) && (r.said || (r.can && (hLine || r.band === 'low' || r.band === 'ess')));      // a part nobody needs shows its ladder for reference only; a tick above the line waits for the line
        const inner = `<i></i><span class="rg-t"><span class="mono">${esc(T3.word(r.band))}${r.ok ? ' · yours' : ''}${next ? '<em>Next</em>' : ''}${tap && !r.ok && r.tier > P.tier ? `<em class="rg-flag">${tickOf(r)}</em>` : ''}</span><b>${esc(r.name)}</b><small>${esc(r.test)}.</small></span>`;
        return tap ? `<button class="rg t${T3.tcls(r.band)}${r.ok ? ' mine' : ''}${next ? ' next' : ''}" type="button" data-rung="${r.id}" aria-pressed="${r.said}" aria-label="${esc(T3.word(r.band))}: ${esc(r.name)}. ${esc(r.test)}.${r.ok ? ' Yours.' : ` ${tickOf(r)}.`}">${inner}</button>`
          : `<div class="rg t${T3.tcls(r.band)}${r.ok ? ' mine' : ' ref'}${next ? ' next' : ''}">${inner}</div>`; };
      // The kit of the part: each thing with why it is there. What is logged shows as logged; the rest is the household's to say.
      const kitRow = k => { const st = k.state, tag = st ? KS[st] : k.need ? T3.word(H.bandAt(id, k.tier, c)) : 'Option';
        const add = !st && KT.loggable(k);      // gear and stock the app can see: logged from here, never ticked
        const body = `<i></i><span class="hk-t"><b>${esc(k.name)}</b><small>${esc(k.why)}${k.n ? ' ' + esc(k.n) : ''}</small>${k.who ? `<small class="hk-who">${esc(k.who)}</small>` : ''}${k.spot ? `<small class="hk-who hk-spot">${esc(k.spot)}</small>` : ''}</span><em class="mono">${esc(tag)}</em>`;
        return `<div class="hk-row${st ? ' on' : ''}${st === 'skip' ? ' skip' : ''}${add ? ' add' : ''}">${st === 'log' ? `<div class="hk">${body}</div>`
          : add ? `<button class="hk" type="button" data-kadd="${k.id}" aria-label="${esc(k.name)}. ${esc(k.why)} Not logged yet. Add it.">${body.replace(`<em class="mono">${esc(tag)}</em>`, `<em class="mono">${esc(tag)}<span class="hk-add">+ Add</span></em>`)}</button>`
          : `<button class="hk" type="button" data-kit="${k.id}" aria-pressed="${st === 'said'}" aria-label="${esc(k.name)}. ${esc(k.why)} ${st === 'said' ? 'You said you have it. Tap to take that back.' : 'Tap if you have it.'}">${body}</button>`}${
          k.skip && st !== 'log' ? `<button class="hk-skip mono" type="button" data-kskip="${k.id}" aria-pressed="${st === 'skip'}">Not for us${st === 'skip' ? ' ✓' : ''}</button>` : ''}</div>`; };
      const kitL = KT.readKit(c, id).filter(k => !(k.id === 'repellent' && c.ill.dengue === 'no'));
      const kitList = kitL.length ? `<span class="mono slt-ask hk-h">The kit · read from what is logged</span><div class="hk-list" role="group" aria-label="The kit of ${esc(P.name.toLowerCase())}">${kitL.map(kitRow).join('')}</div>` : '';
      dlg.innerHTML = `<div class="dlg slt wps hps t${P.applies ? T3.tcls(bandOfPart(P)) : 0}"><div class="dlg-head"><span class="thg-h"><span class="th-ico">${svg(HP_ICON[id])}</span><h2>${esc(P.name)}</h2></span><button class="btn small" type="button" data-x="close">Close</button></div>
        <p class="note slt-for">${esc(P.what)} · <b class="slt-tier">${!P.applies ? 'Not needed' : esc(bandNow(P))}</b></p>
        ${bandTrack(P)}
        ${!P.applies ? '<p class="wps-next"><span class="mono">Nobody here takes daily medicine. Say so in the interview if that changes.</span></p>' : aim ? `<p class="wps-next"><span class="mono">Next</span><b>${esc(aim.miss.replace(/^./, x => x.toUpperCase()))}</b></p>` : '<p class="wps-next"><span class="mono">Top of its ladder</span></p>'}
        ${(() => { if (!P.applies || !aim) return '';      // the one thing missing, added from here: a thing of the kit, or stock the rung reads
          const k = KT.readKit(c, id).find(x => x.need && !x.state && x.miss === aim.miss && KT.loggable(x)), h = k ? null : HADD.find(x => x[0].test(aim.miss));
          return k ? `<button class="btn primary gap-add" type="button" data-kadd="${k.id}">+ Add ${esc(k.miss)}</button>` : h ? `<button class="btn primary gap-add" type="button" data-hadd="${h[1]}">+ Add ${esc(h[2])}</button>` : ''; })()}
        ${healthFacts(id, c)}
        ${P.applies && P.rungs.some(r => ((typeof r.ask === 'function' ? r.ask(c) : r.ask) || r.either) && (r.said || (r.can && (hLine || r.band === 'low' || r.band === 'ess')))) ? '<span class="mono slt-ask">Tap what you do or know</span>' : ''}
        <div class="slt-rungs" role="group" aria-label="The ladder of ${esc(P.name.toLowerCase())}">${P.rungs.map((r, k) => row(r) + lineAfter(P, k)).join('')}</div>
        ${kitList}
        <p class="note slt-src">A step is a test you can check, never a brand or a price. “Your rank” is the rank you hold today, so a rung moves as you climb.${kitL.length ? ' The app gives no doses: follow the pack.' : ''}</p>
        <div class="dlg-foot">${TOOL[id].map(([x, label], k, arr) => `<button class="btn ${k === arr.length - 1 ? 'primary grow' : 'small'}" type="button" data-x="${x}">${label}</button>`).join('')}</div></div>`;
      dlg.scrollTop = top;
    };
    paint();
    dlg.onclick = async e => {
      const ha = e.target.closest('[data-hadd]');      // stock or gear a rung reads, by its kind
      if (ha) { const [w, a1, t1] = ha.dataset.hadd.split(':');
        hop(() => { if (w === 'g') { const t = (GEAR.CATALOG[a1] || []).find(x => x.key === t1); openItem(null, t ? { ...t.set } : { area: 'kit', type: a1, kind: t1 }); } else openHealthItem(null, { area: a1, type: t1 }); }, () => openHealthPart(id));
        return; }
      const ka = e.target.closest('[data-kadd]');      // gear or stock the app can see: its form, with what it is already filled in
      if (ka) { const k = KT.KITS.find(x => x.id === ka.dataset.kadd);
        hop(() => { if (k && k.g) { const t = (GEAR.CATALOG[k.g[0]] || []).find(x => x.key === k.g[1]); openItem(null, t ? { ...t.set } : { area: 'kit', type: k.g[0], kind: k.g[1], name: k.name }); } else if (k && k.s) openHealthItem(null, { area: k.s[0], type: k.s[1] }); }, () => openHealthPart(id));
        return; }
      const kb = e.target.closest('[data-kit], [data-kskip]');      // a thing of the kit: "I have it", or "not for us"
      if (kb) { if (busy) return; const said = { ...(S.settings.healthSaid || {}) }, kid = kb.dataset.kit || kb.dataset.kskip, have = KT.saidKey(kid), not = KT.skipKey(kid);
        if (kb.dataset.kit) { if (said[have]) delete said[have]; else { said[have] = today(); delete said[not]; } } else if (said[not]) delete said[not]; else { said[not] = today(); delete said[have]; }
        S.settings.healthSaid = said; busy = true; const ok = await guard(saveSettings); busy = false; if (ok) { refresh(); paint(); } return; }
      const b = e.target.closest('[data-x], [data-rung]');
      if (!b || busy) return;
      const x = b.dataset.x;
      if (x === 'close') return dlg.close();
      if (x) {
        if (x === 'gear') { dlg.close(); location.hash = '#gear'; } else if (x === 'items') { dlg.close(); toList('health'); }
        else hop(() => { if (x === 'skills') openProof('skills'); else if (x === 'needs') openJourney('needs', { solo: true }); else { const [area, type] = ADD[id] || ['medical', 'fever']; openHealthItem(null, { area, type }); } }, () => openHealthPart(id));
        return; }
      const r = H.readPart(id, healthCtx(), S.settings.healthSaid || {}).rungs.find(z => z.id === b.dataset.rung);
      if (!r) return;
      if (!r.said && !r.can) { toast(`First: ${r.miss}.`); return; }
      const said = { ...(S.settings.healthSaid || {}) };
      if (r.said) delete said[r.id]; else said[r.id] = today();
      S.settings.healthSaid = said; busy = true; const ok = await guard(saveSettings); busy = false;
      if (ok) { refresh(); paint(); }
    };
  });
}

/** The list of items for one area, opened from a pillar's page: the list remembers the page, and offers the way back to it. */
/** All gear, showing one area, with the way back to the pillar it was opened from. */
function toGear(cap) {
  const from = TP_NAME[S.view] ? S.view : '';
  location.hash = '#gear';
  S.f.gcap = cap; S.f.gfrom = from;      // set after the address, like the list's own way back
}
function toList(area) {
  const from = S.view === 'loads' ? 'power' : TP_NAME[S.view] ? S.view : '';
  Object.assign(S.f, { area, loc: '', q: '', st: '' });
  if (S.view === 'supplies') { render(); main.scrollTop = 0; return; }
  location.hash = '#supplies';
  S.f.from = from;      // set after the address: the page change that follows keeps it, and the next one drops it
}
function viewSupplies() {
  // Gear has a tab of its own: what matters there is what the household can do and where each piece is, not dates and amounts.
  if (S.f.area === 'kit') S.f.area = '';
  const f = S.f, s = S.settings, list = filtered(), total = live().filter(it => it.area !== 'kit').length;
  const chip = (id, label) => `<button class="chip" data-act="area" data-v="${id}" aria-pressed="${f.area === id}">${id ? areaIcon(id) : ''}${esc(label)}</button>`;
  const board = ['water', 'food', 'power'].includes(f.area);      // on a board the place is chosen by its chips, so it does not open the filters
  const active = (f.loc && !board ? 1 : 0) + (f.st ? 1 : 0) + (f.sort && f.sort !== 'due' ? 1 : 0), open = f.open || active > 0;
  return `${f.from && TP_NAME[f.from] ? `<a class="backlink backbar mono" href="#${f.from}">‹ Back to ${esc(TP_NAME[f.from])}</a>` : ''}<div class="searchrow"><input type="search" id="f-q" data-f="q" placeholder="Search ${total} ${total === 1 ? 'item' : 'items'}" value="${esc(f.q)}" aria-label="Search">
      <button class="btn icon${active ? ' on' : ''}" data-act="filters" aria-expanded="${open}" aria-label="Filters and sorting">${svg(FILTER)}${active ? `<b>${active}</b>` : ''}</button></div>
    <div class="chiprow" role="group" aria-label="Area">${chip('', 'All')}${UI_AREAS.filter(a => a.id !== 'kit').map(a => chip(a.id, a.short)).join('')}</div>
    ${['water', 'food', 'power'].includes(f.area) ? supplyBoard(f.area) : ''}
    <div class="filters"${open ? '' : ' hidden'}>
      <select id="f-loc" data-f="loc" aria-label="Location">${opt('', 'All locations', f.loc)}${s.locations.map(l => opt(l, l, f.loc)).join('')}</select>
      <select id="f-st" data-f="st" aria-label="Status">${opt('', 'Any status', f.st)}${opt('expired', 'Past date or check overdue', f.st)}${opt('eatfirst', 'Use first', f.st)}${opt('soon', 'Soon', f.st)}${opt('nodate', 'No date', f.st)}${opt('low', 'Low or out', f.st)}${opt('draft', 'Needs details', f.st)}${opt('uncounted', 'Quantity not counted', f.st)}${opt('estimate', 'Nutrition is an estimate', f.st)}${opt('notlabel', 'Nutrition not from the label', f.st)}</select>
      <select id="f-sort" data-f="sort" aria-label="Sort">${opt('due', 'Due first', f.sort)}${opt('name', 'Name', f.sort)}${opt('recent', 'Recently changed', f.sort)}</select></div>
    ${list.length !== total || !total ? `<p class="note">${list.length} of ${total} items</p>` : `<p class="note vh">${list.length} of ${total} items</p>`}
    ${list.length ? '<ul class="rows">' + list.map(rowHTML).join('') + '</ul>' : `<p class="empty">${total ? 'Nothing matches these filters.' : 'No items yet. Tap Add item to log the first one.'}</p>`}`;
}

// ---------- view: To do ----------
// Everything worth acting on, in one list: gaps in the scenarios, dates on items, and what the questionnaire leaves open.

/** The most drinking water this home can hold, in litres. Unless the household sets it: 3 days of drinking at the rate of a power cut (the most the ladder's 3-day levels ask for), and the day held back. */
function storeLimit() {
  const s = S.settings, set = C.num(s.storeL);
  if (set !== null && set >= 0) return set;
  const pp = C.peopleOf(s), drink = C.num(s.drinkL) ?? 3, hot = Math.max(drink, C.num(s.drinkHotL) ?? 4), pets = (C.num(s.dogs) || 0) + (C.num(s.cats) || 0);
  return Math.ceil(3 * (pp.water * hot + pets * (C.num(s.petWaterEach) || 0)) + Math.max(0, C.num(s.reserveDays) ?? 1) * pp.water * drink);
}

// ---------- the water a home can hold ----------
// Asked in Water your home holds, and so nowhere else: what could be filled, and whether a cut comes with warning.
const HOLD_QS = ['warning', 'containersL', 'tubL'];
const WARN_OPTS = [['usually', 'Usually'], ['sometimes', 'Sometimes'], ['never', 'Never']];
/** Litres a day at home with the taps and the power off, at the yardstick a week is measured with: { D: to drink, W: to wash }. */
function waterDay() {
  const s = S.settings, p = WT.plan({ id: 'hold', place: 'home', grid: false, tap: false, shops: false, days: 3 }, [], yardSettings('basic'), {}, { pets: (C.num(s.dogs) || 0) + (C.num(s.cats) || 0), target: 3 });
  return { D: p.D, W: p.W };
}
/** Litres that could still be filled: what the containers hold, less what an event has already put in them. */
function fillLeft(list) {
  const sums = HOLD.fillSums(list || []), its = live().filter(i => i.area === 'water' && C.atHome(i, S.settings));
  const inThem = name => its.reduce((x, i) => x + (i.name === name ? (C.num(i.qty) || 0) * (C.num(i.cap) || 0) : 0), 0);
  return { drink: Math.max(0, sums.drink - inThem(WT.FILLED.drink)), wash: Math.max(0, sums.wash - inThem(WT.FILLED.wash)), all: sums.drink + sums.wash };
}
/**
 * Water your home holds: the room there is for stored water, counted in containers, and what could be filled when a cut is coming.
 * The picture comes first: what is stored, the room left, and what filling would add. Changes are kept as they are made.
 */
/** Logged containers that stand at home with their litres known, and are not yet among what would be filled. */
const holdGear = fill => { const used = new Set((fill || []).map(r => r.gear).filter(Boolean)); return live().filter(it => GEAR.holdsWater(it) && C.num(it.holdsL) > 0 && (C.num(it.qty) || 0) > 0 && !PLACE_KINDS.includes(kindOf(it.location)) && !isCarried(it) && !used.has(it.id)); };
const GUIDE_ICON = '<path d="M5 4.500h9a3 3 0 0 1 3 3V20H8a3 3 0 0 1-3-3z"/><path d="M11 8.500v5M8.500 11h5M17 17H8"/>';
/**
 * The offline first-aid guide: three steps and one tick. The app names no product and gives no treatment itself: it asks for a
 * guide from a recognised body, saved on the phone, and proven by opening it with the phone in flight mode.
 */
function openGuide() {
  let busy = false;
  openDlg(() => {
    const paint = () => {
      const on = healthCtx().guide, step = (n, ico, b, small) => `<li><span class="gd-n mono">${n}</span>${svg(ico)}<span><b>${b}</b><small>${small}</small></span></li>`;
      dlg.innerHTML = `<div class="dlg gd"><div class="dlg-head"><h2>Offline first-aid guide</h2><button class="btn small" type="button" data-x="close">Close</button></div>
        <p class="note">Essential · Health. When the network is down, a search is too. This is the guide that still opens.</p>
        <ol class="gd-steps">
          ${step(1, GUIDE_ICON, 'Get one', 'A first-aid app or guide from a recognised body, such as a Red Cross or Red Crescent society. They are free.')}
          ${step(2, '<path d="M12 4v11M7.500 10.500 12 15l4.500-4.500M5 19.500h14"/>', 'Save it on the phone', 'Download its content inside the app, or keep the guide as a file.')}
          ${step(3, '<path d="M21 4 3 11l6.500 2.500L12 20l3-5 4.500 2z"/>', 'Prove it', 'Turn on flight mode. Open the guide. Find the page on bleeding.')}
        </ol>
        <button class="gd-tick${on ? ' on' : ''}" type="button" data-x="tick" aria-pressed="${on ? 'true' : 'false'}"><i aria-hidden="true">${on ? '✓' : ''}</i><span><b>Opened in flight mode</b><small>${on ? `Ticked ${esc(wday(on))}. Tap to untick.` : 'Tick it once you have seen it open.'}</small></span></button>
        <p class="note">This app gives no treatment advice and no doses: the guide does. A guide backs up a class. It does not replace one.</p></div>`;
    };
    paint();
    dlg.onclick = async e => {
      const b = e.target.closest('[data-x]');
      if (!b) return;
      if (b.dataset.x === 'close') { dlg.close(); return; }
      if (b.dataset.x !== 'tick' || busy) return;
      const said = { ...(S.settings.healthSaid || {}) }, was = !!healthCtx().guide;
      if (was) delete said.offguide; else said.offguide = today();
      S.settings.healthSaid = said; busy = true; const ok = await guard(saveSettings); busy = false;
      if (ok) { refresh(); paint(); if (!was) toast('Guide proven offline.'); }      // what it bought is said by the payoff, as for every save
    };
  });
}
function openHold() {
  const s = S.settings;
  let h = HOLD.read(s), edit = null, dirty = false, before = LVL.assess(levelChecks()).passed;
  openDlg(() => {
    const el = id => $('#' + id, dlg), err = (id, m) => { const e = el(id); if (e) { e.textContent = m || ''; e.hidden = !m; } };
    const answers = () => (s.situation = Object.assign({ answers: {}, notes: {}, kinds: {}, other: {} }, s.situation || {})).answers;
    const put = () => { HOLD.write(s, h); dirty = true; };
    // A ceiling can move the rank: it decides how much water the home is asked for. Say so when it does.
    const persist = async msg => {
      if (!dirty) return true;
      dirty = false;
      if (!(await guard(saveSettings))) return false;
      const after = LVL.assess(levelChecks()).passed, moved = after !== before;
      before = after;
      if (msg || moved) toast((msg || 'Saved.') + (moved ? ` Your rank is now ${LVL.rankOf(after).name}.` : ''));
      return true;
    };
    dlgCleanup = () => { const was = dirty; persist('Saved.').then(() => { if (was) refresh(); }); };
    const pic = () => {
      const w = homeCeiling().water, stored = C.totals(live().filter(i => i.area === 'water' && C.atHome(i, s))).water, sums = fillLeft(h.fill), day = waterDay();
      const room = Math.max(0, w.limit - stored), bonus = sums.drink + sums.wash, total = Math.max(1, Math.max(w.limit, stored) + bonus), pc = v => (v / total * 100).toFixed(1);
      const adds = [sums.drink > 0 && day.D > 0 ? `${fmtDays(sums.drink / day.D)} d to drink` : '', sums.wash > 0 && day.W > 0 ? `${fmtDays(sums.wash / day.W)} d to wash` : ''].filter(Boolean).join(' · ');
      const p = el('hd-pic'), n = el('hd-space');
      if (p) p.innerHTML = `<div class="hbar" role="img" aria-label="Stored now: ${n1(stored)} litres. Room for ${n0(w.limit)} litres in all${w.set ? '' : ', a figure the app assumed'}${w.days === null ? '' : `, which reaches ${readDays(w.days)} days`}. To fill when a cut is coming: ${n1(sums.drink)} litres to drink and ${n1(sums.wash)} litres to wash.">
          <i class="hb-have" style="width:${pc(stored)}%"></i><i class="hb-room" style="width:${pc(room)}%"></i>${sums.drink ? `<i class="hb-drink" style="width:${pc(sums.drink)}%"></i>` : ''}${sums.wash ? `<i class="hb-wash" style="width:${pc(sums.wash)}%"></i>` : ''}</div>
        <div class="hfigs"><div class="hfig"><b>${n1(stored)} L</b><span>stored now</span></div>
          <div class="hfig"><b>${n0(w.limit)} L</b><span>${w.set ? 'can hold' : 'assumed'}${w.days === null ? '' : ` · ${readDays(w.days)} d`}</span></div>
          <div class="hfig bonus"><b>${bonus > 0 ? `+${n0(bonus)} L` : '–'}</b><span>${bonus > 0 ? `to fill${adds ? ' · ' + adds : ''}` : sums.all > 0 ? 'your containers are full' : 'nothing to fill yet'}</span></div></div>`;
      if (n) n.textContent = (w.set ? 'The app never asks you to store more than this.' : `Not said yet, so the app takes ${n0(w.limit)} L: three days, and the day it holds back.`) + (w.set && stored > w.limit + 0.05 ? ` You already hold ${n1(stored)} L, which is more: raise it.` : '');
    };
    const countNote = () => { const w = answers().warning;
      return (w === 'usually' ? 'With warning there is time to fill, so a scenario counts this water.' : w ? 'Without a sure warning there may be no time to fill, so nothing counts on this water. Keep some of it filled: filled, it is stored water.' : 'Say whether a cut comes with warning: it decides whether a scenario can count this water.') + ' Your rank never counts it.'; };
    const stepper = (key, label, n, note) => `<div class="jrow"><span>${esc(label)}${note ? `<small>${esc(note)}</small>` : ''}</span>
      <div class="jstepper"><button class="btn" type="button" data-step="${key}" data-d="-1" aria-label="One fewer: ${esc(label)}">−</button><b id="hd-${key}">${n}</b><button class="btn" type="button" data-step="${key}" data-d="1" aria-label="One more: ${esc(label)}">+</button></div></div>`;
    const list = () => {
      const sp = h.space || {}, a = answers(), fill = h.fill;
      dlg.innerHTML = `<div class="dlg puse hold"><div class="dlg-head"><h2>Water your home holds</h2><button class="btn small" type="button" data-x="close">Close</button></div>
        <div id="hd-pic"></div>
        <span class="mono">Room for stored water</span>
        <div class="jrows">${HOLD.SPACE.map(([k, l], i) => stepper(k, `${l} L containers`, Math.max(0, Math.round(C.num(sp[k]) || 0)), i ? '' : 'how many fit, at the most')).join('')}
          <label class="jrow"><span>Other litres<small>bottles, cartons, a tank of your own</small></span><span class="numrow"><input id="hd-extra" type="number" inputmode="decimal" min="0" step="1" value="${esc(val(C.num(sp.extra) || ''))}" aria-label="Other litres there is room for"><span>L</span></span></label></div>
        <p class="note" id="hd-space"></p>
        <span class="mono">Fill when a cut is coming</span>
        <fieldset class="q"><legend>Do you get warning before a water cut?</legend><div class="chipwrap">${WARN_OPTS.map(o => `<button class="chip" type="button" data-warn="${o[0]}" aria-pressed="${a.warning === o[0]}">${o[1]}</button>`).join('')}</div></fieldset>
        <ul class="pdevs">${(fill || []).map(r => { const k = HOLD.kindOf(r.kind), n = Math.max(1, Math.round(C.num(r.n) || 1)), wash = r.use === 'wash';
          return `<li><button class="pdev" type="button" data-row="${esc(r.id)}" aria-label="${esc(r.name)}${n > 1 ? `, ${n} of them` : ''}: ${n1(HOLD.rowL(r))} litres ${wash ? 'to wash' : 'to drink'}. Change it."><span class="pd-ico${wash ? ' wash' : ''}">${svg(k.icon)}</span>
            <span class="pd-main"><b>${esc(r.name)}${n > 1 ? ` × ${n}` : ''}</b><small>${n > 1 ? `${n1(r.l)} L each · ` : ''}${wash ? 'to wash' : 'to drink'}${r.est ? ' · typical size' : ''}</small></span><b class="pd-wh">${n1(HOLD.rowL(r))} L</b><i aria-hidden="true">›</i></button></li>`; }).join('')}</ul>
        ${fill === null ? '<button class="link" type="button" data-x="none">I have nothing to fill</button>' : fill.length ? '' : '<p class="note">Nothing to fill. Containers are cheap, and filling them when a cut is announced is the best single step.</p>'}
        ${(g => (g.length ? `<span class="mono">From your gear</span><ul class="pdevs">${g.map(it => { const n = Math.max(1, Math.round(C.num(it.qty) || 1)), wash = it.kind === 'bucket';
          return `<li><button class="pdev gear" type="button" data-gear="${esc(it.id)}" aria-label="${esc(pieceTitle(it))}${n > 1 ? `, ${n} of them` : ''}: ${n1(n * C.num(it.holdsL))} litres. Add it to what you would fill."><span class="pd-ico${wash ? ' wash' : ''}">${svg(HOLD.kindOf(wash ? 'bucket' : 'jerry').icon)}</span>
            <span class="pd-main"><b>${esc(pieceTitle(it))}${n > 1 ? ` × ${n}` : ''}</b><small>${n1(it.holdsL)} L each · tap to add it</small></span><b class="pd-wh">${n1(n * C.num(it.holdsL))} L</b><i aria-hidden="true">+</i></button></li>`; }).join('')}</ul>` : ''))(holdGear(fill))}
        <span class="mono">Add a container that stands empty</span>
        <div class="ptiles">${HOLD.KINDS.map(k => `<button class="ptile" type="button" data-add="${k.id}">${svg(k.icon)}<b>${esc(k.name || 'Other')}</b></button>`).join('')}</div>
        <p class="note hsafe">Drink only from clean containers that close and are made for food or drink. A tub and open buckets are for washing and flushing.</p>
        <p class="note" id="hd-count">${esc(countNote())}</p>
        <div class="dlg-foot"><button class="btn primary grow" type="button" data-x="close">Done</button></div></div>`;
      pic();
    };
    const out = () => {
      const o = el('hd-out'); if (!o || !edit) return;
      const l = HOLD.rowL(edit), day = waterDay(), wash = edit.use === 'wash', per = wash ? day.W : day.D;
      o.innerHTML = `<b>${n1(l)} L</b><span>${wash ? 'to wash and flush' : 'to drink'}${l > 0 && per > 0 ? ` · ${fmtDays(l / per)} ${l / per === 1 ? 'day' : 'days'} for your household` : ''}</span>`;
    };
    const editor = () => {
      const d = edit, k = HOLD.kindOf(d.kind), isNew = !(h.fill || []).some(x => x.id === d.id);
      dlg.innerHTML = `<div class="dlg puse pedit hold"><div class="dlg-head"><span class="thg-h"><span class="th-ico">${svg(k.icon)}</span><h2>${esc(isNew ? k.name || 'Other container' : d.name)}</h2></span><button class="btn small" type="button" data-x="back">Back</button></div>
        <div class="pd-out" id="hd-out" role="status"></div>
        <label class="f">Name<input id="hd-name" type="text" maxlength="40" value="${esc(d.name)}"></label>
        <div class="grid2"><label class="f">Litres each<input id="hd-l" type="number" inputmode="decimal" min="0" step="any" value="${esc(val(d.l))}"></label>
          <label class="f">How many<input id="hd-n" type="number" inputmode="numeric" min="1" max="99" step="1" value="${esc(Math.max(1, Math.round(C.num(d.n) || 1)))}"></label></div>
        <span class="mono">Its water is</span>
        <div class="seg" role="group" aria-label="Its water is"><button type="button" data-use="drink" aria-pressed="${d.use !== 'wash'}">To drink</button><button type="button" data-use="wash" aria-pressed="${d.use === 'wash'}">To wash</button></div>
        <p class="note">${d.use === 'wash' ? 'For washing and flushing. The app counts it for drinking only when everything else is gone, and only for what you can boil or treat.' : 'Counted as drinking water. Only if it is clean, closes, and is made for food or drink.'}</p>
        <p class="note">${esc(k.note)}${d.est ? ' The size is a typical one: correct it from yours.' : ''}</p>
        <p class="err" id="hd-err" hidden></p>
        <div class="dlg-foot">${isNew ? '' : '<button class="btn small danger" type="button" data-x="remove">Remove</button>'}<button class="btn primary grow" type="button" data-x="keep">Save</button></div></div>`;
      out();
    };
    const paint = () => { (edit ? editor() : list()); };
    paint();
    dlg.oninput = e => {
      const id = e.target.id, n = C.num(e.target.value);
      if (id === 'hd-extra') { h.space = Object.assign({ c10: 0, c20: 0, extra: 0 }, h.space || {}); h.space.extra = n !== null && n > 0 ? n : 0; put(); return pic(); }
      if (!edit) return;
      if (id === 'hd-name') edit.name = e.target.value;
      else if (id === 'hd-l') { edit.l = n; edit.est = false; }
      else if (id === 'hd-n') edit.n = n;
      else return;
      err('hd-err', ''); out();
    };
    dlg.onclick = async e => {
      const b = e.target.closest('button'), x = b && b.dataset;
      if (!b) return;
      if (x.x === 'close') return dlg.close();
      if (x.step) {
        h.space = Object.assign({ c10: 0, c20: 0, extra: 0 }, h.space || {});
        h.space[x.step] = Math.max(0, Math.min(99, Math.round(C.num(h.space[x.step]) || 0) + Number(x.d)));
        put(); const o = el('hd-' + x.step); if (o) o.textContent = String(h.space[x.step]);
        return pic();
      }
      if (x.warn) {
        const a = answers(); if (a.warning === x.warn) delete a.warning; else a.warning = x.warn;
        dirty = true;
        dlg.querySelectorAll('[data-warn]').forEach(c => c.setAttribute('aria-pressed', String(a.warning === c.dataset.warn)));
        const o = el('hd-count'); if (o) o.textContent = countNote();
        return;
      }
      if (x.x === 'none') { h.fill = []; put(); await persist('Noted.'); const y = dlg.scrollTop; list(); dlg.scrollTop = y; return refresh(); }
      if (x.gear) {      // a logged container becomes a row of what would be filled, once: the row remembers which piece it came from
        const it = live().find(i => i.id === x.gear); if (!it) return;
        const wash = it.kind === 'bucket';
        h.fill = [...(h.fill || []), { id: uid(), kind: wash ? 'bucket' : 'jerry', name: pieceTitle(it).slice(0, 40), l: C.num(it.holdsL), n: Math.max(1, Math.min(99, Math.round(C.num(it.qty) || 1))), use: wash ? 'wash' : 'drink', est: false, gear: it.id }];
        put(); await persist(`${pieceTitle(it)} added to what you would fill.`); const y = dlg.scrollTop; list(); dlg.scrollTop = y; return refresh();
      }
      if (x.add) { const k = HOLD.kindOf(x.add); edit = { id: uid(), kind: k.id, name: k.name, l: k.l, n: 1, use: k.use, est: k.l !== null }; paint(); dlg.scrollTop = 0; return; }
      if (x.row) { const r = (h.fill || []).find(d => d.id === x.row); if (r) { edit = { ...r }; paint(); dlg.scrollTop = 0; } return; }
      if (!edit) return;
      if (x.use) { edit.use = x.use === 'wash' ? 'wash' : 'drink'; return paint(); }
      if (x.x === 'back') { edit = null; return paint(); }
      if (x.x === 'remove') {
        const name = edit.name; h.fill = (h.fill || []).filter(d => d.id !== edit.id); edit = null; put();
        await persist(`${name} removed.`); paint(); return refresh();
      }
      if (x.x === 'keep') {
        const name = String(edit.name || '').trim() || HOLD.kindOf(edit.kind).name || 'Container', l = C.num(edit.l), n = Math.max(1, Math.min(99, Math.round(C.num(edit.n) || 1)));
        if (l === null || l <= 0) return err('hd-err', 'Say how many litres it holds.');
        const row = { id: edit.id, kind: edit.kind, name, l, n, use: edit.use === 'wash' ? 'wash' : 'drink', est: !!edit.est && l === HOLD.kindOf(edit.kind).l, ...(edit.gear ? { gear: edit.gear } : {}) };
        const cur = h.fill || [], at = cur.findIndex(d => d.id === row.id);
        h.fill = at < 0 ? cur.concat(row) : cur.map(d => (d.id === row.id ? row : d));
        edit = null; put();
        await persist(`${name} saved.`); paint(); return refresh();
      }
    };
  });
}

/**
 * Water is planned by routes, not only by litres: stored up to what the home can hold, then containers to fill, a way to make
 * outside water safe, and a source. A gap that storing cannot close is turned into the next route this household has not opened.
 */
function waterRoutes(gaps, items, s, a) {
  const room = Math.max(0, storeLimit() - C.totals(items).water), out = [], step = SIT.SECTIONS.findIndex(x => x.id === 'water') + 1;
  let beyond = 0, washish = 0;
  for (const g of gaps) {
    if (g.need === 'water' && g.where === 'away') {
      // The bags: the rest of the first day's water, then a way to make found water safe for the days after it.
      const loc = g.locations.find(l => s.locations.includes(l));
      if (g.short > 0.05) out.push({ kind: 'gap', key: 'gap:' + g.key, g });
      if (g.treatShort > 0.05) out.push({ kind: 'find', key: 'find:bag-treat', f: { key: 'find:bag-treat', text: treatStep(g.treatGap, 'the bags') + ' It makes water found on the way safe for the days after the first.', section: 'Bags', route: true, bag: true, item: Object.assign({ area: 'water', type: 'treatment' }, loc ? { location: loc } : {}) } });
      continue;
    }
    if (g.need !== 'water') { out.push({ kind: 'gap', key: 'gap:' + g.key, g }); continue; }
    if (g.key === 'water:water' && room >= 1) out.push({ kind: 'gap', key: 'gap:' + g.key, g: g.short > room ? { ...g, short: room, capped: true } : g });
    // Washing and flushing draw on the same tubs and buckets, so what each is short of adds up.
    if (g.key === 'water:water') beyond = Math.max(beyond, g.short - room); else washish += g.short;
  }
  beyond = Math.max(beyond, washish);
  if (!(beyond > 0.05)) return out;
  const find = (key, text, extra) => ({ kind: 'find', key: 'find:' + key, f: Object.assign({ key: 'find:' + key, text, section: 'Water', route: true, step }, extra) });
  const cont = C.num(a.containersL) || 0, src = [].concat(a.source || []).filter(x => x !== 'none' && x !== 'dk');
  const safe = WT.safeOf(items.filter(i => i.area === 'water' && (C.num(i.qty) || 0) > 0 && C.atHome(i, s)), today());
  const canTreat = safe.litres > 0 || C.heatFor({ place: 'home', grid: false }, a, items.filter(C.isGear)).stove;
  if (!cont) out.push(find('route-containers', `Get containers you can fill when a cut is announced. Folding ones store flat. About ${n0(beyond)} L would cover what storing cannot.`, { qid: 'containersL' }));
  else if (a.warning !== 'usually') out.push(find('route-keepfull', a.warning ? 'You may get no warning of a water cut, so keep some of your containers filled at all times.' : 'Say whether water cuts usually come with warning. If they do, your empty containers count.', { qid: 'warning' }));
  if (!canTreat) out.push(find('route-treat', treatStep(safe.gap, '') + ' Then water from outside can be made safe to drink.', { item: { area: 'water', type: 'treatment' }, step: undefined }));
  if (!src.length) out.push(find('route-source', 'Find the nearest water you could carry home if the taps stay off: a pool, rain, a river.', { qid: 'source' }));
  return out;
}

function todoModel() {
  const s = S.settings, sit = s.situation || {}, off = (s.todo && s.todo.off) || {}, t = today(), items = live();
  // To do plans for the level being worked on: 3 days first, then a week, two weeks, a month. The scenarios on Home keep their full lengths.
  const hz = LVL.horizon(levelNow()).days, scns = S.scenarios.map(x => ({ ...x, days: Math.min(C.num(x.days) || 0, hz) }));
  // A need that an open mission already asks for is not asked for a second time, in a second amount: at home, or in the bags.
  // Pet food at home has no mission before the week: until that is the rank being worked on, its 3-day gap stays in the list.
  const openM = missionsAll().filter(x => !x.c.ok), topics = f => [...new Set(openM.filter(f).map(x => x.c.topic || x.c.id))], nextN = (levelNow().next || {}).n;
  // With no bag listed as a place yet, that one mission stands for everything the bags lack.
  const homeM = topics(x => x.c.t === 'home'), bagM = openM.some(x => x.c.id === 'nobag') ? ['water', 'food', 'power', 'pets'] : topics(x => thingKind(x.c.t) === 'bag' || x.c.id === 'pets');
  const covered = g => { const m = g.where === 'away' ? bagM : homeM; return (g.line === 'water:water' && m.includes('water')) || (g.need === 'food' && m.includes('food')) || (g.need === 'power' && m.includes('power')) || (g.need === 'pets' && (g.where === 'away' ? m.includes('pets') : openM.some(x => x.c.id === 'petfood' && x.n === nextN))); };
  const all = [
    ...waterRoutes(C.gaps(scns, items, s, t, typeLabel), items, s, sit.answers || {}).filter(x => !(x.kind === 'gap' && covered(x.g)) && !(x.kind === 'find' && x.f.bag && bagM.includes('water'))),
    ...SIT.findOuts(houseAnswers(), sit.other).filter(f => f.qid !== 'stove').map(f => ({ kind: 'find', key: f.key, f })),
    // What came from a list that was not sure how many there are, or where they are kept.
    ...(toConfirm().length ? [{ kind: 'find', key: 'find:imported', f: { text: `Confirm ${plural(toConfirm().length, 'imported item')}: how many, where each is kept, and what it holds.`, section: 'Gear', act: 'confirm' } }] : []),
    // A filter or tablets named in the answers only count once they are logged with the litres they treat.
    ...([].concat((sit.answers || {}).treat || []).some(x => x === 'filter' || x === 'tablets' || x === 'purifier') && !items.some(i => i.area === 'water' && i.type === 'treatment')
      ? [{ kind: 'find', key: 'find:logTreatment', f: { text: 'Log your water filter, tablets or purifier, with the litres they treat, so they count.', section: 'Water', item: { area: 'water', type: 'treatment' } } }] : []),
    // A bucket flush is counted from the household's own figures, so it is asked for them once.
    ...((h => h.toiletPlan === 'flush' && h.flushL !== 'dk' && h.flushes !== 'dk' && !(C.num(h.flushL) > 0 && C.num(h.flushes) > 0))(houseAnswers())
      ? [{ kind: 'find', key: 'find:flush', f: { text: 'Say how much water your toilet takes: the litres of one bucket flush, and the flushes a day.', section: 'Toilet and hygiene', step: SIT.SECTIONS.findIndex(x => x.id === 'toilet') + 1 } }] : []),
    ...((C.num((s.kids || {}).baby) || 0) + (C.num((s.kids || {}).k1) || 0) > 0 ? [{ kind: 'flag', key: SIT.BABY_FLAG.key, f: SIT.BABY_FLAG }] : []),
    // What a chapter's question flags (no bags, no copies, no place to go) is a mission of that chapter's level, so it is not listed a second time.
    ...SIT.flags(houseAnswers()).filter(f => !(f.key.startsWith('flag:stove:') && ((s.journey || {}).seen || {}).cook) && !JN.chapterOf(f.key.split(':')[1])).map(f => ({ kind: 'flag', key: f.key, f })),
  ];
  const d = datesNow(items), on = all.filter(x => TD.isOn(off, x.key, t)), of = k => on.filter(x => x.kind === k);
  return { horizon: hz, gaps: of('gap').filter(x => x.g.where !== 'away'), bags: on.filter(x => (x.kind === 'gap' && x.g.where === 'away') || (x.kind === 'find' && x.f.bag)), finds: of('find').filter(x => !x.f.bag), flags: of('flag'), dates: d,
    now: d.over.concat(d.checks).map(e => ({ kind: 'date', key: e.lo ? `date:lo:${e.lo.i}:${e.lo.thing}` : 'date:' + e.it.id + (e.check ? ':check' : ''), e })),
    off: all.filter(x => !TD.isOn(off, x.key, t)).map(x => ({ ...x, until: off[x.key] })) };
}

/**
 * The dated entries of the stock, with what proof has falling due among them: a drill to run again, a certificate that ends.
 * Proof is never past its date here: a drill or a class that has lapsed is a mission again, and missions lead the list.
 */
function datesNow(items) {
  const s = S.settings, t = today(), d = TD.dates(items, s, t), up = PROOF.upcoming(s.proof, t);
  for (const p of up) { const left = C.daysLeft(p.date, t); d[left < 30 ? 'd30' : left < s.eatFirstDays ? 'first' : left < s.soonDays ? 'soon' : 'later'].push({ d: left, kind: p.kind, date: p.date, check: false, proof: p }); }
  // The day an adult's medicine is good until is a date like any other: once past, it leads the list.
  const n = adultsN(), days = tickDates(), ticks = tickLists();
  let mine = 0;
  for (let i = 0; i < n; i++) for (const [thing, x] of Object.entries(days[i])) {
    if (!ticks[i].includes(thing)) continue;
    const left = C.daysLeft(x.by, t); mine++;
    d[left < 0 ? 'over' : left < TD.SOON_DAYS ? 'd30' : left < s.eatFirstDays ? 'first' : left < s.soonDays ? 'soon' : 'later'].push({ d: left, kind: 'Good until', date: x.by, check: false, lo: { i, thing, name: `${LO.ladder(thing).name}${n > 1 ? `, ${opName(i)}` : ''}` } });
  }
  // The day a daily medicine is next restocked. One that has passed stays at the top of the month: it is due, not expired.
  const meds = medGroupsNow().filter(g => g.restock);
  for (const g of meds) { const left = Math.max(0, C.daysLeft(g.restock, t)); d[left < TD.SOON_DAYS ? 'd30' : left < s.eatFirstDays ? 'first' : left < s.soonDays ? 'soon' : 'later'].push({ d: left, kind: g.overdue ? 'Restock was due' : 'Restock', date: g.restock, check: false, med: { id: g.parts[0].id, name: g.name } }); }
  if (up.length || mine || meds.length) for (const k of ['over', 'd30', 'first', 'soon', 'later']) d[k].sort((x, y) => x.d - y.d);
  return d;
}
function dateRow(e) {
  if (e.lo) {      // a thing of a loadout that has no item behind it: it opens its slot on the operator's page
    const tone = e.d < 0 ? 'expired' : e.d < S.settings.eatFirstDays ? 'eatfirst' : e.d < S.settings.soonDays ? 'soon' : 'ok';
    return `<li class="row s-${tone}"><button class="row-main" data-act="lo-date" data-v="${e.lo.i}:${esc(e.lo.thing)}">
      <span class="daybox d-${tone}"><b>${e.d < 0 ? n0(-e.d) : e.d > 999 ? '999+' : n0(e.d)}</b><small>${e.d < 0 ? 'days over' : e.d === 1 ? 'day' : 'days'}</small></span>
      <span class="row-text"><span class="nm">${esc(e.lo.name)}</span><span class="mt">${esc(e.kind)} ${esc(fdate(e.date))} · carried</span></span></button></li>`;
  }
  if (e.med) {      // a daily medicine's next restock: it opens the medicine
    const tone = e.d < TD.SOON_DAYS ? 'eatfirst' : e.d < S.settings.soonDays ? 'soon' : 'ok';
    return `<li class="row s-${tone}"><button class="row-main" data-act="edit" data-id="${esc(e.med.id)}">
      <span class="daybox d-${tone}"><b>${e.d > 999 ? '999+' : n0(e.d)}</b><small>${e.d === 1 ? 'day' : 'days'}</small></span>
      <span class="row-text"><span class="nm">${esc(e.med.name)}</span><span class="mt">${esc(e.kind)} ${esc(fdate(e.date))}</span></span></button></li>`;
  }
  if (e.proof) {
    const tone = e.d < 30 ? 'eatfirst' : e.d < S.settings.soonDays ? 'soon' : 'ok';
    return `<li class="row s-${tone}"><button class="row-main" data-act="proof" data-v="${esc(e.proof.go)}">
      <span class="daybox d-${tone}"><b>${e.d > 999 ? '999+' : n0(e.d)}</b><small>${e.d === 1 ? 'day' : 'days'}</small></span>
      <span class="row-text"><span class="nm">${esc(e.proof.name)}</span><span class="mt">${esc(e.kind)} ${esc(fdate(e.date))}</span></span></button></li>`;
  }
  const s = S.settings, quiet = e.check && e.d > CHECK_DAYS;
  const tone = quiet ? 'ok' : e.d < 0 ? 'expired' : e.d < s.eatFirstDays ? 'eatfirst' : e.d < s.soonDays ? 'soon' : 'ok';
  return `<li class="row s-${tone}"><button class="row-main" data-act="edit" data-id="${esc(e.it.id)}">
      <span class="daybox d-${tone}"><b>${e.d < 0 ? n0(-e.d) : e.d > 999 ? '999+' : n0(e.d)}</b><small>${e.d < 0 ? 'days over' : e.d === 1 ? 'day' : 'days'}</small></span>
      <span class="row-text"><span class="nm">${esc(e.it.name)}</span><span class="mt">${esc(e.kind)} ${esc(fdate(e.date))}${e.heat ? ' · warm room' : ''}${e.check ? '' : ' · ' + esc(n1(C.num(e.it.qty) || 0)) + ' in stock'}${e.it.location ? ' · ' + esc(e.it.location) : ''}</span></span></button>
      ${e.check ? `<button class="qty" data-act="checked" data-id="${esc(e.it.id)}"><b>✓</b><small>checked</small></button>` : ''}</li>`;
}

function todoRow(x, back) {
  if (x.kind === 'date') return dateRow(x.e);
  let icon, cls, nm, mt;
  if (x.kind === 'gap') {
    const g = x.g;
    icon = `<span class="thumb sm a-${esc(g.need)}">${areaIcon(g.need)}</span>`;
    cls = g.soonestTarget > 0 && g.soonest / g.soonestTarget >= 0.5 ? 'short' : 'bad';
    // The amount stays on one line: "124.6 L" must not break between the number and its unit.
    const amt = gapAmount(g), cut = amt.indexOf(', ') < 0 ? amt.length : amt.indexOf(', '), bag = g.where === 'away';
    nm = `${esc(g.line === 'food:kcal' ? 'Food' : ['food', 'pets', 'water'].includes(g.need) ? g.label : g.needName)}${bag ? ' in the bags' : ''}: add <span class="nb">${esc(amt.slice(0, cut))}</span>${esc(amt.slice(cut))}`;
    mt = (g.key === 'water:wash' ? 'Fill clean containers from the tap' : g.key === 'water:flush' ? 'Any water flushes: keep buckets or a tub filled' : `${g.soonestIn} lasts ${fmtDays(g.soonest)} of ${plural(g.soonestTarget, 'day')}`) +
      (bag ? (g.line === 'water:water' ? ' · the bags carry the first day, a way to make water safe covers the rest' : '') + (g.locations.length ? ` · only ${g.locations.join(' and ')} ${g.locations.length === 1 ? 'counts' : 'count'}` : '') : g.capped ? ' · up to what your home can hold' : g.scenarios.length > 1 ? ` · short in ${g.scenarios.length} scenarios` : '');
  } else {
    icon = `<span class="thumb sm t-${x.kind}">${svg(x.kind === 'find' ? HELP : FLAG)}</span>`;
    cls = 'plain'; nm = esc(x.f.text); mt = x.f.section;
  }
  if (back) mt = (x.until === 'hide' ? 'Hidden' : 'Put off until ' + fdate(x.until)) + ' · ' + mt;
  const k = `data-k="${esc(x.key)}"`;
  return `<li class="row todo s-${cls}"><button class="row-main" data-act="todo-go" ${k}>${icon}<span class="row-text"><span class="nm">${nm}</span><span class="mt">${esc(mt)}</span></span></button>
    ${back ? `<button class="qty" data-act="todo-back" ${k}><b>↩</b><small>bring back</small></button>` : `<button class="qty" data-act="todo-later" ${k} aria-label="Put off or hide"><b>···</b><small>later</small></button>`}</li>`;
}

function viewTodo() {
  const s = S.settings, m = todoModel(), d = m.dates;
  const sect = (title, rows, note, n) => rows.length ? `<h2 class="sect">${esc(title)} (${n || rows.length})</h2>${note ? `<p class="note">${esc(note)}</p>` : ''}<ul class="rows">${rows.join('')}</ul>` : '';
  // Long groups show their first few rows, with the rest one tap away.
  // A group is one row with its count, and opens on a tap: its note and its rows are inside.
  const list = (id, title, arr, note, show = 5) => (arr.length ? fold('td-' + id, title, String(arr.length), `${note ? `<p class="note">${esc(note)}</p>` : ''}<ul class="rows">${arr.slice(0, show).map(x => todoRow(x)).join('')}</ul>` +
    (arr.length > show ? `<details class="more"><summary>Show all ${arr.length}</summary><ul class="rows">${arr.slice(show).map(x => todoRow(x)).join('')}</ul></details>` : '')) : '');
  const af = s.after;
  const after = af ? `<div class="card after"><h2>After: ${esc(af.name)}</h2><p class="note">${plural(af.days || 1, 'day')}, ended ${esc(stamp(af.endedAt))}.</p>
      ${af.used && af.used.length ? `<h3>Restock what was used</h3><ul class="plain">${af.used.map(usedLine).join('')}</ul>` : ''}
      ${af.note ? `<h3>For next time</h3><p>${esc(af.note)}</p>` : ''}
      <div class="actions start"><button class="btn small" data-act="after-clear">Done, clear this</button></div></div>` : '';
  const any = m.now.length + m.gaps.length + m.bags.length + m.finds.length + m.flags.length + d.d30.length + d.first.length + d.soon.length + d.later.length + m.off.length + (af ? 1 : 0);
  const allM = missionsAll(), openL = openMissions(), doneL = allM.filter(x => x.c.ok), lv = levelNow();
  // The missions of the rank being worked on and of the one after it. What belongs to later ranks waits behind one line.
  const gateOf = x => parseInt(x.key, 10) || 0, nearGate = (lv.next ? lv.next.n : 110) + 10, nearL = openL.filter(x => gateOf(x) <= nearGate), laterL = openL.filter(x => gateOf(x) > nearGate);
  const msnRow = x => `<li class="row msnrow ${x.c.ok ? 's-ok' : 's-plain'}"><button class="row-main" data-act="mission" data-k="${esc(x.key)}"><span class="thumb sm t-msn">${x.c.ok ? '<b>✓</b>' : missionIcon(x.c)}</span>
      <span class="row-text"><span class="nm">${esc(x.b.title)}${locOfThing(x.c.t) ? `<small class="mono mtag">${esc(thingName(x.c.t))}${x.c.opt ? ' · side' : ''}</small>` : x.c.opt ? '<small class="mono mtag">side</small>' : ''}</span>${(t => (t ? `<span class="mt">${esc(t)}</span>` : ''))(x.c.ok ? 'Done' : [x.off ? `Skipped until ${fdate(x.off)}` : '', x.c.add ? x.c.add + (x.c.hint ? ` · ${x.c.hint}` : '') : (x.c.unit ? `${fmtDays(Math.max(0, C.num(x.c.have) || 0))} of ${Math.max(1, Math.round(C.num(x.c.of) || 1))} ${x.c.unit}` : '')].filter(Boolean).join(' · '))}</span></button>
      ${x.off && !x.c.ok ? `<button class="qty" data-act="todo-back" data-k="mission:${esc(x.key)}"><b>↩</b><small>bring back</small></button>` : ''}</li>`;
  // One list, in the order to do them. The number on each row is the level it belongs to: a later level's mission can be done now, and counts when that level is reached.
  const msn = allM.length ? `<div class="card msncard"><div class="askrow"><h2>Missions</h2><span class="state">${doneL.length} of ${doneL.length + openL.length} done</span></div>
      <ul class="rows">${nearL.slice(0, 5).map(msnRow).join('')}</ul>
      ${nearL.length > 5 ? `<details class="more"><summary>Show all ${nearL.length} open</summary><ul class="rows">${nearL.slice(5).map(msnRow).join('')}</ul></details>` : ''}
      ${laterL.length ? `<details class="more later"><summary>Later ranks (${laterL.length})</summary><ul class="rows">${laterL.map(msnRow).join('')}</ul></details>` : ''}
      ${doneL.length ? `<details class="more"><summary>Done (${doneL.length})</summary><ul class="rows">${doneL.map(msnRow).join('')}</ul></details>` : ''}</div>` : '';
  // Turning on location is a row of its own: it is offered here, never pressed on anyone, and can be put off like any other.
  const canWatch = !S.now && !!navigator.geolocation, watch = canWatch && TD.isOn((s.todo && s.todo.off) || {}, 'watch', today());
  const watchRow = back => `<li class="row todo s-plain"><button class="row-main" data-act="watch-on"><span class="thumb sm t-find">${svg(PIN_ICON)}</span><span class="row-text"><span class="nm">Turn on location</span><span class="mt">Heat, rain, wind and air for the next 3 days</span></span></button>
      ${back ? '<button class="qty" data-act="todo-back" data-k="watch"><b>↩</b><small>bring back</small></button>' : '<button class="qty" data-act="todo-later" data-k="watch" aria-label="Put off or hide"><b>···</b><small>later</small></button>'}</li>`;
  return after + msn + sect('Now', m.now.map(x => todoRow(x)), '') +
    list('gaps', 'Stock up', m.gaps, `What to add so every scenario is covered for ${plural(m.horizon, 'day')}, the length your rank calls for. What a mission above already asks for is not repeated here.`) +
    list('finds', 'Find out', m.finds, 'Until these are known, the app cannot count them.') +
    list('flags', 'Worth fixing', m.flags, 'From your answers about your household and situation.') +
    list('bags', 'Pack the bags', m.bags, 'What your grab bags still need for the days away. Only what is kept in the bags counts. Water is heavy, so the bags carry one day of it, and a way to make more safe for the rest.') +
    sect('Next 30 days', d.d30.map(dateRow)) + sect(`Within ${s.eatFirstDays} days`, d.first.map(dateRow)) + sect(`Within ${s.soonDays} days`, d.soon.map(dateRow)) +
    (d.later.length ? `<details class="fold"><summary>Later (${d.later.length})</summary><ul class="rows">${d.later.map(dateRow).join('')}</ul></details>` : '') +
    (watch ? `<ul class="rows">${watchRow(false)}</ul>` : '') +
    (m.off.length || (canWatch && !watch) ? `<details class="fold"><summary>Put off or hidden (${m.off.length + (canWatch && !watch ? 1 : 0)})</summary><ul class="rows">${m.off.map(x => todoRow(x, true)).join('')}${canWatch && !watch ? watchRow(true) : ''}</ul></details>` : '') +
    (any || openL.length ? '' : '<p class="empty">Nothing to do right now. Gaps in your scenarios, dates on your items and open questions show up here.</p>') +
    (d.undated ? `<p class="note"><a href="#supplies" data-jump="st=nodate">${plural(d.undated, 'item')} with no date</a>: check the pack and add one.</p>` : '');
}

async function todoOff(key, value) {
  const s = S.settings, off = TD.tidy((s.todo && s.todo.off) || {}, today());
  if (value) off[key] = value; else delete off[key];
  s.todo = { ...(s.todo || {}), off };
  if (await guard(saveSettings)) refresh();
}

/**
 * Skipping a mission sets it aside for a week, so the next one shows. It stays open in To do and its level still waits for it.
 * A mission for the same need at a later level goes with it: nobody skips buying water to be asked to buy water.
 */
async function skipMission(key) {
  const all = missionsAll(), m = all.find(x => x.key === key);
  if (!m || m.c.ok) return false;
  const until = TD.dayAfter(today(), 7), s = S.settings, off = TD.tidy((s.todo && s.todo.off) || {}, today());
  for (const x of all) if (!x.c.ok && (x === m || (x.c.id === m.c.id && x.c.t === m.c.t))) off['mission:' + x.key] = until;
  s.todo = { ...(s.todo || {}), off };
  if (!(await guard(saveSettings))) return false;
  refresh(); toast('Skipped for a week. It stays in To do.');
  return true;
}
/** Whether a mission can be skipped: it is open, not skipped already, and there is another open one to move on to. */
function canSkip(key) { const open = openMissions(), m = missionsAll().find(x => x.key === key); return !!m && !m.c.ok && !m.off && open.filter(x => !(x.c.id === m.c.id && x.c.t === m.c.t)).length > 0; }

// ---------- live mode ----------
// Prep mode is for getting ready. Live mode is for getting through something that is happening now:
// the same supplies and the same calculation, fed with what is really working.
const isLive = () => !!(S.live && S.live.on);
const wday = d => { const [y, m, dd] = d.split('-').map(Number); return new Date(y, m - 1, dd).toLocaleDateString(LOC, { weekday: 'short', day: 'numeric', month: 'short' }); };
const stamp = iso => new Date(iso).toLocaleString(LOC, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function liveCtx() {
  const lv = S.live, s = S.settings, t = today(), sit = s.situation || {}, answers = sit.answers || {};
  const scn = LV.scenario(lv, t, Date.now());
  // While live, only water that has actually been captured counts: the heater's water is added when its step is ticked.
  const r = C.evaluate(scn, live(), { ...s, situation: { ...sit, answers: { ...answers, heaterL: 0 } } }, t, typeLabel);
  const wn = r.needs.find(n => n.id === 'water'), p = wn ? wn.info : null, left = LV.daysLeft(lv, t);
  const clock = iso => new Date(iso).toLocaleString(LOC, { weekday: 'short', hour: 'numeric', minute: '2-digit' });
  const steps = LV.steps(lv, { answers, water: p, left, heat: C.heatFor(scn, answers, live().filter(C.isGear)), clock }), isDone = k => !!(lv.done[k] && lv.done[k].on);
  return { lv, scn, r, p, left, answers, day: LV.dayNumber(lv, t), usedToday: !!(lv.used && lv.used[t]),
    todo: steps.filter(x => !isDone(x.key)), done: steps.filter(x => isDone(x.key)) };
}

function viewNow() {
  const c = liveCtx(), { lv, r, p } = c, s = S.settings, t = today(), want = Math.max(1, c.left);
  const alertDays = C.num(s.waterAlertDays) ?? 2;
  let h = '';
  if (p && p.needed && p.drinkDays < alertDays) {
    h += `<div class="alert"><b>Under ${plural(alertDays, 'day')} of drinking water.</b> ${lv.state.shops ? 'Shops are open: buy water today.' : 'Get more today, or go somewhere that has water.'}${p.stock.reserve > 0 ? ` The ${n1(p.stock.reserve)} L held back is for leaving with.` : ''}</div>`;
  }
  // The two cards a household reaches for when it is happening: who to call and where to meet, and what a clinic needs to know.
  // Both are kept on the phone, so they open with no network.
  h += `<div class="now-cards" role="group" aria-label="Cards kept on this phone"><button class="btn small" type="button" data-act="plan-view">${svg(CM_ICON.card)}Plan card</button><button class="btn small" type="button" data-act="cards">${svg(HP_ICON.aid)}Medical card</button></div>`;
  // How long each need lasts from here. Water counts from tomorrow once today's has been logged as used.
  const row = (area, label, days, logged, fromTomorrow) => {
    const cls = !logged ? 'none' : days >= want ? 'ok' : days >= want / 2 ? 'short' : 'bad';
    const when = !logged ? 'nothing logged' : days === Infinity ? 'does not run out' : days < 1 ? (fromTomorrow ? 'runs out tomorrow' : 'runs out today') : 'until ' + wday(TD.dayAfter(t, Math.floor(days) + (fromTomorrow ? 1 : 0)));
    return `<li class="last l-${cls}"><span class="thumb sm a-${esc(area)}">${areaIcon(area)}</span><span class="row-text"><span class="nm">${esc(label)}</span><span class="mt">${esc(when)}</span></span>
      <span class="last-n">${!logged || days === Infinity ? '' : `<b>${fmtDays(days)}</b><small>${fmtDays(days) === '1' ? 'day' : 'days'}</small>`}</span></li>`;
  };
  const rows = [];
  for (const n of r.needs) {
    if (n.id === 'water') for (const l of n.lines) rows.push(row('water', l.label, l.days, n.logged, c.usedToday));
    else rows.push(row(n.id, n.name, n.days, n.logged, false));
  }
  h += `<h2 class="sect">How long it lasts</h2>` + (rows.length ? `<ul class="lasts">${rows.join('')}</ul>
      <p class="note">${c.left > 0 ? `Measured against the ${plural(c.left, 'day')} still expected.` : 'It has gone past the days you expected.'} <a href="#state">Change what is working, or the days, on State ›</a></p>`
    : '<p class="note">With tap water, power and shops all working, nothing is being used up. <a href="#state">If that changes, say so on State ›</a></p>');

  const step = (x, undo) => `<li class="row todo s-plain"><div class="row-main"><span class="row-text"><span class="nm">${esc(x.text)}</span>${x.detail ? `<span class="mt">${esc(x.detail)}</span>` : ''}</span></div>
      ${undo ? `<button class="qty" data-act="live-undo" data-k="${esc(x.key)}"><b>↩</b><small>undo</small></button>` : `<button class="qty tick" data-act="live-step" data-k="${esc(x.key)}"><b>✓</b><small>done</small></button>`}</li>`;
  if (c.todo.length) h += `<h2 class="sect">Do now (${c.todo.length})</h2><ul class="rows">${c.todo.map(x => step(x)).join('')}</ul>`;

  h += `<h2 class="sect">Today · day ${c.day}</h2><div class="card">`;
  if (!p || !p.needed) h += '<p class="note">Water comes from the tap. There is nothing to log.</p>';
  else {
    h += `<p><b>${n1(p.D)} L</b> to drink${p.washCounted ? ` and <b>${n1(p.W)} L</b> to wash and cook` : ''}, for ${[plural(C.peopleOf(s).heads, 'person'), (C.num(s.dogs) || 0) + (C.num(s.cats) || 0) ? plural((C.num(s.dogs) || 0) + (C.num(s.cats) || 0), 'pet') : ''].filter(Boolean).join(' and ')}.</p>` +
      (c.usedToday ? '<p class="note">Today’s water is logged as used. The figures above count from tomorrow.</p>'
        : '<div class="actions start"><button class="btn primary" data-act="live-use">Log today’s water as used</button></div>');
  }
  if (r.needs.some(n => n.id === 'food')) h += '<div class="actions start"><button class="btn" data-act="meals">Plan today’s meals</button></div>';
  h += '</div>';
  if (c.done.length) h += `<details class="fold"><summary>Done (${c.done.length})</summary><ul class="rows">${c.done.map(x => step(x, true)).join('')}</ul></details>`;
  return h;
}

function viewState() {
  const lv = S.live, s = S.settings, st = lv.state, pos = WT.postureOf(s);
  const seg = (k, opts) => `<div class="seg" role="group">${opts.map(o => `<button data-act="live-set" data-k="${k}" data-v="${o[0]}" aria-pressed="${String(st[k]) === String(o[0])}">${o[1]}</button>`).join('')}</div>`;
  const line = (label, k, opts) => `<div class="stline"><div class="st-h"><b>${label}</b><small>since ${esc(stamp(lv.since[k] || lv.startedAt))}</small></div>${seg(k, opts)}</div>`;
  return `<div class="card"><h2>What is working right now</h2><p class="note">Change one and every figure on Now is worked out again${S.sync.code ? ', on every device' : ''}.</p>
      ${line('Tap water', 'tap', [['on', 'Works'], ['unsafe', 'Unsafe'], ['off', 'Off']])}
      ${line('Mains power', 'grid', [['true', 'On'], ['false', 'Off']])}
      ${line('Shops', 'shops', [['true', 'Open'], ['false', 'Closed']])}</div>
    <div class="card"><h2>How long you expect it to last</h2>
      <div class="numrow"><input id="lv-days" type="number" inputmode="numeric" min="1" step="1" value="${esc(val(lv.days))}" aria-label="Days expected"><span>days from ${esc(wday(lv.startDay))}, when it started</span></div></div>
    <div class="card"><h2>How far you cut back</h2><div class="posture"><div class="seg" role="group">${WT.POSTURES.map(p =>
      `<button data-act="posture" data-v="${p[0]}" aria-pressed="${pos === p[0]}">${p[1]}</button>`).join('')}</div>
      <p class="note">A person a day: ${n0(C.kcalFor({}, s))} kcal, ${n1(st.grid ? s.drinkL ?? 3 : s.drinkHotL ?? 4)} L to drink, ${n1(WT.washLitres(s))} L to wash and cook.</p></div></div>
    <div class="card"><h2>When it is over</h2><p class="note">Ending Live mode takes every device back to Prep mode and lists what was used, so you can restock.</p>
      <div class="actions start"><button class="btn danger" data-act="live-end">End Live mode</button><a class="btn" href="#more">Settings</a></div></div>`;
}

// Water counted by the litre: what was filled during the event.
async function addLitres(type, name, litres, location) {
  const now = nowISO(), tdy = today();
  const cur = live().find(i => i.area === 'water' && i.type === type && i.name === name && i.location === location && C.num(i.cap) === 1);
  if (cur) return commit({ ...cur, qty: round3((C.num(cur.qty) || 0) + litres), lastChecked: type === 'filled' ? tdy : cur.lastChecked }, 'RESTOCK', litres);
  return commit({ id: uid(), area: 'water', type, category: '', name, brand: '', location, qty: round3(litres), confirmed: true, countedAt: tdy, unitSize: 1000, unit: 'ml', bestBefore: '',
    kcal: null, protein: null, source: '', basis: 'Counted by the litre.', needsCooking: false, cap: 1, perDay: null, checkEveryMonths: type === 'filled' ? 6 : null, lastChecked: type === 'filled' ? tdy : '',
    minQty: null, barcode: '', notes: '', thumb: '', createdAt: now }, 'ADD', litres);
}
const homeLoc = () => { const s = S.settings, k = (s.situation || {}).kinds || {}; return s.locations.find(l => k[l] === 'home') || atHomeLocs()[0] || s.locations[0] || ''; };
async function tickStep(key, on) { S.live.done = { ...S.live.done, [key]: { at: nowISO(), on, by: S.deviceId } }; await saveLive(); }

async function startLive(scn) {
  const others = S.sync.code ? ' Every device that syncs with this one switches too.' : '';
  if (!(await ask(`Start Live mode${scn ? ` for "${scn.name}"` : ''}? Use it when this is really happening.${others} Your supplies are not changed.`, 'Start Live mode', false))) return false;
  S.live = LV.start(scn, uid(), nowISO(), today(), S.deviceId);
  if (!(await guard(saveLive))) return false;
  if (dlg.open) dlg.close();
  location.hash = '#now'; route(); renderBanner();
  return true;
}

const usedLine = u => `<li>${esc(u.name)}: <b>${u.litres ? esc(n1(u.litres)) + ' L' : '× ' + esc(n1(u.qty))}</b></li>`;

// Ending: what was used since the start becomes a restock list in To do.
function openEndLive() {
  const lv = S.live, used = new Map();
  for (const e of S.events) {
    if (e.type !== 'USE' || !(String(e.at) >= String(lv.startedAt))) continue;
    const it = S.items.find(i => i.id === e.itemId), u = used.get(e.itemId) || { name: e.item, area: it ? it.area : '', qty: 0, litres: 0 };
    u.qty = round3(u.qty - (C.num(e.delta) || 0));
    if (it && it.area === 'water') u.litres = round3(u.qty * (C.num(it.cap) || 0));
    used.set(e.itemId, u);
  }
  const list = [...used.values()].filter(u => u.qty > 0);
  openDlg(() => {
    dlg.innerHTML = `<form class="dlg" id="end-form"><div class="dlg-head"><h2>End Live mode</h2><button class="btn small" type="button" data-x="close">Close</button></div>
      <p class="note">${esc(lv.name)}, ${plural(LV.dayNumber(lv, today()), 'day')}, started ${esc(stamp(lv.startedAt))}.${S.sync.code ? ' This takes every device back to Prep mode.' : ''}</p>
      ${list.length ? `<h3>Used since it started</h3><ul class="plain">${list.map(usedLine).join('')}</ul><p class="note">This goes to To do as a restock list.</p>` : '<p class="note">Nothing was logged as used.</p>'}
      <label class="f">What would you do differently next time? (optional)<textarea id="end-note" rows="3" maxlength="600"></textarea></label>
      <div class="dlg-foot"><button class="btn small" type="button" data-x="close">Not yet</button><button class="btn danger grow" type="submit">End Live mode</button></div></form>`;
    dlg.onclick = e => { if (e.target.closest('[data-x="close"]')) dlg.close(); };
    dlg.onsubmit = async e => {
      e.preventDefault();
      const note = $('#end-note', dlg).value.trim().slice(0, 600), now = nowISO();
      const ok = await guard(async () => {
        S.live = { ...S.live, on: false, endedAt: now };
        await saveLive();
        if (list.length || note) { S.settings.after = { name: lv.name, startedAt: lv.startedAt, endedAt: now, days: LV.dayNumber(lv, today()), used: list, note }; await saveSettings(); }
      });
      if (!ok) return;
      dlg.close(); location.hash = list.length || note ? '#todo' : '#ready'; route(); renderBanner(); toast('Live mode has ended.');
    };
  });
}

// One tap for the day's water: the plan is filled in, every amount can be changed.
function openUseDay() {
  const c = liveCtx(), p = c.p, t = today();
  if (!p || !p.needed) return;
  const plan = LV.dayWater(live().filter(i => i.area === 'water'), p, c.lv.state.tap);
  openDlg(() => {
    const short = [plan.drinkShort > 0.05 ? `${n1(plan.drinkShort)} L of drinking water` : '', plan.washShort > 0.05 ? `${n1(plan.washShort)} L of washing water` : ''].filter(Boolean).join(' and ');
    dlg.innerHTML = `<form class="dlg" id="use-form"><div class="dlg-head"><h2>Today’s water</h2><button class="btn small" type="button" data-x="close">Close</button></div>
      <p class="note">${n1(p.D)} L to drink${p.washCounted ? ` and ${n1(p.W)} L to wash and cook` : ''}. Water you filled is used before sealed bottles. Change any amount to what was really used.</p>
      ${plan.lines.length ? plan.lines.map((l, i) => `<label class="f">${esc(l.name)} <small>${l.use === 'drink' ? 'to drink' : 'to wash'}</small><span class="numrow"><input type="number" inputmode="decimal" min="0" step="any" data-line="${i}" value="${esc(n1(l.litres))}"><span>L</span></span></label>`).join('') : '<p class="note">There is no stored water in reach to log.</p>'}
      ${short ? `<div class="banner bad"><span>Short today by ${esc(short)}.${c.lv.state.tap === 'unsafe' ? ' Boil or treat tap water to make up the drinking water.' : ''}</span></div>` : ''}
      <div class="dlg-foot"><button class="btn small" type="button" data-x="close">Cancel</button><button class="btn primary grow" type="submit">Log as used</button></div></form>`;
    dlg.onclick = e => { if (e.target.closest('[data-x="close"]')) dlg.close(); };
    dlg.onsubmit = async e => {
      e.preventDefault();
      const ok = await guard(async () => {
        for (const [i, l] of plan.lines.entries()) {
          const it = S.items.find(x => x.id === l.id), litres = Math.max(0, C.num(dlg.querySelector(`[data-line="${i}"]`).value) || 0);
          if (!it || !litres) continue;
          const units = Math.min(C.num(it.qty) || 0, round3(litres / (C.num(it.cap) || 1)));
          if (units > 0) await commit({ ...it, qty: round3((C.num(it.qty) || 0) - units) }, 'USE', -units);
        }
        S.live.used = { ...S.live.used, [t]: nowISO() };
        await saveLive();
      });
      if (ok) { dlg.close(); refresh(); toast('Logged. Tomorrow starts from what is left.'); }
    };
  });
}

// Filling containers when the event starts: what was filled becomes stock. With a list of what can be filled, it is ticked off; without one, litres are typed.
function openFill() {
  const a = (S.settings.situation || {}).answers || {}, rows = (HOLD.read(S.settings).fill || []).filter(r => HOLD.rowL(r) > 0 && !String(r.id).startsWith('typed-'));
  openDlg(() => {
    const picked = () => { let d = 0, w = 0; dlg.querySelectorAll('[data-fill]').forEach(c => { if (!c.checked) return; const r = rows[Number(c.dataset.fill)]; if (r.use === 'wash') w += HOLD.rowL(r); else d += HOLD.rowL(r); }); return { d: Math.round(d * 10) / 10, w: Math.round(w * 10) / 10 }; };
    const sum = () => { const o = $('#fl-sum', dlg), p = picked(); if (o) o.innerHTML = `<b>${n1(p.d + p.w)} L</b><span>${n1(p.d)} L to drink · ${n1(p.w)} L to wash</span>`; };
    dlg.innerHTML = `<form class="dlg" id="fill-form"><div class="dlg-head"><h2>What did you fill?</h2><button class="btn small" type="button" data-x="close">Close</button></div>
      ${rows.length ? `<p class="note">Untick what you did not fill. The rest is added to your water, kept at ${esc(homeLoc())}.</p>
        <div class="pd-out" id="fl-sum" role="status"></div>
        <ul class="pdevs fillrows">${rows.map((r, i) => { const n = Math.max(1, Math.round(C.num(r.n) || 1)), wash = r.use === 'wash';
          return `<li><label class="pdev"><input type="checkbox" data-fill="${i}" checked aria-label="${esc(r.name)}${n > 1 ? `, ${n} of them` : ''}: ${n1(HOLD.rowL(r))} litres ${wash ? 'to wash' : 'to drink'}"><span class="pd-ico${wash ? ' wash' : ''}">${svg(HOLD.kindOf(r.kind).icon)}</span>
            <span class="pd-main"><b>${esc(r.name)}${n > 1 ? ` × ${n}` : ''}</b><small>${wash ? 'to wash' : 'to drink'}</small></span><b class="pd-wh">${n1(HOLD.rowL(r))} L</b></label></li>`; }).join('')}</ul>
        <p class="note hsafe">Fill what you will drink first, in clean containers that close. Then the tub and buckets, for washing and flushing.</p>`
      : `<p class="note">Enter the litres. They are added to your water, kept at ${esc(homeLoc())}. Enter 0 for what you did not fill.</p>
        <label class="f">Drinking water, in clean containers<span class="numrow"><input id="fl-drink" type="number" inputmode="decimal" min="0" step="any" value="${esc(val(C.num(a.containersL) || ''))}"><span>L</span></span></label>
        <label class="f">Washing water, in the tub or buckets<span class="numrow"><input id="fl-wash" type="number" inputmode="decimal" min="0" step="any" value="${esc(val(C.num(a.tubL) || ''))}"><span>L</span></span></label>`}
      <div class="dlg-foot"><button class="btn small" type="button" data-x="none">Could not fill any</button><button class="btn primary grow" type="submit">Add to my water</button></div></form>`;
    sum();
    const finish = async (d, w) => {
      const ok = await guard(async () => {
        if (d > 0) await addLitres('filled', WT.FILLED.drink, d, homeLoc());
        if (w > 0) await addLitres('washing', WT.FILLED.wash, w, homeLoc());
        await tickStep('fill', true);
      });
      if (ok) { dlg.close(); refresh(); toast(d + w > 0 ? `Added ${n1(d + w)} L.` : 'Noted.'); }
    };
    dlg.onchange = e => { if (e.target.dataset.fill !== undefined) sum(); };
    dlg.onclick = e => { if (e.target.closest('[data-x="close"]')) dlg.close(); else if (e.target.closest('[data-x="none"]')) finish(0, 0); };
    dlg.onsubmit = e => { e.preventDefault(); if (rows.length) { const p = picked(); return finish(p.d, p.w); } finish(Math.max(0, C.num($('#fl-drink', dlg).value) || 0), Math.max(0, C.num($('#fl-wash', dlg).value) || 0)); };
  });
}

// ---------- view: Log ----------
const ACT = { ADD: 'Added', USE: 'Used', RESTOCK: 'Restocked', MOVE: 'Moved', EDIT: 'Edited', CHECK: 'Checked', DELETE: 'Deleted', IMPORT: 'Imported' };
function viewLog() {
  const f = S.f;
  const rows = S.events.filter(e => !f.act || e.type === f.act).slice(0, 400);
  const back = isLive() ? '' : '<a class="backlink mono" href="#more">‹ Settings</a>';
  if (!rows.length && !f.act) return back + '<p class="empty">No entries yet. Adding, using, restocking, editing and checking items are recorded here.</p>';
  let h = `${back}<div class="filters"><select id="f-act" data-f="act" aria-label="Action">${opt('', 'All actions', f.act)}${Object.keys(ACT).map(t => opt(t, ACT[t], f.act)).join('')}</select></div>`, day = '';
  if (!rows.length) return h + '<p class="empty">Nothing of that kind yet.</p>';
  for (const e of rows) {
    const d = new Date(e.at), ok = !isNaN(d);
    const k = ok ? d.toLocaleDateString(LOC, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : String(e.at);
    if (k !== day) { h += (day ? '</ul>' : '') + `<h2 class="sect small">${esc(k)}</h2><ul class="log">`; day = k; }
    const dl = C.num(e.delta) || 0;
    h += `<li><span class="l-what"><b>${esc(e.item)}</b><small>${esc(ACT[e.type] || e.type)}${ok ? ' · ' + esc(d.toLocaleTimeString(LOC, { hour: 'numeric', minute: '2-digit' })) : ''}</small></span>
      <span class="l-num"><b class="${dl > 0 ? 'up' : dl < 0 ? 'down' : ''}">${dl > 0 ? '+' : ''}${dl ? esc(val(e.delta)) : ''}</b><small>${esc(val(e.qtyAfter))} left</small></span></li>`;
  }
  return h + '</ul><p class="note">Newest first, up to 400 entries.</p>';
}

// ---------- view: More ----------
// The working figures: the built-in default of each, and the published floor where there is one.
const FIGS = {
  's-ksurv': { def: 1600 }, 's-kstd': { def: 2100 }, 's-kact': { def: 2700 }, 's-prot': { def: 60 },
  's-drink': { def: 3, floor: 2.5, why: 'Under 2.5 L. Sphere gives 2.5 to 3 L as the least for drinking and food.' }, 's-drinkhot': { def: 4 }, 's-drinkmove': { def: null, blank: 'Blank means the same as with the power off.' },
  's-wbare': { def: 2, floor: 2, why: 'Under 2 L. Sphere gives 2 L as the least for basic hygiene.' }, 's-wbasic': { def: 5 }, 's-wcomf': { def: 12 },
  's-petw': { def: 0.3 }, 's-reserve': { def: 1 }, 's-walert': { def: 2 }, 's-flame': { def: null, blank: () => { const f = cookingNow(S.settings); return f.from === 'plan' ? `Blank means it is worked out from your meals: ${n0(f.min)} min a day.` : `Blank means it is worked out from your meals. With no food logged yet it is ${n0(f.min)} min a day.`; } }, 's-phonewh': { def: 18 }, 's-otherwh': { def: 10 }, 's-boil': { def: 4 }, 's-noshop': { def: 3 }, 's-gasmax': { def: null, blank: () => `Blank means a month of your own cooking: ${plural(Math.floor(gasMonthG() / (C.num(CAN.unitSize) || 250)), 'can')}.` },
  's-oil': { def: 10 }, 's-sweet': { def: 0 }, 's-eat': { def: 90 }, 's-soon': { def: 180 }, 's-bagg': { def: 500 }, 's-bagl': { def: 1.5 }, 's-bagk': { def: 300 },
};
// The figures a fit can set (js/needs.js), by the box that shows each under Rations and rules.
const FIG_KEY = { 's-ksurv': 'kcalSurvival', 's-kstd': 'kcalStandard', 's-kact': 'kcalActive', 's-prot': 'proteinPerDay', 's-drink': 'drinkL', 's-drinkhot': 'drinkHotL', 's-drinkmove': 'drinkMoveL', 's-petw': 'petWaterEach' };
/** What a figure goes back to: the one fitted to this household when there is one, else the app's standard figure. */
const figBase = id => { const fitted = FIG_KEY[id] && S.settings.fit ? S.settings.fit.figs[FIG_KEY[id]] : undefined; return fitted !== undefined ? { v: fitted, fitted: true } : { v: FIGS[id].def, fitted: false }; };
function figNote(id, value) {
  const f = FIGS[id], v = C.num(value);
  if (!f) return '';
  const low = f.floor !== undefined && v !== null && v < f.floor ? `<span class="d-expired">${esc(f.why)}</span> ` : '';
  const b = figBase(id), reset = ` <button class="link" type="button" data-act="fig-reset" data-id="${id}">Reset</button>`;
  if (b.v === null) return low + (v === null ? (typeof f.blank === 'function' ? f.blank() : f.blank || '') : 'Yours.' + reset);
  if (b.fitted) return low + (v === b.v ? (f.def === null ? 'Fitted to you.' : `Fitted to you. The standard figure is ${n1(f.def)}.`) : `Yours. Fitted to you it is ${n1(b.v)}.` + reset);
  return low + (v === f.def ? 'Default' : `Yours. The default is ${n1(f.def)}.` + reset);
}

function viewMore() {
  const s = S.settings;
  const N = (id, label, value, step) => `<label class="f">${label}<input id="${id}" type="number" inputmode="decimal" step="${step || 'any'}" min="0" value="${esc(val(value))}">${FIGS[id] ? `<small class="fig" data-fig="${id}">${figNote(id, value)}</small>` : ''}</label>`;
  const save = '<div class="actions"><button class="btn primary" type="submit">Save</button></div>';
  const hh = whoText(s);
  const backupState = S.lastBackupAt ? esc(fdate(S.lastBackupAt.slice(0, 10))) : '<span class="d-eatfirst">None yet</span>';
  const persisted = S.persisted === null ? 'not known on this browser' : S.persisted ? 'yes' : 'not yet', tac = document.body.classList.contains('tac');
  return `${isLive() ? '' : '<a class="backlink mono" href="#state">‹ State</a>'}<h2 class="sect">Settings</h2><div class="mlinks"><a class="mlink" href="#log">${svg(NAV_ICON.log)}<b>Log</b><small>${S.events.length} ${S.events.length === 1 ? 'entry' : 'entries'}</small></a>
      <button class="mlink" type="button" data-act="places">${svg(ICON.place)}<b>Places</b><small>${s.locations.length}</small></button></div>` +
    fold('backup', 'Backup', backupState, `
      <p class="note">${S.sync.code ? 'Your data lives on the devices that sync with this one. A backup file is still your own copy if they are lost or a mistake spreads to all of them.' : 'Your data lives only on this phone. A backup file is your copy if the phone is lost, and how you move to another device.'}</p>
      <div class="bk-lock" role="group" aria-label="A backup locked with a passphrase"><span class="bk-ico" aria-hidden="true">${svg(TP_ICON.lock)}</span>
        <label class="f">Passphrase for the file<input id="b-pass" type="password" autocomplete="new-password" autocapitalize="off" spellcheck="false" placeholder="${VA.PASS_MIN} characters or more"><small>Locks the whole file. It is kept nowhere: without it the file cannot be opened.</small></label>
        <div id="b-err"></div>
        <button class="btn primary" type="button" data-act="backup-lock">Save a locked backup</button></div>
      <label class="c"><input id="b-photos" type="checkbox"><span>Include photos (a much larger file)</span></label>
      <div class="actions start"><label class="btn" for="b-file">Import a backup</label><input class="vh" id="b-file" type="file" accept=".json,application/json">
        <button class="btn small" data-act="backup">Save without a passphrase</button></div>
      <p class="note">Import opens both kinds, with no connection. A locked file asks for its passphrase.</p>
      <div class="actions start"><button class="btn small" data-act="csv">Food list for Excel</button><button class="btn small" data-act="intake">Import a list</button></div>
      <p class="note">Protected from automatic clean-up by the browser: ${persisted}.</p>`) +
    fold('cut', 'How far you would cut back', esc((WT.POSTURES.find(p => p[0] === WT.postureOf(s)) || WT.POSTURES[0])[1]), postureBlock()) +
    fold('look', 'Look', tac ? 'SHTF' : 'Prep season', `<div class="seg skin" role="group" aria-label="Look"><button type="button" data-act="skin" data-v="" aria-pressed="${!tac}">Prep season</button><button type="button" data-act="skin" data-v="tac" aria-pressed="${tac}">SHTF</button></div>
      <p class="note">SHTF is black and still, to spare the battery. It comes on by itself in Live mode and on a low battery.</p>`) +

    `<form id="set-form" class="stack">` +
    fold('rules', 'Rations and rules', `${n0(s.kcalSurvival)} / ${n0(s.kcalStandard)} kcal`, `<div class="fitbar"><button class="btn small${s.fit ? '' : ' primary'}" type="button" data-act="fit">${s.fit ? 'Fitted to you: change' : 'Fit the figures to you'}</button><span class="note">${s.fit ? 'Food, water and pet figures are worked out from who you are and your climate.' : 'One minute: your climate, and each adult’s sex, age and weight.'}</span></div>
      <p class="note">The figures every calculation uses. Each starts at a standard figure that is explained under Where the figures come from; change any to suit your household. Your level is always measured with at least the figures fitted to you, or the standard ones until then.</p>
      <h3>Food, per adult a day</h3><div class="grid2">
        ${N('s-ksurv', 'At Bare minimum, kcal', s.kcalSurvival, 1)}${N('s-kstd', 'At Normal or Comfortable, kcal', s.kcalStandard, 1)}${N('s-kact', 'On the move, kcal', s.kcalActive, 1)}${N('s-prot', 'Protein, g', s.proteinPerDay, 1)}</div>
      <h3>Water to drink, litres per person a day</h3><div class="grid2">
        ${N('s-drink', 'Normally', s.drinkL ?? 3)}${N('s-drinkhot', 'Power off', s.drinkHotL ?? 4)}${N('s-drinkmove', 'On the move', s.drinkMoveL)}</div>
      <h3>Water to wash and cook, litres per person a day</h3><div class="grid3">
        ${N('s-wbare', 'Bare minimum', s.washBareL ?? 2)}${N('s-wbasic', 'Normal', s.washBasicL ?? 5)}${N('s-wcomf', 'Comfortable', s.washComfortL ?? 12)}</div>
      <h3>Other water figures</h3><div class="grid2">
        ${N('s-petw', 'Water per pet, L a day', s.petWaterEach)}${N('s-reserve', 'Sealed water held back, days', s.reserveDays ?? 1)}
        ${N('s-walert', 'In Live mode, warn when drinking water is under, days', s.waterAlertDays ?? 2)}
        <label class="f">Most drinking water your home can hold, L<input id="s-store" type="number" inputmode="decimal" step="1" min="0" value="${esc(val(s.storeL))}" placeholder="${esc(storeLimit())}"><small class="fig">${C.num(s.storeL) === null ? `Blank means 3 days and the reserve: ${n0(storeLimit())} L.` : 'Yours. Clear it to go back to 3 days and the reserve.'} The app never asks you to store more than this.</small></label></div>
      <h3>Fuel and power, a day</h3><div class="grid2">
        ${N('s-flame', 'Cooking flame, min a day', C.flameOwn(s), 1)}${N('s-phones', 'Phones to keep charged', s.phones ?? Math.round(C.peopleOf(s).adults), 1)}
        ${N('s-phonewh', 'Each phone, Wh (half of it at Bare minimum)', s.phoneWh ?? 18)}${N('s-otherwh', 'Light and other small things, Wh', s.otherWh ?? 10)}
        ${N('s-boil', 'Flame to boil a litre of water, min', s.boilMinPerL ?? 4)}</div>
      <h3>What counts</h3><div class="grid2">
        ${N('s-oil', 'Oil, at most % of kcal', Math.round(s.oilCap * 100), 1)}${N('s-sweet', 'Sweeteners, at most % (0 = no cap)', Math.round(s.sweetCap * 100), 1)}
        ${N('s-eat', 'Use first under, days', s.eatFirstDays, 1)}${N('s-soon', 'Soon under, days', s.soonDays, 1)}
        ${N('s-noshop', 'Days with no shopping at the start of any event', s.noResupplyDays ?? 3, 1)}${N('s-gasmax', 'Most gas the app asks you to keep indoors, g', gasAuto() ? null : s.gasMaxG, 50)}</div>
      <h3>Grab bags: what to suggest for them</h3><div class="grid2">
        ${N('s-bagg', 'One pack, g', s.bagMaxG ?? 500, 1)}${N('s-bagl', 'One water bottle, L', s.bagMaxL ?? 1.5)}
        ${N('s-bagk', 'Food must give at least, kcal per 100 g', s.bagMinKcal100 ?? 300, 1)}</div>
      <label class="c"><input id="s-protlim" type="checkbox"${s.proteinLimits !== false ? ' checked' : ''}><span>Protein can limit the days of food</span></label>
      <label class="c"><input id="s-expired" type="checkbox"${s.countExpired ? ' checked' : ''}><span>Count stock that is past its best-before date</span></label>
      <label class="c"><input id="s-bagres" type="checkbox"${s.bagReserve === true ? ' checked' : ''}><span>Keep what is in the grab bags as a reserve for leaving: its water, food, fuel and power are not counted at home</span></label>${save}`) +
    fold('lists', 'Locations and categories', `${s.locations.length} / ${s.foodCategories.length}`, `<div class="grid2"><label class="f">Locations, one per line<textarea id="s-locs" rows="6">${esc(s.locations.join('\n'))}</textarea></label>
      <label class="f">Food categories, one per line<textarea id="s-fcats" rows="6">${esc(s.foodCategories.join('\n'))}</textarea></label></div>
      <p class="note">Oil is the category named "${esc(s.oilCategory)}" and sweeteners the one named "${esc(s.sweetCategory)}".</p>${save}`) + '</form>' +

    (() => { const mode = keyMode(), keep = KS.keepOf(mode), has = !!S.apiKey;
      return fold('key', 'Claude: labels and advice', mode === 'none' ? '<span class="d-eatfirst">No key</span>' : `<span class="${mode === 'plain' || mode === 'locked' ? 'd-eatfirst' : ''}">${esc(KS.say(mode, has ? S.apiKey.slice(-4) : ''))}</span>`, `
      <p class="note">With your own Anthropic API key, Claude reads the pack from your photos and fills in the form for you to check. The same key runs Placement and Review, in Overwatch. Photos go to Anthropic only when you tap Read label, and your list of items (never photos) only when you tap Ask Claude. Use a key made for this app, with a spend limit.</p>
      ${mode === 'plain' ? `<div class="keywarn" role="note"><b>Saved unencrypted on this phone</b><span>This key was saved by an older version of the app. It still works. Lock it with a passphrase, or forget it.</span><div class="actions start"><button class="btn small" type="button" data-act="key-protect">Protect with a passphrase</button><button class="btn small danger" type="button" data-act="key-remove">Forget it</button></div></div>` : ''}
      ${mode === 'locked' ? `<div class="keywarn lock" role="group" aria-label="Unlock the key"><b>The key is locked</b><span>Type your passphrase to use it until the app is closed.</span><label class="f">Passphrase<input id="k-open" type="password" autocomplete="off"></label><div class="actions start"><button class="btn small primary" type="button" data-act="key-unlock">Unlock</button><button class="btn small danger" type="button" data-act="key-remove">Forget it</button></div></div>` : ''}
      <label class="f">API key<input id="k-key" class="secret" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${has ? 'In use. Paste a new one to replace it' : mode === 'locked' ? 'Or paste a new one' : 'sk-ant-…'}"></label>
      <label class="f">Keep the key<select id="k-keep">${KS.KEEPS.map(k => opt(k[0], k[1], keep)).join('')}</select><small id="k-keep-why">${esc((KS.KEEPS.find(k => k[0] === keep) || KS.KEEPS[0])[2])}</small></label>
      <label class="f" id="k-pass-f"${keep === 'pass' ? '' : ' hidden'}>Passphrase, ${KS.PASS_MIN} characters or more<input id="k-pass" type="password" autocomplete="new-password" placeholder="${mode === 'open' ? 'Blank keeps the lock as it is' : ''}"><small>It is never stored, and it cannot be recovered: if you forget it, paste the key again.</small></label>
      <label class="c" id="k-plain-f"${keep === 'plain' ? '' : ' hidden'}><input id="k-plain-ok" type="checkbox"${mode === 'plain' ? ' checked' : ''}><span>I understand the key will be stored unencrypted on this phone</span></label>
      <label class="f">Model<select id="k-model">${MODELS.map(m => opt(m.id, m.label, s.apiModel)).join('')}</select></label>
      <label class="f">Dates on packs are usually written<select id="k-dates">${opt('', `From this phone${(DATE_ORDERS.find(o => o[0] === phoneDates()) || [])[1] ? ': ' + DATE_ORDERS.find(o => o[0] === phoneDates())[1].toLowerCase() : ''}`, s.packDates || '')}${DATE_ORDERS.map(o => opt(o[0], o[1], s.packDates || '')).join('')}</select></label>
      <p class="note">Used only when a pack does not make the order clear, as with 05/06/27.</p>
      <div class="actions">${has ? `${mode === 'plain' ? '' : '<button class="btn danger" type="button" data-act="key-remove">Remove key</button>'}<button class="btn" type="button" data-act="key-test">Test</button>` : ''}<button class="btn primary" type="submit">Save</button></div>`, 'form', ' id="key-form"'); })() +

    fold('situation', 'Your household and situation', (() => { const p = SIT.progress((s.situation || {}).answers, (s.situation || {}).other); return `${esc(hh)} · ${p.done} of ${p.total}`; })(), `
      <div class="actions start"><button class="btn small" data-act="journey" data-v="who">Change who is in the household</button></div>
      <p class="note">The first run covers the home, the taps, cooking, the fridge, light and phone power. Each level past it has a short chapter of its own. The longer list holds the questions whose chapter is not built yet: they move into it as each level is. Each question lives in one place only. The answers flag gaps your supplies cannot show, and Ask Claude uses them. No addresses.</p>
      <div class="actions start"><button class="btn primary small" data-act="journey"${journeyState().finished ? ' data-v="done"' : ''}>${journeyState().finished ? 'Your first-run answers' : journeyState().done ? 'Continue setting up' : 'Set up your household'}</button>
        ${Object.values(JN.CHAPTERS).map(c => `<button class="btn small" data-act="chapter" data-v="${c.n}">Chapter: ${esc(c.title)}</button>`).join('')}
        <button class="btn small" data-act="situation">More about your situation</button>
        ${SIT.flags(houseAnswers()).length ? `<button class="btn small" data-act="situation" data-v="end">See what it flags (${SIT.flags(houseAnswers()).length})</button>` : ''}</div>`) +

    fold('monitor', 'Command centre', (() => { const m = monitorNow(); return `${m.t.n} watched`; })(), `
      <p class="note">The dial on Home has a light for each system you watch: your stores, what the forecast shows, and your links. Choose which ones.</p>
      <div class="actions start"><button class="btn primary small" type="button" data-act="monitor" data-v="edit">Choose what Home watches</button></div>`) +
    fold('sync', 'Sync between devices', S.sync.code ? 'On' : 'Off', S.sync.code ? `
      <p class="note" id="sync-state">${esc(syncText())}</p>
      <div class="actions start"><button class="btn primary small" data-act="sync-now">Sync now</button><button class="btn small" data-act="sync-code">${S.sync.show ? 'Hide the code' : 'Show the code'}</button></div>
      ${S.sync.show ? `<label class="f">Enter this on each of your other devices. Anyone who has it can read and change your data, so keep a written copy with your documents and share it carefully.<textarea id="y-show" rows="4" readonly>${esc(S.sync.code)}</textarea></label>
        <div class="actions start"><button class="btn small" data-act="sync-copy">Copy the code</button></div>` : ''}
      <div class="actions start"><button class="btn small" data-act="sync-stop">Stop on this device</button><button class="btn danger small" data-act="sync-rotate">Change the code</button></div>
      <p class="note">Changes are encrypted on this device before they are sent. The relay stores them but cannot read them. Photos stay on the device that took them; the small thumbnail is shared.</p>` : `
      <p class="note">Keeps your devices in step through a relay that only holds encrypted data. Each device still works with no connection and catches up later.</p>
      <label class="f">Code from a device that already syncs<textarea id="y-code" rows="3" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="PREP1.…"></textarea></label>
      <div class="actions start"><button class="btn primary small" data-act="sync-join">Join with this code</button></div>
      <h3>Or start here, if this is the first device</h3>
      <label class="f">Relay address<input id="y-url" type="url" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="https://prep-relay.your-name.workers.dev" value="${esc(RELAY_URL)}"></label>
      <label class="f">Relay password, if the relay has one<input id="y-key" class="secret" type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false"><small class="fig">Only needed to start a new household. Joining with a code does not need it.</small></label>
      <div class="actions start"><button class="btn small" data-act="sync-start">Start syncing from this device</button></div>`) +

    fold('sources', 'Where the figures come from', `${SOURCES.filter(x => x.url).length} sourced, ${SOURCES.filter(x => !x.url).length} own rules`, `<ul class="sources">${SOURCES.map(x =>
      `<li><b>${esc(x.what)}</b><span>${esc(x.why)}</span>${x.url ? `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.from)}</a>` : `<i>${esc(x.from)}</i>`}</li>`).join('')}</ul>`) +

    `<div class="card"><div class="aboutrow"><p class="note">Prep ${APP_VERSION} · works offline once installed</p>
      <div class="actions">${S.installEvt ? '<button class="btn primary small" data-act="install">Install</button>' : ''}${isInstalled() ? '' : '<button class="btn small" data-act="keep">Keep your data</button>'}<button class="btn small" data-act="update">Check for update</button>${FB.usable(FEEDBACK_URL) ? '<button class="btn small" data-act="feedback">Send feedback</button>' : ''}</div></div></div>`;
}

// State is a tab in both modes: in Prep it is what the app knows about the household, in Live it is what is working now.
const VIEWS = { ready: viewReady, scenarios: viewScenarios, supplies: viewSupplies, gear: viewGear, operator: viewOperator, water: viewWater, food: () => viewDays('food'), power: () => viewDays('power'), comms: viewComms, loads: viewLoads, shelter: viewShelter, leaving: viewLeaving, pets: viewPets, health: () => viewCare('health'), hygiene: () => viewCare('hygiene'), todo: viewTodo, log: viewLog, more: viewMore, now: viewNow, state: () => (isLive() ? viewState() : viewYou()) };
const NAV_ICON = {
  ready: '<path d="M12 3 5 6v6c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6z"/><path d="m9 12 2 2 4-4"/>',
  supplies: '<path d="M3.5 8 12 3.5 20.5 8v8L12 20.5 3.5 16z"/><path d="M3.5 8 12 12.5 20.5 8M12 12.5v8"/>',
  todo: '<path d="m4 6.500 1.500 1.500L8 5.500M4 12.500l1.500 1.500L8 11.500M4 18.500l1.500 1.500L8 17.500M11.500 7H20M11.500 13H20M11.500 19H20"/>',
  log: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  gear: '<rect x="3.500" y="8" width="17" height="11.500" rx="2"/><path d="M9 8V5.500h6V8M3.500 13h17M10.500 13v2h3v-2"/>',
  more: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  now: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
  state: '<path d="M5 6h8M17 6h2M5 12h2M11 12h8M5 18h10M19 18h0"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
};
NAV_ICON.pillars = '<path d="M3 9.500 12 4l9 5.500z"/><path d="M5.500 9.500V18M10 9.500V18M14 9.500V18M18.500 9.500V18M4 18h16M3 20.500h18"/>';
// The tabs of each mode: five at most, which is what a phone's bar holds. Live mode has no Ready or To do: its home is Now.
// In Prep, settings and the log are opened from State, and their tab is State's. The centre of the bar is not a page: it opens the
// pillars, the map of what a household prepares, and the pages reached from it (an operator, all the gear) light it.
const TABS = { prep: [['ready', 'Home'], ['supplies', 'Supplies'], ['pillars', 'Pillars'], ['todo', 'To do'], ['state', 'State']], live: [['now', 'Now'], ['state', 'State'], ['supplies', 'Supplies'], ['gear', 'Gear'], ['log', 'Log']] };
// Settings and the log are opened from State, and the scenarios from Home: each lights its parent's tab.
const tabOf = (view, mode) => (TABS[mode].some(t => t[0] === view) ? view : view === 'log' || view === 'more' ? 'state' : view === 'scenarios' ? 'ready' : view === 'gear' || view === 'operator' || view === 'loads' || TP_NAME[view] ? 'pillars' : view);
const navLink = ([k, label]) => (k === 'pillars'
  ? `<button class="nav-pil" type="button" data-act="pillars" aria-haspopup="true" aria-expanded="false" aria-controls="pil" aria-label="Pillars: water, food, power, the operator and the rest">${svg(NAV_ICON.pillars)}<span>${label}</span></button>`
  : `<a href="#${k}">${svg(NAV_ICON[k])}<span>${label}</span></a>`);
const PREP_ONLY = ['ready', 'todo', 'scenarios'], LIVE_ONLY = ['now'];

/** What a page shows when it cannot be drawn: that the data is safe, the two ways out, and the error itself for whoever fixes it. */
function crashCard(e, where) {
  console.error(e);
  return `<div class="card crash" role="alert"><h2>${where === 'start' ? 'Prep could not start' : 'This page could not be drawn'}</h2><p class="note">Your data is still on this phone. Nothing was deleted.${where === 'start' ? '' : ' The other tabs still work.'}</p>
    <div class="actions start"><button class="btn primary" type="button" data-act="force-update">Get the latest version</button><button class="btn" type="button" data-act="reload">Reload</button></div>
    <p class="crash-why">Version ${APP_VERSION} · ${esc(where)} · ${esc(String((e && e.message) || e || 'An error with no message'))}</p></div>`;
}
/** A tap or a background step that failed: said once, with the error, instead of nothing happening. */
let oopsAt = 0;
function oops(e) {
  const msg = String((e && e.message) || e || '');
  // Not failures of the app: a layout notice, a sensor or a sound the phone refused, a request that was dropped or had no network.
  if (/ResizeObserver|^Script error|failed to fetch|load failed|networkerror/i.test(msg) || /^(AbortError|NotAllowedError|NotSupportedError|SecurityError)$/.test((e && e.name) || '')) { console.warn(e); return; }
  console.error(e);
  if (Date.now() - oopsAt < 8000) return;
  oopsAt = Date.now(); toast(`That did not work. Your data is safe. (${msg.slice(0, 120) || 'no message'} · ${APP_VERSION})`);
}
window.addEventListener('error', e => { if (e.error || e.message) oops(e.error || e.message); });
window.addEventListener('unhandledrejection', e => oops(e.reason));

function render() {
  // A view that belongs to the other mode gives way to this mode's home, for example when another device starts or ends Live mode.
  const mode = isLive() ? 'live' : 'prep';
  if ((mode === 'live' ? PREP_ONLY : LIVE_ONLY).includes(S.view)) S.view = mode === 'live' ? 'now' : 'ready';
  document.body.classList.toggle('live', mode === 'live'); applySkin();
  const nav = $('#nav');
  if (nav.dataset.mode !== mode) { nav.dataset.mode = mode; closePillars(); nav.innerHTML = TABS[mode].map(navLink).join(''); }
  const a = document.activeElement, id = a && main.contains(a) ? a.id : '';
  let pos = null;
  try { pos = a.selectionStart; } catch (e) { /* not a text field */ }
  let page;
  try { page = S.error ? `<div class="card"><h2>Something went wrong</h2><p class="note">${esc(S.error)}</p></div>` : VIEWS[S.view](); } catch (e) { page = crashCard(e, S.view); }
  main.innerHTML = '<div class="wrap">' + page + '</div>';
  if (S.view === 'ready' && PAY.card) payGlow();
  payTick();      // whatever was just saved, by whichever sheet: what it bought is read once the screen is at rest
  document.querySelectorAll('#nav a').forEach(l => {
    if (l.getAttribute('href') === '#' + tabOf(S.view, mode)) l.setAttribute('aria-current', 'page'); else l.removeAttribute('aria-current');
  });
  const pb = nav.querySelector('.nav-pil');
  if (pb) { if (tabOf(S.view, mode) === 'pillars') pb.setAttribute('aria-current', 'page'); else pb.removeAttribute('aria-current'); }
  const dueSoon = live().filter(it => { const di = dueInfo(it); return di.days !== null && di.days < (di.kind === 'check' ? CHECK_DAYS + 1 : 30) && ((C.num(it.qty) || 0) > 0 || it.area === 'kit'); }).length;
  const dn = document.querySelector('#nav a[href="#todo"]');
  if (dn) { if (dueSoon) dn.dataset.badge = dueSoon > 99 ? '99+' : String(dueSoon); else delete dn.dataset.badge; }
  // The State tab carries what is left to answer in the interviews, now that they are no longer on Home.
  const sn = mode === 'prep' ? document.querySelector('#nav a[href="#state"]') : null, ivn = sn ? interviewsLeft().n : 0;
  if (sn) { if (ivn) sn.dataset.badge = String(ivn); else delete sn.dataset.badge; }
  if (id) {
    const e = document.getElementById(id);
    if (e) { e.focus(); if (pos !== null) try { e.setSelectionRange(pos, pos); } catch (x) { /* ignore */ } }
  }
}

function renderBanner() {
  const b = $('#banner');
  let h = '';
  if (isLive()) h += `<div class="liveband"><a href="#now" aria-label="Live mode: ${esc(S.live.name)}, day ${LV.dayNumber(S.live, today())}. Open Now."><b>LIVE</b><span>${esc(S.live.name)} · day ${LV.dayNumber(S.live, today())}</span></a><button class="lb-end" type="button" data-act="live-end" aria-label="End Live mode. It asks before it ends.">End</button></div>`;
  if (S.updateReady) h += '<div class="banner info"><span>A new version is ready.</span><button class="btn small" data-act="apply-update">Update now</button></div>';
  else if (UP.force) h += `<div class="banner info"><span>Version ${esc(UP.server)} is out. This copy is ${APP_VERSION}.</span><button class="btn small" data-act="force-update">Get it</button></div>`;
  const days = S.lastBackupAt ? C.daysLeft(today(), S.lastBackupAt.slice(0, 10)) : null;
  if (!isLive() && S.view === 'ready' && keepDue()) { const k = keepNeeds();      // on Home only, until the app is installed and a backup is saved
    h += `<button class="backupnote keepnote" type="button" data-act="keep" aria-label="Keep your data: ${k.install && k.backup ? 'two steps' : 'one step'} left. Open them.">Keep your data · ${k.install && k.backup ? '2 steps' : k.install ? 'add to Home Screen' : 'save a backup'} ›</button>`;
  } else if (!isLive() && S.view === 'ready' && live().length >= 5 && (days === null || days > 30)) {      // on Home only: one place to be told
    h += `<a class="backupnote" href="#more">${days === null ? 'No backup yet' : `Last backup ${days} days ago`} · back up</a>`;
  }
  const gone = orphans();
  if (!isLive() && gone.length && !S.settings.orphansHidden) h += `<div class="banner info"><span>${gone.length === 1 ? '1 item is in an area' : `${gone.length} items are in areas`} the app no longer uses.</span><button class="btn small" data-act="orphans">Review</button></div>`;
  b.innerHTML = h;
}

function route() {
  const h = (location.hash || '').slice(1);
  closePillars();
  S.intro = true;
  S.view = VIEWS[h] && !(h === 'pets' && !petsN()) ? h : h === 'due' ? 'todo' : isLive() ? 'now' : 'ready';      // #due is the old name of the To do tab; Pets is a page only where there are animals
  payOverHide(); dlgBack = null;
  if (S.view !== 'supplies') S.f.from = '';      // the way back to a pillar is shown only on the list it opened
  if (S.view !== 'gear') { S.f.gcap = ''; S.f.gfrom = ''; }      // a tile's filter on All gear, and the way back to a pillar, last as long as the page is open
  if (S.view !== 'ready') PAY.card = null;      // what the last action bought is shown on Home, until it is left
  if (S.view !== 'loads') LOADS.off.clear();      // a load switched off is a what-if for one visit
  render(); renderBanner();
  main.scrollTop = 0;
}

function refresh() { const a = settleJourney(), b = settleLadder(), c = settleLoads(), d = settlePlaces(); if (a || b || c || d) guard(saveSettings); render(); renderBanner(); payTick(); }

// ---------- the payoff ----------
// Every useful thing a household does ends by showing what it bought (payoff.js). The app does not follow actions one by one: it
// keeps a reading of its whole state from when the screen was last at rest, and after anything is saved it reads the state again
// and shows what moved for the better. A small moment is one line, where the person is. A big one goes to Home, the bird's-eye view,
// with what changed lit, a sound and a buzz. Never in Live mode: there it is a line and nothing more. It waits for every sheet to be
// closed, so a job done in several steps is shown once, whole. Under a test driver it stays off unless the test asks for it.
const PAY = { base: null, dirty: false, t: 0, card: null, ctx: null };
const payOn = () => { try { return !navigator.webdriver || sessionStorage.getItem('prep.pay') === '1'; } catch (e) { return true; } };
const payRest = () => !S.error && !SYNC.busy && !dlg.open && !document.querySelector('dialog[open]');
/** The app's own figures, read whole: what payoff.js compares. */
function paySnap() {
  const R = rankNow(), stops = stopDays(), lo = loadoutNow(), kit = lo.kits[S.me ?? -1] || lo.kits[lo.least] || { coverage: { filled: 0, of: 0 }, grade: { set: 0 } }, items = live(), gb = GEAR.board(items);
  return { rank: { n: R.cur.n, name: R.cur.name }, pct: R.pct, next: R.v.next ? R.v.next.name : '', days: Object.fromEntries(stops.map(x => [x.id, x.days])),
    ways: Object.fromEntries((waysNow().jobs || []).map(j => [j.id, { n: j.n, to: (WAYS.JOBS.find(J => J.id === j.id) || { to: '' }).to }])),
    things: Object.fromEntries(thingsNow().map(T => [T.id, { level: T.level, name: T.name }])), slots: { have: kit.coverage.filled, of: kit.coverage.of }, set: { n: kit.grade.set, name: LO.setName(kit.grade.set) || '' },
    worn: items.filter(isWorn).length, safeL: C.totals(items, today()).treat, caps: { have: gb.groups.filter(g => g.cap !== 'other').length, of: GEAR.CAPS.length }, pieces: gb.all, items: items.length,
    confirm: items.filter(it => askOf(it).length).length, drafts: items.filter(it => C.missing(it).length).length,
    ...((hd, c) => Object.fromEntries(H.PILLARS.map(id => { const d = careNumber(id, hd).days, w = H.read(c, S.settings.healthSaid || {}, id);
      return [id, { days: Number.isFinite(d) ? d : null, parts: Object.fromEntries(w.parts.filter(p => p.applies).map(p => [p.id, partStand(p)])) }]; })))(healthDays(), healthCtx()),
    water: (w => ({ parts: Object.fromEntries(w.parts.map(p => [p.id, partStand(p)])) }))(waterLadder()),
    three: (c => Object.fromEntries(tpIds().map(id => { const M = H.PILLARS.includes(id) ? threeCare(id, c, H.read(c, S.settings.healthSaid || {}, id)) : threeNow(id);
      return [id, { rank: M.rank, name: T3.rankName(M.rank), pct: M.ess.pct, xm: M.xm.have, grail: M.grail.have, label: TP_NAME[id] }]; })))(healthCtx()) };
}
function payTick() { if (!payOn()) return; clearTimeout(PAY.t); PAY.t = setTimeout(payRun, 450); }
function payRun() {
  if (!payRest()) { PAY.t = setTimeout(payRun, 500); return; }
  let now;
  try { now = paySnap(); } catch (e) { return; }
  const was = PAY.base, dirty = PAY.dirty;
  PAY.base = now; PAY.dirty = false;
  if (!dirty || !was) return;
  const ch = PO.diff(was, now), sz = PO.size(ch, was, now);
  if (sz === 'big' && !isLive()) payBig(ch);
  else if (PO.quiet(ch)) payLine({ head: ch[0].head, fig: `No days or rank moved yet${now.next ? ` · next: ${now.next}` : ''}` }, null);
  else if (sz === 'big' || sz === 'line') payLine(PO.line(ch), ch);
  else if (sz === 'none') payLine({ head: PO.nothing(now), fig: '' }, null);
}
/** A small moment: one line above the bar, where the person is. A tap opens Home with what changed lit. */
function payLine(l, ch) {
  let el = $('#payoff');
  if (!el) { el = document.createElement('button'); el.id = 'payoff'; el.type = 'button'; el.setAttribute('aria-live', 'polite'); document.body.appendChild(el);
    el.onclick = () => { const c = el._ch; payHide(); if (c && !isLive()) { PAY.card = c; if (S.view === 'ready') { render(); main.scrollTop = 0; } else location.hash = '#ready'; } }; }
  el._ch = ch && ch.length ? ch : null;
  el.className = el._ch ? 'up' : 'flat';
  el.innerHTML = `${el._ch ? '<i aria-hidden="true">▲</i>' : ''}<span><b>${esc(l.head)}</b>${l.fig ? `<small>${esc(l.fig)}</small>` : ''}</span>`;
  el.hidden = false;
  clearTimeout(payLine.t); payLine.t = setTimeout(payHide, 6500);
}
function payHide() { const el = $('#payoff'); if (el) { el.hidden = true; el._ch = null; } }
/** A big moment: Home, with what changed on a card and lit on the dial's own figures, a sound and a buzz. */
function payBig(ch) {
  PAY.card = ch; payHide();
  try { if (navigator.vibrate) navigator.vibrate([30, 50, 70]); } catch (e) { /* no buzz on this device */ }
  payChime();
  if (S.view === 'ready') { render(); main.scrollTop = 0; } else payOver();
}
/** The card over the page the person is on: what that bought, Done, and a way to Home where the figures are lit. Nobody is moved. */
function payOver() {
  let el = $('#paybig');
  if (!el) { el = document.createElement('div'); el.id = 'paybig'; document.body.appendChild(el); }
  el.innerHTML = payCard(true);
  el.hidden = !el.innerHTML;
}
function payOverHide() { const el = $('#paybig'); if (el) { el.hidden = true; el.innerHTML = ''; } }
/** Two rising notes. The sound is made here, so there is no file to fetch, and only once a tap has let the page make sound. */
function payChime() {
  const c = PAY.ctx;
  if (!c || c.state !== 'running') return;
  try { [[523.25, 0], [783.99, 0.13]].forEach(([f, at]) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at;
    o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.34); }); } catch (e) { /* no sound */ }
}
document.addEventListener('pointerdown', () => { if (!payOn() || isLive()) return; try { PAY.ctx = PAY.ctx || new (window.AudioContext || window.webkitAudioContext)(); if (PAY.ctx.state === 'suspended') PAY.ctx.resume(); } catch (e) { /* no sound */ } }, { passive: true });
/** The card on Home: what the last thing done bought, the weightiest first. */
function payCard(over) {
  const ch = PAY.card;
  if (!ch || !ch.length) return '';
  const top = ch.slice(0, over ? 3 : 4), more = ch.length - top.length;
  return `<section class="payc${over ? ' over' : ''}" role="status" aria-label="What that bought you: ${esc(top.map(c => `${c.head}, ${c.fig}`).join('. '))}${more ? `. And ${more} more.` : '.'}">
    <div class="payc-h"><span class="mono">What that bought you</span><span class="payc-b">${over ? '<button class="btn small" type="button" data-act="pay-home">Go to Home</button>' : ''}<button class="btn small" type="button" data-act="pay-done">Done</button></span></div>
    <ul>${top.map(c => `<li><i aria-hidden="true">▲</i><b>${esc(c.head)}</b><span>${esc(c.fig)}</span></li>`).join('')}</ul>${more ? `<p class="note">And ${more} more.</p>` : ''}${payFill()}</section>`;
}
/** On the card, the next thing the gear just logged is good for: pieces at home that fit an empty slot of a loadout. */
function payFill() {
  const order = [...new Set([S.me, ...Array.from({ length: adultsN() }, (_, k) => k)].filter(k => Number.isInteger(k) && k >= 0 && k < adultsN()))];
  for (const i of order) { const k = loFill(i).length;
    if (k) return `<button class="payc-go" type="button" data-act="lo-fill" data-v="${i}">${plural(k, 'piece')} at home ${k === 1 ? 'fits' : 'fit'} ${adultsN() === 1 || S.me === i ? 'your' : esc(opName(i)) + '’s'} loadout<i aria-hidden="true">›</i></button>`; }
  return '';
}
/** Lights the figures on Home that the card is about. */
function payGlow() {
  const keys = new Set((PAY.card || []).map(c => c.key).filter(Boolean));
  for (const k of keys) { const el = k === 'rank' ? $('.lvl', main) : $(`.reads .read[data-v="${k}"]`, main); if (el) el.classList.add('pay-glow'); }
}

// ---------- dialogs ----------
let dlgCleanup = null;
function openDlg(build) {
  if (dlgCleanup) { dlgCleanup(); dlgCleanup = null; }
  dlg.onclick = dlg.onchange = dlg.oninput = dlg.onsubmit = null;
  build();
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
// The close event arrives after the fact, so a dialog that was reopened straight away must be left alone.
dlg.addEventListener('close', () => {
  if (dlg.open) return;
  if (dlgCleanup) { dlgCleanup(); dlgCleanup = null; }
  dlg.innerHTML = '';
  // The sheet this one was opened from comes back, drawn afresh: what was just added is seen where it counts.
  const b = dlgBack; dlgBack = null;
  if (b && b.hash === location.hash) b.fn();
});
/**
 * Leaves a sheet for what a tap in it opens. If that is another sheet, closing it (saved or not) comes back to this one. If it
 * leads to another page, or opens nothing, there is nothing to come back from.
 */
let dlgBack = null;
function hop(open, back) {
  dlg.close(); dlgBack = null;
  const r = open(), at = location.hash;
  if (dlg.open) dlgBack = { fn: back, hash: at };
  else if (r && typeof r.then === 'function') r.then(() => { if (!dlg.open && location.hash === at && !document.querySelector('dialog[open]')) back(); }, () => {});
}

// Items left in areas that were removed from the app: delete them, or keep them out of sight.
function openOrphans() {
  const list = orphans();
  openDlg(() => {
    dlg.innerHTML = `<div class="dlg"><div class="dlg-head"><h2>Items in removed areas</h2><button class="btn small" data-x="close">Close</button></div>
      <p class="note">The app now covers water, food, power and fuel, and pets. These items were logged under medical, hygiene or kit, which are switched off for now.</p>
      <ul class="plain">${list.map(it => `<li><span>${esc(it.name)} <small>${esc(areaOf(it.area).id === it.area ? areaOf(it.area).name : it.area)}</small></span><b>${esc(n1(C.num(it.qty) || 0))}</b></li>`).join('')}</ul>
      <p class="note">Deleting removes them from every synced device and cannot be undone. Hiding keeps them in your data in case those areas come back.</p>
      <div class="actions"><button class="btn" data-x="hide">Keep them hidden</button><button class="btn danger" data-x="del">Delete ${plural(list.length, 'item')}</button></div></div>`;
    dlg.onclick = async e => {
      const b = e.target.closest('[data-x]');
      if (!b) return;
      if (b.dataset.x === 'close') return dlg.close();
      b.disabled = true;
      const ok = await guard(async () => {
        if (b.dataset.x === 'del') {
          for (const it of list) {
            for (const p of await DB.byIndex('photos', 'itemId', it.id)) await DB.del('photos', p.id);
            await commit({ ...it, deleted: true, qty: 0, thumb: '' }, 'DELETE', -(C.num(it.qty) || 0));
          }
        } else { S.settings.orphansHidden = true; await saveSettings(); }
      });
      if (ok) { dlg.close(); refresh(); toast(b.dataset.x === 'del' ? `Deleted ${plural(list.length, 'item')}.` : 'Hidden.'); }
    };
  });
}

// Removing a location that still holds items: pick where each lot goes. Resolves to { old: new } or null if cancelled.
function askRehome(gone, keep) {
  return new Promise(resolve => {
    let done = false;
    openDlg(() => {
      dlgCleanup = () => { if (!done) resolve(null); };
      dlg.innerHTML = `<div class="dlg"><div class="dlg-head"><h2>Move the items first</h2><button class="btn small" data-x="close">Cancel</button></div>
        <p class="note">You are removing a location that still has items in it. Choose where they are kept now.</p>
        ${gone.map((g, i) => { const list = live().filter(it => it.location === g); return `<fieldset><legend>${esc(g)}: ${plural(list.length, 'item')}</legend>
          <ul class="plain">${list.slice(0, 30).map(it => `<li><span>${esc(it.name)}</span><b>${esc(n1(C.num(it.qty) || 0))}</b></li>`).join('')}${list.length > 30 ? `<li><span>and ${list.length - 30} more</span></li>` : ''}</ul>
          <label class="f">Move ${list.length === 1 ? 'it' : 'them'} to<select id="rh-${i}">${keep.map(k => opt(k, k, keep[0])).join('')}</select></label></fieldset>`; }).join('')}
        <div class="actions"><button class="btn primary" data-x="ok">Move and remove</button></div></div>`;
      dlg.onclick = e => {
        const b = e.target.closest('[data-x]');
        if (!b) return;
        if (b.dataset.x === 'ok') { done = true; const map = {}; gone.forEach((g, i) => { map[g] = $('#rh-' + i, dlg).value; }); dlg.close(); resolve(map); }
        else dlg.close();
      };
    });
  });
}

// ---------- use / restock ----------
function openUse(id) {
  const it = S.items.find(x => x.id === id);
  if (!it) return;
  let n = 1;
  const same = o => o.id !== it.id && !o.deleted && o.area === it.area && (C.num(o.qty) || 0) > 0 &&
    String(o.name).toLowerCase() === String(it.name).toLowerCase() && (o.brand || '') === (it.brand || '');
  const earlier = S.items.filter(o => same(o) && o.bestBefore && (!it.bestBefore || o.bestBefore < it.bestBefore))
    .sort((a, b) => a.bestBefore.localeCompare(b.bestBefore))[0];
  const draw = () => {
    const have = C.num(it.qty) || 0;
    dlg.innerHTML = `<div class="dlg"><div class="dlg-head"><h2>${esc(it.name)}</h2><button class="btn small" data-x="close">Close</button></div>
      <p class="note">${esc([it.location, it.bestBefore ? fdate(it.bestBefore) : '', n1(have) + ' in stock'].filter(Boolean).join(' · '))}</p>
      ${earlier ? `<div class="banner warn"><span>An earlier batch runs out of date on ${esc(fdate(earlier.bestBefore))} (${esc(earlier.location || '')}, ${esc(n1(earlier.qty))} in stock). Use that one first.</span><button class="btn small" data-x="switch">Switch to it</button></div>` : ''}
      <div class="stepper"><button class="btn" data-x="minus" aria-label="One fewer">−</button>
        <input id="u-n" type="number" inputmode="decimal" step="any" min="0" value="${esc(n)}" aria-label="How many"><button class="btn" data-x="plus" aria-label="One more">+</button></div>
      <div class="actions"><button class="btn" data-x="restock">Restock</button><button class="btn primary" data-x="use"${have <= 0 ? ' disabled' : ''}>Use</button></div>
      ${C.num(it.checkEveryMonths) ? `<div class="actions"><button class="btn" data-x="checked">Mark as checked today</button></div>` : ''}
      <p class="note">Half a pack is 0.5. Restock keeps this date; for a new date, open the item and tap New batch.</p></div>`;
  };
  openDlg(() => {
    draw();
    dlg.oninput = e => { if (e.target.id === 'u-n') n = C.num(e.target.value) ?? 0; };
    dlg.onclick = async e => {
      const b = e.target.closest('[data-x]');
      if (!b) return;
      const x = b.dataset.x;
      if (x === 'close') return dlg.close();
      if (x === 'minus') { n = Math.max(0, round3(n - 1)); return draw(); }
      if (x === 'plus') { n = round3(n + 1); return draw(); }
      if (x === 'switch') { dlg.close(); return openUse(earlier.id); }
      if (x === 'checked') { dlg.close(); return markChecked(it.id); }
      if (!(n > 0)) { toast('Enter how many.'); return; }
      const have = C.num(it.qty) || 0;
      const delta = x === 'use' ? -Math.min(n, have) : n;
      b.disabled = true;
      const ok = await guard(async () => {
        await commit({ ...it, qty: round3(have + delta) }, x === 'use' ? 'USE' : 'RESTOCK', delta);
      });
      if (!ok) { b.disabled = false; return; }
      dlg.close(); refresh();
      const left = round3(have + delta);
      toast(`${x === 'use' ? 'Used' : 'Added'} ${n1(Math.abs(delta))}. ${n1(left)} left${left === 0 ? ', item kept at 0.' : '.'}`);
    };
  });
}

async function markChecked(id) {
  const it = S.items.find(x => x.id === id);
  if (!it) return;
  await guard(async () => {
    await commit({ ...it, lastChecked: today() }, 'CHECK', 0);
  });
  refresh();
  toast('Marked as checked today.');
}

// ---------- where to keep a new item ----------
// 1. A grab bag that an away-from-home scenario still needs it in, if the item suits a bag.
// 2. Otherwise the place where most of the same kind is already kept.
function bagFit(v) {
  const size = C.num(v.unitSize), light = size === null || v.unit === 'pcs' || size <= (C.num(S.settings.bagMaxG) ?? 500);
  switch (v.area) {
    case 'food': return v.needsCooking || !light ? null : 'needs no cooking';
    case 'water': { const l = C.num(v.cap); return (!v.type || v.type === 'drinking') && l !== null && l <= (C.num(S.settings.bagMaxL) ?? 1.5) ? 'is small enough to carry' : null; }
    case 'power': return v.type === 'powerbank' ? 'is portable' : null;
    case 'medical': return 'is something to keep with you';
    case 'hygiene': return ['wipes', 'soap', 'toiletpaper', 'sanitary'].includes(v.type) && light ? 'is light to carry' : null;
    case 'pets': return (v.type === 'dogfood' || v.type === 'catfood') && light ? 'is light to carry' : null;
    default: return null;   // fuel needs its stove, kit is placed by hand
  }
}
function suggestLocation(v) {
  const s = S.settings, items = live();
  const fit = bagFit(v);
  let skipped = '';
  if (fit) {
    for (const scn of S.scenarios) {
      const bags = (Array.isArray(scn.locations) ? scn.locations : []).filter(l => s.locations.includes(l));
      if (scn.place !== 'away' || !bags.length) continue;
      if (v.area === 'pets' && scn.petsAlong === false) continue;
      const r = C.evaluate(scn, items, s, today(), typeLabel), need = r.needs.find(n => n.id === v.area);
      if (!need || (need.logged && need.days >= r.target)) continue;
      let state = need.logged ? `${fmtDays(need.days)} of ${r.target} days` : 'nothing logged', adds = '';
      if (v.area === 'food') {
        // Send food to a bag only if it helps with what the bag is actually short of, and is worth its weight.
        const lim = need.lines.filter(l => l.essential !== false && !l.soft).sort((a, b) => a.days - b.days)[0];
        const kcal = C.num(v.kcal), prot = C.num(v.protein), size = C.num(v.unitSize), qty = C.num(v.qty) || 1;
        if (lim && lim.unit === 'g') {
          if (!(prot > 0)) continue;
          state = `${n0(lim.have)} of ${n0(lim.perDay * r.target)} g of protein`; adds = ` This adds ${n0(prot * qty)} g.`;
        } else {
          if (kcal === null) continue;                                     // no calorie figure yet: cannot judge
          const per100 = size && (v.unit === 'g' || v.unit === 'ml') ? kcal / size * 100 : null, min = C.num(s.bagMinKcal100) ?? 300;
          if (per100 !== null && per100 < min) { skipped = ` Not suggested for a bag: at ${n0(per100)} kcal per 100 g it is heavy for the calories it carries (the limit is ${n0(min)}, set in Settings).`; continue; }
          if (lim) { state = `${n0(lim.have)} of ${n0(lim.perDay * r.target)} kcal`; adds = ` This adds ${n0(kcal * qty)}.`; }
        }
      }
      const amountAt = loc => items.filter(i => i.area === v.area && i.location === loc).reduce((t, i) => t + (C.num(i.qty) || 0) * (v.area === 'food' ? C.num(i.kcal) || 0 : C.num(i.cap) || 1), 0);
      const bag = bags.slice().sort((a, b) => amountAt(a) - amountAt(b))[0];
      return { loc: bag, why: `"${scn.name}" has ${state}, and ${bags.length > 1 ? 'this bag holds the least' : 'this is its bag'}. It ${fit}.${adds}` };
    }
  }
  const kind = i => (v.area === 'food' ? i.category === v.category : i.type === v.type);
  for (const [test, label] of [[i => i.area === v.area && kind(i), v.area === 'food' ? v.category : typeLabel(v.area, v.type)], [i => i.area === v.area, areaOf(v.area).name]]) {
    const count = new Map();
    for (const i of items) if (test(i) && s.locations.includes(i.location)) count.set(i.location, (count.get(i.location) || 0) + 1);
    const best = [...count.entries()].sort((a, b) => b[1] - a[1])[0];
    if (best) return { loc: best[0], why: `You keep most of the same kind here (${label}).${skipped}` };
  }
  return null;
}

// ---------- add / edit item ----------
function openItem(id, preset, startArea, opts) {
  const s = S.settings;
  const orig = id ? S.items.find(x => x.id === id) : null;
  // A health supply has its own short form, with no photo to read.
  if (isHealth(orig) || (preset && HEALTH_AREAS.includes(preset.area)) || HEALTH_AREAS.includes(startArea)) return openHealthItem(id, preset || (startArea ? { area: startArea } : null));
  const isNew = !orig;
  const v = Object.assign({
    area: startArea || (S.view === 'gear' ? 'kit' : S.view === 'supplies' && S.f.area ? S.f.area : 'food'), type: '', category: s.foodCategories[0] || '', name: '', brand: '', model: '',
    location: s.locations.includes(S.lastLoc) ? S.lastLoc : s.locations[0] || '', qty: 1, confirmed: true, unitSize: '', unit: 'g', bestBefore: '', kcal: '', protein: '', source: '',
    basis: '', needsCooking: false, cap: '', perDay: '', checkEveryMonths: '', lastChecked: '', minQty: '', barcode: '', notes: '', thumb: '',
  }, orig ? JSON.parse(JSON.stringify(orig)) : {}, preset || {});
  for (const k of ['unitSize', 'kcal', 'protein', 'cap', 'perDay', 'checkEveryMonths', 'minQty']) if (v[k] === null || v[k] === undefined) v[k] = '';
  const calc = { k: '', p: '', w: '' };
  const open = { more: false, calc: false };
  let existing = [], pending = [], note = null, err = '', reading = false, areaTouched = !isNew || !!preset;
  // A mission can fix where the item goes, and then no other place is suggested: a bag for what the bags need,
  // the home for a cupboard sweep, which logs what is on the shelf one pack after another.
  const sweep = isNew && !!(opts && opts.sweep), fixedLoc = !isNew ? '' : sweep ? homeLoc() : (opts && s.locations.includes(opts.loc) ? opts.loc : '');
  if (fixedLoc) v.location = fixedLoc;
  const baseLoc = v.location;
  let locTouched = !isNew || !!fixedLoc || (preset && preset.location !== undefined), locWhy = '';
  let capAuto = false, capTouched = !isNew || (preset && preset.cap !== undefined && preset.cap !== '');
  const showSize = () => !['water', 'power', 'medical', 'kit'].includes(v.area);   // for these the size says nothing the other fields do not
  // A new item starts as photo-only. The full form opens once a read comes back, or when typing by hand is chosen.
  let expanded = !isNew || !!preset, readAgain = false, alive = true;
  const removed = new Set(), urls = [];
  const origK = orig ? String(val(orig.kcal)) : null, origP = orig ? String(val(orig.protein)) : null;
  const kept = () => existing.filter(p => !removed.has(p.id));
  // What a piece of gear is: every kind the app knows, under the job it does. Picking another moves the piece and changes what it is asked.
  const whatSel = () => { const cur = `${v.type || 'other'}:${v.kind || ''}`, known = GEAR.CAP_IDS.some(c => (GEAR.CATALOG[c] || []).some(t => t.set.area === 'kit' && `${c}:${t.key}` === cur)) || !v.kind;
    return `<label class="f">What it is<select id="i-what">${GEAR.CAPS.map(c => `<optgroup label="${esc(c.label)}">${(GEAR.CATALOG[c.id] || []).filter(t => t.set.area === 'kit').map(t => opt(`${c.id}:${t.key}`, t.label, cur)).join('')}${opt(`${c.id}:`, `Something else for ${c.label.toLowerCase()}`, cur)}</optgroup>`).join('')}${opt('other:', 'Other gear', cur)}${known ? '' : opt(cur, typeLabel('kit', v.type) + ': ' + v.kind, cur)}</select></label>`; };
  // The facts its kind is asked for, as fields. Litres each has a field of its own above.
  const factsBox = () => { const f = FX.fieldsOf(v), keys = [...f.main, ...f.more].filter(k => !FX.FACTS[k].field);
    return keys.length && (C.isGear(v) || v.area === 'kit') ? `<fieldset id="i-facts"><legend>Facts</legend><div class="jfxs">${f.main.filter(k => !FX.FACTS[k].field).map(k => factInput(v, k)).join('')}</div>${f.more.length ? `<div class="jfxs more">${f.more.map(k => factInput(v, k)).join('')}</div>` : ''}<p class="note">These are what the app reasons with: what the piece runs on, what it holds, what it weighs. A lookup or a label fills them too.</p></fieldset>` : ''; };
  const fixType = () => {
    if (v.area === 'food') { if (!v.category) v.category = s.foodCategories[0] || ''; return; }
    const types = areaOf(v.area).types;
    if (!types.some(t => t.id === v.type)) v.type = v.area === 'kit' ? 'other' : types[0].id;
  };
  fixType();

  const F = (fid, label, value, attrs) => `<label class="f">${label}<input id="${fid}" value="${esc(val(value))}" ${attrs || ''}></label>`;
  const N = (fid, label, value, attrs) => F(fid, label, value, `type="number" inputmode="decimal" step="any" min="0" ${attrs || ''}`);
  const SEL = (fid, label, options, cur) => {
    if (cur && !options.some(o => o.id === cur)) options = options.concat([{ id: cur, label: cur }]);
    return `<label class="f">${label}<select id="${fid}">${options.map(o => opt(o.id, o.label, cur)).join('')}</select></label>`;
  };
  const HINT = {
    water: 'A 1.5 L bottle is 1.5. A 500 ml bottle is 0.5.',
    'water:filled': 'The litres one container holds. Fill it from the tap while the tap is safe, in a clean container made for food or drink, and replace the water every 6 months.',
    'water:washing': 'The litres one bucket or tub holds. Any clean water will do. It counts for washing only, or for drinking once it is treated.',
    'water:treatment': 'The litres printed on the filter, the purifier or the pack of tablets. That is the maker’s figure. Count only what works with no mains pressure and no power.',
    fuel: 'Use the burn time for your own stove. Makers quote about 65 to 75 minutes for a 250 g can at full flame.',
    power: 'Use the Wh printed on the label if there is one. A power bank is counted at 85% of it: the rest is lost on the way to the phone.',
    medical: 'Regular medication counts toward a scenario only when you enter the doses taken a day.',
    hygiene: 'Soap: 250 g lasts one person a month, so a 100 g bar is 12 days. For other things, use your own experience.',
    pets: 'Use the feeding guide on the pack for your pet\'s weight. Litter and other items need no figure.',
  };

  // What one unit gives: worked out where a sourced rule exists (soap), otherwise copied from the last item of the same kind.
  function preCap() {
    if (!isNew || capTouched || v.area === 'food' || v.area === 'kit') return;
    if (capAuto) { v.cap = ''; v.basis = ''; capAuto = false; }
    if (v.cap !== '') return;
    const size = C.num(v.unitSize);
    if (v.area === 'hygiene' && v.type === 'soap' && v.unit === 'g' && size) {
      v.cap = Math.round(size / (250 / 30)); v.basis = `${size} g at 250 g per person per month = ${v.cap} days for one person.`; capAuto = true; return;
    }
    if (!['fuel', 'hygiene', 'pets'].includes(v.area)) return;
    const last = live().filter(o => o.area === v.area && o.type === v.type && C.num(o.cap) !== null).sort((x, y) => String(y.updatedAt || '').localeCompare(String(x.updatedAt || '')))[0];
    if (last) { v.cap = last.cap; v.basis = `Same as your last one (${last.name}). Change it if this one differs.`; capAuto = true; }
  }

  function placeHint() {
    locWhy = '';
    if (!isNew || fixedLoc) return;
    const sug = suggestLocation(v);
    if (!locTouched) v.location = sug ? sug.loc : baseLoc;
    locWhy = !sug ? '' : sug.loc === v.location ? `Suggested: ${sug.loc}. ${sug.why}` : `Suggested instead: ${sug.loc}. ${sug.why}`;
  }
  // Refreshes the worked-out fields in place. Redrawing the form here would take the cursor out of the field being typed in.
  function hints() {
    collect();
    const wasAuto = capAuto;
    preCap(); placeHint();
    const set = (fid, x) => { const e = $('#' + fid, dlg); if (e && e.value !== String(x)) e.value = String(x); };
    if (wasAuto || capAuto || $('#i-cap', dlg)?.value === '') set('i-cap', val(v.cap));
    set('i-loc', v.location);
    const b = $('#i-basis', dlg); if (b) b.textContent = v.basis || '';
    const w = $('#i-locwhy', dlg); if (w) { w.textContent = locWhy; w.hidden = !locWhy; }
  }
  function calcLive() {
    collect();
    if (!perPack()) return;
    const set = (fid, x) => { const e = $('#' + fid, dlg); if (e) e.value = String(x); };
    set('i-kcal', val(v.kcal)); set('i-prot', val(v.protein)); set('c-w', calc.w);
    const b = $('#i-basis', dlg); if (b) b.textContent = v.basis || '';
    kwarn();
  }
  let drawing = false;
  function draw() {
    if (drawing) return;            // replacing the form can fire a change event from the field that had focus
    drawing = true;
    try { paint(); } finally { drawing = false; }
  }
  function paint() {
    const a = areaOf(v.area);
    if (expanded) preCap();
    if (expanded) placeHint();
    const powerish = v.area === 'fuel' || v.area === 'power';
    // Power and fuel share one list; the kind picked decides whether the item is counted in minutes of flame or in watt-hours.
    const types = v.area === 'food' ? s.foodCategories.map(c => ({ id: c, label: c }))
      : powerish ? ['fuel', 'power'].flatMap(k => areaOf(k).types.map(t => ({ id: k + ':' + t.id, label: t.id === 'other' ? (k === 'fuel' ? 'Other fuel' : 'Other power') : t.label }))) : a.types.filter(t => !t.old || t.id === v.type);
    const tpl = isNew ? (TEMPLATES[v.area] || []) : [], starters = isNew && !expanded && !preset && !startArea && !sweep ? STARTERS.filter(t => t.set.area !== v.area || !tpl.length) : [];
    const refill = v.area === 'water' && v.type === 'filled';
    const checks = `<div class="grid2">${N('i-checkm', refill ? 'Replace the water every (months)' : 'Check or recharge every (months)', v.checkEveryMonths, 'step="1"')}
      <label class="f">${refill ? 'Last filled' : 'Last checked'}<input id="i-lastc" type="date" value="${esc(v.lastChecked)}"></label></div>`;
    const checksUp = v.area === 'kit' || v.area === 'power' || refill;
    let special = '';
    if (v.area === 'food') {
      special = `<fieldset><legend>Nutrition for one pack</legend><div class="grid2">${N('i-kcal', 'kcal per pack', v.kcal)}${N('i-prot', 'Protein, g per pack', v.protein)}</div>
        <details id="i-calc"${open.calc ? ' open' : ''}><summary>Work it out from the per-100 g figures (optional)</summary><div class="grid2 gap-top">
          ${N('c-k', 'kcal per 100 g or ml', calc.k)}${N('c-p', 'Protein, g per 100 g or ml', calc.p)}${N('c-w', 'Weight you eat, g or ml (drained weight for fish in oil or brine)', calc.w)}</div>
          <p class="note gap-top">The two figures above fill in as you type. Leave the weight blank to use the pack size.</p></details>
        <p class="note" id="i-basis">${esc(v.basis)}</p>
        <label class="c"><input type="radio" name="i-src" value="LABEL"${v.source === 'LABEL' ? ' checked' : ''}><span>Copied from the pack label, and I checked it</span></label>
        <label class="c"><input type="radio" name="i-src" value="ONLINE"${v.source === 'ONLINE' ? ' checked' : ''}><span>From a similar product found online</span></label>
        <label class="c"><input type="radio" name="i-src" value="GENERIC"${v.source === 'GENERIC' ? ' checked' : ''}><span>A generic reference figure, for example USDA</span></label>
        <label class="c"><input type="radio" name="i-src" value="ESTIMATE"${v.source === 'ESTIMATE' ? ' checked' : ''}><span>This is an estimate</span></label>
        <label class="c"><input id="i-cook" type="checkbox"${v.needsCooking ? ' checked' : ''}><span>Needs cooking or boiling water</span></label>
        <label class="f">Cooking time on the pack, min<input id="i-cookmin" type="number" inputmode="decimal" min="0" step="1" value="${esc(val(v.cookMin))}" placeholder="${v.category ? C.cookMinOf({ category: v.category }) + ' if left blank' : 'Blank: a typical time'}"></label>
        <div id="i-kwarn"></div></fieldset>`;
    } else if (v.area === 'kit') {
      // An alarm says what it detects: a smoke alarm and a carbon monoxide alarm are different devices, graded by different tests.
      special = `<fieldset><legend>Gear</legend>
        ${v.kind === 'alarm' ? `${SEL('i-det', 'What it detects', [{ id: '', label: 'Not sure' }, ...ALARM_KINDS.map(k => ({ id: k[0], label: k[1] }))], v.det || '')}${ALARM_KINDS.some(k => k[0] === v.det) ? '' : '<p class="note" id="i-detnote">Smoke and carbon monoxide are tested differently. Say which, and the app can grade it.</p>'}` : ''}
        <label class="c"><input id="i-tested" type="checkbox"${v.tested ? ' checked' : ''}><span>It works and I have tried it</span></label>
        <p class="note">Gear is not counted by amount. Its brand and model say exactly what it is, so advice can fit it.</p></fieldset>`;
    } else if (C.isGear({ area: v.area, type: v.type })) {
      // Gear is owned and used again, so it has no amount to count: what matters is what it is and whether it has been tried.
      special = `<fieldset><legend>${v.type === 'stove' ? 'Stove' : 'Light'}</legend>
        ${v.type === 'stove' ? SEL('i-kind', 'What kind it is', [...JN.STOVES.map(k => ({ id: k[0], label: k[1] })), { id: 'other', label: 'Something else' }], v.kind || 'cassette') : ''}
        <label class="c"><input id="i-tested" type="checkbox"${v.tested ? ' checked' : ''}><span>${v.type === 'stove' ? 'I have used it' : 'It works and I have tried it'}</span></label>
        <p class="note">Gear is not counted by amount. It decides what else counts: fuel only counts when there is a stove to burn it in.</p></fieldset>`;
    } else if (a.capLabel) {
      // What makes water safe says which it is: each kind covers different germs, and only some count on their own (water.js).
      const tk = v.area === 'water' && v.type === 'treatment', kd = tk ? WT.TREAT_KINDS.find(k => k[0] === v.kind) : null;
      special = `<fieldset><legend>${esc(a.name)}: what one unit gives</legend>
        ${tk ? `${SEL('i-kind', 'What it is', [{ id: '', label: 'Choose one' }, ...WT.TREAT_KINDS.map(k => ({ id: k[0], label: k[1] }))], v.kind || '')}<p class="note" id="i-kindnote">${esc(kd ? kd[2] + ' ' + kd[3] : 'A filter, tablets, a purifier and a UV pen stop different germs, so the app needs to know which this is.')}</p>
          ${v.kind === 'tablets' ? `${SEL('i-chem', 'Which chemical, if the pack says', [{ id: '', label: 'Not sure' }, ...WT.CHEMS.map(k => ({ id: k[0], label: k[1] }))], v.chem || '')}${WT.chemOf(v) ? `<p class="note">${esc(WT.CHEMS.find(k => k[0] === v.chem)[2])}</p>` : ''}
            <label class="c"><input id="i-bleach" type="checkbox"${v.bleach || WT.isBleach({ type: 'treatment', kind: 'tablets', name: v.name }) ? ' checked' : ''}><span>It is plain liquid bleach</span></label>
            <p class="note">Chlorine goes off. Tablets and drops count until the date on the pack. Bleach has no such date: it counts for a year from the day you log it, unless you give a date below.</p>` : ''}
          ${v.kind === 'ro' ? `<label class="c"><input id="i-offgrid" type="checkbox"${v.offgrid ? ' checked' : ''}><span>It runs with no mains and no tap pressure: by hand or on its own battery</span></label>
            <p class="note">One under the sink works only while the taps run, so it is not counted for a cut.</p>` : ''}
          ${v.kind === 'purifier' ? `${SEL('i-proof', 'What its claim stands on', [{ id: '', label: 'Not sure' }, ...WT.PROOFS.map(k => ({ id: k[0], label: k[1] }))], v.proof || '')}${WT.proofOf(v) ? `<p class="note">${esc(WT.PROOFS.find(k => k[0] === v.proof)[2])}</p>` : ''}
            <label class="c"><input id="i-stage" type="checkbox"${v.stage ? ' checked' : ''}><span>It has a stage with its own claims for chemicals (NSF/ANSI 53 or 58)</span></label>` : ''}` : ''}
        <div class="grid2">${N('i-cap', tk ? 'Litres one unit treats' : esc(a.capLabel), v.cap)}
        ${v.area === 'medical' ? N('i-perday', 'Doses taken a day (leave blank if not taken daily)', v.perDay) : ''}</div>
        ${v.area === 'power' ? `<details><summary>Work out Wh from mAh</summary><div class="grid2 gap-top">${N('c-mah', 'Capacity in mAh', '')}</div><div class="actions start gap-top"><button class="btn small" type="button" data-x="mah">Fill in Wh</button></div></details>` : ''}
        <p class="note">${esc(HINT[v.area + ':' + v.type] || HINT[v.area] || '')}</p><p class="note" id="i-basis">${esc(v.basis)}</p></fieldset>`;
    }
    dlg.innerHTML = `<form class="dlg" id="item-form" novalidate>
      <div class="dlg-head"><h2>${isNew ? (preset && preset._batch ? 'New batch' : 'Add item') : 'Edit item'}</h2><button class="btn small" type="button" data-x="close">Close</button></div>
      ${orig ? gradeHTML(orig) : ''}
      ${sweep ? `<div class="banner info" id="i-sweep"><span>${esc(sweepLine())}</span></div>` : '' /* in a cupboard sweep the count so far is in view, and the next pack is the main button */}
      ${SEL('i-area', 'Area', UI_AREAS.map(x => ({ id: x.id, label: x.name })), uiArea(v.area))}
      ${tpl.length ? `<div class="chiprow" role="group" aria-label="Quick fill">${tpl.map((t, i) => `<button class="chip" type="button" data-x="tpl" data-i="${i}">${esc(t.label)}</button>`).join('')}</div>${v.area === 'food' && !expanded ? '<p class="note i-typ">Typical figures. Check your label.</p>' : ''}` : ''}
      ${starters.length ? `<div class="i-start" role="group" aria-label="Common things"><span class="mono">Or a common thing</span><div class="chiprow">${starters.map(t => `<button class="chip" type="button" data-x="starter" data-k="${t.key}">${esc(t.label)}</button>`).join('')}</div></div>` : ''}
      <fieldset><legend>Photos</legend><div class="photos" id="ph"></div>
        <div class="actions start"><input class="vh" id="i-cam" type="file" accept="image/*" capture="environment">
          <label class="btn" for="i-gal">Choose photos</label><input class="vh" id="i-gal" type="file" accept="image/*" multiple>
          ${S.apiKey || keyMode() !== 'none' ? '<button class="btn primary" type="button" data-x="read" id="i-read">Read label</button>' : ''}</div>
        <p class="note">${S.apiKey ? (v.area === 'kit' || C.isGear(v) ? 'Up to 3 photos: the front, and the label with its figures. Then tap Read label.' : 'Up to 3 photos: front, nutrition panel, date. Then tap Read label.') : 'Up to 3 photos, kept with the item.'}</p>
        <div id="i-note">${note ? `<div class="banner ${note.cls}"><span>${esc(note.text)}</span></div>` : ''}</div></fieldset>
      ${expanded ? `      <div id="i-match"></div>
      ${F('i-name', 'Name', v.name)}
      ${v.area === 'food' ? `<div class="grid2">${F('i-brand', 'Brand', v.brand)}${types.length > 1 ? SEL('i-type', 'Category', types, v.category) : ''}</div>`
        : `<div class="grid2">${F('i-brand', 'Brand', v.brand)}${F('i-model', 'Model', v.model)}</div>${v.area === 'kit' ? whatSel() : types.length > 1 ? SEL('i-type', 'Type', types, powerish ? v.area + ':' + v.type : v.type) : ''}`}
      <div class="grid2">${N('i-qty', 'How many you have', v.qty)}${SEL('i-loc', 'Location', s.locations.map(l => ({ id: l, label: l })), v.location)}</div>
      <p class="note sug" id="i-locwhy"${locWhy ? '' : ' hidden'}>${esc(locWhy)}</p>
      ${GEAR.holdsWater(v) ? `<label class="f">Litres each<input id="i-holds" type="number" inputmode="decimal" min="0" step="any" value="${esc(val(v.holdsL))}"><small>How much one of them holds.</small></label>` : ''}
      ${factsBox()}
      <div class="grid2"><label class="f">${v.area === 'medical' ? 'Expiry date' : 'Best before or expiry'}<input id="i-bb" type="date" value="${esc(v.bestBefore)}"></label>
        ${showSize() ? `<div class="grid2 tight">${N('i-size', 'Size of one unit', v.unitSize)}${SEL('i-unit', 'Unit', [{ id: 'g', label: 'g' }, { id: 'ml', label: 'ml' }, { id: 'pcs', label: 'pcs' }], v.unit)}</div>` : ''}</div>
      <div class="grid2"><label class="f">Or just the month<select id="i-bbm">${opt('', 'Month', '')}${MON.map((m, k) => opt(String(k + 1), m, '')).join('')}</select></label>
        <label class="f">and year<select id="i-bby">${opt('', 'Year', '')}${Array.from({ length: 12 }, (_, k) => new Date().getFullYear() - 1 + k).map(y => opt(String(y), String(y), '')).join('')}</select></label></div>
      ${orig && !orig.confirmed ? `<label class="c"><input id="i-conf" type="checkbox"${v.confirmed ? ' checked' : ''}><span>I have counted this quantity myself (it came from an import)</span></label>` : ''}
      ${special}
      ${checksUp ? `<fieldset><legend>Checks</legend>${checks}</fieldset>` : ''}
      <details id="i-more"${open.more ? ' open' : ''}><summary>More: minimum to keep, barcode, notes${checksUp ? '' : ', checks'}</summary><div class="grid2 gap-top">
        ${N('i-min', 'Minimum to keep (flags it as low below this)', v.minQty)}${F('i-bar', 'Barcode number', v.barcode, 'inputmode="numeric"')}</div>
        ${checksUp ? '' : `<div class="gap-top">${checks}</div>`}
        <label class="f gap-top">Notes<textarea id="i-notes">${esc(v.notes)}</textarea></label></details>` : `<div class="actions start"><button class="btn" type="button" data-x="manual">Type the details in by hand</button></div>`}
      <div id="i-err">${err ? `<div class="banner bad"><span>${esc(err)}</span></div>` : ''}</div>
      <div class="dlg-foot">${isNew ? '' : '<button class="btn danger small" type="button" data-x="del">Delete</button><button class="btn small" type="button" data-x="batch">New batch</button>'}${sweep ? '<button class="btn small" type="submit" id="i-save">Save,<br>finish</button><button class="btn primary grow" type="button" data-x="savenext">Save, next pack</button>'
        : `<button class="btn primary grow" type="submit" id="i-save">Save</button>${isNew ? '<button class="btn small" type="button" data-x="savenext">Save,<br>add next</button>' : ''}`}
        <label class="fab" for="i-cam">${svg(CAMERA, ' width="28" height="28"')}<span>Photo</span></label></div></form>`;
    paintPhotos(); kwarn(); match();
  }

  function paintPhotos() {
    const ph = $('#ph', dlg);
    if (!ph) return;
    ph.textContent = '';
    const add = (url, onRemove) => {
      const box = document.createElement('span');
      box.className = 'photo';
      const im = document.createElement('img');
      im.alt = 'Photo of the item'; im.src = url;
      const rm = document.createElement('button');
      rm.type = 'button'; rm.className = 'photo-x'; rm.textContent = '×'; rm.setAttribute('aria-label', 'Remove photo');
      rm.onclick = onRemove;
      box.append(im, rm); ph.appendChild(box);
    };
    kept().forEach(p => add(p.url, () => { removed.add(p.id); paintPhotos(); }));
    pending.forEach((p, i) => add(p.url, () => { pending.splice(i, 1); paintPhotos(); }));
    const rb = $('#i-read', dlg);
    if (rb) { rb.disabled = reading || !(kept().length + pending.length); rb.textContent = reading ? 'Reading…' : 'Read label'; }
  }

  function kwarn() {
    const box = $('#i-kwarn', dlg), k = $('#i-kcal', dlg);
    if (box && k) box.innerHTML = k.value === '' ? '<div class="banner warn"><span>No kcal figure: this item will not count toward days of food.</span></div>' : '';
  }

  function match() {
    const box = $('#i-match', dlg);
    if (!box) return;
    box.textContent = '';
    if (!isNew) return;
    const name = ($('#i-name', dlg).value || '').trim().toLowerCase(), bar = ($('#i-bar', dlg).value || '').trim();
    const brand = ($('#i-brand', dlg).value || '').trim().toLowerCase();
    const m = live().find(o => (bar && o.barcode === bar) || (name && String(o.name).toLowerCase() === name && String(o.brand || '').toLowerCase() === brand));
    if (!m) return;
    const d = document.createElement('div');
    d.className = 'banner info';
    const sp = document.createElement('span');
    sp.textContent = `You already have "${m.name}" (${n1(C.num(m.qty) || 0)} in stock, ${fdate(m.bestBefore)}, ${m.location || ''}). Save here to add a separate batch.`;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'btn small'; b.textContent = 'Restock that one';
    b.onclick = () => { dlg.close(); openUse(m.id); };
    d.append(sp, b); box.appendChild(d);
  }

  function collect() {
    const g = fid => { const e = $('#' + fid, dlg); return e ? e.value : undefined; };
    const take = (k, fid) => { const x = g(fid); if (x !== undefined) v[k] = x; };
    take('name', 'i-name'); take('brand', 'i-brand'); take('model', 'i-model'); take('location', 'i-loc'); take('qty', 'i-qty'); take('unitSize', 'i-size'); take('unit', 'i-unit');
    take('bestBefore', 'i-bb'); take('kcal', 'i-kcal'); take('protein', 'i-prot'); take('cap', 'i-cap'); take('perDay', 'i-perday');
    take('checkEveryMonths', 'i-checkm'); take('lastChecked', 'i-lastc'); take('minQty', 'i-min'); take('barcode', 'i-bar'); take('notes', 'i-notes'); take('holdsL', 'i-holds');
    const t = g('i-type');
    if (t !== undefined) { if (v.area === 'food') v.category = t; else if (t.includes(':')) [v.area, v.type] = t.split(':'); else v.type = t; }
    const conf = $('#i-conf', dlg); if (conf) v.confirmed = conf.checked;
    const kd = g('i-kind'); if (kd !== undefined) v.kind = kd;
    take('chem', 'i-chem'); take('proof', 'i-proof'); take('det', 'i-det');
    const bl = $('#i-bleach', dlg); if (bl) v.bleach = bl.checked;
    const og = $('#i-offgrid', dlg); if (og) v.offgrid = og.checked;
    const sg = $('#i-stage', dlg); if (sg) v.stage = sg.checked;
    const what = g('i-what'); if (what !== undefined && v.area === 'kit') { const [t, k] = what.split(':'); v.type = t || 'other'; v.kind = k || ''; }
    const fb = $('#i-facts', dlg); if (fb) for (const el of fb.querySelectorAll('.jfx')) v.spec = FX.patchFor({ spec: v.spec }, el.dataset.k, factRaw(fb, el)).spec;
    const tst = $('#i-tested', dlg); if (tst) v.tested = tst.checked;
    const cook = $('#i-cook', dlg); if (cook) v.needsCooking = cook.checked;
    const cm = g('i-cookmin'); if (cm !== undefined) v.cookMin = cm;
    if (dlg.querySelector('[name=i-src]')) { const src = dlg.querySelector('[name=i-src]:checked'); v.source = src ? src.value : ''; }
    if (g('c-k') !== undefined) { calc.k = g('c-k'); calc.p = g('c-p'); calc.w = g('c-w'); }
    const more = $('#i-more', dlg); if (more) open.more = more.open;
    const cd = $('#i-calc', dlg); if (cd) open.calc = cd.open;
  }

  function perPack() {
    const k = C.num(calc.k), p = C.num(calc.p), w = C.num(calc.w) ?? (v.unit === 'g' || v.unit === 'ml' ? C.num(v.unitSize) : null);
    if (!w || (k === null && p === null)) return false;
    if (calc.w === '') calc.w = String(w);
    let maths = '';
    if (k !== null) { v.kcal = Math.round(k * w / 100); maths = `${k} kcal per 100 × ${w} = ${v.kcal} kcal.`; }
    if (p !== null) { v.protein = Math.round(p * w / 10) / 10; maths += ` Protein ${p} g per 100 × ${w} = ${v.protein} g.`; }
    v.basis = maths.trim();
    return true;
  }

  function applyRead(o) {
    const set = (k, x) => { if (x !== null && x !== undefined && x !== '') v[k] = x; };
    if (!areaTouched && o.area) { v.area = o.area; fixType(); }
    if (v.area !== 'food' && o.type && (areaOf(v.area).types || []).some(t => t.id === o.type)) v.type = o.type;
    set('name', o.name); set('brand', o.brand); set('model', o.model); set('unitSize', o.unitSize); set('unit', o.unit); set('bestBefore', o.bestBefore); set('barcode', o.barcode);
    if (v.area === 'food') {
      set('category', o.category);
      if (o.needsCooking !== null) v.needsCooking = o.needsCooking;
      if (o.cookMinutes !== null && o.cookMinutes !== undefined) v.cookMin = o.cookMinutes;
      // Weight eaten: the drained weight if printed, else serving size x servings, else the net size of the pack.
      const servings = o.servingsPerPack, served = o.servingSize && servings ? Math.round(o.servingSize * servings * 10) / 10 : null;
      const w = o.drainedWeight || served || ((o.unit === 'g' || o.unit === 'ml') ? o.unitSize : null);
      calc.k = val(o.kcalPer100); calc.p = val(o.proteinPer100); calc.w = val(w);
      v.basis = '';
      if (o.kcalPerPack === null && o.proteinPerPack === null && servings && (o.kcalPerServing !== null || o.proteinPerServing !== null)) {
        const parts = [];
        if (o.kcalPerServing !== null) { v.kcal = Math.round(o.kcalPerServing * servings); parts.push(`${o.kcalPerServing} kcal a serving × ${servings} servings = ${v.kcal} kcal.`); }
        else if (o.kcalPer100 !== null && w) { v.kcal = Math.round(o.kcalPer100 * w / 100); parts.push(`${o.kcalPer100} kcal per 100 × ${w} = ${v.kcal} kcal.`); }
        if (o.proteinPerServing !== null) { v.protein = Math.round(o.proteinPerServing * servings * 10) / 10; parts.push(`Protein ${o.proteinPerServing} g a serving × ${servings} = ${v.protein} g.`); }
        else if (o.proteinPer100 !== null && w) { v.protein = Math.round(o.proteinPer100 * w / 10) / 10; parts.push(`Protein ${o.proteinPer100} g per 100 × ${w} = ${v.protein} g.`); }
        v.basis = parts.join(' ');
      } else if (o.kcalPerPack !== null || o.proteinPerPack !== null) {
        const parts = [];
        if (o.kcalPerPack !== null) { v.kcal = o.kcalPerPack; parts.push('kcal'); }
        if (o.proteinPerPack !== null) { v.protein = o.proteinPerPack; parts.push('protein'); }
        v.basis = `Per-pack ${parts.join(' and ')} as printed on the label.`;
        if (o.kcalPerPack === null && o.kcalPer100 !== null && w) { v.kcal = Math.round(o.kcalPer100 * w / 100); v.basis += ` kcal: ${o.kcalPer100} per 100 × ${w} = ${v.kcal}.`; }
        if (o.proteinPerPack === null && o.proteinPer100 !== null && w) { v.protein = Math.round(o.proteinPer100 * w / 10) / 10; v.basis += ` Protein: ${o.proteinPer100} g per 100 × ${w} = ${v.protein} g.`; }
      } else if (perPack()) v.basis += o.drainedWeight ? ' Based on the drained weight.' : served ? ` Weight is ${o.servingSize} per serving × ${servings} servings.` : '';
      if (calc.k !== '' || calc.p !== '') open.calc = true;
      v.source = v.kcal !== '' || v.protein !== '' ? 'LABEL' : '';   // read off the pack; the person checks the figures and can change this before saving
    } else if (v.area === 'water') {
      if (o.litresPerUnit !== null) v.cap = o.litresPerUnit; else if (o.unit === 'ml' && o.unitSize) v.cap = o.unitSize / 1000;
      if (v.cap !== '') capTouched = true;
    } else if (v.area === 'power') {
      if (o.wattHours !== null) { v.cap = o.wattHours; v.basis = 'Wh as printed on the label.'; }
      else if (o.mAh !== null) { v.cap = C.whOfMah(o.mAh); v.basis = C.mahBasis(o.mAh, 'the label gave no Wh'); }
    } else if (v.area === 'medical') {
      if (o.unitsPerPack !== null) v.cap = o.unitsPerPack;
    } else if (v.area === 'hygiene' && v.type === 'soap' && o.unit === 'g' && o.unitSize && v.cap === '') {
      v.cap = Math.round(o.unitSize / (250 / 30)); v.basis = `${o.unitSize} g at 250 g per person per month = ${v.cap} person-days.`;
    }
    if (o.notes) v.notes = v.notes ? v.notes + ' ' + o.notes : o.notes;
    const miss = C.missing({ ...v, source: v.source || (v.area === 'food' ? 'x' : '') }).filter(m => m !== 'name');
    if (!v.bestBefore && v.area !== 'kit') miss.push('date');
    note = { cls: miss.length ? 'warn' : 'info', text: 'Read from your photos. Check every figure against the pack before you save.' + (miss.length ? ` Not found: ${miss.join(', ')}.` : '') };
  }

  async function doRead() {
    if (!S.apiKey) { toast(keyAsk('Add your API key in Settings first.')); return; }
    const blobs = pending.map(p => p.blob).concat(kept().map(p => p.blob)).slice(0, MAX_PHOTOS);
    if (!blobs.length) { toast('Add a photo first.'); return; }
    if (!navigator.onLine) { note = { cls: 'bad', text: 'You are offline. Reading a label needs a connection. You can save now and read later.' }; collect(); expanded = true; draw(); return; }
    if (reading) { readAgain = true; return; }             // a photo was added mid-read: read once more when this one ends
    reading = true; paintPhotos();
    try {
      const out = await viaBrain('label', { images: blobs.length, chars: 4000, sends: `${plural(blobs.length, 'photo')} of this pack.` },
        () => readLabel({ apiKey: S.apiKey, model: s.apiModel, blobs, area: areaTouched ? v.area : null, categories: s.foodCategories, region: { order: packOrder() }, types: READ_TYPES, areas: ACTIVE }));
      collect();
      if (out === undefined) note = { cls: 'bad', text: 'Nothing was sent. Type the details in, or tap Read label again.' }; else applyRead(out);
    } catch (e) {
      collect();
      note = { cls: 'bad', text: e && e.userMessage ? e.userMessage : 'The photos could not be read. Try a sharper, closer photo, or type the details in.' };
    }
    reading = false;
    if (!alive) return;                                     // the form was closed while the read was running
    err = ''; expanded = true; draw();
    if (readAgain) { readAgain = false; doRead(); }
  }

  async function addFiles(files) {
    const room = MAX_PHOTOS - kept().length - pending.length;
    if (room <= 0) { toast(`Up to ${MAX_PHOTOS} photos an item. Remove one first.`); return; }
    for (const f of Array.from(files).slice(0, room)) {
      try {
        const blob = await shrink(f, 1568);
        const url = URL.createObjectURL(blob);
        urls.push(url); pending.push({ blob, url });
      } catch (e) { toast('That photo could not be opened.'); }
    }
    paintPhotos();
    if (pending.length && !S.apiKey && !expanded) { collect(); expanded = true; draw(); }   // no key: open the form to type
  }

  async function save(again) {
    collect();
    const qty = C.num(v.qty), problems = [];
    const photos = kept().length + pending.length;
    if (qty === null || qty < 0) problems.push('Enter how many you have, 0 or more.');
    if (!String(v.name).trim() && !photos) problems.push('Give it a name, or add a photo and fill in the rest later.');
    if (v.area === 'food' && (v.kcal !== '' || v.protein !== '') && !v.source) problems.push('Say where the nutrition figures come from.');
    if (problems.length) { err = problems.join(' '); draw(); const e = $('#i-err', dlg); if (e) e.scrollIntoView({ block: 'center' }); return; }
    const btn = $('#i-save', dlg);
    if (btn) btn.disabled = true;
    const a = areaOf(v.area), now = nowISO(), tdy = today();
    const item = Object.assign({}, orig || {}, {
      id: orig ? orig.id : uid(), area: v.area, type: v.area === 'food' ? '' : v.type, category: v.area === 'food' ? v.category : '',
      name: String(v.name).trim() || `Unnamed ${a.short.toLowerCase()} item`, brand: String(v.brand).trim(), model: String(v.model || '').trim(), location: v.location,
      qty: round3(qty), confirmed: !!v.confirmed, unitSize: v.area === 'water' && C.num(v.cap) !== null ? C.num(v.cap) * 1000 : C.num(v.unitSize), unit: v.area === 'water' && C.num(v.cap) !== null ? 'ml' : v.unit, bestBefore: v.bestBefore || '',
      kcal: v.area === 'food' ? C.num(v.kcal) : null, protein: v.area === 'food' ? C.num(v.protein) : null,
      source: v.area === 'food' ? v.source : '', basis: v.basis || '', needsCooking: v.area === 'food' && !!v.needsCooking, cookMin: v.area === 'food' && v.needsCooking ? C.num(v.cookMin) : null,
      cap: v.area === 'food' || v.area === 'kit' ? null : C.num(v.cap), perDay: v.area === 'medical' ? C.num(v.perDay) : null,
      checkEveryMonths: C.num(v.checkEveryMonths), lastChecked: v.lastChecked || (C.num(v.checkEveryMonths) ? tdy : ''),
      minQty: C.num(v.minQty), barcode: String(v.barcode).trim(), notes: String(v.notes).trim(), createdAt: orig ? orig.createdAt || now : now,
    });
    if (C.isGear(item)) Object.assign(item, { cap: null, tested: v.tested === undefined || v.tested === null ? null : !!v.tested }, item.type === 'stove' ? { kind: v.kind || 'cassette' } : {});
    else if (item.area === 'kit') item.tested = v.tested === undefined || v.tested === null ? null : !!v.tested;
    // What a piece of gear is can be changed, and the facts its kind is asked for are kept on it (js/facts.js).
    if (item.area === 'kit') { if (v.kind) item.kind = v.kind; else delete item.kind; }
    if (item.area === 'power' && item.type === 'light' && v.kind && !item.kind) item.kind = v.kind;      // a light added as a torch or a headlamp stays one
    if (C.isGear(item) || item.area === 'kit') { if (v.spec && Object.keys(v.spec).length) item.spec = { ...v.spec }; else if (item.spec && !Object.keys(v.spec || {}).length) delete item.spec; }
    // What makes water safe says which kind it is. A thing that stops being that drops the word.
    if (item.area === 'water' && item.type === 'treatment') { if (WT.treatKind({ kind: v.kind })) item.kind = v.kind; else delete item.kind; }
    else if (orig && orig.area === 'water' && orig.type === 'treatment') delete item.kind;
    // The chemical of tablets and the footing of a purifier's claim go with the kind they belong to, and fall away with it.
    for (const [k, of] of [['chem', WT.chemOf], ['proof', WT.proofOf]]) { const x = of({ kind: item.kind, [k]: v[k] }); if (x) item[k] = x; else delete item[k]; }
    // Bleach is said on tablets, and running with no mains on a reverse osmosis unit: each falls away with its kind.
    if (item.area === 'water' && item.type === 'treatment' && item.kind === 'tablets' && v.bleach) item.bleach = true; else delete item.bleach;
    if (item.area === 'water' && item.type === 'treatment' && item.kind === 'ro' && v.offgrid) item.offgrid = true; else delete item.offgrid;
    if (item.area === 'water' && item.type === 'treatment' && item.kind === 'purifier' && v.stage) item.stage = true; else delete item.stage;
    // What an alarm detects goes with the alarm, and falls away with it.
    if (item.area === 'kit' && item.kind === 'alarm' && ALARM_KINDS.some(k => k[0] === v.det)) item.det = v.det; else delete item.det;
    if (item.confirmed && !(orig && orig.confirmed)) item.countedAt = tdy;
    // An imported item whose count or place was to confirm: counting it here, or moving it, settles that part.
    if (GEAR.holdsWater(item)) { const l = C.num(v.holdsL); if (l !== null && l > 0) item.holdsL = round3(l); else delete item.holdsL; } else delete item.holdsL;
    if (Array.isArray(item.ask)) { item.ask = item.ask.filter(a => (a === 'qty' ? !item.confirmed : a === 'place' ? !!orig && item.location === orig.location : a === 'litres' ? !(C.num(item.holdsL) > 0) : false)); if (!item.ask.length) delete item.ask; }
    const ok = await guard(async () => {
      for (const pid of removed) await DB.del('photos', pid);
      for (const p of pending) await DB.put('photos', { id: uid(), itemId: item.id, blob: p.blob, at: now });
      const first = kept()[0] || pending[0];
      if (!first) item.thumb = '';
      else if (!item.thumb || removed.size || (pending.length && !kept().length)) item.thumb = await thumbOf(first.blob);
      await commit(item, isNew ? 'ADD' : 'EDIT', isNew ? item.qty : item.qty - (C.num(orig.qty) || 0));
    });
    if (!ok) { if (btn) btn.disabled = false; return; }
    S.lastLoc = item.location;
    dlg.close(); refresh(); toast(again ? `Saved ${item.name}. Add the next one.` : 'Saved.');
    if (again) { if (sweep) openItem(null, null, 'food', { sweep: true }); else if (fixedLoc) openItem(null, null, item.area, { loc: fixedLoc }); else openItem(null); }
    if (S.persisted === null || S.persisted === false) keepStorage();
  }

  openDlg(() => {
    dlgCleanup = () => { alive = false; urls.forEach(u => URL.revokeObjectURL(u)); };
    draw();
    if (orig) {
      DB.byIndex('photos', 'itemId', orig.id).then(recs => {
        existing = recs.map(r => { const url = URL.createObjectURL(r.blob); urls.push(url); return { id: r.id, blob: r.blob, url }; });
        paintPhotos();
      }).catch(() => {});
    }
    dlg.onchange = e => {
      const t = e.target;
      if (t.id === 'i-area' && t.value === 'health') { dlg.close(); openHealthItem(null, null, { add: true }); }      // the same sheet goes on: Area stays, and so does "Save, add next"
      else if (t.id === 'i-area') { collect(); v.area = t.value; areaTouched = true; v.basis = ''; fixType(); draw(); }
      else if (t.id === 'i-cam' || t.id === 'i-gal') { const files = t.files; addFiles(files).then(() => { t.value = ''; }); }
      else if (t.id === 'i-loc') { locTouched = true; hints(); }
      else if ((t.id === 'i-kind' || t.id === 'i-chem' || t.id === 'i-proof' || t.id === 'i-offgrid') && v.area === 'water') { collect(); draw(); }      // each kind of treatment has its own words
      else if (t.id === 'i-det') { collect(); draw(); }      // the ask goes once it is answered
      else if (t.id === 'i-what' || (t.classList.contains('jfx') && t.dataset.k === 'cell')) { collect(); draw(); }      // another kind, or another power, asks other facts
      else if (t.id === 'i-type') {
        const before = v.area, gearBefore = C.isGear({ area: v.area, type: v.type });
        collect();
        if (v.area !== before || C.isGear({ area: v.area, type: v.type }) !== gearBefore) { v.cap = ''; v.basis = ''; capAuto = false; capTouched = !isNew; draw(); }   // fuel and power count differently, and gear is not counted at all
        else if (v.area === 'water') { if (isNew && v.type === 'filled' && v.checkEveryMonths === '') v.checkEveryMonths = 6; draw(); }   // each kind of water has its own wording
        else hints();
      }
      else if (['i-cook', 'i-size', 'i-unit', 'i-cap', 'i-kcal', 'i-prot', 'i-qty'].includes(t.id)) hints();
      else if (['c-k', 'c-p', 'c-w'].includes(t.id)) calcLive();
      else if (t.id === 'i-bbm' || t.id === 'i-bby') {
        const m = Number($('#i-bbm', dlg).value), y = Number($('#i-bby', dlg).value);
        if (m && y) $('#i-bb', dlg).value = `${y}-${String(m).padStart(2, '0')}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;   // last day of that month
      }
    };
    dlg.oninput = e => {
      const t = e.target;
      if (t.id === 'i-kcal' || t.id === 'i-prot') {
        v.basis = ''; const b = $('#i-basis', dlg); if (b) b.textContent = '';
        if (!isNew && orig.source === 'LABEL' && (String($('#i-kcal', dlg).value) !== origK || String($('#i-prot', dlg).value) !== origP))
          dlg.querySelectorAll('[name=i-src]').forEach(r => { r.checked = false; });
        kwarn();
      } else if (t.id === 'i-cap') { capTouched = true; capAuto = false; v.basis = ''; const b = $('#i-basis', dlg); if (b) b.textContent = ''; }
      else if (t.id === 'i-name' || t.id === 'i-brand' || t.id === 'i-bar') match();
    };
    dlg.onclick = e => {
      const b = e.target.closest('[data-x]');
      if (!b) return;
      const x = b.dataset.x;
      if (x === 'close') dlg.close();
      else if (x === 'read') doRead();
      else if (x === 'manual') { collect(); expanded = true; draw(); const n = $('#i-name', dlg); if (n) n.focus(); }
      else if (x === 'tpl') { collect(); const t = TEMPLATES[v.area][Number(b.dataset.i)]; Object.assign(v, t.set);
        // A food staple carries per-100 g figures: the pack is worked out by the form's own sum, shown open, and says it is a typical figure.
        if (t.per) { calc.k = String(t.per.k); calc.p = String(t.per.p); calc.w = String(t.per.w); perPack(); v.basis = `${FOOD_NOTE} ${v.basis}`; open.calc = true; }
        areaTouched = true; expanded = true; draw(); }
      else if (x === 'starter') { const t = STARTERS.find(z => z.key === b.dataset.k); if (t) { collect(); Object.assign(v, t.set); areaTouched = true; expanded = true; draw(); } }
      else if (x === 'savenext') save(true);
      else if (x === 'calc') { collect(); if (perPack()) { open.calc = true; draw(); } else toast('Enter the weight and at least one per-100 figure.'); }
      else if (x === 'mah') {
        const m = C.num($('#c-mah', dlg).value);
        if (!m) { toast('Enter the mAh figure.'); return; }
        collect(); v.cap = C.whOfMah(m); v.basis = C.mahBasis(m); draw();
      } else if (x === 'batch') {
        const base = { ...orig, _batch: true, bestBefore: '', qty: 1, confirmed: true, thumb: '' };
        delete base.id; delete base.createdAt; delete base.updatedAt; delete base.countedAt;
        dlg.close(); openItem(null, base);
      } else if (x === 'del') {
        ask(`Delete "${orig.name}" for good? To keep its history, set the quantity to 0 instead.`, 'Delete', true).then(async yes => {
          if (!yes) return;
          const ok = await guard(async () => {
            const photos = await DB.byIndex('photos', 'itemId', orig.id);
            for (const p of photos) await DB.del('photos', p.id);
            await commit({ ...orig, deleted: true, qty: 0, thumb: '' }, 'DELETE', -(C.num(orig.qty) || 0));
          });
          if (ok) { dlg.close(); refresh(); toast('Deleted.'); }
        });
      }
    };
    dlg.onsubmit = e => { e.preventDefault(); save(); };
  });
}

// ---------- scenarios ----------
// What the water rules found, in sentences. p is the plan from water.js.
function waterNotes(p, scn, r) {
  const s = S.settings, out = [], st = p.stock, t = p.tap, L = v => n1(v) + ' L';
  const held = [st.sealed ? `${L(st.sealed)} sealed` : '', st.filled ? `${L(st.filled)} you filled` : '', st.heater ? `${L(st.heater)} in the water heater` : '', st.wash ? `${L(st.wash)} for washing` : '', st.treat ? `a way to make ${L(st.treat)} safe` : ''].filter(Boolean);
  out.push((held.length ? 'In reach: ' + held.join(', ') + '.' : 'No water is logged in reach.') + (st.reserve > 0 ? ` ${L(st.reserve)} of the sealed water is held in reserve and not counted.` : ''));
  if (t.byPower) out.push(t.assumed ? 'This assumes your taps stop when the power goes, because you have not said. Answer it in Settings, in Your household and situation.'
    : t.stopsAfter > 0 ? `Your taps run for about ${plural(t.stopsAfter, 'day')} after the power goes, then stop.` : 'Your taps stop when the power goes, so this is a water cut too.');
  if (t.state === 'unsafe') out.push('The tap still washes. Water to drink must be bottled, filled earlier, boiled or made safe.' + (p.drinkDays === Infinity ? ' Boiling it on your hob covers drinking.' : '') + ' If the notice is about chemicals or fuel, nothing at home takes them out: drink stored water only.');
  if (scn.place === 'away') out.push(`On the move only drinking water is counted, at ${L(s.drinkMoveL ?? s.drinkHotL ?? 4)} a person a day. The bags carry the first day: ${L(p.D)}. For the days after, water found on the way counts once the bags hold a way to make it safe: a purifier, or a filter with tablets.`);
  // What is owned and not counted is said, with the reason.
  const gap = p.safe ? p.safe.gap : '';
  if (gap === 'virus') out.push('Your water filter is not counted on its own: a filter misses viruses. With tablets used after it, it counts. Boiling counts on its own.');
  else if (gap === 'parasite') out.push('Your water tablets are not counted on their own: they miss a tough parasite. With a filter used before them, they count. Boiling counts on its own.');
  else if (gap === 'unknown') out.push('Your water treatment is not counted yet: say on its card whether it is a filter, tablets, a purifier or a UV pen.');
  else if (gap === 'litres') out.push('Your water treatment is not counted yet: add the litres it can treat, from its label.');
  else if (gap === 'stale') out.push('Your chlorine is past its date, so it is not counted. Tablets count until the date on the pack, and bleach for a year.');
  else if (gap === 'tap') out.push('Your reverse osmosis unit works only while the taps run, so it is not counted here.');
  if (p.hot && scn.place !== 'away') out.push(`Drinking is counted at ${L(s.drinkHotL ?? 4)} a person, the figure for heat, because there is no cooling with the power off.`);
  const f = p.fill;
  if (f) {
    const what = [f.drink ? `your clean containers (${L(f.drink)})` : '', f.wash ? `the tub and buckets (${L(f.wash)})` : ''].filter(Boolean).join(' and ');
    const adds = [f.drink && p.D ? `${fmtDays(f.drinkDays)} days of drinking water` : '', f.wash && p.W ? `${fmtDays(f.washDays)} days of washing water` : ''].filter(Boolean).join(' and ');
    if (f.way === 'no') out.push(`There is no time to fill ${what} here: the taps stop without warning. Keep some of it filled.`);
    else out.push(`First move: fill ${what} ${f.way === 'running' ? 'while the taps still run' : f.way === 'warning' ? 'when the cut is announced' : 'if there is time before the taps stop'}.${adds ? ` That adds ${adds}.` : ''} ${f.counted ? 'It is counted above, because there is time to fill.' : 'It is not counted above.'}`);
  }
  if (p.washCounted && p.posture === 'bare' && r.target > 7) out.push('Bare minimum is 5 L a person a day in all. The Sphere standard sets 7.5 L as the least, so treat Bare minimum as a few days only.');
  const tl = p.toilet;
  if (tl && (p.washCounted || p.flushCounted)) out.push(tl.plan === 'dry' ? 'Your toilet plan is a lined bucket and bags, so flushing takes no water.'
    : p.T > 0 ? `Flushing is counted at ${L(p.T)} a day, from your own bucket test. It takes what washing and cooking leave, and never drinking water.`
    : tl.plan === 'flush' ? 'Flushing is not counted yet. Say how many litres one bucket flush takes, and how many flushes a day, under Toilet and hygiene.'
    : 'Flushing the toilet is not counted. Say your toilet plan under Toilet and hygiene.');
  return out;
}

function openScenario(id) {
  const scn = S.scenarios.find(x => x.id === id);
  if (!scn) return;
  const s = S.settings, r = C.evaluate(scn, live(), s, today(), typeLabel);
  const away = scn.place === 'away', tap = WT.tapOf(scn);
  const wn = r.needs.find(n => n.id === 'water'), wt = wn && wn.info ? wn.info.tap : null;      // what the power cut does to the taps here
  const yn = (on, label) => `<span class="cond ${on ? 'on' : 'off'}">${on ? '✓' : '✕'} ${label}</span>`;
  const cond = `<span class="cond">${esc(plural(scn.days, 'day'))}</span><span class="cond">${away ? 'Away from home' : 'At home'}</span>` +
    (tap === 'unsafe' ? '<span class="cond warn">! Tap water unsafe</span>' : yn(tap === 'on', 'Tap water')) +
    (wt && wt.byPower ? `<span class="cond warn">! ${wt.stopsAfter > 0 ? `Taps stop after ${plural(wt.stopsAfter, 'day')}` : 'Taps stop with the power'}</span>` : '') + yn(scn.grid && !away, 'Mains power') + yn(scn.shops && !away, 'Shops') +
    `<span class="cond">${n0(scenarioKcal(scn))} kcal per adult</span>`;
  const where = away ? (scn.locations && scn.locations.length ? 'Counting only: ' + scn.locations.join(', ') + '.' : 'No locations chosen, so everything is counted. Edit the scenario to pick the bags.') : '';
  const dd = d => (d === Infinity ? 'covered' : fmtDays(d) + ' days');
  let rows = '';
  for (const n of r.needs) {
    const ratio = n.logged && n.target > 0 ? Math.min(1, n.days / n.target) : 0;
    const cls = !n.logged ? 'none' : n.days >= n.target ? 'ok' : ratio >= 0.5 ? 'short' : 'bad';
    rows += `<section class="needblock nb-${cls}"><div class="nb-head"><span class="thumb sm a-${esc(n.id)}">${areaIcon(n.id)}</span><h3>${esc(n.name)}</h3>
      <span class="nb-days">${!n.logged ? 'not logged' : n.days === Infinity ? 'covered' : `<b>${fmtDays(n.days)}</b> of ${plural(n.target, 'day')}`}</span></div>
      <div class="bar"><i style="width:${(ratio * 100).toFixed(1)}%"></i></div><ul>`;
    for (const l of n.lines) {
      const uses = l.unit === 'person-days' ? plural(n1(l.perDay), 'person') : l.unit === 'pet-days' ? plural(n1(l.perDay), 'pet') : amount(l.perDay, l.unit) + ' a day';
      const have = l.unit === 'person-days' || l.unit === 'pet-days' ? (l.have ? 'in stock' : 'none logged') : l.have === Infinity ? 'does not run out' : amount(l.have, l.unit);
      rows += `<li${l.soft && l.days < n.target ? ' class="l-short"' : ''}><span>${esc(l.label)}${l.essential === false ? ' <small>(not counted)</small>' : ''}<small>${esc(have)} · ${esc(uses)}</small></span><b>${dd(l.days)}</b></li>`;
    }
    const under = n.id === 'water' && n.info ? waterNotes(n.info, scn, r)
      : n.id === 'fuel' && n.info ? [n.info.from === 'plan' ? `Cooking takes ${n0(n.info.flame)} min a day: worked out from the meals your food makes.` : n.info.from === 'standard' ? `Cooking is taken as ${n0(n.info.flame)} min a day until you log food.` : `Cooking is ${n0(n.info.flame)} min a day: your own figure.`]
        .concat(n.info.boilMin > 0.05 ? [`${n0(n.info.boilMin)} min a day of this boils drinking water, which comes before cooking. A litre is taken as ${n1(s.boilMinPerL ?? 4)} min of flame.`] : []) : [];
    rows += '</ul>' + under.map(t => `<p class="note">${esc(t)}</p>`).join('') + '</section>';
  }
  const notes = [];
  const food = r.needs.find(n => n.id === 'food'), ans = (s.situation || {}).answers || {};
  if (r.noShop > 0 && r.noShop < r.target) notes.push(`Food, cooking fuel and pet food are counted for the first ${plural(r.noShop, 'day')} only. Shops are open in this scenario, but are not counted on at the start, when everyone else is buying.`);
  if (food) {
    const i = food.info, h = i.heat;
    if (i.fresh > 0) notes.push(`About ${n1(i.freshDays)} ${i.freshDays === 1 ? 'day' : 'days'} of meals from your fridge and freezer are counted, from your own estimate. Eat them first.` +
      (scn.grid ? '' : ` Without power, fridge food is safe for about 4 hours and ${ans.freezerFull === 'full' ? 'a full freezer for about 48' : 'a freezer that is half full for about 24'} hours, with the doors kept shut.`));
    if (!h.kitchen && !away) {
      if (h.assumed) notes.push('This assumes your hob does not work with the power off, because you have not said how you cook or whether it lights. Answer it in Settings, in Your household and situation.');
      if (h.stove) notes.push('Cooking here is on your portable stove. Use it on a balcony or beside a wide-open window, never in a closed room.');
      else if (i.cook > 0) notes.push(`${n0(i.cook)} kcal of your food needs cooking and is not counted: ${h.owns ? 'you have a portable stove but nowhere ventilated to use it' : 'you have not said you own a portable stove'}.`);
    }
    if (i.cook > i.cookUsable + 1 && (h.kitchen || h.stove)) {
      notes.push(i.waterDays <= i.heatDays
        ? (i.posture === 'bare' ? `${n0(i.cook)} kcal of your food needs cooking. ${n0(i.cookUsable)} kcal of it is counted: at Bare minimum it is cooked with part of the drinking water, which lasts ${fmtDays(i.waterDays)} days.` : `${n0(i.cook)} kcal of your food needs cooking. ${n0(i.cookUsable)} kcal of it is counted: water to cook with lasts ${fmtDays(i.waterDays)} days.`)
        : `${n0(i.cook)} kcal of your food needs cooking. ${n0(i.cookUsable)} kcal of it is counted, limited by how long the fuel lasts.`);
    }
    if (i.oil > i.oilUsed + 1) notes.push(`Oil is capped at ${Math.round(s.oilCap * 100)}% of calories: ${n0(i.oilUsed)} of ${n0(i.oil)} kcal counted.`);
    if (i.sweet > i.sweetUsed + 1) notes.push(`Sweeteners are capped at ${Math.round(s.sweetCap * 100)}% of calories: ${n0(i.sweetUsed)} of ${n0(i.sweet)} kcal counted.`);
    if (i.noKcal) notes.push(`${plural(i.noKcal, 'food item')} with no kcal figure count as zero.`);
  }
  // What each step of cutting back buys: the lines that change with it, side by side.
  const pos = WT.postureOf(s), byPos = WT.POSTURES.map(p => C.evaluate(scn, live(), { ...s, posture: p[0] }, today(), typeLabel));
  const lineOf = (res, nid, key) => { const n = res.needs.find(x => x.id === nid); return n ? n.lines.find(l => l.key === key) : null; };
  const cmp = [['water', 'water', 'Drinking water'], ['water', 'wash', 'Washing water'], ['food', 'kcal', 'Food']]
    .map(([nid, key, label]) => ({ label, days: byPos.map(res => { const l = lineOf(res, nid, key); return l ? l.days : null; }) }))
    .filter(row => row.days.some(d => d !== null) && new Set(row.days.map(d => (d === null ? '' : dd(d)))).size > 1);
  // The same list Live mode would open with, so a scenario can be walked through before it happens.
  const rehearsal = away ? [] : LV.steps(LV.start(scn, 'rehearsal', nowISO(), today(), ''), { answers: (s.situation || {}).answers || {}, water: wn ? wn.info : null, left: scn.days, heat: C.heatFor(scn, (s.situation || {}).answers || {}, live().filter(C.isGear)) });
  const compare = cmp.length ? `<details class="more"><summary>Compare Bare minimum, Normal and Comfortable</summary><table class="cmp"><tr><th></th>${WT.POSTURES.map(p => `<th${p[0] === pos ? ' class="cur"' : ''}>${p[1]}</th>`).join('')}</tr>
    ${cmp.map(row => `<tr><td>${row.label}</td>${row.days.map((d, i) => `<td${WT.POSTURES[i][0] === pos ? ' class="cur"' : ''}>${d === null ? '–' : d === Infinity ? 'covered' : fmtDays(d)}</td>`).join('')}</tr>`).join('')}</table>
    <p class="note">Days each lasts in this scenario. Change how far you cut back on State.</p></details>` : '';
  openDlg(() => {
    dlg.innerHTML = `<div class="dlg"><div class="dlg-head"><h2>${esc(scn.name)}</h2><button class="btn small" data-x="close">Close</button></div>
      <div class="conds">${cond}</div>${where ? `<p class="note">${esc(where)}</p>` : ''}
      ${r.needs.length ? rows : '<p class="note">With water, power and shops all working, nothing needs stocking.</p>'}
      ${notes.map(t => `<p class="note">${esc(t)}</p>`).join('')}${compare}
      ${rehearsal.length ? `<details class="more"><summary>What you would do, in order (${rehearsal.length})</summary><ol class="steps">${rehearsal.map(x => `<li><b>${esc(x.text)}</b>${x.detail ? `<span>${esc(x.detail)}</span>` : ''}</li>`).join('')}</ol></details>` : ''}
      <div class="actions">${away || isLive() ? '' : '<button class="btn primary" data-x="live">Start for real</button>'}<button class="btn" data-x="edit">Edit scenario</button></div>
      ${away ? '<p class="note">Live mode covers staying at home for now.</p>' : ''}</div>`;
    dlg.onclick = e => {
      const b = e.target.closest('[data-x]');
      if (!b) return;
      if (b.dataset.x === 'close') dlg.close();
      else if (b.dataset.x === 'live') startLive(scn);
      else { dlg.close(); openScenarioEdit(id); }
    };
  });
}

function openScenarioEdit(id) {
  const s = S.settings;
  const orig = id ? S.scenarios.find(x => x.id === id) : null;
  const v = Object.assign({ name: '', days: 7, place: 'home', tap: false, grid: false, shops: false, ration: 'household', locations: [], petsAlong: true }, orig || {});
  const locs = Array.isArray(v.locations) ? v.locations : [];
  const C_ = (fid, label, on) => `<label class="c"><input id="${fid}" type="checkbox"${on ? ' checked' : ''}><span>${label}</span></label>`;
  let rationTouched = !!orig;
  const paint = () => {
    const away = v.place === 'away';
    dlg.innerHTML = `<form class="dlg" id="scn-form"><div class="dlg-head"><h2>${orig ? 'Edit scenario' : 'Add scenario'}</h2><button class="btn small" type="button" data-x="close">Close</button></div>
      <div class="grid2"><label class="f">Name<input id="n-name" required value="${esc(v.name)}"></label>
        <label class="f">Days to cover<input id="n-days" type="number" inputmode="numeric" min="1" step="1" required value="${esc(v.days)}"></label></div>
      <div class="grid2"><label class="f">Where you are<select id="n-place">${opt('home', 'At home', v.place)}${opt('away', 'Away from home', v.place)}</select></label>
        <label class="f">Food ration<select id="n-ration">${opt('household', 'Follows how far you cut back, as set on State', v.ration)}${opt('active', `On the move (${n0(s.kcalActive)} kcal)`, v.ration)}</select></label></div>
      ${away ? `<p class="note">Away from home counts no tap water, mains power or shops.</p>${C_('n-pets', 'Pets come along', v.petsAlong !== false)}`
        : `<fieldset><legend>What still works</legend><label class="f">Tap water<select id="n-tapstate">${opt('on', 'Works', WT.tapOf(v))}${opt('unsafe', 'Runs, but is not safe to drink', WT.tapOf(v))}${opt('off', 'Off', WT.tapOf(v))}</select></label>
          ${C_('n-grid', 'Mains power', v.grid)}${C_('n-shops', 'Shops', v.shops)}</fieldset>`}
      <fieldset><legend>${away ? 'Which bags or places you take' : 'Count only these places'} (none ticked = all)</legend>${s.locations.map((l, i) => C_('n-loc-' + i, esc(l), v.locations.includes(l))).join('')}</fieldset>
      <div class="actions">${orig ? '<button class="btn danger" type="button" data-x="del">Delete</button>' : ''}<button class="btn primary" type="submit">Save</button></div></form>`;
  };
  const collect = () => {
    const el = fid => $('#' + fid, dlg);
    v.name = el('n-name').value; v.days = el('n-days').value; v.place = el('n-place').value; v.ration = el('n-ration').value;
    if (el('n-tapstate')) { const t = el('n-tapstate').value; v.tap = t === 'on'; v.tapState = t === 'unsafe' ? 'unsafe' : ''; v.grid = el('n-grid').checked; v.shops = el('n-shops').checked; }
    if (el('n-pets')) v.petsAlong = el('n-pets').checked;
    v.locations = s.locations.filter((l, i) => el('n-loc-' + i).checked);
  };
  v.locations = locs.slice();
  openDlg(() => {
    paint();
    dlg.onchange = e => {
      if (e.target.id === 'n-ration') rationTouched = true;
      if (e.target.id !== 'n-place') return;
      collect();
      if (!rationTouched) v.ration = v.place === 'away' ? 'active' : 'household';   // on foot you burn more
      paint();
    };
    dlg.onclick = e => {
      const b = e.target.closest('[data-x]');
      if (!b) return;
      if (b.dataset.x === 'close') return dlg.close();
      ask(`Delete the scenario "${orig.name}"?`, 'Delete', true).then(async yes => {
        if (!yes) return;
        S.scenarios = S.scenarios.filter(x => x.id !== orig.id);
        if (await guard(saveScenarios)) { dlg.close(); refresh(); }
      });
    };
    dlg.onsubmit = async e => {
      e.preventDefault();
      collect();
      const name = String(v.name).trim(), days = C.num(v.days);
      if (!name || !days || days < 1) { toast('Enter a name and the number of days.'); return; }
      const next = { id: orig ? orig.id : uid(), name, days: Math.round(days), place: v.place, ration: v.ration,
        tap: !!v.tap, grid: !!v.grid, shops: !!v.shops, locations: v.locations, petsAlong: v.petsAlong !== false };
      if (v.tapState === 'unsafe' && v.place !== 'away') next.tapState = 'unsafe';    // older versions read this as the tap being off, the safer mistake
      if (orig) S.scenarios = S.scenarios.map(x => (x.id === orig.id ? next : x)); else S.scenarios.push(next);
      if (await guard(saveScenarios)) { dlg.close(); refresh(); }
    };
  });
}

// ---------- meal planner ----------
function openMeals() {
  const s = S.settings;
  const bagLocs = [...new Set(S.scenarios.filter(x => x.place === 'away').flatMap(x => (Array.isArray(x.locations) ? x.locations : [])))];
  const state = { canCook: true, skipBags: bagLocs.length > 0 };
  const kcal = C.kcalFor({}, s);
  const qtyText = l => {
    const packs = Math.round(l.packs * 100) / 100, whole = Math.abs(packs - Math.round(packs)) < 0.005;
    if (whole) return plural(Math.round(packs), 'pack');
    return l.unitSize && (l.unit === 'g' || l.unit === 'ml') ? `${n0(l.packs * l.unitSize)} ${l.unit} (${packs} of a pack)` : `${packs} of a pack`;
  };
  const mealHTML = m => `<div class="meal"><h3>${esc(m.name)} <small>${n0(m.kcal)} kcal · ${n0(m.protein)} g protein</small></h3><ul>${m.lines.map(l =>
    `<li><span>${esc(l.name)}</span><span>${esc(qtyText(l))}</span></li>`).join('')}</ul></div>`;
  const dayFlags = d => (d.full ? '' : '<span class="pill p-eatfirst">Short</span>') + (d.proteinMet ? '' : '<span class="pill p-soon">Low protein</span>') + (d.mostlySugar ? '<span class="pill p-expired">Mostly sugar</span>' : '');
  let plan = null;
  const byId = new Map(live().map(i => [i.id, i])), cookOf = d => C.dayCookMin(d, byId);
  const draw = () => {
    const locations = state.skipBags ? s.locations.filter(l => !bagLocs.includes(l)) : null;
    plan = C.planMeals(live(), s, today(), { kcalPerAdult: kcal, canCook: state.canCook, locations });
    const d1 = plan.days[0];
    const protDays = plan.days.filter(d => d.proteinMet).length;
    dlg.innerHTML = `<div class="dlg"><div class="dlg-head"><h2>Meals from your stock</h2><button class="btn small" data-x="close">Close</button></div>
      <p class="note">${esc(whoText({ ...s, dogs: 0, cats: 0 }))}${C.peopleOf(s).kids ? ', children counted by age,' : ''} at ${n0(kcal)} kcal for each adult a day (${n0(plan.target)} kcal), ${n0(plan.proteinTarget)} g protein. Oldest stock is used first.</p>
      <label class="c"><input id="m-cook" type="checkbox"${state.canCook ? ' checked' : ''}><span>We can cook (fuel or power is available)</span></label>
      ${bagLocs.length ? `<label class="c"><input id="m-bags" type="checkbox"${state.skipBags ? ' checked' : ''}><span>Leave the grab bags alone (${esc(bagLocs.join(', '))})</span></label>` : ''}
      ${d1 ? `<div class="banner info"><span>This stock makes ${plural(plan.days.length, 'day')} of meals, ${plan.fullDays} of them at the full ration in a row. The protein target is met on ${plural(protDays, 'day')}.${plan.leftoverKcal > 500 ? ` About ${n0(plan.leftoverKcal)} kcal is left over after that, mostly oil or scraps.` : ''}</span></div>
        <h2 class="sect">Today ${dayFlags(d1)}</h2>${d1.meals.map(mealHTML).join('')}
        <p class="note">Day total: ${n0(d1.kcal)} kcal and ${n0(d1.protein)} g protein.${state.canCook ? ` Cooking: about ${n0(cookOf(d1))} min of flame.` : ''}</p>
        <div class="actions"><button class="btn primary" data-x="eat">Log today's meals as eaten</button></div>
        ${plan.days.slice(1).map(d => `<details class="day"><summary>Day ${d.day} · ${n0(d.kcal)} kcal · ${n0(d.protein)} g protein${state.canCook ? ` · ${n0(cookOf(d))} min` : ''} ${dayFlags(d)}</summary>${d.meals.map(mealHTML).join('')}</details>`).join('')}`
      : '<div class="banner warn"><span>There is not enough food with a kcal figure to make a day of meals under these settings.</span></div>'}</div>`;
  };
  openDlg(() => {
    draw();
    dlg.onchange = e => {
      if (e.target.id === 'm-cook') { state.canCook = e.target.checked; draw(); }
      else if (e.target.id === 'm-bags') { state.skipBags = e.target.checked; draw(); }
    };
    dlg.onclick = async e => {
      const b = e.target.closest('[data-x]');
      if (!b) return;
      if (b.dataset.x === 'close') return dlg.close();
      const d1 = plan.days[0];
      const use = new Map();
      for (const m of d1.meals) for (const l of m.lines) use.set(l.id, (use.get(l.id) || 0) + l.packs);
      if (!(await ask(`Log today's meals as eaten? This takes ${plural(use.size, 'item')} out of stock.`, 'Log as eaten', false))) return;
      const ok = await guard(async () => {
        for (const [id, packs] of use) {
          const it = S.items.find(x => x.id === id);
          if (!it) continue;
          const have = C.num(it.qty) || 0, delta = -Math.min(round3(packs), have);
          if (delta < 0) await commit({ ...it, qty: round3(have + delta) }, 'USE', delta);
        }
      });
      if (ok) { dlg.close(); refresh(); toast(`Logged ${plural(use.size, 'item')} as eaten.`); }
    };
  });
}

// ---------- your situation: a tap-through questionnaire ----------
/**
 * The questionnaire. With nothing named it is the whole of it, starting with what each location is. Named for the people, the plan or
 * one place (see aboutOf), it asks only what belongs there. The people's, the plan's and the home's answers are the household's own
 * record. Any other place keeps its own answers, and shows the household's older answer as its own until it is given one.
 */
function openSituation(startAt, about) {
  const s = S.settings;
  const sit = s.situation = Object.assign({ answers: {}, notes: {}, kinds: {}, other: {} }, s.situation || {});
  const T = about ? aboutOf(about) : null, secs = T ? T.sections : SIT.SECTIONS, own = !!T && !T.record;      // own: a place that keeps its own answers
  if (about && !T) return;
  const first = T ? 1 : 0, last = secs.length + 1;      // 0 = locations (the whole questionnaire only), 1..n = sections, n+1 = summary
  let step = Math.max(first, Math.min(last, startAt || 0)), dirty = false;
  const save = async () => { if (dirty) { dirty = false; await guard(saveSettings); } };
  // What counts as the answers here, and where a change is written. A place that takes back an answer that was carried over to it
  // keeps a mark, so the household's older answer does not come back.
  const P = () => (own ? placeAns(T) : null);
  const A = () => (own ? P().eff : sit.answers), O = () => (own ? P().other : sit.other), N = () => (own ? P().notes : sit.notes);
  const mine = () => { const at = sit.at = Object.assign({}, sit.at); return (at[T.loc] = Object.assign({}, at[T.loc])); };
  const put = (q, v) => {
    if (!own) { if (v === undefined) delete sit.answers[q.id]; else sit.answers[q.id] = v; }
    else { const m = mine(); if (v !== undefined) m[q.id] = v; else { delete m[q.id]; if (placeAns(T).eff[q.id] !== undefined) m[q.id] = SIT.takenBack(q); } }
    dirty = true;
  };
  const putIn = (key, plain, id, v) => {                 // an answer in the household's own words, or a section's note
    const box = own ? (m => (m[key] = Object.assign({}, m[key])))(mine()) : plain;
    if (v) box[id] = v; else delete box[id];
    dirty = true;
  };
  // A question the first run asks on a screen of its own is not asked again here. The older yes-or-no about owning a stove is replaced by the list of stoves.
  // That holds for the household's own record: another place has no first run, so it is asked everything here.
  const guided = q => !own && (!!JN.stepOf(q.id) || q.id === 'stove'), held = q => !own && HOLD_QS.includes(q.id);
  const words = q => (own && q.q1) || q.q;              // a question asked of one place that is not the home has words of its own
  const titleOf = sec => (!T ? sec.title : own ? (secs.length > 1 ? `${T.name} · ${sec.id === 'home' ? 'The place itself' : sec.id === 'places' ? 'Getting there' : sec.title}` : T.name) : sec.title);
  const head = t => `<div class="dlg-head"><h2>${esc(t)}</h2><button class="btn small" type="button" data-x="close">Close</button></div>
    <div class="bar"><i style="width:${((step - first) / (last - first) * 100).toFixed(0)}%"></i></div>`;
  const foot = next => `<div class="dlg-foot">${step > first ? '<button class="btn small" data-x="back">Back</button>' : ''}<button class="btn primary grow" data-x="next">${next}</button></div>`;
  const paint = () => {
    if (step === 0) {
      dlg.innerHTML = `<div class="dlg">${head('Your places')}
        <p class="note">A few minutes of tapping. Skip anything; you can come back. No addresses are asked for. First, what is each of your locations?</p>
        ${s.locations.map((l, i) => `<label class="f">${esc(l)}<select data-kind="${i}">${opt('', 'Choose…', sit.kinds[l] || '')}${SIT.KINDS.map(k => opt(k[0], k[1], sit.kinds[l] || '')).join('')}</select></label>`).join('')}
        <p class="note">Add a place from Places, on State. Rename one in Settings → Locations and categories.</p>${foot('Next')}</div>`;
    } else if (step < last) {
      const sec = secs[step - 1], ans = A(), oth = O(), carried = own ? P().carried : [];
      const count = (id, label, v) => `<label class="f">${label}<input id="${id}" type="number" inputmode="numeric" min="0" step="1" value="${esc(val(v))}"></label>`;
      dlg.innerHTML = `<div class="dlg">${head(titleOf(sec))}<p class="note">${esc(sec.intro)}${secs.length > 1 ? ` ${step} of ${secs.length}.` : ''}</p>
        ${carried.some(id => sec.qs.some(q => q.id === id)) ? '<p class="note sug">Filled in from what you answered before. Change anything that is different here.</p>' : ''}
        ${own ? '' : `${sec.id === 'people' ? `<p class="note sug">${esc(whoText(s))}. Who lives here, and anyone who depends on medicine or powered equipment, are in the interview. <button class="link" type="button" data-x="jump" data-to="who">Change</button></p>` : ''}
        ${sec.id !== 'people' && sec.qs.some(q => (JN.stepOf(q.id) && !JN.chapterOf(q.id)) || q.id === 'stove') ? `<p class="note sug">The ${sec.id === 'home' ? 'home itself, the taps in a power cut, cooking and the fridge' : 'rest of this'} are in the interview. <button class="link" type="button" data-x="jump" data-to="">Open it</button></p>` : ''}
        ${[...new Set(sec.qs.map(q => JN.chapterOf(q.id)).filter(Boolean))].map(n => `<p class="note sug">Part of this is asked in the chapter ${esc(JN.CHAPTERS[n].title)}. <button class="link" type="button" data-x="jumpc" data-to="${n}">Open it</button></p>`).join('')}
        ${sec.qs.some(q => HOLD_QS.includes(q.id)) ? '<p class="note sug">What you could fill, and whether a cut comes with warning, are in Water your home holds. <button class="link" type="button" data-x="hold">Open it</button></p>' : ''}`}
        ${sec.qs.filter(q => SIT.asked(q, ans) && !guided(q) && !held(q)).map(q => { const cur = [].concat(ans[q.id] ?? []);
          if (q.num) return `<fieldset class="q"><legend>${esc(words(q))}</legend><div class="numrow"><input type="number" inputmode="decimal" min="0" step="any" data-num="${q.id}" aria-label="${esc(words(q))}" value="${typeof ans[q.id] === 'number' ? esc(ans[q.id]) : ''}"><span>${esc(q.num)}</span>
            <button class="chip" type="button" data-q="${q.id}" data-v="dk" aria-pressed="${ans[q.id] === 'dk'}">Not sure</button></div>${q.hint ? `<p class="note">${esc(q.hint)}</p>` : ''}</fieldset>`;
          return `<fieldset class="q"><legend>${esc(words(q))}${q.multi ? ' <small>Pick any</small>' : ''}</legend><div class="chipwrap">${q.opts.map(o =>
          `<button class="chip" type="button" data-q="${q.id}" data-v="${o[0]}" aria-pressed="${cur.includes(o[0])}">${esc(o[1])}</button>`).join('')}<button class="chip other" type="button" data-oq="${q.id}" aria-pressed="${!!oth[q.id]}">Other…</button></div>
          <input class="otherbox" data-other="${q.id}" maxlength="200" placeholder="Type your own answer" aria-label="Your own answer" value="${esc(oth[q.id] || '')}"${oth[q.id] ? '' : ' hidden'}></fieldset>`; }).join('')}
        <label class="f">Anything to add about this (optional)<textarea id="sit-note" rows="2">${esc(N()[sec.id] || '')}</textarea></label>
        ${foot(step === last - 1 ? 'Finish' : 'Next')}</div>`;
    } else {
      const p = T ? SIT.progressIn(T.scopes, A(), O()) : SIT.progress(sit.answers, sit.other), fl = T ? SIT.flags(A(), q => T.scopes.includes(SIT.scopeOf(q.id))) : SIT.flags(houseAnswers());
      dlg.innerHTML = `<div class="dlg">${head(T ? `${T.name} · what the answers show` : 'What your answers show')}
        <p>${p.done} of ${p.total} questions answered.${p.done < p.total ? ' Go back any time to fill in the rest.' : ''}</p>
        ${fl.length ? `<ul class="finds">${fl.map(f => `<li class="f-medium"><b>${esc(f.section)}</b><span class="todo">${esc(f.text)}</span></li>`).join('')}</ul>` : `<p class="note">${p.done ? 'Nothing flagged by the answers so far.' : 'No answers yet.'}</p>`}
        <p class="note">These flags come from fixed rules in the app, not from AI. For a fuller read that also looks at your supplies, ask Claude.</p>
        <div class="dlg-foot"><button class="btn small" data-x="back">Back</button><button class="btn grow" data-x="review">Ask Claude to review</button><button class="btn primary" data-x="close">Done</button></div></div>`;
    }
    dlg.scrollTop = 0;
  };
  const keepNote = () => { const n = $('#sit-note', dlg); if (!n || step < 1 || step >= last) return; const id = secs[step - 1].id, v = n.value.trim().slice(0, 600); if ((N()[id] || '') !== v) putIn('_notes', sit.notes, id, v); };
  openDlg(() => {
    dlgCleanup = () => { keepNote(); save().then(() => { if (S.view !== 'log') render(); }); };      // the answers change Ready, To do and More
    paint();
    dlg.onchange = e => {
      if (e.target.id.startsWith('p-kid-')) { const n = Math.max(0, Math.round(C.num(e.target.value) ?? 0)); S.settings.kids = Object.assign({}, S.settings.kids, { [e.target.id.slice(6)]: n }); e.target.value = String(n); dirty = true; return; }
      const head = { 'p-adults': 'adults', 'p-dogs': 'dogs', 'p-cats': 'cats' }[e.target.id];
      if (head) { const n = C.num(e.target.value); S.settings[head] = Math.max(head === 'adults' ? 1 : 0, Math.round(n ?? (head === 'adults' ? 1 : 0))); e.target.value = String(S.settings[head]); dirty = true; return; }
      const k = e.target.dataset.kind;
      if (k === undefined) return;
      const loc = s.locations[Number(k)];
      guard(() => setKind(loc, e.target.value));
    };
    dlg.oninput = e => {
      const nq = e.target.dataset.num;
      if (nq !== undefined) {                          // a question answered with a number
        const n = C.num(e.target.value);
        put(secs[step - 1].qs.find(x => x.id === nq), n !== null && n >= 0 ? n : undefined);
        const dk = dlg.querySelector(`[data-q="${nq}"]`); if (dk) dk.setAttribute('aria-pressed', 'false');
        return;
      }
      const q = e.target.dataset.other;
      if (q === undefined) return;
      const v = e.target.value.trim();
      putIn('_other', sit.other, q, v);
      const chip = dlg.querySelector(`[data-oq="${q}"]`); if (chip) chip.setAttribute('aria-pressed', String(!!v));
    };
    dlg.onclick = async e => {
      const o = e.target.closest('[data-oq]');
      if (o) { const box = dlg.querySelector(`[data-other="${o.dataset.oq}"]`); box.hidden = !box.hidden && !box.value; if (!box.hidden) box.focus(); return; }
      const c = e.target.closest('[data-q]');
      if (c) {
        const q = secs[step - 1].qs.find(x => x.id === c.dataset.q), v = c.dataset.v, lone = ['none', 'no', 'dk', 'na'];
        let cur = [].concat(A()[q.id] ?? []);
        if (!q.multi) cur = cur.includes(v) ? [] : [v];
        else if (cur.includes(v)) cur = cur.filter(x => x !== v);
        else cur = lone.includes(v) ? [v] : cur.filter(x => !lone.includes(x)).concat(v);      // "none" and a real answer cannot both stand
        put(q, cur.length ? (q.multi ? cur : cur[0]) : undefined);
        dlg.querySelectorAll(`[data-q="${q.id}"]`).forEach(b => b.setAttribute('aria-pressed', String(cur.includes(b.dataset.v))));
        const box = dlg.querySelector(`[data-num="${q.id}"]`); if (box && cur.length) box.value = '';
        // An answer can bring up a follow-up question, or remove one.
        if (secs[step - 1].qs.some(x => x.when)) { keepNote(); const y = dlg.scrollTop; paint(); dlg.scrollTop = y; }
        return;
      }
      const b = e.target.closest('[data-x]');
      if (!b) return;
      const x = b.dataset.x;
      if (x === 'close') return dlg.close();
      keepNote(); await save();
      if (x === 'jump') { const to = b.dataset.to; dlg.close(); return openJourney(to || (journeyState().finished ? 'done' : undefined)); }
      if (x === 'hold') { keepNote(); dlg.close(); return openHold(); }
      if (x === 'jumpc') { const n = Number(b.dataset.to); dlg.close(); return openJourney(undefined, { chapter: n }); }
      if (x === 'review') { dlg.close(); return openAdvisor('review'); }
      step = Math.max(first, Math.min(last, step + (x === 'back' ? -1 : 1)));
      paint();
    };
  });
}

// ---------- the first run ----------
// One screen at a time: why it matters, a drawing where words are not enough, what each answer means and what it changed.
// Facts about the home go to the questionnaire's answers, people go to settings, and what is owned goes to Supplies as items.

/** A new item made without the item form. */
const blankItem = over => Object.assign({ id: uid(), area: 'food', type: '', category: '', name: '', brand: '', location: homeLoc(), qty: 1, confirmed: true, countedAt: today(),
  unitSize: null, unit: '', bestBefore: '', kcal: null, protein: null, source: '', basis: '', needsCooking: false, cap: null, perDay: null, checkEveryMonths: null, lastChecked: '',
  minQty: null, barcode: '', notes: '', thumb: '', createdAt: nowISO() }, over);

const whoText = s => { const k = C.peopleOf(s).kids; return [plural(s.adults, 'adult'), k ? `${k} ${k === 1 ? 'child' : 'children'}` : '', s.dogs ? plural(s.dogs, 'dog') : '', s.cats ? plural(s.cats, 'cat') : ''].filter(Boolean).join(', '); };

/** What the light and phone-power list offers: two kinds of light, the power banks the item form knows, and a power station. */
const POWER_GEAR = [{ key: 'torch', label: 'Torch', set: { type: 'light', name: 'Torch' } }, { key: 'lantern', label: 'Lantern', set: { type: 'light', name: 'Lantern' } },
  ...TEMPLATES.power.map((t, i) => ({ key: 'bank' + i, label: t.label, set: t.set })), { key: 'station', label: 'Power station', set: { type: 'station', name: 'Power station' } }];

/** The answers as the guided screens see them: a question answered only in the user's own words counts as answered. */
function answersPlus(sit) {
  const a = { ...((sit && sit.answers) || {}) }, o = (sit && sit.other) || {};
  for (const k of Object.keys(o)) if (o[k] && (a[k] === undefined || a[k] === '' || (Array.isArray(a[k]) && !a[k].length))) a[k] = ['other'];
  return a;
}
function journeyCtx() {
  const s = S.settings, a = answersPlus(s.situation), items = live();
  const stoves = items.filter(it => it.area === 'fuel' && it.type === 'stove');
  return { answers: a, stoves, flame: stoves.length > 0 || a.stove === 'yes' || [].concat(a.cooking || []).includes('portable'),
    fresh: !items.length && !Object.keys(a).length && !S.sync.code && !s.journey };
}

// ---------- places ----------
// A location is a place the household keeps things. What a place is, its kind, decides what it is measured against: a grab bag against
// its share of 3 days away, a vehicle against being ready to drive out, a safe house against being ready to arrive at. Any other
// location is part of the home. A place may later be given a purpose of its own within its kind; the kind is what is asked today.
const DEFAULT_KIND = { Home: 'home', 'Bag 1': 'bag', 'Bag 2': 'bag', Car: 'vehicle' };      // the app's own starting names say what they are

/**
 * What a location is: what the household said; else, for the app's own starting names, what the name says; else a bag if a leaving
 * scenario counts it; else '' (part of the home). The leaving scenarios were how the bags were named before places had kinds.
 */
function kindOf(loc) {
  const sit = S.settings.situation || {}, k = (sit.kinds || {})[loc];
  if (k) return k;
  const d = DEFAULT_KIND[loc] || '', lists = S.scenarios.filter(x => x.place === 'away' && Array.isArray(x.locations) && x.locations.length);
  if (d === 'home') return d;
  if (d === 'vehicle') return (sit.answers || {}).hasCar === 'no' ? '' : d;      // a car stays a car, even where a leaving scenario counts what is in it
  if (lists.some(x => x.locations.includes(loc))) return 'bag';
  return d === 'bag' && !lists.length ? d : '';      // a starting bag the household has taken out of its leaving scenarios is no longer a bag
}
const locsOf = kind => S.settings.locations.filter(l => kindOf(l) === kind);
C.bagsAre(loc => kindOf(loc) === 'bag');
/** The locations that are part of the home: every one that is not a bag, a vehicle or a safe house. */
const atHomeLocs = () => S.settings.locations.filter(l => !PLACE_KINDS.includes(kindOf(l)));
/** The locations that are grab bags. */
const bagLocs = () => locsOf('bag');
/** The kinds of place that have a level of their own, in the order they are shown. */
const PLACE_KINDS = ['bag', 'vehicle', 'safehouse', 'gethome'];
const KIND_NAME = { home: 'Home', bag: 'Grab bag', gethome: 'Get-home bag', vehicle: 'Vehicle', safehouse: 'Safe house', storage: 'Storage', other: 'Other' };
/** What a place has been told about itself: how full the tank is kept, how the household would get there. */
const placeFacts = loc => (((S.settings.situation || {}).at || {})[loc]) || {};
/**
 * The household's places, each with what it is: the home, then its safe houses, its vehicles and its bags, as listed.
 * The home is one place however many cupboards and store rooms it is logged under.
 */
const placeList = () => [{ id: 'home', loc: homeLoc(), kind: 'home', name: homeName() }, ...['safehouse', 'vehicle', 'bag', 'gethome'].flatMap(k => locsOf(k).map(loc => ({ id: 'loc:' + loc, loc, kind: k, name: loc })))];
/** One place's answers (js/situation.js): its own, and what is carried over from the household's older answers where it has none. */
const placeAns = p => SIT.placeAnswers(S.settings.situation, p.loc, p.kind, p.kind === 'home' ? 1 : locsOf(p.kind).length);
/** The household's answers as the flags and the find-outs read them: a place's own answer stands in for the household's older one. */
const houseAnswers = () => SIT.houseView(S.settings.situation, placeList());
/**
 * What can be asked about: the people ('house'), the plan ('plan'), the home ('home') or one other place ('loc:' and its name).
 * Returns { id, name, kind, loc, scopes, sections, record }: record says the answers are the household's own record, as the people's,
 * the plan's and the home's are; any other place keeps its own. Null for something the household does not have.
 */
function aboutOf(id) {
  if (id === 'house') return { id, name: 'About you', kind: '', loc: '', scopes: ['house'], sections: SIT.sectionsFor(['house']), record: true };
  // The plan is one page: what has been agreed, then what the household would leave with and where it would go.
  if (id === 'plan') { const secs = SIT.sectionsFor(['plan']), own = secs.find(x => x.id === 'plan');
    return { id, name: 'Your plan', kind: '', loc: '', scopes: ['plan'], record: true,
      sections: [{ id: 'plan', title: 'Your plan', intro: 'What you have agreed between you, what you would leave with, and where you would go.', qs: [...(own ? own.qs : []), ...secs.filter(x => x.id !== 'plan').flatMap(x => x.qs)] }] }; }
  const p = placeList().find(x => x.id === id);
  return p ? { ...p, scopes: SIT.KIND_SCOPES[p.kind], sections: SIT.sectionsFor(SIT.KIND_SCOPES[p.kind]), record: p.kind === 'home' } : null;
}
/** How far the questions about one of those have been answered: { done, total }. */
function aboutProgress(id) {
  const T = aboutOf(id), sit = S.settings.situation || {};
  if (!T) return { done: 0, total: 0 };
  const p = T.record ? { eff: sit.answers || {}, other: sit.other || {} } : placeAns(T);
  return SIT.progressIn(T.scopes, p.eff, p.other);
}

/**
 * Says what a place is. A grab bag is what the leaving scenarios count, so they follow: a place that becomes a bag joins them,
 * one that stops being a bag leaves them. That keeps one answer to "what is in the bags" across Ready, To do and the levels.
 */
async function setKind(loc, kind) {
  const s = S.settings, sit = s.situation = Object.assign({ answers: {}, notes: {}, kinds: {}, other: {} }, s.situation || {});
  const was = kindOf(loc);
  if (kind) sit.kinds[loc] = kind; else delete sit.kinds[loc];
  const now = kind || DEFAULT_KIND[loc] || '';         // with nothing said, a place is a bag only if the app's own starting name says so
  if ((was === 'bag') !== (now === 'bag')) {
    S.scenarios = S.scenarios.map(x => (x.place === 'away' && Array.isArray(x.locations)
      ? { ...x, locations: now === 'bag' ? (x.locations.includes(loc) ? x.locations : x.locations.concat(loc)) : x.locations.filter(l => l !== loc) } : x));
    await saveScenarios();
  }
  await saveSettings();
}

/**
 * Whether a first-run screen has nothing left to ask. It goes by what the app knows, wherever it was told: an answer given in Settings,
 * water or a power bank logged under Supplies, a household that has been changed from the starting one. Going through the screen
 * in the first run settles it too. Deleted items still count, so a screen never comes back because something was used up.
 */
function screenKnown(st, c) {
  const s = S.settings, seen = (s.journey || {}).seen || {}, a = c.answers, had = test => S.items.some(test);
  if (st.kind === 'fact') return JN.answered(st, a);
  if (seen[st.id]) return true;
  if (st.id === 'who') return (C.num(s.adults) || 0) !== DEFAULT_SETTINGS.adults || C.peopleOf(s).kids > 0 || (C.num(s.dogs) || 0) + (C.num(s.cats) || 0) > 0;
  if (st.id === 'water') return had(i => i.area === 'water');
  if (st.id === 'cook') return [].concat(a.cooking || []).length > 0 && (had(i => i.area === 'fuel' && i.type === 'stove') || a.stove === 'yes' || a.stove === 'no');
  if (st.id === 'light') return had(i => i.area === 'power' && i.type === 'light') && had(i => i.area === 'power' && i.type !== 'light');      // both halves: a light, and power for the phones
  return false;
}
/** Where the household stands in the first run: the screens that apply, how many are done, and the first that is not. */
function journeyState() {
  const c = journeyCtx(), j = S.settings.journey || {};
  const steps = JN.route({ ...c, fresh: false }).filter(st => st.kind !== 'result'), open = steps.filter(st => !screenKnown(st, c));
  // Finished when the last screen was closed with Done, or when nothing is left to ask: knowing the home is what counts, not having clicked through.
  return { steps, done: steps.length - open.length, next: open.length ? open[0].id : 'done', finished: !!j.finished || !open.length };
}

/**
 * The chapters with a step still unanswered, in level order. The interview is a snapshot of where the household stands today,
 * so it never waits for a level: every chapter can be answered as soon as the first run is done, whatever is still to buy.
 */
function chaptersLeft() {
  const c = journeyCtx(), s = S.settings, pets = (C.num(s.dogs) || 0) + (C.num(s.cats) || 0) > 0;
  return Object.values(JN.CHAPTERS).sort((x, y) => x.n - y.n).map(ch => { const scr = JN.chapterRoute(ch.n, { pets }).filter(x => x.kind !== 'result');
    return { n: ch.n, title: ch.title, total: scr.length, left: scr.filter(x => !screenKnown(x, c)).length }; }).filter(x => x.left > 0);
}

/**
 * Once nothing is left to ask, the first run is recorded as finished. Level 10 then stays passed for good:
 * a screen added to the first run in a later version, or an item deleted, never takes it away.
 */
function settleJourney() {
  const s = S.settings, j = s.journey || {};
  if (S.error || j.finished || !journeyState().finished) return false;
  s.journey = { ...j, started: j.started || nowISO(), finished: nowISO(), seen: { ...(j.seen || {}) } };
  if (s.bagReserve == null) s.bagReserve = true;      // a new household keeps its grab bags as a reserve from the start; an older one is asked
  return true;
}

/**
 * The settings a rank is measured with, so that a rank means the same in every household: the posture its length calls for, power for
 * the essentials and for the devices the household keeps on even at Bare minimum (what it cannot do without), and never less a day than the figures fitted to the household (js/needs.js), or the app's standard figures
 * until it has been fitted. A household may plan for more than that, not less.
 */
/** Settings with nothing to fill: for what must not lean on water that is not in its containers yet (a rank, and what happens if everything stopped today). */
const noFill = s => ({ ...s, situation: { ...(s.situation || {}), answers: { ...((s.situation || {}).answers || {}), containersL: 0, tubL: 0 } } });
/** Minutes of cooking flame a day under some settings: the household's own figure, or what the meals its food makes take. */
const cookingNow = s => C.flameFrom(live(), s, today(), C.kcalFor({ ration: 'household' }, s));
/** The flame a day the gas limit is sized on: the household's cooking, and never less than boiling its drinking water takes, so that food which needs no cooking does not bring the limit to nothing. */
const gasFlame = s => Math.max(cookingNow(s).min, C.peopleOf(s).water * (C.num(s.drinkL) || 0) * Math.max(0, C.num(s.boilMinPerL) ?? 4));
function yardSettings(posture) {
  const s = S.settings, fitted = (s.fit && s.fit.figs) || {}, out = { ...s, posture, useWh: null, devices: devsOf().filter(d => d.keep === 'bare') };
  for (const k of ['kcalSurvival', 'kcalStandard', 'proteinPerDay', 'drinkL', 'drinkHotL', 'drinkMoveL', 'washBareL', 'washBasicL', 'petWaterEach', 'flameMinPerDay', 'boilMinPerL', 'phoneWh', 'otherWh']) {
    const base = fitted[k] ?? DEFAULT_SETTINGS[k];
    if (base !== null && base !== undefined) out[k] = Math.max(C.num(s[k]) ?? 0, base);
  }
  // Cooking: a figure of the household's own counts, but never less than the meals its food makes need.
  const ownFlame = C.flameOwn(s);
  if (ownFlame !== null) { out.flameMinPerDay = Math.max(ownFlame, cookingNow({ ...out, flameMinPerDay: null }).min); out.flameSet = true; }
  if (fitted.drinkMoveL === undefined && C.num(out.drinkMoveL) !== null) out.drinkMoveL = Math.max(out.drinkMoveL, out.drinkHotL);   // a figure of the household's own: never under the power-off one
  return noFill(out);      // a rank counts the water that is stored, never what could be filled if there is warning
}
/** Grams of gas in the cans and cylinders among some items, for those whose size is known. */
const gasG = its => its.reduce((x, i) => { if (i.area !== 'fuel' || !['butane', 'gas'].includes(i.type)) return x; const u = String(i.unit || '').toLowerCase(), n = C.num(i.unitSize) || 0; return x + (C.num(i.qty) || 0) * (u === 'kg' ? n * 1000 : u === 'g' ? n : 0); }, 0);
// The most gas the app will ask this household to keep indoors. Gas that will not be burned adds risk and no days, so unless the
// household sets a figure the app stops at a month of its own cooking, in cans. 900 g was the figure every household started on
// before 1.33.1 (a fire-code line from the United States): a household still on it has set nothing of its own.
const GAS_OLD = 900, GAS_DAYS = 30;
const gasAuto = () => { const v = C.num(S.settings.gasMaxG); return v === null || v === GAS_OLD; };
/** Grams of gas, in whole cans, for a month of this household's cooking at the flame time its rank is measured with. */
function gasMonthG() {
  const flame = gasFlame(yardSettings('basic')), canMin = C.num(CAN.cap) || 70, canG = C.num(CAN.unitSize) || 250;
  return Math.ceil(flame * GAS_DAYS / canMin) * canG;
}
/** The most gas, in grams, the app will ask this household to keep indoors. */
const gasMax = () => (gasAuto() ? gasMonthG() : Math.max(0, C.num(S.settings.gasMaxG)));
/** The butane can the app knows: its grams and its minutes of flame, from the item form's own template. */
const CAN = TEMPLATES.fuel[0].set;

// ---------- fallbacks ----------
/**
 * What the fallbacks are read from (js/ways.js): the answers, the gear and stock at hand, and a day of this household's own figures at
 * the Bare minimum, so that a day of water means its day. What is kept at a safe house is not at hand, and what is past its date
 * counts only where the household counts such things.
 */
function waysCtx() {
  const s = S.settings, sit = s.situation || {}, a = sit.answers || {}, bare = yardSettings('bare'), t0 = today();
  const good = i => { const d = C.daysLeft(i.bestBefore, t0); return !WT.tabsOff(i, t0) && (d === null || d >= 0 || !!s.countExpired); };      // chlorine past its date never counts
  const items = live().filter(i => (C.num(i.qty) || 0) > 0 && good(i)), hand = items.filter(i => C.atHome(i, s));
  const t = C.totals(hand), pp = C.peopleOf(s), pets = (C.num(s.dogs) || 0) + (C.num(s.cats) || 0), seconds = locsOf('safehouse');
  const heat = C.heatFor({ place: 'home', grid: false }, a, hand.filter(i => i.area === 'fuel' && i.type === 'stove'));
  const how = loc => { const mine = placeFacts(loc).reach; return [].concat(mine !== undefined ? mine : (seconds.length === 1 && a.reach) || []); };
  return { answers: a, other: sit.other || {}, has: (area, type, kind) => hand.some(i => i.area === area && i.type === type && i.kind === kind), ro: WT.safeOf(hand, t0).has.ro,
    dayL: pp.water * (C.num(bare.drinkHotL) ?? 4) + pets * (C.num(bare.petWaterEach) || 0), dayKcal: pp.food * C.kcalFor({ ration: 'household' }, bare), dayWh: C.powerFloor(bare),
    waterL: t.water, readyKcal: hand.filter(i => i.area === 'food' && !i.needsCooking).reduce((x, i) => x + (C.num(i.qty) || 0) * (C.num(i.kcal) || 0), 0), storedWh: t.power, fuelMin: t.fuel,
    lights: hand.filter(i => i.area === 'power' && i.type === 'light' && i.kind !== 'solarlight').length, stove: heat.stove, stoveOwned: heat.owns, vehicles: locsOf('vehicle').length,
    seconds: seconds.map(l => ({ name: l, how: how(l), reach: how(l).length > 0, litres: C.totals(items.filter(i => i.location === l)).water })) };
}
/** The fallbacks today, against the ways a rank asks of each job. A week is the first rank that asks, and the only one the app checks so far. */
const waysNow = () => WAYS.read(waysCtx(), WAYS.targetAt(50));

/**
 * A row added to the ladder after a household has earned a rank never takes that rank away. On the ranks it held when the row arrived
 * the row is an extra: shown, worth doing, and not waited for. The rank held is recorded once, when the first run is finished, and
 * travels with the settings to the household's other devices.
 */
function settleLadder() {
  const s = S.settings;
  const L = s.ladder || {}, unset = k => C.num(L[k]) === null;
  if (S.error || SYNC.busy || !(unset('ways') || unset('care')) || !(s.journey || {}).finished) return false;      // never from a household half arrived from its other devices
  const all = levelChecks(), next = { ...L };
  if (unset('ways')) next.ways = LVL.assess({ ...all, 50: (all[50] || []).filter(c => c.id !== 'ways') }).passed;
  // The health rows joined at two weeks (1.81): the rank held without them is kept, and on it they are extras.
  if (unset('care')) next.care = LVL.assess({ ...all, 60: (all[60] || []).filter(c => c.id !== 'toilet' && c.id !== 'meds') }).passed;
  s.ladder = next;
  return true;
}

// ---------- health ----------
// What keeps the household well with no pharmacy and no tap (js/health.js). Health supplies are items in two areas of their own,
// medicine and hygiene: shown and edited like any supply, and never judged by a scenario, so Home's number stays water, food and
// power. What the household says about itself is kept in settings.health: { pee, poo (each person's own count on a normal day, by
// slot), peeBag, pooBag (uses that go in one bag), twin (two buckets, pee and poo apart), nappyDay, needs (what someone cannot do
// without), spareGlasses, medCap (this is all the prescriber allows) }. None of it is ever sent to an online AI.
const HS = () => { const h = S.settings.health; return h && typeof h === 'object' ? h : {}; };
const isHealth = it => !!it && HEALTH_AREAS.includes(it.area);
/** Before 1.85.0 a household said "a pressure bandage and gauze are with it" on a rung of first aid. They are things of the bleeding kit now. True when something moved. */
function settleSaid() {
  const said = S.settings.healthSaid;
  if (!said || !(said.a4 || said.t5)) return false;
  const next = { ...said };
  if (said.a4) for (const id of ['gauze', 'pressure']) if (!next[KT.saidKey(id)]) next[KT.saidKey(id)] = said.a4;
  if (said.t5 && !next[KT.saidKey('tap')]) next[KT.saidKey('tap')] = said.t5;      // before 1.86.0: "a container with a tap for hands"
  delete next.a4; delete next.t5; S.settings.healthSaid = next; return true;
}
const healthType = it => (areaOf(it.area).types || []).find(t => t.id === it.type) || {};
const healthNeeds = () => [].concat(HS().needs || []);
/** What someone may not be able to do without: [id, what it is, what the app then asks for, the supply it is logged as]. */
const HEALTH_NEEDS = [
  ['inhaler', 'An inhaler', 'The app asks for a spare inhaler at home, in date.', ['medical', 'inhaler']],
  ['allergy', 'A severe-allergy kit', 'The app asks for a spare kit at home, in date.', ['medical', 'allergy']],
  ['glasses', 'Glasses or contact lenses', 'The app asks for a spare pair. Tick below once you keep one.', null],
  ['period', 'Period supplies', 'The app asks for period supplies kept at home.', ['hygiene', 'sanitary']],
  ['nappies', 'Nappies', 'A child in nappies is counted in nappies, not in toilet bags. Say how many a day, and log the nappies you hold.', ['hygiene', 'nappies']],
];
/**
 * The people whose toilet is counted in bags: each adult and each child. A child under 4 is left out once the household says it
 * uses nappies: that child is counted in nappies a day. Each has a slot, which is what its own count is kept under.
 */
function toiletSlots() {
  const s = S.settings, k = s.kids || {}, n = adultsN(), nap = healthNeeds().includes('nappies'), out = [];
  for (let i = 0; i < n; i++) out.push({ id: 'a' + i, name: String((s.opNames || [])[i] || '').trim() || (n === 1 ? 'You' : `Adult ${i + 1}`) });
  for (const [id, label] of C.KIDS) {
    if (nap && (id === 'baby' || id === 'k1')) continue;
    const m = Math.max(0, Math.round(C.num(k[id]) || 0));
    for (let i = 0; i < m; i++) out.push({ id: id + ':' + i, name: label.replace(/^Children/, 'Child').replace(/^Babies/, 'Baby') + (m > 1 ? `, ${i + 1}` : '') });
  }
  return out;
}
/** What the household holds for its health in the home, grab bags included, and not past its date: sup(area, type) and kit(capability, kind). */
function healthStock() {
  const s = S.settings, tdy = today(), home = live().filter(it => !C.elsewhere(it, s)), ok = it => (C.num(it.qty) || 0) > 0 && !(it.bestBefore && it.bestBefore < tdy);
  return { home, sup: (area, type, list) => (list || home).filter(it => it.area === area && it.type === type && ok(it)), kit: (cap, kind, list) => (list || home).filter(it => it.area === 'kit' && it.type === cap && it.kind === kind && (C.num(it.qty) || 0) > 0) };
}
/**
 * Days of flushing water at home with taps, power and shops off, over a spell of so many days: 0 where the plan is not to flush,
 * and null where the Water page cannot count it (no bucket test yet). Only water that is in the home counts, as for a rank.
 * ys: the settings to measure with (a rank's yardstick); left out, the household's own.
 */
function flushDaysFor(target, ys) {
  const s = ys || S.settings, a = (S.settings.situation || {}).answers || {};
  if (a.toiletPlan !== 'flush') return 0;
  const wp = WT.plan({ id: 'health', place: 'home', grid: false, tap: false, shops: false, days: target }, live().filter(i => i.area === 'water' && C.atHome(i, S.settings)), s, { ...a, containersL: 0, tubL: 0 }, { pets: (C.num(s.dogs) || 0) + (C.num(s.cats) || 0), target });
  return wp.flushCounted ? wp.flushDays : null;
}
/** The household's toilet, read over a spell of so many days (js/health.js), with the bucket toilets it has logged. */
function toiletNow(target, ys) {
  const h = HS(), a = (S.settings.situation || {}).answers || {}, st = healthStock();
  const bagIts = st.sup('hygiene', 'toiletbag'), bags = bagIts.reduce((x, it) => x + (C.num(it.qty) || 0) * (C.num(it.cap) || 0), 0);
  // Bags that nobody has counted: a pack with no figure, or bin bags logged as gear.
  const loose = bagIts.some(it => !(C.num(it.cap) > 0)) || st.kit('hygiene', 'binbags').length > 0;
  const buckets = st.kit('hygiene', 'toilet').reduce((x, it) => x + (C.num(it.qty) || 0), 0);
  const t = H.toiletRead({ people: toiletSlots().map(p => ({ pee: (h.pee || {})[p.id], poo: (h.poo || {})[p.id] })), how: { peeBag: h.peeBag, pooBag: h.pooBag, twin: peeApart(h) },
    bags, loose, plan: a.toiletPlan || '', flushDays: flushDaysFor(target, ys),
    nappies: { on: healthNeeds().includes('nappies'), perDay: h.nappyDay, have: st.sup('hygiene', 'nappies').reduce((x, it) => x + (C.num(it.qty) || 0) * (C.num(it.cap) || 0), 0) } });
  return { ...t, buckets, bagsAny: bags > 0 || loose };
}
const medKey = n => String(n || '').trim().toLowerCase() || 'medicine';
/** Daily medicine in the order it is used up: what is kept in the home first, then what is in a bag. */
const medOrder = list => list.slice().sort((x, y) => (['bag', 'gethome'].includes(kindOf(x.location)) ? 1 : 0) - (['bag', 'gethome'].includes(kindOf(y.location)) ? 1 : 0) || String(x.createdAt || '').localeCompare(String(y.createdAt || '')));
/** The household's daily medicines within reach, each read today, the first to run out at the top. */
const medGroupsNow = () => H.medGroups(medOrder(live().filter(it => it.area === 'medical' && it.type === 'daily' && !C.elsewhere(it, S.settings))), today());
/** The household's medicine as a whole. It applies where the interview says someone takes medicine every day, or one is logged. */
const medsNow = () => H.medRead(medGroupsNow(), [].concat(((S.settings.situation || {}).answers || {}).dependence || []).includes('meds'));
/**
 * Days with no pharmacy and no tap, from the household's own figures: { t (the toilet), m (the medicine), n (the number) }.
 * Flushing water depends on how long the spell is, so the toilet is read at each mark in turn, up to the first it does not reach.
 */
function healthDays() {
  let t = null;
  for (const [mark] of H.MARKS) { t = toiletNow(mark); if (t.days < mark - 1e-9) break; }
  const m = medsNow();
  return { t, m, n: H.number(t, m) };
}
/** The spares the household said someone needs, and whether each is kept: { <need>: true | false }. */
function spareState() {
  const st = healthStock(), h = HS();
  return Object.fromEntries(HEALTH_NEEDS.map(([id, , , set]) => [id, set ? st.sup(set[0], set[1]).length > 0 : !!h.spareGlasses]));
}
/** A health supply in figures: [how much, of what]. A daily medicine in the doses left today; what is counted, in bags, sachets or doses; the rest as kept. */
function healthQty(it) {
  const T = healthType(it), q = C.num(it.qty) || 0, c = C.num(it.cap);
  if (it.area === 'medical' && it.type === 'daily') { const g = medGroupsNow().find(x => x.key === medKey(it.name)), p = g && g.parts.find(x => x.id === it.id); return p ? [n0(p.doses), 'doses'] : [n0(q * (c || 0)), 'doses']; }
  return T.count && c !== null ? [n0(q * c), T.count.toLowerCase()] : [n1(q), 'kept'];
}
/** What a health supply's row says under its name. */
function healthMeta(it) {
  if (it.area === 'medical' && it.type === 'daily') { const g = medGroupsNow().find(x => x.key === medKey(it.name)); return g ? `${n1(g.perDay)} a day · ${fmtDays(g.low)} days at its lowest` : C.num(it.perDay) ? '' : 'say the doses a day'; }
  return typeLabel(it.area, it.type);
}

/**
 * A health supply: medicine, or something for the toilet and clean hands. Its own short form: what it is, how much, where, its date,
 * and for the few things that are counted, the figures from the household's own pack. No photo is read and nothing is looked up:
 * what a household keeps for its health stays on its own devices. opts.after: where to go back to once the form is closed.
 */
function openHealthItem(id, preset, opts) {
  const s = S.settings, orig = id ? S.items.find(x => x.id === id) : null, isNew = !orig, o = opts || {};
  const KINDS = HEALTH_AREAS.flatMap(a => areaOf(a).types.map(t => ({ ...t, area: a, key: a + ':' + t.id })));
  const v = Object.assign({ area: 'hygiene', type: '', name: '', location: homeLoc(), qty: 1, cap: '', perDay: '', bestBefore: '', restock: '', cold: false, vital: false, maxDay: '', seeDays: '', forKids: false, makesMl: '' },
    orig ? JSON.parse(JSON.stringify(orig)) : {}, preset || {});
  for (const k of ['qty', 'cap', 'perDay', 'maxDay', 'seeDays', 'makesMl']) if (v[k] === null || v[k] === undefined) v[k] = '';
  if (!KINDS.some(k => k.area === v.area && k.id === v.type)) v.type = v.area === 'medical' ? 'daily' : 'toiletbag';
  const kind = () => KINDS.find(k => k.area === v.area && k.id === v.type), daily = () => v.area === 'medical' && v.type === 'daily';
  // A daily medicine is counted in the doses held, which run down by themselves: the form opens on what is left today.
  const part = orig && orig.area === 'medical' && orig.type === 'daily' ? (medGroupsNow().find(x => x.key === medKey(orig.name)) || { parts: [] }).parts.find(x => x.id === orig.id) : null;
  let doses = part ? Math.round(part.doses * 10) / 10 : orig && daily() ? (C.num(orig.qty) || 0) * (C.num(orig.cap) || 0) : '', err = '';
  const nextName = () => { const used = live().filter(i => i.area === 'medical' && i.type === 'daily').map(i => medKey(i.name)); for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') if (!used.includes('medicine ' + c.toLowerCase())) return 'Medicine ' + c; return 'Medicine'; };
  const F = (fid, label, value, attrs, hint) => `<label class="f">${label}<input id="${fid}" value="${esc(val(value))}" ${attrs || ''}>${hint ? `<small>${hint}</small>` : ''}</label>`;
  const N = (fid, label, value, hint) => F(fid, label, value, 'type="number" inputmode="decimal" step="any" min="0"', hint);
  const CK = (fid, label, on) => `<label class="c"><input id="${fid}" type="checkbox"${on ? ' checked' : ''}><span>${label}</span></label>`;
  const get = fid => { const e = $('#' + fid, dlg); return e ? (e.type === 'checkbox' ? e.checked : e.value) : undefined; };
  const collect = () => {
    const take = (k, fid) => { const x = get(fid); if (x !== undefined) v[k] = x; };
    take('name', 'h-name'); take('location', 'h-loc'); take('bestBefore', 'h-bb'); take('qty', 'h-qty'); take('cap', 'h-cap'); take('perDay', 'h-perday'); take('restock', 'h-restock');
    take('vital', 'h-vital'); take('cold', 'h-cold'); take('maxDay', 'h-maxday'); take('seeDays', 'h-seedays'); take('forKids', 'h-kids'); take('makesMl', 'h-makes');
    const d = get('h-doses'); if (d !== undefined) doses = d;
  };
  const paint = () => {
    const T = kind(), med = v.area === 'medical', d = daily(), tdy = today();
    const groups = HEALTH_AREAS.map(a => `<optgroup label="${esc(areaOf(a).name)}">${KINDS.filter(k => k.area === a && (!k.old || (k.id === v.type && a === v.area))).map(k => opt(k.key, k.label, v.area + ':' + v.type)).join('')}</optgroup>`).join('');
    const since = orig && d && orig.countedAt && orig.countedAt < tdy ? orig.countedAt : '';
    const extra = d ? `<div class="grid2">${N('h-doses', 'Doses you hold now', doses)}${N('h-perday', 'Doses a day', v.perDay)}</div>
        <p class="note">${since ? `Counted on ${esc(fdate(since))}. The app has taken the doses of each day off since. Correct the figure if it is not what you hold.` : 'The app counts the doses down by itself from today. Count again when you restock.'}</p>
        <div class="grid2"><label class="f">Next restock<input id="h-restock" type="date" value="${esc(v.restock || '')}"><small>When you next collect or buy it.</small></label></div>
        ${CK('h-vital', 'Dangerous to miss, even for a day', v.vital)}${CK('h-cold', 'Needs to be kept cold', v.cold)}`
      : med && v.type === 'fever' ? `<div class="grid2">${N('h-qty', 'Packs', v.qty)}${N('h-cap', 'Doses in one pack', v.cap)}</div>
        <div class="grid2">${N('h-maxday', 'Most doses in a day', v.maxDay, 'From the pack.')}${N('h-seedays', 'See a doctor after (days)', v.seeDays, 'From the pack.')}</div>
        ${CK('h-kids', 'Made for children', v.forKids)}<p class="note">The app gives no doses. These two figures, copied from your own pack, let it work out whether you hold enough for everyone.</p>`
      : med && v.type === 'ors' ? `<div class="grid2">${N('h-qty', 'Packs', v.qty)}${N('h-cap', 'Sachets in one pack', v.cap)}</div>${N('h-makes', 'One sachet makes (mL)', v.makesMl, 'From the pack: the water one sachet is mixed into.')}`
      : T.count ? `<div class="grid2">${N('h-qty', 'Packs', v.qty)}${N('h-cap', `${T.count} in one pack`, v.cap)}</div>` : N('h-qty', 'How many you have', v.qty);
    const KI = KT.KITS.find(k => k.s && k.s[0] === v.area && k.s[1] === v.type);
    const caution = med && v.type === 'fever' && HS().dengue !== 'no' ? 'Where dengue occurs, paracetamol is the one to use for a fever. Not aspirin, not ibuprofen.' : KI && KI.who ? KI.who : '';
    dlg.innerHTML = `<form class="dlg" id="health-form" novalidate>
      <div class="dlg-head"><h2>${isNew ? (o.add ? 'Add item' : 'Add a health supply') : 'Health supply'}</h2><button class="btn small" type="button" data-x="close">Close</button></div>
      ${o.add ? `<label class="f">Area<select id="h-area">${UI_AREAS.map(x => `<option value="${x.id}"${x.id === 'health' ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>` : ''}
      <label class="f">What it is<select id="h-kind">${groups}</select></label>
      ${F('h-name', 'Name', v.name, `maxlength="60" placeholder="${esc(d ? nextName() : T.label)}"`, d ? 'No real name is needed. The app never asks what a medicine is for.' : '')}
      ${extra}${caution ? `<div class="banner warn hk-caution"><span>${esc(caution)}</span></div>` : ''}
      <div class="grid2"><label class="f">Where it is kept<select id="h-loc">${s.locations.map(l => opt(l, l, v.location)).join('')}</select></label>
        <label class="f">${med ? 'Expiry date' : 'Best before, if it has one'}<input id="h-bb" type="date" value="${esc(v.bestBefore || '')}"></label></div>
      <div id="h-err">${err ? `<div class="banner bad"><span>${esc(err)}</span></div>` : ''}</div>
      <p class="note">Health supplies stay on your household’s own devices. No photo is read, and nothing here is sent to an online AI.</p>
      <div class="dlg-foot">${isNew ? '' : '<button class="btn danger small" type="button" data-x="del">Delete</button>'}<button class="btn primary grow" type="submit">Save</button>${isNew && o.add ? '<button class="btn small" type="button" data-x="savenext">Save,<br>add next</button>' : ''}</div></form>`;
  };
  const save = async again => {
    collect();
    const T = kind(), d = daily(), tdy = today(), name = String(v.name || '').trim() || (d ? nextName() : T.label), qty = d ? 1 : C.num(v.qty), cap = d ? C.num(doses) : T.count ? C.num(v.cap) : null;
    err = d && !(C.num(v.perDay) > 0) ? 'Enter the doses taken a day.' : d && (cap === null || cap < 0) ? 'Enter the doses you hold now. Nought is an answer.' : !d && (qty === null || qty < 0) ? 'Enter how many you have.' : '';
    if (err) return paint();
    const item = { ...(orig ? orig : blankItem({})), area: v.area, type: v.type, category: '', name, location: v.location, qty: round3(qty), cap: cap === null ? null : round3(cap), perDay: d ? C.num(v.perDay) : null, bestBefore: v.bestBefore || '', confirmed: true };
    if (d || !orig || item.qty !== orig.qty || item.cap !== orig.cap) item.countedAt = tdy;
    for (const k of ['restock', 'refill', 'cold', 'vital', 'maxDay', 'seeDays', 'forKids', 'makesMl']) delete item[k];
    if (d) { if (v.restock) item.restock = v.restock; if (v.vital) item.vital = true; if (v.cold) item.cold = true; }
    if (v.area === 'medical' && v.type === 'fever') { if (C.num(v.maxDay) > 0) item.maxDay = C.num(v.maxDay); if (C.num(v.seeDays) > 0) item.seeDays = C.num(v.seeDays); if (v.forKids) item.forKids = true; }
    if (v.area === 'medical' && v.type === 'ors' && C.num(v.makesMl) > 0) item.makesMl = C.num(v.makesMl);
    // The other packs of the same medicine are set to what they hold today, so that the count of them all starts from the same day.
    const others = d ? medGroupsNow().find(x => x.key === medKey(name)) : null, sibs = others ? others.parts.filter(p => p.id !== item.id) : [];
    const ok = await guard(async () => {
      for (const p of sibs) { const it = live().find(x => x.id === p.id); if (it && (it.countedAt !== tdy || C.num(it.qty) !== 1 || C.num(it.cap) !== round3(p.doses))) await commit({ ...it, qty: 1, cap: round3(p.doses), countedAt: tdy }, 'EDIT', 0); }
      await commit(item, orig ? 'EDIT' : 'ADD', orig ? round3(item.qty - (C.num(orig.qty) || 0)) : item.qty);
    });
    if (!ok) return;
    S.lastLoc = item.location;
    dlg.close();
    if (!o.after) refresh();
    if (o.add) toast(again ? `Saved ${item.name}. Add the next one.` : 'Saved.');
    if (again) openHealthItem(null, { area: item.area, type: item.type }, { add: true });
  };
  openDlg(() => {
    dlgCleanup = () => { if (o.after) setTimeout(o.after, 0); };
    paint();
    dlg.onchange = e => {
      if (e.target.id === 'h-area') { if (e.target.value !== 'health') { const to = e.target.value; dlg.close(); openItem(null, null, to); } return; }
      if (e.target.id !== 'h-kind') return;
      collect();
      const [a, t] = e.target.value.split(':'), was = daily();
      v.area = a; v.type = t;
      if (daily() && !was) doses = '';
      paint();
    };
    dlg.oninput = () => { if (err) { err = ''; const box = $('#h-err', dlg); if (box) box.innerHTML = ''; } };
    dlg.onsubmit = e => { e.preventDefault(); save(); };
    dlg.onclick = async e => {
      const b = e.target.closest('[data-x]');
      if (!b) return;
      if (b.dataset.x === 'close') return dlg.close();
      if (b.dataset.x === 'savenext') return save(true);
      if (b.dataset.x === 'del' && orig) {
        if (!(await ask(`Remove "${orig.name}" from your supplies?`, 'Remove', true))) return;
        await guard(() => commit({ ...orig, deleted: true, qty: 0, thumb: '' }, 'DELETE', -(C.num(orig.qty) || 0)));
        dlg.close();
        if (!o.after) refresh();
      }
    };
  });
}

// ---------- medical cards ----------
// A card for a clinic or a rescuer to read: conditions, allergies, medicines, blood type, who to call. Optional, one for each
// person, and no number in the app uses it. A card is kept on this phone only, in the browser's own storage: outside the synced
// data and outside backup files. Its owner may choose to share it with the household's devices; then it travels with the settings,
// through the same encrypted sync, and is in backups. It is never sent to an online AI.
const CARD_KEY = 'prep.cards', BLOOD = ['', 'A+', 'A−', 'B+', 'B−', 'AB+', 'AB−', 'O+', 'O−'];
const CARD_FIELDS = [['blood', 'Blood type'], ['allergies', 'Allergies'], ['conditions', 'Conditions'], ['meds', 'Medicines and doses'], ['doctor', 'Doctor or clinic'], ['contact', 'Who to call'], ['notes', 'Notes']];
const cardsLocal = () => { try { const x = JSON.parse(localStorage.getItem(CARD_KEY) || '[]'); return Array.isArray(x) ? x : []; } catch (e) { return []; } };
const cardsShared = () => (Array.isArray(S.settings.cards) ? S.settings.cards : []);
const cardsAll = () => [...cardsShared().map(c => ({ ...c, shared: true })), ...cardsLocal().map(c => ({ ...c, shared: false }))];
/** Keeps a card: on this phone, or with the household's settings when it is shared. A card is in one place only. Returns whether it was kept. */
async function cardKeep(card, shared, gone) {
  const c = { ...card, updated: today() }; delete c.shared;
  const loc = cardsLocal().filter(x => x.id !== c.id), wasShared = cardsShared().some(x => x.id === c.id), sh = cardsShared().filter(x => x.id !== c.id);
  if (!gone) (shared ? sh : loc).push(c);
  try { if (loc.length) localStorage.setItem(CARD_KEY, JSON.stringify(loc)); else localStorage.removeItem(CARD_KEY); }
  catch (e) { if (!shared && !gone) { toast('This phone would not keep the card. Its storage is blocked or full.'); return false; } }
  if (shared || wasShared) { if (sh.length) S.settings.cards = sh; else delete S.settings.cards; await guard(saveSettings); }
  return true;
}
/** A card on paper: only the card is printed, in black on white. */
function printCard(c) {
  let box = document.getElementById('printbox');
  if (!box) { box = document.createElement('div'); box.id = 'printbox'; document.body.appendChild(box); }
  box.innerHTML = `<h1>Medical card</h1><h2>${esc(c.name || '')}</h2><table>${CARD_FIELDS.map(([k, label]) => (String(c[k] || '').trim() ? `<tr><th>${esc(label)}</th><td>${esc(c[k]).replace(/\n/g, '<br>')}</td></tr>` : '')).join('')}</table><p>Updated ${esc(fdate(c.updated || today()))}</p>`;
  document.body.classList.add('print-card');
  const off = () => { document.body.classList.remove('print-card'); box.innerHTML = ''; window.removeEventListener('afterprint', off); };
  window.addEventListener('afterprint', off);
  try { window.print(); } catch (e) { off(); toast('This device cannot print from here.'); }
}
/** The medical cards: the list, and one card to fill in. opts.after: where to go back to once the sheet is closed. */
function openCards(opts) {
  const o = opts || {};
  let cur = null, err = '';
  const list = () => {
    const all = cardsAll();
    dlg.innerHTML = `<div class="dlg"><div class="dlg-head"><h2>Medical cards</h2><button class="btn small" type="button" data-x="close">Close</button></div>
      <p class="note">For a clinic or a rescuer to read: conditions, allergies, medicines, blood type. One for each person, and only if you want one. No number in the app uses it.</p>
      ${all.length ? `<div class="jsum">${all.map(c => `<button type="button" data-card="${esc(c.id)}" aria-label="${esc(c.name || 'A card')}: open"><span class="k">${esc(c.name || 'A card')}</span><span class="v">${c.shared ? 'Shared with your household' : 'On this phone only'}</span><i aria-hidden="true">›</i></button>`).join('')}</div>` : '<p class="empty">No cards yet.</p>'}
      <div class="actions start"><button class="btn primary" type="button" data-x="new">Add a card</button></div>
      <p class="note">A card stays on this phone, outside sync and outside backup files, unless you share it with your household. It is never sent to an online AI. The app cannot show it on a locked phone, so print one for your papers.</p></div>`;
  };
  const form = () => {
    const c = cur, T = (k, label, rows) => `<label class="f">${label}<textarea id="mc-${k}" rows="${rows}" maxlength="600">${esc(c[k] || '')}</textarea></label>`;
    dlg.innerHTML = `<form class="dlg" id="card-form" novalidate><div class="dlg-head"><h2>${c.isNew ? 'New medical card' : 'Medical card'}</h2><button class="btn small" type="button" data-x="back">Back</button></div>
      <div class="grid2"><label class="f">Whose card it is<input id="mc-name" maxlength="60" value="${esc(c.name || '')}" placeholder="A name, or “Me”"></label>
        <label class="f">Blood type<select id="mc-blood">${BLOOD.map(b => opt(b, b || 'Not known', c.blood || '')).join('')}</select></label></div>
      ${T('allergies', 'Allergies', 2)}${T('conditions', 'Conditions', 2)}${T('meds', 'Medicines and doses', 3)}
      <div class="grid2"><label class="f">Doctor or clinic<input id="mc-doctor" maxlength="120" value="${esc(c.doctor || '')}"></label><label class="f">Who to call<input id="mc-contact" maxlength="120" value="${esc(c.contact || '')}"></label></div>
      ${T('notes', 'Notes', 2)}
      <label class="c"><input id="mc-share" type="checkbox"${c.shared ? ' checked' : ''}><span>Share it with my household’s devices</span></label>
      <p class="note">${S.sync.code ? 'Shared, it travels through your encrypted sync and is in backup files.' : 'Shared, it is kept with your settings and is in backup files. With sync on, it reaches your other devices.'} Not shared, it stays on this phone only.</p>
      <div id="mc-err">${err ? `<div class="banner bad"><span>${esc(err)}</span></div>` : ''}</div>
      <div class="dlg-foot">${c.isNew ? '' : '<button class="btn danger small" type="button" data-x="del">Delete</button>'}<button class="btn small" type="button" data-x="print">Print</button><button class="btn primary grow" type="submit">Save</button></div></form>`;
  };
  const read = () => { const g = k => ($('#mc-' + k, dlg) || {}).value || ''; Object.assign(cur, { name: g('name').trim(), blood: g('blood'), shared: !!($('#mc-share', dlg) || {}).checked }); for (const [k] of CARD_FIELDS.slice(1)) cur[k] = g(k).trim(); };
  openDlg(() => {
    dlgCleanup = () => { if (o.after) setTimeout(o.after, 0); else if (S.view === 'state') render(); };
    list();
    dlg.onsubmit = async e => {
      e.preventDefault(); read();
      if (!cur.name) { err = 'Say whose card it is.'; return form(); }
      const c = { ...cur }; delete c.isNew;
      if (await cardKeep(c, cur.shared)) { cur = null; err = ''; list(); toast(c.shared ? 'Card saved, and shared with your household.' : 'Card saved on this phone.'); }
    };
    dlg.onclick = async e => {
      const row = e.target.closest('[data-card]');
      if (row) { const c = cardsAll().find(x => x.id === row.dataset.card); if (c) { cur = { ...c }; err = ''; form(); } return; }
      const b = e.target.closest('[data-x]');
      if (!b) return;
      const x = b.dataset.x;
      if (x === 'close') return dlg.close();
      if (x === 'new') { cur = { id: uid(), isNew: true, name: '', shared: false }; err = ''; return form(); }
      if (x === 'back') { cur = null; return list(); }
      if (x === 'print') { read(); return printCard(cur); }
      if (x === 'del') { await cardKeep(cur, false, true); cur = null; list(); toast('Card deleted.'); }
    };
  });
}

// ---------- the loadout ----------
/** What an operator is called: the name the household gave, or its number. An operator is one adult of the household. */
const opName = i => String((S.settings.opNames || [])[i] || '').trim() || `Operator ${i + 1}`;
/**
 * The household's loadouts (js/loadout.js): a kit for each adult, read from the pieces they carry and from their ticks, and where
 * the household stands as a whole: its goals, the set every adult holds, and its least equipped adult. An adult with no list of
 * their own takes what the household once said it carries every day. A piece carries its own rung. Cash, papers and medicine are
 * held by a tick and take the rung chosen for them. A tourniquet fills its slot once practice with it, or a bleeding-control class,
 * is logged and in date: one put on wrong often fails. An amateur radio counts with or without a licence: the law only warns.
 * All three are logged with the classes.
 */
function loadoutNow() {
  const s = S.settings, n = adultsN(), certs = PROOF.read(s.proof, 0, today()).skills.filter(k => k.fresh), trained = certs.some(k => PROOF.TQ.includes(k.kind)), licensed = certs.some(k => k.kind === 'radio');
  const gear = Array.from({ length: n }, () => ({}));      // for each adult: { thing: [the pieces carried for it] }
  for (const it of live()) if (isCarried(it)) (gear[it.op][it.lo] = gear[it.op][it.lo] || []).push(it);
  const ticks = tickLists(), rungs = tickRungs(), dates = tickDates();
  // What each adult holds, thing by thing: their pieces, and for cash, papers and medicine a stand-in that carries the tier chosen
  // and, where one was given, the day the thing is good until with the day that was said.
  // A piece stands where its facts put it, when that is above what its owner said; and a slot's pieces are read together.
  const held = gear.map((g, i) => { const mine = Object.fromEntries(Object.entries(g).map(([t, ps]) => [t, standOf(t, ps).map((e, k) => (e.by === 'facts' || e.by === 'pair' ? { ...ps[k], rung: e.rung.id } : ps[k]))]));
    for (const t of LO.TICKS) if (ticks[i].includes(t)) { const d = dates[i][t]; mine[t] = [{ tick: true, rung: rungs[i][t] || '', ...(d ? { bestBefore: d.by, createdAt: d.at } : {}) }]; }
    return mine; });
  const core = { meds: medsNow().applies }, kits = held.map((m, i) => LO.kit(ticks[i], m, { class: trained, licence: licensed }, core));
  return { ...LO.squad(kits), kits, held, trained, licensed, gear };
}
/** A thing of the loadout as it is called in a list: light, power, first-aid kit. */
const loName = id => LO.ladder(id).name.toLowerCase();
/**
 * The notes of one slot for one operator (js/loadout.js): [{ id, name, text, mine, note, src, warn, done, act }]. text holds in any
 * country. note is the line of the country the phone's clock is set to, when the app has read that country's rule. mine is what the
 * operator's own pieces say: a power bank's Wh against the airline's line. warn: something carried needs a look. done: what a tier
 * waited for is logged. act: what to log, when it is not.
 */
/**
 * What each piece of one slot stands on: { rung, by }. by 'said' is its owner's word, 'facts' what a page states, when that is
 * higher, and 'pair' the one rung that takes two pieces (an escape hood with a reusable half mask), which neither holds alone.
 */
function standOf(thing, pieces) {
  const each = pieces.map(p => GR.carried(thing, p)), tog = GR.together(thing, pieces.map((p, k) => (each[k].by === 'facts' ? { ...p, rung: each[k].rung.id } : p)));
  return pieces.map((p, k) => { const r = LO.rungOf(thing, tog[k].rung); return r && r.tier > (each[k].rung ? each[k].rung.tier : LO.BASIC) ? { rung: r, by: 'pair' } : each[k]; });
}
function loFlags(thing, i, lo) {
  const region = phoneRegion(), pieces = (lo.gear[i] || {})[thing] || [];
  return LO.flagsOf(thing).map(f => {
    const F = LO.FLAGS[f.id], by = LO.flagNote(f.id, region), o = { id: f.id, name: F.name, text: F.text, mine: '', note: by ? by.text : '', src: (by && by.src) || F.src || null, warn: false, done: false, act: '' };
    // A tourniquet waits for practice or a class; an amateur radio counts with no licence. A piece carried on a rung the note
    // is about marks the slot for a look until the practice, the class or the licence is logged.
    const flagged = () => pieces.some(p => { const r = GR.carried(thing, p).rung || {}; return r.flag === f.id || r.needs === f.id; });
    if (f.id === 'class') { o.done = lo.trained; if (o.done) { o.text = 'Practice with your tourniquet, or a bleeding-control class, is in date.'; o.src = null; /* the study backs the warning, and the warning is gone */ } else { o.act = 'Log practice'; o.warn = flagged(); } }
    if (f.id === 'licence') { o.done = lo.licensed; if (o.done) o.text = 'A radio licence is in date.'; else { o.act = 'Log a licence'; o.warn = flagged(); } }
    if (f.id === 'flight' && pieces.length) {
      const fl = LO.flight(pieces);
      o.warn = fl.over > 0 || fl.many;
      o.mine = [fl.over ? `${fl.over === fl.n ? 'Yours is' : `${fl.over} of yours ${fl.over === 1 ? 'is' : 'are'}`} over ${LO.FLY_WH} Wh: ask the airline before you fly with it.` : fl.near ? `One of yours is close to ${LO.FLY_WH} Wh: read the Wh printed on it.` : fl.known === fl.n ? `What you carry is under ${LO.FLY_WH} Wh.` : '',
        fl.many ? `You carry ${fl.n}: more than ${LO.FLY_MOST}.` : ''].filter(Boolean).join(' ');
    }
    return o;
  });
}
/** What one power bank of 10,000 and of 20,000 mAh gives, in Wh: what a hint counts in when it says how many to add. */
const bankGives = mah => C.whGives({ area: 'power', type: 'powerbank', cap: C.whOfMah(mah) }), BANK10 = bankGives(10000), BANK20 = bankGives(20000);
/** Whether a piece is a power bank: it is recharged, where other pieces are checked. */
const isBank = it => !!it && it.area === 'power' && it.type === 'powerbank';
/** What a piece's own date says, in a few words: "Expired 9 days ago", "Recharge is due in 2 days". u: its upkeep, with the piece (it). */
const upWords = u => { if (!u || !u.kind) return '';
  const d = u.d, ago = plural(-d, 'day'), ahead = plural(d, 'day'), v = isBank(u.it) ? 'Recharge' : 'Check';
  return u.kind === 'expiry' ? (d < 0 ? `Expired ${ago} ago` : d === 0 ? 'Expires today' : `Expires in ${ahead}`) : d < 0 ? `${v} was due ${ago} ago` : d === 0 ? `${v} is due today` : `${v} is due in ${ahead}`; };
/** The one thing to do about a piece that needs a look. */
const upAct = u => (u.it.tick ? 'New date' : u.kind === 'check' ? (isBank(u.it) ? 'Charged today' : 'Checked today') : 'Replace');
/** A condition in a few words, for a tile with no date to speak of. */
const COND_SAY = { expired: 'past its date', due: 'a check is overdue', soon: 'due soon', ready: 'in order', none: 'carried, nothing to keep up', empty: 'empty', waits: 'waits' };
/** How many of a condition bar's five marks are lit: none once the date has passed, and at least one before it. */
const condN = u => (u.d < 0 ? 0 : Math.max(1, Math.ceil(u.share * 5)));
/** What a change to a loadout earned, for the toast: a set made whole, or the last slot filled. Empty when neither. */
const loEarned = (was, now) => (now.grade.set > was.grade.set ? ` ${LO.setName(now.grade.set)} complete.` : '') + (now.coverage.filled >= now.coverage.of && was.coverage.filled < was.coverage.of ? ' Fully slotted.' : '');
const adultsN = () => Math.max(1, Math.round(C.num(S.settings.adults) || 1));
/**
 * Whether an item is a piece of someone's loadout: it names the adult who carries it (op) and the thing of the loadout it fills (lo).
 * It is still kept with the household's gear at home, and counts there like everything else at hand. An item in a grab bag, a
 * vehicle or a safe house belongs to that place and is not carried, whatever it says.
 */
const isCarried = it => !!it && Number.isInteger(it.op) && it.op >= 0 && it.op < adultsN() && !!LO.ladder(it.lo) && !LO.isTick(it.lo) && (C.num(it.qty) || 0) > 0 && !PLACE_KINDS.includes(kindOf(it.location));
// What fills each thing of a loadout: tiles of the gear catalogue (js/gear.js), in the order they are offered for a new piece.
// A power bank and a small bottle of water are items of their own areas, so they are matched by what they are.
const LO_TILES = { light: [['light', 'torch'], ['light', 'headlamp'], ['light', 'lantern'], ['light', 'solarlight']], water: [['water', 'bottle']], mask: [['aid', 'masks']], whistle: [['comms', 'whistle']],
  gloves: [['tools', 'workgloves']], eyes: [['tools', 'eyewear']], shoes: [['carry', 'shoes']], outfit: [['shelter', 'outfit'], ['shelter', 'poncho']], tool: [['tools', 'multitool']], lighter: [['cook', 'lighter']],
  hat: [['shelter', 'hat']], neck: [['shelter', 'neckwrap']], bag: [['carry', 'backpack']], watch: [['tools', 'watch']], radio: [['comms', 'radio'], ['comms', 'walkie']], pen: [['comms', 'pen']], tq: [['aid', 'firstaid'], ['aid', 'tourniquet']] };
const loTiles = thing => (LO_TILES[thing] || []).map(([cap, key]) => GEAR.CATALOG[cap].find(t => t.key === key)).filter(Boolean);
/** Whether a logged item can fill a thing of the loadout. */
const loFits = (thing, it) => (thing === 'power' ? it.area === 'power' && it.type === 'powerbank' : thing === 'light' ? it.area === 'power' && it.type === 'light'      // any light: an older one has no kind
  : loTiles(thing).some(t => GEAR.ofTile(it, t)) || (thing === 'water' && it.area === 'water' && ['drinking', 'filled', ''].includes(it.type || '') && (C.num(it.cap) || 0) > 0 && C.num(it.cap) <= 2));
/** The thing of a loadout a piece fills when it is carried every day, or '' when it has no slot there. */
const carryThing = it => { const L = LO.LADDERS.find(l => !LO.isTick(l.id) && loFits(l.id, it)); return L ? L.id : ''; };
/** Pieces kept at home that could fill a thing of a loadout and are carried by nobody yet, oldest first. */
const loCands = thing => live().filter(it => loFits(thing, it) && !isCarried(it) && (C.num(it.qty) || 0) > 0 && !PLACE_KINDS.includes(kindOf(it.location))).sort((p, q) => String(p.createdAt || '').localeCompare(String(q.createdAt || '')) || String(p.name || '').localeCompare(String(q.name || '')));
/** The slots of an adult's loadout that hold no piece yet and that a piece at home could fill: [{ thing, L, list }], in the loadout's order. */
function loFill(i) { const gear = loadoutNow().gear[i] || {}; return LO.LADDERS.filter(L => !LO.isTick(L.id) && !(gear[L.id] || []).length).map(L => ({ thing: L.id, L, list: loCands(L.id) })).filter(x => x.list.length); }
/** A logged piece as a row to pick: its picture, what it is, where it is kept. */
const pickLine = it => `<li class="row"><button class="row-main" type="button" data-pick="${esc(it.id)}" aria-label="${esc(pieceTitle(it))}, kept at ${esc(it.location || 'home')}. Carry it.">${it.thumb ? `<img class="thumb" alt="" src="${esc(it.thumb)}">` : `<span class="thumb a-${esc(it.area)}">${pieceIcon(it)}</span>`}
          <span class="row-text"><span class="nm">${esc(pieceTitle(it))}</span><span class="mt">${esc([GEAR.isGear(it) && GEAR.identified(it) ? it.name : '', it.location, (C.num(it.qty) || 0) > 1 ? `1 of ${n1(it.qty)}` : ''].filter(Boolean).join(' · '))}</span></span></button></li>`;
/** Who can carry a piece, as [value, label] for each adult. The one this phone belongs to, or the only one, reads "On me". */
const carryOpts = () => Array.from({ length: adultsN() }, (_, i) => ['op:' + i, adultsN() === 1 || S.me === i ? 'On me' : `On ${opName(i)}`]);
/**
 * A count split over places, worked out for saving. parts: { place or 'op:<i>': how many }. Returns { total, base, moves, ops, list }:
 * the lot is saved at base, moves go from there to the other places, and each adult in ops carries one. A carried piece is kept at
 * home, so home is the base whenever anyone carries one. list is [value, n, label] of the parts that hold any, in the order shown.
 */
function splitPlan(parts, canCarry) {
  const locs = S.settings.locations, labels = Object.fromEntries(carryOpts()), home = homeLoc();
  const list = locs.map(l => [l, Math.max(0, Math.round(C.num((parts || {})[l]) || 0)), l])
    .concat(canCarry ? carryOpts().map(([v]) => [v, Math.min(1, Math.max(0, Math.round(C.num((parts || {})[v]) || 0))), labels[v]]) : []).filter(p => p[1] > 0);
  const ops = list.filter(p => carryOp(p[0]) !== null).map(p => carryOp(p[0])), at = list.filter(p => carryOp(p[0]) === null);
  const base = ops.length || at.some(p => p[0] === home) ? home : at.length ? at[0][0] : home;
  return { total: list.reduce((n, p) => n + p[1], 0), base, moves: at.filter(p => p[0] !== base).map(p => ({ to: p[0], qty: p[1] })), ops, list };
}
/** The steppers of a split: one row for each place, and one for each adult who could carry a piece. attr marks whose they are. */
const splitHTML = (parts, canCarry, attr) => { const P = splitPlan(parts, canCarry), n = v => (P.list.find(p => p[0] === v) || [0, 0])[1];
  return `<div class="splitrows">${S.settings.locations.map(l => [l, l]).concat(canCarry ? carryOpts() : []).map(([v, l]) => `<div class="cf-q"><span class="mono">${esc(l)}</span><div class="jstepper"><button class="btn" type="button" data-x="sless" data-v="${esc(v)}"${attr} aria-label="One fewer: ${esc(l)}">−</button><b>${n(v)}</b><button class="btn" type="button" data-x="smore" data-v="${esc(v)}"${attr} aria-label="One more: ${esc(l)}">+</button></div></div>`).join('')}
    <p class="note">${P.total} in all. A step up takes one from ${esc((parts || {})._from || homeLoc())}.${canCarry ? ' A person carries one.' : ''}</p><div class="actions start"><button class="btn small" type="button" data-x="unsplit"${attr}>Keep them in one place</button></div></div>`; };
/**
 * One step of a split's stepper. The count stays what it was: a step up on a place takes one from the place the lot started in
 * (parts._from), and a step down gives it back. On that place itself, or once it is empty, a step changes the count.
 */
const splitStep = (parts, v, up) => {
  const n = k => Math.max(0, Math.round(C.num(parts[k]) || 0)), from = parts._from, cur = n(v), cap = carryOp(v) !== null ? 1 : Infinity;
  if (up && cur >= cap) return parts;
  if (!up && cur <= 0) return parts;
  parts[v] = cur + (up ? 1 : -1);
  if (from && v !== from) { if (up && n(from) > 0) parts[from] = n(from) - 1; else if (!up) parts[from] = n(from) + 1; }
  return parts;
};
/** Gear can be carried whether or not a loadout has a slot for it: a money belt, a pouch, a second knife. Supplies are not carried this way. */
const canCarry = it => !!it && (!!carryThing(it) || GEAR.isGear(it) || it.area === 'kit');
/** Carried by an adult, and in no slot: shown under that adult's loadout as also carried. */
const isWorn = it => !!it && !it.deleted && Number.isInteger(it.op) && it.op >= 0 && it.op < adultsN() && !LO.ladder(it.lo) && (C.num(it.qty) || 0) > 0 && !PLACE_KINDS.includes(kindOf(it.location));
/** Puts one of a piece on an adult with no slot for it. Of several, one is carried and the others stay. Returns the id of the carried one. */
async function wear(id, i) {
  const it = live().find(x => x.id === id), q = it ? C.num(it.qty) || 0 : 0;
  if (!it || q <= 0) return '';
  const as = { op: i, lo: '', rung: '' };
  let got = it.id;
  if (q > 1) { got = uid(); await commit({ ...it, qty: round3(q - 1) }, 'MOVE', -1); await commit({ ...it, ...as, id: got, qty: 1, createdAt: nowISO() }, 'MOVE', 1); }
  else await commit({ ...it, ...as }, 'EDIT', 0);
  return got;
}
/** Carries one of a piece: into its slot when a loadout has one for it, and beside the loadout when it has none. */
const carryIt = (id, i) => { const it = live().find(x => x.id === id), thing = it ? carryThing(it) : ''; return thing ? equip(id, i, thing) : wear(id, i); };
const carryOp = v => (/^op:\d+$/.test(String(v)) && Number(String(v).slice(3)) < adultsN() ? Number(String(v).slice(3)) : null);
/** The pieces offered when a new one is added for a thing: { label, icon, set }. Two at most, the ones most often carried. */
const loNew = thing => (thing === 'power' ? TEMPLATES.power.map(t => ({ label: t.label, icon: AREA_ICON.power, set: { area: 'power', ...t.set } })) : loTiles(thing).slice(0, 2).map(t => ({ label: t.label, icon: t.icon, set: t.set })));
const pieceTitle = it => (GEAR.isGear(it) ? GEAR.title(it) : String(it.name || '').trim() || 'Unnamed');
const pieceIcon = it => (it.area === 'kit' || GEAR.isGear(it) ? gearIcon(it) : areaIcon(it.area));
// Where each slot sits on the figure (in its 96 by 364 box), and which side its pane is on, top to bottom.
// The loadout on the page. What is worn sits beside the figure, tied to its place on the body: [thing, side, top], the side -1 for
// the left of the stage and 1 for the right, the top in the stage's own units. What is in the pockets and in the day bag sits in a
// tray each, under the figure. The stage is drawn 358 wide and scales.
const LO_WORN = [['hat', -1, 8], ['eyes', -1, 74], ['bag', -1, 140], ['outfit', -1, 206], ['gloves', -1, 272], ['mask', 1, 26], ['neck', 1, 92], ['watch', 1, 188], ['shoes', 1, 288]];
// The everyday carry on the body. Each thing is tied to where it rides: what is in the pockets on one side, what is in the day bag
// on the other. The points are on the figure's own scale (x from its centre line, for a body 65 wide at the half; y from the crown):
// a chest pocket, a hip pocket and a back pocket; then the pack, from its top down to its side pocket.
const EDC_AT = { power: [-18, 118], light: [-24, 200], cash: [-30, 228], papers: [18, 96], meds: [23, 126], tq: [27, 158], water: [32, 196] };
const EDC_ORDER = ['power', 'light', 'cash', 'papers', 'meds', 'tq', 'water'];
const EDC_TOPS = n => (n >= 4 ? [44, 126, 208, 290] : [80, 168, 256]);
const LO_STAGE = { w: 358, h: 436, box: 54, pad: 8, cx: 179, sc: .9, fy: 384 - FIG.SOLE * .9 };
/** A glyph of the loadout (js/glyphs.js): a filled shape, where the app's own icons are lines. */
const glyph = k => `<svg class="gl" viewBox="0 0 512 512" aria-hidden="true"><path d="${GLYPH[k]}"/></svg>`;
/** The mark of a set: a shield with a chevron for each set held, and an empty shield before the first. */
const crest = t => `<svg class="cr" viewBox="0 0 34 38" aria-hidden="true"><path class="cr-s" d="M17 1.5 32 7v13c0 8-6 13.5-15 16.500C8 33.500 2 28 2 20V7z"/>${Array.from({ length: Math.max(0, t - 1) }, (_, k) => `<path class="cr-v" d="M9.500 ${(15 + k * 5.5 - (t - 2) * 2.75).toFixed(2)}l7.500 4.500 7.500-4.500"/>`).join('')}</svg>`;

// ---------- proof ----------
/** The household's drills and classes against the rank it holds (js/proof.js). passed is given by the ladder itself, which cannot ask for its own rank. */
const proofNow = passed => PROOF.read(S.settings.proof, passed === undefined ? levelNow().passed : passed, today());
const proofRank = d => `${LVL.rankOf(d.level).name}: ${LVL.LEVELS.find(L => L.n === d.level).name.toLowerCase()}`;

/**
 * The ladder, with proof joined to it as extras: shown, worth doing, and waited for by no rank.
 * A drill is offered once its rank is held, one at a time, smallest first. What a drill found stays as a fix until it is ticked.
 * A first-aid class is asked for from Ready to leave. Each extra sits on a thing the rank already asks something of, so no thing's own level waits for it.
 */
function levelChecks() {
  const all = baseChecks(), passed = LVL.assess(all).passed, pr = proofNow(passed), home = homeLoc();
  const add = (n, row) => { all[n] = [...(all[n] || []), row]; };
  for (const x of pr.offered) {
    const d = x.drill;
    add(d.level, { id: 'drill-' + d.id, topic: 'drill', short: d.name, t: d.t, loc: home, opt: true, have: x.fresh ? 1 : 0, of: 1, label: d.title, ok: x.fresh, share: 0, act: 'proof:' + d.id,
      add: d.takes, hint: x.last ? `last run ${fdate(x.at)}` : 'then log what failed', step: (x.last ? `Last run on ${fdate(x.at)}, so it is due again. ` : '') + d.how[0] });
  }
  for (const x of pr.all) {
    if (!x.open.length) continue;
    const d = x.drill, f = x.open[0];
    add(d.level, { id: 'fix-' + d.id, topic: 'fix', short: 'Fixes', t: d.t, loc: home, opt: true, have: x.fixed, of: x.found, unit: 'fixed', label: `Fix what the drill found: ${d.name.toLowerCase()}`, ok: false, share: x.found ? x.fixed / x.found : 0, act: 'proof:' + d.id,
      add: f.text, hint: x.open.length > 1 ? `and ${x.open.length - 1} more` : `from ${fdate(f.at)}`, step: `From the drill on ${fdate(f.at)}: ${f.text}.${x.open.length > 1 ? ` And ${x.open.length - 1} more.` : ''}` });
  }
  // Away from home. A get-home bag is measured for one adult for one day, from what is logged in it: nobody else's share, no pets.
  const items = live(), solo = { ...yardSettings('bare'), adults: 1, kids: {}, dogs: 0, cats: 0 };
  for (const loc of locsOf('gethome')) {
    const r = C.evaluate({ id: 'gethome', name: '', place: 'away', days: 1, ration: 'household', tap: false, grid: false, shops: false, petsAlong: false, locations: [loc] }, items, solo, today(), typeLabel);
    const need = id => r.needs.find(n => n.id === id), day = n => (!n ? 1 : !n.logged ? 0 : Math.min(1, C.cover(n, 1))), line = (n, key) => (n ? n.lines.find(l => l.key === key) : null);
    const lack = l => (l && Number.isFinite(l.have) ? Math.max(0, l.perDay - l.have) : 0), w = need('water'), f = need('food'), p = need('power');
    const wL = Math.max(0, C.num((line(w, 'water') || {}).short) || 0) || lack(line(w, 'water')), kK = lack(line(f, 'kcal')), pWh = lack(line(p, 'power'));
    const lit = items.some(i => i.area === 'power' && i.type === 'light' && i.location === loc), t = 'loc:' + loc, k = '@' + loc, row = o => add(40, { t, loc, opt: true, of: 1, ...o });
    row({ id: 'water' + k, topic: 'water', brief: 'gh-water', short: 'Water', have: day(w), unit: 'day', add: `+ ${n1(wL)} L`, hint: `${Math.ceil(wL / 1.5)} × 1.5 L bottles`, label: `${loc}: a day of water for one person`, ok: day(w) >= 1, share: day(w), act: 'bag:water',
      step: `Put ${n1(wL)} L of drinking water in ${loc}: a day for one person.` });
    row({ id: 'food' + k, topic: 'food', brief: 'gh-food', short: 'Food', have: day(f), unit: 'day', add: kK > 0 ? `+ ${n0(kK)} kcal` : '+ protein', hint: 'ready to eat', label: `${loc}: a day of food for one person`, ok: day(f) >= 1, share: day(f), act: 'bag:food',
      step: kK > 0 ? `Put ${n0(kK)} kcal of food that can be eaten as it is in ${loc}: a day for one person.` : `${loc} holds enough calories, but not enough protein. Add nuts, or canned fish or beans.` });
    row({ id: 'light' + k, topic: 'light', brief: 'gh-light', short: 'A light', have: lit ? 1 : 0, add: '+ a torch or headlamp', label: `${loc}: a light`, ok: lit, share: 0, act: 'bag:light', step: `Put a torch or headlamp in ${loc}.` });
    row({ id: 'power' + k, topic: 'power', brief: 'gh-power', short: 'Phone power', have: day(p), unit: 'day', add: `+ ${n0(pWh)} Wh`, hint: 'one small power bank', label: `${loc}: phone power for a day`, ok: day(p) >= 1, share: day(p), act: 'bag:power',
      step: `Put a power bank in ${loc}: ${n0(pWh)} Wh covers one phone for a day.` });
  }
  // What leads there: the loadout, then a get-home bag. The loadout's first goal is what each adult carries every day. The Essential
  // set is its essentials line, and the goals above it are extra. One goal is offered at a time, each from a rank the household
  // holds, and none of them is waited for.
  const lo = loadoutNow(), GOAL = [
    { gate: 30, id: 'edc', short: 'Everyday carry', label: 'A light, phone power and cash, carried every day', unit: 'carried', lead: 'still to carry' },
    { gate: 40, id: 'edc2', short: 'Loadout: Essential set', label: 'The everyday carry of a loadout, each thing carried', unit: 'carried', lead: 'still to carry' },
    { gate: 50, id: 'edc3', short: 'Loadout: fully slotted', label: 'Every slot of the loadout filled', unit: 'slotted', lead: 'still empty' },
    { gate: 50, id: 'edc4', short: 'Loadout: Rated set', label: 'The everyday carry of a loadout, at Rated', unit: 'rated', lead: 'still below Rated' }];
  for (let n = 0; n < GOAL.length; n++) {
    const G = GOAL[n], g = lo.goals[n];
    if (passed < G.gate || (n && !lo.goals[n - 1].ok)) break;
    const names = g.next.map(loName), who = lo.kits.length > 1 ? `${opName(g.who)}: ` : '';
    add(40, { id: G.id, topic: 'edc', brief: G.id, short: G.short, t: 'you', opt: true, have: g.have, of: g.of, unit: G.unit, label: G.label, ok: g.ok, share: g.have / g.of, act: `loadout:${g.who}`,
      add: names.slice(0, 3).join(', '), hint: g.next.length > 3 ? `and ${g.next.length - 3} more` : '', step: g.next.length ? `${who}${G.lead}: ${names.join(', ')}.` : '' });
  }
  if (passed >= 40 && lo.goals[0].ok) add(40, { id: 'needgh', topic: 'needgh', short: 'A get-home bag', t: 'you', opt: true, have: locsOf('gethome').length ? 1 : 0, of: 1, label: 'A get-home bag, at work or in the car', ok: locsOf('gethome').length > 0, share: 0, act: 'places',
    add: 'One bag, one person, one day', hint: 'kept at work or in the car', step: 'Add a bag you keep at work or in the car as a place, and say it is a get-home bag.' });
  if (S.settings.bagReserve == null && (S.settings.journey || {}).finished && bagStock().length) add(40, { id: 'bagrule', topic: 'bagrule', short: 'Grab bags', t: 'you', opt: true, have: 0, of: 1, label: 'Say what the grab bags are for', ok: false, share: 0, act: 'reserve',
    add: 'A reserve, or counted at home', hint: 'your choice', step: 'Your grab bags hold water, food or power. Say whether it is kept back for leaving, or counted at home as well.' });
  if (passed >= 40) add(40, { id: 'skill', topic: 'skill', short: 'First aid', t: 'you', opt: true, have: pr.trained ? 1 : 0, of: 1, label: 'Someone trained in first aid', ok: pr.trained, share: 0, act: 'proof:skills',
    add: 'A first-aid class', hint: pr.skills.some(k => k.aid) ? 'yours is out of date' : 'one adult is the start', step: pr.skills.some(k => k.aid) ? 'Your first-aid class is out of date. Take it again, and log the new one.' : 'Take a first-aid class, and log it with the date on its certificate. One adult is the start.' });
  return all;
}

/**
 * Drinking water at home as Home shows it, with everything stopped: { days, D (litres a day), gapTo(days) (litres still to add to
 * reach so many days) }, or null when the figure cannot be read. `extra` is water about to be added, counted as if it were at home.
 */
function homeWater(extra) {
  try {
    const all = extra && extra.length ? C.evaluate({ id: 'all-off', name: '', place: 'home', grid: false, tap: false, shops: false, days: READ_MAX, ration: 'household' }, live().concat(extra.map(x => ({ ...x, location: homeLoc() }))), noFill({ ...S.settings, posture: 'bare' }), today(), typeLabel) : stopEval();
    const n = all.needs.find(x => x.id === 'water'), p = n && n.info, st = S.settings;
    if (!p || !(p.D > 0)) return null;
    // To reach a number of days: that many days of drinking, and the day held back, less the drinking water already at home.
    const hold = Math.max(0, C.num(st.reserveDays) ?? 1) * C.peopleOf(st).water * (C.num(st.drinkL) ?? 3), stock = ((p.stock && p.stock.sealed) || 0) + ((p.stock && p.stock.filled) || 0);
    return { days: n.logged ? Math.min(READ_MAX, C.cover(n, READ_MAX)) : 0, D: p.D, gapTo: t => Math.max(0, t * p.D + hold - stock) };
  } catch (e) { return null; }
}
/** The checks behind each level the app can check so far. The 3-day levels are measured at the Bare minimum, a week at Basic, so a level means the same in every household. */
function baseChecks() {
  const s = S.settings, a = (s.situation || {}).answers || {}, items = live(), js = journeyState(), ft = NEED.fit(s), lt = (x => ({ all: x, left: x.filter(y => !y.known).map(y => y.st) }))(laterAll());
  // The same yardstick in every home: Bare minimum, and never less per day than the app's own defaults. A household may plan for more than that, not less.
  const bare = yardSettings('bare');
  const pets = (C.num(s.dogs) || 0) + (C.num(s.cats) || 0);
  // Level 20: dry taps for 3 days, power on. Only water that is in the home counts: no empty containers, no river or pool.
  const wp = WT.plan({ id: 'level-20', place: 'home', grid: true, tap: false, shops: true, days: 3 }, items.filter(i => i.area === 'water' && C.atHome(i, s)), bare, { ...a, containersL: 0, tubL: 0, source: [] }, { pets, target: 3 });
  const hold = Math.max(0, C.num(s.reserveDays) ?? 1) * C.peopleOf(s).water * bare.drinkL, gap = Math.max(0, 3 * wp.D + hold - wp.stock.sealed - wp.stock.filled);
  const wdays = Number.isFinite(wp.drinkDays) ? wp.drinkDays : 3;
  // What is shown is the figure Home shows, with everything stopped (people drink more with no fan), so one number is read in
  // every place. It is never shown above what the rule itself counts, and the litres asked for take that figure to three days.
  const hw = homeWater(), wshow = wp.drinkDays >= 3 ? 3 : hw && hw.days < wdays ? hw.days : wdays;
  const gshow = wp.drinkDays >= 3 ? 0 : hw && hw.days < wdays ? Math.max(gap, hw.gapTo(3)) : gap;
  // Level 30: a 3-day power cut at home, with the taps doing whatever this home's taps do in a power cut. Shops are not counted on at all,
  // so the food is needed for all 3 days whatever the household's own rule about shopping says.
  const r = C.evaluate({ id: 'level-30', name: '', place: 'home', grid: false, tap: true, shops: false, days: 3, ration: 'household' }, items, bare, today(), typeLabel);
  const need = id => r.needs.find(n => n.id === id), days = n => (!n ? 3 : !n.logged ? 0 : Math.min(3, C.cover(n, 3)));
  const food = need('food'), water = need('water'), power = need('power'), lights = items.filter(i => i.area === 'power' && i.type === 'light').length;
  const d = n => `${fmtDays(days(n))} of 3 days`, line = (n, key) => (n ? n.lines.find(l => l.key === key) : null);
  // What each check is short by, in the unit a household shops in.
  const short = l => (l && Number.isFinite(l.have) ? Math.max(0, 3 * l.perDay - l.have) : 0);
  const wl = line(water, 'water'), wL = short(wl), kl = line(food, 'kcal'), kK = short(kl), pw = line(power, 'power'), pWh = short(pw);
  const taps = water && water.info ? water.info.tap : null;
  // Level 40: 3 days away from home. Each bag is measured on its own, against its share of the household, so whoever carries it can
  // manage alone if the household is split up. A bag carries a day of water; a way to make found water safe covers the rest.
  const bags = bagLocs(), part = bags.length ? 1 / bags.length : 1;
  const whose = bags.length < 2 ? 'everyone' : bags.length === 2 ? 'half of the household' : bags.length === 3 ? 'a third of the household' : `1 of ${bags.length} shares of the household`;
  const away = { id: 'level-40', name: '', place: 'away', days: 3, ration: 'household', tap: false, grid: false, shops: false, petsAlong: true };
  // The pets' food may be in any bag, so it is counted across all of them.
  const r4 = C.evaluate({ ...away, locations: bags.length ? bags : ['\u0000'] }, items, bare, today(), typeLabel), a4 = r4.needs.find(n => n.id === 'pets');
  const bagChecks = bags.flatMap(loc => {
    const rb = C.evaluate({ ...away, locations: [loc], share: part }, items, bare, today(), typeLabel), nb = id => rb.needs.find(n => n.id === id), w4 = nb('water'), f4 = nb('food'), p4 = nb('power');
    const carryL = Math.max(0, C.num((line(w4, 'water') || {}).short) || 0), kl4 = line(f4, 'kcal'), kK4 = short(kl4), pWh4 = short(line(p4, 'power'));
    const light4 = items.some(i => i.area === 'power' && i.type === 'light' && i.location === loc), t = 'loc:' + loc, k = '@' + loc;
    return [
      { id: 'water' + k, topic: 'water', short: 'Water', t, loc, have: days(w4), of: 3, unit: 'days', add: carryL > 0.05 ? `+ ${n1(carryL)} L` : treatAdd((line(w4, 'water') || {}).treatGap), hint: carryL > 0.05 ? `${Math.ceil(carryL / 1.5)} × 1.5 L bottles` : '',
        label: `${loc}: one day of water, and a way to make more safe`, ok: days(w4) >= 3, share: days(w4) / 3, act: carryL > 0.05 ? 'bag:water' : 'bag:treatment',
        step: carryL > 0.05 ? `Put ${n1(carryL)} L of drinking water in ${loc}, one day for ${whose}${pets ? ', pets included' : ''}: about ${Math.ceil(carryL / 1.5)} bottles of 1.5 L.`
          : `${treatStep((line(w4, 'water') || {}).treatGap, loc)} It makes water found on the way safe for the days after the first.` },
      { id: 'food' + k, topic: 'food', short: 'Food', t, loc, have: days(f4), of: 3, unit: 'days', add: kl4 && kl4.days < 3 ? `+ ${n0(kK4)} kcal` : '+ protein', hint: kl4 && kl4.days < 3 ? 'ready to eat, light to carry' : 'canned fish, meat or beans',
        label: `${loc}: food for 3 days`, ok: days(f4) >= 3, share: days(f4) / 3, act: 'bag:food',
        step: kl4 && kl4.days < 3 ? `Food in ${loc} covers ${d(f4)} for ${whose}. Add ${n0(kK4)} kcal, ${fmtDays(kK4 / kl4.perDay)} more ${fmtDays(kK4 / kl4.perDay) === '1' ? 'day' : 'days'}, of food that can be eaten as it is and is light to carry.` : `${loc} holds enough calories, but not enough protein. Add canned fish, meat or beans.` },
      { id: 'light' + k, topic: 'light', short: 'A light', t, loc, have: light4 ? 1 : 0, of: 1, add: '+ a torch or headlamp', label: `${loc}: a light`, ok: light4, share: 0, act: 'bag:light', step: `Put a torch or headlamp in ${loc}, with spare batteries if it takes them.` },
      { id: 'power' + k, topic: 'power', short: 'Phone power', t, loc, have: days(p4), of: 3, unit: 'days', add: `+ ${n0(pWh4)} Wh`, hint: `${plural(Math.ceil(pWh4 / BANK10), 'power bank')} of 10,000 mAh`,
        label: `${loc}: phone power for 3 days`, ok: days(p4) >= 3, share: days(p4) / 3, act: 'bag:power',
        step: `Power in ${loc} covers ${d(p4)} for ${whose}. Add ${n0(pWh4)} Wh: about ${plural(Math.ceil(pWh4 / BANK10), 'power bank')} of 10,000 mAh.` },
    ];
  });
  // A vehicle and a safe house have a level of their own, and never hold the rank back: a household is not marked down for owning a car.
  const facts = (s.situation || {}).at || {}, cars = locsOf('vehicle'), seconds = locsOf('safehouse'), kitTiles = GEAR.carKit();
  // How the household would get to a safe house: what it said of that place, or its one answer when there is only one such place.
  const reachOf = loc => { const mine = (facts[loc] || {}).reach; return [].concat(mine !== undefined ? mine : (seconds.length === 1 && a.reach) || []); };
  const carChecks = cars.flatMap(loc => {
    // What the household said about its vehicle counts for the vehicle when there is only one, until the vehicle is told otherwise.
    const own = (facts[loc] || {}).tank, tank = own !== undefined ? (own === 'none' ? '' : own) : (cars.length === 1 && a.tank) || '', t = 'loc:' + loc, k = '@' + loc;
    const there = items.filter(i => i.location === loc), lack = kitTiles.filter(x => !there.some(i => GEAR.ofTile(i, x))), got = kitTiles.length - lack.length;
    const ev = SIT.placeAnswers(s.situation, loc, 'vehicle', cars.length).eff.fuelType === 'ev';      // an electric vehicle: it is charge that is kept above half
    return [
      { id: 'fuel' + k, topic: 'fuel', short: ev ? 'Charge kept above half' : 'Fuel kept above half', t, loc, opt: true, have: tank === 'half' ? 1 : 0, of: 1, add: tank === 'half' ? '' : ev ? 'Recharge at half' : 'Refill at half', label: ev ? `${loc}: kept above half a charge` : `${loc}: kept above half a tank`, ok: tank === 'half', share: tank === 'varies' ? 0.5 : 0, act: 'thing',
        ask: 'tank', value: tank ? [tank] : [], step: tank ? 'Refill at half, not at empty, and say so here once it is a habit.' : 'Say how full you usually keep it.' },
      { id: 'carkit' + k, topic: 'carkit', short: 'Kit in the car', t, loc, opt: true, have: got, of: kitTiles.length, add: lack.length ? `+ ${lack[0].label.toLowerCase()}` : '', hint: lack.length > 1 ? `and ${lack.length - 1} more` : '',
        label: `${loc}: a kit in the car`, ok: !lack.length, share: got / kitTiles.length, act: 'thing', tiles: 'carkit', step: `Still to add: ${lack.map(x => x.label.toLowerCase()).join(', ')}.` },
    ];
  });
  const secondChecks = seconds.flatMap(loc => {
    const reach = reachOf(loc), t = 'loc:' + loc, k = '@' + loc;
    // The same yardstick as water at home: 3 days of drinking for everyone, counted from what is logged at the place.
    const litres = C.totals(items.filter(i => i.location === loc)).water, wd = wp.D > 0 ? Math.min(3, litres / wp.D) : 3, gapL = Math.max(0, 3 * wp.D - litres);
    return [
      { id: 'reach' + k, topic: 'reach', short: 'A way to get there', t, loc, opt: true, have: reach.length ? 1 : 0, of: 1, label: `${loc}: a way to get there`, ok: reach.length > 0, share: 0, act: 'thing', ask: 'reach', value: reach, step: 'Say how you would get there.' },
      { id: 'stock' + k, topic: 'stock', short: 'Water kept there', t, loc, opt: true, have: wd, of: 3, unit: 'days', add: `+ ${n1(gapL)} L`, hint: `${Math.ceil(gapL / 1.5)} × 1.5 L bottles, sealed`, label: `${loc}: drinking water for 3 days`, ok: wd >= 3, share: wd / 3, act: 'bag:water',
        step: `Keep ${n1(gapL)} L of sealed drinking water at ${loc}: about ${Math.ceil(gapL / 1.5)} bottles of 1.5 L. Log it with ${loc} as its location.` },
    ];
  });
  // Levels 50 and 60: a week, then two weeks, at home with taps, power and shops all off. The same rows at each length:
  // from a week up a rank is time. The yardstick is Basic, not the Bare minimum.
  const basic = yardSettings('basic'), home = homeLoc(), SPAN = { 7: { n: 50, a: 'a week', the: 'the week', cap: 'A week' }, 14: { n: 60, a: 'two weeks', the: 'the two weeks', cap: 'Two weeks' } };
  const span = WEEK => { const W = SPAN[WEEK], weekScn = { id: 'level-' + W.n, name: '', place: 'home', grid: false, tap: false, shops: false, days: WEEK, ration: 'household' };
  const r5 = C.evaluate(weekScn, items, basic, today(), typeLabel), n5 = id => r5.needs.find(n => n.id === id);
  const d7 = n => (!n ? WEEK : !n.logged ? 0 : Math.min(WEEK, C.cover(n, WEEK))), short7 = l => (l && Number.isFinite(l.have) ? Math.max(0, WEEK * l.perDay - l.have) : 0);
  const w5 = n5('water'), f5 = n5('food'), p5 = n5('power'), a5 = n5('pets'), wl5 = line(w5, 'water'), kl5 = line(f5, 'kcal'), pw5 = line(p5, 'power');
  // Water. A home is never asked for more than it can hold: its own figure once it has given one, and until then the working rule of 3 days.
  const hold5 = Math.max(0, C.num(s.reserveDays) ?? 1) * C.peopleOf(s).water * basic.drinkL;
  const gap5 = short7(wl5) > 0.05 ? short7(wl5) + Math.max(0, hold5 - (w5.info ? w5.info.stock.reserve : 0)) : 0;      // litres to add: the days still short, and the day held back
  const stored = C.totals(items.filter(i => i.area === 'water' && C.atHome(i, s))).water, limit = storeLimit(), limitSet = C.num(s.storeL) !== null, room = Math.max(0, limit - stored);
  const brim = room > 0.05 ? items.concat({ id: '\u0000', area: 'water', type: 'drinking', name: '', location: home, qty: 1, cap: room, confirmed: true }) : items;
  const wd5 = d7(w5), wcap = !w5 ? WEEK : d7(C.evaluate(weekScn, brim, basic, today(), typeLabel).needs.find(n => n.id === 'water'));      // the days of water with the home full
  const wMaxed = !!w5 && limitSet && wcap < WEEK - 1e-6, weekL = stored + gap5;       // its own figure is short of a week, whatever is added
  // A safe house counts for the days its own water and its own ready-to-eat food cover. What needs cooking there is not counted: the app does not know its kitchen.
  const lastsAt = loc => { const its = items.filter(i => i.location === loc), ready = its.filter(i => i.area === 'food' && !i.needsCooking).reduce((x, i) => x + (C.num(i.qty) || 0) * (C.num(i.kcal) || 0), 0);
    return Math.min(wl5 && wl5.perDay > 0 ? C.totals(its).water / wl5.perDay : Infinity, kl5 && kl5.perDay > 0 ? ready / kl5.perDay : Infinity); };
  const reachable = seconds.filter(l => reachOf(l).length), awayDays = reachable.reduce((x, l) => x + lastsAt(l), 0), rest = wMaxed ? WEEK - wcap : 0;
  const water5 = !w5 ? [] : [(() => {
    const c = { id: 'water', topic: 'water', t: 'home', loc: home, have: wd5, of: WEEK, unit: 'days', label: `Drinking water for ${W.a}`, ok: wd5 >= WEEK, share: wd5 / WEEK, act: 'add-water', step: '', goal: { days: WEEK, gapL: gap5, limit, limitSet, room } };
    if (c.ok) return c;
    if (gap5 <= room + 0.05) return { ...c, add: `+ ${n1(gap5)} L`, hint: `${Math.ceil(gap5 / 10)} × 10 L, sealed`, step: `Add ${n1(gap5)} L of sealed drinking water: about ${Math.ceil(gap5 / 10)} containers of 10 L. That is ${n0(gap5)} kg, so keep it low and spread out.` };
    if (!limitSet) return { ...c, brief: 'limit', add: `${W.cap} takes ${n0(weekL)} L`, hint: `your home is set to ${n0(limit)} L`, step: `${W.cap} of drinking water is ${n0(weekL)} L in all, which weighs ${n0(weekL)} kg. So far the app has assumed your home holds ${n0(limit)} L. Say how much it can really hold.` };
    if (room > 0.05) return { ...c, cap: wcap, add: `+ ${n1(room)} L`, hint: 'all your home can hold', step: `Add ${n1(room)} L. That fills the ${n0(limit)} L your home can hold, and covers ${fmtDays(wcap)} of ${WEEK} days.` };
    return { ...c, cap: wcap, maxed: true, ok: true, share: 1, label: `Drinking water: all your home can hold, ${fmtDays(wcap)} of ${WEEK} days` };
  })()];
  const more5 = !wMaxed ? [] : [(() => {
    const c = { id: 'more', topic: 'more', t: 'you', have: Math.min(rest, awayDays), of: Math.max(1, Math.ceil(rest)), unit: 'days', label: `The other ${fmtDays(rest)} days of ${W.the}, at a safe house`, ok: awayDays >= rest - 1e-6, share: rest > 0 ? Math.min(1, awayDays / rest) : 1, act: 'places', step: '' };
    if (c.ok) return c;
    const p = reachable[0] || seconds[0];
    if (!p) return { ...c, add: `+ ${fmtDays(rest)} days elsewhere`, hint: 'a safe house', step: `Your home holds all the water it can, which covers ${fmtDays(wcap)} of ${WEEK} days. Add a safe house that can cover the other ${fmtDays(rest)}. Or open another way to get water at home: a filter and a source nearby.` };
    if (!reachOf(p).length) return { ...c, act: 'thing:loc:' + p, add: `+ a way to ${p}`, step: `Say how you would get to ${p}. A place only counts once you can reach it.` };
    const its = items.filter(i => i.location === p), needL = Math.max(0, rest * wl5.perDay - C.totals(its).water), needK = Math.max(0, rest * (kl5 ? kl5.perDay : 0) - its.filter(i => i.area === 'food' && !i.needsCooking).reduce((x, i) => x + (C.num(i.qty) || 0) * (C.num(i.kcal) || 0), 0));
    return { ...c, act: 'thing:loc:' + p, add: needL > 0.05 ? `+ ${n1(needL)} L at ${p}` : `+ ${n0(needK)} kcal at ${p}`, hint: needL > 0.05 && needK > 1 ? `and ${n0(needK)} kcal` : '',
      step: `Keep ${[needL > 0.05 ? `${n1(needL)} L of drinking water` : '', needK > 1 ? `${n0(needK)} kcal of food that needs no cooking` : ''].filter(Boolean).join(' and ')} at ${p}. That covers the ${fmtDays(rest)} days your home cannot.` };
  })()];
  // Food. What needs cooking counts only for the days there is a way to cook it, and gas indoors is never asked for past the safe line.
  const fd5 = d7(f5), kK5 = short7(kl5), fi = (f5 && f5.info) || {}, raw = Math.max(0, (fi.cook || 0) - (fi.cookUsable || 0));
  const cans = Math.floor(Math.max(0, gasMax() - gasG(items.filter(i => !C.elsewhere(i, s)))) / (C.num(CAN.unitSize) || 250));      // a safety limit: a can in a grab bag is still in the home
  const food5 = !f5 ? [] : [{ id: 'food', topic: 'food', t: 'home', loc: home, have: fd5, of: WEEK, unit: 'days', label: `Food for ${W.a}`, ok: fd5 >= WEEK, share: fd5 / WEEK, act: 'add-food',
    add: kl5 && kl5.days < WEEK ? `+ ${n0(kK5)} kcal` : '+ protein', hint: kl5 && kl5.days < WEEK ? `${fmtDays(kK5 / kl5.perDay)} more ${fmtDays(kK5 / kl5.perDay) === '1' ? 'day' : 'days'}` : 'canned fish, meat or beans',
    step: !items.some(i => i.area === 'food') ? 'Log the food you already have. The cupboard sweep takes it one pack at a time.'
      : kl5 && kl5.days < WEEK ? `Food covers ${fmtDays(fd5)} of ${WEEK} days at the Normal ration. Add ${n0(kK5)} kcal.` + (raw > 1 ? ` ${n0(raw)} kcal of what you have needs cooking and is not counted: ${fi.heat && fi.heat.stove ? (cans > 0 ? `add up to ${plural(cans, 'butane can')}, or` : 'the gas kept indoors is at its limit, so') : 'you have no stove you can use in a power cut, so'} add food that needs no cooking.` : '')
      : `There are enough calories for ${W.a}, but not enough protein. Add canned fish, meat or beans.` }];
  const pd5 = d7(p5), pWh5 = short7(pw5);
  const power5 = !p5 ? [] : [{ id: 'power', topic: 'power', t: 'home', loc: home, have: pd5, of: WEEK, unit: 'days', label: `Phone power for ${W.a}`, ok: pd5 >= WEEK, share: pd5 / WEEK, act: 'bag:power',
    add: `+ ${n0(pWh5)} Wh`, hint: `${plural(Math.ceil(pWh5 / BANK20), 'power bank')} of 20,000 mAh, or one power station`, step: `Stored power covers ${fmtDays(pd5)} of ${WEEK} days for the phones and a light. Add ${n0(pWh5)} Wh.` }];
  const petL = a5 ? a5.lines.filter(l => l.days < WEEK) : [], ptd = d7(a5);
  const pets5 = !(pets && a5) ? [] : [{ id: 'petfood', topic: 'pets', t: 'pets', loc: home, have: ptd, of: WEEK, unit: 'days', label: `Pet food for ${W.a}`, ok: ptd >= WEEK, share: ptd / WEEK, act: 'bag:pets',
    add: petL.length ? `+ ${fmtDays(WEEK - Math.min(WEEK, petL[0].days))} days of ${petL[0].label.toLowerCase()}` : '', hint: petL.length > 1 ? `and ${petL[1].label.toLowerCase()}` : '',
    step: petL.length ? petL.map(l => `${l.label} covers ${fmtDays(Math.min(WEEK, l.days))} of ${WEEK} days.`).join(' ') + ' Add the rest, and log it under Pets.' : '' }];
  // Health joins the ranks at two weeks: a toilet that lasts, and daily medicine that lasts, each read from the household's own
  // figures (js/health.js). On a rank the household held before these rows existed, they are extras.
  const care5 = WEEK < 14 ? [] : (() => {
    const keptC = C.num((s.ladder || {}).care), opt = keptC !== null && keptC >= W.n, t = toiletNow(WEEK, basic), m = medsNow(), up = H.lift(WEEK, t, null);
    const td = Math.min(WEEK, t.days), per = n1(t.day.bags), noun = up && up.what === 'nappies' ? 'nappies' : 'toilet bags', held = t.bags > 0 || t.flushDays > 0;
    const rows = [{ id: 'toilet', topic: 'toilet', short: 'Toilet', t: 'home', loc: home, opt, have: td, of: WEEK, unit: 'days', label: `A toilet that works for ${W.a}`, ok: t.days >= WEEK - 1e-9, share: td / WEEK,
      act: t.open.includes('flush') ? 'situation:toilet' : !up || t.est ? 'journey:needs' : up.what === 'nappies' ? 'health:nappies' : 'health:toiletbag',
      add: up ? `+ ${n0(up.add)} ${noun}` : '', hint: t.est ? 'an estimate: count your own day' : `${per} bags a day, by your count`,
      step: t.open.includes('flush') ? 'Your plan is to flush with stored water. Try it once with a bucket and say what a flush takes, so the app can count it. Bags are the fallback.'
        : !up ? '' : `${t.est ? `Until you count your own day, the app takes ${per} bags a day for your household.` : `By your own count the toilet takes ${per} bags a day.`} ${held ? `What you hold lasts ${fmtDays(t.days)} of ${WEEK} days.` : 'No toilet bags are logged yet.'} Add ${n0(up.add)} ${noun} for ${W.a}.${t.est ? ' Counting your own day may lower that.' : ''}` }];
    if (m.applies && (m.n || m.unlogged)) {
      const g = m.first, md = Math.min(WEEK, m.days), more = g ? Math.max(1, Math.ceil((WEEK - g.low) * g.perDay - 1e-9)) : 0;
      rows.push({ id: 'meds', topic: 'meds', short: 'Medicine', t: 'home', loc: home, opt, have: md, of: WEEK, unit: 'days', label: `Daily medicine for ${W.a}`, ok: m.days >= WEEK - 1e-9 || (!!HS().medCap && m.days >= H.FLOOR - 1e-9), share: md / WEEK, act: 'journey:needs',
        add: m.unlogged ? 'Log your medicine' : `+ ${n0(more)} doses of ${g.name}`, hint: m.unlogged ? 'its doses a day, and what you hold' : g.open ? 'say when you restock' : 'at its lowest point',
        step: m.unlogged ? 'You said someone takes medicine every day. Log each one with its doses a day and what you hold. No real name is needed: "Medicine A" will do.'
          : `${g.name} lasts ${fmtDays(g.days)} days today${g.open ? '' : `, and ${fmtDays(g.low)} at its lowest, on the day before you restock`}. ${W.cap} takes ${n0(more)} more doses ahead. If that is more than your prescriber allows, say so on the same screen.${g.open ? ' Say when you next restock, so the app can find the lowest point.' : ''}` });
    }
    return rows; })();
  return [...water5, ...more5, ...food5, ...power5, ...pets5, ...care5]; };
  // Fallbacks: two ways of doing each vital job that do not fail together. One row stands for all six jobs; the board behind it shows each.
  // On a rank the household held before this row existed, it is an extra.
  const wy = waysNow(), wadv = WAYS.advice(wy.short), kept = C.num((s.ladder || {}).ways);
  const ways5 = [{ id: 'ways', topic: 'ways', short: 'Fallbacks', t: 'home', loc: home, opt: kept !== null && kept >= 50, have: wy.met, of: wy.jobs.length, unit: 'jobs', label: 'Two ways to do each vital job',
    ok: wy.met >= wy.jobs.length, share: wy.share, act: 'ways', add: wadv.add, hint: wy.short ? `${wy.jobs.length - wy.met} of ${wy.jobs.length} jobs short` : '', step: wadv.step }];
  const docs = [].concat(a.docs || []), docsOk = docs.some(x => x === 'paper' || x === 'digital'), cashOk = !!a.cash && a.cash !== 'none';
  const own = (s.situation || {}).other || {};      // a place to go, or a way to get there, given in the household's own words counts
  const placeOk = [].concat(a.elsewhere || []).some(x => x !== 'none') || !!own.elsewhere || seconds.length > 0, reachOk = [].concat(a.reach || []).length > 0 || !!own.reach;
  const trigOk = a.trigger === 'yes' || a.trigger === 'rough', rallyOk = a.rally === 'yes';
  return {
    // Water first, and with it the rest of the week's water when the home cannot hold it.
    60: span(14),
    50: [...span(7), ...ways5],
    40: [
      { id: 'bags', t: 'you', have: a.bagEach === 'yes' ? 1 : a.bagEach === 'one' ? 0.5 : 0, of: 1, label: 'A grab bag for each adult', ok: a.bagEach === 'yes', share: a.bagEach === 'one' ? 0.5 : 0, act: 'chapter:40:c40-bags',
        step: a.bagEach === 'one' ? 'You share one bag. Set up a second, so each adult carries their own.' : a.bagEach === 'no' ? 'Set up a bag for each adult. A backpack you already own will do.' : 'Say whether each adult has a grab bag.' },
      ...(bags.length ? bagChecks : [{ id: 'nobag', t: 'you', have: 0, of: 1, label: 'Your grab bags are listed as places', ok: false, share: 0, act: 'places', step: 'Add each grab bag as a place, so the app can measure what is in it.' }]),
      { id: 'papers', t: 'you', have: (docsOk ? 1 : 0) + (cashOk ? 1 : 0), of: 2, label: 'Copies of your documents, and some cash', ok: docsOk && cashOk, share: ((docsOk ? 1 : 0) + (cashOk ? 1 : 0)) / 2, act: 'chapter:40:c40-papers',
        step: !docs.length ? 'Say whether you have copies of your key documents.' : !docsOk ? 'Photograph your key documents, and print a set for a bag.' : !a.cash ? 'Say how much cash you keep at home.' : 'Keep some cash at home in small notes: enough for a few days.' },
      { id: 'place', t: 'you', have: (placeOk ? 1 : 0) + (reachOk ? 1 : 0), of: 2, label: 'A place to go, and a way to get there', ok: placeOk && reachOk, share: placeOk ? 0.5 : 0, act: 'chapter:40:c40-place',
        step: !placeOk ? 'Agree a place to go with family or friends outside your area.' : 'Say how you would get there.' },
      { id: 'plan', t: 'you', have: (trigOk ? 1 : 0) + (rallyOk ? 1 : 0), of: 2, label: 'A trigger for leaving, and a place to meet', ok: trigOk && rallyOk, share: ((trigOk ? 1 : 0) + (rallyOk ? 1 : 0)) / 2, act: 'chapter:40:c40-plan',
        step: !trigOk ? 'Agree what would make you leave.' : 'Agree a place to meet if you are apart.' },
      ...(pets ? [{ id: 'pets', t: 'pets', loc: bags[0] || '', have: (a.carriers === 'yes' ? 1 : 0) + days(a4) / 3, of: 2, label: 'Your pets can come too', ok: a.carriers === 'yes' && days(a4) >= 3, share: ((a.carriers === 'yes' ? 1 : 0) + days(a4) / 3) / 2, act: a.carriers === 'yes' ? 'bag:pets' : 'chapter:40:c40-pets',
        step: a.carriers !== 'yes' ? (a.carriers ? 'Get a carrier or a lead for each pet.' : 'Say whether each pet has a carrier or a lead.') : !bags.length ? 'Add a grab bag as a place first.' : `Pet food in the bags covers ${d(a4)}. Add the rest to any bag, and log it there.` }] : []),
      ...carChecks, ...secondChecks,
    ],
    10: [{ id: 'run', t: 'you', have: js.done, of: js.steps.length, unit: 'steps', add: `${plural(js.steps.length - js.done, 'step')} left`, hint: js.done ? '' : 'about a minute', label: 'The first run is finished', ok: js.finished, share: js.steps.length ? js.done / js.steps.length : 0, act: 'journey',
      step: js.done ? `Finish setting up your household: ${js.done} of ${js.steps.length} steps done.` : 'Set up your household. Three short screens: about a minute.' },
      // A side mission: the questions moved out of the first run, each asked from its own pillar. It never holds the rank back.
      ...(js.finished && lt.all.length ? [{ id: 'more', t: 'you', opt: true, have: lt.all.length - lt.left.length, of: lt.all.length, label: 'The rest about your home is answered', ok: !lt.left.length, share: (lt.all.length - lt.left.length) / lt.all.length,
        act: lt.left.length ? `journey:${lt.left[0].id}` : 'journey:done', add: lt.left.length ? lt.left[0].short : '', hint: lt.left.length > 1 ? `and ${lt.left.length - 1} more` : '',
        step: lt.left.length ? `${plural(lt.left.length, 'short question')} still to answer: ${lt.left.map(x => x.short.toLowerCase()).join(', ')}. Each makes a number yours.` : '' }] : []),
      // A side mission: the figures worked out for this household, in place of the standard ones. It never holds the rank back.
      { id: 'fit', t: 'you', opt: true, have: ft.said, of: ft.ask, label: 'The figures are fitted to you', ok: ft.full, share: ft.ask ? ft.said / ft.ask : 0, act: 'fit',
        step: 'Say your climate, and each adult’s sex, age and weight. It takes a minute.' }],
    20: [{ id: 'water', t: 'home', have: Math.min(3, wshow), of: 3, unit: 'days', add: `+ ${n1(gshow)} L`, hint: `${Math.ceil(gshow / 1.5)} × 1.5 L bottles, sealed`, label: 'Drinking water in the home for 3 days of dry taps', ok: wp.drinkDays >= 3, share: wdays / 3, act: 'add-water', gapL: gshow,
      step: `Add ${n1(gshow)} L of sealed drinking water: about ${Math.ceil(gshow / 1.5)} bottles of 1.5 L.` }],
    // Water first, as everywhere in the app: running out of it does harm soonest.
    30: [
      ...(water ? [{ id: 'water', t: 'home', have: days(water), of: 3, unit: 'days', add: `+ ${n1(wL)} L`, hint: `${Math.ceil(wL / 1.5)} × 1.5 L bottles, sealed`, label: 'Water for 3 days when the taps stop with the power', ok: days(water) >= 3, share: days(water) / 3, act: 'add-water',
        step: `${taps && taps.assumed ? 'You have not said whether your taps run in a power cut, so the app plans for taps that stop.' : taps && taps.stopsAfter > 0 ? `Your taps stop about ${plural(taps.stopsAfter, 'day')} into a power cut.` : 'Your taps stop in a power cut.'} You also drink more without fans or air-con. Water covers ${d(water)}: add ${n1(wL)} L of sealed drinking water, about ${Math.ceil(wL / 1.5)} bottles of 1.5 L.` }] : []),
      { id: 'food', t: 'home', have: days(food), of: 3, unit: 'days', add: !items.some(i => i.area === 'food') ? '' : kl && kl.days < 3 ? `+ ${n0(kK)} kcal` : '+ protein', hint: !items.some(i => i.area === 'food') ? '' : kl && kl.days < 3 ? 'that needs no cooking' : 'canned fish, meat or beans',
        label: 'Food for 3 days that you can eat without power', ok: days(food) >= 3, share: days(food) / 3, act: 'add-food',
        step: !items.some(i => i.area === 'food') ? 'Log the food you already have. The cupboard sweep takes it one pack at a time.'
          : kl && kl.days < 3 ? `Food you can eat in a power cut covers ${d(food)}. Add ${n0(kK)} kcal of food that needs no cooking: ${fmtDays(kK / kl.perDay)} more ${fmtDays(kK / kl.perDay) === '1' ? 'day' : 'days'}.`
          : 'There are enough calories for 3 days, but not enough protein. Add canned fish, meat or beans.' },
      { id: 'light', t: 'home', have: lights > 0 ? 1 : 0, of: 1, add: '+ a torch or lantern', label: 'A light that works without mains', ok: lights > 0, share: 0, act: 'journey:light', step: 'List a torch or lantern, or get one. One for each person is a good start.' },
      { id: 'power', t: 'home', have: days(power), of: 3, unit: 'days', add: power && !power.logged ? '+ a power bank' : `+ ${n0(pWh)} Wh`, hint: power && !power.logged ? 'kept charged' : `${plural(Math.ceil(pWh / BANK20), 'power bank')} of 20,000 mAh`,
        label: 'Phone power for 3 days', ok: days(power) >= 3, share: days(power) / 3, act: 'journey:light',
        step: power && !power.logged ? 'List a power bank, or get one, and keep it charged.' : `Stored power covers ${d(power)}. Add ${n0(pWh)} Wh: about ${plural(Math.ceil(pWh / BANK20), 'power bank')} of 20,000 mAh.` },
    ],
  };
}
const levelNow = () => LVL.assess(levelChecks());

/** A mission for one check of a level: its key, the level, the check, and the briefing that goes with it. */
const missionOf = (n, c) => { const key = n + ':' + c.id; return { key, n, c, b: LVL.BRIEF[n + ':' + (c.brief || c.topic || c.id)] || { title: c.label, go: 'Do it', why: '', how: ['{step}'], proof: c.label } }; };
/** The check a mission key stands for, at whatever level it sits. */
const checkOf = key => { const k = String(key || ''), i = k.indexOf(':'); return i < 0 ? null : (levelChecks()[Number(k.slice(0, i))] || []).find(c => c.id === k.slice(i + 1)) || null; };
/** The missions of the level being worked on: one for each of its checks, open ones first. */
function missions() {
  const v = levelNow();
  return v.next && v.checks ? v.checks.map(c => missionOf(v.next.n, c)).sort((x, y) => Number(x.c.ok) - Number(y.c.ok)) : [];
}
/**
 * Every mission the app can check, from the level being worked on upward. The level itself still moves one step at a time,
 * but the app is a snapshot of where a household stands: nothing stops it from seeing, and doing, what the later levels ask
 * while a job it cannot do today (buying water, say) waits. off: skipped by the household, until that date.
 */
function missionsAll() {
  const v = levelNow(), all = levelChecks(), off = (S.settings.todo && S.settings.todo.off) || {}, t = today(), out = [], from = v.next ? v.next.n : 110;
  const push = (n, c) => { const m = missionOf(n, c), k = 'mission:' + m.key; m.off = TD.isOn(off, k, t) ? '' : off[k]; out.push(m); };
  for (let n = from; all[n] && all[n].length; n += 10) for (const c of all[n]) push(n, c);
  // A place that never holds the rank back keeps its missions whatever the rank: a level already passed may still have a car to get ready.
  for (const L of LVL.LEVELS) if (L.n < from) for (const c of all[L.n] || []) if (c.opt && !c.ok) push(L.n, c);
  return out;
}
/** The open missions, in order. A need is asked for once, by the earliest level that needs it: the home's water at level 30 waits behind the same water at level 20. */
function openMissions() {
  const open = missionsAll().filter(x => !x.c.ok);
  return open.filter((x, i) => !open.slice(0, i).some(y => y.c.id === x.c.id && y.c.t === x.c.t));
}
/** The one mission on the home screen: the first open one that has not been skipped, and failing that the first open one. */
function activeMission() { const open = openMissions(); return open.find(x => !x.off) || open[0] || null; }

/**
 * What the household calls its home: the name of its one location that is at home, and plainly Home otherwise.
 * The home's level counts everything kept at home, so a home with several storage places is not named after one of them.
 */
function homeName() {
  const homes = atHomeLocs();
  return homes.length === 1 ? homes[0] : 'Home';
}
/** A thing is the people, the home, or one of the household's places: 'loc:' and the name of the location. */
const locOfThing = t => (String(t || '').startsWith('loc:') ? String(t).slice(4) : '');
const thingKind = t => (locOfThing(t) ? kindOf(locOfThing(t)) || 'other' : t);
/** The name of the thing a check belongs to, as the household calls it. */
const thingName = t => locOfThing(t) || (t === 'home' ? homeName() : (LVL.THINGS.find(x => x.id === t) || { name: '' }).name);
/** The things this household has: the people, the home, then each bag, each vehicle and each safe house it has listed. */
function thingList() {
  return [...LVL.THINGS.map(T => ({ ...T, name: thingName(T.id) })),
    ...PLACE_KINDS.flatMap(kind => locsOf(kind).map(l => ({ id: 'loc:' + l, kind, name: l, what: LVL.KIND_WHAT[kind] })))];
}
/** Each thing's own level. */
const thingsNow = () => LVL.things(levelChecks(), thingList());

/** How long water, food and power would last at home if taps, power and shops all stopped today, at the Bare minimum. */
const stopEval = over => C.evaluate({ id: 'all-off', name: '', place: 'home', grid: false, tap: false, shops: false, days: READ_MAX, ration: 'household' }, live(), noFill({ ...S.settings, posture: 'bare', ...over }), today(), typeLabel);
/** The days a need lasts in a reading, or null when nothing is logged for it. */
const needDays = (r, id) => { const n = r.needs.find(x => x.id === id); return !n || !n.logged ? null : Math.min(READ_MAX, C.cover(n, READ_MAX)); };
function stopDays(over, r) {
  const all = r || stopEval(over);
  return [['water', 'Water'], ['food', 'Food'], ['power', 'Power']].map(([id, label]) => ({ id, label, days: needDays(all, id) }));
}
/** The readouts count as far as a year, the longest length on the ladder. A number that stopped at 30 hid every change above it. */
const READ_MAX = 365;
const readDays = d => (d === null || d === undefined ? '–' : d >= READ_MAX ? READ_MAX + '+' : fmtDays(d));

// ---------- the command centre ----------
// The dial on Home is a command centre: every system the household watches has a light on it (monitor.js), in its own colour,
// green included, and each brightens as the sweep passes. Green is information too. The pulse from the centre at the end of each
// scan is the forecast: green when it shows nothing, amber or red when it shows something, and none when there is no reading,
// because the app must not call clear what it cannot see. Two lines under the dial say it in words. Which systems are watched is
// the household's own choice (settings.monitorOff).
const SWEEP_S = 7, LIGHT_R = 80, HIT_R = [63, 97], HIT_DEG = 7;
const SYS_ICON = { water: AREA_ICON.water, food: AREA_ICON.food, power: AREA_ICON.power, gas: AREA_ICON.fuel, pets: AREA_ICON.pets, leave: ICON.bags };
const sysIcon = x => SYS_ICON[x.id] || x.icon;
const LEVEL_WORD = { ok: 'Green', watch: 'Amber', warn: 'Red', off: 'Not known' };
/** Everything the command centre watches, read once: { rd, states, list, t }. r: the reading of what happens if everything stopped today. */
function monitorNow(r) {
  const s = S.settings, items = live(), all = r || stopEval(), lv = (levelChecks()[40] || []).filter(c => !c.opt), d = datesNow(items);
  const rd = WATCH.radar(S.now, usualHot(), today());
  const states = CC.read({
    stops: { water: needDays(all, 'water'), food: needDays(all, 'food'), power: needDays(all, 'power') },
    fuel: { need: all.needs.some(x => x.id === 'fuel'), days: needDays(all, 'fuel') },
    pets: { n: (C.num(s.dogs) || 0) + (C.num(s.cats) || 0), days: needDays(all, 'pets') },
    leave: { done: lv.filter(c => c.ok).length, of: lv.length },
    dates: { none: !items.length, over: d.over.length, due: d.checks.length + d.d30.length },
    outside: { state: rd.state, w: rd.w }, online: navigator.onLine !== false,
    quake: WATCH.shake(S.sky, S.now ? S.now.lat : null, S.now ? S.now.lon : null, Date.now()), space: WATCH.storm(S.sky, Date.now()),
    backup: { items: items.length, days: S.lastBackupAt ? C.daysLeft(today(), S.lastBackupAt.slice(0, 10)) : null },
    sync: { on: !!S.sync.code, status: S.sync.status },
  });
  const list = CC.shown(states, s.monitorOff);
  return { rd, states, list, t: CC.tally(list, states) };
}
/** What one system shows: its figure, what that means, how its colour is decided, and where to go about it. */
function sysWords(id, st) {
  const days = d => (d === null ? 'Not logged' : `${readDays(d)} ${d === 1 ? 'day' : 'days'}`), x = st.x, when = v => (v ? ` · ${dayName(v)}` : '');
  const none = st.state === 'old' ? 'The forecast was read too long ago to cover today. Open the app with a connection and it reads again.' : 'There is no forecast, because location is off.';
  const out = S.now ? ['Open the forecast', 'act', 'watch'] : navigator.geolocation ? ['Turn on location', 'act', 'watch-on'] : null;
  switch (id) {
    case 'water': case 'food': case 'power': case 'gas': case 'pets': {
      const what = { water: 'drinking water', food: 'food', power: 'stored power', gas: 'cooking gas', pets: 'pet food' }[id], board = { gas: 'power', pets: 'pets' }[id] || id;
      return { value: days(st.days), say: st.days === null ? `No ${what} is logged yet, so the app cannot say how long it lasts.` : `How long your ${what} lasts if everything stopped today, at the Bare minimum.`,
        rule: 'Green from 3 days, amber under 3, red under 1. Grey until some is logged.', go: [`Open ${id === 'gas' ? 'power and fuel' : id === 'pets' ? 'pets' : id}`, 'board', board] };
    }
    case 'leave': return { value: st.of ? `${st.done} of ${st.of}` : 'Not set', say: 'The checks for leaving at short notice: a bag for each adult, what is in each one, your papers, and a place to go.',
      rule: 'Green when every check is done, amber until then.', go: ['Open the ladder', 'act', 'ladder'] };
    case 'dates': return { value: st.over ? `${st.over} past date` : st.due ? `${st.due} due soon` : 'Nothing due', say: 'Packs past their best-before date, and refills or checks that are overdue. Due soon means within 30 days, and counts a drill to run again or a certificate that ends.',
      rule: 'Green when nothing is past its date, amber when something is.', go: ['Open To do', 'hash', '#todo'] };
    case 'heat': return x ? { value: `${n0(x.v)}°${when(x.day)}`, say: x.over === null ? 'The highest it will feel in the days ahead. Fit the figures to you, and heat is judged against your own usual hot day.' : `The highest it will feel in the days ahead. The hottest day is ${x.over >= 0.5 ? `${n0(x.over)}° over` : 'no hotter than'} your usual hot day.`,
      rule: 'Amber from 3° over your usual hot day, red from 5°. Grey until your climate is set.', go: out } : { value: 'No reading', say: none, rule: 'Amber from 3° over your usual hot day, red from 5°.', go: out };
    case 'rain': return x ? { value: `${n0(x.v)} mm${when(x.day)}`, say: x.word ? `${x.word} is in the forecast. The figure is the most rain in one day.` : 'The most rain in one day ahead. No storm or heavy rain is in the forecast.',
      rule: 'Amber for heavy rain, heavy snow or a thunderstorm in the forecast, red for a violent one.', go: out } : { value: 'No reading', say: none, rule: 'Amber for heavy rain or a thunderstorm in the forecast, red for a violent one.', go: out };
    case 'wind': return x ? { value: `${n0(x.v)} km/h${when(x.day)}`, say: 'The strongest gust in the days ahead.', rule: `Amber from gusts of ${WATCH.WIND_WATCH} km/h, red from ${WATCH.WIND_WARN} km/h.`, go: out }
      : { value: 'No reading', say: none, rule: `Amber from gusts of ${WATCH.WIND_WATCH} km/h, red from ${WATCH.WIND_WARN} km/h.`, go: out };
    case 'air': return x ? { value: `AQI ${n0(x.v)}`, say: `${x.word}: the worst hour of air in the days ahead, on the United States air quality index.`, rule: 'Amber from 101, red from 151.', go: out }
      : { value: 'No reading', say: st.state === 'on' ? 'The forecast came without an air reading.' : none, rule: 'Amber from 101 on the air quality index, red from 151.', go: out };
    case 'quake': {
      const base = 'Amber from light shaking (felt indoors by many), red from strong (felt by all, slight damage). An estimate from size and distance alone: it can be a level out.';
      if (!st.x) return st.state === 'noloc' ? { value: 'Needs location', say: 'The world’s earthquakes are read, but the app does not know where this phone is, so it cannot say what reached you. The position stays on this phone.', rule: base, go: navigator.geolocation ? ['Turn on location', 'act', 'watch-on'] : null }
        : { value: 'No reading', say: st.state === 'old' ? 'The list of earthquakes is over 6 hours old, so the app does not say that nothing reached you. It reads again with a connection.' : 'The list of earthquakes has not been read yet. It needs a connection.', rule: base, go: null };
      const q = st.x.top, a = S.settings.situation.answers || {}, high = a.homeType === 'highrise' && (a.floor === 'mid' || a.floor === 'high');
      const rule = base + (q && q.rough ? ' This one is less sure: the method was made for magnitude 5 to 7.9, within 300 km.' : '')
        + (q && high ? ' On a high floor you can feel more than this when a large earthquake is far away.' : '') + ` List read ${agoText(st.x.at)}.`;
      return q ? { value: `M${n1(q.mag)} · ${n0(q.km)} km`, say: `${q.place ? q.place + ', ' : ''}${agoText(new Date(q.time).toISOString())}. Estimate where you are: ${WATCH.mmiWord(q.mmi)} shaking.${q.tsunami ? ' The USGS marks it as one that could raise a tsunami: check the official warnings for your coast.' : ''}`, rule, go: null }
        : { value: 'Nothing felt', say: `No earthquake of magnitude 4.5 or more reached you in the last 3 days. ${plural(st.x.n, 'earthquake')} read worldwide.`, rule, go: null };
    }
    case 'space': {
      const base = 'Amber for a severe storm (G4 on NOAA’s scale), red for an extreme one (G5), from NOAA’s 3-day forecast. Smaller storms are common and are shown in green.';
      if (!st.x) return { value: 'No reading', say: st.state === 'old' ? 'The solar forecast is over a day old or no longer reaches today. It reads again with a connection.' : 'The solar forecast has not been read yet. It needs a connection.', rule: base, go: null };
      const x = st.x, days = Math.round((new Date(new Date(x.t).toDateString()) - new Date(new Date().toDateString())) / 86400000), day = days <= 0 ? 'today' : days === 1 ? 'tomorrow' : new Date(x.t).toLocaleDateString(LOC, { weekday: 'short' });
      const means = x.g >= 5 ? ' At this level some power grids can collapse or black out, satellite navigation can be degraded for days, and radio may not work in many areas.' : x.g === 4 ? ' At this level power grids can have widespread voltage problems, and satellite navigation can be degraded for hours.' : '';
      return { value: x.g ? `G${x.g} · ${day}` : 'Quiet', say: x.g ? `${x.g === 5 ? 'An' : 'A'} ${WATCH.G_WORDS[x.g]} geomagnetic storm is forecast ${day}: the planetary K index reaches ${n1(x.kp)}.${means}` : `No geomagnetic storm is forecast for the next 3 days. The planetary K index stays at ${n1(x.kp)} or under.`,
        rule: `${base} Forecast read ${agoText(x.at)}.`, go: x.g >= WATCH.G_WATCH ? ['Open the power board', 'board', 'power'] : null };
    }
    case 'link': return { value: st.online ? 'Online' : 'Offline', say: st.online ? 'This phone has a connection, so the forecast and sync can update.' : 'This phone has no connection. The app works as it is; the forecast and sync wait.', rule: 'Green online, amber offline.', go: null };
    case 'backup': return { value: st.days === null ? 'Never' : st.days <= 0 ? 'Today' : `${n0(st.days)} d ago`, say: 'A backup file is the only copy of your list outside your own devices.',
      rule: 'Green within 30 days, amber after that. Grey until there are 5 items to lose.', go: ['Open backup', 'hash', '#more'] };
    case 'sync': return { value: !st.on ? 'Not set up' : st.status === 'error' ? 'Failed' : st.status === 'offline' ? 'Waiting' : 'On', say: st.on ? syncText() : 'Sync keeps your devices on the same list. It is not set up on this one.',
      rule: 'Green when it runs, amber when it cannot, grey when it is not set up.', go: ['Open sync', 'hash', '#more'] };
    default: return { value: '', say: '', rule: '', go: null };
  }
}
/**
 * The two lines under the dial: how the systems stand, and what is coming from outside. Each with its colour and the words for
 * a screen reader. Only the lights the household keeps on the command centre count. ping: the colour of the pulse from the centre,
 * or null for none. It is green only when the weather is watched and shows nothing, or when the household watches no weather and
 * what it does watch outside is read and quiet.
 */
function monitorWords(mon) {
  const t = mon.t, rd = mon.rd, n = S.now, RANK = { ok: 0, watch: 1, warn: 2 }, shown = new Set(mon.list.map(x => x.id));
  const parts = [[t.ok, 'green'], [t.watch, 'to watch'], [t.warn, 'red'], [t.off, 'not known']].filter(p => p[0]).map(p => `${p[0]} ${p[1]}`);
  const sys = { cls: !t.n ? 'off' : t.warn ? 'warn' : t.watch ? 'watch' : t.ok ? 'ok' : 'off', line: !t.n ? 'Nothing is watched' : t.ok === t.n ? `All ${t.n} systems green` : parts.join(' · ') };
  const when = b => (b.ahead === 0 ? 'today' : b.ahead === 1 ? 'tomorrow' : dayName(b.day));
  const what = b => (b.kind === 'heat' ? `Heat${b.over !== null && b.over >= 0.5 ? ` +${n0(b.over)}°` : ''}` : b.kind === 'air' ? `Air ${String(b.word || '').toLowerCase()}` : b.kind === 'wind' ? `Gusts ${n0(b.v)} km/h` : b.word || 'Rain');
  // What stands at watch or warning: in the forecast, an earthquake that reached the household, a solar storm. The worst first, then the soonest.
  const found = rd.found.filter(b => shown.has(b.kind)).map(b => ({ level: b.level, ahead: b.ahead, text: `${what(b)} · ${when(b)}`, say: `${what(b).toLowerCase()} ${when(b)}` }));
  const q = mon.states.quake, sp = mon.states.space, live = id => shown.has(id) && !!mon.states[id].x;
  if (live('quake') && q.x.top && q.level !== 'ok') found.push({ level: q.level, ahead: 0, text: `Earthquake M${n1(q.x.top.mag)} · ${n0(q.x.top.km)} km`, say: `an earthquake of magnitude ${n1(q.x.top.mag)}, ${n0(q.x.top.km)} km away` });
  if (live('space') && sp.level !== 'ok') found.push({ level: sp.level, ahead: Math.max(0, Math.round((sp.x.t - Date.now()) / 86400000)), text: `Solar storm G${sp.x.g}`, say: `a solar storm of level G${sp.x.g}` });
  found.sort((a, b) => RANK[b.level] - RANK[a.level] || a.ahead - b.ahead);
  const top = found[0] || null, weather = ['heat', 'rain', 'wind', 'air'].some(id => shown.has(id)), sky = ['quake', 'space'].filter(id => shown.has(id));
  // With no weather light kept, the line speaks for the earthquake and solar lights alone: green only when each one kept is read.
  const quiet = !weather && sky.length && sky.every(live) ? (sky.length === 2 ? 'No earthquake, no solar storm' : sky[0] === 'quake' ? 'No earthquake reached you' : 'No solar storm in the forecast') : '';
  const calm = weather ? (rd.state === 'on' ? `No threat in the forecast · ${plural(rd.span, 'day')}` : '') : quiet;
  const idle = !weather ? 'Not watching outside' : rd.state === 'old' ? `Weather not watched · read ${agoText(n.at)}` : 'Weather not watched · location off';
  const ping = top ? top.level : calm ? 'ok' : null;
  const out = { cls: ping || 'off', line: top ? `${top.text}${found.length > 1 ? ` · +${found.length - 1}` : ''}` : calm || idle };
  const said = (!t.n ? 'Nothing is watched' : t.ok === t.n ? `All ${t.n} systems green` : `Of ${plural(t.n, 'system')}: ${parts.join(', ')}`) + '. '
    + (top ? 'From outside: ' + found.map(b => b.say).join(', ') : calm ? (weather ? `No threat in the forecast for the next ${plural(rd.span, 'day')}` : quiet)
      : !weather ? 'Nothing outside is watched' : rd.state === 'old' ? `The weather is not watched: the forecast was read ${agoText(n.at)}` : 'The weather is not watched: location is off');
  return { sys, out, said, ping };
}
/** The gauge: a 270 degree dial with a tick every 2.5 points, on a radar that sweeps while the look is Prep season. mon: what the command centre watches. ping: the colour of the pulse, or null for none. */
function gauge(score, mon, ping) {
  const R = 104, X = 150, Y = 128, L = 2 * Math.PI * R, arc = L * 0.75, on = arc * Math.max(0, Math.min(100, score)) / 100, P = Math.PI / 180;
  let ticks = '';
  for (let i = 0; i <= 40; i++) {
    const t = (135 + 6.75 * i) * P, big = i % 4 === 0, r1 = R + 10, r2 = R + (big ? 19 : 14);
    ticks += `<line class="${i * 2.5 <= score && score > 0 ? 'lit' : ''}${big ? ' big' : ''}" x1="${(X + r1 * Math.cos(t)).toFixed(1)}" y1="${(Y + r1 * Math.sin(t)).toFixed(1)}" x2="${(X + r2 * Math.cos(t)).toFixed(1)}" y2="${(Y + r2 * Math.sin(t)).toFixed(1)}"/>`;
  }
  const wx = (X + 82 * Math.cos(-38 * P)).toFixed(1), wy = (Y + 82 * Math.sin(-38 * P)).toFixed(1), rd = mon && mon.rd;
  // A light brightens as the sweep passes its bearing: its own turn of the same clock, started that far ahead.
  const lights = !mon ? '' : mon.list.map(x => {
    const lv = mon.states[x.id].level, cx = X + LIGHT_R * Math.cos(x.at * P), cy = Y + LIGHT_R * Math.sin(x.at * P), c = `cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}"`;
    const pt = (r, a) => `${(X + r * Math.cos(a * P)).toFixed(1)} ${(Y + r * Math.sin(a * P)).toFixed(1)}`, a1 = x.at - HIT_DEG, a2 = x.at + HIT_DEG;
    return `<g class="sys lv-${lv}" data-sys="${x.id}" style="--d:${(x.at / 360 * SWEEP_S - SWEEP_S).toFixed(2)}s"><path class="hit" d="M${pt(HIT_R[0], a1)}L${pt(HIT_R[1], a1)}A${HIT_R[1]} ${HIT_R[1]} 0 0 1 ${pt(HIT_R[1], a2)}L${pt(HIT_R[0], a2)}A${HIT_R[0]} ${HIT_R[0]} 0 0 0 ${pt(HIT_R[0], a1)}Z"/><circle class="halo" ${c} r="7.6" style="transform-origin:${cx.toFixed(1)}px ${cy.toFixed(1)}px"/>${lv === 'warn' ? `<circle class="lock" ${c} r="9.4"/>` : ''}<svg class="ico" x="${(cx - 6.5).toFixed(1)}" y="${(cy - 6.5).toFixed(1)}" width="13" height="13" viewBox="0 0 24 24">${sysIcon(x)}</svg></g>`; }).join('');
  return `<svg class="gauge" viewBox="0 0 300 236" aria-hidden="true">
    <g class="radar${rd ? ` rs-${ping || 'off'}` : ''}"><circle cx="${X}" cy="${Y}" r="34" stroke-dasharray="1 5"/><circle cx="${X}" cy="${Y}" r="58"/><circle cx="${X}" cy="${Y}" r="82" stroke-dasharray="1 5"/><path d="M${X - 82} ${Y}H${X + 82}M${X} ${Y - 82}V${Y + 82}"/>
      <g class="sweep"><path class="wedge" d="M${X} ${Y}L${X + 82} ${Y}A82 82 0 0 0 ${wx} ${wy}Z"/><line x1="${X}" y1="${Y}" x2="${X + 82}" y2="${Y}"/></g>${ping ? `<circle class="ping" cx="${X}" cy="${Y}" r="82"/>` : ''}${lights}</g>
    <circle class="g-track" cx="${X}" cy="${Y}" r="${R}" stroke-dasharray="${arc.toFixed(1)} ${L.toFixed(1)}" transform="rotate(135 ${X} ${Y})"/>
    ${on > 0.5 ? `<circle class="g-arc" cx="${X}" cy="${Y}" r="${R}" stroke-dasharray="${on.toFixed(1)} ${L.toFixed(1)}" style="--full:${L.toFixed(1)}" transform="rotate(135 ${X} ${Y})"/>` : ''}
    <g class="g-ticks">${ticks}</g>
    <g class="north${COMPASS.on ? (COMPASS.h === null ? ' wait' : ' on') : ''}" data-north transform="rotate(${COMPASS.on && COMPASS.h !== null ? (-COMPASS.h).toFixed(1) : 0} ${X} ${Y})"><circle class="hit" cx="${X}" cy="${Y - 116}" r="18"/><path d="M${X} ${Y - 105}l-7 -12h14z"/><text x="${X}" y="${Y - 120}" text-anchor="middle">N</text></g></svg>`;
}
// ---------- the compass ----------
// A north marker on the dial's ring, and a heading in words in the SHTF look. The reading is the phone's own, asked for only once
// the marker is tapped: an iPhone asks its owner each time the app is opened. Nothing is sent anywhere.
const COMPASS = { on: false, h: null, raf: 0, none: false };
const compassWanted = () => { try { return localStorage.getItem('prep.compass') === '1'; } catch (e) { return false; } };
const hdgText = () => (COMPASS.on && COMPASS.h !== null ? `HDG ${String(Math.round(COMPASS.h) % 360).padStart(3, '0')}° ${CP.cardinal(COMPASS.h)}` : COMPASS.on ? (COMPASS.none ? 'No compass on this device' : 'Compass · waiting') : 'Compass');
/** Moves the marker and the words to the latest heading, without drawing the page again. */
function compassPaint() {
  const h = COMPASS.on && COMPASS.h !== null ? COMPASS.h : null;
  for (const g of document.querySelectorAll('.north')) { g.setAttribute('transform', `rotate(${h === null ? 0 : (-h).toFixed(1)} 150 128)`); g.setAttribute('class', `north${COMPASS.on ? (h === null ? ' wait' : ' on') : ''}`); }
  for (const t of document.querySelectorAll('.hdg')) { t.classList.toggle('on', COMPASS.on); const w = t.querySelector('span'); if (w) w.textContent = hdgText(); }
}
function compassEvent(e) {
  const h = CP.headingOf(e, (screen.orientation && screen.orientation.angle) || 0);
  if (h === null) return;
  COMPASS.h = CP.smooth(COMPASS.h, h); COMPASS.none = false;
  if (!COMPASS.raf) COMPASS.raf = requestAnimationFrame(() => { COMPASS.raf = 0; compassPaint(); });
}
/** Starts listening to the phone's compass. ask: this was a tap, so an iPhone may be asked for its permission. */
async function compassStart(ask) {
  const D = window.DeviceOrientationEvent;
  if (!D) { if (ask) toast('This phone gives no compass to the browser.'); return false; }
  if (typeof D.requestPermission === 'function') {
    // An iPhone answers only to a tap, and refuses otherwise: then the marker waits to be tapped. Other phones answer at once.
    try { if ((await D.requestPermission()) !== 'granted') { if (ask) toast('Motion access was refused. Allow it for this site in the browser settings.'); return false; } }
    catch (e) { if (ask) toast('The phone did not allow the compass.'); return false; }
  }
  window.addEventListener('deviceorientationabsolute', compassEvent); window.addEventListener('deviceorientation', compassEvent);
  COMPASS.on = true; COMPASS.h = null; COMPASS.none = false;
  return true;
}
function compassStop() { window.removeEventListener('deviceorientationabsolute', compassEvent); window.removeEventListener('deviceorientation', compassEvent); COMPASS.on = false; COMPASS.h = null; COMPASS.none = false; }
async function toggleCompass() {
  if (COMPASS.on) { compassStop(); try { localStorage.removeItem('prep.compass'); } catch (e) { /* storage blocked */ } compassPaint(); toast('Compass off.'); return; }
  if (!(await compassStart(true))) return;
  try { localStorage.setItem('prep.compass', '1'); } catch (e) { /* storage blocked: it lasts until the app is closed */ }
  compassPaint(); toast('Compass on. Hold the phone flat. It can be out near metal: check it against a landmark.');
  setTimeout(() => { if (COMPASS.on && COMPASS.h === null) { COMPASS.none = true; compassPaint(); toast('No heading from this device. Some give none to the browser.'); } }, 5000);
}
/** One system, opened from its light: its figure, what it means, how its colour is decided, and the way to act on it. */
function openSystem(id) {
  const x = CC.sysOf(id);
  if (!x) return;
  openDlg(() => {
    const mon = monitorNow(), st = mon.states[id] || { level: 'off' }, w = sysWords(id, st);
    dlg.innerHTML = `<div class="dlg sysc"><div class="dlg-head"><span class="thg-h"><span class="th-ico">${svg(sysIcon(x))}</span><h2>${esc(x.name)}</h2></span><button class="btn small" type="button" data-x="close">Close</button></div>
      <div class="pd-out sc-out lv-${st.level}" role="status"><b>${esc(w.value)}</b><span><i class="led lv-${st.level}" aria-hidden="true"></i>${LEVEL_WORD[st.level]}</span></div>
      <p class="sc-say">${esc(w.say)}</p>
      <p class="note">${esc(w.rule)}</p>
      <div class="dlg-foot"><button class="btn small" type="button" data-x="all">All systems</button>${w.go ? `<button class="btn primary grow" type="button" data-x="go">${esc(w.go[0])}</button>` : '<button class="btn primary grow" type="button" data-x="close">Done</button>'}</div></div>`;
    dlg.onclick = e => {
      const b = e.target.closest('[data-x]');
      if (!b) return;
      if (b.dataset.x === 'close') return dlg.close();
      if (b.dataset.x === 'all') return openMonitor();
      if (b.dataset.x === 'go' && w.go) {
        const [, kind, v] = w.go;
        dlg.close();
        if (kind === 'board') { Object.assign(S.f, { area: v, loc: '', q: '', st: '' }); if (S.view === 'supplies') { render(); main.scrollTop = 0; } else location.hash = '#supplies'; }
        else if (kind === 'hash') location.hash = v;
        else if (v === 'watch') openWatch();
        else if (v === 'watch-on') watchOn();
        else if (v === 'ladder') openLevels();
      }
    };
  });
}
/** The command centre in full: every system with its figure, and the choice of which ones Home watches. */
function openMonitor(choose) {
  const s = S.settings;
  let edit = !!choose;
  openDlg(() => {
    const paint = () => {
      const mon = monitorNow(), mw = monitorWords(mon), hidden = new Set(Array.isArray(s.monitorOff) ? s.monitorOff : []);
      const row = x => { const st = mon.states[x.id], w = sysWords(x.id, st), on = !hidden.has(x.id);
        if (edit) return st.na ? `<li><span class="pdev off"><span class="pd-ico">${svg(sysIcon(x))}</span><span class="pd-main"><b>${esc(x.name)}</b><small>${x.id === 'pets' ? 'no pets in this household' : 'nothing here burns stored gas in a cut'}</small></span></span></li>`
          : `<li><label class="pdev"><input type="checkbox" data-on="${x.id}"${on ? ' checked' : ''} aria-label="Watch ${esc(x.name.toLowerCase())}"><span class="pd-ico lv-${st.level}">${svg(sysIcon(x))}</span><span class="pd-main"><b>${esc(x.name)}</b><small>${esc(w.value)}</small></span><i class="led lv-${st.level}" aria-hidden="true"></i></label></li>`;
        if (st.na || !on) return '';
        return `<li><button class="pdev" type="button" data-sys="${x.id}" aria-label="${esc(x.name)}: ${esc(w.value)}. ${LEVEL_WORD[st.level]}. Open it."><span class="pd-ico lv-${st.level}">${svg(sysIcon(x))}</span><span class="pd-main"><b>${esc(x.name)}</b><small>${esc(w.value)}</small></span><i class="led lv-${st.level}" aria-hidden="true"></i><i aria-hidden="true">›</i></button></li>`; };
      dlg.innerHTML = `<div class="dlg puse mon"><div class="dlg-head"><h2>${edit ? 'What Home watches' : 'Command centre'}</h2><button class="btn small" type="button" data-x="close">Close</button></div>
        ${edit ? '<p class="note">Tick what you want a light for on the dial. What you leave out is still counted everywhere else.</p>' : `<div class="mon-top"><span class="sc-line sc-${mw.sys.cls}"><i aria-hidden="true"></i>${esc(mw.sys.line)}</span><span class="sc-line sc-${mw.out.cls}"><i aria-hidden="true"></i>${esc(mw.out.line)}</span></div>`}
        ${CC.GROUPS.map(([g, name]) => { const rows = CC.SYSTEMS.filter(x => x.group === g).map(row).join(''); return rows ? `<span class="mono">${name}${g === 'outside' && S.now && !edit ? ` · forecast read ${agoText(S.now.at)}` : ''}</span><ul class="pdevs">${rows}</ul>` : ''; }).join('')}
        ${edit ? '' : '<p class="note">Each has a light on the dial that brightens as the sweep passes: green is fine, amber is worth a look, red cannot wait, grey is not known. The pulse from the centre is what comes from outside: green when the forecast shows nothing. A forecast is not an official warning, and green is not a promise.</p>'}
        <div class="dlg-foot">${edit ? '<button class="btn primary grow" type="button" data-x="view">Done</button>' : '<button class="btn grow" type="button" data-x="edit">Choose what is watched</button>'}</div></div>`;
    };
    paint();
    dlg.onchange = async e => {
      const id = e.target.dataset.on;
      if (id === undefined) return;
      const off = new Set(Array.isArray(s.monitorOff) ? s.monitorOff : []);
      if (e.target.checked) off.delete(id); else off.add(id);
      s.monitorOff = CC.SYSTEMS.map(x => x.id).filter(k => off.has(k));
      if (await guard(saveSettings)) { const y = dlg.scrollTop; paint(); dlg.scrollTop = y; refresh(); }
    };
    dlg.onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.x === 'close') return dlg.close();
      if (b.dataset.x === 'edit' || b.dataset.x === 'view') { edit = b.dataset.x === 'edit'; paint(); dlg.scrollTop = 0; return; }
      if (b.dataset.sys) return openSystem(b.dataset.sys);
    };
  });
}

const CHEVRONS = n => `<svg class="chev" viewBox="0 0 16 24" aria-hidden="true">${[0, 1, 2].map(i => `<path class="${n > 2 - i || (n > 0 && i === 2) ? 'on' : ''}" d="M1 ${8 + i * 7}l7-7 7 7"/>`).join('')}</svg>`;
const tacManual = () => { try { return localStorage.getItem('prep.skin') === 'tac'; } catch (e) { return false; } };
/** The look. Prep season is the full display. SHTF is black and still, to spare the battery: it is used in Live mode, on a low battery, or when chosen. */
function applySkin() { document.body.classList.toggle('tac', isLive() || !!S.lowBattery || tacManual()); }

/** The head of the home screen: the level and rank, how long the household would last today, the one mission, and the ladder. */
/**
 * Where the household stands on the ladder, as a rank and how far it is toward the next one. The ladder is counted in tens inside
 * the app, but nobody is shown a number out of 100: a rank is a thing you hold, and a percentage says how close the next one is.
 */
function rankNow() {
  const v = levelNow(), cur = LVL.rankOf(v.passed), nxt = v.next ? LVL.rankOf(v.next.n) : null;
  return { v, cur, nxt, pct: v.next && v.built ? Math.max(0, Math.min(99, Math.floor(v.share * 100 + 1e-9))) : 0 };
}
/** The level a mission earns for the thing it belongs to: Home level 1, Bags level 1. */
const thingRung = (t, from) => ((thingsNow().find(x => x.id === t) || {}).rungs || []).find(r => r.from === from) || null;
/** A side check on a thing the rank does wait for: an extra, shown with that thing, that moves neither the rank nor the thing's own level. */
const sideExtra = m => { const r = thingRung(m.c.t, m.n); return !!m.c.opt && !!r && r.of < r.checks.length; };
const missionFor = m => { const r = thingRung(m.c.t, m.n); return `${thingName(m.c.t)}${r && !sideExtra(m) ? ` → level ${r.n}` : ''}`; };
/** Progress drawn, not described: one segment for each day, step or part, filled as far as the household has got. */
const segs = (have, all) => { const per = Math.ceil(all / 14); return Array.from({ length: Math.ceil(all / per) }, (_, i) => `<i style="--f:${Math.max(0, Math.min(1, (have - i * per) / per)).toFixed(2)}"></i>`).join(''); };
function meter(c) {
  const all = Math.max(1, Math.round(C.num(c.of) || 1)), have = Math.max(0, Math.min(all, C.num(c.have) || 0));
  const said = c.unit ? `${fmtDays(have)} of ${all} ${c.unit}` : c.ok ? 'Done' : have > 0 ? 'Partly done' : 'Not done yet';
  return `<div class="meter" role="img" aria-label="${said}"><span class="segs">${segs(have, all)}</span>${c.unit ? `<span class="meter-n"><b>${fmtDays(have)}</b> / ${all} ${c.unit}</span>` : ''}</div>`;
}

function levelCard(more = {}) {
  const R = rankNow(), v = R.v, rank = R.cur, ms = missions(), m = activeMission();
  const done = v.passed ? LVL.LEVELS.find(L => L.n === v.passed).name : '';
  const intro = S.intro ? ' intro' : ''; S.intro = false;
  const all = stopEval(), stops = stopDays(null, all), held = S.settings.bagReserve === true && bagStock().length ? stopDays({ bagReserve: false }) : null, mon = monitorNow(all), mw = monitorWords(mon), pf = proofNow(v.passed);
  let h = `<section class="coach${intro}">`;
  if (S.lowBattery && !tacManual()) h += '<p class="note">Battery is low, so the app is on the SHTF look: black and still.</p>';
  // The dial is the rank: its arc is the way to the next one.
  h += `<button class="lvl" data-act="levels" aria-label="Rank ${rank.n}, ${esc(rank.name)}. ${R.nxt ? (v.built ? `${R.pct}% of the way to ${esc(R.nxt.name)}: ${esc(v.next.name)}.` : `Next is ${esc(R.nxt.name)}: ${esc(v.next.name)}, which the app does not check yet.`) : 'The top rank.'} ${done ? `${esc(done)} is done.` : 'Nothing passed yet.'}${v.passed >= LVL.ESSENTIAL ? ' The essentials are covered.' : ''}${pf.of ? (pf.proven ? ' Proven by drill.' : ` ${pf.done} of ${plural(pf.of, 'drill')} in date.`) : ''} Open the ladder."><span class="dial">${gauge(R.nxt && v.built ? R.pct : 100, mon, mw.ping)}
      <span class="lvl-n">${CHEVRONS(rank.n)}<b>${esc(rank.name)}</b><small>Rank ${rank.tag}${pf.of ? `<span class="pv${pf.proven ? ' all' : ''}" aria-hidden="true">${pf.held.map(x => `<i class="${x.fresh ? 'on' : ''}"></i>`).join('')}</span>` : ''}</small></span>
      <span class="lvl-rank"><span class="mono">${v.passed >= LVL.ESSENTIAL ? `<b class="ess">Essentials covered</b>${R.nxt && v.built ? ` · ${R.pct}% to ${esc(R.nxt.name)}` : ''}` : R.nxt ? `<b>${R.pct}%</b> to ${esc(R.nxt.name)}` : 'Top rank'}</span></span></span></button>`;
  h += `<button class="hdg mono${COMPASS.on ? ' on' : ''}" type="button" data-act="compass" aria-label="Compass. Tap to turn it on or off.">${svg('<circle cx="12" cy="12" r="9"/><path d="m15.5 8.500-2 5-5 2 2-5z"/>')}<span>${hdgText()}</span></button>`;      // the one way to turn the compass on, in both looks
  // What needs attention, by name: the lights on the dial are small, so each one that is red or amber is also a button here.
  const need = mon.list.filter(x => ['warn', 'watch'].includes(mon.states[x.id].level)).sort((p, q) => (mon.states[q.id].level === 'warn') - (mon.states[p.id].level === 'warn'));
  if (need.length) h += `<div class="needs" role="group" aria-label="Needs attention">${need.slice(0, 4).map(x => `<button class="need lv-${mon.states[x.id].level}" type="button" data-act="levels" data-sys="${x.id}" aria-label="${esc(x.name)}: ${mon.states[x.id].level === 'warn' ? 'red' : 'to watch'}. Open it."><i aria-hidden="true"></i>${esc(x.name)}</button>`).join('')}${need.length > 4 ? `<button class="need more" type="button" data-act="monitor" aria-label="And ${need.length - 4} more. Open the command centre.">+${need.length - 4}</button>` : ''}</div>`;
  // Overwatch speaks under the dial: one line, the weightiest thing, from the app's own rules. Muted, the mark alone stays.
  const ow0 = owMoves(all, mw)[0], brief = ow0.kind === 'warn' || ow0.kind === 'watch' || owMuted() ? null : owBriefNow(all), ow = brief && brief.fresh ? { kind: 'ai', text: brief.line } : ow0;      // a warning from the rules, at home or outside, is never covered by a briefing
  h += owMuted() ? `<button class="owline quiet" type="button" data-act="overwatch" aria-label="Overwatch. Its words are off. Open it.">${OW_MARK}<span class="mono">Overwatch</span></button>`
    : `<button class="owline k-${ow.kind}" type="button" data-act="overwatch" aria-label="Overwatch${ow.kind === 'ai' ? ' AI' : ''}: ${esc(OW.line([ow]))} Open it.">${OW_MARK}<span class="ow-t"><span class="mono">Overwatch${ow.kind === 'ai' ? ' AI · briefing' : ''}</span><b>${esc(OW.line([ow]))}</b></span><i aria-hidden="true">›</i></button>`;
  h += `<div class="reads-top mono">If everything stopped today<button class="whyb" type="button" data-act="explain" aria-label="Why these numbers? Overwatch explains.">Why ›</button></div><div class="reads">${stops.map((r, i) => { const d = r.days, x = held ? Math.max(0, (held[i].days ?? 0) - (d ?? 0)) : 0, cls = d === null ? 'none' : d < 1 ? 'bad' : d < 3 ? 'low' : 'ok';
      return `<button class="read r-${cls}" type="button" data-act="board" data-v="${r.id}" aria-label="${r.label}: ${d === null ? 'not logged' : `${readDays(d)} days`}${x >= 0.05 ? `, and ${fmtDays(x)} more held back in the grab bags` : ''}. Open the ${r.label.toLowerCase()} page."><span class="mono">${areaIcon(r.id)}${r.label}</span><span class="read-n"><b>${readDays(d)}</b><small>${d === null ? 'not logged' : r.id === 'power' && ownUse() ? 'days at your use' : 'days'}</small></span><span class="bar${x >= 0.05 ? ' has-res' : ''}"><i style="width:${d === null ? 0 : Math.round(Math.min(1, d / 14) * 100)}%;animation-delay:${0.4 + i * 0.15}s"></i>${x >= 0.05 ? `<i class="res" style="width:${Math.max(2, Math.round(Math.min(1, x / 14) * 100))}%"></i>` : ''}</span></button>`; }).join('')}</div>${held && stops.some((r, i) => (held[i].days ?? 0) - (r.days ?? 0) >= 0.05) ? '<button class="reads-res mono" type="button" data-act="reserve"><i></i>more in the grab bags, held back for leaving</button>' : ''}`;
  if (m) {
    const first = v.next ? ms.filter(x => !x.c.ok).map(x => x.b.title).join(', ') : '';
    const note = m.off ? 'All skipped for now. This is still first.' : m.c.opt ? 'A side mission. Your rank does not wait for it.' : v.next && m.n > v.next.n ? `Counts toward ${LVL.rankOf(m.n).name}. First: ${first}.` : '';
    h += `<div class="mission${m.c.opt ? ' side' : ''}"><i class="hud h1"></i><i class="hud h2"></i><i class="hud h3"></i><i class="hud h4"></i>
      <div class="mi-top"><span class="mono sig"><i class="pulse"></i>${m.c.opt ? 'Side mission' : 'Active mission'}</span>${locOfThing(m.c.t) ? `<span class="mono">${esc(thingName(m.c.t))}</span>` : ''}</div>
      <div class="mi-head"><span class="mi-ico">${missionIcon(m.c)}</span><h2>${esc(m.b.title)}</h2></div>
      ${meter(m.c)}
      ${m.c.add ? `<p class="mi-add"><b>${esc(m.c.add)}</b>${m.c.hint ? `<span>${esc(m.c.hint)}</span>` : ''}</p>` : `<p class="mi-step">${esc(m.c.step)}</p>`}
      <div class="mi-act"><button class="btn primary" data-act="mission-go" data-k="${esc(m.key)}">${esc(m.b.go)}</button></div>
      <div class="mi-links"><button class="mono" type="button" data-act="mission" data-k="${esc(m.key)}">Why and how</button>${canSkip(m.key) ? `<button class="mono mi-skip" type="button" data-act="mission-skip" data-k="${esc(m.key)}" aria-label="Skip for now, next mission">Skip ›</button>` : ''}</div>
      ${note ? `<p class="mi-note">${esc(note)}</p>` : ''}</div>`;
  } else if (v.next) {
    h += `<div class="mission"><div class="mi-top"><span class="mono sig">Next rank</span><span class="mono">${esc(R.nxt.name)}</span></div><h2>${esc(v.next.name)}</h2>
      <p class="mi-step">${esc(v.next.can)} Not checked by the app yet.</p></div>`;
  }
  // Under the mission, the level of each thing on its own: work on one shows here at once, even while another holds the rank back.
  const th = thingsNow();
  if (th.length) more.things = `<div class="things"><div class="reads-top mono">Your levels</div><div class="thing-row">${th.map((T, i) => `<button class="thing${T.next ? '' : ' full'}" data-act="thing" data-v="${T.id}" aria-label="${esc(T.name)}: level ${T.level}. ${T.next ? `Next: ${esc(T.next.name)}, ${T.next.done} of ${T.next.of} done.` : 'Everything the app can check here is done.'}">
      <span class="th-top"><span class="th-ico">${thingIcon(T.id)}</span><b>${T.level}</b></span><span class="th-name">${esc(T.name)}</span>
      <span class="bar"><i style="width:${Math.round(T.share * 100)}%;animation-delay:${1 + i * 0.12}s"></i></span></button>`).join('')}
      <button class="thing add" data-act="places" aria-label="Places: add a bag, a vehicle or a safe house, or say what each location is."><span class="th-top"><span class="th-ico">${svg(ICON.plus)}</span></span><span class="th-name">Places</span></button></div></div>`;
  more.rungs = `<button class="rungs" data-act="ladder" aria-label="Open the ladder of ranks"><span class="rungs-top"><span class="mono">Ranks</span></span>
      <span class="rung-row">${LVL.LEVELS.map(L => `<span class="rung${L.n <= v.passed ? ' done' : v.next && L.n === v.next.n ? ' now' : ''}"><i></i><small>${L.n / 10}</small></span>`).join('')}</span></button>`;
  return h + '</section>';
}

// ---------- the brain layer ----------
// Every call to a model goes through viaBrain: the cap, the household's allowance, a confirmation that says what is sent and what
// it is likely to cost, then the count of what it did cost. The figures are kept on this phone only, beside the key.
const owGet = (k, d) => { try { const v = JSON.parse(localStorage.getItem('prep.ow.' + k) || 'null'); return v === null ? d : v; } catch (e) { return d; } };
const owSet = (k, v) => { try { if (v === null) localStorage.removeItem('prep.ow.' + k); else localStorage.setItem('prep.ow.' + k, JSON.stringify(v)); } catch (e) { /* storage blocked: it lasts until the app is closed */ } };
const owCtl = () => { const c = { mode: 'ask', daily: false, cap: 5, ...owGet('ctl', {}) }; return { mode: c.mode === 'small' ? 'small' : 'ask', daily: c.daily === true, cap: Math.max(0, C.num(c.cap) ?? 5) }; };
const owLedger = () => { const L = owGet('led', null), ym = BR.monthOf(nowISO()); return L && L.ym === ym ? L : BR.emptyLedger(ym); };
const owLog = () => { const l = owGet('log', []); return Array.isArray(l) ? l : []; };
const agoWords = iso => { const t = agoText(iso); return t === 'now' ? 'just now' : t; };
const modelName = id => ((MODELS.find(m => m.id === id) || { label: id || 'no model' }).label || '').replace(/ \(.*$/, '');
const JOB_NAME = { label: 'Read a label', place: 'Placement', review: 'Review', brief: 'Briefing', test: 'Key test', intel: 'Gear intel' };
const BRAIN = { permits: [], auto: false, paint: false };
setBrain({
  allow: () => BRAIN.permits.length > 0,
  used: (model, usage) => {
    const u = BR.usageOf(usage), e = { at: nowISO(), job: (BRAIN.permits[BRAIN.permits.length - 1] || {}).job || '', model, ...u, usd: BR.cost(model, u) };
    const before = owLedger(), after = BR.addUse(before, e), cap = owCtl().cap;
    owSet('led', after); owSet('log', [e, ...owLog()].slice(0, 100));
    if (BR.crossed(before.usd, after.usd, cap)) toast(`Online AI: ${BR.usd(after.usd)} of this month's ${BR.usd(cap)} cap is used.`);
  },
});
/** What a job is likely to use, from this phone's own last runs of it where there are any. */
const owEst = (job, { chars = 0, images = 0, searches = 0 } = {}) => { const model = S.settings.apiModel; return BR.estimate({ model, chars, images, searches, history: owLog().filter(x => x.job === job && x.model === model) }); };
const estText = e => `≈ ${n0(e.tokens >= 1000 ? Math.round(e.tokens / 100) * 100 : e.tokens)} tokens · ${e.usd !== null ? BR.usd(e.usd) : 'no price for this model'}${e.unsure ? ' · rough until the first run' : ''}`;
/**
 * Runs one job on the online model, if it may go. sends: what leaves the phone, in words. confirmed: the job's own screen has a
 * button that says so, and it was pressed. single: one call, not a batch. quiet: nobody is there to ask (a background refresh).
 * Returns what fn returns, or undefined when nothing was sent. An error from the call itself is thrown, as before.
 */
async function viaBrain(job, { chars = 0, images = 0, searches = 0, sends = '', keeps = '', confirmed = false, single = true, quiet = false }, fn) {
  if (!S.apiKey) { if (!quiet) toast(keyAsk('Add a key in Settings to use the online AI.')); return undefined; }
  const ctl = owCtl(), est = owEst(job, { chars, images, searches }), g = BR.gate({ ledger: owLedger(), cap: ctl.cap, est, mode: ctl.mode, single, confirmed, ym: BR.monthOf(nowISO()) });
  if (!g.ok) { if (!quiet) toast(`${g.why === 'cap' ? `This month's cap of ${BR.usd(ctl.cap)} is reached` : `This would pass this month's cap of ${BR.usd(ctl.cap)}`}, so nothing was sent. The cap is in Overwatch.`); return undefined; }
  if (g.ask) {
    if (quiet) return undefined;
    const always = single && est.tokens <= BR.SMALL && !est.unsure && ctl.mode !== 'small';
    const v = await choose('', [['go', 'Send'], ...(always ? [['always', 'Send · stop asking for small calls']] : [])],
      `<span class="mono gate-k">Send to the online AI?</span><b class="gate-job">${esc(JOB_NAME[job] || job)}</b>
       <span class="gate-chips"><span>${esc(modelName(S.settings.apiModel))}</span><span class="mono">${esc(estText(est))}</span></span>
       <span class="gate-row"><i>Sends</i><span>${esc(sends)}</span></span>${keeps ? `<span class="gate-row"><i>Keeps</i><span>${esc(keeps)}</span></span>` : ''}`);
    if (!v) return undefined;
    if (v === 'always') owSet('ctl', { ...owGet('ctl', {}), mode: 'small' });
  }
  BRAIN.permits.push({ job });
  try { return await fn(); } finally { BRAIN.permits.pop(); }
}
/** The household's places as stand-ins, for anything sent to a model. */
const placeAliases = () => BR.aliasMap(S.settings.locations, kindOf);
/**
 * What a briefing is made from: the rank, the three readings, the mission, what the rules raise, what the answers flag. No item
 * names and no photos; place names are swapped for stand-ins before it is sent.
 */
function owFacts(all) {
  // What goes to the online model. Nothing about health is in it: no answer about a body, no health mission, no health supply.
  const r = all || stopEval(), R = rankNow(), am = (x => (x && !isHealthCheck(x.c) ? x : null))(activeMission()), m = (x => ({ ...x, flags: x.flags.filter(f => !isHealthFlag(f.key)) }))(todoModel()), ms = owMoves(r, null, true);
  return [`Household: ${whoText(S.settings)}.`, `Rank: ${R.cur.name}${R.nxt ? `, ${R.pct}% of the way to ${R.nxt.name}` : ''}.`,
    `If taps, power and shops all stopped today, at the bare minimum: ${stopDays(null, r).map(x => `${x.label} ${x.days === null ? 'nothing logged' : readDays(x.days) + ' days'}`).join('; ')}.`,
    am ? `Active mission: ${am.b.title}${am.c.add ? ` (${am.c.add}${am.c.hint ? ', ' + am.c.hint : ''})` : ''}.` : 'No mission is open.',
    `What the app's own rules raise, weightiest first: ${ms.map(x => x.text + (x.sub ? ` (${x.sub})` : '')).join('; ')}.`,
    m.flags.length ? `Flagged by their own answers: ${m.flags.slice(0, 5).map(x => x.f.text).join(' ')}` : '',
    `Things the app cannot count until a question is answered: ${m.finds.length}. Dated things that run out within 30 days: ${m.dates.d30.length}.`].filter(Boolean).join('\n');
}
/** The last briefing from the online model, with whether what it was made from still stands. null when there is none. */
function owBriefNow(all) { const b = owGet('brief', null); return b && b.line ? { ...b, fresh: b.mark === BR.mark(owFacts(all)) } : null; }
/** Asks the online model for a briefing, checks it, and keeps it. quiet: the daily refresh the household switched on. */
async function owBrief(quiet) {
  if (!navigator.onLine) { if (!quiet) toast('You are offline. A briefing needs a connection.'); return false; }
  const facts = owFacts(), A = placeAliases(), sent = BR.swap(facts, A.out);
  let json;
  try {
    json = await viaBrain('brief', { chars: sent.length + BR.BRIEF_SYSTEM.length, quiet, confirmed: quiet, sends: 'Rank, days of water, food and power, your mission, what the app flags.', keeps: 'Item names, place names, photos, anything about health.' },
      () => askJson({ apiKey: S.apiKey, model: S.settings.apiModel, system: BR.BRIEF_SYSTEM, prompt: sent }));
  } catch (x) { if (!quiet) toast(x && x.userMessage ? x.userMessage : 'The briefing did not come. Try again.'); return false; }
  if (json === undefined) return false;
  const b = BR.cleanBrief(json, sent);
  if (!b) { if (!quiet) toast('The answer quoted a figure the app never gave it, so it was not kept.'); return false; }
  owSet('brief', { at: nowISO(), mark: BR.mark(facts), model: S.settings.apiModel, line: BR.swap(b.line, A.back), points: b.points.map(p => BR.swap(p, A.back)) });
  return true;
}
/** The daily briefing, when the household has switched it on: once a day at most, never when muted, offline or over the cap. */
function owAuto() {
  const ctl = owCtl(), day = today();
  if (!ctl.daily || BRAIN.auto || owMuted() || !S.apiKey || navigator.onLine === false || isLive() || owGet('try', '') === day) return;
  const b = owGet('brief', null);
  if (b && String(b.at || '').slice(0, 10) === new Date().toISOString().slice(0, 10) && b.mark === BR.mark(owFacts())) return;
  BRAIN.auto = true; owSet('try', day);
  owBrief(true).then(ok => { BRAIN.auto = false; if (ok && S.view === 'ready' && !dlg.open) render(); }).catch(() => { BRAIN.auto = false; });
}

// ---------- Overwatch ----------
// One panel for everything the app works out or asks a model about. Step one is rules only: what matters most today, the watch
// outside, and the ways into the jobs. Nothing here calls a model unless a button that says so is pressed.
const OW_MARK = '<svg class="owm" viewBox="0 0 48 48" aria-hidden="true"><circle class="owm-ring r1" cx="24" cy="24" r="21" pathLength="100" stroke-dasharray="22 11 30 37"/><circle class="owm-ring r2" cx="24" cy="24" r="15.5" pathLength="100" stroke-dasharray="40 10 12 38"/><circle class="owm-ring r3" cx="24" cy="24" r="10" pathLength="100" stroke-dasharray="7 5.5"/><circle class="owm-halo" cx="24" cy="24" r="4.2"/><circle class="owm-core" cx="24" cy="24" r="4.2"/></svg>';
/** Whether Overwatch's words on Home are off, on this device. */
const owMuted = () => { try { return localStorage.getItem('prep.ow.mute') === '1'; } catch (e) { return false; } };
/** What matters most right now, from the app's own figures: the watch outside, what runs out first, the household's flags, dates. */
/** What the app's own rules raise. online: the list is to be sent to the online model, so anything about health is left out of it. */
function owMoves(all, mw, online) {
  const r = all || stopEval(), w = mw || monitorWords(monitorNow(r)), m = todoModel(), am = (x => (online && x && isHealthCheck(x.c) ? null : x))(activeMission());
  return OW.moves({ reads: stopDays(null, r), threat: ['warn', 'watch'].includes(w.ping) ? { text: w.out.line, level: w.ping } : null,
    flags: m.flags.filter(x => !(online && isHealthFlag(x.key))).map(x => ({ text: x.f.text, where: x.f.section })), due30: m.dates.d30.length, mission: am ? { title: am.b.title, add: am.c.add || '' } : null });
}
/** A check of the ladder that is about health, and a flag raised by an answer about someone's health or body. Neither is ever sent online. */
const isHealthCheck = c => !!c && ['toilet', 'meds'].includes(c.topic || c.id);
const isHealthFlag = key => SIT.HEALTH_QS.includes(String(key || '').split(':')[1]);
/**
 * The brains Overwatch can think with, each with where it stands. The rules engine is always on: it reads the whole of the
 * household's state on the phone and answers at once. Claude is called only when a job that says so is started, with the
 * household's own key. A model running at home is the third, and is not built yet: it says so.
 */
function owBrains() {
  const key = !!S.apiKey, B = [['on', 'Rules engine', 'live'], [key ? 'on' : 'off', 'Online AI', key ? 'Claude · ready' : keyMode() === 'locked' ? 'key locked' : 'add a key'], ['soon', 'Local AI', 'soon']];
  return `<div class="ow-brains" role="group" aria-label="What Overwatch thinks with: the rules engine is live, the online AI is ${key ? 'ready, with Claude' : 'waiting for a key'}, a local model is coming.">${B.map(([st, nm, say]) => `<span class="ow-b b-${st}"><i aria-hidden="true"></i><b>${nm}</b><small>${say}</small></span>`).join('')}</div>
    <p class="note ow-what">A hybrid mind. It reads your whole setup on this phone and answers at once; it calls an online AI for deeper analysis when you ask; and a model on your own machine can take over when the internet is gone.</p>`;
}
/** The briefing from the online model, as the panel shows it: when it was made, by what, and whether things have changed since. */
function owBriefHTML(all) {
  const b = owBriefNow(all), key = !!S.apiKey;
  return `<span class="mono ow-sec">Briefing · online AI</span>
    ${b ? `<div class="ow-brief${b.fresh ? '' : ' old'}"><span class="mono">${esc(modelName(b.model))} · ${esc(agoWords(b.at))}${b.fresh ? '' : ' · from before your last change'}</span><b>${esc(b.line)}</b>${b.points.length ? `<ul>${b.points.map(p => `<li>${esc(p)}</li>`).join('')}</ul>` : ''}</div>` : ''}
    <div class="actions start">${key ? `<button class="btn small" type="button" data-x="brief">${b ? 'Brief me again' : 'Brief me'}</button><span class="mono ow-cost">${estText(owEst('brief', { chars: 1600 }))}</span>` : '<button class="btn small" type="button" data-x="key">Add a key to be briefed</button>'}</div>`;
}
/** What the online model last proposed and the household has not dealt with yet: moves to tick, a review to read. */
function owKept() {
  const k = owGet('keep', {}), ids = new Map(live().map(i => [i.id, i])), out = [];
  const moves = k.place && k.place.result ? (k.place.result.moves || []).filter(m => { const it = ids.get(m.id); return it && (it.location || '') === m.from && (C.num(it.qty) || 0) >= m.qty && S.settings.locations.includes(m.to); }) : [];
  if (moves.length) out.push({ kind: 'place', at: k.place.at, n: moves.length, moves });
  if (k.review && k.review.result) out.push({ kind: 'review', at: k.review.at, n: (k.review.result.findings || []).length });
  const drafts = k.intel && Array.isArray(k.intel.drafts) ? k.intel.drafts.filter(d => d && (d.ids || [d.id]).some(id => ids.has(id))) : [];
  if (drafts.length) out.push({ kind: 'intel', at: k.intel.at, n: drafts.length, drafts });
  return out;
}
function owKeptHTML() {
  const k = owKept();
  return k.length ? `<span class="mono ow-sec">Waiting for you</span>${k.map(x => `<button class="ow-tray" type="button" data-x="kept" data-v="${x.kind}"><span><b>${x.kind === 'place' ? `${plural(x.n, 'move')} to tick` : x.kind === 'intel' ? `Gear intel: ${plural(x.n, 'piece')} to check` : `Review: ${plural(x.n, 'finding')}`}</b><small>proposed ${esc(agoWords(x.at))}</small></span><i aria-hidden="true">›</i></button>`).join('')}` : '';
}
/** This month's use of the online model on this phone, the allowance, the cap, and the last calls. */
function owUsageHTML() {
  const L = owLedger(), c = owCtl(), log = owLog().slice(0, 20), pct = c.cap > 0 ? Math.min(100, Math.round(L.usd / c.cap * 100)) : 0;
  const when = iso => new Date(iso).toLocaleString(LOC, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  return `<span class="mono ow-sec">Online AI use · this month · this phone</span>
    <div class="ow-use" role="img" aria-label="${BR.usd(L.usd)} used this month${c.cap > 0 ? ` of a cap of ${BR.usd(c.cap)}` : ', with no cap'}. ${plural(L.calls, 'call')}, ${n0(L.in + L.out)} tokens.">
      <div class="ow-use-n"><b>${BR.usd(L.usd)}</b><span>${c.cap > 0 ? `of ${BR.usd(c.cap)}` : 'no cap'}</span><small>${plural(L.calls, 'call')} · ${n0(L.in + L.out)} tokens${L.unpriced ? ` · ${L.unpriced} with no price` : ''}</small></div>
      <span class="ow-use-bar${pct >= 100 ? ' full' : pct >= 80 ? ' near' : ''}" aria-hidden="true"><i style="width:${pct}%"></i></span></div>
    <div class="ow-ctl" role="group" aria-label="Before a call">
      <label class="c"><input type="radio" name="ow-mode" value="ask"${c.mode === 'ask' ? ' checked' : ''}><span>Ask before every call</span></label>
      <label class="c"><input type="radio" name="ow-mode" value="small"${c.mode === 'small' ? ' checked' : ''}><span>Allow small calls without asking <small>single calls under ${n0(BR.SMALL)} tokens; a batch always asks</small></span></label>
      <label class="c"><input id="ow-daily" type="checkbox"${c.daily ? ' checked' : ''}><span>Fetch a briefing once a day <small>without asking, while a key is saved and Home's words are on</small></span></label>
      <label class="f ow-cap">Monthly cap, USD<input id="ow-cap" type="number" inputmode="decimal" min="0" step="0.5" value="${esc(String(c.cap))}"><small>At the cap nothing more is sent. 0 is no cap.</small></label></div>
    <details class="why ow-log"><summary class="mono">The last calls · ${log.length}</summary>${log.length ? `<ul class="plain">${log.map(e => `<li><span class="ow-lj"><b>${esc(JOB_NAME[e.job] || e.job || 'Call')}</b><b class="mono">${e.usd !== null && e.usd !== undefined ? BR.usd(e.usd) : 'no price'}</b></span><small>${esc(when(e.at))} · ${esc(modelName(e.model).replace(/^Claude /, ''))} · ${n0(e.in)} in · ${n0(e.out)} out${e.searches ? ` · ${e.searches} searches` : ''}</small></li>`).join('')}</ul>` : '<p class="note">No call has been made from this phone yet.</p>'}</details>
    <details class="why ow-how"><summary class="mono">How this is counted</summary><p class="note">On this phone, from what each reply reports, at the prices published on ${esc(fdate(BR.PRICES_AT))}. Your real bill is in your provider's console: set a spend limit on the key there too. The cap stops the next call, so one call can end a little over it.</p></details>`;
}
function openOverwatch() {
  openDlg(() => {
    const GO = { watch: 'Open', todo: 'To do', mission: 'Start' };
    const paint = () => {
      const all = stopEval(), mon = monitorNow(all), mw = monitorWords(mon), ms = owMoves(all, mw).slice(0, 3), muted = owMuted(), n = live().length, gi = intelCands().length;
      const job = (x, icon, name, sub, on = true) => `<button class="ow-job${on ? '' : ' wait'}" type="button" ${on ? `data-x="${x}"` : 'aria-disabled="true" tabindex="-1"'} aria-label="${name}: ${sub}">${svg(icon)}<b>${name}</b><small>${sub}</small></button>`;
      dlg.innerHTML = `<div class="dlg ow"><div class="dlg-head"><span class="ow-h">${OW_MARK}<h2>Overwatch</h2></span><button class="btn small" type="button" data-x="close">Close</button></div>
        ${owBrains()}
        <span class="mono ow-sec">Today</span>
        <div class="ow-moves">${ms.map((x, i) => `<div class="ow-move k-${x.kind}"><span class="ow-n" aria-hidden="true">${i + 1}</span><span class="ow-mt"><b>${esc(x.text)}</b>${x.sub ? `<small>${esc(x.sub)}</small>` : ''}</span>${x.go ? `<button class="btn small" type="button" data-go="${esc(x.go)}">${GO[x.go] || 'Open'}</button>` : ''}</div>`).join('')}</div>
        ${owBriefHTML(all)}
        ${owKeptHTML()}
        <span class="mono ow-sec">Watch</span>
        <button class="lvl-scan" type="button" data-x="monitor" aria-label="Command centre. ${esc(mw.said)}. Open it."><span class="sc-line sc-${mw.sys.cls}"><i aria-hidden="true"></i>${esc(mw.sys.line)}</span><span class="sc-line sc-${mw.out.cls}"><i aria-hidden="true"></i>${esc(mw.out.line)}</span></button>
        <span class="mono ow-sec">Jobs</span>
        <div class="ow-jobs">${job('intake', '<path d="M12 4v10M8 10l4 4 4-4M5 19h14"/>', 'Intake', 'Bring in a list you keep')}
          ${job('place', '<path d="M4 8h12M12 4l4 4-4 4M20 16H8M12 12l-4 4 4 4"/>', 'Placement', n ? 'Online AI: where things should go' : 'Log something first', n > 0)}
          ${job('review', '<path d="M9 11.5l2 2 4-4.5M5 4h14v16H5z"/>', 'Review', n ? 'Online AI: checks your stockpile' : 'Log something first', n > 0)}
          ${job('intel', '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.500"/>', 'Gear intel', gi ? `Online AI: looks up ${plural(gi, 'piece')}` : 'Give a piece a brand first', gi > 0)}
          ${job('explain', '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.500 2.300c-.7.4-1 .9-1 1.700M12 17h0"/>', 'Explain', 'Why a number is what it is')}</div>
        <p class="note">The online AI is Claude today, with your own key. Each job says on its own screen what it sends, and waits for its button.</p>
        ${owUsageHTML()}
        <div class="ow-foot"><label class="c"><input id="ow-mute" type="checkbox"${muted ? '' : ' checked'}><span>Say it on Home</span></label></div></div>`;
    };
    paint();
    dlg.onchange = e => {
      const t = e.target;
      if (t.name === 'ow-mode' || t.id === 'ow-daily' || t.id === 'ow-cap') {      // the household's allowance, kept on this phone
        if (BRAIN.paint) return;      // a field that loses focus as the panel is redrawn reports its change a second time
        const c = owGet('ctl', {}), capv = t.id === 'ow-cap' ? C.num(t.value) : 0;
        if (capv === null || capv < 0) { t.value = String(owCtl().cap); return toast('Type an amount. 0 is no cap.'); }      // an emptied field is not a wish for no cap
        if (t.name === 'ow-mode') c.mode = t.value === 'small' ? 'small' : 'ask'; else if (t.id === 'ow-daily') c.daily = t.checked; else c.cap = capv;
        owSet('ctl', c); const top = dlg.scrollTop; BRAIN.paint = true; try { paint(); } finally { BRAIN.paint = false; } dlg.scrollTop = top;
        toast(t.id === 'ow-cap' ? (owCtl().cap > 0 ? `Cap: ${BR.usd(owCtl().cap)} a month.` : 'No cap is set.') : t.id === 'ow-daily' ? (t.checked ? 'A briefing may be fetched once a day, without asking.' : 'No briefing is fetched unless you ask.') : c.mode === 'small' ? 'Small single calls go without asking.' : 'Every call asks first.');
        return;
      }
      if (e.target.id !== 'ow-mute') return;
      try { if (e.target.checked) localStorage.removeItem('prep.ow.mute'); else localStorage.setItem('prep.ow.mute', '1'); } catch (err) { /* storage blocked: the choice lasts until the app is closed */ }
      if (S.view === 'ready') render();
      toast(e.target.checked ? 'Overwatch speaks on Home.' : 'Words off on Home. The mark stays.');
    };
    dlg.onclick = e => {
      const b = e.target.closest('[data-x], [data-go]'); if (!b) return;
      const x = b.dataset.x, go = b.dataset.go;
      if (x === 'close') return dlg.close();
      if (x === 'monitor') return openMonitor();
      if (x === 'intake') return openIntake();
      if (x === 'place' || x === 'review') return openAdvisor(x);
      if (x === 'explain') return openExplain('');
      if (x === 'kept') return b.dataset.v === 'intel' ? openIntel(true) : openAdvisor(b.dataset.v, true);
      if (x === 'intel') return openIntel(false);
      if (x === 'key') { dlg.close(); OPEN.add('key'); location.hash = '#more'; return; }
      if (x === 'brief') { b.disabled = true; b.textContent = 'Asking…'; return owBrief(false).then(ok => { if (dlg.querySelector('.dlg.ow')) { const top = dlg.scrollTop; paint(); dlg.scrollTop = top; } if (ok) { toast('Briefed.'); if (S.view === 'ready') render(); } }); }
      if (!go) return;
      dlg.close();
      if (go === 'watch') openMonitor();
      else if (go === 'todo') location.hash = '#todo';
      else if (go === 'mission') { const am = activeMission(); if (am) goAct(am.c.act, am.key); }
      else if (go.startsWith('board:')) { const id = go.slice(6);
        if (id === 'water') location.hash = '#water';
        else { Object.assign(S.f, { area: id, loc: '', q: '', st: '' }); if (S.view === 'supplies') { render(); main.scrollTop = 0; } else location.hash = '#supplies'; } }
    };
  });
}
/**
 * Why a number is what it is. The three readings on Home, each as the sum the app did: what there is, what a day takes, the days,
 * and where two things could set the days, which one does. Then what would reach the next length. All of it is the app's own
 * arithmetic, so it is instant and works offline. id: water | food | power, or '' for the one that runs out first.
 */
function openExplain(id) {
  openDlg(() => {
    const NAMES = { water: 'Water', food: 'Food', power: 'Power' };
    let cur = id;
    const paint = () => {
      const all = stopEval(), reads = stopDays(null, all);
      if (!NAMES[cur]) cur = (reads.filter(r => r.days !== null).sort((a, b) => a.days - b.days)[0] || reads[0]).id;
      const n = all.needs.find(z => z.id === cur), rd = reads.find(r => r.id === cur), x = n && rd.days !== null ? OW.explain(n) : null;
      const q = v => (v >= 100 ? n0(v) : n1(v)), unit = u => (u === 'person-days' || u === 'pet-days' ? 'days' : u);
      let body;
      if (!x) body = `<p class="ow-q">No ${NAMES[cur].toLowerCase()} is logged yet</p><p class="note">Nothing can be counted until something is logged.</p><div class="actions start"><button class="btn primary" type="button" data-go="board:${cur}">Open ${NAMES[cur].toLowerCase()}</button></div>`;
      else {
        const L = x.limit, st = cur === 'water' && n.info ? n.info.stock || {} : null, stored = st ? (st.sealed || 0) + (st.filled || 0) : 0, extra = st ? L.have - stored : 0;
        const steps = [];
        if (st) {
          steps.push(['Stored at home, to drink', `${q(stored)} L`]);
          // What is held back is the reserve: a sealed day that is not counted. Only what is left after it is called anything else.
          const held = Math.min(st.reserve || 0, Math.max(0, stored)), rest = extra + held;
          if (held >= 0.05) steps.push(['Kept back as your reserve: a sealed day', `− ${q(held)} L`]);
          if (Math.abs(rest) >= 0.05) steps.push([rest > 0 ? 'Other water at home, made safe to drink' : 'Washing and cooking draw on it', `${rest > 0 ? '+' : '−'} ${q(Math.abs(rest))} L`]);
          steps.push(['A day, for everyone at home', `${q(L.perDay)} L`]);
        }
        for (const l of x.lines.length > 1 ? x.lines : []) steps.push([`${l.label}: ${q(l.have)} ${unit(l.unit)} ÷ ${q(l.perDay)} a day`, `${fmtDays(l.days)} d`, l.sets]);
        if (S.settings.bagReserve === true && bagStock().length) steps.push(['What is in the grab bags', 'held back']);
        body = `<p class="ow-q">Why ${readDays(rd.days)} days of ${NAMES[cur].toLowerCase()}?</p>
          <div class="ow-eq" role="img" aria-label="${q(L.have)} ${unit(L.unit)} of ${esc(L.label.toLowerCase())}, divided by ${q(L.perDay)} a day, is ${readDays(rd.days)} days."><span><b>${q(L.have)}</b><small>${unit(L.unit)} · ${esc(L.label.toLowerCase())}</small></span><em aria-hidden="true">÷</em><span><b>${q(L.perDay)}</b><small>${unit(L.unit)} a day</small></span><em aria-hidden="true">=</em><span class="res"><b>${readDays(rd.days)}</b><small>days</small></span></div>
          ${steps.length ? `<div class="ow-steps">${steps.map(s => `<div class="ow-step${s[2] ? ' sets' : ''}"><span>${esc(s[0])}</span><b>${esc(s[1])}</b>${s[2] ? '<em class="mono">sets the days</em>' : ''}</div>`).join('')}</div>` : ''}
          <p class="note">Read at the Bare minimum, with the taps, the power and the shops all off.</p>
          ${x.next ? `<span class="mono ow-sec">What moves it most</span><div class="ow-move"><span class="ow-n" aria-hidden="true">+</span><span class="ow-mt"><b>${q(x.next.add)} ${unit(x.next.unit)} more reaches ${x.next.mark} days</b><small>${esc(L.label)}${MARK_NAME[x.next.mark] ? ` · ${MARK_NAME[x.next.mark].toLowerCase()}` : ''} · at the Bare minimum</small></span><button class="btn small" type="button" data-go="board:${cur}">Open</button></div>
            ${x.next.mark >= 7 ? '<p class="note">A rank from a week up is measured at Normal, not the Bare minimum, so its mission asks for more than this.</p>' : ''}` : ''}`;
      }
      dlg.innerHTML = `<div class="dlg ow owx"><div class="dlg-head"><span class="ow-h">${OW_MARK}<h2>Overwatch</h2></span><button class="btn small" type="button" data-x="close">Close</button></div>
        <span class="ow-brain" role="note"><i aria-hidden="true"></i>Rules engine · instant, on this phone</span>
        <div class="lo-seg owx-seg" role="group" aria-label="Which number">${reads.map(r => `<button type="button" data-x="pick" data-v="${r.id}" aria-pressed="${r.id === cur}">${r.label}</button>`).join('')}</div>
        ${body}</div>`;
    };
    paint();
    dlg.onclick = e => {
      const b = e.target.closest('[data-x], [data-go]'); if (!b) return;
      if (b.dataset.x === 'close') return dlg.close();
      if (b.dataset.x === 'pick') { cur = b.dataset.v; return paint(); }
      const go = b.dataset.go; if (!go) return;
      dlg.close(); const idd = go.slice(6);
      if (idd === 'water') location.hash = '#water';
      else { Object.assign(S.f, { area: idd, loc: '', q: '', st: '' }); if (S.view === 'supplies') { render(); main.scrollTop = 0; } else location.hash = '#supplies'; }
    };
  });
}

/** Does what a level check asks for: opens the right screen. */
function goAct(go, key) {
  const [act, arg, extra] = String(go || '').split(':'), c = checkOf(key);
  if (act === 'thing') openThing(String(go).length > 6 ? String(go).slice(6) : c ? c.t : '');
  else if (act === 'places') openPlaces();
  else if (act === 'ways') openWays(arg || '');
  else if (act === 'loadout') { if (arg !== undefined && arg !== '') S.op.i = Number(arg) || 0; if (S.view === 'operator') { render(); main.scrollTop = 0; } else location.hash = '#operator'; }
  else if (act === 'proof') { if (arg && arg !== 'skills') openDrill(arg); else openProof(arg || ''); }
  else if (act === 'gear') openJourney('g-' + arg, { chapter: 45, solo: true });      // one area's picker on its own: the ten steps are on Gear sweep alone
  else if (act === 'situation') openSituation(SIT.SECTIONS.findIndex(x => x.id === arg) + 1);
  else if (act === 'about') {                             // about:<house | plan | home | loc:Name>, and from a place's own sheet about:here
    const id = arg === 'loc' ? String(go).slice(6) : arg === 'here' ? (c ? c.t : '') : arg;
    openSituation(1, id);
  }
  else if (act === 'fit') openFit();
  else if (act === 'health') openHealthItem(null, arg === 'nappies' ? { area: 'hygiene', type: 'nappies' } : arg === 'med' ? { area: 'medical', type: 'daily' } : { area: 'hygiene', type: 'toiletbag' });
  else if (act === 'hold') openHold();
  else if (act === 'reserve') openReserve();
  else if (act === 'journey') openJourney(arg || undefined, arg && !key ? { solo: true } : { mission: key });      // one screen asked for from a page stands on its own
  else if (act === 'add-water') openJourney('water', key ? { mission: key } : { solo: true });      // from a page it stands on its own: no step count
  else if (act === 'add-food') openSweep();
  else if (act === 'chapter') openJourney(extra || undefined, { chapter: Number(arg), mission: key });
  else if (act === 'bag') {
    // Something for one place, a bag or a safe house: the form keeps that place as the location, whatever the app would otherwise suggest.
    const at = { loc: (c && c.loc) || bagLocs()[0] || '' };
    if (arg === 'treatment') openItem(null, { area: 'water', type: 'treatment' }, undefined, at);
    else if (arg === 'light') openItem(null, { area: 'power', type: 'light', name: 'Torch' }, undefined, at);
    else openItem(null, null, arg, at);
  }
}

/** The cupboard sweep: logging the food already in the home, one pack after another, with the count toward level 30 in view. */
function foodCheck() {
  const all = levelChecks(), list = LVL.LEVELS.map(L => ({ n: L.n, c: (all[L.n] || []).find(c => c.id === 'food' && c.t === 'home') })).filter(x => x.c);
  return list.find(x => !x.c.ok) || list[list.length - 1] || null;      // the first food check of the home still open, and failing that the last one
}
function sweepLine() {
  const n = live().filter(i => i.area === 'food').length, f = foodCheck();
  return `Cupboard sweep: ${plural(n, 'pack')} logged.` + (!n ? ' Start with the first pack.' : f && f.c.ok ? ` Food for ${f.n >= 60 ? 'two weeks' : f.n >= 50 ? 'a week' : '3 days without power'} is covered.` : f ? ' ' + f.c.step : '');
}
function openSweep() {
  openDlg(() => {
    dlg.innerHTML = `<div class="dlg msn"><div class="dlg-head"><span class="mono">Mission · ${esc(thingName('home'))}${(() => { const f = foodCheck(), r = f && thingRung('home', f.n); return r ? ` → level ${r.n}` : ''; })()}</span><button class="btn small" type="button" data-x="close">Close</button></div>
      <h2 class="msn-title">Cupboard sweep</h2>
      <p class="msn-why">The app can only count food it knows about. A few minutes at the cupboard, one shelf at a time, tells you how many days you really have.</p>
      <span class="mono">How it goes</span><ol class="msn-steps">${[
        'Start with food you can eat as it is: cans, crackers, cereal, nuts. That counts in every event. Food that needs cooking counts when you have a stove and fuel.',
        S.apiKey ? 'For each pack, take a photo of the front, the nutrition panel and the date. Tap Read label, then check the figures against the pack.'
          : 'For each pack, take a photo, then type its name and the kcal for the whole pack from the label. With an API key in Settings, the app reads the label for you.',
        'Tap Save, next pack. Several of the same pack? Set how many you have.',
        'Stop whenever you like. Everything logged so far is saved.',
      ].map((t, i) => `<li><b>${String(i + 1).padStart(2, '0')}</b><span>${esc(t)}</span></li>`).join('')}</ol>
      <div class="msn-row"><span class="mono">So far</span><span>${esc(sweepLine())}</span></div>
      <div class="dlg-foot"><button class="btn primary grow" type="button" data-x="go">Start with the first pack</button></div></div>`;
    dlg.onclick = e => {
      if (e.target.closest('[data-x="close"]')) return dlg.close();
      if (e.target.closest('[data-x="go"]')) { dlg.close(); openItem(null, null, 'food', { sweep: true }); }
    };
  });
}

/** A mission's briefing: why it matters, how to do it, what proves it, and what it earns. */
function openMission(key) {
  const m = missionsAll().find(x => x.key === key);
  if (!m) return;
  openDlg(() => {
    const up = LVL.rankOf(m.n), b = m.b, rung = ((thingsNow().find(x => x.id === m.c.t) || {}).rungs || []).find(r => r.from === m.n);
    dlg.innerHTML = `<div class="dlg msn"><div class="dlg-head"><span class="mono">Mission · ${esc(missionFor(m))}</span><button class="btn small" type="button" data-x="close">Close</button></div>
      <h2 class="msn-title">${esc(b.title)}</h2>${b.why ? `<p class="msn-why">${esc(b.why)}</p>` : ''}
      <span class="mono">Steps</span><ol class="msn-steps">${b.how.map((s, i) => `<li><b>${String(i + 1).padStart(2, '0')}</b><span>${esc(s === '{step}' ? m.c.step : s)}</span></li>`).join('')}</ol>
      <div class="msn-row"><span class="mono">Proof</span><span>${esc(b.proof)}</span></div>
      <div class="msn-row"><span class="mono">Earns</span><span>${m.c.ok ? 'Done.' : m.c.opt ? `${sideExtra(m) ? esc(b.earns || 'Figures that are yours') : `One step closer to level ${rung ? rung.n : 1} for ${esc(thingName(m.c.t))}`}. Your rank does not wait for it.` : `One step closer to rank ${up.tag}, ${esc(up.name)}${rung ? `, and to level ${rung.n} for ${esc(thingName(m.c.t))}` : ''}.`}</span></div>
      ${m.off && !m.c.ok ? `<div class="msn-row"><span class="mono">Skipped</span><span>Until ${fdate(m.off)}. Your rank still waits for it.</span></div>` : ''}
      ${m.c.ok ? '' : `<div class="dlg-foot">${canSkip(m.key) ? '<button class="btn small" type="button" data-x="skip">Skip<br>for now</button>' : ''}<button class="btn primary grow" type="button" data-x="go">${esc(b.go)}</button></div>`}</div>`;
    dlg.onclick = async e => {
      if (e.target.closest('[data-x="close"]')) return dlg.close();
      if (e.target.closest('[data-x="skip"]')) { dlg.close(); return void (await skipMission(m.key)); }
      if (e.target.closest('[data-x="go"]')) { dlg.close(); goAct(m.c.act, m.key); }
    };
  });
}

// ---------- the pillars ----------
// What a household prepares, sorted the way it would think in an event: what do I have for water, for food, for power. Each pillar
// is to hold its supplies, its gear, its plan and its fallbacks together. Each has a page of its own. Pets is shown only to a household
// with animals. Security is named so that the map is whole: it is not built yet.
const PILLARS = [
  { id: 'water', name: 'Water', act: 'go', v: '#water', days: true }, { id: 'food', name: 'Food', act: 'go', v: '#food', days: true }, { id: 'power', name: 'Power', act: 'go', v: '#power', days: true },
  { id: 'health', name: 'Health', act: 'go', v: '#health', care: 'health' }, { id: 'hygiene', name: 'Hygiene', act: 'go', v: '#hygiene', care: 'hygiene' }, { id: 'shelter', name: 'Shelter', act: 'go', v: '#shelter', three: true }, { id: 'comms', name: 'Comms', act: 'go', v: '#comms', jobs: true },
  { id: 'leaving', name: 'Leaving', act: 'go', v: '#leaving', three: true }, { id: 'pets', name: 'Pets', act: 'go', v: '#pets', three: true, pets: true }, { id: 'operator', name: 'Operator', act: 'go', v: '#operator' }, { id: 'security', name: 'Security', wait: 'later' },
  { id: 'overwatch', name: 'Overwatch', act: 'overwatch' },
];
const pillarIcon = id => ({ water: AREA_ICON.water, food: AREA_ICON.food, power: AREA_ICON.power, health: HP_ICON.aid, hygiene: HP_ICON.toilet, shelter: GEAR.CAP_ICON.shelter, comms: GEAR.CAP_ICON.comms, leaving: ICON.place, pets: AREA_ICON.pets, operator: ICON.you,
  security: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  overwatch: '<circle cx="12" cy="12" r="2.2"/><path d="M12 3a9 9 0 0 1 9 9M3 12a9 9 0 0 0 9 9M12 6.800A5.200 5.200 0 0 0 6.800 12M17.200 12A5.200 5.200 0 0 1 12 17.200"/>' })[id];
/** Opens the pillars above the bar. Each one that is built carries its own figure: days at home, the loadout's set, the places listed. */
function openPillars() {
  const pil = pilBox, btn = $('#nav .nav-pil'), stops = stopDays(), lo = loadoutNow(), kit = lo.kits[S.me ?? -1] || lo.kits[lo.least], set = LO.setName(kit.grade.set), places = PLACE_KINDS.reduce((x, k) => x + locsOf(k).length, 0);
  // Health and Hygiene: the days where something runs out, the grade where nothing does.
  const hdAll = healthDays(), careFig = id => { const n = careNumber(id, hdAll); if (Number.isFinite(n.days)) return { fig: `${hpDays(n.days)} d`, said: `${hpDays(n.days)} ${id === 'hygiene' ? 'days the toilet lasts with no tap' : 'days your daily medicine lasts with no pharmacy'}${n.est ? ', an estimate' : ''}` };
    const b = T3.brief(threeNow(id)); return { fig: b, said: b.toLowerCase() }; };
  const cj = CM.jobs(commsCtx());
  // Shelter, Leaving and Pets: their one number where there is one, else where they stand.
  const threeFig = id => { const b = T3.brief(threeNow(id));
    if (id === 'shelter') { const c = shelterCtx(); if (c.hot && c.fanListed && c.nights !== null) return { fig: `${readDays(c.nights)} nights`, said: `${readDays(c.nights)} nights your fans run on your stored power` }; }
    if (id === 'leaving') { const c = leavingCtx(); if (c.drill && c.minutes !== null) return { fig: `${n0(c.minutes)} min`, said: `${n0(c.minutes)} minutes out of the door, timed` }; }
    if (id === 'pets') { const d = PT.supplies(petsCtx()).days; if (d !== null) return { fig: `${readDays(d)} d`, said: `${readDays(d)} days to the first thing that runs out for your animals` }; }
    return { fig: b, said: b.toLowerCase() }; };
  const fig = p => { if (p.wait) return p.wait; if (p.three) return threeFig(p.id).fig; if (p.jobs) return `${cj.n} of 3 jobs`; if (p.care) return careFig(p.care).fig; if (p.days) { const d = (stops.find(r => r.id === p.id) || {}).days; return d === null || d === undefined ? 'not logged' : `${readDays(d)} d`; } return p.id === 'operator' ? set || `EDC ${kit.edc.have}/${kit.edc.of}` : p.id === 'overwatch' ? (owTop.kind === 'ok' ? 'all quiet' : plural(owN, 'move')) : plural(places, 'place'); };
  const said = p => (p.wait ? 'not built yet' : p.three ? threeFig(p.id).said : p.jobs ? `${cj.n} of 3 jobs covered with the networks down` : p.care ? careFig(p.care).said : p.days ? (fig(p) === 'not logged' ? 'nothing logged' : `${fig(p).replace(' d', '')} days at home`) : p.id === 'operator' ? `${set || `everyday carry ${kit.edc.have} of ${kit.edc.of}`}, ${kit.coverage.filled} of ${kit.coverage.of} slots filled` : p.id === 'overwatch' ? (owTop.kind === 'ok' ? 'all quiet' : `${plural(owN, 'move')} to look at`) : `${plural(places, 'place')} listed`);
  const owAll = owMoves(), owTop = owAll[0], owN = owAll.length;
  const wait = PILLARS.filter(p => p.wait);
  pil.innerHTML = `<div class="pil-grid" role="menu" aria-label="Pillars">${PILLARS.filter(p => !p.wait && !(p.pets && !petsN())).map(p => `<button class="pil-t" type="button" role="menuitem" ${p.wait ? 'aria-disabled="true" tabindex="-1"' : `data-act="${p.act}"${p.v ? ` data-v="${p.v}"` : ''}`} data-p="${p.id}" aria-label="${p.name}: ${esc(said(p))}">${svg(pillarIcon(p.id))}<b>${p.name}</b><small class="mono">${esc(fig(p))}</small></button>`).join('')}</div>
    ${wait.length ? `<p class="pil-wait mono" aria-label="Not built yet: ${wait.map(p => p.name).join(', ')}">Coming · ${wait.map(p => p.name).join(' · ')}</p>` : ''}
    <button class="pil-all" type="button" role="menuitem" data-act="go" data-v="#gear">${svg(NAV_ICON.gear)}<span>All gear</span><i aria-hidden="true">›</i></button>`;
  pil.hidden = false;
  if (btn) btn.setAttribute('aria-expanded', 'true');
}
function closePillars(back) {
  const pil = pilBox, btn = $('#nav .nav-pil');
  if (pil.hidden) return;
  pil.hidden = true; pil.innerHTML = '';
  if (btn) { btn.setAttribute('aria-expanded', 'false'); if (back) btn.focus(); }
}

// ---------- pieces of a loadout ----------
/** An adult's own ticks, as a list for every adult: one who leaned on the household's older answer gets a list of their own. */
const tickLists = () => { const st = S.settings, legacy = [].concat(((st.situation || {}).answers || {}).edc || []); return Array.from({ length: adultsN() }, (_, k) => (Array.isArray((st.loadout || [])[k]) ? st.loadout[k] : legacy.slice())); };
/**
 * The day a ticked thing is good until, for each adult (settings.loDates): one { thing: { by, at } } for each adult, at being the
 * day it was said. Only a thing in LO.DATED can have one, and only a real day counts.
 */
const tickDates = () => Array.from({ length: adultsN() }, (_, k) => Object.fromEntries(Object.entries(((S.settings.loDates || [])[k]) || {}).filter(([t, d]) => LO.DATED.includes(t) && d && /^\d{4}-\d{2}-\d{2}$/.test(d.by || ''))));
/** The rung each adult chose for the things that are a tick (settings.loRungs): one { thing: rung } for each adult. */
const tickRungs = () => Array.from({ length: adultsN() }, (_, k) => ({ ...(((S.settings.loRungs || [])[k]) || {}) }));
/** Where a slot stands, in a few words. */
const loWords = sl => (sl.tier >= LO.BASIC ? LO.TIERS[sl.tier] + (LO.isTick(sl.id) ? '' : sl.via === 'tick' ? ', ticked with no piece logged' : !sl.graded ? ', not graded yet' : '') + (sl.maxed ? ', maxed' : '')
  : sl.tier === 1 ? 'makeshift, covered in a pinch' : sl.blocked === 'class' ? 'waits for practice or a class' : sl.blocked ? `waits for a ${sl.blocked}` : 'empty');
/** The name of the layer a thing is carried in: Worn, Pockets, Day bag. */
const loLayer = L => (LO.LAYERS.find(l => l.id === L.layer) || {}).name || '';
/** Where a thing sits, in the word its tile carries: the place on the body for what is worn, the layer for what is carried. */
const loPlace = L => (L.layer === 'worn' ? L.tag : loLayer(L));
/** A ladder as a track: a mark for each rung, joined, filled as far as the slot has come, the next rung ringed. */
function loTrack(L, tier, nx) {
  const n = L.rungs.length, X = k => (n === 1 ? 179 : 24 + k * (310 / (n - 1))), Y = 15, dia = (x, r) => `M${x} ${Y - r}L${x + r} ${Y}L${x} ${Y + r}L${x - r} ${Y}Z`;
  // Makeshift sits under the line: its mark is smaller, the link from it is broken, and a bar between it and Essential is the line.
  const cut = L.rungs.findIndex((r, k) => r.tier < LO.BASIC && !!L.rungs[k + 1] && L.rungs[k + 1].tier >= LO.BASIC);
  const bar = cut >= 0 ? `<path class="tk-bar" d="M${((X(cut) + X(cut + 1)) / 2).toFixed(1)} ${Y - 11}V${Y + 11}"/>` : '';
  return `<svg class="slt-track" viewBox="0 0 358 46" aria-hidden="true">${L.rungs.slice(1).map((r, k) => `<path class="tk-l t${r.tier}${r.tier <= tier ? ' on' : ''}${L.rungs[k].tier < LO.BASIC ? ' low' : ''}" d="M${(X(k) + 10).toFixed(1)} ${Y}H${(X(k + 1) - 10).toFixed(1)}"/>`).join('')}${bar}${L.rungs.map((r, k) =>
    `<path class="tk-n t${r.tier}${r.tier < LO.BASIC ? ' low' : ''}${r.tier === tier ? ' me' : r.tier < tier ? ' on' : ''}${nx && nx.id === r.id ? ' nx' : ''}" d="${dia(Number(X(k).toFixed(1)), r.tier === tier ? 8.5 : r.tier < LO.BASIC ? 4.5 : 6)}"/><text class="tk-t t${r.tier}${r.tier < LO.BASIC ? ' low' : ''}${r.tier === tier ? ' me' : ''}" x="${(k === 0 ? X(k) - 8 : k === n - 1 ? X(k) + 8 : X(k)).toFixed(1)}" y="${Y + 26}" text-anchor="${k === 0 ? 'start' : k === n - 1 ? 'end' : 'middle'}">${LO.TIERS[r.tier].toUpperCase()}</text>`).join('')}</svg>`;
}
/**
 * Puts a logged item into an adult's loadout, for one thing. One of several is split off, so the rest stay where they were. The
 * tick the piece takes the place of is dropped: the piece is now what counts. rung: the rung of the thing's ladder it stands on, when
 * that is known. Returns the id of the item that is carried.
 */
async function equip(id, i, thing, rung = '') {
  const it = live().find(x => x.id === id), q = it ? C.num(it.qty) || 0 : 0;
  if (!it || q <= 0) return '';
  const as = { op: i, lo: thing, rung: rung || (loFits(thing, it) && LO.rungOf(thing, it.rung) ? it.rung : '') };      // a grade comes along only onto the ladder the piece belongs to
  let got = it.id;
  if (q > 1) { got = uid(); await commit({ ...it, qty: round3(q - 1) }, 'MOVE', -1); await commit({ ...it, ...as, id: got, qty: 1, createdAt: nowISO() }, 'MOVE', 1); }
  else await commit({ ...it, ...as }, 'EDIT', 0);
  const all = tickLists();
  if (all[i].includes(thing)) { all[i] = all[i].filter(x => x !== thing); S.settings.loadout = all; await saveSettings(); }
  return got;
}
/**
 * A slot's own sheet: its ladder, where this operator stands on it, and the pieces carried there. A rung is tapped to say "this is
 * the one I carry". With no piece yet, that leads to picking one. With one piece, it grades it. Cash, papers and medicine are held by
 * the tap itself. With several pieces, each is graded on its own card. A rung that is only what a person falls back on is not tapped.
 */
function openSlot(thing, i) {
  const L = LO.ladder(thing);
  if (!L) return;
  openDlg(() => {
    let busy = false;
    const tick = LO.isTick(thing);
    S.op.i = i; S.op.thing = thing; if (S.view === 'operator') render();
    dlgCleanup = () => { S.op.thing = ''; if (S.view === 'operator') render(); };
    const now = () => { const lo = loadoutNow(), pieces = tick ? [] : (lo.gear[i] || {})[thing] || [], ticked = tickLists()[i].includes(thing);
      return { lo, pieces, ticked, kit: lo.kits[i], sl: lo.kits[i].slots.find(z => z.id === thing), held: tick ? (ticked ? [tickRungs()[i][thing] || ''] : []) : standOf(thing, pieces).map(e => (e.rung || {}).id || '') }; };
    const paint = () => {
      const { lo, pieces, ticked, sl, held } = now(), nx = LO.nextRung(thing, sl.tier), can = tick || pieces.length <= 1, claim = !tick && ticked && !pieces.length;
      const own = !tick && !pieces.length ? loCands(thing) : [];      // an empty slot leads with what the household already owns that fits it
      // A piece with no rung, a plain tick, and a tick from before pieces could be picked all stand on the Essential rung.
      const on = r => (claim ? r.tier === LO.BASIC : held.some(h => (LO.rungOf(thing, h) ? h === r.id : r.tier === LO.BASIC)));
      const has = { class: lo.trained, licence: lo.licensed }, notes = loFlags(thing, i, lo);
      const row = r => { const me = on(r), next = !!nx && nx.id === r.id, gate = !!r.needs && !has[r.needs], tag = r.flag === 'region' ? 'Country rules' : r.flag === 'sat' ? 'Needs cover' : r.flag === 'licence' ? 'Licence to transmit' : r.flag === 'real' ? 'Real or fake' : '';
        const inner = `<i></i><span class="rg-t"><span class="mono">${esc(LO.TIERS[r.tier])}${me ? ' · yours' : ''}${next ? '<em>Next</em>' : ''}${gate ? `<em class="rg-lock">${r.needs === 'class' ? 'Needs practice or a class' : `Needs a ${r.needs}`}</em>` : ''}${tag ? `<em class="rg-flag">${tag}</em>` : ''}</span><b>${esc(r.name)}</b><small>${esc(r.test)}</small></span>`;
        return can && !r.none ? `<button class="rg t${r.tier}${me ? ' mine' : ''}${next ? ' next' : ''}" type="button" data-rung="${r.id}" aria-pressed="${me}" aria-label="${esc(LO.TIERS[r.tier])}: ${esc(r.name)}. ${esc(r.test)}.${me ? ' Yours.' : ''}${gate ? (r.needs === 'class' ? ' Counts once practice or a class is logged.' : ` Counts once a ${r.needs} is logged.`) : ''}${tag ? ` ${tag}: see the note below.` : ''}">${inner}</button>`
          : `<div class="rg ref t${r.tier}${me ? ' mine' : ''}${next ? ' next' : ''}">${inner}</div>`; };
      const stands = standOf(thing, pieces);
      const piece = (it, k) => { const e = stands[k], r = e.rung, u = { ...LO.upkeep(it, today()), it };
        return `<button class="eq s-on t${r ? r.tier : LO.BASIC}" type="button" data-piece="${esc(it.id)}" aria-label="${esc(pieceTitle(it))}: ${r ? esc(LO.TIERS[r.tier]) : 'not graded yet'}. Open its card.">
          <span class="eq-pic">${it.thumb ? `<img alt="" src="${esc(it.thumb)}">` : pieceIcon(it)}</span><span class="eq-t"><span class="mono eq-k">${r ? esc(LO.TIERS[r.tier]) + (e.by === 'facts' ? ' · by its facts' : e.by === 'pair' ? ' · with the hood' : '') : 'Not graded yet'}</span><b>${esc(pieceTitle(it))}</b><small>${esc(r ? r.name : 'It reads as Essential until you say which one it is')}</small>${u.kind ? `<small class="eq-up k-${u.state}">${esc(upWords(u))}</small>` : ''}</span><i aria-hidden="true">›</i></button>`; };
      const day = tick && ticked && LO.DATED.includes(thing) ? tickDates()[i][thing] || null : null, du = day ? { ...LO.upkeep({ bestBefore: day.by, createdAt: day.at }, today()), it: { tick: true } } : null;
      const dated = tick && ticked && LO.DATED.includes(thing) ? `<label class="f slt-by">Good until<input id="slt-by" type="date" value="${esc(day ? day.by : '')}"><small>${du ? `<b class="eq-up k-${du.state}">${esc(upWords(du))}.</b> ` : ''}${thing === 'meds' ? 'The earliest date on what you carry. The app never asks what it is.' : 'The earliest best-before date on what you carry.'}</small></label>` : '';
      const ask = tick ? 'Tap how you carry it' : claim ? 'Ticked before pieces could be picked. Tap the one you carry' : own.length ? 'Or tap a tier for a new piece' : !pieces.length ? 'Tap the one you carry' : pieces.length > 1 ? 'Each piece is graded on its own card' : LO.rungOf(thing, pieces[0].rung) ? 'Tap another tier to change it' : 'Which one is it? Tap it';
      const top = dlg.scrollTop;
      dlg.innerHTML = `<div class="dlg slt t${sl.tier}"><div class="dlg-head"><span class="thg-h"><span class="th-ico">${glyph(thing)}</span><h2>${esc(L.name)}</h2></span><button class="btn small" type="button" data-x="close">Close</button></div>
        <p class="note slt-for">${esc(opName(i))} · ${esc(loPlace(L))} · <b class="slt-tier">${esc(loWords(sl).replace(/^./, c => c.toUpperCase()))}</b></p>
        ${loTrack(L, sl.tier, nx)}
        ${pieces.length ? `<div class="eq-list" role="group" aria-label="What is carried here">${pieces.map(piece).join('')}</div>` : ''}
        ${own.length ? `<span class="mono slt-ask slt-own-h">From your gear · tap to carry</span><ul class="rows eqd-list slt-own">${own.map(pickLine).join('')}</ul>` : ''}
        <span class="mono slt-ask">${ask}</span>
        <div class="slt-rungs" role="group" aria-label="The ladder of ${esc(L.name.toLowerCase())}">${L.rungs.map((r, k) => row(r) + (r.tier < LO.BASIC && !!L.rungs[k + 1] && L.rungs[k + 1].tier >= LO.BASIC ? '<p class="slt-line" role="separator"><span class="mono">The line · a slot is filled from here up</span></p>' : '')).join('')}</div>
        ${dated}
        ${notes.length ? `<div class="slt-flags" role="group" aria-label="Notes for this slot">${notes.map(f => `<p class="fl${f.warn ? ' warn' : ''}${f.done ? ' done' : ''}${f.id === 'blade' ? ' law' : ''}" data-flag="${f.id}"><span class="mono">${esc(f.name)}</span><span>${esc(f.text)}${f.mine ? `<b>${esc(f.mine)}</b>` : ''}${f.note ? `<i>${esc(f.note)}</i>` : ''}${f.src ? `<a href="${esc(f.src[1])}" target="_blank" rel="noopener noreferrer">${esc(f.src[0])}</a>` : ''}${f.act ? `<button class="link" type="button" data-x="proof">${f.act}</button>` : ''}</span></p>`).join('')}</div>` : ''}
        <p class="note slt-src">${L.src ? `Based on <a href="${esc(L.src[1])}" target="_blank" rel="noopener noreferrer">${esc(L.src[0])}</a>. The tiers are the app’s own reading.` : 'The tiers are the app’s own choice.'}</p>
        ${tick ? (ticked ? '<div class="dlg-foot"><button class="btn small" type="button" data-x="untick">Not carried</button></div>' : '')
          : `<div class="dlg-foot">${claim ? '<button class="btn small" type="button" data-x="untick">Remove the tick</button>' : ''}<button class="btn ${pieces.length || own.length ? 'small' : 'primary grow'}" type="button" data-x="add">${pieces.length ? 'Add another' : own.length ? 'Something else' : 'Pick a piece'}</button></div>`}</div>`;
      dlg.scrollTop = top;
    };
    paint();
    dlg.onchange = async e => {      // the day a ticked thing is good until: the operator's own date, and cleared when left blank
      if (e.target.id !== 'slt-by' || busy) return;
      const dd = tickDates(), v = e.target.value;
      if (/^\d{4}-\d{2}-\d{2}$/.test(v)) dd[i][thing] = { by: v, at: today() }; else delete dd[i][thing];
      S.settings.loDates = dd; busy = true; const ok = await guard(saveSettings); busy = false;
      if (ok) { refresh(); paint(); toast(v ? `${L.name}: good until ${fdate(v)}.` : `${L.name}: no date.`); }
    };
    dlg.onclick = async e => {
      const xx = (e.target.closest('[data-x]') || { dataset: {} }).dataset.x, rg = e.target.closest('[data-rung]'), pc = e.target.closest('[data-piece]');
      if (xx === 'close') return dlg.close();
      if (busy) return;
      if (xx === 'proof') { dlg.close(); return goAct('proof:skills'); }
      if (pc) return openPiece(pc.dataset.piece);
      const pick = e.target.closest('[data-pick]');
      if (pick) {      // a piece already logged: one tap carries it
        const was0 = now().kit; busy = true; let got = ''; const ok = await guard(async () => { got = await equip(pick.dataset.pick, i, thing); }); busy = false;
        if (ok && got) { S.op.flash = thing; refresh(); paint(); toast(`${L.name}: carried.${loEarned(was0, now().kit)}`); }
        return;
      }
      if (xx === 'add') return openEquip(thing, i);
      const { pieces } = now();
      if (xx === 'untick') {
        const all = tickLists(), rr = tickRungs(), dd = tickDates(); all[i] = all[i].filter(z => z !== thing); delete rr[i][thing]; delete dd[i][thing]; S.settings.loadout = all; S.settings.loRungs = rr; S.settings.loDates = dd;
        busy = true; const ok = await guard(saveSettings); busy = false;
        if (ok) { refresh(); paint(); toast(tick ? `${L.name}: not carried.` : 'Tick removed.'); }
        return;
      }
      const r = rg ? LO.rungOf(thing, rg.dataset.rung) : null;
      if (!r) return;
      if (!tick && !pieces.length) return openEquip(thing, i, r.id);
      const was = now().kit;
      busy = true;
      const ok = await guard(async () => {
        if (tick) { const all = tickLists(), rr = tickRungs(); if (!all[i].includes(thing)) all[i] = LO.toggle(all[i], thing); rr[i][thing] = r.id; S.settings.loadout = all; S.settings.loRungs = rr; await saveSettings(); }
        else await commit({ ...pieces[0], rung: r.id }, 'EDIT', 0);
      });
      busy = false;
      if (ok) { S.op.flash = thing; refresh(); paint(); const k = now(); toast(`${L.name}: ${LO.TIERS[k.sl.tier] || (k.sl.blocked === 'class' ? 'waits for practice or a class' : 'not counted yet')}.${loEarned(was, k.kit)}`); }
    };
  });
}
/**
 * Picks the piece for one thing of an adult's loadout: one already logged and kept at home, or a new one added on the spot. rung: the
 * rung of the thing's ladder the piece is to stand on, when the sheet was opened from one. Back leads to the slot's own sheet.
 */
function openEquip(thing, i, rung = '') {
  const L = LO.ladder(thing), r = LO.rungOf(thing, rung);
  if (!L || LO.isTick(thing)) return;
  openDlg(() => {
    let busy = false;
    const news = loNew(thing);
    const cands = () => loCands(thing);
    const rest = () => { const got = new Set(cands().map(z => z.id)); return live().filter(it => GEAR.isGear(it) && !got.has(it.id) && !isCarried(it) && (C.num(it.qty) || 0) > 0 && !PLACE_KINDS.includes(kindOf(it.location))).sort((p, q) => pieceTitle(p).localeCompare(pieceTitle(q))); };
    const line = pickLine;
    const paint = () => {
      const list = cands(), other = rest(), ticked = tickLists()[i].includes(thing);
      dlg.innerHTML = `<div class="dlg eqd"><div class="dlg-head"><span class="thg-h"><span class="th-ico">${glyph(thing)}</span><h2>${esc(L.name)}</h2></span><button class="btn small" type="button" data-x="back">Back</button></div>
        <p class="note eqd-for">${esc(opName(i))} · ${esc(loPlace(L))}${r ? ` · ${esc(LO.TIERS[r.tier])}: ${esc(r.name)}` : ''}</p>
        ${list.length ? `<span class="mono">From your gear at home</span><ul class="rows eqd-list">${list.map(line).join('')}</ul>` : ''}
        <span class="mono">${list.length ? 'Or a new piece' : 'Add the piece'}</span>
        <div class="jtiles eqd-new" role="group" aria-label="A new piece">${news.map((t, k) => `<button class="jtile" type="button" data-new="${k}" aria-label="${esc(t.label)}: add it and carry it">${svg(t.icon)}<span>${esc(t.label)}</span></button>`).join('')}</div>
        <p class="note">A new piece joins your gear at home, carried by ${esc(opName(i))}. Its brand, model and photo go on its card.${list.length ? '' : ' What is in a grab bag stays in the bag: this is the one on you every day.'}</p>
        ${other.length ? `<details class="why eqd-rest"><summary class="mono">Something else from your gear · ${other.length}</summary><ul class="rows eqd-list">${other.map(line).join('')}</ul></details>` : ''}
        ${ticked ? '<div class="dlg-foot"><button class="btn small" type="button" data-x="untick">Remove the tick</button></div>' : ''}</div>`;
    };
    paint();
    dlg.onclick = async e => {
      const xx = (e.target.closest('[data-x]') || { dataset: {} }).dataset.x, pick = e.target.closest('[data-pick]'), nw = e.target.closest('[data-new]');
      if (xx === 'back') return openSlot(thing, i);
      if (busy) return;
      if (xx === 'untick') { const all = tickLists(); all[i] = LO.toggle(all[i], thing); S.settings.loadout = all; busy = true; const ok = await guard(saveSettings); busy = false; if (ok) { refresh(); toast('Tick removed.'); openSlot(thing, i); } return; }
      const was = loadoutNow().kits[i];
      if (pick) {
        busy = true; let got = ''; const ok = await guard(async () => { got = await equip(pick.dataset.pick, i, thing, r ? r.id : ''); }); busy = false;
        if (ok && got) { S.op.flash = thing; refresh(); toast(`${L.name}: carried.${loEarned(was, loadoutNow().kits[i])}`); openSlot(thing, i); }
        return;
      }
      if (nw) {
        const t = news[Number(nw.dataset.new)]; if (!t) return;
        const item = blankItem(Object.assign({ model: '', tested: null, location: homeLoc(), op: i, lo: thing, rung: r ? r.id : '' }, t.set));
        busy = true; const ok = await guard(async () => { await commit(item, 'ADD', 1); const all = tickLists(); if (all[i].includes(thing)) { all[i] = all[i].filter(z => z !== thing); S.settings.loadout = all; await saveSettings(); } }); busy = false;
        if (ok) { S.op.i = i; S.op.flash = thing; refresh(); const won = loEarned(was, loadoutNow().kits[i]).trim(); if (won) toast(won); openPiece(item.id); }
      }
    };
  });
}
/**
 * Fills the empty slots of an adult's loadout from the gear at home, in one go: each slot a piece could fill, with the piece that
 * would go there, ticked. Where several fit, the household picks which. Nothing is carried until the button is pressed.
 */
function openLoFill(i) {
  i = Math.max(0, Math.min(adultsN() - 1, Number.isInteger(i) ? i : 0));
  openDlg(() => {
    let busy = false;
    const rows = loFill(i), pick = Object.fromEntries(rows.map(x => [x.thing, { on: true, id: x.list[0].id }]));
    const n = () => rows.filter(x => pick[x.thing].on).length;
    const paint = () => {
      const top = dlg.scrollTop;
      dlg.innerHTML = `<div class="dlg lof"><div class="dlg-head"><h2>Fill from your gear</h2><button class="btn small" type="button" data-x="close">Close</button></div>
        <p class="note">${esc(opName(i))} · what is at home and fits a slot that stands empty. Untick what is not carried every day.</p>
        ${rows.length ? `<ul class="rows lof-list">${rows.map(x => { const p = pick[x.thing], it = x.list.find(z => z.id === p.id) || x.list[0];
          return `<li class="row lof-row${p.on ? '' : ' off'}"><label class="lof-tick"><input type="checkbox" data-thing="${x.thing}"${p.on ? ' checked' : ''} aria-label="${esc(x.L.name)}: carry ${esc(pieceTitle(it))}"><span class="th-ico">${glyph(x.thing)}</span></label>
            <span class="row-text"><span class="mono">${esc(x.L.name)}</span>${x.list.length > 1 ? `<select data-sel="${x.thing}" aria-label="Which piece for ${esc(x.L.name.toLowerCase())}">${x.list.map(z => opt(z.id, pieceTitle(z) + (z.location ? ` · ${z.location}` : ''), p.id)).join('')}</select>` : `<span class="nm">${esc(pieceTitle(it))}</span>`}</span></li>`; }).join('')}</ul>`
          : '<p class="empty">Nothing at home fits an empty slot. Log a piece, or tap a slot to add one.</p>'}
        <div class="dlg-foot">${rows.length ? `<button class="btn primary grow" type="button" data-x="go"${n() ? '' : ' disabled'}>Carry ${n() === 1 ? 'this one' : `these ${n()}`}</button>` : ''}</div></div>`;
      dlg.scrollTop = top;
    };
    paint();
    dlg.onchange = e => {
      const t = e.target;
      if (t.dataset.thing) { pick[t.dataset.thing].on = t.checked; paint(); }
      else if (t.dataset.sel) pick[t.dataset.sel].id = t.value;
    };
    dlg.onclick = async e => {
      const xx = (e.target.closest('[data-x]') || { dataset: {} }).dataset.x;
      if (xx === 'close') return dlg.close();
      if (xx !== 'go' || busy) return;
      const was = loadoutNow().kits[i]; let done = 0;
      busy = true;
      const ok = await guard(async () => { for (const x of rows) { const p = pick[x.thing], it = p.on ? live().find(z => z.id === p.id) : null; if (it && !isCarried(it) && (await equip(it.id, i, x.thing))) done++; } });
      busy = false;
      if (!ok) return;
      S.op.i = i; dlg.close(); refresh();
      toast(`${plural(done, 'piece')} carried.${loEarned(was, loadoutNow().kits[i])}`);
      if (S.view !== 'operator') location.hash = '#operator';
    };
  });
}
/**
 * A piece's own card: its picture, what it is called, what is known about it, the rung of its ladder it stands on, and who carries
 * it. From here it is graded, taken off, or given a brand, a model and a photo. Back leads to its slot's own sheet.
 */
function openPiece(id) {
  openDlg(() => {
    let url = '', busy = false;
    dlgCleanup = () => { if (url) URL.revokeObjectURL(url); };
    const paint = () => {
      const it = live().find(z => z.id === id);
      if (!it || !isCarried(it)) return dlg.close();
      const mates = ((loadoutNow().gear[it.op] || {})[it.lo] || []), at = mates.findIndex(z => z.id === it.id);
      const L = LO.ladder(it.lo), said = LO.rungOf(it.lo, it.rung), eff = at < 0 ? GR.carried(it.lo, it) : standOf(it.lo, mates)[at], r = eff.rung, byFacts = (GR.gradeOf(it) || {}).tier || 0, gear = GEAR.isGear(it), exact = gear && GEAR.identified(it), src = url || it.thumb, u = { ...LO.upkeep(it, today()), it };
      dlg.innerHTML = `<div class="dlg eqc"><div class="dlg-head"><span class="mono">${esc(loPlace(L))} · ${esc(L.name)}</span><button class="btn small" type="button" data-x="back">Back</button></div>
        <div class="eqc-pic">${src ? `<img alt="" src="${esc(src)}">` : pieceIcon(it)}</div>
        <h2 class="eqc-name">${esc(pieceTitle(it))}</h2>
        <p class="eqc-kind mono">${esc(exact || !gear ? it.name : 'No brand or model yet')}</p>
        <div class="eqc-stats" role="group" aria-label="What is known about it">${gear ? `<span class="${exact ? 'on' : ''}">${exact ? 'Known exactly' : 'Not known exactly'}</span><span class="${it.tested === true ? 'on' : ''}">${it.tested === true ? 'Tried' : 'Not tried yet'}</span>` : ''}<span class="${r ? `on t${r.tier}` : byFacts ? `on t${byFacts}` : ''}">${r ? esc(LO.TIERS[r.tier]) : byFacts ? esc(LO.TIERS[byFacts]) : 'Not graded yet'}</span></div>
        ${gradeHTML(it, eff.by === 'pair' ? { pair: r } : null)}
        <label class="f eqc-grade">${eff.by === 'facts' || eff.by === 'pair' ? 'Or say which one it is yourself' : 'Which one is it?'}<select id="eqc-rung"><option value="">${eff.by === 'facts' ? `Graded by its facts: ${esc(LO.TIERS[r.tier])}` : eff.by === 'pair' ? `Graded with the hood: ${esc(LO.TIERS[r.tier])}` : 'Not graded yet: it reads as Essential'}</option>${L.rungs.filter(z => !z.none).map(z => `<option value="${z.id}"${said && said.id === z.id ? ' selected' : ''}>${esc(LO.TIERS[z.tier])}: ${esc(z.name)}</option>`).join('')}</select></label>
        ${u.kind ? `<p class="eqc-up k-${u.state}"><span>${esc(upWords(u))}</span>${u.kind === 'check' ? `<button class="btn small" type="button" data-x="checked">${upAct(u)}</button>` : ''}</p>` : ''}
        <p class="note">Carried by ${esc(opName(it.op))}. It is kept with your gear at ${esc(it.location || 'home')}, and counts there too.</p>
        <div class="dlg-foot"><button class="btn small" type="button" data-x="off">Take off</button><button class="btn primary grow" type="button" data-x="edit" aria-label="${exact || !gear ? 'Details' : 'Add its brand, model and a photo'}">${exact || !gear ? 'Details' : 'Add details'}</button></div></div>`;
    };
    paint();
    DB.byIndex('photos', 'itemId', id).then(recs => { const r = (recs || [])[0]; if (r && r.blob && dlg.open && $('.eqc', dlg)) { url = URL.createObjectURL(r.blob); paint(); } }).catch(() => {});
    dlg.onchange = async e => {
      const it = live().find(z => z.id === id);
      if (e.target.id !== 'eqc-rung' || !it || busy) return;
      const was = loadoutNow().kits[it.op];
      busy = true; const ok = await guard(() => commit({ ...it, rung: LO.rungOf(it.lo, e.target.value) ? e.target.value : '' }, 'EDIT', 0)); busy = false;
      if (ok) { S.op.flash = it.lo; refresh(); paint(); const won = loEarned(was, loadoutNow().kits[it.op]).trim(); if (won) toast(won); }
    };
    dlg.onclick = async e => {
      const xx = (e.target.closest('[data-x]') || { dataset: {} }).dataset.x, it = live().find(z => z.id === id);
      if (xx === 'back') return it && isCarried(it) ? openSlot(it.lo, it.op) : dlg.close();
      if (!it || busy) return;
      if (xx === 'edit') { dlg.close(); return openItem(id); }
      if (xx === 'checked') { busy = true; const ok = await guard(() => commit({ ...it, lastChecked: today() }, 'CHECK', 0)); busy = false; if (ok) { refresh(); paint(); toast(`${pieceTitle(it)}: ${isBank(it) ? 'charged' : 'checked'} today.`); } return; }
      // Taken off, a piece keeps its grade only when the slot was its own: the rung of a ladder it does not belong to means nothing at home.
      if (xx === 'off') { const { lo, op } = it; busy = true; const ok = await guard(() => commit({ ...it, op: null, lo: null, rung: loFits(lo, it) ? it.rung || '' : '' }, 'EDIT', 0)); busy = false; if (ok) { refresh(); toast('Taken off. It stays with your gear.'); openSlot(lo, op); } }
    };
  });
}

// ---------- the operator ----------
/**
 * An operator's own page, one for each adult of the household. Who they are and what is personal to them: what they carry (the
 * loadout), their body's figures, their classes, their grab bag. The household stays the unit for the home, the supplies and the
 * rank. The loadout is a figure of the operator's own build with a tile for each slot: what is worn sits beside the figure, tied to
 * its place on the body; what is in the pockets and in the day bag sits in a tray each. A tile takes the colour of its tier, and is
 * dashed while empty. Tapping it opens the slot's sheet, with its ladder. The step reached is the highest whose things, and those of
 * every step below, are all carried. A phone can say which operator is its owner's, on that phone only.
 */
const OPFULL_KEY = 'prep.op.full';
/** Whether the full loadout is shown on this phone: the choice made here, or null when none was made. */
function opFull() {
  if (S.op.full === true || S.op.full === false) return S.op.full;
  try { const v = localStorage.getItem(OPFULL_KEY); return v === '1' ? true : v === '0' ? false : null; } catch (e) { return null; }
}
function viewOperator() {
  const s = S.settings, n = Math.max(1, Math.round(C.num(s.adults) || 1)), o = S.op, G = LO_STAGE;
  const i = o.i = Math.max(0, Math.min(n - 1, o.i ?? S.me ?? 0));
  const lo = loadoutNow(), kit = lo.kits[i], by = Object.fromEntries(kit.slots.map(x => [x.id, x])), gear = lo.gear[i] || {};
  // The page has two views of the same loadout. Armoury: how good each piece is. Field: the condition of what is carried, from the
  // household's own dates.
  const fld = o.view === 'field', F = LO.field(kit, lo.held[i], today()), fby = Object.fromEntries(F.slots.map(x => [x.id, x]));
  // Two layers. The everyday carry is always shown: the core things, six or seven. The rest of the loadout, the extra mile, sits
  // under it. It opens by itself once the everyday carry is whole or something beyond it is already carried, and a tap opens or
  // closes it at any time: nothing is locked, and nothing carried is ever hidden for good.
  const edc = kit.edc, beyond = kit.more, chosen = opFull(), full = chosen === null ? edc.done || beyond.have > 0 : chosen;
  const flash = o.flash; o.flash = '';
  // The figure is this operator's own build. What is worn lights its zone of the body in the colour of its tier, and the slot whose
  // sheet is open is marked on it.
  const fig = FIG.figure({ build: FIG.buildOf(((s.people || [])[i] || {}).sex), id: 'op', sel: (LO.ladder(o.thing) || {}).zone || '', lit: Object.fromEntries(LO_WORN.filter(([id]) => by[id].tier > 0).map(([id]) => [LO.ladder(id).zone, fld ? 'k-' + fby[id].state : 't' + by[id].tier])) });
  // A slot is a tile: the photo of a piece it holds, or its glyph. In the armoury it has a mark for each rung of its ladder and takes
  // the colour of its tier. In the field it has a bar of the time left to its next date and takes the colour of its condition.
  const tile = (id, place = '') => { const sl = by[id], L = LO.ladder(id), pic = (gear[id] || []).find(z => z.thumb), lock = !sl.tier && !!sl.blocked, ask = sl.tier >= LO.BASIC && !sl.graded && !LO.isTick(id), warn = loFlags(id, i, lo).some(f => f.warn), fs = fby[id];
    const cls = fld ? `k-${fs.state}${lock ? ' s-lock' : ''}` : `t${sl.tier}${lock ? ' s-lock' : ''}${ask ? ' s-ask' : ''}${warn ? ' s-warn' : ''}`;
    const said = fld ? (fs.state === 'waits' ? (fs.wait === 'class' ? 'waits for practice or a class' : `waits for a ${fs.wait}`) : fs.up ? upWords(fs.up).replace(/^./, c => c.toLowerCase()) : COND_SAY[fs.state]) : `${loWords(sl)}${warn ? ', with a note to read' : ''}`;
    const marks = fld ? (fs.up ? `<span class="lo-cond" aria-hidden="true">${Array.from({ length: 5 }, (_, k) => `<i class="${k < condN(fs.up) ? 'on' : ''}"></i>`).join('')}</span>` : fs.state === 'none' ? '<span class="lo-cond flat" aria-hidden="true"><i></i></span>' : '')
      : `<span class="lo-pips" aria-hidden="true">${Array.from({ length: Math.max(0, L.max - LO.MAKESHIFT) }, (_, k) => `<i class="${k < sl.tier - LO.MAKESHIFT ? 'on' : ''}${k + LO.BASIC === LO.GRAIL ? ' g' : ''}"></i>`).join('')}</span>`;
    return `<button class="lo-pane ${cls}${flash === id ? ' flash' : ''}${o.thing === id ? ' sel' : ''}" type="button"${place ? ` style="${place}"` : ''} data-act="op-thing" data-v="${id}" aria-label="${esc(L.name)}: ${esc(said)}. Open it."><span class="lo-box">${pic ? `<img class="lo-thumb" alt="" src="${esc(pic.thumb)}">` : glyph(lock ? 'lock' : id)}${marks}</span><b>${esc(L.tag)}</b></button>`; };
  const link = ([id, side, top]) => { const [ax, ay] = fig.at[LO.ladder(id).zone], x = side < 0 ? G.pad + G.box : G.w - G.pad - G.box, y = top + G.box / 2, px = (G.cx + ax * G.sc).toFixed(1), py = (G.fy + ay * G.sc).toFixed(1), c = `${fld && by[id].tier > 0 ? 'k-' + fby[id].state : fld ? 't0' : 't' + by[id].tier}${o.thing === id ? ' sel' : ''}`;
    return `<path class="lo-link ${c}" d="M${x} ${y}h${side < 0 ? 9 : -9}L${px} ${py}"/><rect class="lo-dot ${c}" x="${(px - 2.2).toFixed(1)}" y="${(py - 2.2).toFixed(1)}" width="4.4" height="4.4"/>`; };
  // The floor is a ring of lights, one for each slot that is filled, the best first: the dark gap at the back closes as slots fill.
  const cov = kit.coverage, RX = Math.round(fig.half * G.sc + 40), RY = 14, FY = G.fy + (FIG.SOLE + 1) * G.sc, lit = kit.slots.filter(x => x.tier >= LO.BASIC).sort((p, q) => q.tier - p.tier), arc = 360 / cov.of, a0 = -90 + (cov.of - lit.length) * arc / 2;
  const at = a => `${(G.cx + RX * Math.cos(a * Math.PI / 180)).toFixed(1)} ${(FY + RY * Math.sin(a * Math.PI / 180)).toFixed(1)}`;
  const ring = Array.from({ length: cov.of }, (_, k) => `<path class="lo-ring ${k < lit.length ? 't' + lit[k].tier : 't0'}" d="M${at(a0 + k * arc + 2.2)}A${RX} ${RY} 0 0 1 ${at(a0 + (k + 1) * arc - 2.2)}"/>`).join('');
  // The grade: the set held, and how far the next one is. Until the everyday carry is whole it counts that, as X of N. Essential is the line.
  const g = kit.grade, setN = LO.setName(g.set), goalN = LO.setName(g.goal), pct = Math.round(100 * g.have / g.of);
  const meter = `<section class="lo-grade t${g.set}" style="--g:var(--t${g.goal || 5})" aria-label="${g.set ? esc(setN) : 'No set yet'}. ${g.goal ? `${g.have} of ${g.of} essentials at the ${esc(goalN)}${g.next.length ? `: still short, ${esc(g.next.map(loName).join(', '))}` : ''}.` : 'Decked out: every essential is at the top of its ladder.'}${g.goal > LO.BASIC ? ' The essentials are covered; this is extra.' : ''}">
        <div class="lo-g1"><div class="lo-crest">${crest(g.set)}<div><span class="mono">Set</span><b>${g.set ? esc(LO.TIERS[g.set]) : 'None yet'}</b></div></div>
          ${!edc.done ? `<div class="lo-pct"><b>${edc.have}<i> / ${edc.of}</i></b><span class="mono">Essential EDC</span></div>` : g.goal ? `<div class="lo-pct"><b>${pct}%</b><span class="mono">to ${esc(goalN)}<i>extra</i></span></div>` : '<div class="lo-pct"><span class="mono">Decked out</span></div>'}</div></section>`;
  // The everyday carry, as tiles: the same tile as everywhere on the page, so a tap opens its ladder.
  const edcRow = `<div class="lo-tray lo-edc${edc.done ? ' done' : ''}" role="group" aria-label="Essential EDC: ${edc.have} of ${edc.of} carried${edc.next.length ? `. Still to carry: ${esc(edc.next.map(loName).join(', '))}` : ''}."><span class="mono">Essential EDC <b>${edc.have}/${edc.of}</b></span><div class="lo-tray-row n${kit.core.length}">${kit.core.map(id => tile(id)).join('')}</div></div>`;
  // Until the full loadout is opened the everyday carry stands on the figure itself, each tile tied to where the thing is carried.
  const edcStage = () => { const cols = [-1, 1].map(side => EDC_ORDER.filter(id => kit.core.includes(id) && EDC_AT[id] && (LO.ladder(id).layer === 'pockets') === (side < 0)));
    const spot = Object.fromEntries(cols.flatMap((ids, c) => ids.map((id, k) => [id, [c ? 1 : -1, EDC_TOPS(ids.length)[k]]]))), on = kit.core.filter(id => spot[id]);
    const tie = id => { const [side, top] = spot[id], [ax, ay] = EDC_AT[id], x = side < 0 ? G.pad + G.box : G.w - G.pad - G.box, y = top + G.box / 2, px = (G.cx + ax * fig.half / 65 * G.sc).toFixed(1), py = (G.fy + ay * G.sc).toFixed(1);
      const c = `${fld && by[id].tier > 0 ? 'k-' + fby[id].state : fld ? 't0' : 't' + by[id].tier}${o.thing === id ? ' sel' : ''}`;
      return `<path class="lo-link ${c}" d="M${x} ${y}h${side < 0 ? 9 : -9}L${px} ${py}"/><rect class="lo-dot ${c}" x="${(px - 2.2).toFixed(1)}" y="${(py - 2.2).toFixed(1)}" width="4.4" height="4.4"/>`; };
    const cap = (c, text) => (cols[c].length ? `<text class="lo-cap" x="${c ? G.w - G.pad - G.box / 2 : G.pad + G.box / 2}" y="${EDC_TOPS(cols[c].length)[0] - 9}" text-anchor="middle">${text}</text>` : '');
    return `<div class="lo-fig lo-edc on-body${edc.done ? ' done' : ''}" role="group" aria-label="Essential EDC: ${edc.have} of ${edc.of} carried${edc.next.length ? `. Still to carry: ${esc(edc.next.map(loName).join(', '))}` : ''}. Shown where each is carried: in the pockets, or in the day bag."><span class="mono">Essential EDC <b>${edc.have}/${edc.of}</b></span>
        <svg class="lo-svg" viewBox="0 0 ${G.w} ${G.h}" aria-hidden="true"><defs><pattern id="lo-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><rect width="1.2" height="5"/></pattern></defs>
          <ellipse class="lo-floor" cx="${G.cx}" cy="${FY.toFixed(1)}" rx="${RX - 26}" ry="9"/><g transform="translate(${G.cx} ${G.fy.toFixed(1)}) scale(${G.sc})">${fig.svg}</g>${on.map(tie).join('')}${cap(0, 'POCKETS')}${cap(1, 'DAY BAG')}
          ${fld ? '' : `<text class="lo-count${edc.done ? ' full' : ''}" x="${G.cx}" y="${G.h - 10}" text-anchor="middle"><tspan>${edc.have}</tspan> / ${edc.of} CARRIED</text>`}</svg>
        ${on.map(id => tile(id, `left:${((spot[id][0] < 0 ? G.pad : G.w - G.pad - G.box) / G.w * 100).toFixed(3)}%;top:${(spot[id][1] / G.h * 100).toFixed(3)}%`)).join('')}</div>`; };
  // The field's own head: how many slots need a look, how the rest stand, and a strip with a mark for each slot, the worst first.
  const waitFor = [...new Set(F.slots.filter(x => x.state === 'waits').map(x => x.wait))], rest = [F.ready ? `${F.ready} ready` : '', F.empty ? `${F.empty} empty` : '', F.waits ? `${F.waits} ${F.waits === 1 ? 'waits' : 'wait'}${waitFor.length === 1 ? (waitFor[0] === 'class' ? ' for practice' : ` for a ${waitFor[0]}`) : ''}` : ''].filter(Boolean).join(' · ');
  const ORDER = ['expired', 'due', 'soon', 'ready', 'none', 'waits', 'empty'], strip = F.slots.slice().sort((p, q) => ORDER.indexOf(p.state) - ORDER.indexOf(q.state));
  const head = `<section class="lo-field k-${F.fix.length ? F.fix[0].state : F.ready ? 'ready' : 'empty'}" aria-label="${F.look ? `${plural(F.look, 'slot')} ${F.look === 1 ? 'needs' : 'need'} a look` : F.ready ? 'What is carried is in order' : 'Nothing is carried yet'}. ${esc(rest)}.">
        <div class="lo-f1">${F.look ? `<b class="lo-fn">${F.look}</b>` : F.ready ? `<span class="lo-fn ok" aria-hidden="true">${svg('<path d="m5 12.5 4.500 4.500L19 7.500"/>')}</span>` : ''}<div><b>${F.look ? (F.look === 1 ? 'Needs a look' : 'Need a look') : F.ready ? 'In order' : 'Nothing carried yet'}</b><span class="mono">${esc(rest)}</span></div></div>
        <div class="lo-fstrip" aria-hidden="true">${strip.map(x => `<i class="k-${x.state}"></i>`).join('')}</div></section>`;
  // What to fix first: the pieces whose own dates ask for a look, the worst first, each with the one thing to do about it.
  const fixName = p => (p.it.tick ? LO.ladder(p.id).name : pieceTitle(p.it));
  const fixes = `<section class="lo-fix" aria-label="Fix first"><div class="lo-fix-h"><h3>Fix first</h3><span class="mono">From your own dates</span></div>
        ${F.fix.length ? `<ul>${F.fix.map(p => `<li class="fx k-${p.state}"><button class="fx-main" type="button" data-act="op-thing" data-v="${p.id}" aria-label="${esc(fixName(p))}: ${esc(upWords(p))}. Open its slot.">${glyph(p.id)}<span><b>${esc(fixName(p))}</b><small>${esc(upWords(p))}</small></span></button><button class="btn small fx-act" type="button" data-act="op-fix" data-v="${esc(p.it.tick ? 'tick:' + p.id : p.kind + ':' + p.it.id)}">${upAct(p)}</button></li>`).join('')}</ul>`
          : `<p class="note">${F.next ? `Nothing to fix. Next: ${esc(fixName(F.next))}, ${esc(upWords(F.next).replace(/^./, c => c.toLowerCase()))}.` : 'Nothing carried has a date yet. Give a piece a check or a best-before date under its details, and it shows here.'}</p>`}</section>`;
  const tray = l => { const ids = LO.LADDERS.filter(x => x.layer === l.id && !kit.core.includes(x.id)).map(x => x.id), have = ids.filter(id => by[id].tier >= LO.BASIC).length;      // the core things have their own row
    return !ids.length ? '' : `<div class="lo-tray" role="group" aria-label="${esc(l.name)}: ${have} of ${ids.length} filled"><span class="mono">${esc(l.name)} <b>${have}/${ids.length}</b></span><div class="lo-tray-row">${ids.map(id => tile(id)).join('')}</div></div>`; };
  // What is personal beside the loadout. The body's figures are the ones Fit to you uses. A class belongs to the operator whose name is
  // on it; in a household of one, every class is theirs. A grab bag is theirs once they say so, and until then by the order of the list.
  const p = (s.people || [])[i] || {}, body = [p.sex === 'f' ? 'Female' : p.sex === 'm' ? 'Male' : '', C.num(p.age) !== null ? `${n0(p.age)} y` : '', C.num(p.kg) !== null ? `${n0(p.kg)} kg` : ''].filter(Boolean).join(' · ');
  const norm = x => String(x || '').trim().toLowerCase(), sk = proofNow().skills, own = sk.filter(k => (n === 1 && !k.who) || (k.who && norm(k.who) === norm(opName(i)))), loose = n > 1 ? sk.filter(k => !k.who) : [];
  const classes = [...own, ...loose].map(k => k.label + (k.fresh ? '' : ', out of date')).join(' · '), whose = loose.length ? `No name on ${loose.length === 1 ? 'it' : 'them'} yet` : '';
  const bags = bagLocs(), set = (s.opBags || [])[i], bag = set === '' ? '' : typeof set === 'string' && bags.includes(set) ? set : bags[i] || bags[0] || '', T = bag ? thingsNow().find(x => x.id === 'loc:' + bag) : null;
  return `${n > 1 ? `<div class="seg op-pick" role="group" aria-label="Which operator">${Array.from({ length: n }, (_, k) => `<button type="button" data-act="op-pick" data-v="${k}" aria-pressed="${k === i}">${esc(opName(k))}</button>`).join('')}</div>` : ''}
    <section class="opage" aria-label="${esc(opName(i))}">
      <div class="op-head"><span class="op-ava" aria-hidden="true">${svg(ICON.you)}</span>
        <div class="op-id"><span class="mono">Operator${n > 1 ? ` · ${i + 1} of ${n}` : ''}</span><h2>${esc(opName(i))}</h2></div>
        ${n > 1 ? `<button class="chip" type="button" data-act="op-me" aria-pressed="${S.me === i}" aria-label="${S.me === i ? 'This phone is this operator’s' : 'Say this phone is this operator’s'}">${S.me === i ? 'This is me' : 'This is me?'}</button>` : ''}</div>
      <div class="lo-view"><span class="mono">Loadout</span><div class="lo-seg" role="group" aria-label="Which view of the loadout">${[['armoury', 'Armoury'], ['field', 'Field']].map(([v, nm]) => `<button type="button" data-act="op-view" data-v="${v}" aria-pressed="${fld === (v === 'field')}"${v === 'field' && F.look ? ` aria-label="Field: ${plural(F.look, 'slot')} ${F.look === 1 ? 'needs' : 'need'} a look"` : ''}>${nm}${v === 'field' && F.look ? `<i class="lo-n k-${F.fix[0].state}" aria-hidden="true">${F.look}</i>` : ''}</button>`).join('')}</div></div>
      ${fld ? head : meter}
      ${full ? edcRow : edcStage()}
      ${(k => (!fld && k ? `<button class="usebtn lo-fillbtn" type="button" data-act="lo-fill" data-v="${i}" aria-label="Fill ${plural(k, 'empty slot')} from the gear you have at home."><span class="mono">Your gear</span><b>Fill ${plural(k, 'slot')}</b><small>from home</small><i aria-hidden="true">›</i></button>` : ''))(loFill(i).length)}
      ${full ? `<div class="lo-full-h"><span class="mono">Full Operator loadout · Extra mile</span><button class="link" type="button" data-act="op-full" data-v="0" aria-label="Hide the full loadout">Hide</button></div>`
        : `<button class="usebtn lo-more" type="button" data-act="op-full" data-v="1" aria-label="Show the full loadout: ${cov.of} slots. ${beyond.have} of the ${beyond.of} beyond the everyday carry are filled."><span class="mono">Extra mile</span><b>Show full loadout (${cov.of} slots)</b><small>${beyond.have} of ${beyond.of} more</small><i aria-hidden="true">›</i></button>`}
      ${full ? `<div class="lo-fig" role="group" aria-label="${cov.filled >= cov.of ? 'Fully slotted: every slot is filled' : `${cov.filled} of ${cov.of} slots filled`}">
        <svg class="lo-svg" viewBox="0 0 ${G.w} ${G.h}" aria-hidden="true"><defs><pattern id="lo-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><rect width="1.2" height="5"/></pattern></defs>
          <ellipse class="lo-floor" cx="${G.cx}" cy="${FY.toFixed(1)}" rx="${RX - 26}" ry="9"/>${fld ? '' : ring}
          <g transform="translate(${G.cx} ${G.fy.toFixed(1)}) scale(${G.sc})">${fig.svg}</g>${LO_WORN.map(link).join('')}
          ${fld ? '' : `<text class="lo-count${cov.filled >= cov.of ? ' full' : ''}" x="${G.cx}" y="${G.h - 10}" text-anchor="middle">${cov.filled >= cov.of ? 'FULLY SLOTTED' : `<tspan>${cov.filled}</tspan> / ${cov.of} SLOTTED`}</text>`}</svg>
        ${LO_WORN.map(([id, side, top]) => tile(id, `left:${((side < 0 ? G.pad : G.w - G.pad - G.box) / G.w * 100).toFixed(3)}%;top:${(top / G.h * 100).toFixed(3)}%`)).join('')}</div>
      ${LO.LAYERS.filter(l => l.id !== 'worn').map(tray).join('')}` : ''}
      ${(w => (w.length ? `<section class="lo-also" aria-label="Also carried: ${w.length}"><span class="mono">Also carried <b>${w.length}</b></span><ul>${w.map(it => `<li><button class="also-main" type="button" data-act="edit" data-id="${esc(it.id)}">${esc(pieceTitle(it))}</button><button class="btn small" type="button" data-act="op-off" data-id="${esc(it.id)}" aria-label="Take off: ${esc(pieceTitle(it))}">Take off</button></li>`).join('')}</ul></section>` : ''))(live().filter(it => isWorn(it) && it.op === i))}
      ${fld ? `${fixes}<div class="lo-legend" aria-hidden="true">${[['ready', 'Ready'], ['soon', 'Soon'], ['due', 'Due'], ['expired', 'Expired'], ['none', 'No upkeep']].map(([k, nm]) => `<span class="k-${k}"><i></i>${nm}</span>`).join('')}</div>`
        : `<div class="lo-legend" aria-hidden="true"><span class="t1 low"><i></i>${esc(LO.TIERS[LO.MAKESHIFT])}</span><b class="lg-bar"></b>${[2, 3, 4].map(t => `<span class="t${t}"><i></i>${esc(LO.TIERS[t])}</span>`).join('')}<span class="t5 grail"><i></i>${esc(LO.TIERS[LO.GRAIL])}</span></div>`}
    </section>
    <div class="op-rows">
      <button class="op-row" type="button" data-act="fit" aria-label="Body: ${esc(body || 'not said yet')}. Open Fit to you.">${svg(ICON.you)}<span class="mono">Body</span><b>${esc(body || 'Not said yet')}</b><i aria-hidden="true">›</i></button>
      <button class="op-row" type="button" data-act="proof" data-v="skills" aria-label="Classes: ${esc(classes || 'none logged')}${whose ? `. ${whose}` : ''}. Open the classes.">${svg(ICON.skill)}<span class="mono">Classes</span><b>${esc(classes || 'None logged')}${whose ? `<small>${whose}</small>` : ''}</b><i aria-hidden="true">›</i></button>
      ${bags.length ? `<div class="op-row op-bagrow">${svg(ICON.bags)}<span class="mono">Grab bag</span><select id="op-bag" aria-label="This operator’s grab bag">${bags.map(l => `<option value="${esc(l)}"${l === bag ? ' selected' : ''}>${esc(l)}</option>`).join('')}<option value=""${bag ? '' : ' selected'}>None</option></select>${T ? `<button class="op-lv mono" type="button" data-act="thing" data-v="loc:${esc(bag)}" aria-label="${esc(bag)}: level ${T.level}. Open it.">level ${T.level} ›</button>` : ''}</div>`
    : `<button class="op-row" type="button" data-act="places" aria-label="Grab bag: none listed yet. Open Places.">${svg(ICON.bags)}<span class="mono">Grab bag</span><b>None listed yet</b><i aria-hidden="true">›</i></button>`}
    </div>
    <label class="f op-name">A name for this operator<input id="op-name" type="text" maxlength="24" autocomplete="off" value="${esc(String((s.opNames || [])[i] || ''))}"></label>`;
}

/** How a date in the past or ahead is said in a few words: "in date until 12 Oct 2027", "due again since 12 Oct 2026". */
const dueWords = x => (!x.last ? 'Not run yet' : x.fresh ? `Run ${fdate(x.at)} · again by ${fdate(x.due)}` : `Run ${fdate(x.at)} · due again`);
/**
 * Proof at one look: the three drills, each with whether it is in date and what it found, and the classes the household holds.
 * A drill opens its own sheet. A class is added, changed or marked as practised here.
 */
function openProof(at) {
  openDlg(() => {
    let form = null;                                       // the class being added or changed
    const t = today(), put = async (next, said) => { if (!next) return false; S.settings.proof = next; const ok = await guard(saveSettings); if (ok) { refresh(); if (said) toast(said); } return ok; };
    const paint = () => {
      const passed = levelNow().passed, pf = proofNow(passed);
      if (form) {
        const k = form, yrs = [1, 2, 3].find(n => PROOF.yearsAfter(k.taken, n) === k.until);
        dlg.innerHTML = `<div class="dlg prf"><div class="dlg-head"><span class="thg-h"><span class="th-ico">${svg(ICON.skill)}</span><h2>${k.old ? 'A class' : 'Add a class'}</h2></span><button class="btn small" type="button" data-x="back">Back</button></div>
          <div class="chipwrap" role="group" aria-label="Which class">${PROOF.SKILLS.map(x => `<button class="chip" type="button" data-kind="${x.id}" aria-pressed="${k.kind === x.id}">${esc(x.name)}</button>`).join('')}</div>
          ${k.kind === 'other' ? `<label class="f">What the class was<input id="pk-name" type="text" maxlength="60" value="${esc(k.name || '')}" autocomplete="off"></label>` : ''}
          <label class="f"><span>Who took it <small>(optional)</small></span><input id="pk-who" type="text" maxlength="40" value="${esc(k.who || '')}" autocomplete="off"></label>
          <label class="f">${k.kind === 'radio' ? 'The day it was given' : k.kind === 'tq' ? 'The day you practised' : 'The day of the class'}<input id="pk-taken" type="date" max="${t}" value="${esc(k.taken || '')}"></label>
          ${k.kind === 'tq' ? '<p class="note">Practise with the tourniquet you carry, on an arm and on a leg, by its maker’s instructions or a course from a recognised body. Practice has no certificate: it counts for a year, and is worth doing again every three months. A class is better.</p>'
            : `<div class="f-group"><span class="mono">Valid for</span><div class="chipwrap" role="group" aria-label="How long the certificate is valid">${[1, 2, 3].map(n => `<button class="chip" type="button" data-years="${n}" aria-pressed="${yrs === n}">${plural(n, 'year')}</button>`).join('')}</div></div>
          <label class="f">Or the date on the certificate<input id="pk-until" type="date" value="${esc(k.until || '')}"></label>
          <p class="note">The app does not guess how long a certificate lasts. It counts until the date you give.</p>`}
          <div class="dlg-foot">${k.old ? '<button class="btn small" type="button" data-x="drop">Delete</button>' : ''}<button class="btn primary grow" type="button" data-x="save">Save</button></div></div>`;
        return;
      }
      const card = x => { const d = x.drill, held = d.level <= passed;
        return `<li><button class="pcard${x.fresh ? ' ok' : held ? ' ask' : ''}" type="button" data-drill="${d.id}" aria-label="${esc(d.name)}. ${esc(dueWords(x))}.${x.open.length ? ` ${x.open.length} to fix.` : ''} Open it.">
          <span class="pc-ico">${svg(DRILL_ICON[d.id])}</span>
          <span class="pc-t"><b>${esc(d.name)}</b><small>${esc(proofRank(d))}</small><small class="pc-when">${esc(dueWords(x))}</small>${x.open.length ? `<small class="pc-fix">${svg(ICON.fix)}${x.open.length} to fix</small>` : ''}</span>
          <span class="wdots" aria-hidden="true"><i class="${x.fresh ? 'on' : held ? 'ask' : ''}"></i></span></button></li>`; };
      const skill = k => `<li class="psk${k.fresh ? '' : ' out'}"><button class="psk-main" type="button" data-skill="${esc(k.id)}" aria-label="${esc(k.label)}${k.who ? `, ${esc(k.who)}` : ''}. ${k.fresh ? `Valid until ${fdate(k.until)}` : `Out of date since ${fdate(k.until)}`}. Change it.">
            <span class="pc-ico">${svg(ICON.skill)}</span><span class="pc-t"><b>${esc(k.label)}${k.who ? `<small> · ${esc(k.who)}</small>` : ''}</b><small>${k.fresh ? `Valid until ${fdate(k.until)}` : `Out of date since ${fdate(k.until)}`}</small>
            <span class="pmeter${k.stale ? ' stale' : ''}" role="img" aria-label="${k.since === 0 ? 'Practised today' : `${plural(k.since, 'day')} since it was practised`}${k.stale ? ', worth practising again' : ''}."><i style="width:${Math.round(Math.min(1, k.since / PROOF.PRACTISE_DAYS) * 100)}%"></i></span>
            <small>${k.since === 0 ? 'Practised today' : `${plural(k.since, 'day')} since practice`}${k.stale ? ' · practise again' : ''}</small></span></button>
          <button class="btn small" type="button" data-practise="${esc(k.id)}" aria-label="${esc(k.label)}: practised today">Practised</button></li>`;
      dlg.innerHTML = `<div class="dlg prf"><div class="dlg-head"><span class="thg-h"><span class="th-ico">${svg(ICON.proof)}</span><h2>Proof</h2></span><button class="btn small" type="button" data-x="close">Close</button></div>
        <p class="note">A drill shows what fails before it matters. Each one counts until it is due again.</p>
        <h3 class="mono psect">Drills</h3><ul class="pcards">${pf.all.map(card).join('')}</ul>
        <h3 class="mono psect" id="pf-skills">Classes</h3>
        ${pf.skills.length ? `<ul class="pskills">${pf.skills.map(skill).join('')}</ul>` : '<p class="note">None logged. A first-aid class for one adult is the start.</p>'}
        <button class="btn" type="button" data-x="add">${svg('<path d="M12 5v14M5 12h14"/>')}Add a class</button>
        <details class="why"><summary class="mono">What this is</summary><p class="note">Your rank says what is on your shelves and in your plan. A drill says whether it works. One drill is asked for at a time, the smallest first, and only for a rank you hold: no rank waits for it. Leaving is due again after six months, the drills at home after a year. A class counts until the date on its certificate; hands-on skills fade within about three months, so the bar under a class fills as the days since practice go by.</p></details>
        <div class="dlg-foot"><button class="btn grow" type="button" data-x="ladder">Ranks</button></div></div>`;
      if (at === 'skills') { at = ''; const el = dlg.querySelector('#pf-skills'); if (el) el.scrollIntoView({ block: 'start' }); }
    };
    const keep = () => { for (const [id, key] of [['pk-name', 'name'], ['pk-who', 'who'], ['pk-taken', 'taken'], ['pk-until', 'until']]) { const el = dlg.querySelector('#' + id); if (el) form[key] = el.value; } };
    paint();
    dlg.onchange = e => { if (!form) return; const was = form.taken, had = [1, 2, 3].find(n => PROOF.yearsAfter(was, n) === form.until); keep();
      if (e.target.id === 'pk-taken' && had) form.until = PROOF.yearsAfter(form.taken, had);      // a certificate valid for some years moves with the day of the class
      if (e.target.id === 'pk-taken' || e.target.id === 'pk-until') paint(); };
    dlg.onclick = async e => {
      const x = (e.target.closest('[data-x]') || { dataset: {} }).dataset.x, drill = e.target.closest('[data-drill]'), sk = e.target.closest('[data-skill]'), pr = e.target.closest('[data-practise]'), kind = e.target.closest('[data-kind]'), yr = e.target.closest('[data-years]');
      if (x === 'close') return dlg.close();
      if (x === 'ladder') { dlg.close(); return openLevels(); }
      if (drill) { dlg.close(); return openDrill(drill.dataset.drill); }
      if (pr) { if (await put(PROOF.practise(S.settings.proof, pr.dataset.practise, t), 'Noted. Its 90 days start again.')) paint(); return; }
      if (x === 'add') { form = { id: uid(), kind: 'firstaid', taken: t, until: '' }; return paint(); }
      if (sk) { const k = ((S.settings.proof || {}).skills || []).find(s => s.id === sk.dataset.skill); if (k) { form = { ...k, old: true }; paint(); } return; }
      if (!form) return;
      if (x === 'back') { form = null; return paint(); }
      if (kind) { keep(); form.kind = kind.dataset.kind; return paint(); }
      if (yr) { keep(); if (!form.taken) return toast('Say the day of the class first.'); form.until = PROOF.yearsAfter(form.taken, Number(yr.dataset.years)); return paint(); }
      if (x === 'drop') { if (await put(PROOF.dropSkill(S.settings.proof, form.id), 'Deleted.')) { form = null; paint(); } return; }
      if (x === 'save') {
        keep();
        if (form.kind === 'other' && !String(form.name || '').trim()) return toast('Say what the class was.');
        if (!form.taken) return toast('Say the day of the class.');
        if (form.taken > t) return toast('The day of the class cannot be after today.');
        if (form.kind === 'tq') form.until = PROOF.yearsAfter(form.taken, PROOF.TQ_YEARS);      // practice has no certificate
        if (!form.until) return toast('Say how long it is valid, or the date on the certificate.');
        if (form.until < form.taken) return toast('The certificate cannot end before the class.');
        const next = PROOF.saveSkill(S.settings.proof, form);
        if (!next) return toast('That could not be saved. Check the dates.');
        if (await put(next, 'Saved.')) { form = null; paint(); }
      }
    };
  });
}

/**
 * One drill: how to run it, what to watch, and its log. Logging takes the day, the drill's one figure if it has one, and what failed:
 * common failures to tick, and anything else in the household's own words. What failed stays on the list until it is ticked as fixed.
 */
function openDrill(id) {
  const d = PROOF.drillOf(id);
  if (!d) return openProof('');
  openDlg(() => {
    let log = null;                                        // the run being logged: { at, n, found: Set, own: [] }
    const t = today(), put = async (next, said) => { if (!next) return false; S.settings.proof = next; const ok = await guard(saveSettings); if (ok) { refresh(); if (said) toast(said); } return ok; };
    const figure = r => { if (!d.measure || !(r.n > 0)) return ''; const ph = PROOF.perHead(d, r.n, C.peopleOf(S.settings).water);
      return ` · ${n1(r.n)} ${d.measure.unit}${ph ? ` · ${n1(ph)} L a person a day` : ''}`; };
    const paint = () => {
      const x = PROOF.drillState(S.settings.proof, d.id, t), held = d.level <= levelNow().passed;
      const head = `<div class="dlg-head"><span class="thg-h"><span class="th-ico">${svg(DRILL_ICON[d.id])}</span><h2>${esc(d.name)}</h2></span><button class="btn small" type="button" data-x="${log ? 'back' : 'close'}">${log ? 'Back' : 'Close'}</button></div>`;
      if (log) {
        dlg.innerHTML = `<div class="dlg prf">${head}
          <label class="f">The day you ran it<input id="pd-at" type="date" max="${t}" value="${esc(log.at)}"></label>
          ${d.measure ? `<label class="f"><span>${esc(d.measure.label)} <small>(optional)</small></span><input id="pd-n" type="number" inputmode="decimal" min="0" max="${d.measure.max}" step="any" value="${esc(log.n)}"></label>` : ''}
          <div class="f-group"><span class="mono">What failed?</span><div class="chipwrap" role="group" aria-label="What failed. Tick all that apply.">${d.fails.concat(log.own).map(f => `<button class="chip" type="button" data-fail="${esc(f)}" aria-pressed="${log.found.has(f)}">${esc(f)}</button>`).join('')}</div></div>
          <div class="f-group"><label class="mono" for="pd-own">Something else, in your own words</label><form class="prow"><input id="pd-own" type="text" maxlength="200" autocomplete="off"><button class="btn small" type="submit">Add</button></form></div>
          <p class="note">Tick nothing if nothing failed. Each thing ticked becomes a fix to do.</p>
          <div class="dlg-foot"><button class="btn primary grow" type="button" data-x="save">Save the drill</button></div></div>`;
        return;
      }
      const run = r => `<li class="prun"><span class="mono">${esc(fdate(r.at))}${esc(figure(r))}</span>
          ${(r.found || []).length ? `<ul class="pfound">${r.found.map((f, i) => `<li><button class="pfix${f.fixed ? ' done' : ''}" type="button" data-run="${esc(r.id)}" data-i="${i}" aria-pressed="${!!f.fixed}" aria-label="${esc(f.text)}: ${f.fixed ? 'fixed. Mark as not fixed' : 'mark as fixed'}"><i aria-hidden="true">${f.fixed ? '✓' : ''}</i><span>${esc(f.text)}</span></button></li>`).join('')}</ul>` : '<p class="note">Nothing failed.</p>'}
          <button class="plink mono" type="button" data-drop="${esc(r.id)}" aria-label="Remove the drill of ${esc(fdate(r.at))} from the log">Remove</button></li>`;
      dlg.innerHTML = `<div class="dlg prf">${head}
        <div class="pstate${x.fresh ? ' ok' : held ? ' ask' : ''}"><span class="wdots" aria-hidden="true"><i class="${x.fresh ? 'on' : held ? 'ask' : ''}"></i></span><span><b>${esc(dueWords(x))}</b><small>Proves ${esc(proofRank(d))} · ${esc(d.takes.toLowerCase())}</small></span></div>
        <ol class="psteps">${d.how.map(h => `<li>${esc(h)}</li>`).join('')}</ol>
        <p class="psafe">${esc(d.safe)}</p>
        ${x.runs.length ? `<h3 class="mono psect">Log</h3><ul class="pruns">${x.runs.map(run).join('')}</ul>` : ''}
        <div class="dlg-foot"><button class="btn small" type="button" data-x="board">All proof</button><button class="btn primary grow" type="button" data-x="log">${x.runs.length ? 'Log another run' : 'Done it: log the drill'}</button></div></div>`;
    };
    const keep = () => { const at = dlg.querySelector('#pd-at'), n = dlg.querySelector('#pd-n'); if (at) log.at = at.value; if (n) log.n = n.value; };
    const own = () => { const el = dlg.querySelector('#pd-own'), v = el ? el.value.trim() : ''; if (!v) return false; keep(); if (!d.fails.concat(log.own).some(f => f.toLowerCase() === v.toLowerCase())) log.own.push(v); log.found.add(d.fails.concat(log.own).find(f => f.toLowerCase() === v.toLowerCase())); return true; };
    paint();
    dlg.onsubmit = e => { e.preventDefault(); if (log && own()) { paint(); const el = dlg.querySelector('#pd-own'); if (el) el.focus(); } };
    dlg.onclick = async e => {
      const x = (e.target.closest('[data-x]') || { dataset: {} }).dataset.x, fail = e.target.closest('[data-fail]'), fix = e.target.closest('[data-run]'), drop = e.target.closest('[data-drop]');
      if (x === 'close') return dlg.close();
      if (x === 'board') { dlg.close(); return openProof(''); }
      if (x === 'log') { log = { at: t, n: '', found: new Set(), own: [] }; return paint(); }
      if (fix) { if (await put(PROOF.setFixed(S.settings.proof, fix.dataset.run, Number(fix.dataset.i), fix.getAttribute('aria-pressed') !== 'true'))) paint(); return; }
      if (drop) { if (await put(PROOF.dropRun(S.settings.proof, drop.dataset.drop), 'Removed from the log.')) paint(); return; }
      if (!log) return;
      if (x === 'back') { log = null; return paint(); }
      if (fail) { keep(); const f = fail.dataset.fail; if (log.found.has(f)) log.found.delete(f); else log.found.add(f); return paint(); }
      if (x === 'save') {
        own(); keep();
        if (!log.at) return toast('Say the day you ran it.');
        if (log.at > t) return toast('The day cannot be after today.');
        const n = C.num(log.n);
        if (d.measure && log.n !== '' && (n === null || n <= 0 || n > d.measure.max)) return toast('That figure does not look right. Leave it empty if you did not count.');
        const found = d.fails.concat(log.own).filter(f => log.found.has(f)), next = PROOF.logRun(S.settings.proof, { id: uid(), drill: d.id, at: log.at, found, n: log.n === '' ? null : n });
        if (!next) return toast('That could not be saved. Check the day.');
        if (await put(next, found.length ? `Logged. ${plural(found.length, 'thing')} to fix.` : 'Logged. Nothing to fix.')) { log = null; paint(); }
      }
    };
  });
}

/** Four dots for a job: filled for each way that fails differently, dashed for a way the rank asks for and the household lacks. */
const wayDots = (j, T) => `<span class="wdots" aria-hidden="true">${Array.from({ length: WAYS.MAX_WAYS }, (_, i) => `<i class="${i < j.n ? 'on' : i < T ? 'ask' : ''}"></i>`).join('')}</span>`;
/**
 * The fallbacks board: each vital job with the ways this household has of doing it. A dot is a way that fails differently from the
 * others. A way that would fail together with one already counted is shown, and not counted. One tap opens what adds the next way.
 */
function openWays(at) {
  openDlg(() => {
    let open = at || (waysNow().short || {}).id || '';
    const low = x => String(x || '').charAt(0).toLowerCase() + String(x || '').slice(1), cap = x => String(x || '').charAt(0).toUpperCase() + String(x || '').slice(1);
    const paint = () => {
      const r = waysNow(), T = r.target;
      const said = w => (w.counted ? `Fails when ${WAYS.failsText(w.deps)}.${w.note ? ` ${cap(w.note)}.` : ''}` : w.have ? `Not counted: it fails together with ${low(w.with)}.` : w.note ? `${cap(w.note)}.` : '');
      const shown = w => w.have || w.note || w.suggest !== false;      // a way the app would never suggest is listed only once the household has it
      const way = w => `<li class="wy ${w.counted ? 'on' : w.have ? 'dup' : 'no'}"><b class="wy-m" aria-hidden="true">${w.counted ? '●' : w.have ? '=' : '○'}</b>
          <span class="wy-t"><b>${esc(w.label)}</b>${said(w) ? `<small>${esc(said(w))}</small>` : ''}</span>
          ${!w.have && w.go && w.tip && w.suggest !== false ? `<button class="btn small" type="button" data-go="${esc(w.go)}" aria-label="${esc(w.label)}: ${w.ask ? 'answer' : 'add it'}">${w.ask ? 'Answer' : 'Add'}</button>` : ''}</li>`;
      dlg.innerHTML = `<div class="dlg wyb"><div class="dlg-head"><span class="thg-h"><span class="th-ico">${svg(ICON.ways)}</span><h2>Fallbacks</h2></span><button class="btn small" type="button" data-x="close">Close</button></div>
        <p class="note">Each vital job, and the ways you have of doing it. Two ways that fail together count as one.</p>
        <div class="wlegend" role="img" aria-label="${esc(WAYS.TARGETS.map(([lv, n]) => `${LVL.LEVELS.find(L => L.n === lv).name} asks for ${n} ways of each job`).join('. '))}."><span class="mono">Asked</span>${WAYS.TARGETS.map(([lv, n]) => `<span class="wl${n === T ? ' now' : ''}"><b>${n}</b><small>${esc(LVL.LEVELS.find(L => L.n === lv).name.toLowerCase())}</small></span>`).join('')}</div>
        <ul class="wjobs">${r.jobs.map(j => `<li class="wjob ${j.ok ? 'ok' : 'short'}${open === j.id ? ' open' : ''}"><button class="wj-h" type="button" data-job="${j.id}" aria-expanded="${open === j.id}" aria-label="${esc(j.label)}: ${plural(j.n, 'way')} that ${j.n === 1 ? 'counts' : 'count'}, ${T} asked. ${open === j.id ? 'Close' : 'Open'} it.">
            <span class="wj-ico">${svg(JOB_ICON[j.id])}</span><b>${esc(j.label)}</b>${wayDots(j, T)}<span class="mono wj-n">${j.n}</span></button>
          ${open === j.id ? `<ul class="wys">${j.ways.filter(shown).map(way).join('')}</ul>` : ''}</li>`).join('')}</ul>
        <details class="why"><summary class="mono">What this is</summary><p class="note">Supplies say how long you last. Fallbacks say how surely. The US Army plans four ways to keep in contact, chosen so that one failure does not take out two. This board borrows that rule for six jobs at home, read from your answers and your gear. A week asks for two ways. A month and three months will ask for three and four, once the app can check those ranks.</p></details>
        <div class="dlg-foot"><button class="btn grow" type="button" data-x="ladder">Ranks</button></div></div>`;
    };
    paint();
    dlg.onclick = e => {
      const go = e.target.closest('[data-go]'), job = e.target.closest('[data-job]');
      if (e.target.closest('[data-x="close"]')) return dlg.close();
      if (e.target.closest('[data-x="ladder"]')) { dlg.close(); return openLevels(); }
      if (go) { dlg.close(); return goAct(go.dataset.go, '50:ways'); }
      if (job) { open = open === job.dataset.job ? '' : job.dataset.job; paint(); }
    };
  });
}

/** What a place can be asked about itself. The words are the questionnaire's own. */
const FACT_OPTS = { tank: { multi: false, opts: [['half', 'Above half'], ['varies', 'It varies'], ['low', 'Often low']] }, reach: { multi: true, opts: [['car', 'Car'], ['foot', 'On foot'], ['public', 'Public transport']] } };
async function setFact(loc, key, v, shown) {
  const s = S.settings, sit = s.situation = Object.assign({ answers: {}, notes: {}, kinds: {}, other: {} }, s.situation || {});
  // A fact of a place is kept under the place's name. A fact asked on the people's own sheet is the household's own answer.
  const at = sit.at = Object.assign({}, sit.at), mine = loc ? (at[loc] = Object.assign({}, at[loc])) : sit.answers, f = FACT_OPTS[key];
  if (!f || !f.opts.some(o => o[0] === v)) return false;
  // shown: what the sheet showed as chosen. It may be the household's one answer carried over to its only vehicle or safe house.
  const cur = (shown || []).filter(x => f.opts.some(o => o[0] === x));
  if (f.multi) mine[key] = cur.includes(v) ? cur.filter(x => x !== v) : cur.concat(v);
  else mine[key] = cur[0] === v ? 'none' : v;       // 'none': asked and taken back, so the carried-over answer does not return
  return guard(saveSettings);
}
/** What is kept at a place, as numbers with a picture each. */
function placeReads(loc) {
  const its = live().filter(i => i.location === loc), t = C.totals(its), lights = its.filter(i => i.area === 'power' && i.type === 'light').length, gear = its.filter(GEAR.isGear).length;
  const cell = (icon, n, unit, said) => `<span class="pr${n ? '' : ' none'}" role="img" aria-label="${said}">${icon}<b>${n ? esc(n) : '–'}</b><small>${unit}</small></span>`;
  return `<div class="preads">${cell(areaIcon('water'), t.water > 0 ? n1(t.water) : '', 'L', `${n1(t.water)} litres of water`)}${cell(areaIcon('food'), t.kcal > 0 ? n0(t.kcal) : '', 'kcal', `${n0(t.kcal)} kcal of food`)}${cell(svg(ICON.light), lights ? String(lights) : '', lights === 1 ? 'light' : 'lights', plural(lights, 'light'))}${cell(areaIcon('power'), t.power > 0 ? n0(t.power) : '', 'Wh', `${n0(t.power)} Wh of stored power`)}${cell(areaIcon('kit'), gear ? String(gear) : '', 'gear', `${plural(gear, 'piece')} of gear`)}</div>`;
}
/**
 * How far the home can go, from the limits the app knows: the water it can hold and what that comes to with every other way of getting
 * water counted, the gas the app will ask it to keep indoors, and whether it is a flat. Measured the way a week is: at Basic, everything off.
 */
function homeCeiling() {
  const s = S.settings, a = (s.situation || {}).answers || {}, items = live(), basic = yardSettings('basic');
  const stored = C.totals(items.filter(i => i.area === 'water' && C.atHome(i, s))).water, limit = storeLimit(), room = Math.max(0, limit - stored);
  const brim = room > 0.05 ? items.concat({ id: '\u0000', area: 'water', type: 'drinking', name: '', location: homeLoc(), qty: 1, cap: room, confirmed: true }) : items;
  const n = C.evaluate({ id: 'ceiling', name: '', place: 'home', grid: false, tap: false, shops: false, days: READ_MAX, ration: 'household' }, brim, basic, today(), typeLabel).needs.find(x => x.id === 'water');
  const flame = gasFlame(basic), canG = C.num(CAN.unitSize) || 250, canMin = C.num(CAN.cap) || 0;
  return { water: { limit, set: C.num(s.storeL) !== null, days: !n ? null : Math.min(READ_MAX, C.cover(n, READ_MAX)) },
    gas: { g: gasMax(), cans: Math.floor(gasMax() / canG), days: flame > 0 ? Math.floor(gasMax() / canG) * canMin / flame : null },
    flat: !!a.homeType && a.homeType !== 'landed' };
}
/** One thing's own ladder: its rungs in order, each with the checks the master ladder asks of it. A place also shows what is kept in it. */
function openThing(id) {
  if (!thingsNow().some(x => x.id === id)) return;
  openDlg(() => {
    let busy = false;
    const paint = () => {
      const T = thingsNow().find(x => x.id === id);
      if (!T) return dlg.close();
      const loc = locOfThing(T.id), bags = bagLocs(), kit = GEAR.carKit(), there = loc ? live().filter(i => i.location === loc) : [];
      const short = (c, from) => c.short || (LVL.BRIEF[from + ':' + (c.topic || c.id)] || {}).title || c.label;
      const asked = (c, from) => { const f = FACT_OPTS[c.ask], cur = [].concat(c.value || []);
        return `<div class="chipwrap" role="group" aria-label="${esc(short(c, from))}">${f.opts.map(o => `<button class="chip" type="button" data-fact="${c.ask}" data-v="${o[0]}" data-cur="${esc(cur.join(','))}" aria-pressed="${cur.includes(o[0])}">${esc(o[1])}</button>`).join('')}</div>`; };
      const tiles = () => `<div class="jtiles kt" role="group" aria-label="What the car carries">${kit.map(t => { const it = there.find(i => GEAR.ofTile(i, t));
        return `<button class="jtile" type="button" data-kit="${t.key}"${it ? ` data-id="${it.id}"` : ''} aria-pressed="${!!it}" aria-label="${esc(t.label)}: ${it ? 'in the car. Open it.' : 'not listed. Tap to add it.'}">${svg(t.icon)}<span>${esc(t.label)}</span></button>`; }).join('')}</div>`;
      // A check is a picture, a name and how far along it is. What to do about it is one tap away, and the reasons are in the mission.
      const row = (c, from) => `<li class="tc ${c.ok ? 'ok' : 'no'}"><span class="tc-ico">${missionIcon(c)}</span><div class="tc-main"><span class="tc-h"><b>${esc(short(c, from))}${c.opt && !T.opt ? ' <small class="mono">side</small>' : ''}</b>${c.unit ? `<span class="mono">${fmtDays(Math.min(c.of, c.have))} / ${c.of} ${c.unit}</span>` : ''}</span>
          ${c.unit ? `<span class="segs" aria-hidden="true">${segs(C.num(c.have) || 0, Math.max(1, Math.round(C.num(c.of) || 1)))}</span>` : ''}
          ${c.ask ? asked(c, from) : c.tiles ? tiles() : c.ok ? '' : c.add ? `<span class="tc-add"><b>${esc(c.add)}</b>${c.hint ? ` ${esc(c.hint)}` : ''}</span>` : `<small>${esc(c.step)}</small>`}</div>
          ${c.maxed ? '<span class="tc-done max" role="img" aria-label="This place holds all it can">MAX</span>' : c.ok ? '<span class="tc-done" role="img" aria-label="Done">✓</span>' : c.ask || c.tiles || !c.act ? '' : `<button class="btn small" type="button" data-go="${esc(c.act)}" data-k="${from}:${esc(c.id)}" aria-label="${esc(short(c, from))}: do it">Do it</button>`}</li>`;
      const share = T.kind === 'bag' && bags.length > 1 ? `<div class="pshare" role="img" aria-label="Carries for 1 of ${bags.length} shares of the household"><span class="mono">Carries for</span><span class="pips">${bags.map(b => `<i class="${b === loc ? 'on' : ''}"></i>`).join('')}</span><span class="mono">1 of ${bags.length}</span></div>` : '';
      dlg.innerHTML = `<div class="dlg thg"><div class="dlg-head"><span class="thg-h"><span class="th-ico">${thingIcon(T.id)}</span><h2>${esc(T.name)}</h2></span><button class="btn small" type="button" data-x="close">Close</button></div>
        <div class="thg-lv" role="img" aria-label="Level ${T.level}${T.opt ? ', a side level: it never holds your rank back' : ''}"><b>${T.level}</b><span class="mono">Level${T.opt ? ' · side' : ''}</span><span class="bar"><i style="width:${Math.round(T.share * 100)}%"></i></span></div>
        ${loc ? placeReads(loc) : ''}${share}${(ab => (ab ? (p => `<button class="about-row" type="button" data-go="about:${esc(ab.id)}" aria-label="About ${ab.id === 'house' ? 'you' : 'this place'}: ${p.done} of ${p.total} answered. Open the questions.">${svg(ICON.papers)}<b>${p.done} / ${p.total}</b><span>${ab.id === 'house' ? 'about you' : 'about this place'}, answered</span><i aria-hidden="true">›</i></button>`)(aboutProgress(ab.id)) : ''))(aboutOf(T.id === 'you' ? 'house' : T.id))}${T.id === 'you' ? (lo => (k => `<button class="about-row" type="button" data-go="loadout:${lo.least}" aria-label="Loadout: ${LO.setName(k.grade.set) || 'no set yet'}, ${k.coverage.filled} of ${k.coverage.of} slots filled. Open it.">${svg(ICON.edc)}<b>${k.coverage.filled} / ${k.coverage.of}</b><span>slotted${k.grade.set ? ` · ${esc(LO.setName(k.grade.set))}` : ', no set yet'}</span><i aria-hidden="true">›</i></button>`)(lo.kits[lo.least]))(loadoutNow()) : ''}${T.id === 'home' ? (() => { const k = homeCeiling(), w = k.water;
          return `<div class="ceil"><span class="mono">Ceiling · what this home can hold</span>
            <button class="ceil-row" type="button" data-go="hold" aria-label="Water: ${w.set ? `holds ${n0(w.limit)} litres` : `not set, taken as ${n0(w.limit)} litres`}${w.days === null ? '' : `, which reaches ${readDays(w.days)} days`}. Change it.">${areaIcon('water')}<b>${n0(w.limit)} L</b><span>${w.set ? '' : 'assumed · '}${w.days === null ? 'the taps cover it' : `reaches ${readDays(w.days)} d`}</span><i aria-hidden="true">›</i></button>
            <div class="ceil-row" role="img" aria-label="Cooking gas: the app asks for no more than ${n1(k.gas.g / 1000)} kilograms indoors, ${plural(k.gas.cans, 'can')}${k.gas.days === null ? '' : `, about ${fmtDays(k.gas.days)} days of cooking`}.">${svg(ICON.fuel)}<b>${n1(k.gas.g / 1000)} kg</b><span>gas indoors${k.gas.days === null ? '' : ` · ${fmtDays(k.gas.days)} d of cooking`}</span></div>
            ${k.flat ? `<div class="ceil-row" role="img" aria-label="Power: no generator in a flat.">${areaIcon('power')}<b>No</b><span>generator in a flat</span></div>` : ''}</div>`; })() : ''}
        <ol class="trungs">${T.rungs.map(r => { const st = r.n <= T.level ? 'done' : T.next && r.n === T.next.n ? 'now' : 'later';
          return `<li class="trung lv-${st}"><div class="tr-h"><span class="lv-n">${r.n}</span><b>${esc(r.name)}</b><span class="mono lv-count">${r.done} of ${r.of} done${r.checks.every(c => c.opt) ? '' : ` · counts for ${esc(LVL.rankOf(r.from).name)}`}</span></div>
            <ul class="tchecks">${r.checks.map(c => row(c, r.from)).join('')}</ul></li>`; }).join('')}</ol>
        ${loc && there.length ? `<details class="why"><summary class="mono">What is in it · ${there.length}</summary><ul class="rows">${there.map(rowHTML).join('')}</ul></details>` : ''}
        <details class="why"><summary class="mono">What this level means</summary><p class="note">${esc(T.what)} Its level climbs in order, from the same checks as your rank, so nothing is counted twice.${T.opt ? ' It never holds your rank back.' : ''}${T.kind === 'bag' && bags.length > 1 ? ` Each bag is measured on its own, for 1 of ${bags.length} shares of the household, so whoever carries it can manage alone.` : ''}${T.kind === 'bag' && S.settings.bagReserve === true ? ' What it holds is kept for leaving: its water, food, fuel and power are not counted at home.' : ''}${T.kind === 'vehicle' ? ' The kit is from Ready.gov’s list for the car, without the pieces for snow and ice.' : ''}</p></details>
        <div class="dlg-foot"><button class="btn grow" type="button" data-x="ladder">Ranks</button></div></div>`;
    };
    paint();
    dlg.onclick = async e => {
      const go = e.target.closest('[data-go]'), fact = e.target.closest('[data-fact]'), kt = e.target.closest('[data-kit]'), loc = locOfThing(id);
      if (e.target.closest('[data-x="close"]')) return dlg.close();
      if (e.target.closest('[data-x="ladder"]')) { dlg.close(); return openLevels(); }
      const it = e.target.closest('.rows [data-act]');      // an item in the list of what is kept there
      if (it) { dlg.close(); return it.dataset.act === 'use' ? openUse(it.dataset.id) : openItem(it.dataset.id); }
      if (busy) return;
      if (fact) { busy = true; await setFact(loc, fact.dataset.fact, fact.dataset.v, fact.dataset.cur ? fact.dataset.cur.split(',') : []); busy = false; refresh(); return paint(); }
      if (kt) {
        if (kt.dataset.id) { dlg.close(); return openItem(kt.dataset.id); }
        const t = GEAR.carKit().find(x => x.key === kt.dataset.kit);
        if (!t) return;
        busy = true; await guard(() => commit(blankItem(Object.assign({ model: '', tested: null, location: loc }, t.set)), 'ADD', 1)); busy = false;
        refresh(); return paint();
      }
      if (!go) return;
      dlg.close(); goAct(go.dataset.go, go.dataset.k);
    };
  });
}

/** The kinds a place can be given here. Storage away from home is a safe house; a cupboard or a store room is part of the home. */
const PLACE_TILES = [['home', 'At home'], ['bag', 'Grab bag'], ['gethome', 'Get-home bag'], ['vehicle', 'Vehicle'], ['safehouse', 'Safe house']];
const tileKind = loc => { const k = kindOf(loc); return PLACE_TILES.some(t => t[0] === k) ? k : 'home'; };
/** Your places: what each location is, and a way to add one. What a place is decides what it is measured against. */
function openPlaces() {
  openDlg(() => {
    let open = '', kind = '', busy = false;
    const tiles = (cur, attr) => `<div class="ktiles" role="group" aria-label="What it is">${PLACE_TILES.map(([k, label]) => `<button class="ktile" type="button" ${attr}="${k}" aria-pressed="${cur === k}">${svg(ICON[k])}<span>${label}</span></button>`).join('')}</div>`;
    const paint = keep => {
      const s = S.settings, th = thingsNow(), all = live(), name = keep !== undefined ? keep : '';
      dlg.innerHTML = `<div class="dlg plc"><div class="dlg-head"><h2>Places</h2><button class="btn small" type="button" data-x="close">Close</button></div>
        <p class="note">Tap a place to say what it is. Each bag, vehicle and safe house gets its own level.</p>
        <ul class="places">${s.locations.map((l, i) => { const k = tileKind(l), T = th.find(x => x.id === 'loc:' + l), n = all.filter(it => it.location === l).length;
          return `<li class="place${open === l ? ' open' : ''}"><button class="pl-row" type="button" data-loc="${i}" aria-expanded="${open === l}" aria-label="${esc(l)}: ${esc(KIND_NAME[k])}, ${plural(n, 'item')}${T ? `, level ${T.level}` : ''}. Change what it is.">
              <span class="th-ico">${svg(ICON[k])}</span><span class="pl-name"><b>${esc(l)}</b><small class="mono">${esc(PLACE_TILES.find(t => t[0] === k)[1])}</small></span>
              <span class="pl-n"><b>${n}</b><small class="mono">${n === 1 ? 'item' : 'items'}</small></span>${T ? `<span class="pl-lv"><b>${T.level}</b><small class="mono">level</small></span>` : '<span class="pl-lv"></span>'}</button>
            ${open === l ? `<div class="pl-edit">${tiles(k, 'data-kind')}${T ? `<button class="btn small" type="button" data-thing="${esc(T.id)}">Open its level</button>` : ''}</div>` : ''}</li>`; }).join('')}</ul>
        <div class="pl-add"><span class="mono">Add a place</span>${tiles(kind, 'data-new')}
          <div class="jadd"><input id="pl-name" maxlength="40" placeholder="Its name, for example Bag 3" aria-label="Name of the new place" value="${esc(name)}"><button class="btn primary" type="button" data-x="add">Add</button></div></div>
        <p class="note">Rename or remove a place in Settings, in Locations and categories.</p></div>`;
    };
    paint();
    dlg.onclick = async e => {
      const row = e.target.closest('[data-loc]'), kd = e.target.closest('[data-kind]'), nw = e.target.closest('[data-new]'), th = e.target.closest('[data-thing]'), s = S.settings;
      const typed = () => ($('#pl-name', dlg) || { value: '' }).value;
      if (e.target.closest('[data-x="close"]')) return dlg.close();
      if (th) { dlg.close(); return openThing(th.dataset.thing); }
      if (busy) return;
      if (row) { const l = s.locations[Number(row.dataset.loc)]; open = open === l ? '' : l; return paint(typed()); }
      if (kd && open) { busy = true; await guard(() => setKind(open, kd.dataset.kind)); busy = false; refresh(); return paint(typed()); }
      if (nw) { kind = kind === nw.dataset.new ? '' : nw.dataset.new; return paint(typed()); }
      if (e.target.closest('[data-x="add"]')) {
        const name = typed().trim().replace(/\s+/g, ' ').slice(0, 40);
        if (!name) { toast('Type its name first.'); return; }
        if (s.locations.some(l => l.toLowerCase() === name.toLowerCase())) { toast('You already have a place with that name.'); return; }
        if (!kind) { toast('Tap what it is first.'); return; }
        busy = true; s.locations = s.locations.concat(name);
        const ok = await guard(() => setKind(name, kind)); busy = false;
        if (!ok) return;
        open = ''; kind = ''; refresh(); paint(''); toast(`${name} added.`);
      }
    };
  });
}

/** The supplies kept in the grab bags: what is used up by being used. Gear in a bag is not in this list. */
const bagStock = () => { const on = { ...S.settings, bagReserve: true }; return live().filter(i => (C.num(i.qty) || 0) > 0 && C.reserved(i, on)); };

/**
 * What the grab bags are for. Their water, food, fuel and power can be kept back as a reserve for leaving, or counted at home as
 * well. The household chooses with its own figures in front of it: the days at home either way, and the rank either way.
 */
function openReserve() {
  openDlg(() => {
    const under = (on, fn) => { const keep = S.settings; S.settings = { ...keep, bagReserve: on }; try { return fn(); } finally { S.settings = keep; } };
    const read = on => under(on, () => ({ days: stopDays(), rank: LVL.rankOf(LVL.assess(levelChecks()).passed) }));
    const A = read(false), B = read(true), now = S.settings.bagReserve, drop = B.rank.n < A.rank.n;
    const cell = (d, on) => `<span class="rs-n${on ? ' on' : ''}"><b>${readDays(d)}</b><small>${d === null ? 'not logged' : 'days'}</small></span>`;
    dlg.innerHTML = `<div class="dlg res"><div class="dlg-head"><h2>What the grab bags are for</h2><button class="btn small" type="button" data-x="close">Close</button></div>
      <p class="note">Your grab bags hold water, food or power. The same litre cannot be drunk at home and carried out of the door, so say which it is for.</p>
      <div class="rs-grid" role="table" aria-label="Days at home, counted either way">
        <div class="rs-row rs-head mono" role="row"><span role="columnheader"></span><span role="columnheader">Counted at home</span><span role="columnheader">Kept as a reserve</span></div>
        ${A.days.map((r, i) => `<div class="rs-row" role="row" aria-label="${r.label}: ${readDays(r.days)} days counted at home, ${readDays(B.days[i].days)} days kept as a reserve"><span class="mono" role="rowheader">${areaIcon(r.id)}${r.label}</span>${cell(r.days, now === false)}${cell(B.days[i].days, now === true)}</div>`).join('')}
        <div class="rs-row rs-rank" role="row" aria-label="Rank: ${esc(A.rank.name)} counted at home, ${esc(B.rank.name)} kept as a reserve"><span class="mono" role="rowheader">Rank</span><span class="rs-n${now === false ? ' on' : ''}"><b>${esc(A.rank.name)}</b></span><span class="rs-n${now === true ? ' on' : ''}${drop ? ' drop' : ''}"><b>${esc(B.rank.name)}</b></span></div></div>
      <p class="note">${drop ? `Kept as a reserve, your rank is ${esc(B.rank.name)} until the home holds this itself. The missions say what to add. ` : ''}Gear in a bag counts at home either way: a torch, a filter or a stove is not used up by being used. You can change this later under Rations and rules.</p>
      <div class="dlg-foot"><button class="btn grow" type="button" data-x="home" aria-pressed="${now === false}">Count at home</button><button class="btn primary grow" type="button" data-x="keep" aria-pressed="${now === true}">Keep as a reserve</button></div></div>`;
    dlg.onclick = async e => {
      const x = (e.target.closest('[data-x]') || { dataset: {} }).dataset.x;
      if (x === 'close') return void dlg.close();
      if (x !== 'keep' && x !== 'home') return;
      S.settings.bagReserve = x === 'keep';
      if (!(await guard(saveSettings))) return;
      dlg.close(); refresh();
      toast(x === 'keep' ? (drop ? `Kept as a reserve. Your rank is now ${B.rank.name}.` : 'Kept as a reserve.') : 'Counted at home.');
    };
  });
}

function openLevels() {
  openDlg(() => {
    const R = rankNow(), v = R.v, allC = levelChecks();
    dlg.innerHTML = `<div class="dlg"><div class="dlg-head"><h2>Rank ${R.cur.tag} · ${esc(R.cur.name)}</h2><button class="btn small" type="button" data-x="close">Close</button></div>
      ${R.nxt ? `<div class="rankbar"><span class="mono"><b>${R.pct}%</b> to ${esc(R.nxt.name)}</span><span class="bar"><i style="width:${R.pct}%"></i></span></div>` : ''}
      <p class="note">A rank is something your household can get through, checked from what you have told the app and logged. Ranks are earned in order, but a later rank's steps can be done now: they count when you get there. The 3-day ranks are measured at the Bare minimum, the longer ones at Normal. ${esc(LVL.rankOf(LVL.ESSENTIAL).name)} is the line: reach it and the essentials are covered. The ranks above it are Mastery, for going further than anyone needs.</p>
      <ol class="ladder">${LVL.LEVELS.slice().reverse().map(L => { const st = L.n <= v.passed ? 'done' : v.next && L.n === v.next.n ? 'now' : 'later', rk = LVL.rankOf(L.n);
        return `${L.n === LVL.ESSENTIAL ? `<li class="lv-line" role="separator" aria-label="The line. Above it is Mastery: further than anyone needs. At ${esc(rk.name)} and below are the essentials."><span class="mono">▲ Mastery · further than anyone needs</span><span class="mono">▼ Essentials · good enough to pull through</span></li>` : ''}<li class="lv-${st}"><span class="lv-n">${rk.tag}</span><div><b>${esc(rk.name)}${L.n === LVL.ESSENTIAL ? ' <small class="mono lv-ess">essentials covered</small>' : ''}</b><span class="note"><b>${esc(L.name)}.</b> ${esc(L.can)}</span>
          ${(() => { const cs = st === 'done' ? null : (allC[L.n] || []).filter(c => !c.opt); return cs && cs.length ? `<span class="mono lv-count">${cs.filter(c => c.ok).length} of ${cs.length} done · ${esc([...new Set(cs.map(c => thingName(c.t)))].join(', '))}</span>
            <ul class="checks">${cs.map(c => `<li class="${c.ok ? 'ok' : 'no'}"><b>${c.ok ? '✓' : '○'}</b><span>${esc(c.label)}${c.ok ? '' : `<small>${esc(c.step)}</small>`}</span>${c.ok || !c.act ? '' : `<button class="btn small" type="button" data-go="${esc(c.act)}" data-k="${L.n}:${esc(c.id)}">Do it</button>`}</li>`).join('')}</ul>` : ''; })()}
          ${st === 'now' && !v.checks ? '<span class="note">Not checked by the app yet.</span>' : ''}</div></li>`; }).join('')}</ol></div>`;
    setTimeout(() => { const now = dlg.querySelector('.lv-now'); if (now && now.scrollIntoView) now.scrollIntoView({ block: 'center' }); }, 60);      // the ladder is read from the bottom up: open on the rank being worked toward
    dlg.onclick = e => {
      const go = e.target.closest('[data-go]');
      if (e.target.closest('[data-x="close"]')) return dlg.close();
      if (!go) return;
      dlg.close(); goAct(go.dataset.go, go.dataset.k);
    };
  });
}

/**
 * Opens the first run. With no screen named it resumes: it starts at the first screen that still has something to ask,
 * and Next goes to the next such screen, so nothing already known is asked again. With a screen named it opens there;
 * once the run is finished that is a single change, and its button closes.
 */
function openJourney(at, opts) {
  const s = S.settings, chap = opts && opts.chapter && JN.CHAPTERS[opts.chapter] ? JN.CHAPTERS[opts.chapter] : null;       // a level's chapter, or the first run
  const mkey = (opts && opts.mission) || '';             // the mission this was opened from, if any
  const lateAt = !(opts && opts.chapter) && !!at && JN.ROUTE.some(x => x.id === at && x.later);      // a screen asked after the first run
  const solo = !!(opts && opts.solo) || lateAt;       // one screen on its own, from a page: no step count, no way on, and Done
  const otherQ = new Set();                              // questions whose own-words box has been opened
  let idFor = '';                                        // the piece of gear whose label is being photographed
  // Edits to a piece of gear are saved one after another, each from the piece as the last one left it. A save is not instant, and two
  // fields left in quick succession would otherwise both start from the same older copy, the second undoing the first.
  let edits = Promise.resolve();
  const editGear = (id, patch) => { edits = edits.then(async () => { const cur = live().find(x => x.id === id); if (cur) await guard(() => commit({ ...cur, ...patch }, 'EDIT', 0)); }); return edits; };
  let kitLoc = homeLoc();                                // the place the gear sweep is looking at: what is tapped is logged there
  /**
   * A photo of a piece of gear's label: kept as its picture, and with an API key read for its brand and model.
   * Only what is printed is taken, and what was typed by hand is never overwritten with nothing.
   */
  const idPhoto = async (it, file) => {
    let blob;
    try { blob = await shrink(file, 1568); } catch (e) { toast('That photo could not be opened.'); return; }
    const patch = { thumb: await thumbOf(blob) };
    if (S.apiKey && navigator.onLine) {
      busy = true; toast('Reading the label…');
      try {
        const out = (await viaBrain('label', { images: 1, chars: 4000, sends: 'This photo of the piece.' },
          () => readLabel({ apiKey: S.apiKey, model: s.apiModel, blobs: [blob], area: it.area, categories: s.foodCategories, region: { order: packOrder() }, types: READ_TYPES, areas: ACTIVE }))) || null;
        if (out && out.brand) patch.brand = out.brand;
        if (out && out.model) patch.model = out.model;
        if (out && it.area === 'water' && it.type === 'treatment' && C.num(it.cap) === null && out.litresPerUnit !== null) patch.cap = out.litresPerUnit;
        toast(!out ? 'Photo kept. The label was not read.' : out.brand || out.model ? `Read: ${[out.brand, out.model].filter(Boolean).join(' ')}. Check it against the label.` : 'No brand or model could be read. Type them in.');
      } catch (e) { toast(e && e.userMessage ? e.userMessage : 'The label could not be read. Type the brand and model.'); }
      busy = false;
    } else toast(S.apiKey ? 'Photo kept. You are offline, so type the brand and model.' : 'Photo kept. Type the brand and model, or add an API key in Settings to have labels read.');
    await guard(() => commit({ ...it, ...patch }, 'EDIT', 0));
    touched = true; paint(true);
  };
  const sit = s.situation = Object.assign({ answers: {}, notes: {}, kinds: {}, other: {} }, s.situation || {});
  const fresh = !chap && journeyCtx().fresh;
  const jr = () => (s.journey = Object.assign({}, s.journey, { seen: Object.assign({}, (s.journey || {}).seen) }));
  const qOf = q => SIT.SECTIONS.flatMap(x => x.qs).find(x => x.id === q);
  const route = () => (chap ? JN.chapterRoute(chap.n, { pets: (C.num(s.dogs) || 0) + (C.num(s.cats) || 0) > 0 }) : JN.route({ ...journeyCtx(), fresh, all: lateAt }));
  const allKnown = () => route().filter(x => x.kind !== 'result').every(x => screenKnown(x, journeyCtx()));
  const run = () => S.scenarios.map(scn => C.evaluate(scn, live(), s, today(), typeLabel));
  let id = chap ? (at && route().some(x => x.id === at) ? at : (route().find(x => x.kind !== 'result' && !screenKnown(x, journeyCtx())) || { id: 'done' }).id)
    : at && JN.ROUTE.some(x => x.id === at) ? at : fresh ? 'start' : journeyState().next;
  let dirty = false, base = null, touched = false, pend = {}, other = '', busy = false;
  const single = !!at && at !== 'done' && (chap ? allKnown() : journeyState().finished);       // one change to a finished run or chapter
  let ret = false;                                                        // came here from the summary: go back to it
  if (!chap && !s.journey) { jr().started = nowISO(); dirty = true; }
  const save = async () => { if (dirty) { dirty = false; await guard(saveSettings); } };
  /** Cooking asked on its own: a stove with a flame is listed and nobody has said where it is used, so that question comes next. */
  const flameNext = () => { const c = journeyCtx(), f = JN.ROUTE.find(x => x.id === 'flame'); return !!c.flame && !JN.answered(f, c.answers); };
  const pets = () => (C.num(s.dogs) || 0) + (C.num(s.cats) || 0);

  // What this screen's answers did, need by need, against how things stood when the screen opened.
  const state = n => (!n.logged ? `${n.name}: nothing logged yet` : n.days === Infinity ? `${n.name} does not run out` : `${n.name} lasts ${plural(fmtDays(n.days), 'day')}`);
  const short = n => (!n.logged ? 'nothing logged' : n.days === Infinity ? 'did not run out' : plural(fmtDays(n.days), 'day'));
  const effect = fact => {
    if (chap || !base || !touched) return '';             // a chapter's answers are about the household, not about days of supply
    const now = run(), lines = [];
    S.scenarios.forEach((scn, k) => {
      const was = new Map(base[k].needs.map(n => [n.id, n])), is = new Map(now[k].needs.map(n => [n.id, n]));
      for (const [nid, n] of is) {
        const o = was.get(nid), need = `You need ${plural(n.target, 'day')}.`;
        if (!o) lines.push([scn.name, state(n), `Not counted before. ${need}`]);
        else if (state(o) !== state(n)) lines.push([scn.name, state(n), `Was ${short(o)}. ${need}`]);
      }
      for (const [nid, o] of was) if (!is.has(nid)) lines.push([scn.name, `No stored ${o.name.toLowerCase()} needed`, `Was ${short(o)}.`]);
    });
    if (!lines.length && !fact) return '';
    return `<div class="jeffect"><b>What this changed</b>${lines.length
      ? `<ul>${lines.slice(0, 4).map(l => `<li><span>${esc(l[0])}</span><b>${esc(l[1])}</b><small>${esc(l[2])}</small></li>`).join('')}</ul>${lines.length > 4 ? `<p class="note">And ${lines.length - 4} more in your other scenarios.</p>` : ''}`
      : '<p class="note">Your days stay the same. The app had already assumed this, or nothing you have logged depends on it yet.</p>'}</div>`;
  };

  // ----- the parts of a screen -----
  const factPart = (p, k, lean) => {      // lean: two questions share the screen, so each keeps to its answers
    const q = qOf(p.q), cur = [].concat(sit.answers[q.id] ?? []);
    return `<section class="jq">${k ? `<h3>${esc(p.title)}</h3>` : `<h2>${esc(p.title)}</h2>`}
      ${p.why ? `<p class="jwhy">${esc(p.why)}</p>` : ''}${p.pick ? `<p class="note">${esc(p.pick)}</p>` : ''}
      <div class="jopts${q.multi ? ' multi' : ''}">${q.opts.filter(o => p.labels[o[0]]).map(o => { const on = cur.includes(o[0]); return `<button class="jopt" type="button" data-q="${q.id}" data-v="${o[0]}" aria-pressed="${on}"><i></i><span>${esc(p.labels[o[0]])}</span></button>
        ${on && p.means[o[0]] ? `<p class="jmeans">${esc(p.means[o[0]])}</p>` : ''}`; }).join('')}</div>
      ${sit.other[q.id] || otherQ.has(q.id) ? `<input class="jownq" type="text" data-ownq="${q.id}" maxlength="200" placeholder="Type your own answer" aria-label="Your own answer" value="${esc(sit.other[q.id] || '')}">`
        : lean ? '' : `<button class="link jown" type="button" data-own="${q.id}">None of these? Answer in your own words</button>`}
      ${p.how ? `<p class="note">${esc(p.how)}</p>` : ''}</section>`;
  };
  /** The drinking water presets, and what the water screen is about to add: its counters, and one row of any size. */
  let custL = '';
  const waterTpl = () => TEMPLATES.water.filter(t => t.set.type === 'drinking');
  const waterAdds = () => { const cl = C.num(custL); return waterTpl().map((t, i) => ({ area: 'water', type: 'drinking', qty: pend[i] || 0, cap: t.set.cap })).concat(cl > 0 ? [{ area: 'water', type: 'drinking', qty: pend.c || 0, cap: cl }] : []).filter(x => x.qty > 0); };
  /** Drinking water at home: { logged (litres already logged), addL (litres the counters would add), total }. */
  const stockNow = () => { const logged = C.totals(live().filter(it => it.area === 'water' && C.atHome(it, s))).water, addL = waterAdds().reduce((x, y) => x + y.qty * y.cap, 0); return { logged, addL, total: logged + addL }; };
  const stepRow = (key, label, n, note) => `<div class="jrow"><span>${esc(label)}${note ? `<small>${esc(note)}</small>` : ''}</span>
      <div class="jstepper"><button class="btn" type="button" data-step="${key}" data-d="-1" aria-label="One fewer: ${esc(label)}">−</button><b>${n}</b><button class="btn" type="button" data-step="${key}" data-d="1" aria-label="One more: ${esc(label)}">+</button></div></div>`;
  // A piece of gear in the sweep: what it is, its brand and model, where it is kept, whether it has been tried, and a photo of its label.
  const kitRow = it => `<div class="jgear kit" data-id="${esc(it.id)}"><span class="jkit-h">${it.thumb ? `<img class="thumb sm" alt="" src="${esc(it.thumb)}">` : `<span class="thumb sm a-kit">${gearIcon(it)}</span>`}<b>${esc(it.name)}</b>
        <button class="btn small" type="button" data-x="idphoto" aria-label="Photo of its label: ${esc(it.name)}">${svg(CAMERA)}<span>Label</span></button></span>
      <div class="grid2 tight"><input class="jbrand" type="text" value="${esc(it.brand || '')}" placeholder="Brand" aria-label="Brand" maxlength="60"><input class="jmodel" type="text" value="${esc(it.model || '')}" placeholder="Model" aria-label="Model" maxlength="60"></div>
      ${it.area === 'water' && it.type === 'treatment' ? `<label class="f jcapf">Litres it makes safe, from its label<input class="jcap" type="number" inputmode="decimal" min="0" step="any" value="${esc(val(it.cap))}"></label>` : ''}
      <div class="jfxs">${it.area === 'kit' ? `<label class="f jfxf">How many<input class="jqty" type="number" inputmode="numeric" min="0" step="1" value="${esc(val(it.qty))}"></label>` : ''}${FX.fieldsOf(it).main.map(k => factInput(it, k)).join('')}</div>
      <div class="jkit-row"><select class="jloc" aria-label="Where it is kept">${s.locations.map(l => opt(l, l, it.location)).join('')}</select>
        <button class="chip" type="button" data-x="tried" aria-pressed="${it.tested === true}">Tried</button>
        <button class="btn small" type="button" data-x="remove">Remove</button></div></div>`;
  const gearRow = (it, yes) => `<div class="jgear" data-id="${esc(it.id)}"><input class="jname" type="text" value="${esc(it.name)}" aria-label="Name" maxlength="60">
      <div class="seg"><button type="button" data-used="1" aria-pressed="${it.tested === true}">${yes}</button><button type="button" data-used="0" aria-pressed="${it.tested === false}">Not yet</button></div>
      <button class="btn small" type="button" data-x="remove">Remove</button></div>`;
  const byAge = (x, y) => String(x.createdAt || '').localeCompare(String(y.createdAt || ''));
  const otherBox = (what, hint) => `<div class="jother"><input id="j-other" type="text" placeholder="${esc(hint)}" maxlength="60" value="${esc(other)}" aria-label="${esc(hint)}"><button class="btn small" type="button" data-add="${what}" data-kind="other">Add</button></div>`;

  const screens = {
    start: st => `<section class="jq"><h2>${esc(st.title)}</h2><p class="jwhy">${esc(st.why)}</p>
      <div class="jopts"><button class="jopt" type="button" data-x="next"><i></i><span>Start fresh<small>This is a new household.</small></span></button>
      <button class="jopt" type="button" data-x="join"><i></i><span>Join a household<small>Someone you live with already uses Prep and gave you a code.</small></span></button></div></section>`,

    who: st => { const k = s.kids || {}, d = C.peopleOf(s).water * (C.num(s.drinkL) ?? 3) + pets() * (C.num(s.petWaterEach) || 0);
      return `<section class="jq"><h2>${esc(st.title)}</h2><p class="jwhy">${esc(st.why)}</p>
        <div class="jrows">${stepRow('adults', 'Adults', C.num(s.adults) || 0, 'and children aged 10 or over')}${C.KIDS.map(([kid, label]) => stepRow('kid:' + kid, label, C.num(k[kid]) || 0)).join('')}
        ${stepRow('dogs', 'Dogs', C.num(s.dogs) || 0)}${stepRow('cats', 'Cats', C.num(s.cats) || 0)}</div>
        <p class="jmeans">Your household drinks about ${n1(d)} L of water a day${pets() ? ', pets included' : ''}. Every figure in the app starts from this.</p></section>`; },

    fact: st => {
      // Where a flame may be used depends on what burns: gas beside a wide-open window is counted with a warning, wood and charcoal never indoors.
      const stv = st.id === 'flame' ? live().filter(it => it.area === 'fuel' && it.type === 'stove') : [];
      const bl = st.id === 'c40-bags' ? bagLocs() : [];
      const sx = st.id === 'flame' ? { ...st, means: JN.flameMeans(!stv.length || stv.some(x => C.COUNTED_STOVES.includes(x.kind)), stv.some(x => !C.COUNTED_STOVES.includes(x.kind))) }
        : st.id === 'c40-bags' ? { ...st, how: bl.length ? `Your bags are ${bl.join(' and ')}. Each is measured on its own, so log what is in each one there. Add a bag under Places, on State.` : 'No place is set as a bag yet. Add one under Places, on State.' } : st;
      return (st.art && (!st.artWhen || st.artWhen(sit.answers)) ? `<div class="jartbox">${JN.ART[st.art]}</div>` : '') + (st.head ? `<section class="jq jhead"><h2>${esc(st.head)}</h2></section>` : '') + JN.parts(sx, answersPlus(sit)).map((p, k) => factPart(p, st.head ? k + 1 : k, !!st.head)).join('') + effect(!st.head);
    },

    stock: st => {
      // Opened from a mission past the 3-day ranks, the screen works to that mission's target: a week, at the rank's own yardstick.
      const mc = mkey ? checkOf(mkey) : null, goal = mc && mc.goal ? mc.goal : null, target = goal ? goal.days : 3, ys = goal ? yardSettings('basic') : s;
      const tpl = TEMPLATES.water.filter(t => t.set.type === 'drinking'), scn = goal ? { id: 'mission', place: 'home', grid: false, tap: false, shops: false, days: target } : { id: 'first-run', place: 'home', grid: true, tap: false, shops: true, days: 3 };
      const water = live().filter(it => it.area === 'water' && C.atHome(it, s)), plan = list => WT.plan(scn, list, ys, { ...sit.answers, containersL: 0, tubL: 0, source: [] }, { pets: pets(), target });
      const adding = waterAdds(), addL = adding.reduce((x, y) => x + y.qty * y.cap, 0), rd = C.num(s.reserveDays) ?? 1;
      const p = plan(water.concat(adding)), have = p.stock.sealed + p.stock.filled;
      const hold = Math.max(0, C.num(s.reserveDays) ?? 1) * C.peopleOf(s).water * (C.num(ys.drinkL) ?? 3), gap0 = goal ? Math.max(0, goal.gapL - addL) : Math.max(0, 3 * p.D + hold - have);
      // The days and the litres a day are the ones Home shows, so the sheet, the mission and Home read the same number.
      const hw = homeWater(adding), hwOn = !!hw && !(hw.days > (Number.isFinite(p.drinkDays) ? p.drinkDays : Infinity) + 0.05), dayL = hwOn ? hw.D : p.D;
      const days = hwOn ? hw.days : Number.isFinite(p.drinkDays) ? p.drinkDays : 0, span = target === 7 ? 'a week' : target === 14 ? 'two weeks' : `${target} days`, big = !!goal && gap0 >= 20, lim = storeLimit();
      const gap = goal || !hwOn ? gap0 : Math.max(gap0, hw.gapTo(3)), over = goal && have + gap > lim + 0.05;
      const pick = [Math.ceil((have + gap) / 10) * 10, Math.ceil((have + gap) / 10) * 10 * 2].filter((v, i, arr) => v > lim && arr.indexOf(v) === i);
      const limitAsk = over ? `<div class="jlimit"><p class="jmeans warn">${esc(span.charAt(0).toUpperCase() + span.slice(1))} takes <b>${n0(have + gap)} L</b> in all. Your home is set to hold <b>${n0(lim)} L</b>${C.num(s.storeL) === null ? ', a figure the app assumed' : ''}. How much can it really hold?</p>
          <div class="chipwrap" role="group" aria-label="How much your home can hold">${pick.map(v => `<button class="chip" type="button" data-store="${v}">${n0(v)} L</button>`).join('')}<button class="chip" type="button" data-store="${Math.round(lim)}" aria-pressed="${C.num(s.storeL) !== null}">${n0(lim)} L is all</button></div></div>` : '';
      // What is logged stays: the counters only add. The summary says what is logged, what the reserve holds back, and the days left.
      const was = have - addL, sum = `${n1(have)} L ${addL ? 'with what you add' : 'logged'}${rd > 0 ? ` · minus ${plural(rd, 'day')} reserve` : ''} = ${fmtDays(days)} ${fmtDays(days) === '1' ? 'day' : 'days'}${dayL > 0 && days < (have - Math.min(hold, p.stock.sealed)) / dayL - 0.15 ? ' to drink · the rest goes to washing' : ''}`;      // past the days the plan asks for, spare drinking water washes (js/water.js)
      return `<section class="jq"><h2>${esc(goal ? `Water for ${span}` : 'Drinking water')}</h2>
        <div class="wsum" role="status" aria-label="Already logged: ${n1(was)} litres.${addL ? ` Adding ${n1(addL)} litres: ${n1(have)} litres in all.` : ''} ${esc(sum)}."><span class="mono">Already logged</span><b>${n1(was)} L</b>${addL ? `<em>+ ${n1(addL)} L = ${n1(have)} L</em>` : ''}<small>${esc(sum)}</small></div>
        ${limitAsk}
        <h3 class="mono wadd-h">Add more water</h3>
        <div class="jrows">${tpl.map((t, i) => stepRow('add:' + i, t.set.name, pend[i] || 0)).join('')}
          <div class="jrow jcust"><label><span>Another size</span><span class="jc-l"><input id="j-cl" type="number" inputmode="decimal" min="0" step="any" placeholder="0" value="${esc(custL)}" aria-label="Litres in one container of another size"><i>L each</i></span></label>
            <div class="jstepper"><button class="btn" type="button" data-step="add:c" data-d="-1" aria-label="One fewer of the other size">−</button><b>${pend.c || 0}</b><button class="btn" type="button" data-step="add:c" data-d="1" aria-label="One more of the other size">+</button></div></div></div>
        <p class="jmeans ${gap > 0 ? 'warn' : 'good'}">${gap > 0 ? `For ${span} you need <b>${n1(gap)} L more</b>: about ${big ? `${Math.ceil(gap / 10)} containers of 10 L` : `${Math.ceil(gap / 1.5)} bottles of 1.5 L`}.${goal ? ` That weighs ${n0(gap)} kg.` : ''}` : `That covers ${span}.`} ${hwOn && dayL > p.D + 0.05 ? `Your household drinks about ${n1(p.D)} L on a normal day, and about ${n1(dayL)} L with the power off: with no fan or air-con, people drink more.` : `Your household drinks about ${n1(dayL)} L a day.`}</p>
        ${gap > 0 && !goal && !solo ? '<p class="note">Log what you have today. What is missing becomes a job in To do, and nothing else waits for it.</p>' : ''}
        <label class="f">The most drinking water your home can hold, in litres<input id="j-store" type="number" inputmode="decimal" min="0" step="1" value="${esc(storeLimit())}"></label>
        <p class="note">The app never asks you to store more than this. Past it, it looks for other ways: containers to fill, a way to make water safe, a safe house.</p>
        <button class="btn small" type="button" data-x="photo">Add with a photo instead</button></section>`; },

    // What the household needs to stay well. Each answer changes a number, shown as it is given: how long the daily medicine lasts,
    // and how long the toilet lasts with no tap. Every part can be left as it is.
    needs: st => {
      const h = HS(), hd = healthDays(), t = hd.t, m = hd.m, n = hd.n, slots = toiletSlots(), needs = healthNeeds(), sp = spareState(), groups = medGroupsNow(), g = m.first;
      const per = t.day.bags >= 10 ? n0(t.day.bags) : n1(t.day.bags), own = (id, k) => C.num((h[k] || {})[id]), cards = cardsAll().length;
      const medSec = !m.applies ? '' : `<section class="jq"><h3>Medicine taken every day</h3>
        ${groups.length ? `<div class="jsum">${groups.map(x => `<button type="button" data-x="med" data-id="${esc(x.parts[0].id)}" aria-label="${esc(x.name)}: change"><span class="k">${esc(x.name)}</span><span class="v">${n1(x.perDay)} a day · ${n0(x.doses)} doses${x.open ? '' : x.overdue ? ' · restock is due' : ` · restock in ${plural(x.until, 'day')}`}</span><i aria-hidden="true">›</i></button>`).join('')}</div>` : ''}
        <div class="actions start"><button class="btn small" type="button" data-x="addmed">Add a medicine</button></div>
        <p class="jmeans ${m.unlogged || m.days < H.FLOOR ? 'warn' : 'good'}">${m.unlogged ? 'Add each one with its doses a day and what you hold. No real name is needed: “Medicine A” will do.'
          : `Your medicine lasts <b>${fmtDays(m.days)} ${fmtDays(m.days) === '1' ? 'day' : 'days'}</b> at its lowest point. ${esc(g.name)} holds ${fmtDays(g.days)} days today${g.open ? '. Say when you next restock, and the app can find the day you hold least.' : `, less the ${g.until} until you restock.`}`}</p>
        ${groups.length ? `<label class="c"><input type="checkbox" data-hset="medCap"${h.medCap ? ' checked' : ''}><span>This is all my prescriber allows me to keep</span></label>` : ''}</section>`;
      const needSec = `<section class="jq"><h3>Does anyone need one of these?</h3><p class="note">Tick all that apply. The app then asks you to keep a spare.</p>
        <div class="jopts multi">${HEALTH_NEEDS.map(([id, label, means, set]) => { const on = needs.includes(id);
          return `<button class="jopt" type="button" data-hneed="${id}" aria-pressed="${on}"><i></i><span>${esc(label)}</span></button>${on ? `<p class="jmeans ${sp[id] ? 'good' : ''}">${sp[id] ? (set ? 'Logged, and in date.' : 'A spare pair is kept.') : esc(means)}</p>${set && !sp[id] ? `<div class="actions start"><button class="btn small jmore" type="button" data-x="addneed" data-v="${id}">Log it</button></div>` : ''}${
            id === 'glasses' ? `<label class="c"><input type="checkbox" data-hset="spareGlasses"${h.spareGlasses ? ' checked' : ''}><span>I keep a spare pair</span></label>`
            : id === 'nappies' ? `<div class="jrows">${stepRow('nappy', 'Nappies a day', C.num(h.nappyDay) || 0, 'for every child in nappies')}</div>` : ''}` : ''}`; }).join('')}</div></section>`;
      const dg = h.dengue === 'yes' || h.dengue === 'no' ? h.dengue : '';
      const dengueSec = `<section class="jq"><h3>Does dengue occur where you live?</h3><p class="jwhy">It changes two things: the warning on fever medicine, and whether the app asks for mosquito repellent.</p>
        <div class="jopts">${[['yes', 'Yes'], ['no', 'No'], ['', 'Not sure']].map(([v, label]) => `<button class="jopt" type="button" data-hdengue="${v}" aria-pressed="${dg === v}"><i></i><span>${label}</span></button>`).join('')}</div>
        ${dg === 'no' ? '' : `<p class="jmeans warn">For a fever: paracetamol. Not aspirin, not ibuprofen. The danger comes in the two days after the fever goes: belly pain, vomiting, bleeding. Any of them: hospital, at once.${dg ? '' : ' The app shows this until you say dengue does not occur where you live.'}</p>`}</section>`;
      const useSec = `<section class="jq"><h3>How long does one last your household?</h3><p class="jwhy">Soap and rubbish bags are counted in days by your own use. The app assumes nothing: until you say, they are only “held”.</p>
        <div class="jrows">${stepRow('soaplast', 'One bar or bottle of soap', C.num(h.soapLast) || 0, C.num(h.soapLast) ? 'days' : 'days · not said')}${stepRow('rublast', 'One rubbish bag', C.num(h.rubbishLast) || 0, C.num(h.rubbishLast) ? 'days' : 'days · not said')}${
          needs.includes('period') ? stepRow('pads', 'Pads or tampons in a month', C.num(h.padsMonth) || H.START.pads, C.num(h.padsMonth) ? '' : 'estimate') : ''}</div></section>`;
      const toiletSec = `<section class="jq"><h3>On a normal day, how many times does each of you pee and poo?</h3>
        <p class="jwhy">With no tap, each poo takes a bag. Pee goes in its own lidded bucket, unless you say otherwise below. Your own count takes the place of the app’s estimate.</p>
        <div class="jrows">${slots.map(p => { const pe = own(p.id, 'pee'), po = own(p.id, 'poo'), mine = pe !== null && po !== null;
          return stepRow('pee:' + p.id, `${p.name}: pees`, mine ? pe : H.START.pee, mine ? '' : 'estimate') + stepRow('poo:' + p.id, `${p.name}: poos`, mine ? po : Math.round(H.START.poo), mine ? '' : 'estimate'); }).join('')}</div>
        ${t.day.est ? '<div class="actions start"><button class="btn small" type="button" data-x="hok">These are about right</button></div>' : ''}
        <div class="jrows">${peeApart(h) ? '' : stepRow('peebag', 'Pees in one bag', C.num(h.peeBag) || H.START.perBag, C.num(h.peeBag) ? '' : 'estimate')}${stepRow('poobag', 'Poos in one bag', C.num(h.pooBag) || H.START.perBag, C.num(h.pooBag) ? '' : 'estimate')}</div>
        <label class="c"><input type="checkbox" data-hset="twin"${peeApart(h) ? ' checked' : ''}><span>Pee goes in its own lidded bucket, with no bag</span></label>
        <p class="jmeans ${t.bags > 0 || t.flushDays > 0 ? 'good' : 'warn'}">${t.est ? 'About ' : ''}<b>${per} bags a day</b>${t.est ? ', an estimate until you count' : ', by your own count'}.
          ${t.bags > 0 ? ` Your ${n0(t.bags)} bags last <b>${fmtDays(t.bagDays)} ${fmtDays(t.bagDays) === '1' ? 'day' : 'days'}</b>.` : t.open.includes('bags') ? ' You have bags logged with no count. Say how many.' : ' No toilet bags are logged yet.'}
          ${t.plan === 'flush' ? (t.open.includes('flush') ? ' Your plan is to flush with stored water, but the app cannot count it until you try it once with a bucket.' : t.flushDays > 0 ? ` Flushing with stored water comes first, for ${fmtDays(t.flushDays)} days.` : '') : ''}
          ${peeApart(h) && t.buckets < 2 ? ' Keeping pee apart takes a second lidded bucket: log it as gear when you have it.' : ''}</p>
        <div class="actions start"><button class="btn small" type="button" data-x="addbags">Add toilet bags</button></div></section>`;
      const sum = `<div class="jeffect"><b>What this adds up to</b><ul><li><span>No pharmacy, no tap</span><b>${Number.isFinite(n.days) ? `${fmtDays(n.days)} ${fmtDays(n.days) === '1' ? 'day' : 'days'}` : 'Nothing runs out'}</b>
        <small>${Number.isFinite(n.days) ? `Runs out first: ${n.first === 'med' ? 'daily medicine' : t.first === 'nappies' ? 'nappies' : 'the toilet'}.${n.next ? ` ${n.pct}% of the way to ${n.next.name.toLowerCase()}.` : ''}${n.est ? ' An estimate until you count.' : ''}` : 'Your flushing water does not run out, and nobody takes daily medicine.'}</small></li></ul></div>`;
      return `<section class="jq"><h2>${esc(st.title)}</h2><p class="jwhy">${esc(st.why)}</p></section>${medSec}${toiletSec}${useSec}${sum}${needSec}${dengueSec}
        <section class="jq"><h3>A medical card, if you want one</h3><p class="note">Conditions, allergies, medicines and blood type, for a clinic or a rescuer to read. It stays on this phone unless you choose to share it, and no number uses it.</p>
          <div class="actions start"><button class="btn small" type="button" data-x="cards">${cards ? `Medical cards: ${cards}` : 'Add a medical card'}</button></div></section>`;
    },

    gear: st => (st.gear === 'cook' ? screens.cook(st) : screens.light(st)),

    cook: st => {
      const cur = [].concat(sit.answers.cooking || []), stoves = live().filter(it => it.area === 'fuel' && it.type === 'stove').sort(byAge);
      const known = JN.STOVES.map(k => k[0]), others = stoves.filter(x => !known.includes(x.kind));
      return `<div class="jartbox">${JN.ART[st.art]}</div><section class="jq"><h2>${esc(st.title)}</h2><p class="jwhy">${esc(st.why)}</p><p class="note">${esc(st.pick)}</p>
        <h3 class="jgroup">In your kitchen</h3><div class="jopts multi">${Object.entries(st.kitchen).map(([v, label]) => { const on = cur.includes(v);
          return `<button class="jopt" type="button" data-q="cooking" data-v="${v}" aria-pressed="${on}"><i></i><span>${esc(label)}</span></button>${on ? `<p class="jmeans">${esc(st.means[v])}</p>` : ''}`; }).join('')}</div></section>
        ${st.follow.when(sit.answers) ? factPart(st.follow, 1) : ''}
        <section class="jq"><h3 class="jgroup">Stoves you can carry</h3><div class="jopts multi">${JN.STOVES.map(([kind, label, hint]) => { const mine = stoves.filter(x => x.kind === kind);
          return `<button class="jopt" type="button" data-add="stove" data-kind="${kind}" aria-pressed="${mine.length > 0}"><i></i><span>${esc(label)}${hint ? `<small>${esc(hint)}</small>` : ''}</span></button>
            ${mine.map(it => gearRow(it, 'Used it')).join('')}${mine.length ? `<p class="jmeans">${esc(C.COUNTED_STOVES.includes(kind) ? st.counted : st.uncounted)}${mine.some(x => x.tested === false) ? ' ' + esc(st.untried) : ''}</p>
            <button class="btn small jmore" type="button" data-add="stove" data-kind="${kind}" data-more="1">Add another</button>` : ''}`; }).join('')}
          ${others.map(it => gearRow(it, 'Used it')).join('')}${others.length ? `<p class="jmeans">${esc(st.uncounted)}</p>` : ''}</div>
          ${otherBox('stove', 'Something else: type its name')}</section>${effect(false)}`; },

    light: st => {
      const items = live().filter(it => it.area === 'power').sort(byAge), keys = POWER_GEAR.map(g => g.key), others = items.filter(x => !keys.includes(x.kind));
      const phones = C.num(s.phones) ?? Math.round(C.peopleOf(s).adults), wh = C.powerFloor({ ...s, posture: 'bare' });
      return `<section class="jq"><h2>${esc(st.title)}</h2><p class="jwhy">${esc(st.why)}</p>
        <div class="jrows">${stepRow('phones', 'Phones to keep charged', phones, 'the ones you would rely on')}</div>
        <p class="jmeans">Counted as ${n0(wh)} Wh a day at the Bare minimum: half a charge for each phone on low-power mode, and a little for light. For 3 days that is ${n0(wh * 3)} Wh.</p>
        <p class="note">${esc(st.pick)}</p>
        <div class="jopts multi">${POWER_GEAR.map(g => { const mine = items.filter(x => x.kind === g.key);
          return `<button class="jopt" type="button" data-add="power" data-kind="${g.key}" aria-pressed="${mine.length > 0}"><i></i><span>${esc(g.label)}</span></button>
            ${mine.map(it => gearRow(it, 'Charged and tried')).join('')}${mine.length ? `${mine.some(x => x.tested === false) ? `<p class="jmeans">${esc(st.untried)}</p>` : ''}${g.set.type === 'station' && mine.some(x => C.num(x.cap) === null) ? '<p class="jmeans">Its watt-hours are not known yet, so it adds no days. Open it under Supplies and type them in from its label.</p>' : ''}
            <button class="btn small jmore" type="button" data-add="power" data-kind="${g.key}" data-more="1">Add another</button>` : ''}`; }).join('')}
          ${others.length ? '<h3 class="jgroup">Already in your supplies</h3>' : ''}${others.map(it => gearRow(it, 'Charged and tried')).join('')}</div>
          ${otherBox('power', 'Something else: type its name')}</section>${effect(false)}`; },

    // A gear step: pictures to tap, and under them what the household has. A tap adds one; a second tap adds another.
    kit: st => {
      const tiles = (GEAR.CATALOG[st.cap] || []).filter(t => !t.rare), mine = live().filter(it => GEAR.capOf(it) === st.cap).sort(byAge);
      if (!s.locations.includes(kitLoc)) kitLoc = homeLoc();
      return `<section class="jq"><h2>${esc(st.title)}</h2><p class="jwhy">${esc(st.why)}</p>
        <div class="jlocs"><span class="mono">You are looking in</span><div class="chiprow" role="group" aria-label="Where you are looking">${s.locations.map(l => `<button class="chip" type="button" data-kitloc="${esc(l)}" aria-pressed="${l === kitLoc}">${esc(l)}</button>`).join('')}</div></div>
        <div class="jtiles">${tiles.map(t => { const n = mine.filter(it => GEAR.ofTile(it, t)).length;
          return `<button class="jtile" type="button" data-add="kit" data-kind="${t.key}" aria-pressed="${n > 0}" aria-label="${esc(t.label)}${n ? `: ${n} listed` : ''}">${svg(t.icon)}<span>${esc(t.label)}</span>${n ? `<b>${n}</b>` : ''}</button>`; }).join('')}</div>
        ${otherBox('kit', 'Something else: type its name')}
        ${st.cap === 'hygiene' ? '<p class="note">Bags, soap, sanitiser, wipes and paper are used up, so they are supplies. They count toward your toilet days under Health.</p><div class="actions start"><button class="btn small" type="button" data-x="hsupply">Add bags, soap or paper</button></div>' : ''}
        ${mine.length ? `<h3 class="jgroup">You have ${mine.length}</h3><p class="note">Add the brand and model, or take a photo of the label. Exact gear gets exact advice.</p>${mine.map(kitRow).join('')}` : '<p class="note">Tap what you own. Tap again for a second one.</p>'}
        <input id="j-idfile" type="file" accept="image/*" capture="environment" hidden></section>`; },

    result: st => {
      if (chap) {
        // A chapter ends on what it now knows, line by line, and on what its level still needs.
        const ans = p => [].concat(sit.answers[p.q] ?? []).map(v => (p.labels || {})[v] || '').concat(sit.other[p.q] || '').filter(Boolean).join(', ');
        const gearOf = x => { const g = live().filter(it => GEAR.capOf(it) === x.cap); return g.length ? g.map(it => GEAR.title(it)).slice(0, 3).join(', ') + (g.length > 3 ? ` and ${g.length - 3} more` : '') : jr().seen[x.id] ? 'None' : ''; };
        const rows = route().filter(x => x.kind !== 'result').map(x => [x.short || x.title, x.kind === 'kit' ? gearOf(x) : JN.parts(x, answersPlus(sit)).map(ans).filter(Boolean).join(' · '), x.id]);
        // What the rank waits for: the household's own checks line by line, then one line for each place, which has a sheet of its own.
        const checks = (levelChecks()[chap.n] || []).filter(c => !c.opt), open = checks.filter(c => !c.ok), mine = checks.filter(c => !locOfThing(c.t)), spots = [...new Set(checks.filter(c => locOfThing(c.t)).map(c => c.t))];
        return `<section class="jq"><h2>${esc(chap.done)}</h2><p class="jwhy">${esc(chap.doneWhy)}</p>
          <div class="jsum">${rows.map(r => `<button type="button" data-goto="${r[2]}" aria-label="${esc(r[0])}: change"><span class="k">${esc(r[0])}</span><span class="v">${r[1] ? esc(r[1]) : '<span class="note">not answered</span>'}</span><i aria-hidden="true">›</i></button>`).join('')}</div></section>
          ${!checks.length ? (() => { const b = GEAR.board(live(), ''); return `<section class="jq"><p class="note">${plural(b.all, 'piece')} of gear, ${b.exact} known by brand or model. The full list is on the Gear tab.</p></section>`; })() : `<section class="jq"><h3>${esc(chap.title)}: what it takes</h3><p class="note">${!open.length ? 'Every check is met.' : `${checks.length - open.length} of ${checks.length} done. ${open.every(c => locOfThing(c.t) || c.id === 'pets') ? 'The rest is about what is in the bags: the missions take you through it.' : 'Each open line says what is left to do.'}`}</p>
          <ul class="checks">${mine.map(c => `<li class="${c.ok ? 'ok' : 'no'}"><b>${c.ok ? '✓' : '○'}</b><span>${esc(c.label)}${c.ok ? '' : `<small>${esc(c.step)}</small>`}</span></li>`).join('')}${spots.map(t => { const cs = checks.filter(c => c.t === t), n = cs.filter(c => c.ok).length, full = n === cs.length;
            return `<li class="${full ? 'ok' : 'no'}"><b>${full ? '✓' : '○'}</b><span>${esc(thingName(t))}: packed for 3 days${full ? '' : `<small>${n} of ${cs.length} done. Its tile on Home shows what to add.</small>`}</span></li>`; }).join('')}</ul></section>`}`;
      }
      const a = sit.answers, unsure = todoModel().finds.filter(x => x.f.unknown).length;
      const t = C.totals(live()), lab = (sid, q) => { const p = JN.ROUTE.find(x => x.id === sid), part = p.q === q ? p : p.follow; return [].concat(a[q] ?? []).map(v => (part.labels || {})[v] || '').concat(sit.other[q] || '').filter(Boolean).join(', '); };
      // What the first run asked, line by line: a tap on a line opens its screen.
      const rows = [['Household', whoText(s), 'who'], ['Home', [lab('home', 'homeType'), lab('home', 'floor')].filter(Boolean).join(', '), 'home'], ['Taps in a power cut', [lab('taps', 'tapInCut'), lab('taps', 'tapRun')].filter(Boolean).join(', '), 'home'], ['Drinking water', `${n1(t.water)} L`, 'water']];
      const left = (() => { const c = journeyCtx(); return route().filter(x => x.kind !== 'start' && x.kind !== 'result' && !screenKnown(x, c)); })();
      const hw = homeWater(), wfig = `<div class="jp-fig${hw && hw.days >= 3 ? ' ok' : ''}"><span class="mono">${areaIcon('water')}Water</span><b>${t.water > 0 && hw ? readDays(hw.days) : '0'}</b><small>${t.water > 0 ? `${hw && readDays(hw.days) === '1' ? 'day' : 'days'} if everything stopped today` : 'days: none logged yet'}</small></div>`;
      const know = `<details class="fold jknow"><summary><span class="jk-t">What the app knows<small>Tap a line to change it</small></span><span class="jk-tog mono" aria-hidden="true"></span></summary><div class="jsum">${rows.map(r => `<button type="button" data-goto="${r[2]}" aria-label="${esc(r[0])}: change"><span class="k">${esc(r[0])}</span><span class="v">${r[1] ? esc(r[1]) : '<span class="note">not answered</span>'}</span><i aria-hidden="true">›</i></button>`).join('')}</div></details>`;
      // Something of the first run is still open: no dead end. The water is shown, and the one answer that is missing is one tap away.
      if (left.length) return `<section class="jq jpay" aria-label="${plural(left.length, 'answer')} away from your first rank."><span class="mono jp-h">${(s.journey || {}).finished ? 'Something new to answer' : 'One step from your first rank'}</span>
          <p class="jwhy">${(s.journey || {}).finished ? `${plural(left.length, 'step')} ${left.length === 1 ? 'has' : 'have'} been added to the first run since you finished it. Your level stays as it is.` : `${left.length === 1 ? 'This answer gives' : 'These answers give'} the app what it needs to work out your rank.`}</p>
          <div class="jopts">${left.map(x => `<button class="jopt" type="button" data-goto="${x.id}"><i></i><span>${esc(x.head || x.title)}</span></button>`).join('')}</div>
          <div class="jp-figs">${wfig}</div></section>${know}`;
      const v = LVL.assess({ ...levelChecks(), 10: [{ id: 'run', t: 'you', ok: true }] }), todo = (v.checks || []).filter(c => !c.ok && !c.opt);
      const rk = LVL.rankOf(v.passed), nx = v.next ? LVL.rankOf(v.next.n) : null, pct = v.next && v.built ? Math.max(0, Math.min(99, Math.floor(v.share * 100 + 1e-9))) : 0;
      const nc = todo[0], nb = nc && v.next ? (LVL.BRIEF[v.next.n + ':' + (nc.brief || nc.topic || nc.id)] || {}).title || nc.label : '';
      return `<section class="jq jpay" aria-label="Your rank: ${esc(rk.name)}, rank ${rk.tag}${nx ? `, ${pct}% of the way to ${esc(nx.name)}` : ''}. Water: ${t.water > 0 && hw ? `${readDays(hw.days)} days if everything stopped today` : 'none logged yet'}.${nb ? ` Next step: ${esc(nb)}.` : ''}">
          <span class="mono jp-h">Your rank</span>
          <div class="lvlsum jp-rank">${CHEVRONS(rk.n)}<span><b>${esc(rk.name)}</b><span class="mono">Rank ${rk.tag}${nx ? ` · ${pct}% to ${esc(nx.name)}` : ''}</span></span></div><span class="bar"><i style="width:${nx ? pct : 100}%"></i></span>
          <div class="jp-figs">${wfig}</div>
          ${nc ? `<div class="jp-next"><span class="mono">Your one next step</span><b>${esc(nb)}</b>${nc.add ? `<small>${esc(nc.add)}${nc.hint ? ` · ${esc(nc.hint)}` : ''}</small>` : nc.step ? `<small>${esc(nc.step)}</small>` : ''}</div>` : ''}</section>
        ${know}
        ${unsure ? `<p class="note">${plural(unsure, 'answer')} of “Not sure yet” ${unsure === 1 ? 'is' : 'are'} under To do, as ${unsure === 1 ? 'a job' : 'jobs'} to find out.</p>` : ''}
        ${live().length && !S.lastBackupAt ? '<p class="note">No backup yet: everything is on this device only. Settings has it.</p>' : ''}`; },
  };

  const paint = keep => {
    const y = dlg.scrollTop, list = route();
    if (!list.some(x => x.id === id)) id = (list.find(x => x.kind !== 'start') || list[0]).id;      // a screen that no longer applies
    const st = list.find(x => x.id === id), steps = list.filter(x => x.kind !== 'start' && x.kind !== 'result'), n = steps.indexOf(st), first = list.indexOf(st) === 0;
    const done = st.kind === 'fact' ? JN.answered(st, answersPlus(sit)) : true, adding = st.kind === 'stock' && stockNow().addL > 0;
    const baseLabel = st.kind === 'result' ? ((chap ? allKnown() : journeyState().done === journeyState().steps.length) ? (chap ? 'Done' : 'Go to Home') : 'Finish later') : solo ? (st.id === 'cook' && flameNext() ? 'Next' : 'Done') : ret ? 'Back to the summary' : single ? 'Done' : done ? 'Next' : 'Skip for now';
    dlg.innerHTML = `<div class="dlg journey" data-screen="${st.id}"><div class="dlg-head"><span class="jstep">${solo ? esc((GEAR.CAPS.find(c => 'g-' + c.id === st.id) || { label: st.id === 'water' ? 'Water' : st.short || st.head || st.title || '' }).label) : mkey && single && !chap ? `Mission · ${esc(missionFor(missionsAll().find(x => x.key === mkey) || { c: { t: 'home' }, n: 0 }))}` : `${chap ? `${esc(chap.title)} · ` : ''}${n >= 0 ? `Step ${n + 1} of ${steps.length}` : st.kind === 'result' ? 'Done' : 'Welcome'}`}</span><button class="btn small" type="button" data-x="close">${st.kind === 'start' ? 'Skip for now' : 'Close'}</button></div>
      ${n >= 0 && !solo && !(mkey && single && !chap) ? `<div class="bar"><i style="width:${((n + (done ? 1 : 0.5)) / steps.length * 100).toFixed(0)}%"></i></div>` : ''}
      ${(screens[st.kind] || screens.fact)(st)}
      ${st.kind === 'start' ? '' : `<div class="dlg-foot">${first || solo || ((ret || single) && st.kind !== 'result') ? '' : '<button class="btn small" type="button" data-x="back">Back</button>'}${single && !ret && !adding && mkey && canSkip(mkey) ? '<button class="btn small" type="button" data-x="skipm">Skip<br>for now</button>' : ''}<button class="btn primary grow" type="button" data-x="${st.kind === 'result' ? 'finish' : 'next'}" data-base="${esc(baseLabel)}">${adding ? `Save (${n1(stockNow().total)} L total)` : esc(baseLabel)}</button></div>`}</div>`;
    dlg.scrollTop = keep ? y : 0;
  };
  const go = to => { id = to; base = run(); touched = false; pend = {}; other = ''; paint(); };
  const step = d => { const list = route(), i = list.findIndex(x => x.id === id); return list[Math.max(0, Math.min(list.length - 1, i + d))].id; };
  /** Where Next leads: the next screen that still has something to ask, and the summary when there is none. */
  const onward = () => { const list = route(), i = list.findIndex(x => x.id === id), c = journeyCtx(), nx = list.slice(i + 1).find(x => x.kind !== 'result' && !screenKnown(x, c)); return nx ? nx.id : 'done'; };

  /** Adds what the water screen's counters hold, to the home's stock. */
  const addWater = async () => {
    const tpl = TEMPLATES.water.filter(t => t.set.type === 'drinking'), cl = C.num(custL), ml = cl > 0 ? Math.round(cl * 1000) : 0;
    // A container of any other size is logged like a preset: 600 ml as a bottle, 19 L as water of that size.
    const own = cl > 0 ? { name: cl < 1 ? `Water bottle ${n0(ml)} ml` : `Water ${n1(cl)} L`, type: 'drinking', unitSize: ml, unit: 'ml', cap: Math.round(cl * 1000) / 1000 } : null;
    for (const [i, n] of Object.entries(pend)) {
      if (!(n > 0) || (i === 'c' && !own)) continue;
      const set = i === 'c' ? own : tpl[Number(i)].set, cur = live().find(x => x.area === 'water' && x.type === 'drinking' && x.name === set.name && x.location === homeLoc() && C.num(x.cap) === set.cap);
      if (cur) await commit({ ...cur, qty: round3((C.num(cur.qty) || 0) + n) }, 'RESTOCK', n);
      else await commit(blankItem({ area: 'water', type: 'drinking', name: set.name, qty: n, cap: set.cap, unitSize: set.unitSize, unit: set.unit }), 'ADD', n);
    }
    pend = {}; custL = '';
  };

  openDlg(() => {
    dlgCleanup = () => { save().then(() => { if (S.view !== 'log') render(); }); };
    go(id);
    // Another size of water container, as it is typed: the summary and the button follow, and the field keeps its place.
    dlg.oninput = e => {
      if (e.target.id !== 'j-cl') return;
      custL = e.target.value;
      const tmp = document.createElement('div'); tmp.innerHTML = screens.stock(route().find(x => x.id === id));
      for (const sel of ['.wsum', '.jq > .jmeans']) { const a = tmp.querySelector(sel), b = dlg.querySelector(sel); if (a && b) b.replaceWith(a); }
      const btn = dlg.querySelector('.dlg-foot [data-x="next"]'), k = stockNow();
      if (btn) btn.textContent = k.addL > 0 ? `Save (${n1(k.total)} L total)` : btn.dataset.base || 'Done';
    };
    dlg.onchange = async e => {
      const row = e.target.closest('.jgear');
      if (e.target.id === 'j-other') { other = e.target.value; return; }
      if (e.target.dataset.ownq) { const k = e.target.dataset.ownq, t = e.target.value.trim(); if (t) sit.other[k] = t; else delete sit.other[k]; dirty = true; touched = true; return paint(true); }
      if (e.target.id === 'j-store') { const n = C.num(e.target.value); if (n === null || n < 0) delete s.storeL; else s.storeL = Math.round(n); dirty = true; return; }
      if (e.target.dataset.hset) { const h = (s.health = { ...HS() }), k = e.target.dataset.hset; if (e.target.checked) h[k] = true; else if (k === 'twin') h[k] = false; else delete h[k];      /* pee apart is on until it is switched off, so off is kept */ dirty = true; touched = true; return paint(true); }
      if (e.target.id === 'j-idfile') { const f = e.target.files && e.target.files[0], it = live().find(x => x.id === idFor); e.target.value = ''; if (f && it) await idPhoto(it, f); return; }
      if (!row) return;
      const it = live().find(x => x.id === row.dataset.id), c = e.target.classList;
      if (!it) return;
      if (c.contains('jname')) { const name = e.target.value.trim(); if (name && name !== it.name) await editGear(it.id, { name }); return; }
      // How many of it there are: eight bladders, twelve spare cells. A change of count goes into the log like any other.
      if (c.contains('jqty')) { const q = C.num(e.target.value), was = C.num(it.qty) || 0; if (q !== null && q >= 0 && q !== was) { edits = edits.then(() => guard(() => commit({ ...it, qty: round3(q), confirmed: true }, 'EDIT', round3(q - was)))); await edits; touched = true; } return; }
      // A gear row saves each field as it is left: brand, model, where it is kept, and for a filter the litres it makes safe.
      const patch = c.contains('jbrand') ? { brand: e.target.value.trim() } : c.contains('jmodel') ? { model: e.target.value.trim() } : c.contains('jloc') ? { location: e.target.value }
        : c.contains('jcap') ? { cap: C.num(e.target.value) !== null && C.num(e.target.value) >= 0 ? C.num(e.target.value) : null }
        : c.contains('jfx') ? FX.patchFor(it, e.target.dataset.k, factRaw(row, e.target)) : null;      // a fact of the piece: what it runs on, what it holds
      if (patch) { await editGear(it.id, patch); touched = true; if (c.contains('jfx') && e.target.dataset.k === 'cell') paint(true); }      // what it runs on decides what is asked next
    };
    dlg.onclick = async e => {
      if (busy) return;
      const kl = e.target.closest('[data-kitloc]');
      if (kl) { kitLoc = kl.dataset.kitloc; return paint(true); }
      const lim = e.target.closest('[data-store]');      // how much water the home can hold, picked from the figures offered
      if (lim) { s.storeL = Math.max(0, Math.round(C.num(lim.dataset.store) || 0)); dirty = true; touched = true; return paint(true); }
      const hdg = e.target.closest('[data-hdengue]');      // whether dengue occurs where the household lives
      if (hdg) { const h = (s.health = { ...HS() }); h.dengue = hdg.dataset.hdengue; dirty = true; touched = true; return paint(true); }
      const hn = e.target.closest('[data-hneed]');      // something someone cannot do without
      if (hn) { const h = (s.health = { ...HS() }), k = hn.dataset.hneed, cur = [].concat(h.needs || []); h.needs = cur.includes(k) ? cur.filter(x => x !== k) : cur.concat(k); dirty = true; touched = true; return paint(true); }
      const own = e.target.closest('[data-own]');
      if (own) { otherQ.add(own.dataset.own); paint(true); const box = dlg.querySelector(`[data-ownq="${own.dataset.own}"]`); if (box) box.focus(); return; }
      const el = e.target.closest('[data-step],[data-q],[data-add],[data-used],[data-goto],[data-x]');
      if (!el) return;
      const d = el.dataset;
      if (d.goto !== undefined) { await save(); ret = id === 'done'; return go(d.goto); }
      if (d.step !== undefined) {                                     // a counter: people, pets, or bottles to add
        const by = Number(d.d), [kind, key] = d.step.split(':');
        if (kind === 'add') { const cl = dlg.querySelector('#j-cl'); if (cl) custL = cl.value; pend[key] = Math.max(0, (pend[key] || 0) + by); }
        else if (kind === 'kid') { s.kids = Object.assign({}, s.kids); s.kids[key] = Math.max(0, (C.num(s.kids[key]) || 0) + by); dirty = true; }
        else if (kind === 'phones') { s.phones = Math.max(0, (C.num(s.phones) ?? Math.round(C.peopleOf(s).adults)) + by); dirty = true; }
        else if (kind === 'pee' || kind === 'poo') {              // a person's own day at the toilet: the first tap on either makes both their own
          const h = (s.health = { ...HS() }), slot = d.step.slice(kind.length + 1), cur = k => C.num((h[k] || {})[slot]);
          const pe = cur('pee') ?? H.START.pee, po = cur('poo') ?? Math.round(H.START.poo);
          h.pee = { ...(h.pee || {}), [slot]: Math.max(0, pe + (kind === 'pee' ? by : 0)) }; h.poo = { ...(h.poo || {}), [slot]: Math.max(0, po + (kind === 'poo' ? by : 0)) }; dirty = true;
        }
        else if (kind === 'peebag' || kind === 'poobag') { const h = (s.health = { ...HS() }), k = kind === 'peebag' ? 'peeBag' : 'pooBag'; h[k] = Math.max(1, (C.num(h[k]) || H.START.perBag) + by); dirty = true; }
        else if (kind === 'soaplast' || kind === 'rublast') { const h = (s.health = { ...HS() }), k = kind === 'soaplast' ? 'soapLast' : 'rubbishLast'; h[k] = Math.max(0, (C.num(h[k]) || 0) + by * (kind === 'soaplast' ? 5 : 1)); if (!h[k]) delete h[k]; dirty = true; }
        else if (kind === 'pads') { const h = (s.health = { ...HS() }); h.padsMonth = Math.max(1, (C.num(h.padsMonth) || H.START.pads) + by); dirty = true; }
        else if (kind === 'nappy') { const h = (s.health = { ...HS() }); h.nappyDay = Math.max(0, (C.num(h.nappyDay) || 0) + by); if (!h.nappyDay) delete h.nappyDay; dirty = true; }
        else { s[kind] = Math.max(kind === 'adults' ? 1 : 0, (C.num(s[kind]) || 0) + by); dirty = true; }
        touched = true; return paint(true);
      }
      if (d.q !== undefined) {                                        // an answer about the home
        const q = qOf(d.q), v = d.v, lone = ['none', 'no', 'dk', 'na'];
        let cur = [].concat(sit.answers[q.id] ?? []);
        if (!q.multi) cur = cur.includes(v) ? [] : [v];
        else if (cur.includes(v)) cur = cur.filter(x => x !== v);
        else cur = lone.includes(v) ? [v] : cur.filter(x => !lone.includes(x)).concat(v);
        if (cur.length) sit.answers[q.id] = q.multi ? cur : cur[0]; else delete sit.answers[q.id];
        dirty = true; touched = true; paint(true);
        // Bring what the answer led to into view: a follow-up question if one is still open, otherwise what it changed.
        const open = [...dlg.querySelectorAll('.jq')].find(x => x.querySelector('[data-q]') && !x.querySelector('[data-q][aria-pressed="true"]'));
        const from = dlg.querySelector(`[data-q="${q.id}"]`), st = route().find(x => x.id === id) || JN.ROUTE.find(x => x.id === id);
        const show = open && from && open !== from.closest('.jq') ? open : st.kind === 'fact' && JN.answered(st, answersPlus(sit)) ? dlg.querySelector('.jeffect') : null;
        if (show && show.scrollIntoView) show.scrollIntoView({ block: show === open ? 'start' : 'end', behavior: 'smooth' });
        return;
      }
      if (d.add !== undefined) {                                      // a piece of gear: a stove, a light, a power bank
        if (d.add !== 'kit' && el.getAttribute('aria-pressed') === 'true' && !d.more) return;      // already listed: its rows are right below
        let item;
        if (d.add === 'kit') {                                        // a gear tile, or a name typed in: one more piece of that kind
          const cap = (route().find(k => k.id === id) || {}).cap, t = (GEAR.CATALOG[cap] || []).find(k => k.key === d.kind), name = t ? t.set.name : other.trim();
          if (!cap) return;
          if (!name) { toast('Type its name first.'); return; }
          // A typed name is sorted by its words, as a list is: "water bladder" lands on its tile, not under "other".
          const byWords = t ? null : IN.classify(name, '', ''), known = byWords && byWords.set && byWords.set.area === 'kit' && byWords.set.kind ? byWords.set : null;
          item = blankItem(Object.assign({ model: '', tested: null, location: kitLoc }, t ? t.set : known ? { ...known, name, ...(IN.figures(byWords.value, name).holdsL > 0 ? { holdsL: IN.figures(byWords.value, name).holdsL } : {}) } : { area: 'kit', type: cap, kind: 'other', name }));
        } else if (d.add === 'stove') {
          const k = JN.STOVES.find(x => x[0] === d.kind), name = k ? k[1] : other.trim();
          if (!name) { toast('Type its name first.'); return; }
          item = blankItem({ area: 'fuel', type: 'stove', kind: d.kind, name, tested: null });
        } else {
          const g = POWER_GEAR.find(x => x.key === d.kind), name = g ? g.set.name : other.trim();
          if (!name) { toast('Type its name first.'); return; }
          item = blankItem(Object.assign({ area: 'power', type: 'other', kind: d.kind, name, tested: null }, g ? g.set : {}));
          if (C.num(item.checkEveryMonths)) item.lastChecked = today();
        }
        busy = true; await guard(() => commit(item, 'ADD', 1)); busy = false;
        if (d.kind === 'other') other = '';
        touched = true; return paint(true);
      }
      busy = true; await edits; busy = false;                         // a field still being saved is in the piece before a button acts on it
      const row = el.closest('.jgear'), it = row && live().find(x => x.id === row.dataset.id);
      if (d.used !== undefined && it) {                               // used it, or not yet
        const tested = d.used === '1';
        busy = true; await guard(() => commit({ ...it, tested, lastChecked: tested && C.num(it.checkEveryMonths) ? today() : it.lastChecked }, 'EDIT', 0)); busy = false;
        return paint(true);
      }
      const x = d.x;
      if (x === 'tried' && it) { busy = true; await guard(() => commit({ ...it, tested: it.tested !== true, lastChecked: it.tested !== true && C.num(it.checkEveryMonths) ? today() : it.lastChecked }, 'EDIT', 0)); busy = false; return paint(true); }
      if (x === 'idphoto' && it) { idFor = it.id; const f = dlg.querySelector('#j-idfile'); if (f) f.click(); return; }
      if (x === 'remove' && it) {
        if (!(await ask(`Remove "${it.name}" from your supplies?`, 'Remove', true))) return;
        busy = true; await guard(() => commit({ ...it, deleted: true, qty: 0, thumb: '' }, 'DELETE', -(C.num(it.qty) || 0))); busy = false;
        touched = true; return paint(true);
      }
      if (x === 'hsupply') { const at = id; await save(); dlg.close(); return openHealthItem(null, { area: 'hygiene', type: 'toiletbag' }, { after: () => openJourney(at, opts) }); }
      if (x === 'hok') {                                              // the estimate is about right: it becomes the household's own count
        const h = (s.health = { ...HS() }); h.pee = { ...(h.pee || {}) }; h.poo = { ...(h.poo || {}) };
        for (const p of toiletSlots()) if (C.num(h.pee[p.id]) === null || C.num(h.poo[p.id]) === null) { h.pee[p.id] = H.START.pee; h.poo[p.id] = Math.round(H.START.poo); }
        if (peeApart(h)) h.twin = true; else if (!C.num(h.peeBag)) h.peeBag = H.START.perBag;      // pee apart, as shown, becomes their own answer too
        if (!C.num(h.pooBag)) h.pooBag = H.START.perBag;
        dirty = true; touched = true; return paint(true);
      }
      if (['addmed', 'med', 'addbags', 'addneed', 'cards'].includes(x)) {      // a supply or a card has its own sheet, and comes back here
        const back = () => openJourney('needs', opts), set = (HEALTH_NEEDS.find(k => k[0] === el.dataset.v) || [])[3] || [];
        jr().seen.needs = true; dirty = true;
        await save(); dlg.close();
        if (x === 'cards') return openCards({ after: back });
        return openHealthItem(x === 'med' ? el.dataset.id : null, x === 'addmed' ? { area: 'medical', type: 'daily' } : x === 'addbags' ? { area: 'hygiene', type: 'toiletbag' } : x === 'addneed' ? { area: set[0], type: set[1] } : null, { after: back });
      }
      if (x === 'close') return dlg.close();
      if (x === 'photo') { await save(); dlg.close(); return openItem(null, null, 'water'); }
      if (x === 'skipm') { await save(); dlg.close(); return void (await skipMission(mkey)); }
      if (x === 'chapter') { await save(); dlg.close(); return openJourney(undefined, { chapter: Number(el.dataset.v) }); }
      if (x === 'join') { await save(); dlg.close(); OPEN.add('sync'); location.hash = '#more'; toast('Open “Sync between devices” and type the household code.'); return; }
      if (x === 'back' || x === 'next' || x === 'finish') {
        busy = true;
        const st = route().find(k => k.id === id) || JN.ROUTE.find(k => k.id === id);
        if (x !== 'back') {
          if (st.kind === 'stock') await guard(addWater);
          if (st.id === 'cook') {          // from here the list of stoves is the record: the old yes-or-no answers are brought in line with it
            const counted = live().some(it => it.area === 'fuel' && it.type === 'stove' && C.COUNTED_STOVES.includes(it.kind)), how = [].concat(sit.answers.cooking || []).filter(v => v !== 'portable');
            sit.answers.stove = counted ? 'yes' : 'no';
            if (how.length) sit.answers.cooking = how; else delete sit.answers.cooking;
          }
          if (st.kind !== 'fact' && st.kind !== 'start') { jr().seen[st.id] = true; dirty = true; }
          if (x === 'finish' && !chap && journeyState().done === journeyState().steps.length) { jr().finished = nowISO(); dirty = true; }
        }
        await save(); busy = false;
        if (x === 'finish' && chap) { dlg.close(); return; }
        if (x === 'finish') { dlg.close(); try { if (payOn()) { PAY.base = paySnap(); PAY.dirty = false; } } catch (e) { /* the next save takes the reading */ }
          if (S.view !== 'ready') location.hash = '#ready'; if ((s.journey || {}).finished) toast('Saved. Your rank is on Home.'); renderBanner(); return; }
        if (x === 'next' && ret) { ret = false; return go('done'); }
        if (x === 'next' && solo && id === 'cook' && flameNext()) return go('flame');
        if (x === 'next' && (single || solo)) return dlg.close();
        go(x === 'back' ? step(-1) : onward());
      }
    };
  });
}

// ---------- ask Claude: where things should go, and a review ----------
async function applyMoves(moves) {
  let done = 0;
  for (const m of moves) {
    const it = S.items.find(x => x.id === m.id && !x.deleted);
    if (!it) continue;
    const have = C.num(it.qty) || 0, q = round3(Math.min(m.qty, have));
    if (!(q > 0) || it.location === m.to) continue;
    const twin = S.items.find(o => !o.deleted && o.id !== it.id && o.location === m.to && o.area === it.area && (o.brand || '') === (it.brand || '') &&
      (o.bestBefore || '') === (it.bestBefore || '') && String(o.name).toLowerCase() === String(it.name).toLowerCase());
    if (q >= have && !twin) await commit({ ...it, location: m.to }, 'MOVE', 0);                 // the whole lot moves: same item, new place
    else {
      if (q >= have) await commit({ ...it, qty: 0, deleted: true, thumb: '' }, 'MOVE', -q);       // merged into the same item already there
      else await commit({ ...it, qty: round3(have - q) }, 'MOVE', -q);
      if (twin) await commit({ ...twin, qty: round3((C.num(twin.qty) || 0) + q) }, 'MOVE', q);
      else await commit({ ...it, id: uid(), qty: q, location: m.to, createdAt: nowISO() }, 'MOVE', q);
    }
    done++;
  }
  return done;
}

function openAdvisor(kind, resume) {
  const s = S.settings, place = kind === 'place';
  const title = place ? 'Where things should go' : 'Review my stockpile';
  const items = live().filter(i => !isHealth(i) && ((C.num(i.qty) || 0) > 0 || i.area === 'kit'));      // health supplies are never sent to the online model
  let stage = 'intro', result = null, error = '', alive = true, keptAt = '';
  // What was paid for is kept until it is dealt with: the moves not yet made, or the last review.
  const keep = r => owSet('keep', { ...owGet('keep', {}), [kind]: r ? { at: nowISO(), result: r } : undefined });
  if (resume) { const k = owKept().find(x => x.kind === kind), saved = (owGet('keep', {})[kind] || {}).result; if (k && saved) { result = place ? { ...saved, moves: k.moves } : saved; keptAt = k.at; stage = 'result'; } }
  const head = `<div class="dlg-head"><h2>${title}</h2><button class="btn small" type="button" data-x="close">Close</button></div>`;
  const paint = () => {
    if (!S.apiKey) {
      dlg.innerHTML = `<div class="dlg">${head}<p class="note">This needs your Anthropic API key. Add it in Settings, in Claude: labels and advice.</p><div class="actions"><a class="btn primary" href="#more" data-x="close">Go to More</a></div></div>`;
    } else if (stage === 'intro') {
      dlg.innerHTML = `<div class="dlg">${head}
        <p class="note">${place ? 'Claude looks at everything you have and every location, and proposes what to move where. You choose which moves to apply.' : 'Claude reads your whole list and tells you what most needs attention.'}</p>
        <label class="f">Tell Claude about your locations and situation (saved on this phone)<textarea id="a-note" rows="4" placeholder="For example: the car is parked in a hot basement. The two grab bags stay by the door.">${esc(s.adviceNote || '')}</textarea></label>
        <div class="banner info"><span>Sends ${plural(items.length, 'item')} (names, amounts, dates), your household figures, your answers and this note, with your key. Place names go as stand-ins such as Bag 1. No photos, and nothing about health.</span></div>
        ${SIT.progress((s.situation || {}).answers, (s.situation || {}).other).done ? '' : '<p class="note">Tip: answering the situation questions in Settings gives Claude far more to work with.</p>'}
        ${error ? `<div class="banner bad"><span>${esc(error)}</span></div>` : ''}
        <div class="actions"><span class="mono ow-cost">${estText(owEst(kind, { chars: items.length * 150 + 7000 }))}</span><button class="btn primary" data-x="go">Ask Claude</button></div></div>`;
    } else if (stage === 'loading') {
      dlg.innerHTML = `<div class="dlg">${head}<p class="empty">Claude is working on it. This can take up to a minute.</p></div>`;
    } else if (place) {
      const r = result;
      dlg.innerHTML = `<div class="dlg">${head}${r.summary ? `<p>${esc(r.summary)}</p>` : ''}
        ${r.moves.length ? `<ul class="moves">${r.moves.map((m, i) => `<li><label class="c"><input type="checkbox" data-i="${i}" checked><span><b>${esc(n1(m.qty))} × ${esc(m.name)}</b>
          <small>${esc(m.from || 'no location')} → ${esc(m.to)}</small><small>${esc(m.why)}</small></span></label></li>`).join('')}</ul>` : '<p class="note">No moves suggested.</p>'}
        ${r.cautions.map(c => `<div class="banner warn"><span>${esc(c)}</span></div>`).join('')}
        <p class="note">These are suggestions from Claude. Check them against what you know before applying.</p>
        ${keptAt ? `<p class="note">Proposed ${esc(agoWords(keptAt))}. Moves already made, or no longer possible, are left out.</p>` : ''}
        <div class="dlg-foot"><button class="btn small" type="button" data-x="clear">Clear</button>${r.moves.length ? '<button class="btn primary grow" data-x="apply">Apply the ticked moves</button>' : ''}</div></div>`;
    } else {
      const r = result;
      dlg.innerHTML = `<div class="dlg">${head}${r.summary ? `<p>${esc(r.summary)}</p>` : ''}
        ${r.findings.length ? `<ul class="finds">${r.findings.map(f => `<li class="f-${f.priority}"><b>${esc(f.title)}</b>${f.detail ? `<span>${esc(f.detail)}</span>` : ''}${f.action ? `<span class="todo">${esc(f.action)}</span>` : ''}</li>`).join('')}</ul>` : '<p class="note">Nothing flagged.</p>'}
        <p class="note">These are suggestions from Claude, based only on what you have logged. Check them against what you know.${keptAt ? ` Written ${esc(agoWords(keptAt))}.` : ''}</p>
        <div class="dlg-foot"><button class="btn small" type="button" data-x="clear">Clear</button><button class="btn small" type="button" data-x="again">Ask again</button></div></div>`;
    }
  };
  const run = async () => {
    const note = ($('#a-note', dlg).value || '').trim().slice(0, 1500);
    if (note !== (s.adviceNote || '')) { s.adviceNote = note; await guard(saveSettings); }
    if (!navigator.onLine) { error = 'You are offline. This needs a connection.'; paint(); return; }
    stage = 'loading'; error = ''; paint();
    const scenarioLines = S.scenarios.map(scn => {
      const r = C.evaluate(scn, live(), s, today(), typeLabel);
      const locs = Array.isArray(scn.locations) && scn.locations.length ? 'counts only ' + scn.locations.join(' and ') : 'counts every location';
      return `- ${scn.name}: ${scn.days} days, ${scn.place === 'away' ? 'away from home' : 'at home'}, ${locs}. ` +
        (r.needs.length ? r.needs.map(n => `${n.name} ${!n.logged ? 'nothing logged' : n.days === Infinity ? 'does not run out' : fmtDays(n.days) + ' days'}${n.target !== r.target ? ` (needed for the first ${n.target} days)` : ''}`).join('; ') : 'nothing needs stocking') + '.';
    }).join('\n');
    const kindOf = it => areaOf(it.area).name + ' / ' + (it.area === 'food' ? it.category : typeLabel(it.area, it.type));
    const sitText = SIT.summary(s.situation, s.locations, kindOf, SIT.HEALTH_QS);
    // Claude is told what the app's own coach already knows, so the two never pull in different directions:
    // the rank and the step being worked on, and the most water the home can hold.
    const R = rankNow(), lv = R.v, step = (x => (x && !isHealthCheck(x.c) ? x : null))(activeMission());
    const plan = { rank: `${R.cur.tag} ${R.cur.name}`, nextRank: R.nxt ? `${R.nxt.tag} ${R.nxt.name}` : '', pct: R.pct, nextName: lv.next ? lv.next.name + '. ' + lv.next.can : '', mission: step ? step.c.step : '', store: storeLimit(),
      // Each thing's level, with what its open checks still ask: the advisor then knows which bag or vehicle a gap belongs to.
      places: thingsNow().map(T => `${T.name}${locOfThing(T.id) ? ` (${KIND_NAME[T.kind].toLowerCase()})` : ''} level ${T.level}${T.next ? `, working on ${T.next.name}: ${T.next.checks.filter(c => !c.ok && !isHealthCheck(c)).map(c => c.step).join(' ')}` : ''}`).join('; ') };
    // A device someone's body depends on goes without its name: what a household needs for its health stays on its own devices.
    const sOut = { ...s, devices: Array.isArray(s.devices) ? s.devices.map(d => (['cpap', 'medical'].includes(d.kind) ? { ...d, name: 'An essential device' } : d)) : s.devices };
    const prompt = ADV.context({ settings: sOut, locations: s.locations, scenarioLines, note, today: today(), plan }) +
      (sitText ? '\n\nTheir answers to a questionnaire about their situation (anything not listed was left unanswered, so do not assume it):\n' + sitText : '') + '\n\nItems:\n' +
      ADV.itemLines(items.map(it => ({ ...it, capUnit: areaOf(it.area).capUnit })), kindOf);
    // The household's place names stay on the phone: the model sees stand-ins, and its answer is turned back before it is shown.
    const A = placeAliases(), sent = BR.swap(prompt, A.out), sys = place ? ADV.PLACE_SYSTEM : ADV.REVIEW_SYSTEM, back = t => BR.swap(t, A.back);
    try {
      const json = await viaBrain(kind, { chars: sent.length + sys.length, confirmed: true }, () => askJson({ apiKey: S.apiKey, model: s.apiModel, system: sys, prompt: sent }));      // this screen's own button is the yes
      if (!alive) return;
      if (json === undefined) { stage = 'intro'; error = 'Nothing was sent.'; paint(); return; }
      if (place) { const r = ADV.cleanMoves(json, items.map(it => ({ ...it, location: A.of[it.location] || it.location })), s.locations.map(l => A.of[l] || l)), real = Object.fromEntries(A.back);
        result = { summary: back(r.summary), cautions: r.cautions.map(back), moves: r.moves.map(m => ({ ...m, from: real[m.from] || m.from, to: real[m.to] || m.to, why: back(m.why) })) }; }
      else { const r = ADV.cleanReview(json); result = { ...r, summary: back(r.summary), findings: r.findings.map(f => ({ ...f, title: back(f.title), detail: back(f.detail), action: back(f.action) })) }; }
      keep(result); keptAt = '';
      stage = 'result';
    } catch (x) {
      if (!alive) return;
      stage = 'intro'; error = x && x.userMessage ? x.userMessage : 'That did not work. Try again.';
    }
    paint();
  };
  openDlg(() => {
    dlgCleanup = () => { alive = false; };
    paint();
    dlg.onclick = async e => {
      const b = e.target.closest('[data-x]');
      if (!b) return;
      const x = b.dataset.x;
      if (x === 'close') return dlg.close();
      if (x === 'go') return run();
      if (x === 'again') { stage = 'intro'; keptAt = ''; return paint(); }
      if (x === 'clear') { keep(null); dlg.close(); return toast('Cleared.'); }
      if (x === 'apply') {
        const picked = result.moves.filter((m, i) => { const c = dlg.querySelector(`input[data-i="${i}"]`); return c && c.checked; });
        if (!picked.length) { toast('Tick at least one move.'); return; }
        b.disabled = true;
        let n = 0;
        const ok = await guard(async () => { n = await applyMoves(picked); });
        if (ok) { const left = result.moves.filter(m => !picked.includes(m)); keep(left.length ? { ...result, moves: left } : null); dlg.close(); refresh(); toast(`Moved ${plural(n, 'item')}. Now move them for real.`); } else b.disabled = false;
      }
    };
  });
}

// ---------- Gear intel ----------
// Looks a piece of gear up on the web through the online model (js/intel.js). What comes back is checked: the page must be one the
// search returned, and a figure is read from the words quoted, in the unit asked for. What passes is a draft: nothing is filled
// until it is ticked. Sent for a piece: its brand, its model and what kind of thing it is. Never where it is, how many, or a note.
/** What an alarm detects, as the household may say it: [id, label]. */
const ALARM_KINDS = [['smoke', 'Smoke'], ['co', 'Carbon monoxide'], ['both', 'Smoke and carbon monoxide']];
/**
 * What grading needs to know of the household: the watts of its biggest mains device kept on at its level, what it holds, and
 * the weight of its heaviest water container when full: a can or a bucket it would fill, or a bottle or jug of stored water
 * (a litre of water is a kilogram; the container's own weight is not known).
 */
const gradeCtx = () => { const s = S.settings, at = C.KEEP.indexOf(WT.postureOf(s)), all = live();
  return { needW: (Array.isArray(s.devices) ? s.devices : []).filter(d => !d.usb && Math.max(0, C.KEEP.indexOf(d.keep)) <= at).reduce((m, d) => Math.max(m, C.num(d.w) || 0), 0), items: all,
    heavyKg: all.filter(i => (C.num(i.qty) || 0) > 0).reduce((m, i) => Math.max(m, GEAR.holdsWater(i) ? C.num(i.holdsL) || 0 : i.area === 'water' && i.type !== 'treatment' ? C.num(i.cap) || 0 : 0), 0) }; };
/**
 * Where a piece stands by its facts, as a block: its ladder as a track, the tier, what the next rung needs, what only the
 * household can check, and whether the piece is enough for this household. plain: no button, for a piece shown in a list.
 */
function gradeHTML(it, o) {
  const g = GR.gradeOf(it, gradeCtx());
  if (!g) return '';
  const said = g.where === 'lo' && it.lo === g.id ? LO.rungOf(g.id, it.rung) : null, up = w => w.replace(/^./, c => c.toUpperCase());
  const fit = GR.fitOf(it, it.area === 'kit' ? { heavyKg: gradeCtx().heavyKg } : it.area === 'water' ? { drinkDay: waterCtx().D } : { whDay: C.powerFor(S.settings, false) });
  const more = !!said && said.tier > g.tier;
  // pair: the rung this piece holds only with another carried beside it (a half mask with an escape hood). It is the top of its ladder.
  const pair = o && o.pair && g.where === 'lo' && o.pair.tier > Math.max(g.tier, said ? said.tier : 0) ? o.pair : null;
  const can = !(o && o.plain) && !pair && g.next && g.next.unknown && GEAR.isGear(it) && !GI.fresh(it, today());
  return `<div class="gr t${pair ? pair.tier : more ? said.tier : g.tier}" data-tier="${g.tier}">${loTrack(g.L, pair ? pair.tier : g.tier, pair ? null : g.next && g.next.rung)}
    <p class="gr-top"><b class="gr-tier">${pair ? esc(GR.TIERS[pair.tier]) : more ? esc(GR.TIERS[said.tier]) : g.tier ? esc(GR.TIERS[g.tier]) : 'Not graded yet'}</b><span class="mono">${pair ? `with the hood · alone it is ${g.tier ? esc(GR.TIERS[g.tier]) : 'not graded'}` : more ? `you said · its facts show ${g.tier ? esc(GR.TIERS[g.tier]) : 'none yet'}` : g.tier ? 'by its facts' : ''}</span>${PK.pickOf(it, g, today()) ? '<span class="gr-pick mono">Operator’s pick</span>' : ''}</p>
    ${pair ? '<p class="gr-next"><span class="mono">Top of its ladder</span></p>' : g.next ? `<p class="gr-next"><span class="mono">Next · ${esc(GR.TIERS[g.next.rung.tier])}</span><b>${esc(up(g.next.miss.join(' · ')))}</b></p>` : '<p class="gr-next"><span class="mono">Top of its ladder</span></p>'}
    ${g.you && !can ? `<p class="gr-you"><span class="mono">Only you can check</span>${esc(up(g.you))}</p>` : '' /* one thing first: what can be looked up leads */}
    ${g.L.note ? `<p class="gr-note"><span class="mono">Know this</span>${esc(g.L.note)}</p>` : '' /* one line that keeps a household safe whatever the rung */}
    ${!fit ? '' : fit.unit === 'kg' ? `<p class="gr-fit"><span class="mono">For you</span><b>Carries ${esc(n0(fit.have))} kg · ${fit.have >= fit.heavy ? 'enough for' : 'less than'} your heaviest water container</b><small>about ${esc(n0(fit.heavy))} kg when full</small></p>`
      : `<p class="gr-fit"><span class="mono">For you</span><b>${fit.unit === 'Wh' ? 'Gives' : 'Treats'} ${esc(n0(fit.have))} ${fit.unit} · ${esc(fmtDays(fit.days))} ${fit.days === 1 ? 'day' : 'days'} of your ${fit.unit === 'Wh' ? 'power' : 'drinking water'}</b><small>at ${esc(fit.perDay < 10 ? n1(fit.perDay) : n0(fit.perDay))} ${fit.unit} a day</small></p>`}
    ${can ? (GEAR.identified(it) ? '<button class="btn small" type="button" data-grade="intel">Look it up</button>' : '<p class="note">Add its brand and model, and Overwatch can look these up.</p>') : ''}</div>`;
}
const intelCands = () => GI.candidates(live(), { isGear: GEAR.isGear, identified: GEAR.identified }, today());
const intelWhat = it => { const t = GEAR.tileOf(it); return (t && t.label) || (it.area === 'kit' ? GEAR.capLabel(GEAR.capOf(it)) : typeLabel(it.area, it.type)); };
const INTEL_CHARS = 60000;      // a guess at what two searches put in front of the model, until a run on this phone says better
const intelEst = n => BR.times(owEst('intel', { chars: INTEL_CHARS, searches: GI.MAX_SEARCH }), n);
const INTEL_STATE = { none: 'no figure', estimate: 'estimate', ok: 'has a figure', plain: '' };
const INTEL_DROP = { pack: 'depends on the size of your pack', key: 'not asked for', source: 'no page to show for it', quote: 'no words quoted', unit: 'the quoted words do not state it', range: 'not a believable figure', proof: 'the quoted words do not show it', maker: 'the maker’s own page, not a test', value: 'not checkable' };
function openIntel(resume) {
  const cands = intelCands(), byId = () => new Map(live().map(i => [i.id, i]));
  const fresh = cands.filter(c => !c.done), first = (fresh.some(c => c.state === 'none' || c.state === 'estimate') ? fresh.filter(c => c.state === 'none' || c.state === 'estimate') : fresh).slice(0, GI.MAX_PIECES);
  const sel = new Set(first.map(c => c.it.id));
  let stage = 'pick', alive = true, error = '', stop = false, done = 0, of = 0, now = '', fails = [], halted = '', photoFor = -1;
  let drafts = (owKept().find(x => x.kind === 'intel') || { drafts: [] }).drafts;
  if (resume && drafts.length) stage = 'result';
  const save = () => { const left = drafts.filter(d => d.facts.length || d.rename); owSet('keep', { ...owGet('keep', {}), intel: left.length ? { at: nowISO(), drafts: left } : undefined }); };      // a piece with nothing to tick does not wait
  const head = '<div class="dlg-head"><h2>Gear intel</h2><button class="btn small" type="button" data-x="close">Close</button></div>';
  const fig = f => (f.key === 'mah' ? `${GI.sayFact(f)} → ${GI.whOfMah(f.value)} Wh stored (estimate)` : GI.sayFact(f));
  const nowOf = (f, it) => (f.feeds === 'cap' && C.num(it.cap) !== null ? `now ${n0(it.area === 'power' ? C.whStored(it) : C.num(it.cap))} ${areaOf(it.area).capUnit || ''}`.trim() : f.feeds === 'kind' && it.kind ? `now ${it.kind}` : '');
  const paint = () => {
    if (stage === 'pick') {
      const n = sel.size, est = intelEst(Math.max(1, n));
      dlg.innerHTML = `<div class="dlg ow oi">${head}
        <p class="note">Looks up what the maker says about a piece. You tick what to fill.</p>
        ${error ? `<div class="banner bad"><span>${esc(error)}</span></div>` : ''}
        ${cands.length ? `<div class="oi-list" role="group" aria-label="Pieces to look up">${cands.map(c => `<label class="oi-pick"><input type="checkbox" data-id="${esc(c.it.id)}"${sel.has(c.it.id) ? ' checked' : ''}>
          <span class="oi-pt"><b>${esc(c.title)}${c.ids.length > 1 ? ` <i class="oi-x">×${c.ids.length}</i>` : ''}</b><small>${esc([...c.asks.filter(k => GI.KEYS[k].feeds).map(k => GI.KEYS[k].label), ...(c.asks.some(k => GI.KEYS[k].grade) ? ['its grade'] : []), 'other facts'].join(' · '))}</small></span>
          ${c.done ? `<i class="oi-st s-done">looked up ${esc(fdate(c.at))}</i>` : c.at ? `<i class="oi-st s-estimate">old · ${esc(fdate(c.at))}</i>` : INTEL_STATE[c.state] ? `<i class="oi-st s-${c.state}">${INTEL_STATE[c.state]}</i>` : ''}</label>`).join('')}</div>
        <div class="askmsg oi-gate"><span class="gate-row"><i>Sends</i><span>Each ticked piece as it is named above, and what kind of thing it is.</span></span><span class="gate-row"><i>Keeps</i><span>Where it is, how many, your notes, photos.</span></span></div>
        <div class="actions">${S.apiKey ? `<span class="mono ow-cost">${n ? esc(estText(est)) : `up to ${GI.MAX_PIECES} a run`}</span><button class="btn primary" type="button" data-x="go"${n ? '' : ' disabled'}>Look up ${plural(n, 'piece')}</button>` : '<button class="btn primary" type="button" data-x="key">Add a key to look pieces up</button>'}</div>`
        : '<div class="empty"><p>No piece has a brand or a model yet. Add one on the Gear tab, and it can be looked up.</p><div class="actions start"><button class="btn" type="button" data-x="gear">Open Gear</button></div></div>'}</div>`;
      return;
    }
    if (stage === 'run') {
      dlg.innerHTML = `<div class="dlg ow oi">${head}<div class="oi-run" role="status"><span class="mono">Looking up ${Math.min(done + 1, of)} of ${of}</span><b>${esc(now)}</b>
        <span class="ow-use-bar" aria-hidden="true"><i style="width:${Math.round(done / Math.max(1, of) * 100)}%"></i></span>
        <div class="actions start"><button class="btn small" type="button" data-x="stop"${stop ? ' disabled' : ''}>${stop ? 'Stopping after this one' : 'Stop after this one'}</button></div></div></div>`;
      return;
    }
    const items = byId(), first = d => (d.ids || [d.id]).map(id => items.get(id)).find(Boolean), shown = drafts.filter(first), any = shown.some(d => d.facts.length);
    dlg.innerHTML = `<div class="dlg ow oi">${head}
      ${error ? `<div class="banner bad"><span>${esc(error)}</span></div>` : ''}${halted ? `<div class="banner info"><span>${esc(halted)}</span></div>` : ''}
      ${fails.length ? `<p class="note">Not looked up: ${esc(fails.map(f => `${f.title} (${f.why})`).join('; '))}.</p>` : ''}
      ${shown.map((d, i) => { const it = first(d); return `<section class="oi-piece m-${d.match}"><div class="oi-ph"><b>${esc(d.title)}</b><i class="oi-match">${d.match === 'exact' ? 'Exact match' : d.match === 'label' ? 'From your label' : d.match === 'none' ? 'Not found' : 'Check the version'}</i></div>
        ${d.rename ? `<label class="oi-fact"><input type="checkbox" data-d="${i}" data-r="1" checked><span class="oi-fv"><b>Name ${esc([d.rename.brand, d.rename.model].filter(Boolean).join(' '))}</b><small>now ${esc(GEAR.title(it))}</small><span class="oi-src"><i class="oi-proof p-page">read from your label · check it</i></span></span></label>` : ''}
        ${d.product && d.match !== 'none' ? `<small class="oi-prod">${esc(d.product)}</small>` : ''}${d.note ? `<p class="oi-note">${esc(d.note)}</p>` : ''}
        ${d.facts.map((f, j) => `<label class="oi-fact"><input type="checkbox" data-d="${i}" data-f="${j}"${GI.ticked(d, f, it) ? ' checked' : ''}>
          <span class="oi-fv"><b>${esc(fig(f))}</b>${nowOf(f, it) ? `<small>${esc(nowOf(f, it))}</small>` : ''}${f.from === 'label'
            ? `<span class="oi-src"><i class="oi-proof p-page">printed on your label</i>${f.web !== undefined ? `<i class="oi-proof">the web said ${esc(n0(f.web))} ${esc(f.unit)}</i>` : ''}</span>`
            : `<q>${esc(f.quote)}</q><span class="oi-src"><a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">${esc(f.host)} ↗</a><i class="oi-proof p-${f.proof}">${f.proof === 'page' ? 'cited from the page' : 'the AI\'s quote · check the page'}</i></span>`}</span></label>`).join('')}
        ${d.facts.length || d.rename ? '' : `<p class="note">${d.match === 'none' ? 'The search did not find this product.' : 'Nothing it reported passed the checks.'}</p>`}
        ${d.facts.length && d.match !== 'family' && d.match !== 'none' ? gradeHTML({ ...it, ...GI.patchOf(it, d.facts, today(), '').patch }, { plain: true }) : ''}
        <div class="actions start oi-acts"><button class="btn small" type="button" data-x="photo" data-d="${i}">${svg(CAMERA)}<span>${d.match === 'label' ? 'Photo again' : 'Not right? Photo the label'}</span></button>${d.rename ? `<button class="btn small" type="button" data-x="again" data-d="${i}">Look up as ${esc([d.rename.brand, d.rename.model].filter(Boolean).join(' '))}</button>` : ''}</div>
        ${d.dropped && d.dropped.length ? `<p class="note oi-drop">Left out: ${esc(d.dropped.map(x => `${(GI.KEYS[x.key] || { label: x.key === 'spec' ? 'a fact' : x.key }).label} (${INTEL_DROP[x.why] || x.why})`).join('; '))}.</p>` : ''}</section>`; }).join('')}
      ${shown.length ? '' : '<p class="note">Nothing is waiting.</p>'}
      <input id="oi-file" type="file" accept="image/*" capture="environment" hidden>
      <div class="dlg-foot"><button class="btn small" type="button" data-x="clear">Clear</button>${cands.length ? '<button class="btn small" type="button" data-x="more">More pieces</button>' : ''}${any || shown.some(d => d.rename) ? '<button class="btn primary grow" type="button" data-x="apply">Fill ticked</button>' : ''}</div></div>`;
  };
  /** Puts a name read from the label on every item of the piece. */
  const rename = async d => { const items = byId(); for (const id of (d.ids || [d.id])) { const it = items.get(id); if (it) await commit({ ...it, brand: d.rename.brand, model: d.rename.model }, 'EDIT', 0); } };
  /**
   * A photo of the piece's own label, when what the web returned is not right: the label is read for the exact brand and model and
   * for any figure printed on it. Asked for like any label read. What it gives joins the piece's draft, to be ticked.
   */
  const labelPhoto = async (d, file) => {
    const it = (d.ids || [d.id]).map(id => byId().get(id)).find(Boolean);
    if (!it) return;
    if (!navigator.onLine) return toast('You are offline. Reading a label needs a connection.');
    let blob;
    try { blob = await shrink(file, 1568); } catch (e) { return toast('That photo could not be opened.'); }
    toast('Reading the label…');
    let out;
    try { out = await viaBrain('label', { images: 1, chars: 4000, sends: 'This photo of the piece.' }, () => readLabel({ apiKey: S.apiKey, model: S.settings.apiModel, blobs: [blob], area: it.area, categories: S.settings.foodCategories, region: { order: packOrder() }, types: READ_TYPES, areas: ACTIVE })); }
    catch (x) { return toast(x && x.userMessage ? x.userMessage : 'The label could not be read. Try a sharper, closer photo.'); }
    if (out === undefined) return toast('Nothing was sent.');
    const nd = GI.withLabel(d, it, out);
    if (!nd) return toast('No name or figure could be read from that photo. Try the side with the small print.');
    if (!it.thumb) { const thumb = await thumbOf(blob); await guard(() => commit({ ...byId().get(it.id), thumb }, 'EDIT', 0)); }      // a piece with no picture keeps this one
    drafts = drafts.map(x => (x === d ? { ...nd, ids: d.ids, title: d.title } : x)); save();
    if (alive) { const top = dlg.scrollTop; paint(); dlg.scrollTop = top; toast('Read from your label. Check it, then fill.'); }
  };
  const run = async only => {
    const picks = only || cands.filter(c => sel.has(c.it.id)).slice(0, GI.MAX_PIECES);
    if (!picks.length) return toast('Tick at least one piece.');
    error = ''; halted = ''; fails = [];
    if (!navigator.onLine) { error = 'You are offline. A lookup needs a connection.'; return paint(); }
    const ctl = owCtl(), g = BR.gate({ ledger: owLedger(), cap: ctl.cap, est: intelEst(picks.length), mode: ctl.mode, single: false, confirmed: true, ym: BR.monthOf(nowISO()) });
    if (!g.ok) { error = `${g.why === 'cap' ? `This month's cap of ${BR.usd(ctl.cap)} is reached` : `This would pass this month's cap of ${BR.usd(ctl.cap)}`}, so nothing was sent. ${g.why === 'cap' ? 'The cap is in Overwatch.' : 'Tick fewer pieces, or raise the cap in Overwatch.'}`; return paint(); }
    stage = 'run'; stop = false; done = 0; of = picks.length;
    const found = [];
    for (const c of picks) {
      if (stop || !alive) break;
      now = c.title; if (alive) paint();
      try {
        const r = await viaBrain('intel', { chars: INTEL_CHARS, searches: GI.MAX_SEARCH, confirmed: true, quiet: true },      // this screen's own button was the yes; the cap is checked again before each piece
          () => askSearch({ apiKey: S.apiKey, model: S.settings.apiModel, system: GI.SYSTEM, prompt: GI.prompt(c.it, intelWhat(c.it)), maxUses: GI.MAX_SEARCH }));      // a product's own name is sent as it is: a stand-in would send the search astray
        if (r === undefined) { halted = `Stopped at this month's cap after ${plural(done, 'piece')}.`; break; }
        const reply = GI.parseReply(r.blocks), json = extractJson(reply.text);
        if (!json || typeof json !== 'object') fails.push({ title: c.title, why: r.stop === 'max_tokens' ? 'the answer was cut short' : reply.errors.length ? 'the search failed' : 'the answer could not be read' });
        else found.push({ ...GI.clean(json, c.it, reply), ids: c.ids, title: c.title });
      } catch (x) {
        const msg = x && x.userMessage ? x.userMessage : 'That did not work.';
        if (x && ['key', 'cors', 'billing', 'permission', 'model', 'search-off', 'network', 'limit'].includes(x.code)) { error = msg; break; }      // the next piece would fail the same way
        fails.push({ title: c.title, why: msg.replace(/\.$/, '') });
      }
      done++;
    }
    // A piece looked up again under the name on its label keeps what the label itself printed.
    const lab = d => { const o = drafts.find(x => x.id === d.id), mine = o ? o.facts.filter(f => f.from === 'label') : [], ks = new Set(mine.map(f => f.key)); if (ks.has('wh')) ks.add('mah'); return mine.length ? { ...d, match: 'label', facts: [...mine.map(f => { const w = d.facts.find(x => x.key === f.key); return w && w.value !== f.value ? { ...f, web: w.value } : f; }), ...d.facts.filter(f => !ks.has(f.key))] } : d; };
    const got = found.map(lab), ids = new Set(got.map(d => d.id));
    drafts = [...got, ...drafts.filter(d => !ids.has(d.id))]; save();      // what was paid for is kept, even if the sheet was closed meanwhile
    if (!alive) return;
    stage = 'result'; paint();
  };
  openDlg(() => {
    dlgCleanup = () => { alive = false; stop = true; };
    paint();
    dlg.onchange = async e => {
      const t = e.target;
      if (t.id === 'oi-file') { const f = t.files && t.files[0], d = drafts.filter(x => (x.ids || [x.id]).some(id => byId().has(id)))[photoFor]; t.value = ''; if (f && d) await labelPhoto(d, f); return; }
      if (!t.dataset.id) return;
      if (t.checked && sel.size >= GI.MAX_PIECES) { t.checked = false; return toast(`${GI.MAX_PIECES} pieces a run. Untick one first.`); }
      if (t.checked) sel.add(t.dataset.id); else sel.delete(t.dataset.id);
      const list = dlg.querySelector('.oi-list'), top = dlg.scrollTop, at = list ? list.scrollTop : 0;      // the list scrolls on its own: it stays where it was
      paint(); dlg.scrollTop = top; const l2 = dlg.querySelector('.oi-list'); if (l2) l2.scrollTop = at;
    };
    dlg.onclick = async e => {
      const b = e.target.closest('[data-x]');
      if (!b) return;
      const x = b.dataset.x;
      if (x === 'close') return dlg.close();
      if (x === 'key') { dlg.close(); OPEN.add('key'); location.hash = '#more'; return; }
      if (x === 'gear') { dlg.close(); location.hash = '#gear'; return; }
      if (x === 'go') return run();
      if (x === 'stop') { stop = true; return paint(); }
      if (x === 'more') { stage = 'pick'; error = ''; return paint(); }
      if (x === 'photo') { if (!S.apiKey) return toast(keyAsk('Add a key in Settings to have a label read.')); photoFor = +b.dataset.d; const f = dlg.querySelector('#oi-file'); if (f) f.click(); return; }
      if (x === 'again') {
        const d = drafts.filter(q => (q.ids || [q.id]).some(id => byId().has(id)))[+b.dataset.d];
        if (!d || !d.rename) return;
        b.disabled = true;
        if (!(await guard(() => rename(d)))) { b.disabled = false; return; }
        const it = (d.ids || [d.id]).map(id => byId().get(id)).find(Boolean), title = GI.sentAs(it);
        drafts = drafts.map(q => (q === d ? { ...d, rename: null, title } : q)); save();
        return run([{ it, ids: d.ids || [d.id], asks: GI.asksOf(it), title }]);      // this button is the yes for one more lookup
      }
      if (x === 'clear') { drafts = []; save(); dlg.close(); return toast('Cleared.'); }
      if (x === 'apply') {
        const items = byId(), all = d => (d.ids || [d.id]).map(id => items.get(id)).filter(Boolean), shown = drafts.filter(d => all(d).length), picked = new Map();
        const names = new Set();
        dlg.querySelectorAll('.oi-fact input:checked').forEach(c => { const d = shown[+c.dataset.d]; if (!d) return; if (c.dataset.r) { names.add(d); if (!picked.has(d)) picked.set(d, []); } else picked.set(d, [...(picked.get(d) || []), d.facts[+c.dataset.f]]); });
        if (!picked.size) return toast('Tick at least one fact.');
        b.disabled = true;
        let facts = 0;
        const ok = await guard(async () => {
          for (const d of names) { await rename(d); facts++; }
          for (const [d, fs] of picked) { let n = 0; for (const it of (d.ids || [d.id]).map(id => byId().get(id)).filter(Boolean)) { const p = GI.patchOf(it, fs, today(), fdate(today())); if (p.filled) { await commit({ ...it, ...p.patch }, 'EDIT', 0); n = p.filled; } } facts += n; }      // every item of the same product is filled; the facts are counted once
        });
        if (!ok) { b.disabled = false; return; }
        drafts = drafts.map(d => (picked.has(d) ? { ...d, rename: names.has(d) ? null : d.rename, facts: d.facts.filter(f => !picked.get(d).includes(f)) } : d)).filter(d => !picked.has(shown.find(s => s.id === d.id)) || d.facts.length || d.rename);
        save(); dlg.close(); refresh(); toast(`Filled ${plural(facts, 'fact')} on ${plural(picked.size, 'piece')}.`);
      }
    };
  });
}

// ---------- import a list ----------
/** What a list did not say for sure, for an item that came from one: 'qty', 'place', and 'litres' for something that holds water. */
const askOf = it => (Array.isArray(it.ask) ? it.ask.filter(a => a === 'qty' || a === 'place' || a === 'litres') : []);
/** The imported items still waiting for their count or their place to be confirmed. */
const toConfirm = () => live().filter(it => askOf(it).length);
const FILE_ICON = '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>';

/**
 * Import a list the household already keeps: a spreadsheet, a file, a note pasted in. The app shows what it made of every row
 * before anything is saved, leaves out what is not gear, and marks what the list was unsure of to confirm later (js/intake.js).
 * file: one already picked, read straight away.
 */
function openIntake(file) {
  const s = S.settings, picks = IN.targets();
  let stage = 'pick', err = '', pasted = '', read = null, ti = 0, privacy = true, unsureTo = homeLoc(), entries = [], open = -1, edits = {}, busy = false, opts = false;
  const places = () => s.locations.map(name => ({ name, kind: name === homeLoc() ? 'home' : kindOf(name) }));
  const build = () => {
    entries = IN.plan(read.tables[ti], { places: places(), home: homeLoc(), unsureTo, privacy, items: live() }).entries;
    // What the person changed by hand outlives a change of the options above the list.
    for (const e of entries) {
      const x = edits[e.i];
      if (!x || e.do === 'out') continue;
      if (x.asNew && e.do === 'update') { e.do = 'add'; e.target = null; e.why = ''; }
      if (x.value) IN.retarget(e, x.value);
      if (x.loc !== undefined && s.locations.includes(x.loc)) { e.item.location = x.loc; e.ask = e.ask.filter(a => a !== 'place'); }
      if (x.qty !== undefined) { e.item.qty = x.qty; e.ask = e.ask.filter(a => a !== 'qty'); }
      if (x.litres !== undefined && e.ask.includes('litres')) { e.item.holdsL = x.litres; e.fig = `${n1(x.litres)} L each`; e.ask = e.ask.filter(a => a !== 'litres'); }
      if (x.on !== undefined) e.on = x.on;
    }
    // Everyday carry: the list's own words, or the person's choice here, put a piece on someone and in its slot of the loadout.
    for (const e of entries) {
      delete e.op; delete e.lo; delete e.split;
      if (e.do !== 'add') continue;
      // A count split over places by hand: the steppers are the count and the places, so neither is asked again.
      const sp = (edits[e.i] || {}).split, P = sp ? splitPlan(sp, canCarry(e.item)) : null;
      if (P && P.total > 0) { e.split = P; e.item.qty = P.total; e.item.location = P.base; e.ask = e.ask.filter(a => a !== 'place' && a !== 'qty'); continue; }
      const x = edits[e.i] || {}, thing = carryThing(e.item);
      if (!canCarry(e.item) || (x.loc !== undefined && carryOp(x.loc) === null)) continue;
      const op = x.loc !== undefined ? carryOp(x.loc) : !e.carry ? null : adultsN() === 1 ? 0 : S.me !== null && S.me < adultsN() ? S.me : null;
      if (op !== null) { e.op = op; e.lo = thing; e.item.location = homeLoc(); e.ask = e.ask.filter(a => a !== 'place'); }
      else if (e.carry && !e.ask.includes('place')) e.ask.push('place');      // carried, and the list does not say by whom
    }
  };
  const whereOf = e => (e.split ? e.split.list.map(p => `${p[1]} ${p[2]}`).join(', ') : e.op !== undefined ? carryOpts()[e.op][1] : e.item.location);
  const take = r => {
    const at = IN.best(r.tables);
    if (at < 0) { err = 'No list was found in that. Each thing needs a name.'; stage = 'pick'; return paint(); }
    read = r; ti = at; edits = {}; open = -1; build(); stage = 'review'; paint();
  };
  const load = async f => {
    err = '';
    try {
      const name = String(f.name || '').toLowerCase(), head = new Uint8Array(await f.slice(0, 4).arrayBuffer()), zipped = head[0] === 0x50 && head[1] === 0x4b;
      if (/\.xls$/.test(name)) throw new Error('xls');
      if (/^(image|audio|video)\//.test(f.type || '') || /\.(pdf|docx?|pptx?|numbers|pages|zip)$/.test(name)) throw new Error('kind');
      const r = zipped ? await IN.readXlsx(await f.arrayBuffer()) : IN.readText(await f.text());
      if (r.backup) { dlg.close(); importBackup(f); return; }
      take(r);
    } catch (e) {
      err = e && e.message === 'xls' ? 'Old Excel files (.xls) cannot be read. Save it as .xlsx, or copy the rows and paste them here.' : 'That file could not be read. Copy the list and paste it here instead.';
      stage = 'pick'; paint();
    }
  };
  const whatOpts = cur => GEAR.CAP_IDS.concat('other').map(g => `<optgroup label="${esc(g === 'other' ? 'Other' : GEAR.capLabel(g))}">${picks.filter(p => p.group === g).map(p => opt(p.value, p.label, cur)).join('')}</optgroup>`).join('');
  const titleOf = e => [e.item.brand, e.item.model].filter(Boolean).join(' ') || e.item.name || 'No name';
  const editor = e => `<li class="in-edit">${e.do === 'update' ? `<p class="note">Its name and figures go onto the one you logged before, so it is not counted twice.</p><div class="actions start"><button class="btn small" data-x="asnew" data-i="${e.i}">Add as a new item instead</button></div>`
    : `<label class="f">What it is<select data-e="what" data-i="${e.i}">${whatOpts(e.value)}</select></label>
      ${(edits[e.i] || {}).split ? splitHTML(edits[e.i].split, canCarry(e.item), ` data-i="${e.i}"`) : `<div class="grid2"><label class="f">Where it is kept<select data-e="where" data-i="${e.i}">${e.ask.includes('place') ? '<option value="" selected disabled>Choose where</option>' : ''}${s.locations.map(l => opt(l, l, e.op !== undefined || e.ask.includes('place') ? '' : e.item.location)).join('')}${canCarry(e.item) ? carryOpts().map(([v, l]) => opt(v, l, e.op !== undefined ? 'op:' + e.op : '')).join('') : ''}</select></label>
        <label class="f">How many<input data-e="qty" data-i="${e.i}" type="number" inputmode="decimal" min="0" step="1" value="${esc(e.item.qty)}"></label></div>
      ${(C.num(e.item.qty) || 0) > 1 ? `<div class="actions start"><button class="btn small" type="button" data-x="split" data-i="${e.i}">Split between places</button></div>` : ''}`}
      ${GEAR.holdsWater(e.item) ? `<label class="f">Litres each<input data-e="litres" data-i="${e.i}" type="number" inputmode="decimal" min="0" step="any" value="${esc(val(e.item.holdsL))}"></label>` : ''}
      ${e.src.where ? `<p class="note">The list says: ${esc(e.src.where)}</p>` : ''}${e.item.notes ? `<p class="note in-notes">${esc(e.item.notes)}</p>` : ''}`}</li>`;
  const rowOf = e => {
    const out = e.do === 'out', title = titleOf(e), exact = !out && title !== e.item.name;
    // What it is, in the app's words, unless the row's own name already says the same.
    const kind = IN.words(e.label) === IN.words(e.item.name) || IN.words(e.label) === IN.words(title) ? '' : e.label;
    const sub = out ? e.why : [exact ? e.item.name : '', kind, e.fig, e.do === 'update' ? '' : whereOf(e)].filter(Boolean).join(' · ');
    const pills = (e.do === 'update' ? '<span class="pill p-ref">Fills in yours</span>' : '') + (e.ask.includes('qty') ? '<span class="pill p-estimate">How many?</span>' : '') + (e.ask.includes('place') ? '<span class="pill p-estimate">Where?</span>' : '') + (e.ask.includes('litres') ? '<span class="pill p-estimate">Litres?</span>' : '');
    return `<li class="row in-row${e.on && !out ? '' : ' off'}">${out ? '' : `<label class="in-tick"><input type="checkbox" data-i="${e.i}"${e.on ? ' checked' : ''} aria-label="Import ${esc(title)}"></label>`}
      <button class="row-main" data-x="open" data-i="${e.i}"${out ? ' disabled' : ` aria-expanded="${open === e.i}"`}><span class="row-text"><span class="nm">${esc(title)}</span><span class="mt">${esc(sub)}</span>${!out && !e.on && e.why ? `<span class="mt in-why">${esc(e.why)}</span>` : ''}${e.on && pills ? `<span class="chips">${pills}</span>` : ''}</span></button>
      ${out ? '' : `<span class="in-n mono">×${esc(n1(e.item.qty))}</span>`}</li>${open === e.i && !out ? editor(e) : ''}`;
  };
  const paint = () => {
    const y = dlg.scrollTop;
    if (stage === 'pick') {
      dlg.innerHTML = `<div class="dlg intake"><div class="dlg-head"><h2>Import a list</h2><button class="btn small" data-x="close">Close</button></div>
        <p class="note">A spreadsheet, a file or a note of what you own. You check it before anything is saved.</p>
        ${err ? `<p class="err" role="alert">${esc(err)}</p>` : ''}
        <label class="btn primary in-pick" for="in-file">${svg(FILE_ICON)}Choose a file</label>
        <input class="vh" id="in-file" type="file" accept=".xlsx,.csv,.tsv,.txt,.json,text/csv,text/plain,text/tab-separated-values,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">
        <p class="in-or mono">or paste it</p>
        <textarea id="in-text" rows="6" placeholder="One thing a line, or rows copied from a spreadsheet" aria-label="Paste a list here">${esc(pasted)}</textarea>
        <div class="actions"><button class="btn primary" data-x="read">Read it</button></div></div>`;
      return;
    }
    const t = IN.tally(entries), n = t.add + t.update, groups = IN.grouped(entries);
    const fig = (v, label, cls) => `<div${cls ? ` class="${cls}"` : ''}><b>${v}</b><span class="mono">${label}</span></div>`;
    dlg.innerHTML = `<div class="dlg intake"><div class="dlg-head"><h2>Check the list</h2><button class="btn small" data-x="back">Back</button></div>
      <div class="in-sum" role="img" aria-label="${t.add} to add. ${t.update} filled in. ${t.out} left out. ${t.ask} to confirm after.">${fig(t.add, 'to add')}${t.update ? fig(t.update, 'filled in') : ''}${fig(t.out, 'left out')}${fig(t.ask, 'to confirm', t.ask ? 'ask' : '')}</div>
      <details class="in-opts"${opts ? ' open' : ''}><summary data-x="opts"><span class="mono">Options</span><small>${privacy ? 'Order, serial and tracking numbers are left out' : 'Every number is kept as the list has it'}</small></summary>
        ${read.tables.length > 1 ? `<label class="f">The list to read<select id="in-table">${read.tables.map((x, i) => opt(i, `${x.name} (${x.rows.length})`, ti)).join('')}</select></label>` : ''}
        <label class="c"><input id="in-priv" type="checkbox"${privacy ? ' checked' : ''}><span>Leave out order, serial and tracking numbers</span></label>
        ${s.locations.length > 1 ? `<label class="f">Where the list is not sure, keep it at<select id="in-unsure">${s.locations.map(l => opt(l, l, unsureTo)).join('')}</select></label>` : ''}</details>
      ${groups.map(g => `<h3 class="sect gcap in-g">${svg(GEAR.CAP_ICON[g.id] || GEAR.CAP_ICON.other)}${esc(g.label)}<span>${g.entries.length}</span>${g.id === 'out' ? '' : `<button class="btn small" data-x="group" data-g="${g.id}">${g.entries.every(e => e.on) ? 'Untick' : 'Tick all'}</button>`}</h3>
        <ul class="rows in-rows">${g.entries.map(rowOf).join('')}</ul>`).join('')}
      <div class="actions in-go"><button class="btn primary" data-x="apply"${n && !busy ? '' : ' disabled'}>Import ${plural(n, 'item')}</button></div></div>`;
    dlg.scrollTop = y;
  };
  const apply = async () => {
    const todo = entries.filter(e => e.on && e.do !== 'out');
    if (!todo.length || busy) return;
    busy = true; paint();
    let added = 0, filled = 0, asks = 0, carried = 0;
    const ok = await guard(async () => {
      const tdy = today();
      for (const e of todo) {
        const f = e.item, sure = !e.ask.includes('qty'), cur = e.do === 'update' ? S.items.find(x => x.id === e.target && !x.deleted) : null;
        if (cur) {      // the piece logged before, without its name: it takes the name and the figures, and is never counted twice
          const had = C.num(cur.qty) || 0, q = Math.max(had, sure ? C.num(f.qty) || 0 : 0), bare = C.num(cur.cap) === null && f.cap !== null && f.cap !== undefined;
          await commit({ ...cur, ...(C.num(cur.holdsL) === null && f.holdsL ? { holdsL: f.holdsL } : {}), brand: cur.brand || f.brand, model: cur.model || f.model, notes: cur.notes || f.notes, cap: bare ? f.cap : cur.cap, basis: bare ? f.basis || '' : cur.basis || '', qty: round3(q) }, 'IMPORT', q - had);
          filled++; continue;
        }
        const it = blankItem({ ...f, qty: round3(C.num(f.qty) ?? 1), confirmed: sure });
        if (!sure) delete it.countedAt;
        if (C.isGear(it) || it.area === 'kit') it.tested = null;
        if (C.num(it.checkEveryMonths)) it.lastChecked = tdy;
        if (e.ask.length) { it.ask = e.ask.slice(); asks++; }
        await commit(it, 'IMPORT', it.qty); added++;
        if (e.split) {      // saved whole at its base, then shared out: so many to each other place, and one to each adult who carries it
          await applyMoves(e.split.moves.map(m => ({ id: it.id, qty: m.qty, to: m.to })));
          for (const op of e.split.ops) if (await carryIt(it.id, op)) carried++;
        } else if (e.op !== undefined) {      // one is carried, in its slot; any others stay with the gear at home
          const got = await carryIt(it.id, e.op), mine = got && got !== it.id ? live().find(z => z.id === got) : null;
          if (mine && (mine.ask || !mine.confirmed)) { const n = { ...mine, confirmed: true, countedAt: tdy }; delete n.ask; await commit(n, 'EDIT', 0); }
          if (got) carried++;
        }
      }
    });
    busy = false;
    if (!ok) return paint();
    dlg.close(); refresh();
    toast(`Imported ${plural(added + filled, 'item')}.${carried ? ` ${carried} carried.` : ''}`);
    if (asks && await ask(`${plural(asks, 'item')} came with a count or a place the list was not sure of. Check them now? They also wait under To do.`, 'Check them', false)) openConfirm();
    else if (location.hash !== '#gear') location.hash = '#gear';
  };
  openDlg(() => {
    paint();
    dlg.onclick = e => {
      const b = e.target.closest('[data-x]');
      if (!b) return;
      const x = b.dataset.x, i = Number(b.dataset.i);
      if (x === 'close') return dlg.close();
      if (x === 'back') { stage = 'pick'; err = ''; return paint(); }
      if (x === 'opts') { e.preventDefault(); opts = !opts; return paint(); }
      if (x === 'read') {
        pasted = $('#in-text', dlg).value;
        if (!pasted.trim()) { err = 'Choose a file, or paste your list into the box.'; return paint(); }
        err = '';
        const r = IN.readText(pasted);
        if (r.backup) { err = 'That is a backup of this app. Use Import a backup, under Settings.'; return paint(); }
        return take(r);
      }
      if (x === 'open') { open = open === i ? -1 : i; return paint(); }
      if (x === 'asnew') { (edits[i] || (edits[i] = {})).asNew = true; build(); open = i; return paint(); }
      if (x === 'split' || x === 'unsplit' || x === 'sless' || x === 'smore') {
        const en = entries.find(q => q.i === i), ed = edits[i] || (edits[i] = {});
        if (!en) return;
        // It starts from where the row stands: one on the person who carries it, the rest at its place.
        if (x === 'split') { const n = Math.max(1, Math.round(C.num(en.item.qty) || 1)); ed.split = en.op !== undefined ? { ['op:' + en.op]: 1, [homeLoc()]: n - 1, _from: homeLoc() } : { [en.item.location]: n, _from: en.item.location }; }
        else if (x === 'unsplit') delete ed.split;
        else if (ed.split) splitStep(ed.split, b.dataset.v, x === 'smore');
        build(); open = i; return paint();
      }
      if (x === 'group') {
        const mine = entries.filter(en => en.do !== 'out' && en.group === b.dataset.g), on = !mine.every(en => en.on);
        for (const en of mine) { (edits[en.i] || (edits[en.i] = {})).on = on; en.on = on; }
        return paint();
      }
      if (x === 'apply') return apply();
    };
    dlg.onchange = e => {
      const t = e.target;
      if (t.id === 'in-file') { const f = t.files && t.files[0]; t.value = ''; if (f) load(f); return; }
      if (stage !== 'review') return;
      if (t.id === 'in-priv') { privacy = t.checked; build(); return paint(); }
      if (t.id === 'in-unsure') { unsureTo = t.value; build(); return paint(); }
      if (t.id === 'in-table') { ti = Number(t.value) || 0; edits = {}; open = -1; build(); return paint(); }
      const i = Number(t.dataset.i);
      if (!entries.some(en => en.i === i)) return;
      const ed = edits[i] || (edits[i] = {});
      if (t.type === 'checkbox') ed.on = t.checked;
      else if (t.dataset.e === 'what') ed.value = t.value;
      else if (t.dataset.e === 'where') ed.loc = t.value;
      else if (t.dataset.e === 'qty') { const n = C.num(t.value); if (n === null || n < 0) return; ed.qty = round3(n); }
      else if (t.dataset.e === 'litres') { const n = C.num(t.value); if (n === null || n <= 0) return; ed.litres = round3(n); }
      const keep = open; build(); open = keep; paint();
    };
    if (file) load(file);
  });
}

/**
 * What came from a list with a count or a place it was not sure of: one screen to set what is wrong, then confirm the lot.
 * Each thing shows only what was in doubt. Later leaves a thing waiting, in To do.
 */
function openConfirm() {
  const list = toConfirm();
  if (!list.length) { toast('Nothing is waiting to be confirmed.'); return; }
  const locs = S.settings.locations, bags = bagLocs();
  const st = new Map(list.map(it => [it.id, { loc: it.location, qty: C.num(it.qty) || 0, litres: C.num(it.holdsL), later: false, split: false, parts: null }]));
  let busy = false;
  // A count that divides evenly over the grab bags may be one in each: two power banks, two bags.
  const each = x => (bags.length > 1 && x.qty >= bags.length && x.qty % bags.length === 0 ? x.qty / bags.length : 0);
  const paint = () => {
    const y = dlg.scrollTop, n = list.filter(it => !st.get(it.id).later).length;
    dlg.innerHTML = `<div class="dlg confirm"><div class="dlg-head"><h2>Confirm what came in</h2><button class="btn small" data-x="close">Close</button></div>
      <p class="note">The list was not sure about these. Set what is wrong, then confirm.</p>
      <ul class="rows">${list.map(it => { const x = st.get(it.id), a = askOf(it), per = each(x);
        return `<li class="cf${x.later ? ' off' : ''}" data-id="${esc(it.id)}"><div class="cf-h"><span class="thumb sm a-${esc(it.area)}">${it.area === 'kit' || GEAR.isGear(it) ? gearIcon(it) : areaIcon(it.area)}</span>
          <span class="row-text"><span class="nm">${esc(GEAR.isGear(it) ? GEAR.title(it) : it.name)}</span>${GEAR.isGear(it) && GEAR.identified(it) && it.name ? `<span class="mt">${esc(it.name)}</span>` : ''}</span>
          <button class="chip" data-x="later" aria-pressed="${x.later}">Later</button></div>
          ${x.parts ? splitHTML(x.parts, canCarry(it) && !isCarried(it) && !isWorn(it), '') : ''}
          ${a.includes('place') && !x.parts ? `<div class="chiprow" role="group" aria-label="Where it is kept">${locs.map(l => `<button class="chip" data-x="loc" data-v="${esc(l)}" aria-pressed="${!x.split && x.loc === l}">${esc(l)}</button>`).join('')}${canCarry(it) && !isCarried(it) && !isWorn(it) ? carryOpts().filter((_, k) => S.me === null || S.me >= adultsN() || S.me === k).map(([cv, cl]) => `<button class="chip" data-x="loc" data-v="${cv}" aria-pressed="${!x.split && x.loc === cv}">${esc(cl)}</button>`).join('') : ''}${per ? `<button class="chip" data-x="split" aria-pressed="${x.split}">${esc(n1(per))} in each bag</button>` : ''}${x.qty > 1 ? '<button class="chip" data-x="parts">Split…</button>' : ''}</div>` : ''}
          ${a.includes('qty') && !x.parts ? `<div class="cf-q"><span class="mono">How many</span><div class="jstepper"><button class="btn" type="button" data-x="less" aria-label="One fewer">−</button><b>${esc(n1(x.qty))}</b><button class="btn" type="button" data-x="more" aria-label="One more">+</button></div></div>` : ''}
          ${a.includes('litres') ? `<label class="cf-q"><span class="mono">Litres each</span><input class="cf-l" type="number" inputmode="decimal" min="0" step="any" value="${esc(val(x.litres))}" placeholder="?" aria-label="Litres one of them holds"></label>` : ''}</li>`; }).join('')}</ul>
      <div class="actions in-go"><button class="btn primary" data-x="confirm"${n && !busy ? '' : ' disabled'}>Confirm ${plural(n, 'item')}</button></div></div>`;
    dlg.scrollTop = y;
  };
  openDlg(() => {
    paint();
    dlg.onclick = async e => {
      const b = e.target.closest('[data-x]');
      if (!b) return;
      const x = b.dataset.x, row = b.closest('.cf'), v = row ? st.get(row.dataset.id) : null;
      if (x === 'close') return dlg.close();
      if (v && x === 'later') v.later = !v.later;
      else if (v && x === 'loc') { v.loc = b.dataset.v; v.split = false; v.later = false; }
      else if (v && x === 'split') { v.split = !v.split; v.later = false; }
      else if (v && x === 'parts') { v.parts = (from => ({ [from]: Math.max(1, Math.round(v.qty)), _from: from }))(v.loc && carryOp(v.loc) === null ? v.loc : homeLoc()); v.split = false; v.later = false; }
      else if (v && x === 'unsplit') v.parts = null;
      else if (v && v.parts && (x === 'sless' || x === 'smore')) { splitStep(v.parts, b.dataset.v, x === 'smore'); v.later = false; }
      else if (v && (x === 'less' || x === 'more')) { v.qty = Math.max(0, round3(v.qty + (x === 'more' ? 1 : -1))); v.later = false; if (!each(v)) v.split = false; }
      else if (x === 'confirm' && !busy) {
        busy = true; paint();
        let done = 0, left = 0;
        const ok = await guard(async () => {
          const tdy = today();
          for (const it of list) {
            const c = st.get(it.id), a = askOf(it), cur = S.items.find(o => o.id === it.id && !o.deleted);
            if (c.later || !cur) continue;
            const next = { ...cur }, had = C.num(cur.qty) || 0;
            // Litres left empty stay asked for: nothing is guessed.
            if (a.includes('litres') && c.litres !== null && c.litres > 0) next.holdsL = round3(c.litres);
            if (a.includes('litres') && !(C.num(next.holdsL) > 0)) next.ask = ['litres']; else delete next.ask;
            if (a.includes('qty')) { next.qty = round3(c.qty); next.confirmed = true; next.countedAt = tdy; }
            const P = a.includes('place') && c.parts ? splitPlan(c.parts, canCarry(cur) && !isCarried(cur) && !isWorn(cur)) : null;
            if (P && P.total > 0) {      // split by hand: the steppers are the count and the places
              Object.assign(next, { qty: P.total, location: P.base, confirmed: true, countedAt: tdy });
              await commit(next, 'EDIT', P.total - had);
              await applyMoves(P.moves.map(m => ({ id: next.id, qty: m.qty, to: m.to })));
              for (const o of P.ops) await carryIt(next.id, o);
              if (next.ask) left++; else done++;
              continue;
            }
            const split = a.includes('place') && c.split && each({ qty: C.num(next.qty) || 0 }), op = a.includes('place') && !split ? carryOp(c.loc) : null;
            if (a.includes('place')) next.location = split ? bags[0] : op !== null ? homeLoc() : c.loc;
            await commit(next, 'EDIT', (C.num(next.qty) || 0) - had);
            if (op !== null && canCarry(next)) await carryIt(next.id, op);
            if (split) await applyMoves(bags.slice(1).map(to => ({ id: next.id, qty: split, to })));
            if (next.ask) left++; else done++;
          }
        });
        busy = false;
        if (!ok) return paint();
        dlg.close(); refresh(); toast(`Confirmed ${plural(done, 'item')}.${left ? ` ${left} still ${left === 1 ? 'needs' : 'need'} the litres.` : ''}`);
        return;
      } else return;
      paint();
    };
    dlg.oninput = e => { const row = e.target.closest('.cf'), v = row && e.target.classList.contains('cf-l') ? st.get(row.dataset.id) : null; if (v) { v.litres = C.num(e.target.value); v.later = false; } };
  });
}

// ---------- backup ----------
/**
 * Saves a backup file. With a passphrase the whole of it is locked (js/vault.js): the file can be moved by any means and opened
 * only with the passphrase, which is kept nowhere. Without one it is plain JSON, as before.
 */
async function exportBackup(withPhotos, pass) {
  const data = { app: 'prep', format: 1, exportedAt: nowISO(), deviceId: S.deviceId, settings: S.settings, scenarios: S.scenarios, items: S.items, events: S.events };
  if (withPhotos) {
    const photos = await DB.all('photos');
    data.photos = [];
    for (const p of photos) data.photos.push({ id: p.id, itemId: p.itemId, at: p.at, dataUrl: await blobToDataURL(p.blob) });
  }
  const locked = pass !== undefined && pass !== null;
  download(locked ? await VA.wrap(data, pass, today()) : JSON.stringify(data), `prep-backup-${today()}${locked ? '.locked' : ''}.json`, 'application/json');
  S.lastBackupAt = nowISO();
  await DB.put('meta', S.lastBackupAt, 'lastBackupAt');
  refresh();
  toast(locked ? 'Locked backup saved to your downloads. Keep the passphrase: there is no way round it.' : 'Backup saved to your downloads.');
}
/** The button for a locked backup: the passphrase typed in Settings, checked before anything is made. */
async function exportLocked() {
  const inp = $('#b-pass'), box = $('#b-err'), pass = inp ? inp.value : '', photos = !!($('#b-photos') && $('#b-photos').checked);
  const say = m => { if (box) box.innerHTML = m ? `<div class="banner bad"><span>${esc(m)}</span></div>` : ''; };
  if (!VA.passOk(pass)) { say(`Type a passphrase of ${VA.PASS_MIN} characters or more. It locks the file.`); if (inp) inp.focus(); return; }
  say('');
  try { await exportBackup(photos, pass); }
  catch (e) { if (e instanceof VA.VaultError) { say(e.userMessage); return; } throw e; }
}

async function importBackup(file) {
  PAY.base = null;      // a backup brought in is not something done: the next reading starts afresh
  let data;
  try { data = JSON.parse(await file.text()); } catch (e) { data = null; }
  // A locked backup is opened first, on this phone, with the passphrase it was made with. From there it is a backup like any other.
  if (VA.isSealed(data)) {
    const sealed = data;
    data = await askPass(`This backup is locked${sealed.madeAt ? `. It was made on ${fdate(sealed.madeAt)}` : ''}. Type its passphrase to open it.`, 'Open', p => VA.unwrap(sealed, p));
    if (data === undefined) return;
  }
  if (!data || data.app !== 'prep' || !Array.isArray(data.items)) {
    if (data && typeof data === 'object' && await ask('That file is not a Prep backup. Read it as a list of things you own?', 'Read it', false)) openIntake(file);
    else if (!data || typeof data !== 'object') toast('That file is not a Prep backup.');
    return;
  }
  const fresh = live().length === 0;
  const local = new Map(S.items.map(i => [i.id, i]));
  const incoming = data.items.filter(i => i && typeof i.id === 'string' && typeof i.area === 'string');
  const writeItems = [];
  let added = 0, updated = 0;
  for (const it of incoming) {
    const cur = local.get(it.id);
    if (!cur) { added++; writeItems.push(it); local.set(it.id, it); }
    else if (String(it.updatedAt || '') > String(cur.updatedAt || '')) { updated++; writeItems.push(it); local.set(it.id, it); }
  }
  const seen = new Set(S.events.map(e => e.id));
  const newEvents = (Array.isArray(data.events) ? data.events : []).filter(e => e && typeof e.id === 'string' && !seen.has(e.id));
  const kept = incoming.length - added - updated;
  const yes = await ask(`This backup has ${plural(incoming.length, 'item')}: ${added} new, ${updated} newer than yours, ${kept} already up to date, plus ${newEvents.length} new log ${newEvents.length === 1 ? 'entry' : 'entries'}. ` +
    (fresh ? 'Its household settings and scenarios will be used.' : 'Your own settings and scenarios stay as they are.') + ' Nothing of yours is deleted.', 'Import', false);
  if (!yes) return;
  const ok = await guard(async () => {
    // Quantities follow the log: an item's quantity is the sum of its entries.
    const allEvents = S.events.concat(newEvents);
    const sums = new Map();
    for (const e of allEvents) sums.set(e.itemId, (sums.get(e.itemId) || 0) + (C.num(e.delta) || 0));
    const fix = [];
    for (const it of local.values()) {
      if (!sums.has(it.id)) continue;
      const q = Math.max(0, round3(sums.get(it.id)));
      if (q !== it.qty && !it.deleted) { it.qty = q; fix.push(it); }
    }
    const items = writeItems.concat(fix.filter(i => !writeItems.includes(i)));
    await DB.putAll(newEvents.map(e => ['events', e]).concat(items.map(i => ['items', i])));
    if (fresh && data.settings && typeof data.settings === 'object') { S.settings = withDefaults(data.settings); await saveSettings(); }
    const scns = (Array.isArray(data.scenarios) ? data.scenarios : []).filter(x => x && typeof x.id === 'string' && typeof x.name === 'string');
    if (fresh && scns.length) { S.scenarios = scns; await saveScenarios(); }
    if (Array.isArray(data.photos)) {
      const have = new Set((await DB.all('photos')).map(p => p.id));
      for (const p of data.photos) {
        if (!p || have.has(p.id) || typeof p.dataUrl !== 'string' || !p.dataUrl.startsWith('data:image/')) continue;
        await DB.put('photos', { id: p.id, itemId: p.itemId, at: p.at, blob: dataURLToBlob(p.dataUrl) });
      }
    }
    await load();
  });
  if (ok) { refresh(); toast(`Imported: ${added} new, ${updated} updated.`); keepStorage(); scheduleSync(); }
}

// ---------- page events ----------
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !pilBox.hidden) closePillars(true); });
// "Look it up" on a piece's grade, wherever the grade is shown: the sheet it sits in closes, and Gear intel opens with its list.
document.addEventListener('click', e => { if (!e.target.closest('[data-grade="intel"]')) return; e.preventDefault(); e.stopPropagation(); if (dlg.open) dlg.close(); openIntel(false); }, true);
document.addEventListener('click', async e => {
  // The pillars close on a tap anywhere else, and on a tap on one of them: that tap then does what the pillar does.
  if (!pilBox.hidden && !e.target.closest('[data-act="pillars"]') && (!pilBox.contains(e.target) || e.target.closest('#pil [data-act]'))) closePillars();
  const j = e.target.closest('[data-jump]');
  if (j) { const [k, v] = j.dataset.jump.split('='); Object.assign(S.f, { q: '', area: '', loc: '', st: '' }); S.f[k] = v || ''; return; }
  const b = e.target.closest('[data-act]');
  if (!b || dlg.contains(b) || askDlg.contains(b)) return;
  const act = b.dataset.act, id = b.dataset.id;
  try { switch (act) {
    case 'add': if (S.view === 'supplies' && S.f.area === 'health') openHealthItem(null); else openItem(null); break;
    case 'edit': openItem(id); break;
    case 'use': if (isHealth(S.items.find(x => x.id === id))) openHealthItem(id); else openUse(id); break;
    case 'checked': markChecked(id); break;
    case 'todo-go': {
      const m = todoModel(), x = [...m.gaps, ...m.bags, ...m.finds, ...m.flags, ...m.off].find(y => y.key === b.dataset.k);
      if (!x) break;
      if (x.kind === 'gap') {
        // Something for the bags starts out in a bag, with the photo-first form unchanged.
        if (x.g.where === 'away' && x.g.locations.length && S.settings.locations.includes(x.g.locations[0])) S.lastLoc = x.g.locations[0];
        if (x.g.key === 'water:wash' || x.g.key === 'water:flush') openItem(null, { area: 'water', type: 'washing' }); else openItem(null, null, x.g.need);
      }
      else if (x.f.act === 'confirm') openConfirm();
      else if (x.f.item) openItem(null, x.f.item);
      else { const qid = x.f.qid || (x.key.startsWith('flag:') ? x.key.split(':')[1] : ''), at = JN.stepOf(qid); if (HOLD_QS.includes(qid)) openHold(); else if (at) openJourney(at, { chapter: JN.chapterOf(qid) || undefined }); else openSituation(x.f.step); }
      break;
    }
    case 'todo-later': {
      const v = await choose('Put this off, or hide it? Either way it stays in the list at the bottom of To do, where you can bring it back.', [['7', 'Put off for a week'], ['30', 'Put off for a month'], ['hide', 'Hide it']]);
      if (!v) break;
      await todoOff(b.dataset.k, v === 'hide' ? 'hide' : TD.dayAfter(today(), Number(v)));
      toast(v === 'hide' ? 'Hidden. It is at the bottom of To do.' : 'Put off. It comes back by itself.');
      break;
    }
    case 'todo-back': await todoOff(b.dataset.k, ''); break;
    case 'journey': openJourney(b.dataset.v || undefined, b.dataset.v && b.dataset.v !== 'done' ? { solo: true } : undefined); break;      // one screen, from State or a pillar: on its own
    case 'compass': await toggleCompass(); break;
    case 'levels': { const sys = e.target.closest('[data-sys]'); if (e.target.closest('[data-north]')) await toggleCompass(); else if (sys) openSystem(sys.dataset.sys); else if (journeyState().finished) openLevels(); else openJourney(); break; }
    case 'monitor': openMonitor(b.dataset.v === 'edit'); break;
    case 'overwatch': openOverwatch(); break;
    case 'explain': openExplain(b.dataset.v || ''); break;
    case 'ladder': openLevels(); break;
    case 'thing': openThing(b.dataset.v); break;
    case 'places': openPlaces(); break;
    case 'keep': openKeep(); break;
    case 'feedback': await guard(sendFeedback); break;
    case 'intake': openIntake(); break;
    case 'ways': openWays(b.dataset.v || ''); break;
    case 'loadout': goAct('loadout:' + (b.dataset.v || '')); break;
    case 'pillars': if (pilBox.hidden) openPillars(); else closePillars(true); break;
    case 'go': if (location.hash === b.dataset.v) { render(); main.scrollTop = 0; } else location.hash = b.dataset.v; break;
    case 'op-pick': S.op.i = Number(b.dataset.v) || 0; render(); break;
    case 'op-thing': openSlot(b.dataset.v, S.op.i ?? 0); break;
    case 'lo-fill': openLoFill(b.dataset.v !== undefined ? Number(b.dataset.v) : S.op.i ?? S.me ?? 0); break;
    case 'op-view': S.op.view = b.dataset.v === 'field' ? 'field' : 'armoury'; render(); break;
    case 'op-full': S.op.full = b.dataset.v === '1'; try { localStorage.setItem(OPFULL_KEY, S.op.full ? '1' : '0'); } catch (e) { /* the choice lasts while the app is open */ } render(); break;
    case 'lo-date': {      // from To do: the slot whose date it is, on its operator's page, in the field view
      const [k, thing] = String(b.dataset.v || '').split(':');
      S.op.i = Math.max(0, Math.min(adultsN() - 1, Number(k) || 0)); S.op.view = 'field';
      if (S.view !== 'operator') location.hash = '#operator';
      openSlot(thing, S.op.i);
      break;
    }
    case 'op-fix': {      // the one thing to do about a piece that needs a look: a check is noted today, a date is given anew where it lives
      const v = String(b.dataset.v || ''), kind = v.slice(0, v.indexOf(':')), id = v.slice(v.indexOf(':') + 1), it = live().find(z => z.id === id);
      if (kind === 'tick') openSlot(id, S.op.i ?? 0);
      else if (it && kind === 'check') { if (await guard(() => commit({ ...it, lastChecked: today() }, 'CHECK', 0))) { S.op.flash = it.lo; refresh(); toast(`${pieceTitle(it)}: ${isBank(it) ? 'charged' : 'checked'} today.`); } }
      else if (it) openItem(id);
      break;
    }
    case 'pay-done': PAY.card = null; payOverHide(); render(); break;
    case 'pay-home': payOverHide(); if (S.view === 'ready') { render(); main.scrollTop = 0; } else location.hash = '#ready'; break;      // Home, with what changed lit: the card goes with it
    case 'op-off': { const it = live().find(x => x.id === id); if (it) { const n = { ...it }; delete n.op; delete n.lo; delete n.rung; if (await guard(() => commit(n, 'EDIT', 0))) refresh(); } break; }
    case 'op-me': S.me = S.me === S.op.i ? null : S.op.i; await guard(() => (S.me === null ? DB.del('meta', 'me') : DB.put('meta', S.me, 'me'))); render(); break;
    case 'proof': goAct('proof:' + (b.dataset.v || '')); break;
    case 'gloc': S.f.gloc = b.dataset.v; render(); break;
    case 'sloc': S.f.loc = b.dataset.v; render(); break;
    case 'poweruse': openPowerUse(); break;
    case 'hold': openHold(); break;
    case 'reserve': openReserve(); break;
    case 'fit': openFit(); break;
    case 'cards': openCards(); break;
    case 'plan-view': openPlanView(); break;
    case 'watch': openWatch(); break;
    case 'watch-on': await watchOn(); break;
    case 'board':      // water, food and power have a page of their own; any other board opens above the list
      if (['water', 'food', 'power'].includes(b.dataset.v)) { location.hash = '#' + b.dataset.v; break; }
      Object.assign(S.f, { area: b.dataset.v, loc: '', q: '', st: '' }); if (S.view === 'supplies') { render(); main.scrollTop = 0; } else location.hash = '#supplies'; break;
    case 'wp-items': toList('water'); break;
    case 'wp-part': openWaterPart(b.dataset.v); break;
    case 'hp-part': openHealthPart(b.dataset.v); break;
    case 'hp-why': openHealthWhy(carePillar()); break;
    case 'hp-count': openJourney('needs', { solo: true }); break;
    case 'hp-items': toList('health'); break;
    case 'wp-posture': S.wp.posture = WT.POSTURES.some(p => p[0] === b.dataset.v) ? b.dataset.v : 'basic'; render(); break;
    case 'wp-ask': openSituation(SIT.SECTIONS.findIndex(x => x.id === (b.dataset.v === 'toilet' ? 'toilet' : 'water')) + 1); break;
    case 'tp-next': { if (!TP_NAME[S.view]) break; const n = tpNext(S.view, threeNow(S.view), tpFirst(S.view)); if (n) { if (n.run) n.run(); else tpGo(n.go); } break; }
    case 'tp-list': openTpList(S.view, b.dataset.v); break;
    case 'tp-go': tpGo(b.dataset.v); break;
    case 'tp-items': toList(b.dataset.v); break;
    case 'tp-gear': toGear(b.dataset.v); break;
    case 'ld-toggle': { const id = b.dataset.v; if (LOADS.off.has(id)) LOADS.off.delete(id); else LOADS.off.add(id); render(); break; }
    case 'ld-reset': LOADS.off.clear(); render(); break;
    case 'ld-target': if (LD.TARGETS.some(t => t.id === b.dataset.v)) { LOADS.target = b.dataset.v; render(); } break;
    case 'ld-sky': if (LD.SKIES.some(k => k[0] === b.dataset.v)) { LOADS.sky = b.dataset.v; render(); } break;
    case 'ld-edit': openPowerUse({ dev: b.dataset.v }); break;
    case 'ld-add': if (b.dataset.v) openPowerUse({ add: b.dataset.v }); else openPowerUse(); break;
    case 'ld-idle': openPowerUse({ idle: true }); break;
    case 'ld-sun': openPowerUse({ sun: true }); break;
    case 'pt-meds': { const s = S.settings, sit = s.situation = s.situation || {}; sit.answers = { ...(sit.answers || {}), petMeds: b.dataset.v === 'yes' ? 'yes' : 'no' }; if (await guard(saveSettings)) refresh(); break; }
    case 'sh-beds': shelterBeds(Number(b.dataset.v) || 0); break;
    case 'sh-nights': shelterNights(b.dataset.v); break;
    case 'food-room': {      // the room long-life food is kept in: cooled, not cooled, or asked again
      const v = b.dataset.v;
      if (v === 'yes' || v === 'no') S.settings.foodCool = v; else delete S.settings.foodCool;
      if (await guard(saveSettings)) { refresh(); const room = C.foodRoom(S.settings); if (v) toast(v === 'yes' ? 'Noted. The dates on your long-life food stand.' : room.warm ? 'Noted. In a warm room it is due sooner: the new days are under To do.' : 'Noted.'); }
      break; }
    case 'gearstep': openJourney('g-' + b.dataset.v, { chapter: 45 }); break;
    case 'gcap': S.f.gcap = S.f.gcap === b.dataset.v ? '' : b.dataset.v; render(); break;      // a tile of All gear: show only that area, and tap again for all
    case 'gearadd': openJourney('g-' + b.dataset.v, { chapter: 45, solo: true }); break;      // one area's picker on its own: no steps, and Done
    case 'chapter': openJourney(undefined, { chapter: Number(b.dataset.v) }); break;
    case 'mission': openMission(b.dataset.k); break;
    case 'mission-go': { const m = missionsAll().find(x => x.key === b.dataset.k); if (m) goAct(m.c.act, m.key); break; }
    case 'mission-skip': await skipMission(b.dataset.k); break;
    case 'skin': {
      try { if (b.dataset.v) localStorage.setItem('prep.skin', 'tac'); else localStorage.removeItem('prep.skin'); } catch (e) { /* storage blocked: the look lasts until the app is closed */ }
      applySkin(); render();
      toast(b.dataset.v ? 'SHTF look: black and still, to spare the battery. It comes on by itself in Live mode.' : isLive() || S.lowBattery ? 'The SHTF look stays on while Live mode is on or the battery is low.' : 'Prep season look.');
      break;
    }
    case 'live-go': {
      const home = S.scenarios.filter(x => x.place !== 'away');
      const v = await choose('What is happening? Pick the closest. You can change what is working once it has started.', home.map(x => [x.id, x.name]).concat([['other', 'Something else']]));
      if (v) await startLive(v === 'other' ? null : S.scenarios.find(x => x.id === v));
      break;
    }
    case 'live-set': {
      const k = b.dataset.k, v = k === 'tap' ? b.dataset.v : b.dataset.v === 'true';
      if (S.live.state[k] === v) break;
      S.live = { ...S.live, state: { ...S.live.state, [k]: v }, since: { ...S.live.since, [k]: nowISO() } };
      await guard(saveLive); refresh(); break;
    }
    case 'live-step': {
      const st = liveCtx().todo.find(x => x.key === b.dataset.k);
      if (!st) break;
      if (st.act === 'fill') { openFill(); break; }
      await guard(async () => {
        // The heater's water only counts once it has been drained into containers, which is what ticking this says.
        const hl = C.num(((S.settings.situation || {}).answers || {}).heaterL) || 0;
        if (st.key === 'heater' && hl > 0) await addLitres('filled', 'Water from the heater', hl, homeLoc());
        await tickStep(st.key, true);
      });
      refresh(); break;
    }
    case 'live-undo': await guard(() => tickStep(b.dataset.k, false)); refresh(); break;
    case 'live-use': openUseDay(); break;
    case 'live-end': openEndLive(); break;
    case 'after-clear': delete S.settings.after; await guard(saveSettings); refresh(); break;
    case 'fig-reset': { const box = $('#' + id); if (box) { const to = figBase(id).v; box.value = to === null ? '' : String(to); b.closest('[data-fig]').innerHTML = figNote(id, box.value) + ' Tap Save to keep it.'; } break; }
    case 'scn': openScenario(id); break;
    case 'scn-new': openScenarioEdit(null); break;
    case 'meals': openMeals(); break;
    case 'advise': openAdvisor(b.dataset.v); break;
    case 'orphans': openOrphans(); break;
    case 'situation': openSituation(b.dataset.v === 'end' ? 999 : b.dataset.v === 'people' ? 1 : 0); break;
    case 'about': openSituation(1, b.dataset.v || 'home'); break;
    case 'sync-now': b.disabled = true; if (await syncNow()) toast('Synced.'); else toast(syncText()); render(); break;
    case 'sync-code': S.sync.show = !S.sync.show; render(); break;
    case 'sync-copy':
      try { await navigator.clipboard.writeText(S.sync.code); toast('Code copied.'); } catch (x) { const t = $('#y-show'); if (t) { t.focus(); t.select(); } toast('Select the code and copy it.'); }
      break;
    case 'sync-join': {
      const code = ($('#y-code').value || '').replace(/\s+/g, '');
      if (!SY.parseCode(code)) { toast('That is not a complete Prep code.'); break; }
      b.disabled = true;
      if (await syncEnable(code, false)) toast('Joined. This device is now in sync.');
      break;
    }
    case 'sync-start': {
      const url = SY.cleanUrl($('#y-url').value);
      if (!url) { toast('Enter the relay address, starting with https://'); break; }
      b.disabled = true;
      if (await syncEnable(SY.makeCode(url), true, ($('#y-key').value || '').trim())) toast('Syncing is on. Enter the code on your other devices.'); else if (S.sync.code) toast(syncText());
      break;
    }
    case 'sync-stop':
      if (await ask('Stop syncing on this device? Your data stays here. The other devices carry on.', 'Stop', false)) { await guard(syncDisable); toast('Syncing is off on this device.'); }
      break;
    case 'sync-rotate': {
      if (!(await ask('Change the code? The copy on the relay is erased and a new code is made. Every other device stops syncing until you enter the new code on it.', 'Change the code', true))) break;
      const p = SY.parseCode(S.sync.code);
      if (!p) break;
      b.disabled = true;
      // The new household is started first and the old copy erased only once that worked, so a relay that asks for its password cannot leave you with neither.
      const fresh = SY.makeCode(p.url), key = (await DB.get('meta', 'relayKey')) || '';
      try {
        const nk = await SY.deriveKeys(SY.parseCode(fresh).secret); await SY.post(p.url, '/v1/sync', { hh: nk.hh, auth: nk.auth, since: 0, create: true, ...(key ? { key } : {}), push: [] });
        const k = await SY.deriveKeys(p.secret); await SY.post(p.url, '/v1/wipe', { hh: k.hh, auth: k.auth });
      } catch (x) { toast(x && x.code === 'key' ? 'This relay now needs its password to make a new code. Stop syncing, then start again with the password.' : x && x.userMessage ? x.userMessage : 'Could not reach the relay.'); render(); break; }
      if (await syncEnable(fresh, true, key)) toast('New code made. Enter it on your other devices.');
      break;
    }
    case 'area': S.f.area = b.dataset.v; render(); break;
    case 'filters': S.f.open = !(S.f.open || S.f.loc || S.f.st || (S.f.sort && S.f.sort !== 'due')); if (!S.f.open) Object.assign(S.f, { loc: '', st: '', sort: 'due' }); render(); break;
    case 'posture':        // the food ration follows the posture; rationLevel is kept in step for devices on an older version
      Object.assign(S.settings, { posture: b.dataset.v, rationLevel: b.dataset.v === 'bare' ? 'survival' : 'standard' }); await guard(saveSettings); render(); break;
    case 'backup': await guard(() => exportBackup($('#b-photos').checked)); break;
    case 'backup-lock': await guard(exportLocked); break;
    case 'csv': download(C.foodCSV(S.items, S.settings, today()), `food-inventory-${today()}.csv`, 'text/csv'); toast('Food list saved to your downloads.'); break;
    case 'key-remove':
      if (await ask('Remove the API key from this phone?', 'Remove', true)) { await guard(keyForget); render(); toast('Key removed.'); }
      break;
    case 'key-protect': { const k = $('#k-keep'); if (k) { k.value = 'pass'; k.dispatchEvent(new Event('change', { bubbles: true })); const p = $('#k-pass'); if (p) p.focus(); } break; }
    case 'key-unlock': {
      const pass = ($('#k-open') || {}).value || '';
      if (!pass) { toast('Type your passphrase.'); break; }
      b.disabled = true; b.textContent = 'Unlocking…';
      try { const key = await KS.open(S.keyBox, pass); S.apiKey = key; sesKeySet(key); render(); toast('Key unlocked until the app is closed.'); }
      catch (x) { b.disabled = false; b.textContent = 'Unlock'; toast(x && x.userMessage ? x.userMessage : 'That did not open the key.'); }
      break; }
    case 'key-test':
      b.disabled = true; b.textContent = 'Testing…';
      try { if ((await viaBrain('test', { chars: 60, confirmed: true }, () => testKey(S.apiKey, S.settings.apiModel))) !== undefined) toast('The key works.'); } catch (x) { toast(x && x.userMessage ? x.userMessage : 'The test failed.'); }
      render(); break;
    case 'install': if (S.installEvt) { S.installEvt.prompt(); S.installEvt = null; render(); } break;
    case 'update': b.disabled = true; await checkUpdate(true); b.disabled = false; break;
    case 'force-update': b.disabled = true; b.textContent = 'Getting it…'; await forceRefresh(); break;
    case 'apply-update': applyUpdate(); break;
    case 'reload': location.reload(); break;
  } } catch (x) { oops(x); }
});

main.addEventListener('input', e => {
  if (e.target.dataset.f === 'q') { S.f.q = e.target.value; render(); return; }
  const fig = FIGS[e.target.id] && main.querySelector(`[data-fig="${e.target.id}"]`);
  if (fig) fig.innerHTML = figNote(e.target.id, e.target.value);
});

main.addEventListener('change', e => {
  if (e.target.id === 'k-keep') {      // how the key is kept: show what that way needs
    const v = e.target.value, why = $('#k-keep-why'), pf = $('#k-pass-f'), cf = $('#k-plain-f');
    if (why) why.textContent = (KS.KEEPS.find(k => k[0] === v) || KS.KEEPS[0])[2];
    if (pf) pf.hidden = v !== 'pass'; if (cf) cf.hidden = v !== 'plain';
    return;
  }
  if (e.target.id === 'op-name' || e.target.id === 'op-bag') {
    const st = S.settings, n = Math.max(1, Math.round(C.num(st.adults) || 1)), at = Math.max(0, Math.min(n - 1, S.op.i ?? 0)), key = e.target.id === 'op-name' ? 'opNames' : 'opBags';
    // A name is the operator's own word; a bag is one of the household's grab bags, '' for none, and null while nobody has said.
    const all = Array.from({ length: n }, (_, k) => { const v = (st[key] || [])[k]; return typeof v === 'string' ? v : key === 'opNames' ? '' : null; });
    all[at] = key === 'opNames' ? e.target.value.trim().slice(0, 24) : e.target.value;
    st[key] = all; guard(saveSettings).then(ok => { if (ok) refresh(); });
    return;
  }
  const f = e.target.dataset.f;
  if (f && f !== 'q') { S.f[f] = e.target.value; render(); return; }
  if (e.target.id === 'b-file' && e.target.files && e.target.files[0]) { const file = e.target.files[0]; e.target.value = ''; importBackup(file); }
  if (e.target.id === 'lv-days' && isLive()) {
    const n = Math.max(1, Math.round(C.num(e.target.value) || 1));
    S.live = { ...S.live, days: n, daysAt: nowISO() };
    guard(saveLive).then(refresh);
  }
});

main.addEventListener('submit', async e => {
  e.preventDefault();
  const g = id => C.num($('#' + id).value);
  if (e.target.id === 'set-form') {
    const lines = id => $('#' + id).value.split('\n').map(x => x.trim()).filter(Boolean);
    let locs = lines('s-locs'), cats = lines('s-fcats');
    const usedL = [...new Set(live().map(i => i.location).filter(Boolean))].filter(x => !locs.includes(x));
    const usedC = [...new Set(live().filter(i => i.area === 'food').map(i => i.category).filter(Boolean))].filter(x => !cats.includes(x));
    let moved = 0;
    if (usedL.length && locs.length) {
      // A removed location that still holds items: ask where those items go, then move them.
      const map = await askRehome(usedL, locs);
      if (map) {
        const ok = await guard(async () => {
          for (const it of live().filter(i => map[i.location])) { await commit({ ...it, location: map[it.location] }, 'MOVE', 0); moved++; }
          S.scenarios = S.scenarios.map(x => (Array.isArray(x.locations) ? { ...x, locations: x.locations.filter(l => !map[l]) } : x));
          await saveScenarios();
        });
        if (!ok) return;
        usedL.length = 0;
      }
    }
    if (usedL.length || usedC.length) { locs = locs.concat(usedL); cats = cats.concat(usedC); toast('Kept because items still use them: ' + usedL.concat(usedC).join(', ')); }
    else if (moved) toast(`Location removed. ${plural(moved, 'item')} moved.`);
    Object.assign(S.settings, {
      kcalSurvival: g('s-ksurv') || 1600, kcalStandard: g('s-kstd') || 2100, kcalActive: g('s-kact') || 2700, proteinPerDay: g('s-prot') ?? 0,
      drinkL: g('s-drink') ?? 3, drinkHotL: g('s-drinkhot') ?? 4, drinkMoveL: g('s-drinkmove'), washBareL: g('s-wbare') ?? 2, washBasicL: g('s-wbasic') ?? 5, washComfortL: g('s-wcomf') ?? 12, reserveDays: g('s-reserve') ?? 1, waterAlertDays: g('s-walert') ?? 2,
      petWaterEach: g('s-petw') ?? 0, flameMinPerDay: g('s-flame'), flameSet: g('s-flame') !== null, phones: g('s-phones') === null ? null : Math.max(0, Math.round(g('s-phones'))), phoneWh: g('s-phonewh') ?? 18, otherWh: g('s-otherwh') ?? 10, boilMinPerL: g('s-boil') ?? 4, noResupplyDays: Math.round(g('s-noshop') ?? 3), gasMaxG: g('s-gasmax') === null ? null : Math.max(0, Math.round(g('s-gasmax'))),
      oilCap: Math.min(0.95, (g('s-oil') ?? 0) / 100), sweetCap: Math.min(0.95, (g('s-sweet') ?? 0) / 100),
      eatFirstDays: Math.round(g('s-eat') ?? 90), soonDays: Math.round(g('s-soon') ?? 180), bagMaxG: g('s-bagg') ?? 500, bagMaxL: g('s-bagl') ?? 1.5, bagMinKcal100: g('s-bagk') ?? 300,
      proteinLimits: $('#s-protlim').checked, countExpired: $('#s-expired').checked, bagReserve: $('#s-bagres').checked ? true : S.settings.bagReserve == null ? null : false,
      storeL: g('s-store') === null ? undefined : Math.round(g('s-store')),
      locations: locs.length ? locs : DEFAULT_SETTINGS.locations.slice(), foodCategories: cats.length ? cats : DEFAULT_SETTINGS.foodCategories.slice(),
    });
    if (await guard(saveSettings)) { refresh(); if (!usedL.length && !usedC.length && !moved) toast('Saved.'); }
  } else if (e.target.id === 'key-form') {
    const key = $('#k-key').value.trim();
    S.settings.apiModel = $('#k-model').value;
    S.settings.packDates = $('#k-dates').value || null;
    // The key: a new one, or the one in use kept another way. Nothing is stored unless it was chosen: the default lasts this session.
    const keep = ($('#k-keep') || {}).value || 'session', pass = ($('#k-pass') || {}).value || '', was = keyMode(), use = key || S.apiKey;
    const moved = !!key || keep !== KS.keepOf(was) || (keep === 'pass' && !!pass);
    if (moved && !use) { toast(was === 'locked' ? 'Unlock the key first, or paste a new one.' : 'Paste a key first.'); return; }
    if (moved && keep === 'pass' && !KS.passOk(pass)) { toast(pass ? `Use a passphrase of ${KS.PASS_MIN} characters or more.` : 'Type a passphrase to lock the key with.'); return; }
    if (moved && keep === 'plain' && !($('#k-plain-ok') || {}).checked) { toast('Tick the box to store the key unencrypted, or choose another way to keep it.'); return; }
    const ok = await guard(async () => { await saveSettings(); if (moved) await keyKeep(use, keep, pass); });
    if (ok) {
      render();
      if (!key) toast(moved ? (keep === 'pass' ? 'Key locked with your passphrase.' : keep === 'plain' ? 'Key stored unencrypted on this phone.' : 'Key kept for this session only.') : 'Saved.');
      else {
        toast('Key saved. Testing it…');
        try { if ((await viaBrain('test', { chars: 60, confirmed: true }, () => testKey(S.apiKey, S.settings.apiModel))) !== undefined) toast('Key saved and working.'); }
        catch (x) { toast('Key saved, but the test failed. ' + (x && x.userMessage ? x.userMessage : 'Check your connection and tap Test.')); }
      }
    }
  }
});

window.addEventListener('hashchange', route);
// Supplies from the bar is the whole list: an area a pillar's page had filtered it to is cleared, with the way back to that page.
$('#nav').addEventListener('click', e => { if (!e.target.closest('a[href="#supplies"]')) return; S.f.area = ''; S.f.from = ''; if (S.view === 'supplies') { render(); main.scrollTop = 0; } });
const net = () => { $('#net').hidden = navigator.onLine; };
window.addEventListener('online', net);
window.addEventListener('online', () => scheduleSync(500));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  scheduleSync(500);
  if (S.view === 'ready') maybeSky();
  // An installed app can sit open for days. Coming back to it is the moment to look for a new version, and to take one that is waiting.
  if (S.updateReady) maybeApply(); else if (Date.now() - UP.checkedAt > 10 * 60000) checkUpdate(false);
});
window.addEventListener('online', () => { if (Date.now() - UP.checkedAt > 60000) checkUpdate(false); });
setInterval(() => { if (document.visibilityState === 'visible' && !dlg.open) scheduleSync(0); }, 60000);
window.addEventListener('offline', net);
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); S.installEvt = e; if (S.view === 'more') render(); });

// ---------- staying up to date ----------
// The service worker keeps a copy of the app on the device and fetches a new one when the files change.
// Three things make sure no device is left behind: the app looks for a new version whenever it comes back to the
// front, it takes a waiting version by itself when nothing is being typed, and if the usual way fails it can
// fetch the new files directly.
const UP = { checkedAt: 0, server: '', err: '', force: false, startedAt: Date.now(), hooked: false };

async function registerSW() {
  if (!('serviceWorker' in navigator)) { UP.err = 'unsupported'; return; }
  try {
    const reg = await navigator.serviceWorker.register('./sw.js');
    S.swReg = reg; UP.err = '';
    const ready = () => { S.updateReady = true; UP.force = false; renderBanner(); if (Date.now() - UP.startedAt < 20000) maybeApply(); };   // just opened: take it now
    const watch = w => { if (w) w.addEventListener('statechange', () => {
      if (w.state === 'installed' && navigator.serviceWorker.controller) ready();
      else if (w.state === 'redundant') offerDirect();      // the new copy did not install, for example a file would not download
    }); };
    if (reg.waiting && navigator.serviceWorker.controller) ready();
    watch(reg.installing);
    reg.addEventListener('updatefound', () => watch(reg.installing));
    if (!UP.hooked) { UP.hooked = true; navigator.serviceWorker.addEventListener('controllerchange', () => { if (S.updateRequested) location.reload(); }); }
  } catch (e) { UP.err = (e && e.message) || 'could not start'; }   // the app still works without offline support
}

function applyUpdate() {
  S.updateRequested = true;
  try { sessionStorage.setItem('prep.updatedFrom', APP_VERSION); } catch (e) { /* ignore */ }
  if (S.swReg && S.swReg.waiting) S.swReg.waiting.postMessage('skipWaiting'); else location.reload();
}

/** Takes a waiting version without being asked, but never while something is open or being typed. */
function maybeApply() {
  if (!S.updateReady || S.updateRequested || dlg.open || askDlg.open || document.visibilityState !== 'visible') return;
  const el = document.activeElement;
  if (el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)) return;
  applyUpdate();
}

/** Whether version a ("1.19.2") is later than b. A copy never steps back to an older version the server may briefly report. */
function isNewer(a, b) {
  const x = String(a || '').split('.').map(Number), y = String(b || '').split('.').map(Number);
  if (!a || x.some(Number.isNaN)) return false;
  for (let i = 0; i < Math.max(x.length, y.length); i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); }
  return false;
}

/** Looks for a newer version. Quiet unless asked for by hand. */
async function checkUpdate(manual) {
  if (!navigator.onLine) { if (manual) toast('You are offline. It will check again when you are connected.'); return; }
  UP.checkedAt = Date.now();
  if (!S.swReg) await registerSW();                       // a start that failed is tried again
  let server = '';
  try { const r = await fetch('./version.json?t=' + Date.now(), { cache: 'no-store' }); if (r.ok) server = String((await r.json()).app || ''); } catch (e) { /* not reachable */ }
  UP.server = server;
  if (S.swReg) { try { await S.swReg.update(); } catch (e) { /* offline, or the script could not be fetched */ } }
  const newer = isNewer(server, APP_VERSION), reg = S.swReg;
  if (S.updateReady || (reg && reg.waiting && navigator.serviceWorker.controller)) { S.updateReady = true; renderBanner(); if (manual) toast('A new version is ready.'); return; }
  if (reg && reg.installing) {
    if (manual) toast(`Version ${server || 'new'} is downloading. It will be offered in a moment.`);
    setTimeout(offerDirect, 60000);                       // a download that hangs is not waited on for ever
    return;
  }
  if (newer) { offerDirect(); if (manual) toast(`Version ${server} is out. Tap Get it at the top.`); return; }   // the usual way did not pick it up
  if (manual) toast(server ? `You have the latest version, ${APP_VERSION}.` : 'Could not reach the server to check. Try again with a better connection.');
}

/** Offers the direct way when the server has a newer version and no downloaded copy of it is waiting. */
function offerDirect() {
  if (S.updateReady || !isNewer(UP.server, APP_VERSION) || (S.swReg && S.swReg.waiting)) return;
  UP.force = true; renderBanner();
}

const refetch = list => Promise.all(list.map(u => fetch(u, { cache: 'reload' }).catch(() => null)));

/**
 * The direct way: drop the old offline copy, fetch the new files past every cache, and start again. Data is not touched.
 * While the old offline copy still answers for this page, nothing fetched here reaches the browser's own store, and the next start
 * would load the old files from it again. So a page that has an offline copy starts again without it first, and fetches then (see start).
 */
async function forceRefresh() {
  let list = [];
  try {
    const text = await (await fetch('./sw.js?t=' + Date.now(), { cache: 'no-store' })).text();
    list = JSON.parse('[' + ((text.match(/const FILES = \[(.*?)\];/s) || [])[1] || '') + ']');
  } catch (e) { /* handled below */ }
  if (!list.length) { toast('Could not reach the server. Nothing was changed. Try again with a better connection.'); renderBanner(); return; }   // never drop the offline copy with nothing to replace it
  const controlled = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
  try { if ('serviceWorker' in navigator) for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister(); } catch (e) { /* ignore */ }
  try { if (window.caches) for (const k of await caches.keys()) if (k.startsWith('prep-')) await caches.delete(k); } catch (e) { /* ignore */ }
  try { sessionStorage.setItem('prep.updatedFrom', APP_VERSION); } catch (e) { /* ignore */ }
  let later = false;
  if (controlled) { try { sessionStorage.setItem('prep.refetch', JSON.stringify(list)); later = true; } catch (e) { /* no session storage: fetch here, which is better than nothing */ } }
  if (!later) await refetch(list);
  location.reload();
}

// ---------- start ----------
/**
 * Puts gear that holds water on its tile, once: a piece typed in as "other" whose name says it is a can, a bucket, a bottle or
 * a bladder, and a storage bladder that an import filed with the bottles. Only then is it asked its litres and counted.
 */
/**
 * Gear put where it belongs, once (1.83). Spare batteries feed whatever takes them, so they are power, not light. What is used up to
 * stay clean (bags, soap, wipes, paper) is a supply under Health, not gear. A piece with no kind is sorted by its own name. A fact
 * an earlier lookup wrote into the notes is taken out of them where the piece now keeps it as a field, and the facts a piece's own
 * name states are filled in where they are empty. Nothing the household typed is changed.
 */
async function settleGear() {
  for (const it of live().filter(i => GEAR.isGear(i) || i.area === 'kit')) {
    let next = null;
    if (it.area === 'kit' && it.type === 'light' && it.kind === 'batteries') next = { ...it, type: 'power' };
    else if (it.area === 'kit' && it.type === 'hygiene' && GEAR.USED_UP[it.kind]) { next = { ...it, area: 'hygiene', type: GEAR.USED_UP[it.kind], category: '', cap: null, confirmed: true }; for (const k of ['kind', 'tested', 'spec', 'rung', 'op', 'intelAt']) delete next[k]; }
    else if (it.area === 'kit' && (!it.kind || it.kind === 'other')) {
      const c = IN.classify(String(it.name || ''), String(it.model || ''), '');
      if (c && c.set && c.set.area === 'kit' && c.set.kind && (c.set.type === it.type || !GEAR.CAP_IDS.includes(it.type))) next = { ...it, type: c.set.type, kind: c.set.kind };
    }
    let b = next || it;
    if (b.area !== 'hygiene') {
      const notes = GI.tidyNotes(b);
      if (notes !== String(b.notes || '')) b = next = { ...b, notes };
      const add = Object.fromEntries(Object.entries(FX.readText(b, [b.name, b.model].join(' ')).spec).filter(([k]) => !FX.filled(b, k)));
      if (Object.keys(add).length) next = { ...b, spec: { ...(b.spec || {}), ...add } };
    }
    if (next) await commit(next, 'EDIT', 0);
  }
  PAY.dirty = false;      // a tidy-up, not something the household did
}
async function settleHolders() {
  const HOLD = ['k:water:jerry', 'k:water:bucket', 'k:water:bottle'];
  for (const it of live().filter(i => i.area === 'kit' && (!i.kind || i.kind === 'other' || (i.type === 'water' && i.kind === 'bottle' && /\bbladders?\b|\bwater bags?\b/i.test(String(i.name || '')))))) {
    const c = IN.classify(String(it.name || ''), String(it.model || ''), '');
    if (!c || !HOLD.includes(c.value) || (it.type === c.set.type && it.kind === c.set.kind)) continue;
    const l = C.num(it.holdsL) > 0 ? null : IN.figures(c.value, String(it.name || '')).holdsL;      // "20 L" in its name is its size
    await commit({ ...it, type: c.set.type, kind: c.set.kind, ...(l > 0 ? { holdsL: l } : {}) }, 'EDIT', 0);
  }
  PAY.dirty = false;      // a tidy-up, not something the household did
}
async function start() {
  // The second half of the direct update: this start has no offline copy in the way, so the new files are fetched for real, then loaded.
  let again = null;
  try { again = JSON.parse(sessionStorage.getItem('prep.refetch') || 'null'); sessionStorage.removeItem('prep.refetch'); } catch (e) { /* ignore */ }
  if (Array.isArray(again) && again.length && !(navigator.serviceWorker && navigator.serviceWorker.controller)) {
    main.innerHTML = '<div class="empty"><p>Getting the new version…</p></div>';
    await refetch(again); location.reload(); return;
  }
  net();
  try {
    await load();
    if (navigator.storage && navigator.storage.persisted) { try { S.persisted = await navigator.storage.persisted(); } catch (e) { /* ignore */ } }
  } catch (e) {
    console.error(e);
    S.error = 'This browser would not open the app\'s storage. Private or incognito windows often block it. Open the app in a normal window.';
  }
  { const a = settleJourney(), b = settleLadder(), c = settleSaid(), d = settleLoads(), e = settlePlaces(); if (a || b || c || d || e) guard(saveSettings); }
  if (!S.error) await guard(settleHolders);
  if (!S.error) await guard(settleGear);
  route(); renderBanner();
  try { if (payOn() && !S.error) { PAY.base = paySnap(); PAY.dirty = false; } } catch (e) { /* the first save takes the reading instead */ }
  if (compassWanted()) compassStart(false).then(ok => { if (ok) compassPaint(); });      // kept on from last time; an iPhone waits for a tap
  try { if (!S.error && S.view === 'ready' && journeyCtx().fresh && !sessionStorage.getItem('prep.noauto')) openJourney(); } catch (e) { /* the card on Home still offers it */ }
  try { const from = sessionStorage.getItem('prep.updatedFrom'); if (from) { sessionStorage.removeItem('prep.updatedFrom'); if (from !== APP_VERSION) toast(`Updated to version ${APP_VERSION}.`); } } catch (e) { /* ignore */ }
  try {
    if (navigator.getBattery) navigator.getBattery().then(bt => {
      const chk = () => { const low = !bt.charging && bt.level <= 0.2; if (low !== !!S.lowBattery) { S.lowBattery = low; render(); } };
      bt.addEventListener('levelchange', chk); bt.addEventListener('chargingchange', chk); chk();
    }).catch(() => {});
  } catch (e) { /* no battery report on this browser */ }
  registerSW().then(() => setTimeout(() => checkUpdate(false), 4000));
  scheduleSync(800);
}
start().catch(e => { main.innerHTML = '<div class="wrap">' + crashCard(e, 'start') + '</div>'; });
