import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, createUser, as, one, uuid } from './helpers.mjs';

let db;
before(async () => {
  db = await freshDb();
});

const naira = (n) => n * 100;
const NOW = '2026-10-10T15:00:00Z'; // 16:00 in Lagos

async function shop() {
  const owner = await createUser(db);
  const biz = uuid();
  const shirt = uuid();
  const cap = uuid();
  const rice = uuid();
  await as(db, owner, async (tx) => {
    await tx.query(`select public.create_business($1, 'Shop', 'retail', 'NG', 'NGN', 'Africa/Lagos')`, [biz]);
    await tx.query(`select public.create_product($1, $2, 'Shirt', $3, $4, 40, null, null, null, true, 5)`, [biz, shirt, naira(5000), naira(3500)]);
    await tx.query(`select public.create_product($1, $2, 'Cap', $3, $4, 6, null, null, null, true, 5)`, [biz, cap, naira(2000), naira(800)]);
    await tx.query(`select public.create_product($1, $2, 'Rice (bag)', $3, null, 3, null, null, null, true, 2)`, [biz, rice, naira(60000)]);
  });
  const sell = (tx, product, qty, total, at) =>
    tx.query(`select public.record_sale($1, $2, $3::jsonb, $4)`, [uuid(), biz, JSON.stringify([{ product_id: product, quantity: qty, total_minor: naira(total) }]), at]);
  await as(db, owner, async (tx) => {
    await sell(tx, shirt, 4, 20000, '2026-10-10T09:00:00Z'); // today: revenue 20k, profit 6k
    await sell(tx, cap, 3, 6000, '2026-10-10T10:00:00Z'); // today: revenue 6k, profit 3.6k
    await sell(tx, shirt, 2, 10000, '2026-10-09T12:00:00Z'); // yesterday
    await sell(tx, rice, 1, 60000, '2026-10-08T12:00:00Z'); // no cost known
    await sell(tx, cap, 1, 2000, '2026-10-09T23:30:00Z'); // 00:30 on 10 Oct in Lagos → today
    await tx.query(`select public.record_money_entry($1, $2, 'expense', $3, '2026-10-10T08:00:00Z', 'transport')`, [uuid(), biz, naira(1500)]);
    await tx.query(`select public.record_money_entry($1, $2, 'expense', $3, '2026-10-09T08:00:00Z', 'rent')`, [uuid(), biz, naira(10000)]);
    const wrong = uuid();
    await tx.query(`select public.record_money_entry($1, $2, 'expense', $3, '2026-10-10T08:30:00Z', 'transport')`, [wrong, biz, naira(999)]);
    await tx.query(`select public.reverse_entry($1, $2, 'Typo')`, [uuid(), wrong]);
  });
  return { owner, biz, shirt, cap, rice };
}

async function addMember(biz, role) {
  const user = await createUser(db);
  await db.query(`insert into public.business_members (business_id, user_id, role) values ($1, $2, $3)`, [biz, user, role]);
  return user;
}

const rows = (tx, sql, params) => tx.query(sql, params).then((r) => r.rows);

test('best sellers rank by money in, profit or quantity', async () => {
  const { owner, biz } = await shop();
  await as(db, owner, async (tx) => {
    const byRevenue = await rows(tx, `select * from public.top_products($1, '2026-10-01', '2026-10-11')`, [biz]);
    assert.deepEqual(byRevenue.map((r) => r.product_name), ['Rice (bag)', 'Shirt', 'Cap']);
    assert.equal(Number(byRevenue[1].revenue_minor), naira(30000));
    assert.equal(Number(byRevenue[1].profit_minor), naira(9000));
    assert.equal(Number(byRevenue[0].lines_missing_cost), 1);
    const byProfit = await rows(tx, `select * from public.top_products($1, '2026-10-01', '2026-10-11', 'profit')`, [biz]);
    assert.equal(byProfit[0].product_name, 'Shirt');
    const byQty = await rows(tx, `select * from public.top_products($1, '2026-10-01', '2026-10-11', 'quantity', 1)`, [biz]);
    assert.deepEqual(byQty.map((r) => [r.product_name, Number(r.quantity)]), [['Shirt', 6]]);
  });
});

