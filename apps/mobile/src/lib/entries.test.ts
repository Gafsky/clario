/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entrySignedAmount, entryTitle, type EntryRow } from './entries.ts';

const base: EntryRow = {
  id: '1',
  kind: 'sale',
  occurred_at: '2026-10-10T09:00:00Z',
  amount_minor: 1_500_000,
  counterparty_name: null,
  expense_category: null,
  reverses_entry_id: null,
};

test('sales read as quantity × product', () => {
  assert.equal(entryTitle({ ...base, entry_lines: [{ quantity: 3, products: { name: 'Plain shirt' } }] }), '3 × Plain shirt');
  assert.equal(
    entryTitle({ ...base, entry_lines: [{ quantity: 1.5, products: { name: 'Rice (kg)' } }, { quantity: 2, products: { name: 'Beans' } }] }),
    '1.5 × Rice (kg) and 1 more',
  );
  assert.equal(entryTitle({ ...base, entry_lines: [] }), 'Sale');
});

test('money entries read naturally', () => {
  assert.equal(entryTitle({ ...base, kind: 'expense', expense_category: 'transport' }), 'Transport');
  assert.equal(entryTitle({ ...base, kind: 'owner_withdrawal' }), 'Taken out by you');
  assert.equal(entryTitle({ ...base, kind: 'financing_in', counterparty_name: 'LAPO' }), 'Money from LAPO');
  assert.equal(entryTitle({ ...base, kind: 'debt_payment', counterparty_name: 'John' }), 'John paid back');
});

test('corrections are labelled and reversed lines show positive quantities', () => {
  const reversal = { ...base, amount_minor: -1_500_000, reverses_entry_id: 'x', entry_lines: [{ quantity: -3, products: { name: 'Plain shirt' } }] };
  assert.equal(entryTitle(reversal), 'Corrected: 3 × Plain shirt');
});

test('money out is shown as negative, money in as positive', () => {
  assert.equal(entrySignedAmount(base), 1_500_000);
  assert.equal(entrySignedAmount({ ...base, kind: 'expense', amount_minor: 200_000 }), -200_000);
  assert.equal(entrySignedAmount({ ...base, kind: 'owner_withdrawal', amount_minor: 100 }), -100);
  assert.equal(entrySignedAmount({ ...base, kind: 'financing_in', amount_minor: 100 }), 100);
});
