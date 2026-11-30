import test from 'node:test';
import assert from 'node:assert/strict';
import * as S from '../js/situation.js';

// Made-up households: nobody's real answers or places.
const ids = scope => S.SECTIONS.flatMap(s => s.qs).filter(q => S.scopeOf(q.id) === scope).map(q => q.id);

test('every question belongs to the household, the plan or one kind of place', () => {
  const all = S.SECTIONS.flatMap(s => s.qs);
  assert.equal(all.every(q => ['house', 'plan', 'stay', 'away', 'vehicle', 'bag'].includes(S.scopeOf(q.id))), true);
  assert.deepEqual(ids('vehicle'), ['fuelType', 'tank', 'terrain', 'parked', 'carKit', 'spareFuel']);
  assert.deepEqual(ids('bag'), ['bagWhere', 'bagCarried', 'bagChecked', 'bagClothes']);
  assert.deepEqual(ids('away'), ['distance', 'reach', 'stocked', 'landWater']);
  assert.deepEqual(ids('plan'), ['hasCar', 'bagEach', 'elsewhere', 'rally', 'outContact', 'trigger', 'practised', 'whoDoes']);
  assert.equal(ids('stay').length, 29); assert.equal(ids('house').length, 20);        // what each adult carries every day is asked of the people
  assert.equal(S.scopeOf('nope'), '');
  // a question that depends on another is asked of the same place as the one it depends on
  for (const q of all.filter(x => x.when)) assert.equal(S.scopeOf(q.id), 'stay');
});

test('a place is asked what fits what it is, in the questionnaire\'s own order', () => {
  assert.deepEqual(S.sectionsFor(S.KIND_SCOPES.home).map(s => [s.id, s.qs.length]), [['home', 15], ['water', 8], ['toilet', 2], ['area', 4]]);
  assert.deepEqual(S.sectionsFor(S.KIND_SCOPES.safehouse).map(s => s.id), ['home', 'water', 'toilet', 'places', 'area']);
  assert.deepEqual(S.sectionsFor(S.KIND_SCOPES.vehicle).map(s => [s.id, s.qs.map(q => q.id)]), [['vehicle', ['fuelType', 'tank', 'terrain', 'parked', 'carKit', 'spareFuel']]]);
  assert.deepEqual(S.sectionsFor(['plan']).map(s => [s.id, s.qs.length]), [['vehicle', 1], ['bags', 1], ['places', 1], ['plan', 5]]);
  assert.deepEqual(S.sectionsFor([]), []);
});

test('the home\'s answers are the household\'s own record, where they have always been', () => {
  const sit = { answers: { homeType: 'highrise', tank: 'low' }, other: { cooking: 'A wood stove' }, notes: { home: 'Top floor' }, at: { Home: { homeType: 'landed' } } };
  for (const kind of ['home', '', 'storage', 'other']) {
    const p = S.placeAnswers(sit, 'Home', kind, 1);
    assert.equal(p.home, true); assert.equal(p.own, sit.answers); assert.equal(p.eff, sit.answers); assert.deepEqual(p.carried, []);
    assert.equal(p.other, sit.other); assert.equal(p.notes, sit.notes);
  }
});

test('an older answer about "your vehicle" is carried to the only vehicle, until that vehicle has its own', () => {
  const sit = { answers: { tank: 'low', fuelType: 'petrol', carKit: ['tools'], homeType: 'highrise' }, at: {} };
  let p = S.placeAnswers(sit, 'Car', 'vehicle', 1);
  assert.deepEqual(p.eff, { fuelType: 'petrol', tank: 'low', carKit: ['tools'] }); assert.deepEqual(p.carried, ['fuelType', 'tank', 'carKit']); assert.equal(p.home, false);
  assert.deepEqual(S.placeAnswers(sit, 'Car', 'vehicle', 2).eff, {});                    // with two vehicles the old answer is nobody's
  sit.at.Car = { tank: 'half' };
  p = S.placeAnswers(sit, 'Car', 'vehicle', 1);
  assert.deepEqual(p.eff, { fuelType: 'petrol', tank: 'half', carKit: ['tools'] }); assert.deepEqual(p.carried, ['fuelType', 'carKit']);
});

