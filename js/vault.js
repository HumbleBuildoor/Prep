// A backup file locked with a passphrase.
// Pure but for Web Crypto, like keystore.js, whose lock it reuses: PBKDF2-SHA256 (600,000 rounds) to an AES-GCM key, with a fresh
// salt and nonce for every file. Nothing here touches the network or storage: a backup is made, moved and opened with no connection.
//
// The file is JSON, so it goes through the same Import button as a plain backup:
//   { app: 'prep', format: 1, sealed: true, madeAt, box: { v, rounds, salt, iv, ct } }
// Everything the household owns is inside the box. Outside it there is only the day the file was made.
// The passphrase is not in the file and is kept nowhere: without it the file cannot be opened, by anyone.

import { seal, open, isBox, passOk, PASS_MIN, KeyError } from './keystore.js';

export { passOk, PASS_MIN };
export class VaultError extends Error { constructor(code, userMessage) { super(userMessage); this.code = code; this.userMessage = userMessage; } }

/** Whether a parsed file is a locked Prep backup. */
export const isSealed = d => !!d && typeof d === 'object' && d.app === 'prep' && d.sealed === true && isBox(d.box);

/** Locks a backup (any value that JSON can hold) with a passphrase. Returns the text of the file. */
export async function wrap(data, pass, madeAt, rounds) {
  if (!passOk(pass)) throw new VaultError('short', `Use a passphrase of ${PASS_MIN} characters or more.`);
  let box;
  try { box = await seal(JSON.stringify(data), pass, rounds); }
  catch (e) { throw new VaultError(e instanceof KeyError ? e.code : 'fail', e instanceof KeyError && e.code === 'nocrypto' ? 'This browser cannot lock a file. Save the backup without a passphrase, and keep it somewhere safe.' : 'The backup could not be locked.'); }
  return JSON.stringify({ app: 'prep', format: 1, sealed: true, madeAt: madeAt || '', box });
}

/** Opens a locked backup with its passphrase and returns what was put in. A wrong passphrase, or a file that was changed, is refused. */
export async function unwrap(file, pass) {
  if (!isSealed(file)) throw new VaultError('nofile', 'That file is not a locked Prep backup.');
  let text;
  try { text = await open(file.box, pass); }
  catch (e) { throw new VaultError(e instanceof KeyError && e.code === 'nocrypto' ? 'nocrypto' : 'pass', e instanceof KeyError && e.code === 'nocrypto' ? 'This browser cannot open a locked file.' : 'That passphrase does not open this backup.'); }
  try { return JSON.parse(text); } catch (e) { throw new VaultError('broken', 'The backup opened, but what is inside cannot be read.'); }
}
