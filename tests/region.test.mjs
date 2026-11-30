import test from 'node:test';
import assert from 'node:assert/strict';
import { regionOf, localeOf, dateOrder, zoneRegion, packDates } from '../js/region.js';

test('region: taken from the phone’s own language tag, and nothing is assumed when it cannot be told', () => {
  assert.equal(regionOf('ms-MY'), 'MY'); assert.equal(regionOf('en-US'), 'US'); assert.equal(regionOf('pt-BR'), 'BR'); assert.equal(regionOf('ja'), 'JP');
  assert.equal(regionOf('not a tag'), ''); assert.equal(typeof regionOf(undefined), 'string');
});

test('region: dates and numbers are written in English for the phone’s region, and in world English where the phone has none', () => {
  assert.equal(localeOf('ms-MY'), 'en-MY'); assert.equal(localeOf('en-US'), 'en-US'); assert.equal(localeOf('de-DE'), 'en-DE'); assert.equal(localeOf('en-GB'), 'en-GB');
  // no English format exists for these regions: world English (the day before the month), not the United States' order
  for (const lang of ['pt-BR', 'zh-CN', 'th-TH', 'not a tag']) assert.equal(localeOf(lang), 'en-001', lang);
  const d = new Date(2000, 10, 22), fmt = l => new Intl.DateTimeFormat(l, { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
  assert.equal(fmt(localeOf('ms-MY')), '22 Nov 2000'); assert.equal(fmt(localeOf('pt-BR')), '22 Nov 2000'); assert.equal(fmt(localeOf('en-US')), 'Nov 22, 2000');
  assert.equal((1234.5).toLocaleString(localeOf('ms-MY')), '1,234.5'); assert.equal((1234.5).toLocaleString(localeOf('de-DE')), '1.234,5');
});

test('region: the order a date is written in comes from the phone’s own language and region', () => {
  assert.equal(dateOrder('ms-MY'), 'day/month/year'); assert.equal(dateOrder('en-MY'), 'day/month/year'); assert.equal(dateOrder('pt-BR'), 'day/month/year');
  assert.equal(dateOrder('en-US'), 'month/day/year'); assert.equal(dateOrder('zh-CN'), 'year/month/day'); assert.equal(dateOrder('ja-JP'), 'year/month/day');
  assert.equal(dateOrder('th-TH'), 'day/month/year'); assert.equal(dateOrder('not a tag'), '');
});

test('region: the phone’s clock says which country it is in, with no table kept in the app', () => {
  assert.equal(zoneRegion('Asia/Kuala_Lumpur'), 'MY'); assert.equal(zoneRegion('Asia/Kuching', ['MY']), 'MY'); assert.equal(zoneRegion('America/New_York', ['MY']), 'US');
  assert.equal(zoneRegion('Europe/Berlin'), 'DE');                                // not the East Germany code, which also lists it
  assert.equal(zoneRegion('Asia/Tokyo'), 'JP'); assert.equal(zoneRegion('Europe/London'), 'GB');
  for (const z of ['UTC', 'Etc/GMT-8', 'Nowhere/Atall']) assert.equal(zoneRegion(z), '', z);
});

test('region: the usual order of a date on a pack follows where the phone is, not the language it is set to', () => {
  assert.deepEqual(packDates('en-US', 'Asia/Kuala_Lumpur'), { order: 'day/month/year', region: 'MY', from: 'clock' });   // English, United States is a common setting everywhere
  assert.deepEqual(packDates('ms-MY', 'America/New_York'), { order: 'month/day/year', region: 'US', from: 'clock' });
  assert.deepEqual(packDates('en-GB', 'Europe/London'), { order: 'day/month/year', region: 'GB', from: 'clock' });
  assert.deepEqual(packDates('en-US', 'Asia/Tokyo'), { order: 'year/month/day', region: 'JP', from: 'clock' });
  assert.deepEqual(packDates('en-MY', 'UTC'), { order: 'day/month/year', region: 'MY', from: 'language' });              // a clock that says nothing: the language
  assert.deepEqual(packDates('not a tag', 'UTC'), { order: '', region: '', from: '' });
});
