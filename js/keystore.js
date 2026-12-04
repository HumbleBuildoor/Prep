// Where the online AI's key is kept. By default it is held for this session only: it is gone when the app is closed. A household
// that wants it kept can lock it with a passphrase, and then only the locked form is stored. Keeping it unencrypted on the phone
// is a choice made on purpose, with a warning. The key itself never goes into a backup, and never to the relay.
//
// No DOM and no storage here: the app passes in what it read and stores what comes back. The crypto is the platform's own
// (Web Crypto): PBKDF2 with SHA-256 stretches the passphrase, AES-GCM locks the key and proves the passphrase on opening.

/** How many rounds stretch a passphrase. Slow on purpose: each guess at the passphrase costs this much work. */
export const ROUNDS = 600000;
/** The shortest passphrase the app takes. */
export const PASS_MIN = 8;
export const passOk = p => typeof p === 'string' && p.length >= PASS_MIN;

const subtle = () => { const c = globalThis.crypto; if (!c || !c.subtle) throw new KeyError('nocrypto', 'This browser cannot lock a key. Keep it for this session only.'); return c.subtle; };
const b64 = bytes => { let s = ''; for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b); return btoa(s); };
const unb64 = str => Uint8Array.from(atob(String(str || '')), ch => ch.charCodeAt(0));

export class KeyError extends Error { constructor(code, userMessage) { super(userMessage); this.code = code; this.userMessage = userMessage; } }

async function derive(pass, salt, rounds) {
  const base = await subtle().importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

/** Locks a key with a passphrase. Returns the box to store: { v, rounds, salt, iv, ct }, all text. The key is not in it in any readable form. */
export async function seal(key, pass, rounds = ROUNDS) {
  if (!key) throw new KeyError('nokey', 'There is no key to lock.');
  if (!passOk(pass)) throw new KeyError('short', `Use a passphrase of ${PASS_MIN} characters or more.`);
  const salt = globalThis.crypto.getRandomValues(new Uint8Array(16)), iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv }, await derive(pass, salt, rounds), new TextEncoder().encode(key));
  return { v: 1, rounds, salt: b64(salt), iv: b64(iv), ct: b64(ct) };
}

/** Opens a box with its passphrase and returns the key. A wrong passphrase, or a box that was changed, is refused. */
export async function open(box, pass) {
  if (!isBox(box)) throw new KeyError('nobox', 'No locked key is stored on this phone.');
  try {
    const pt = await subtle().decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, await derive(String(pass || ''), unb64(box.salt), box.rounds), unb64(box.ct));
    return new TextDecoder().decode(pt);
  } catch (e) {
    if (e instanceof KeyError) throw e;
    throw new KeyError('pass', 'That passphrase does not open the key.');
  }
}

export const isBox = b => !!b && typeof b === 'object' && b.v === 1 && Number.isInteger(b.rounds) && b.rounds >= 1000 && typeof b.salt === 'string' && typeof b.iv === 'string' && typeof b.ct === 'string' && b.ct.length > 0;

/**
 * Where the key stands, from what is stored: plain (an unencrypted key on the phone), box (a locked one), ses (one held for this session).
 *   none     no key anywhere
 *   session  held for this session only
 *   locked   a locked key is stored, and it has not been opened in this session
 *   open     a locked key is stored, and it is open for this session
 *   plain    stored unencrypted on the phone
 */
export function modeOf({ plain, box, ses } = {}) {
  if (plain) return 'plain';
  if (isBox(box)) return ses ? 'open' : 'locked';
  return ses ? 'session' : 'none';
}
/** The key the app may use right now, or '' when there is none or it is locked. */
export const keyOf = ({ plain, ses } = {}) => plain || ses || '';
/** What the settings say about each state, in a few words. `end` is the last four characters of the key in use. */
export function say(mode, end) {
  const k = end ? `Key ends ${end}` : 'Key';
  return { none: 'No key', session: `${k} · this session only`, locked: 'Locked · needs your passphrase', open: `${k} · locked with your passphrase, open now`, plain: `${k} · saved unencrypted on this phone` }[mode] || 'No key';
}
/** How a key may be kept, for the form: [id, label, what it means]. */
export const KEEPS = [
  ['session', 'For this session only', 'Gone when the app is closed. You paste it again next time.'],
  ['pass', 'On this phone, locked with a passphrase', 'Only the locked form is stored. You type the passphrase once each time the app is opened.'],
  ['plain', 'On this phone, unencrypted', 'Anything that can read this app’s data on this phone can read the key. Use a key with a low spend limit.'],
];
/** The way a mode keeps its key, for the form's starting choice. */
export const keepOf = mode => (mode === 'plain' ? 'plain' : mode === 'open' || mode === 'locked' ? 'pass' : 'session');
