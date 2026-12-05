import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from '../js/feedback.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';

test('the line names the version, the build and the kind of phone, and nothing else', () => {
  assert.equal(F.about({ version: '1.96.3', build: 'abc123', ua: IPHONE, installed: true }), 'Prep 1.96.3 · build abc123 · iPhone, Safari · installed');
  assert.equal(F.about({ version: '1.96.3', build: '', ua: ANDROID, installed: false }), 'Prep 1.96.3 · Android, Chrome · in the browser');
  assert.equal(F.device(''), 'Unknown device, a browser');
  assert.equal(F.about({ version: '1.96.3', ua: IPHONE }).includes('OS 18_1'), false);      // never the raw string
});

test('an email opens the mail app with the line under an empty message', () => {
  const L = F.link('beta@example.org', 'Prep 1.96.3 · iPhone, Safari');
  assert.equal(L.kind, 'mail'); assert.equal(L.filled, true);
  assert.equal(L.href, 'mailto:beta@example.org?subject=Prep%20feedback&body=%0A%0A%0APrep%201.96.3%20%C2%B7%20iPhone%2C%20Safari');
  assert.equal(F.link('mailto:beta@example.org', 'x').href.startsWith('mailto:beta@example.org?subject='), true);
});

test('a form link opens as it is, and takes the line where it holds {v}', () => {
  const plain = F.link('https://forms.example.org/f/abc', 'Prep 1.96.3');
  assert.deepEqual(plain, { kind: 'form', href: 'https://forms.example.org/f/abc', filled: false });
  const pre = F.link('https://forms.example.org/f/abc?entry.1={v}', 'Prep 1.96.3 · build x');
  assert.deepEqual(pre, { kind: 'form', href: 'https://forms.example.org/f/abc?entry.1=Prep%201.96.3%20%C2%B7%20build%20x', filled: true });
});

test('no address, or one that is not an email or an https link, gives no button', () => {
  for (const t of ['', '   ', null, undefined, '[INSERT GOOGLE FORM URL OR FEEDBACK EMAIL]', 'http://forms.example.org/f', 'javascript:alert(1)', 'not an address', 'https://a b']) { assert.equal(F.link(t, 'x'), null, String(t)); assert.equal(F.usable(t), false); }
  assert.equal(F.usable('https://forms.example.org/f'), true);
});

test('a pre-filled link copied with its mark encoded is filled the same way', () => {
  const L = F.link('https://forms.example.org/f/abc?usp=pp_url&entry.1=%7Bv%7D', 'Prep 1.96.5 · build x');
  assert.deepEqual(L, { kind: 'form', href: 'https://forms.example.org/f/abc?usp=pp_url&entry.1=Prep%201.96.5%20%C2%B7%20build%20x', filled: true });
});

test('the app has a feedback address, it is an https form, and it takes the version line', async () => {
  const { FEEDBACK_URL } = await import('../js/defaults.js'), L = F.link(FEEDBACK_URL, 'Prep X');
  assert.equal(L.kind, 'form'); assert.equal(L.filled, true); assert.equal(L.href.endsWith('=Prep%20X'), true); assert.equal(L.href.includes('{v}'), false);
});
