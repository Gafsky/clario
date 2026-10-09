/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyAmountKey, formatMoney, parseMoneyInput, formatMoneyInputAsTyped, MINUS, type AmountKey } from './money.ts';

test('formats naira from kobo', () => {
  assert.equal(formatMoney(1240000, 'NGN'), '₦12,400');
  assert.equal(formatMoney(1240050, 'NGN'), '₦12,400.50');
  assert.equal(formatMoney(5, 'NGN'), '₦0.05');
  assert.equal(formatMoney(0, 'NGN'), '₦0');
  assert.equal(formatMoney(100000000000, 'NGN'), '₦1,000,000,000');
});

test('signs use a real minus and optional plus', () => {
  assert.equal(formatMoney(-10000, 'NGN'), `${MINUS}₦100`);
  assert.equal(formatMoney(20000, 'NGN', { sign: 'always' }), '+₦200');
  assert.equal(formatMoney(-20000, 'NGN', { sign: 'never' }), '₦200');
  assert.equal(formatMoney(0, 'NGN', { sign: 'always' }), '₦0');
});

test('other currencies and options', () => {
  assert.equal(formatMoney(200, 'USD'), '$2');
  assert.equal(formatMoney(199, 'GBP'), '£1.99');
  assert.equal(formatMoney(150000, 'GHS'), 'GH₵1,500');
  assert.equal(formatMoney(150000, 'NGN', { fraction: 'always' }), '₦1,500.00');
  assert.equal(formatMoney(150000, 'NGN', { symbol: false }), '1,500');
});

test('refuses non-integer amounts instead of silently rounding', () => {
  assert.throws(() => formatMoney(12.5, 'NGN'));
  assert.throws(() => formatMoney(Number.NaN, 'NGN'));
});

test('parses what people type', () => {
  assert.equal(parseMoneyInput('12,400', 'NGN'), 1240000);
  assert.equal(parseMoneyInput('12400.5', 'NGN'), 1240050);
  assert.equal(parseMoneyInput('₦ 1,000', 'NGN'), 100000);
  assert.equal(parseMoneyInput('0.99', 'USD'), 99);
  assert.equal(parseMoneyInput('007', 'NGN'), 700);
  assert.equal(parseMoneyInput('', 'NGN'), null);
  assert.equal(parseMoneyInput('-5', 'NGN'), null);
  assert.equal(parseMoneyInput('1.234', 'NGN'), null);
  assert.equal(parseMoneyInput('abc', 'NGN'), null);
  assert.equal(parseMoneyInput('1.2.3', 'NGN'), null);
  assert.equal(parseMoneyInput('99999999999999999', 'NGN'), null);
});

test('formats while typing without fighting the user', () => {
  assert.equal(formatMoneyInputAsTyped('12400', 'NGN'), '12,400');
  assert.equal(formatMoneyInputAsTyped('12,4000', 'NGN'), '124,000');
  assert.equal(formatMoneyInputAsTyped('1200.', 'NGN'), '1,200.');
  assert.equal(formatMoneyInputAsTyped('1200.5', 'NGN'), '1,200.5');
  assert.equal(formatMoneyInputAsTyped('.5', 'NGN'), '0.5');
  assert.equal(formatMoneyInputAsTyped('', 'NGN'), '');
  assert.equal(formatMoneyInputAsTyped('1200.555', 'NGN'), null);
  assert.equal(formatMoneyInputAsTyped('12a', 'NGN'), null);
});

test('keypad typing builds a valid amount', () => {
  const type = (keys: AmountKey[], code: 'NGN' | 'USD' = 'NGN') => keys.reduce((raw, k) => applyAmountKey(raw, k, code), '');
  assert.equal(type(['1', '5', '00', '0']), '15000');
  assert.equal(type(['0', '00', '7']), '7');
  assert.equal(type(['1', '2', 'back']), '1');
  assert.equal(type(['1', '2', 'clear', '9']), '9');
  assert.equal(type(['.', '5'], 'USD'), '0.5');
  assert.equal(type(['1', '.', '9', '9', '9'], 'USD'), '1.99');
  assert.equal(type(['1', '.', '.', '5'], 'USD'), '1.5');
  assert.equal(type(['back']), '');
  assert.equal(type(Array(20).fill('9') as AmountKey[]).length, 15);
  assert.equal(parseMoneyInput(type(['1', '5', '00', '0']), 'NGN'), 1_500_000);
});
