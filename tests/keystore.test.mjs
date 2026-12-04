import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../js/keystore.js';

const KEY = 'sk-test-0000000000000000000000000000-abcd';      // made up

test('a key locked with a passphrase opens only with that passphrase, and the box holds nothing readable', async () => {
  const box = await K.seal(KEY, 'correct horse battery', 2000);      // few rounds, to keep the test quick
  assert.equal(K.isBox(box), true); assert.deepEqual(Object.keys(box).sort(), ['ct', 'iv', 'rounds', 'salt', 'v']);
  assert.ok(!JSON.stringify(box).includes(KEY) && !JSON.stringify(box).includes('abcd') && !atob(box.ct).includes('sk-test'));
  assert.equal(await K.open(box, 'correct horse battery'), KEY);
  await assert.rejects(K.open(box, 'correct horse batterx'), e => e.code === 'pass' && /does not open/.test(e.userMessage));
  await assert.rejects(K.open({ ...box, ct: box.ct.slice(0, -4) + 'AAAA' }, 'correct horse battery'), e => e.code === 'pass');      // a box that was changed is refused
  await assert.rejects(K.open(null, 'x'), e => e.code === 'nobox');
  const again = await K.seal(KEY, 'correct horse battery', 2000);
  assert.notEqual(again.salt, box.salt); assert.notEqual(again.ct, box.ct);      // a fresh salt and nonce every time
});

test('the passphrase is stretched hard by default, and a short one is refused', async () => {
  assert.ok(K.ROUNDS >= 300000);
  assert.equal(K.passOk('1234567'), false); assert.equal(K.passOk('12345678'), true); assert.equal(K.passOk(null), false);
  await assert.rejects(K.seal(KEY, 'short', 2000), e => e.code === 'short');
  await assert.rejects(K.seal('', 'long enough pass', 2000), e => e.code === 'nokey');
});

test('where the key stands: session only by default, never plain unless it was stored so', () => {
  const box = { v: 1, rounds: 2000, salt: 'YQ==', iv: 'YQ==', ct: 'YQ==' };
  assert.equal(K.modeOf({}), 'none'); assert.equal(K.modeOf(), 'none');
  assert.equal(K.modeOf({ ses: KEY }), 'session');
  assert.equal(K.modeOf({ box }), 'locked'); assert.equal(K.modeOf({ box, ses: KEY }), 'open');
  assert.equal(K.modeOf({ plain: KEY }), 'plain'); assert.equal(K.modeOf({ plain: KEY, box, ses: KEY }), 'plain');
  assert.equal(K.modeOf({ box: { v: 2 } }), 'none');      // a box the app does not know is not a key
  assert.equal(K.keyOf({ box }), ''); assert.equal(K.keyOf({ ses: KEY }), KEY); assert.equal(K.keyOf({ plain: KEY }), KEY);
  assert.equal(K.KEEPS[0][0], 'session');      // the first choice, and the one the form starts on
  assert.deepEqual(['none', 'session', 'locked', 'open', 'plain'].map(K.keepOf), ['session', 'session', 'pass', 'pass', 'plain']);
  assert.equal(K.say('session', 'abcd'), 'Key ends abcd · this session only'); assert.equal(K.say('locked'), 'Locked · needs your passphrase');
  assert.ok(K.say('plain', 'abcd').includes('unencrypted')); assert.equal(K.say('none'), 'No key');
});
