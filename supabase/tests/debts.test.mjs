import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, createUser, as, one, uuid } from './helpers.mjs';

let db;
before(async () => {
  db = await freshDb();
});

const naira = (n) => n * 100;

async function setup() {
  const owner = await createUser(db);
  const businessId = uuid();
  const shirt = uuid();
  await as(db, owner, async (tx) => {
    await tx.query(`select public.create_business($1, 'Shop', 'retail', 'NG', 'NGN', 'Africa/Lagos')`, [businessId]);
    await tx.query(`select public.create_product($1, $2, 'Shirt', $3, $4, 10)`, [businessId, shirt, naira(5000), naira(3500)]);
  });
  return { owner, businessId, shirt };
}

async function addMember(businessId, role) {
  const user = await createUser(db);
  await db.query(`insert into public.business_members (business_id, user_id, role) values ($1, $2, $3)`, [businessId, user, role]);
  return user;
}

const creditSale = (tx, businessId, shirt, { qty = 3, total = 15000, paid = 5000, name = 'John', saleId = uuid(), debtId = uuid() } = {}) =>
  tx.query(`select public.record_credit_sale($1, $2, $3, $4::jsonb, $5, $6, current_date + 7)`, [
    saleId, debtId, businessId, JSON.stringify([{ product_id: shirt, quantity: qty, total_minor: naira(total) }]), naira(paid), name,
  ]).then(() => ({ saleId, debtId }));

const balance = (tx, debtId) => tx.query(`select * from public.debt_balances where debt_id = $1`, [debtId]).then((r) => r.rows[0]);

test('a credit sale counts as a sale today and creates a debt for what is unpaid', async () => {
  const { owner, businessId, shirt } = await setup();
  await as(db, owner, async (tx) => {
    const { saleId, debtId } = await creditSale(tx, businessId, shirt);
    const s = await one(tx, `select public.home_summary($1, 'today')`, [businessId]);
    assert.equal(s.current.revenue_minor, naira(15000)); // the whole sale is revenue
    assert.equal(s.current.debt_payments_minor, 0);
    const b = await balance(tx, debtId);
    assert.equal(Number(b.amount_minor), naira(10000));
    assert.equal(Number(b.balance_minor), naira(10000));
    assert.equal(b.status, 'open');
    assert.equal(b.sale_entry_id, saleId);
    assert.equal(b.debtor_name, 'John');
    assert.equal(Number(await one(tx, `select stock_quantity from public.products where id = $1`, [shirt])), 7);
  });
});

test('paying back is cash in, not a second sale, and settles the debt', async () => {
  const { owner, businessId, shirt } = await setup();
  await as(db, owner, async (tx) => {
    const { debtId } = await creditSale(tx, businessId, shirt);
    await tx.query(`select public.record_debt_payment($1, $2, $3)`, [uuid(), debtId, naira(4000)]);
    await tx.query(`select public.record_debt_payment($1, $2, $3)`, [uuid(), debtId, naira(6000)]);
    const s = await one(tx, `select public.home_summary($1, 'today')`, [businessId]);
    assert.equal(s.current.revenue_minor, naira(15000)); // unchanged by repayments
    assert.equal(s.current.debt_payments_minor, naira(10000));
    const b = await balance(tx, debtId);
    assert.equal(Number(b.balance_minor), 0);
    assert.equal(b.status, 'settled');
  });
  await assert.rejects(as(db, owner, async (tx) => {
    const { debtId } = await creditSale(tx, businessId, shirt);
    await tx.query(`select public.record_debt_payment($1, $2, $3)`, [uuid(), debtId, naira(10001)]);
  }), /not more than what is owed/);
});

