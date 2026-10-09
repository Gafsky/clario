/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseAuthRedirect } from './authRedirect.ts';

test('reads the code from a native app redirect', () => {
  assert.deepEqual(parseAuthRedirect('clario://auth-callback?code=abc-123'), { code: 'abc-123' });
});

test('reads Expo Go style redirects', () => {
  assert.equal(parseAuthRedirect('exp://192.168.1.4:8081/--/auth-callback?code=xyz').code, 'xyz');
});

test('reads errors with encoded descriptions from query or fragment', () => {
  const p = parseAuthRedirect('clario://auth-callback#error=access_denied&error_description=User+cancelled%20login');
  assert.equal(p.error, 'access_denied');
  assert.equal(p.error_description, 'User cancelled login');
});

test('combines query and fragment, ignores junk', () => {
  const p = parseAuthRedirect('clario://cb?code=1&bad=%E0%A4%A&&flag#state=s');
  assert.deepEqual(p, { code: '1', flag: '', state: 's' });
});

test('no parameters gives an empty object', () => {
  assert.deepEqual(parseAuthRedirect('clario://auth-callback'), {});
});
