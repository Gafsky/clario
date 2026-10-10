/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countries, countriesFor, countryByCode, timezoneFor } from './countries.ts';
import { currencies } from './money.ts';

test('every country uses a supported currency, once', () => {
  assert.equal(new Set(countries.map((c) => c.code)).size, countries.length);
  for (const c of countries) assert.ok(currencies[c.currency], c.code);
});

test("the phone's own country comes first", () => {
  assert.equal(countriesFor('gb')[0].code, 'GB');
  assert.equal(countriesFor('gb').length, countries.length);
  assert.equal(countriesFor('XX')[0].code, 'NG');
  assert.equal(countriesFor(null)[0].code, 'NG');
  assert.equal(countryByCode('ng')?.currency, 'NGN');
});

test("the business's country decides its time zone, not the phone", () => {
  assert.equal(timezoneFor(countryByCode('NG')!, 'Europe/London'), 'Africa/Lagos');
  assert.equal(timezoneFor(countryByCode('GB')!, 'Africa/Lagos'), 'Europe/London');
  assert.equal(timezoneFor(countryByCode('US')!, 'America/Chicago'), 'America/Chicago');
  assert.equal(timezoneFor(countryByCode('CA')!, null), 'UTC');
  for (const c of countries) if (c.code !== 'US' && c.code !== 'CA') assert.ok(c.timezone, c.code);
});
