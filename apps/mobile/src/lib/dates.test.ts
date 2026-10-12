/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayLabel, formatLongDate, formatTime, formatWhen, groupByDay, occurredAt } from './dates.ts';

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

test('history dates say today, yesterday or the date', () => {
  const now = new Date(2026, 9, 10, 15, 0);
  assert.equal(formatWhen(new Date(2026, 9, 10, 9, 42), now), 'Today, 9:42 am');
  assert.equal(formatWhen(new Date(2026, 9, 9, 17, 30), now), 'Yesterday, 5:30 pm');
  assert.equal(formatWhen(new Date(2026, 9, 8, 17, 30), now), '8 Oct, 5:30 pm');
  assert.equal(formatWhen(new Date(2025, 11, 31, 8, 0), now), '31 Dec 2025, 8:00 am');
  assert.equal(formatWhen(new Date(2026, 8, 30, 23, 0), new Date(2026, 9, 1, 1, 0)), 'Yesterday, 11:00 pm');
});

test('day headings and grouping', () => {
  const now = new Date(2026, 9, 10, 15, 0);
  assert.equal(dayLabel(new Date(2026, 9, 10, 1, 0), now), 'Today');
  assert.equal(dayLabel(new Date(2026, 9, 9, 23, 0), now), 'Yesterday');
  assert.equal(dayLabel(new Date(2026, 9, 7, 9, 0), now), 'Wed, 7 Oct');
  assert.equal(dayLabel(new Date(2025, 9, 8, 9, 0), now), 'Wed, 8 Oct 2025');
  const items = [new Date(2026, 9, 10, 9), new Date(2026, 9, 10, 8), new Date(2026, 9, 9, 20), new Date(2026, 9, 7, 9)];
  const groups = groupByDay(items, (d) => d, now);
  assert.deepEqual(groups.map((g) => [g.label, g.items.length]), [['Today', 2], ['Yesterday', 1], ['Wed, 7 Oct', 1]]);
});

test('recording something that happened yesterday', () => {
  const now = new Date(2026, 9, 1, 9, 30);
  assert.equal(occurredAt('today', now), now);
  const y = occurredAt('yesterday', now);
  assert.equal(y.getDate(), 30);
  assert.equal(y.getMonth(), 8);
  assert.equal(y.getHours(), 9);
  assert.equal(dayLabel(y, now), 'Yesterday');
});
