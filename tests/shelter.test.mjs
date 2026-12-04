import test from 'node:test';
import assert from 'node:assert/strict';
import * as SH from '../js/shelter.js';
import * as T3 from '../js/three.js';

const ids = (list, band) => list.filter(c => !band || c.band === band).map(c => c.id);
const by = (list, id) => list.find(c => c.id === id);

test('the nights are the household\'s own word; until it says, the app reads its climate and does not guess in between', () => {
  assert.equal(SH.reading({ id: 'tropic', hot: 32 }), 'hot'); assert.equal(SH.reading({ id: 'cold', hot: 15 }), 'cold'); assert.equal(SH.reading({ id: 'mild', hot: 25 }), '');
  assert.equal(SH.reading({ hot: SH.HOT_C }), 'hot'); assert.equal(SH.reading({ hot: SH.COLD_C }), 'cold'); assert.equal(SH.reading({ hot: 24 }), ''); assert.equal(SH.reading(null), '');
  assert.equal(SH.reading({ id: 'mild', hot: 25 }, 'hot'), 'hot');      // the home is not bearable without power: the household said so
  assert.deepEqual(SH.kitFor('', 'hot'), { hot: true, cold: false, by: 'read' }); assert.deepEqual(SH.kitFor('cold', 'hot'), { hot: false, cold: true, by: 'said' });
  assert.deepEqual(SH.kitFor('both', ''), { hot: true, cold: true, by: 'said' }); assert.deepEqual(SH.kitFor('none', 'hot'), { hot: false, cold: false, by: 'said' });
  assert.deepEqual(SH.kitFor('', ''), { hot: false, cold: false, by: '' }); assert.deepEqual(SH.kitFor('nonsense', 'cold'), { hot: false, cold: true, by: 'read' });
});

test('in heat the line is a fan and a net for each bed, two weeks of fan nights, one room, a cover and a night tried', () => {
  const bare = SH.checks({ hot: true, beds: 2, heads: 3 });
  assert.deepEqual(ids(bare, 'ess'), ['sf', 'sn14', 'snet', 'room', 'scs', 'scc', 'sct', 'snt']); assert.deepEqual(ids(bare, 'low'), ['sfm']);
  assert.equal(bare.every(c => !c.ok), true);
  assert.deepEqual([by(bare, 'sf').fig, by(bare, 'sf').miss, by(bare, 'sf').box.need, by(bare, 'sf').box.have, by(bare, 'sf').box.miss, by(bare, 'sf').go], ['0 of 2', '2 more battery fans', '2', '0', '2', 'addgear:shelter:fan']);
  // the nights are the days of Power, and only once a fan is listed among what is kept on
  assert.deepEqual([by(bare, 'sn14').fig, by(bare, 'sn14').miss, by(bare, 'sn14').go], ['– of 14 nights', 'list your fan in what you keep on', 'poweruse']);
  const some = SH.checks({ hot: true, beds: 2, heads: 3, fans: 1, fanListed: true, nights: 7, nets: 2 });
  assert.deepEqual([by(some, 'sf').fig, by(some, 'sf').miss, by(some, 'sf').share], ['1 of 2', 'one more battery fan', 0.5]);
  assert.deepEqual([by(some, 'sn14').fig, by(some, 'sn14').share, by(some, 'sn14').miss, by(some, 'sn14').go], ['7 of 14 nights', 0.5, '7 nights more', 'addpower']);
  assert.equal(by(some, 'snet').ok, true); assert.equal(by(SH.checks({ hot: true, beds: 2, fanListed: true, nights: 20 }), 'sn14').ok, true);
  // a fan listed but not counted is no nights: nights never come from anywhere but Power
  assert.equal(by(SH.checks({ hot: true, beds: 1, nights: 30 }), 'sn14').ok, false);
  const full = SH.checks({ hot: true, beds: 2, heads: 3, fans: 2, fanListed: true, nights: 14, nets: 2, tarp: 1, cord: 1, tape: 2, night: true, said: { room: true } });
  const M = T3.shape(full); assert.equal(M.ess.met, true); assert.equal(M.stage.id, 'xm'); assert.deepEqual(M.ess.rows.map(r => r.name), ['A fan for each bed', 'Two weeks of fan nights', 'A net for each bed', 'One room', 'After a break', 'A night tried']);
  // a mains fan on stored power is makeshift: it stands in until a battery fan is logged
  const mk = T3.shape(SH.checks({ hot: true, beds: 1, fanListed: true, nights: 2 })); assert.deepEqual(mk.low.map(r => r.low.name), ['A mains fan on your stored power']); assert.equal(mk.rank, 1);
});

