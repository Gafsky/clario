import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, createUser, as, one, uuid } from './helpers.mjs';

let db;
before(async () => {
  db = await freshDb();
});

async function setup() {
  const owner = await createUser(db);
  const businessId = uuid();
  const productId = uuid();
  await as(db, owner, async (tx) => {
    await tx.query(`select public.create_business($1, 'Shop', 'retail', 'NG', 'NGN', 'Africa/Lagos')`, [businessId]);
    await tx.query(`select public.create_product($1, $2, 'Shirt', 70000, 50000, 10, 'Clothing', 'SH-1', null, true, 3)`, [businessId, productId]);
  });
  return { owner, businessId, productId };
}

async function addMember(businessId, role) {
  const user = await createUser(db);
  await db.query(`insert into public.business_members (business_id, user_id, role) values ($1, $2, $3)`, [businessId, user, role]);
  return user;
}

const update = (tx, id, overrides = {}) => {
  const f = { name: 'Shirt', price: 70000, category: 'Clothing', sku: 'SH-1', target: null, track: true, low: 3, notes: null, ...overrides };
  return tx.query(`select public.update_product($1, $2, $3, $4, $5, $6, $7, $8, $9)`, [id, f.name, f.price, f.category, f.sku, f.target, f.track, f.low, f.notes]);
};

test('editing a product changes its details, not its stock, and is audited', async () => {
  const { owner, productId } = await setup();
  await as(db, owner, async (tx) => {
    await update(tx, productId, { name: '  Plain shirt ', price: 80000, category: '', low: 5 });
    const p = (await tx.query(`select name, selling_price_minor, category, low_stock_threshold, stock_quantity from public.products where id = $1`, [productId])).rows[0];
    assert.equal(p.name, 'Plain shirt');
    assert.equal(Number(p.selling_price_minor), 80000);
    assert.equal(p.category, null);
    assert.equal(Number(p.low_stock_threshold), 5);
    assert.equal(Number(p.stock_quantity), 10);
    const audit = await one(tx, `select count(*) from public.audit_log where record_id = $1 and action = 'update'`, [productId]);
    assert.equal(Number(audit), 1);
  });
});

test('editing rejects empty names and negative prices', async () => {
  const { owner, productId } = await setup();
  await assert.rejects(as(db, owner, (tx) => update(tx, productId, { name: '  ' })), /invalid_input/);
  await assert.rejects(as(db, owner, (tx) => update(tx, productId, { price: -1 })), /invalid_input/);
  await assert.rejects(as(db, owner, (tx) => update(tx, productId, { low: -2 })), /invalid_input/);
});

test('correcting the buying cost keeps past sales at their original cost', async () => {
  const { owner, businessId, productId } = await setup();
  const s = await as(db, owner, async (tx) => {
    await tx.query(`select public.record_sale($1, $2, $3::jsonb)`, [uuid(), businessId, JSON.stringify([{ product_id: productId, quantity: 1, total_minor: 70000 }])]);
    await tx.query(`select public.set_product_cost($1, 65000)`, [productId]);
    return one(tx, `select public.period_summary($1, now() - interval '1 hour', now() + interval '1 hour')`, [businessId]);
  });
  assert.equal(s.gross_profit_minor, 20000); // still 70,000 − 50,000
  const cost = await as(db, owner, (tx) => one(tx, `select unit_cost_minor from public.product_costs where product_id = $1`, [productId]));
  assert.equal(Number(cost), 65000);
});

test('archived products disappear from lists and cannot be sold, but history stays', async () => {
  const { owner, businessId, productId } = await setup();
  await as(db, owner, async (tx) => {
    await tx.query(`select public.record_sale($1, $2, $3::jsonb)`, [uuid(), businessId, JSON.stringify([{ product_id: productId, quantity: 1, total_minor: 70000 }])]);
    await tx.query(`select public.set_product_archived($1, true)`, [productId]);
    assert.ok(await one(tx, `select archived_at from public.products where id = $1`, [productId]));
  });
  await assert.rejects(as(db, owner, (tx) => tx.query(`select public.record_sale($1, $2, $3::jsonb)`, [
    uuid(), businessId, JSON.stringify([{ product_id: productId, quantity: 1, total_minor: 70000 }])])), /product_not_found/);
  await as(db, owner, async (tx) => {
    assert.equal(Number(await one(tx, `select count(*) from public.entry_lines where product_id = $1`, [productId])), 2); // opening stock + sale
    await tx.query(`select public.set_product_archived($1, false)`, [productId]);
    assert.equal(await one(tx, `select archived_at from public.products where id = $1`, [productId]), null);
  });
});

test('the low-stock list shows products at or below their alert, only for your business', async () => {
  const { owner, businessId, productId } = await setup(); // 10 in stock, alert at 3
  const other = await setup();
  const low = () => as(db, owner, (tx) => tx.query(`select name, stock_quantity from public.low_stock_products`).then((r) => r.rows));
  assert.equal((await low()).length, 0);
  await as(db, owner, (tx) => tx.query(`select public.record_sale($1, $2, $3::jsonb)`, [
    uuid(), businessId, JSON.stringify([{ product_id: productId, quantity: 7, total_minor: 490000 }])]));
  const rows = await low();
  assert.equal(rows.length, 1);
  assert.equal(Number(rows[0].stock_quantity), 3);
  // The other business's products never appear, even when it is low too.
  await as(db, other.owner, (tx) => tx.query(`select public.record_sale($1, $2, $3::jsonb)`, [
    uuid(), other.businessId, JSON.stringify([{ product_id: other.productId, quantity: 9, total_minor: 1 }])]));
  assert.equal((await low()).length, 1);
});

test('staff cannot edit, archive or change costs; managers can', async () => {
  const { businessId, productId } = await setup();
  const staff = await addMember(businessId, 'staff');
  const manager = await addMember(businessId, 'manager');
  await assert.rejects(as(db, staff, (tx) => update(tx, productId, { price: 1 })), /permission_denied/);
  await assert.rejects(as(db, staff, (tx) => tx.query(`select public.set_product_cost($1, 1)`, [productId])), /permission_denied/);
  await assert.rejects(as(db, staff, (tx) => tx.query(`select public.set_product_archived($1, true)`, [productId])), /permission_denied/);
  await as(db, manager, (tx) => update(tx, productId, { price: 75000 }));
  await as(db, manager, (tx) => tx.query(`select public.set_product_cost($1, 52000)`, [productId]));
});

test('another business cannot touch your products', async () => {
  const { productId } = await setup();
  const stranger = await setup();
  await assert.rejects(as(db, stranger.owner, (tx) => update(tx, productId, { name: 'Mine now' })), /permission_denied/);
  await assert.rejects(as(db, stranger.owner, (tx) => tx.query(`select public.set_product_archived($1, true)`, [productId])), /permission_denied/);
  await assert.rejects(as(db, stranger.owner, (tx) => tx.query(`select public.set_product_cost($1, 1)`, [productId])), /permission_denied/);
  await assert.rejects(as(db, stranger.owner, (tx) => update(tx, uuid())), /permission_denied/); // unknown product looks the same
});