test('a credit sale is all-or-nothing and safe to retry', async () => {
  const { owner, businessId, shirt } = await setup();
  // Paying the full amount isn't a credit sale: nothing at all is recorded.
  await assert.rejects(as(db, owner, (tx) => creditSale(tx, businessId, shirt, { paid: 15000 })), /less than the sale total/);
  await assert.rejects(as(db, owner, (tx) => creditSale(tx, businessId, shirt, { name: '  ' })), /who owes/);
  await as(db, owner, async (tx) => {
    assert.equal(Number(await one(tx, `select count(*) from public.entries where kind = 'sale'`)), 0);
    assert.equal(Number(await one(tx, `select count(*) from public.debts`)), 0);
    const ids = { saleId: uuid(), debtId: uuid() };
    await creditSale(tx, businessId, shirt, ids);
    await creditSale(tx, businessId, shirt, ids); // retry after a dropped connection
    assert.equal(Number(await one(tx, `select count(*) from public.entries where kind = 'sale'`)), 1);
    assert.equal(Number(await one(tx, `select count(*) from public.debts`)), 1);
    assert.equal(Number(await one(tx, `select stock_quantity from public.products where id = $1`, [shirt])), 7);
  });
});

test('nothing paid now is fine: the whole sale is owed', async () => {
  const { owner, businessId, shirt } = await setup();
  await as(db, owner, async (tx) => {
    const { debtId } = await creditSale(tx, businessId, shirt, { paid: 0 });
    assert.equal(Number((await balance(tx, debtId)).balance_minor), naira(15000));
  });
});

test('debts can be edited but not their amount; write-offs need a reason and a manager or owner', async () => {
  const { owner, businessId, shirt } = await setup();
  const staff = await addMember(businessId, 'staff');
  const debtId = uuid();
  await as(db, staff, (tx) => tx.query(`select public.create_debt($1, $2, 'Mama Tunde', $3, current_date, current_date + 3, 'Fabric')`, [debtId, businessId, naira(8000)]));
  await as(db, staff, (tx) => tx.query(`select public.update_debt($1, 'Mama Tunde (Balogun)', current_date + 10, 'Fabric, 2 yards', 'Pays on Fridays')`, [debtId]));
  await assert.rejects(as(db, staff, (tx) => tx.query(`select public.update_debt($1, 'X', current_date - 30, null, null)`, [debtId])), /due date/);
  await assert.rejects(as(db, staff, (tx) => tx.query(`select public.write_off_debt($1, 'Moved away')`, [debtId])), /permission_denied/);
  await assert.rejects(as(db, owner, (tx) => tx.query(`select public.write_off_debt($1, '  ')`, [debtId])), /reason/);
  await as(db, owner, async (tx) => {
    await tx.query(`select public.record_debt_payment($1, $2, $3)`, [uuid(), debtId, naira(3000)]);
    await tx.query(`select public.write_off_debt($1, 'Moved away')`, [debtId]);
    const b = await balance(tx, debtId);
    assert.equal(b.status, 'written_off');
    assert.equal(b.write_off_reason, 'Moved away');
    assert.equal(b.debtor_name, 'Mama Tunde (Balogun)');
    assert.equal(Number(b.paid_minor), naira(3000)); // payments received still count
  });
  await assert.rejects(as(db, owner, (tx) => tx.query(`select public.record_debt_payment($1, $2, 100)`, [uuid(), debtId])), /written off/);
  // Every change to the debt is in the audit log.
  const changes = await as(db, owner, (tx) => one(tx, `select count(*) from public.audit_log where record_id = $1`, [debtId]));
  assert.ok(Number(changes) >= 3);
});

test("debts stay inside their business", async () => {
  const a = await setup();
  const b = await setup();
  const { debtId } = await as(db, a.owner, (tx) => creditSale(tx, a.businessId, a.shirt));
  await as(db, b.owner, async (tx) => {
    assert.equal(Number(await one(tx, `select count(*) from public.debt_balances`)), 0);
    assert.equal(Number(await one(tx, `select count(*) from public.debts`)), 0);
  });
  await assert.rejects(as(db, b.owner, (tx) => tx.query(`select public.update_debt($1, 'Mine', null, null, null)`, [debtId])), /permission_denied/);
  await assert.rejects(as(db, b.owner, (tx) => tx.query(`select public.write_off_debt($1, 'x')`, [debtId])), /permission_denied/);
  await assert.rejects(as(db, b.owner, (tx) => tx.query(`select public.record_debt_payment($1, $2, 100)`, [uuid(), debtId])), /permission_denied/);
  await assert.rejects(as(db, b.owner, (tx) => creditSale(tx, a.businessId, a.shirt)), /permission_denied/);
});
