import test from 'node:test';
import assert from 'node:assert/strict';
import * as CP from '../js/compass.js';

test('a heading is read from what the phone gives, and only from a true compass reading', () => {
  assert.equal(CP.headingOf({ webkitCompassHeading: 245 }), 245);                       // an iPhone
  assert.equal(CP.headingOf({ alpha: 270, absolute: true }), 90);                         // others count the other way
  assert.equal(CP.headingOf({ alpha: 0, absolute: true }), 0);
  assert.equal(CP.headingOf({ alpha: 270, absolute: false }), null);                      // not tied to north: no compass
  assert.equal(CP.headingOf({ alpha: null, absolute: true }), null); assert.equal(CP.headingOf({}), null); assert.equal(CP.headingOf(null), null);
  assert.equal(CP.headingOf({ webkitCompassHeading: -1, alpha: 90, absolute: true }), 270);      // an iPhone that has no reading yet says -1
  assert.equal(CP.headingOf({ alpha: 270, absolute: true }, 90), 180);                    // the screen turned on its side
  assert.equal(CP.headingOf({ webkitCompassHeading: 350 }, 90), 80);
});

test('the needle eases the short way round and names the direction', () => {
  assert.equal(CP.smooth(null, 370), 10);
  assert.equal(CP.smooth(350, 10, 0.5), 0);                                               // across north, not back through south
  assert.equal(CP.smooth(10, 350, 0.5), 0);
  assert.equal(CP.smooth(90, 100, 0.25), 92.5);
  assert.deepEqual([0, 44, 46, 90, 180, 225, 270, 337, 338, 359.9].map(CP.cardinal), ['N', 'NE', 'NE', 'E', 'S', 'SW', 'W', 'NW', 'N', 'N']);
  assert.equal(CP.norm(-90), 270); assert.equal(CP.norm(720), 0);
});
