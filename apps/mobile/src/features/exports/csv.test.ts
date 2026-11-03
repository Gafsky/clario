/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { debtsCsv, major, productsCsv, recordsCsv, toCsv } from './csv.ts';

const lines = (csv: string) => csv.replace('﻿', '').trimEnd().split('\r\n');

test('money becomes plain numbers a spreadsheet can add', () => {
  assert.equal(major(123456, 2), '1234.56');
  assert.equal(major(5, 2), '0.05');
  assert.equal(major(-100, 2), '-1.00');
  assert.equal(major('2500', 2), '25.00');
  assert.equal(major(null, 2), null);
});

test('commas, quotes and line breaks stay inside their cell', () => {
  const out = lines(toCsv(['A', 'B'], [['a,b', 'say "hi"'], ['line\nbreak', null]]));
  assert.equal(out[1], '"a,b","say ""hi"""');
  assert.ok(toCsv(['A'], [['line\nbreak']]).includes('"line\nbreak"'));
});

test('the file starts with the mark that makes ₦ show correctly in Excel', () => {
  assert.equal(toCsv(['A'], [])[0], '﻿');
});

test('a typed name can never run as a spreadsheet formula', () => {
  const row = { name: '=HYPERLINK("http://x")', category: '+1', sku: '@me', selling_price_minor: 100, unit_cost_minor: null, stock_quantity: 1, low_stock_threshold: null };
  const out = lines(productsCsv([row], 2, false))[1];
  assert.ok(out.startsWith(`"'=HYPERLINK`));
  assert.ok(out.includes(`'+1`));
  assert.ok(out.includes(`'@me`));
});

test('money out is negative, money in positive, corrections are marked', () => {
  const base = { occurred_at: '2026-11-03T10:15:00Z', counterparty_name: null, note: null, is_correction: false, expense_category: null, items: null, goods_cost_minor: null };
  const csv = recordsCsv(
    [
      { ...base, kind: 'sale', amount_minor: 5000, items: '2 x Rice', goods_cost_minor: 3000 },
      { ...base, kind: 'expense', amount_minor: 700, expense_category: 'Rent' },
      { ...base, kind: 'sale', amount_minor: -5000, is_correction: true },
    ],
    2,
    (k) => k.toUpperCase(),
    true,
  );
  const out = lines(csv);
  assert.equal(out[0], 'Date,Type,Details,Customer or supplier,Note,Correction,Amount,Goods cost');
  assert.ok(out[1].endsWith('SALE,2 x Rice,,,,50.00,30.00'));
  assert.ok(out[2].endsWith('EXPENSE,Rent,,,,-7.00,'));
  assert.ok(out[3].endsWith('SALE,,,,Yes,-50.00,'));
});

test('without permission there is no cost column at all', () => {
  const r = { occurred_at: '2026-11-03T10:15:00Z', kind: 'sale', amount_minor: 100, counterparty_name: null, note: null, is_correction: false, expense_category: null, items: null, goods_cost_minor: null };
  assert.ok(!lines(recordsCsv([r], 2, (k) => k, false))[0].includes('cost'));
  const p = { name: 'Rice', category: null, sku: null, selling_price_minor: 100, unit_cost_minor: null, stock_quantity: 1, low_stock_threshold: null };
  assert.ok(!lines(productsCsv([p], 2, false))[0].includes('cost'));
});

test('debts say plainly where they stand', () => {
  const out = lines(debtsCsv([{ debtor_name: 'John', reason: null, amount_minor: 1000, paid_minor: 400, balance_minor: 600, incurred_on: '2026-11-01', due_on: null, status: 'open' }], 2));
  assert.equal(out[1], 'John,,10.00,4.00,6.00,2026-11-01,,Still owed');
});
