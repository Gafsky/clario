/// <reference types="node" />
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayText, executeTool, localDay, ToolError, type Rpc } from './tools.ts';

test('dates are written the same way on every phone', () => {
  assert.equal(dayText('2026-09-14'), '14 Sept');
  assert.equal(dayText('2026-10-06', true), 'Tue 6 Oct');
  assert.equal(dayText(null), null);
});

test('"today" follows the phone’s time zone', () => {
  const now = '2026-10-14T23:30:00Z';
  assert.equal(localDay(now, 'Europe/London'), '2026-10-15'); // 00:30 BST
  assert.equal(localDay(now, 'Africa/Lagos'), '2026-10-15'); // 00:30 WAT
  assert.equal(localDay(now, 'America/New_York'), '2026-10-14');
});

test('debts: totals and money are worked out before the model sees them', async () => {
  const calls: unknown[] = [];
  const rpc: Rpc = async (fn, args) => {
    calls.push([fn, args]);
    return [
      { debtor_name: 'John', balance_minor: 500000, due_on: '2026-10-05', reason: 'Phone case' },
      { debtor_name: 'Aisha', balance_minor: 125050, due_on: null, reason: null },
    ];
  };
  const r = await executeTool('get_debts', { which: 'overdue' }, { rpc, businessId: 'b1', timezone: 'Africa/Lagos', now: '2026-10-14T23:30:00Z', currency: 'NGN', canSeeCosts: true });
  assert.deepEqual(calls, [['ai_debts', { p_business_id: 'b1', p_which: 'overdue', p_today: '2026-10-15' }]]);
  assert.deepEqual(r, {
    count: 2,
    total: '₦6,250.50',
    debts: [
      { name: 'John', owes: '₦5,000', due: '5 Oct', for: 'Phone case' },
      { name: 'Aisha', owes: '₦1,250.50', due: null, for: null },
    ],
  });
});

test('bad requests from the model are refused before reaching the database', async () => {
  const rpc: Rpc = async () => assert.fail('should not be called');
  const ctx = { rpc, businessId: 'b1', timezone: 'UTC', now: '2026-10-14T12:00:00Z', currency: 'NGN' as const, canSeeCosts: true };
  await assert.rejects(executeTool('get_summary', { period: 'year' }, ctx), ToolError);
  await assert.rejects(executeTool('get_debts', { which: 'all' }, ctx), ToolError);
  await assert.rejects(executeTool('find_product', { name: '  ' }, ctx), ToolError);
  await assert.rejects(executeTool('drop_tables', {}, ctx), ToolError);
});

test('staff are told costs are not allowed, rather than "never entered"', async () => {
  const rpc: Rpc = async () => [
    { product_name: 'Rice (bag)', selling_price_minor: 6000000, stock_quantity: 3, track_stock: true, low_stock_threshold: 2, unit_cost_minor: null },
  ];
  const base = { rpc, businessId: 'b1', timezone: 'UTC', now: '2026-10-14T12:00:00Z', currency: 'NGN' as const };
  const [staff] = (await executeTool('find_product', { name: 'rice' }, { ...base, canSeeCosts: false })) as Record<string, unknown>[];
  assert.equal(staff.buying_cost, 'not_allowed');
  assert.equal(staff.profit_each, 'not_allowed');
  const [owner] = (await executeTool('find_product', { name: 'rice' }, { ...base, canSeeCosts: true })) as Record<string, unknown>[];
  assert.equal(owner.buying_cost, null); // owner: the cost was simply never entered
  assert.equal(owner.price, '₦60,000');
});
