import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { RELAY_URL } from '../js/defaults.js';

test('no relay is built in: a new install starts blank, and no source file names a personal relay', () => {
  assert.equal(RELAY_URL, '');
  const dir = new URL('../js/', import.meta.url);
  for (const f of readdirSync(dir).filter(n => n.endsWith('.js'))) {
    const hits = (readFileSync(new URL(f, dir), 'utf8').match(/https:\/\/[a-z0-9.-]+\.workers\.dev/gi) || []).filter(u => !/your-name/.test(u));
    assert.deepEqual(hits, [], f);      // only the placeholder that shows the shape of an address
  }
});