test('an answer taken back at a place does not come back from the household\'s', () => {
  const sit = { answers: { tank: 'low', carKit: ['tools'], fuelType: 'petrol' }, at: { Car: { tank: 'none', carKit: [], fuelType: null } } };
  const p = S.placeAnswers(sit, 'Car', 'vehicle', 1);
  assert.deepEqual(p.eff, {}); assert.deepEqual(p.carried, []);
  const q = id => S.SECTIONS.flatMap(s => s.qs).find(x => x.id === id);
  assert.equal(S.takenBack(q('tank')), 'none');                 // one choice, and none is not one of them
  assert.equal(S.takenBack(q('toiletPlan')), null);             // none is a real choice there, so the mark is not that
  assert.deepEqual(S.takenBack(q('carKit')), []);               // several choices: an empty list
  assert.equal(S.takenBack(q('containersL')), null);            // a number
  sit.at.Car = { carKit: ['none'] };                             // none as a real answer still counts
  assert.deepEqual(S.placeAnswers(sit, 'Car', 'vehicle', 1).eff.carKit, ['none']);
});

test('an older answer about the bags is carried to every bag; a place to stay is never carried to', () => {
  const sit = { answers: { bagWhere: ['door'], bagCarried: 'no', homeType: 'highrise', reach: ['car'], distance: 'near' }, at: { 'Bag 2': { bagCarried: 'yes' } } };
  assert.deepEqual(S.placeAnswers(sit, 'Bag 1', 'bag', 2).eff, { bagWhere: ['door'], bagCarried: 'no' });
  assert.deepEqual(S.placeAnswers(sit, 'Bag 2', 'bag', 2).eff, { bagWhere: ['door'], bagCarried: 'yes' });
  const cabin = S.placeAnswers(sit, 'Cabin', 'safehouse', 1);
  assert.deepEqual(cabin.eff, { distance: 'near', reach: ['car'] });      // how to get there is carried; the building is not
  assert.equal('homeType' in cabin.eff, false);
  sit.at.Cabin = { homeType: 'landed', _other: { cooking: 'Wood' }, _notes: { home: 'No mains water' } };
  const c2 = S.placeAnswers(sit, 'Cabin', 'safehouse', 1);
  assert.equal(c2.eff.homeType, 'landed'); assert.deepEqual(c2.other, { cooking: 'Wood' }); assert.deepEqual(c2.notes, { home: 'No mains water' });
  assert.equal('_other' in c2.eff, false);
});

test('a get-home bag is asked what a bag is asked, and never takes on what was said about the grab bags', () => {
  const sit = { answers: { bagWhere: ['door'], bagChecked: 'never' }, at: { 'Car bag': { bagChecked: 'recent' } } };
  assert.deepEqual(S.sectionsFor(S.KIND_SCOPES.gethome).map(s => s.qs.map(q => q.id)), [['bagWhere', 'bagCarried', 'bagChecked', 'bagClothes']]);
  const p = S.placeAnswers(sit, 'Car bag', 'gethome', 1);
  assert.deepEqual(p.eff, { bagChecked: 'recent' }); assert.deepEqual(p.carried, []);
  assert.deepEqual(S.placeAnswers(sit, 'Bag 1', 'bag', 1).eff, { bagWhere: ['door'], bagChecked: 'never' });
  // and it does not speak for the grab bags either: one grab bag that has not said, one get-home bag that has
  assert.equal(S.houseView(sit, [{ loc: 'Bag 1', kind: 'bag' }, { loc: 'Car bag', kind: 'gethome' }]).bagChecked, 'never');
  assert.equal(S.KINDS.some(k => k[0] === 'gethome' && k[1] === 'Get-home bag'), true);
});

