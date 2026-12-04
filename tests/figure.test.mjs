import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import * as FIG from '../js/figure.js';
import { BODY } from '../js/body.js';
import { GLYPH, GLYPH_BY } from '../js/glyphs.js';
import * as L from '../js/loadout.js';
import { SOURCES } from '../js/defaults.js';

const root = new URL('..', import.meta.url).pathname;

test('each build has a picture, an outline, and every zone with a place for its leader line', () => {
  assert.deepEqual(Object.keys(BODY).sort(), ['f', 'm', 'n']);
  for (const [k, B] of Object.entries(BODY)) {
    assert.equal(B.src, `img/body-${k}.webp`);
    assert.equal(existsSync(root + B.src), true, B.src);
    assert.equal(statSync(root + B.src).size < 40000, true, B.src + ' stays small: it is kept on every phone');
    const [x, y, w, h] = B.img;
    assert.equal(Math.abs(x + w / 2) < .01 && y === 0 && h > FIG.SOLE && w > 2 * B.half, true, k);       // the picture is centred and holds the whole body
    assert.equal(/^M[-\d. ]+L/.test(B.sil) && B.sil.endsWith('Z'), true, k);
    assert.deepEqual(Object.keys(B.zones).sort(), [...FIG.ZONES].sort(), k);
    for (const z of FIG.ZONES) {
      assert.equal(B.zones[z].length > 40 && B.zones[z].endsWith('Z'), true, k + ' ' + z);
      const [ax, ay] = B.at[z];
      assert.equal(Math.abs(ax) <= B.half && ay >= FIG.TOP && ay <= FIG.SOLE, true, k + ' ' + z);
      assert.equal(['head', 'eyes', 'back', 'torso', 'hands'].includes(z) ? ax < 0 : ax > 0, true, k + ' ' + z);   // the side of the page its slot sits on
    }
    assert.equal(B.at.head[1] < B.at.eyes[1] && B.at.eyes[1] < B.at.face[1] && B.at.face[1] < B.at.neck[1] && B.at.neck[1] < B.at.torso[1] && B.at.torso[1] < B.at.wrist[1] && B.at.hands[1] < B.at.feet[1], true, k);
  }
  assert.equal(BODY.m.half > BODY.n.half && BODY.n.half > BODY.f.half, true);                    // the builds differ, and the neutral one lies between
});

test('the figure is drawn for a person’s own build', () => {
  assert.equal(FIG.buildOf('m'), 'm'); assert.equal(FIG.buildOf('f'), 'f');
  assert.equal(FIG.buildOf(''), 'n'); assert.equal(FIG.buildOf(undefined), 'n'); assert.equal(FIG.buildOf('x'), 'n');
  assert.equal(FIG.figure({ build: 'f' }).svg.includes('href="img/body-f.webp"'), true);
  assert.equal(FIG.figure({ build: 'nobody' }).svg.includes('href="img/body-n.webp"'), true);
  assert.equal(FIG.figure().svg.includes('href="img/body-n.webp"'), true);
  assert.equal(FIG.figure({ build: 'm' }).at, BODY.m.at);
});

test('a zone that carries a piece is lit, and everything else is dimmed', () => {
  const none = FIG.figure({ build: 'm' }).svg;
  assert.equal((none.match(/class="fg-zone/g) || []).length, 0);
  assert.equal((none.match(/fill="#000"/g) || []).length, 0);                 // nothing is cut out of the dimming
  assert.equal(none.includes('class="fg-dim"') && none.includes('class="fg-out"') && none.includes('mask="url(#fg-m)"'), true);
  const some = FIG.figure({ build: 'm', lit: { head: 's-full', feet: 's-full', torso: '', nowhere: 's-full' }, id: 'op 1' }).svg;
  assert.deepEqual([...some.matchAll(/data-zone="(\w+)"/g)].map(m => m[1]), ['head', 'feet']);
  assert.equal((some.match(/fill="#000"/g) || []).length, 2);
  assert.equal(some.includes('id="fg-op1"') && some.includes('mask="url(#fg-op1)"'), true);      // the id is made safe
  assert.equal(some.includes(`d="${BODY.m.zones.head}"`), true);
  assert.equal(/undefined|NaN/.test(some), false);
  const order = FIG.figure({ build: 'n', lit: Object.fromEntries(FIG.ZONES.map(z => [z, 's-full'])) }).svg;
  assert.deepEqual([...order.matchAll(/data-zone="(\w+)"/g)].map(m => m[1]), FIG.ZONES);          // a strap over the torso, a hand over a sleeve
});

test('the zone being looked at is marked, lit or not', () => {
  assert.equal(FIG.figure({ build: 'm', lit: { head: 's-full' }, sel: 'head' }).svg.includes('class="fg-zone s-full sel" data-zone="head"'), true);
  const empty = FIG.figure({ build: 'm', lit: { head: 's-full' }, sel: 'hands' }).svg;
  assert.equal(empty.includes('class="fg-zone s-empty sel" data-zone="hands"'), true);
  assert.equal((empty.match(/fill="#000"/g) || []).length, 1);                // it stays dimmed: only its edge shows
  assert.equal(FIG.figure({ build: 'm', sel: 'pockets' }).svg.includes('sel'), false);            // a slot that is not on the body marks nothing
});

test('every thing of the loadout has a glyph, and the glyphs name who drew them', () => {
  assert.deepEqual(Object.keys(GLYPH).sort(), [...L.LADDERS.map(s => s.id), 'lock'].sort());
  for (const [k, d] of Object.entries(GLYPH)) assert.equal(/^[Mm][-\d. ]/.test(d) && d.length > 200 && !/[<>"]/.test(d), true, k);
  assert.deepEqual(GLYPH_BY, ['Delapouite', 'Lorc', 'Rihlsul', 'Sbed']);
});

test('the app credits the people who drew the glyphs, and says where the body comes from', () => {
  const icons = SOURCES.find(x => /game-icons\.net/.test(x.url || ''));
  assert.equal(!!icons && GLYPH_BY.every(a => icons.why.includes(a)) && /CC BY 3\.0/.test(icons.from) && /Icons made by/.test(icons.why), true);
  assert.equal(SOURCES.some(x => /MakeHuman/.test(x.why) && /CC0/.test(x.why) && /^https:\/\//.test(x.url || '')), true);
});
