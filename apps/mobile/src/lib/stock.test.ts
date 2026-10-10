/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatQuantity, parseQuantity, stockStatus, unitMargin } from './stock.ts';

test('stock status', () => {
  assert.equal(stockStatus({ trackStock: true, stock: 12, lowStockThreshold: 3 }), 'ok');
  assert.equal(stockStatus({ trackStock: true, stock: 3, lowStockThreshold: 3 }), 'low');
  assert.equal(stockStatus({ trackStock: true, stock: 0, lowStockThreshold: 3 }), 'out');
  assert.equal(stockStatus({ trackStock: true, stock: -2, lowStockThreshold: null }), 'out');
  assert.equal(stockStatus({ trackStock: true, stock: 1, lowStockThreshold: null }), 'ok');
  assert.equal(stockStatus({ trackStock: false, stock: 0, lowStockThreshold: 3 }), 'untracked');
});

test('quantities format and parse safely', () => {
  assert.equal(formatQuantity(12), '12');
  assert.equal(formatQuantity(1.5), '1.5');
  assert.equal(formatQuantity(1234567), '1,234,567');
  assert.equal(formatQuantity(-2), '−2');
  assert.equal(formatQuantity(0.1 + 0.2), '0.3');
  assert.equal(parseQuantity('12'), 12);
  assert.equal(parseQuantity('1.25'), 1.25);
  assert.equal(parseQuantity('1,000'), 1000);
  assert.equal(parseQuantity('0'), 0);
  assert.equal(parseQuantity('0', { allowZero: false }), null);
  assert.equal(parseQuantity('1.2345'), null);
  assert.equal(parseQuantity('-3'), null);
  assert.equal(parseQuantity('abc'), null);
  assert.equal(parseQuantity(''), null);
});

test('margin per item', () => {
  assert.deepEqual(unitMargin(500_000, 350_000), { amount: 150_000, percent: 30 });
  assert.deepEqual(unitMargin(40_000, 50_000), { amount: -10_000, percent: -25 });
  assert.deepEqual(unitMargin(0, 100), { amount: -100, percent: null });
  assert.equal(unitMargin(500_000, null), null);
});
