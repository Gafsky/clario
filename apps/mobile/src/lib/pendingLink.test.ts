/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { screenFromLink } from './pendingLink.ts';

test('links to Clario screens open that screen', () => {
  assert.equal(screenFromLink('clario://debt/3f2a-91'), '/debt/3f2a-91');
  assert.equal(screenFromLink('clario:///reports?from=notice'), '/reports');
  assert.equal(screenFromLink('https://clario.example/stock/'), '/stock');
  assert.equal(screenFromLink('/entry/abc#top'), '/entry/abc');
});

test('anything else is ignored: home, sign-in, unknown or odd paths', () => {
  for (const link of [null, '', 'clario://', 'clario:///', '/sign-in', '/auth-callback?code=1', '/onboarding', '/debt/../../x', '/debt/a/b', 'javascript:alert(1)', '/design']) {
    assert.equal(screenFromLink(link), null, String(link));
  }
});
