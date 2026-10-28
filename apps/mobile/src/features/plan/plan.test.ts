/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { endingText, hasPlusAccess, planNotice, showsPlus, type PlanStatus } from './plan.ts';

const status = (state: PlanStatus['state'], free_days_left: number): PlanStatus => ({
  state,
  free_until: '2027-01-26T00:00:00Z',
  free_days_left,
  plus_until: null,
  currency_code: 'NGN',
  price_app_minor: 100000,
  price_web_minor: 80000,
});

test('nothing about Plus is said during the free period until the last 7 days', () => {
  assert.equal(planNotice(status('free_period', 90)), null);
  assert.equal(planNotice(status('free_period', 8)), null);
  assert.equal(showsPlus(status('free_period', 30)), false);
  assert.deepEqual(planNotice(status('free_period', 7)), { kind: 'ending', daysLeft: 7 });
  assert.deepEqual(planNotice(status('free_period', 0)), { kind: 'ending', daysLeft: 0 });
  assert.equal(showsPlus(status('free_period', 3)), true);
});

test('after the free period the notice says it has ended; Plus customers see no notice', () => {
  assert.deepEqual(planNotice(status('free', 0)), { kind: 'ended' });
  assert.equal(planNotice(status('plus', 0)), null);
  assert.equal(showsPlus(status('plus', 0)), true);
});

test('paid features are open in the free period and with Plus, and while the status is still loading', () => {
  assert.equal(hasPlusAccess(status('free_period', 40)), true);
  assert.equal(hasPlusAccess(status('plus', 0)), true);
  assert.equal(hasPlusAccess(status('free', 0)), false);
  assert.equal(hasPlusAccess(null), true); // the database still enforces it
});

test('the notice reads naturally', () => {
  assert.equal(endingText(7), 'Your free period ends in 7 days');
  assert.equal(endingText(1), 'Your free period ends tomorrow');
  assert.equal(endingText(0), 'Your free period ends today');
});
