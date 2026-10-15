import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, createUser, as, uuid } from './helpers.mjs';

let db;
before(async () => {
  db = await freshDb();
});

const naira = (n) => n * 100;
const rows = (tx, sql, params) => tx.query(sql, params).then((r) => r.rows);

async function shop() {
  const owner = await createUser(db);
  const staff = await createUser(db);
  const biz = uuid();
  await as(db, owner, async (tx) => {
    await tx.query(`select public.create_business($1, 'Shop', 'retail', 'NG', 'NGN', 'Africa/Lagos')`, [biz]);
    await tx.query(`select public.create_product($1, $2, 'Phone case', $3, $4, 12, null, null, null, true, 3)`, [biz, uuid(), naira(2500), naira(1400)]);
    await tx.query(`select public.create_product($1, $2, 'Phone case (leather)', $3, null, 4, null, null, null, true, null)`, [biz, uuid(), naira(6000)]);
    await tx.query(`select public.create_product($1, $2, '100% cotton tee', $3, $4, 9, null, null, null, true, null)`, [biz, uuid(), naira(5000), naira(3000)]);
    await tx.query(`select public.create_product($1, $2, 'Haircut', $3, null, 0, null, null, null, false, null)`, [biz, uuid(), naira(3000)]);
    await tx.query(`select public.create_debt($1, $2, 'John', $3, '2026-10-01', '2026-10-05', 'Phone case')`, [uuid(), biz, naira(5000)]);
    await tx.query(`select public.create_debt($1, $2, 'Aisha', $3, '2026-10-01', '2026-10-14')`, [uuid(), biz, naira(2000)]);
    await tx.query(`select public.create_debt($1, $2, 'Musa', $3, '2026-10-01', null)`, [uuid(), biz, naira(1000)]);
  });
  await db.query(`insert into public.business_members (business_id, user_id, role) values ($1, $2, 'staff')`, [biz, staff]);
  return { owner, staff, biz };
}

test('find a product by part of its name; staff never see the buying cost', async () => {
  const { owner, staff, biz } = await shop();
  const mine = await as(db, owner, (tx) => rows(tx, `select * from public.ai_find_product($1, 'phone')`, [biz]));
  assert.deepEqual(mine.map((r) => r.product_name), ['Phone case', 'Phone case (leather)']);
  assert.equal(Number(mine[0].unit_cost_minor), naira(1400));
  const theirs = await as(db, staff, (tx) => rows(tx, `select * from public.ai_find_product($1, 'phone')`, [biz]));
  assert.equal(theirs.length, 2);
  assert.ok(theirs.every((r) => r.unit_cost_minor === null));
  assert.equal(Number(theirs[0].selling_price_minor), naira(2500));
});

test('a % or _ in the name is matched literally, and a blank name finds nothing', async () => {
  const { owner, biz } = await shop();
  const pct = await as(db, owner, (tx) => rows(tx, `select * from public.ai_find_product($1, '%')`, [biz]));
  assert.deepEqual(pct.map((r) => r.product_name), ['100% cotton tee']);
  assert.equal((await as(db, owner, (tx) => rows(tx, `select * from public.ai_find_product($1, '_')`, [biz]))).length, 0);
  assert.equal((await as(db, owner, (tx) => rows(tx, `select * from public.ai_find_product($1, '   ')`, [biz]))).length, 0);
});

test('debts: open, overdue and due soon, judged against the person’s own day', async () => {
  const { owner, staff, biz } = await shop();
  const names = async (user, which, day) =>
    (await as(db, user, (tx) => rows(tx, `select * from public.ai_debts($1, $2, $3)`, [biz, which, day]))).map((r) => r.debtor_name);
  assert.deepEqual(await names(owner, 'open', '2026-10-12'), ['John', 'Aisha', 'Musa']);
  assert.deepEqual(await names(owner, 'overdue', '2026-10-12'), ['John']);
  assert.deepEqual(await names(owner, 'due_soon', '2026-10-12'), ['Aisha']);
  assert.deepEqual(await names(staff, 'overdue', '2026-10-12'), ['John']); // staff may see debts
  await assert.rejects(as(db, owner, (tx) => tx.query(`select * from public.ai_debts($1, 'all', '2026-10-12')`, [biz])), /invalid_input/);
});

test('the lookups never reach another business, and need a signed-in person', async () => {
  const a = await shop();
  const b = await shop();
  assert.equal((await as(db, b.owner, (tx) => rows(tx, `select * from public.ai_find_product($1, 'phone')`, [a.biz]))).length, 0);
  assert.equal((await as(db, b.owner, (tx) => rows(tx, `select * from public.ai_debts($1, 'open', '2026-10-12')`, [a.biz]))).length, 0);
  await assert.rejects(as(db, null, (tx) => tx.query(`select * from public.ai_find_product($1, 'phone')`, [a.biz])), /permission denied/);
  await assert.rejects(as(db, null, (tx) => tx.query(`select * from public.ai_debts($1, 'open', '2026-10-12')`, [a.biz])), /permission denied/);
});
