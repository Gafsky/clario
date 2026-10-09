/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatLongDate, formatTime } from './dates.ts';

test('long dates read naturally', () => {
  assert.equal(formatLongDate(new Date(2026, 9, 9)), 'Friday, 9 October');
  assert.equal(formatLongDate(new Date(2026, 0, 1)), 'Thursday, 1 January');
});

test('times use a 12-hour clock', () => {
  assert.equal(formatTime(new Date(2026, 0, 1, 0, 5)), '12:05 am');
  assert.equal(formatTime(new Date(2026, 0, 1, 9, 42)), '9:42 am');
  assert.equal(formatTime(new Date(2026, 0, 1, 12, 0)), '12:00 pm');
  assert.equal(formatTime(new Date(2026, 0, 1, 18, 30)), '6:30 pm');
});
