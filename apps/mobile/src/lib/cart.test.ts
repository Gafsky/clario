/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addToCart, allocateTotal, listTotal, overStock, saleProfit, setQuantity, type CartLine } from './cart.ts';

const shirt: CartLine = { productId: 's', name: 'Shirt', quantity: 2, unitPrice: 500_000, unitCost: 350_000, stock: 12, trackStock: true };
const cap: CartLine = { productId: 'c', name: 'Cap', quantity: 1, unitPrice: 200_000, unitCost: 120_000, stock: 1, trackStock: true };

test('usual-price total', () => {
  assert.equal(listTotal([shirt, cap]), 1_200_000);
  assert.equal(listTotal([]), 0);
});

test('a discount is shared fairly and adds up exactly', () => {
  const parts = allocateTotal([shirt, cap], 1_100_000); // ₦11,000 instead of ₦12,000
  assert.equal(parts.reduce((a, b) => a + b, 0), 1_100_000);
  assert.deepEqual(parts, [916_666, 183_334]); // 10/12 and 2/12, remainder on the last
  assert.deepEqual(allocateTotal([shirt], 777), [777]);
  assert.deepEqual(allocateTotal([{ ...shirt, unitPrice: 0 }, { ...cap, unitPrice: 0 }], 101), [50, 51]);
});

test('profit uses what was actually paid', () => {
  assert.deepEqual(saleProfit([shirt, cap], 1_200_000), { profit: 1_200_000 - 700_000 - 120_000, itemsWithoutCost: 0 });
  assert.deepEqual(saleProfit([shirt], 600_000), { profit: -100_000, itemsWithoutCost: 0 }); // sold below cost
  assert.deepEqual(saleProfit([shirt, { ...cap, unitCost: null }], 1_200_000), { profit: 1_000_000 - 700_000, itemsWithoutCost: 1 });
});

test('selling more than Clario thinks is in stock is flagged', () => {
  assert.deepEqual(overStock([shirt, { ...cap, quantity: 2 }]).map((l) => l.productId), ['c']);
  assert.equal(overStock([{ ...cap, quantity: 5, trackStock: false }]).length, 0);
});

test('adding and changing items', () => {
  let cart = addToCart([], shirt);
  cart = addToCart(cart, shirt);
  assert.equal(cart.length, 1);
  assert.equal(cart[0].quantity, 2);
  cart = addToCart(cart, cap);
  cart = setQuantity(cart, 's', 5);
  assert.equal(cart[0].quantity, 5);
  cart = setQuantity(cart, 'c', 0);
  assert.deepEqual(cart.map((l) => l.productId), ['s']);
});
