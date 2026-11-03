import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, createUser, as, one, uuid } from './helpers.mjs';

let db;
before(async () => {
  db = await freshDb();
});

const naira = (n) => n * 100;
const count = (sql, params) => db.query(sql, params).then((r) => Number(Object.values(r.rows[0])[0]));

// A shop with a bit of everything: products, sales (one corrected), an expense,
// a debt with a payment, a staff member who recorded a sale, and a Plus grant.
async function busyShop() {
  const owner = await createUser(db);
  const staff = await createUser(db);
  const biz = uuid();
  const rice = uuid();
  const debt = uuid();
  const sale = uuid();
  await db.query(`insert into auth.identities (user_id, provider) values ($1, 'google'), ($2, 'google')`, [owner, staff]);
  await as(db, owner, async (tx) => {
    await tx.query(`select public.create_business($1, 'Shop', 'retail', 'NG', 'NGN', 'Africa/Lagos')`, [biz]);
    await tx.query(`select public.create_product($1, $2, 'Rice (bag)', $3, $4, 10, null, null, null, true, 2)`, [biz, rice, naira(60000), naira(50000)]);
    await tx.query(`select public.record_sale($1, $2, $3::jsonb)`, [sale, biz, JSON.stringify([{ product_id: rice, quantity: 1, total_minor: naira(60000) }])]);
    await tx.query(`select public.reverse_entry($1, $2, 'Typed twice')`, [uuid(), sale]);
    await tx.query(`select public.record_money_entry($1, $2, 'expense', $3, now(), 'rent')`, [uuid(), biz, naira(5000)]);
    await tx.query(`select public.create_debt($1, $2, 'John', $3)`, [debt, biz, naira(15000)]);
    await tx.query(`select public.record_debt_payment($1, $2, $3)`, [uuid(), debt, naira(5000)]);
  });
  await db.query(`insert into public.business_members (business_id, user_id, role) values ($1, $2, 'staff')`, [biz, staff]);
  await as(db, staff, (tx) =>
    tx.query(`select public.record_sale($1, $2, $3::jsonb)`, [uuid(), biz, JSON.stringify([{ product_id: rice, quantity: 1, total_minor: naira(60000) }])]));
  await db.query(`insert into public.subscriptions (business_id, source, status, current_period_end) values ($1, 'grant', 'active', now() + interval '30 days')`, [biz]);
  return { owner, staff, biz };
}

const TABLES = ['entries', 'entry_lines', 'entry_line_costs', 'debts', 'products', 'product_costs', 'business_members', 'audit_log', 'subscriptions'];

test('an owner deleting their account erases their business and every record in it', async () => {
  const { owner, biz } = await busyShop();
  const other = await busyShop(); // someone else's shop must be untouched
  const before = await count(`select count(*) from public.entries where business_id = $1`, [other.biz]);

  await as(db, owner, (tx) => tx.query(`select public.delete_my_account()`));

  assert.equal(await count(`select count(*) from public.businesses where id = $1`, [biz]), 0);
  for (const t of TABLES) assert.equal(await count(`select count(*) from public.${t} where business_id = $1`, [biz]), 0, t);
  assert.equal(await count(`select count(*) from auth.users where id = $1`, [owner]), 0);
  assert.equal(await count(`select count(*) from public.profiles where user_id = $1`, [owner]), 0);
  assert.equal(await count(`select count(*) from auth.identities where user_id = $1`, [owner]), 0);
  assert.equal(await count(`select count(*) from public.entries where business_id = $1`, [other.biz]), before);
});

test('staff deleting their account: they lose access, the shop keeps its records, nothing identifies them', async () => {
  const { owner, staff, biz } = await busyShop();
  await db.query(`update auth.users set email = 'staff@example.com', raw_user_meta_data = '{"full_name":"Tolu"}' where id = $1`, [staff]);
  await db.query(`update public.profiles set display_name = 'Tolu' where user_id = $1`, [staff]);
  await db.query(`insert into auth.sessions (id, user_id) values ($1, $2)`, [uuid(), staff]);
  const sales = await count(`select count(*) from public.entries where business_id = $1`, [biz]);

  await as(db, staff, (tx) => tx.query(`select public.delete_my_account()`));

  assert.equal(await count(`select count(*) from public.entries where business_id = $1`, [biz]), sales);
  assert.equal(await count(`select count(*) from public.business_members where user_id = $1 and status = 'active'`, [staff]), 0);
  const u = (await db.query(`select email, raw_user_meta_data, banned_until, deleted_at from auth.users where id = $1`, [staff])).rows[0];
  assert.equal(u.email, null);
  assert.deepEqual(u.raw_user_meta_data, {});
  assert.ok(u.banned_until && u.deleted_at);
  assert.equal(await count(`select count(*) from auth.identities where user_id = $1`, [staff]), 0);
  assert.equal(await count(`select count(*) from auth.sessions where user_id = $1`, [staff]), 0);
  assert.equal(await one(db, `select display_name from public.profiles where user_id = $1`, [staff]), null);
  // The owner still runs the shop.
  assert.equal(await as(db, owner, (tx) => one(tx, `select count(*)::int from public.entries where business_id = $1`, [biz])), sales);
});

test('nobody can delete ledger records any other way', async () => {
  const { owner, biz } = await busyShop();
  // Not through the API, even pretending to be mid-erase…
  await assert.rejects(
    as(db, owner, async (tx) => {
      await tx.query(`select set_config('clario.erasing_business', $1, true)`, [biz]);
      await tx.query(`delete from public.entries where business_id = $1`, [biz]);
    }),
  );
  // …and not directly in the database without the erase marker.
  await assert.rejects(db.query(`delete from public.entries where business_id = $1`, [biz]), /append-only/);
  await assert.rejects(as(db, owner, (tx) => tx.query(`select private.erase_business($1)`, [biz])));
  assert.ok((await count(`select count(*) from public.entries where business_id = $1`, [biz])) > 0);
});

test('signed-out visitors cannot delete anything', async () => {
  await assert.rejects(as(db, null, (tx) => tx.query(`select public.delete_my_account()`)));
});
