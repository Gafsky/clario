/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, dueState, dueText, fromDay, reminderMessage, toDay } from './debts.ts';

const today = '2026-10-12'; // a Monday

test('calendar days round-trip without time zone surprises', () => {
  assert.equal(toDay(new Date(2026, 9, 12, 23, 59)), '2026-10-12');
  assert.equal(toDay(fromDay('2026-01-05')), '2026-01-05');
  assert.equal(addDays('2026-10-30', 7), '2026-11-06');
  assert.equal(addDays('2026-12-28', 7), '2027-01-04');
});

test('due states', () => {
  assert.equal(dueState(null, today), 'none');
  assert.equal(dueState('2026-10-09', today), 'overdue');
  assert.equal(dueState('2026-10-12', today), 'today');
  assert.equal(dueState('2026-10-15', today), 'soon');
  assert.equal(dueState('2026-10-16', today), 'later');
});

test('due wording', () => {
  assert.equal(dueText(null, today), 'No due date');
  assert.equal(dueText('2026-10-12', today), 'Due today');
  assert.equal(dueText('2026-10-13', today), 'Due tomorrow');
  assert.equal(dueText('2026-10-11', today), '1 day overdue');
  assert.equal(dueText('2026-10-09', today), '3 days overdue');
  assert.equal(dueText('2026-10-16', today), 'Due Fri 16 Oct');
  assert.equal(dueText('2027-01-04', today), 'Due Mon 4 Jan 2027');
});

test('reminder message is friendly and specific', () => {
  assert.equal(
    reminderMessage({ debtorName: 'John Okafor', balance: 1_000_000, currency: 'NGN', dueOn: '2026-10-09', today, businessName: 'Ade Stores', reason: 'Sale on credit' }),
    'Hello John, this is a friendly reminder from Ade Stores that ₦10,000 for Sale on credit is still outstanding. It was due on Fri 9 Oct. Thank you!',
  );
  assert.equal(
    reminderMessage({ debtorName: 'Mama Tunde', balance: 250_000, currency: 'NGN', dueOn: null, today, businessName: 'Ade Stores' }),
    'Hello Mama, this is a friendly reminder from Ade Stores that ₦2,500 is still outstanding. Thank you!',
  );
});