test('where the household says no mosquito-borne disease occurs, the net is better gear, not the line', () => {
  for (const d of ['yes', '']) assert.equal(by(SH.checks({ hot: true, beds: 1, dengue: d }), 'snet').band, 'ess');
  const no = SH.checks({ hot: true, beds: 1, dengue: 'no' }); assert.equal(by(no, 'snet').band, 'gear'); assert.equal(ids(no).includes('sgn'), false);
});

test('in cold the line is bedding for each person; with both, both kits; with neither, the cover, the room and the night', () => {
  const cold = SH.checks({ cold: true, beds: 2, heads: 3, bedding: 2 });
  assert.deepEqual(ids(cold, 'ess'), ['sbd', 'room', 'scs', 'scc', 'sct', 'snt']); assert.deepEqual([by(cold, 'sbd').fig, by(cold, 'sbd').miss], ['2 of 3', 'one more blanket']);
  assert.equal(ids(cold).some(i => ['sf', 'sn14', 'snet', 'sn30', 'sxa'].includes(i)), false);      // no fan is asked of a cold home, and there is no number
  assert.deepEqual(ids(SH.checks({ hot: true, cold: true, beds: 1 }), 'ess'), ['sf', 'sn14', 'snet', 'sbd', 'room', 'scs', 'scc', 'sct', 'snt']);
  assert.deepEqual(ids(SH.checks({ beds: 1 }), 'ess'), ['room', 'scs', 'scc', 'sct', 'snt']);
  assert.equal(by(SH.checks({ cold: true, bedTier: 3, said: { draught: true } }), 'draught').ok, true); assert.equal(by(SH.checks({ cold: true, bedTier: 2, said: { draught: true } }), 'draught').ok, false);
});

test('the extra mile and the Grail read what is logged and what was said, and nothing is a brand, a price or a rule on smoke', () => {
  const c = SH.checks({ hot: true, beds: 2, heads: 2, fans: 3, fanListed: true, nights: 31, nets: 2, solar: true, fanTier: 3, netTier: 4, tarpTier: 3, aircon: true, station: 5, said: { spray: true, coolplace: true, shade: true, sealed: true } });
  for (const id of ['sn30', 'slp', 'sbf', 'spray', 'coolplace', 'sgf', 'sgn', 'shade', 'sgt', 'sxa', 'sealed']) assert.equal(by(c, id).ok, true, id);
  assert.deepEqual([by(SH.checks({ hot: true, beds: 1 }), 'sxa').miss, by(SH.checks({ hot: true, beds: 1, aircon: true }), 'sxa').go], ['a small air conditioner, listed in what you keep on', 'gear:power']);
  const all = [...SH.checks({ hot: true, cold: true, beds: 2 }), ...Object.values(SH.SAY), ...Object.values(SH.NOTES), ...SH.know({ hot: true, cold: true })];
  assert.equal(/haze|smoke/i.test(JSON.stringify(all)), false);
  for (const x of SH.checks({ hot: true, cold: true, beds: 2 })) { assert.ok(x.id && x.name && x.go && T3.BANDS.includes(x.band), x.id); if (x.band !== 'low') assert.ok(x.miss, x.id); if (x.go.startsWith('tsay:')) assert.ok(SH.SAY[x.go.split(':')[2]], x.id); }
  assert.equal(SH.know({ cold: true }).some(l => l[0] === 'Never'), true); assert.equal(SH.know({ hot: true }).some(l => l[0] === 'Never'), false); assert.equal(SH.know({}).length, 2);
});