test('day-by-day figures use the local day and cancel out corrections', async () => {
  const { owner, biz } = await shop();
  const days = await as(db, owner, (tx) => rows(tx, `select * from public.daily_series($1, 3, 'Africa/Lagos', $2)`, [biz, NOW]));
  assert.deepEqual(days.map((d) => d.day.toISOString?.().slice(0, 10) ?? String(d.day)), ['2026-10-08', '2026-10-09', '2026-10-10']);
  const today = days[2];
  assert.equal(Number(today.revenue_minor), naira(28000)); // 20k + 6k + the 00:30 cap
  assert.equal(Number(today.expenses_minor), naira(1500)); // the ₦999 typo was corrected away
  assert.equal(Number(today.profit_minor), naira(6000 + 3600 + 1200 - 1500));
  assert.equal(Number(days[0].profit_minor), 0); // rice had no cost: excluded, not guessed
});

test('restock suggestions show what runs out first', async () => {
  const { owner, biz } = await shop();
  const r = await as(db, owner, (tx) => rows(tx, `select * from public.restock_suggestions($1, 14, 10, $2)`, [biz, NOW]));
  // Cap runs out first (7 days), then rice (2 left, 1 sold → 28 days), then shirts.
  assert.deepEqual(r.map((x) => x.product_name), ['Cap', 'Rice (bag)', 'Shirt']);
  // Cap: 6 − 4 = 2 left, sold 4 in 14 days → 7 days left. Shirt: 34 left, sold 6 → ~79 days.
  const byName = Object.fromEntries(r.map((x) => [x.product_name, x]));
  assert.equal(Number(byName['Cap'].days_left), 7);
  assert.equal(Number(byName['Cap'].stock), 2);
  assert.equal(Number(byName['Shirt'].sold), 6);
  assert.ok(Number(byName['Shirt'].days_left) > 70);
});

test('spending by category', async () => {
  const { owner, biz } = await shop();
  const r = await as(db, owner, (tx) => rows(tx, `select * from public.expenses_by_category($1, '2026-10-01', '2026-10-11')`, [biz]));
  assert.deepEqual(r.map((x) => [x.category, Number(x.total_minor)]), [['rent', naira(10000)], ['transport', naira(1500)]]);
});

test('staff can’t use the insight tools; managers can, the owner sees everything', async () => {
  const { biz } = await shop();
  const staff = await addMember(biz, 'staff');
  const manager = await addMember(biz, 'manager');
  for (const sql of [
    `select * from public.top_products($1, '2026-10-01', '2026-10-11')`,
    `select * from public.restock_suggestions($1)`,
    `select * from public.expenses_by_category($1, '2026-10-01', '2026-10-11')`,
  ]) {
    await assert.rejects(as(db, staff, (tx) => tx.query(sql, [biz])), /permission_denied/, sql);
    await as(db, manager, (tx) => tx.query(sql, [biz]));
  }
  // Staff may call the daily series, but every money figure comes back hidden.
  const days = await as(db, staff, (tx) => rows(tx, `select * from public.daily_series($1, 2, 'Africa/Lagos', $2)`, [biz, NOW]));
  assert.ok(days.every((d) => d.revenue_minor === null && d.profit_minor === null && d.expenses_minor === null));
});

test('insight tools never reach another business', async () => {
  const a = await shop();
  const b = await shop();
  for (const sql of [
    `select * from public.top_products($1, '2026-10-01', '2026-10-11')`,
    `select * from public.daily_series($1)`,
    `select * from public.restock_suggestions($1)`,
    `select * from public.expenses_by_category($1, '2026-10-01', '2026-10-11')`,
  ]) {
    await assert.rejects(as(db, b.owner, (tx) => tx.query(sql, [a.biz])), /permission_denied/, sql);
  }
  await assert.rejects(as(db, a.owner, (tx) => tx.query(`select * from public.top_products($1, '2026-10-01', '2026-10-11', 'size')`, [a.biz])), /invalid_input/);
  await assert.rejects(as(db, a.owner, (tx) => tx.query(`select * from public.daily_series($1, 500)`, [a.biz])), /invalid_input/);
});
