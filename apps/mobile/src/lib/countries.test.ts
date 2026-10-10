/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { countries, countriesFor, countryByCode } from './countries.ts';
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
