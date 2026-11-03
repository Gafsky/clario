/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bestDay, columnsFor, rangeFor, shareOf, total } from './reports.ts';

test('the period starts at the beginning of the first day and includes now', () => {
  const now = new Date(2026, 10, 3, 15, 30);
  const { from, to } = rangeFor(7, now);
  assert.equal(new Date(from).getTime(), new Date(2026, 9, 28, 0, 0).getTime());
  assert.ok(new Date(to).getTime() > now.getTime());
  assert.equal(new Date(rangeFor(1, now).from).getTime(), new Date(2026, 10, 3, 0, 0).getTime());
});

test('a total adds up, and is unknown if any figure is hidden', () => {
  assert.equal(total([100, -30, 0]), 70);
  assert.equal(total([100, null]), null);
  assert.equal(total([]), 0);
});

test('columns share one scale and a small figure stays visible', () => {
  const { columns, zeroFromBottom } = columnsFor([{ day: 'a', value: 1000 }, { day: 'b', value: 1 }, { day: 'c', value: 0 }], 100);
  assert.equal(zeroFromBottom, 0);
  assert.deepEqual(columns.map((c) => c.height), [100, 2, 0]);
});

test('a loss hangs below the baseline, in proportion', () => {
  const { columns, zeroFromBottom } = columnsFor([{ day: 'a', value: 300 }, { day: 'b', value: -100 }], 100);
  assert.equal(zeroFromBottom, 25);
  assert.deepEqual(columns.map((c) => c.height), [75, 25]);
});

test('nothing happened: no columns, no crash', () => {
  const { columns, zeroFromBottom } = columnsFor([{ day: 'a', value: 0 }], 100);
  assert.equal(zeroFromBottom, 0);
  assert.equal(columns[0].height, 0);
  assert.equal(columnsFor([], 100).columns.length, 0);
});

test('the best day ignores empty and losing days', () => {
  assert.equal(bestDay([{ value: -5 }, { value: 0 }]), null);
  assert.deepEqual(bestDay([{ value: 3 }, { value: 9 }, { value: 9 }]), { value: 9 });
});

test('bar shares stay between 0 and 1', () => {
  assert.equal(shareOf(50, 100), 0.5);
  assert.equal(shareOf(-5, 100), 0);
  assert.equal(shareOf(5, 0), 0);
});
