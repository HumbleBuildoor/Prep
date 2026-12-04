import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../js/vault.js';

// a made-up household: nothing here is anyone's real data
const DATA = { app: 'prep', format: 1, exportedAt: '2026-01-02T03:04:05.000Z', settings: { adults: 2, locations: ['Home', 'Bag 1'] },
  items: [{ id: 'a1', area: 'water', name: 'Water 10 L', qty: 3, location: 'Home' }, { id: 'b2', area: 'food', name: 'Rice 1 kg — ‘étagère’ 米', qty: 2, location: 'Bag 1' }], events: [{ id: 'e1', itemId: 'a1', delta: 3 }] };
const PASS = 'correct horse battery', FAST = 1000;      // few rounds here only to keep the tests quick: the app uses keystore's own

test('a backup locked with a passphrase comes back whole, to the last character', async () => {
  const text = await V.wrap(DATA, PASS, '2026-01-02', FAST), file = JSON.parse(text);
  assert.equal(V.isSealed(file), true);
  assert.deepEqual(await V.unwrap(file, PASS), DATA);
});

test('nothing of the household is readable in the file: only the app, the format and the day', async () => {
  const text = await V.wrap(DATA, PASS, '2026-01-02', FAST), file = JSON.parse(text);
  assert.deepEqual(Object.keys(file).sort(), ['app', 'box', 'format', 'madeAt', 'sealed']);
  for (const word of ['Water', 'Rice', 'Home', 'Bag 1', 'items', 'settings', 'adults', PASS]) assert.equal(text.includes(word), false, word);
});

test('a wrong passphrase, or a file that was changed, is refused and says so', async () => {
  const file = JSON.parse(await V.wrap(DATA, PASS, '', FAST));
  await assert.rejects(V.unwrap(file, 'wrong horse battery'), e => e instanceof V.VaultError && e.code === 'pass' && e.userMessage === 'That passphrase does not open this backup.');
  const ct = file.box.ct, bent = { ...file, box: { ...file.box, ct: (ct[0] === 'A' ? 'B' : 'A') + ct.slice(1) } };
  await assert.rejects(V.unwrap(bent, PASS), e => e.code === 'pass');
  await assert.rejects(V.unwrap(DATA, PASS), e => e.code === 'nofile');
});

test('a short passphrase is not taken, and every file is locked afresh', async () => {
  await assert.rejects(V.wrap(DATA, 'short', '', FAST), e => e instanceof V.VaultError && e.code === 'short');
  const a = JSON.parse(await V.wrap(DATA, PASS, '', FAST)), b = JSON.parse(await V.wrap(DATA, PASS, '', FAST));
  assert.notEqual(a.box.salt, b.box.salt); assert.notEqual(a.box.iv, b.box.iv); assert.notEqual(a.box.ct, b.box.ct);
  assert.equal(JSON.parse(await V.wrap(DATA, PASS)).box.rounds, 600000);
});

test('a plain backup and other files are not taken for a locked one', () => {
  for (const d of [DATA, null, 'x', [], { app: 'prep', sealed: true }, { app: 'other', sealed: true, box: { v: 1, rounds: 600000, salt: 'a', iv: 'b', ct: 'c' } }]) assert.equal(V.isSealed(d), false);
});
