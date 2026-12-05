// Feedback: where a report goes, and the one line that goes with it.
// Pure: no DOM, no storage, no network. The line names the app's version and build and the kind of phone and browser, and nothing
// about the household: no item, no place, no answer, no number of people.
//
// The address is one constant (FEEDBACK_URL in defaults.js). It can be:
//   an email address, or mailto:…   → opens the phone's mail app with the line under an empty message
//   an https link to a form         → opens the form; where the link holds {v}, the line is put there (a form's pre-filled field)
// Anything else is not used, and with no address there is no button.

const enc = encodeURIComponent;
const EMAIL = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/;

/** The kind of device and browser, in a few plain words, from a user-agent string. Never the string itself. */
export function device(ua) {
  const u = String(ua || '');
  const os = /iPhone|iPod/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac OS X|Macintosh/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : 'Unknown device';
  const br = /Edg\//.test(u) ? 'Edge' : /Firefox\/|FxiOS/.test(u) ? 'Firefox' : /CriOS|Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'a browser';
  return `${os}, ${br}`;
}
/** The line a report carries: "Prep 1.96.3 · build 80e6ea9638d2 · iPhone, Safari · installed". */
export const about = ({ version, build, ua, installed } = {}) => [`Prep ${version || '?'}`, build ? `build ${build}` : '', device(ua), installed ? 'installed' : 'in the browser'].filter(Boolean).join(' · ');
/** Whether an address can be used at all. */
export const usable = target => !!link(target, '');
/**
 * Where to send someone: { kind: 'mail' | 'form', href, filled } or null when there is no usable address.
 * filled: the line is already in the link (a mail body, or a form link with {v}); when it is not, the app offers to copy it.
 */
export function link(target, line) {
  const t = String(target || '').trim(), info = String(line || '');
  if (!t) return null;
  const addr = /^mailto:/i.test(t) ? t.slice(7).split('?')[0] : t;
  if (EMAIL.test(addr)) return { kind: 'mail', href: `mailto:${addr}?subject=${enc('Prep feedback')}&body=${enc('\n\n\n' + info)}`, filled: true };
  // A pre-filled form link copied from a browser has the mark encoded (%7Bv%7D): both spellings are taken.
  if (/^https:\/\/[^\s<>"']+$/i.test(t)) { const u = t.replace(/%7Bv%7D/gi, '{v}'); return { kind: 'form', href: u.split('{v}').join(enc(info)), filled: u.includes('{v}') }; }
  return null;
}