test('progress is counted over the questions of a scope, and follow-up questions only once they apply', () => {
  assert.deepEqual(S.progressIn(['vehicle'], {}, {}), { done: 0, total: 6 });
  assert.deepEqual(S.progressIn(['vehicle'], { tank: 'half', carKit: ['tools'], homeType: 'landed' }, { parked: 'On the street' }), { done: 3, total: 6 });
  assert.equal(S.progressIn(['stay'], {}, {}).total, 24);                                  // five of the 29 are follow-ups
  assert.equal(S.progressIn(['stay'], { tapInCut: 'while', cooking: ['mains'], stove: 'yes', fridgeDays: 'some' }, {}).total, 28);
  assert.deepEqual(S.progressIn(['plan'], { rally: 'yes', hasCar: 'no', tank: 'low' }, {}), { done: 2, total: 8 });
  const whole = S.progress({ rally: 'yes' }, {});
  assert.equal(['house', 'plan', 'stay', 'vehicle', 'bag', 'away'].reduce((n, k) => n + S.progressIn([k], { rally: 'yes' }, {}).total, 0), whole.total);
});

test('flags and find-outs read a single place\'s own answer in the place of the household\'s older one', () => {
  const sit = { answers: { tank: 'low', bagCarried: 'no', stocked: 'no', homeType: 'highrise' }, at: {} };
  const places = [{ loc: 'Home', kind: 'home' }, { loc: 'Car', kind: 'vehicle' }, { loc: 'Bag 1', kind: 'bag' }, { loc: 'Bag 2', kind: 'bag' }, { loc: 'Cabin', kind: 'safehouse' }];
  assert.deepEqual(S.houseView(sit, places), sit.answers);                  // nothing of their own yet: the household's answers stand
  sit.at = { Car: { tank: 'half' }, 'Bag 1': { bagCarried: 'yes' }, Cabin: { stocked: 'yes', homeType: 'landed' } };
  let v = S.houseView(sit, places);
  assert.equal(v.tank, 'half'); assert.equal(v.stocked, 'yes');
  assert.equal(v.bagCarried, 'no');                                         // one bag has said, the other has not: the older answer stands
  assert.equal(v.homeType, 'highrise');                                     // the home is never spoken for by another place
  sit.at['Bag 2'] = { bagCarried: 'yes' };
  assert.equal(S.houseView(sit, places).bagCarried, 'yes');
  sit.at['Bag 2'] = { bagCarried: 'no' };
  assert.equal(S.houseView(sit, places).bagCarried, 'no');                  // they disagree: the older answer stands
  sit.at.Car = { tank: 'none' };
  assert.equal('tank' in S.houseView(sit, places), false);                  // taken back at the car, so not answered
  assert.equal(S.houseView(sit, places.concat({ loc: 'Van', kind: 'vehicle' })).tank, 'low');   // two vehicles: the older answer stands
  assert.equal(sit.answers.tank, 'low');                                    // the record itself is left alone
});

test('flags can be asked of some questions only', () => {
  const a = { rally: 'no', trigger: 'no', toiletPlan: 'none' };
  const all = S.flags(a).map(f => f.key), plan = S.flags(a, q => S.scopeOf(q.id) === 'plan').map(f => f.key);
  assert.equal(plan.length > 0 && plan.length < all.length, true);
  assert.equal(plan.every(k => ['rally', 'trigger'].includes(k.split(':')[1])), true);
});

test('the summary for a review lists each place\'s own answers after the household\'s', () => {
  const sit = { answers: { homeType: 'highrise', tank: 'low' }, kinds: { Cabin: 'safehouse', Car: 'vehicle' }, at: { Cabin: { homeType: 'landed', distance: 'far', _other: { cooking: 'A wood stove' } }, Car: {} } };
  const text = S.summary(sit, ['Home', 'Car', 'Cabin']);
  assert.match(text, /Your home — What kind of home\? Condo or flat/i);
  assert.match(text, /Cabin \(safe house\) — What kind of home\? Landed house\./);
  assert.match(text, /How do you normally cook\? in their own words: A wood stove\./);
  assert.match(text, /How far is the nearest of those\?/);
  assert.equal(/Car \(vehicle\)/.test(text), false);                        // nothing of its own: it is not listed twice
  assert.match(S.summary(sit, ['Home', 'Car', 'Cabin'], l => (l === 'Cabin' ? 'safehouse' : '')), /Cabin \(safe house\)/);
});
