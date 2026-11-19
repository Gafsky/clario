import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, createUser, as, one, uuid } from './helpers.mjs';

let db;
before(async () => {
  db = await freshDb();
});

const naira = (n) => n * 100;
const rows = (tx, sql, params) => tx.query(sql, params).then((r) => r.rows);
const invite = (owner, biz, role = 'staff') => as(db, owner, (tx) => rows(tx, `select * from public.create_staff_invite($1, $2)`, [biz, role])).then((r) => r[0].code);
const join = (user, code) => as(db, user, (tx) => one(tx, `select public.join_business($1)`, [code]));
const endFreePeriod = (biz) => db.query(`update public.businesses set free_until = now() - interval '1 minute' where id = $1`, [biz]);
const wide = [`now() - interval '1 day'`, `now() + interval '1 day'`];

async function shop() {
  const owner = await createUser(db);
  const biz = uuid();
  const rice = uuid();
  await as(db, owner, async (tx) => {
    await tx.query(`select public.create_business($1, 'Shop', 'retail', 'NG', 'NGN', 'Africa/Lagos')`, [biz]);
    await tx.query(`select public.create_product($1, $2, 'Rice (bag)', $3, $4, 10, null, null, null, true, 2)`, [biz, rice, naira(60000), naira(50000)]);
    await tx.query(`select public.record_sale($1, $2, $3::jsonb)`, [uuid(), biz, JSON.stringify([{ product_id: rice, quantity: 2, total_minor: naira(120000) }])]);
    await tx.query(`select public.record_money_entry($1, $2, 'expense', $3, now(), 'rent')`, [uuid(), biz, naira(5000)]);
    await tx.query(`select public.create_debt($1, $2, 'John', $3)`, [uuid(), biz, naira(15000)]);
  });
  return { owner, biz, rice };
}

const exportOf = (user, biz, kind) =>
  as(db, user, (tx) => one(tx, `select public.export_data($1, $2, ${wide[0]}, ${wide[1]})`, [biz, kind]));

test('an invite code lets someone join once, with the chosen role', async () => {
  const { owner, biz } = await shop();
  const code = await invite(owner, biz);
  assert.match(code, /^[A-HJ-NP-Z2-9]{8}$/);
  const staff = await createUser(db);
  // Typed in lower case with a space still works.
  assert.equal(await join(staff, `${code.slice(0, 4).toLowerCase()} ${code.slice(4)}`), biz);
  const members = await as(db, owner, (tx) => rows(tx, `select * from public.list_members($1)`, [biz]));
  assert.deepEqual(members.map((m) => m.role), ['owner', 'staff']);

  const second = await createUser(db);
  assert.equal(await join(second, code), null);
  assert.equal((await as(db, owner, (tx) => rows(tx, `select * from public.list_staff_invites($1)`, [biz]))).length, 0);
});

test('codes are never stored as typed', async () => {
  const { owner, biz } = await shop();
  const code = await invite(owner, biz);
  const { rows: stored } = await db.query(`select code_hash from public.business_invites where business_id = $1`, [biz]);
  assert.notEqual(stored[0].code_hash, code);
  assert.ok(!stored[0].code_hash.includes(code));
});

test('wrong, canceled and expired codes get the same refusal', async () => {
  const { owner, biz } = await shop();
  const user = await createUser(db);
  assert.equal(await join(user, 'WRONG234'), null);

  const canceled = await invite(owner, biz);
  const [{ id }] = await as(db, owner, (tx) => rows(tx, `select * from public.list_staff_invites($1)`, [biz]));
  await as(db, owner, (tx) => tx.query(`select public.cancel_staff_invite($1)`, [id]));
  assert.equal(await join(user, canceled), null);

  const old = await invite(owner, biz);
  await db.query(`update public.business_invites set expires_at = now() - interval '1 minute' where business_id = $1 and canceled_at is null`, [biz]);
  assert.equal(await join(user, old), null);
});

test('only the owner manages people; staff and outsiders cannot', async () => {
  const { owner, biz } = await shop();
  const manager = await createUser(db);
  await join(manager, await invite(owner, biz, 'manager'));
  const outsider = await createUser(db);
  for (const user of [manager, outsider]) {
    await assert.rejects(as(db, user, (tx) => tx.query(`select * from public.create_staff_invite($1, 'staff')`, [biz])));
    await assert.rejects(as(db, user, (tx) => tx.query(`select * from public.list_members($1)`, [biz])));
    await assert.rejects(as(db, user, (tx) => tx.query(`select public.remove_member($1, $2)`, [biz, owner])));
  }
  await assert.rejects(as(db, owner, (tx) => tx.query(`select * from public.create_staff_invite($1, 'owner')`, [biz])));
  await assert.rejects(as(db, owner, (tx) => tx.query(`select public.remove_member($1, $2)`, [biz, owner])), /owner cannot be removed/);
  // The invites table can't be read or written directly.
  await assert.rejects(as(db, owner, (tx) => tx.query(`select * from public.business_invites`)));
  await assert.rejects(as(db, outsider, (tx) => tx.query(`update public.business_invites set used_at = null`)));
});

test('someone removed loses access, the records stay, and a new invite brings them back', async () => {
  const { owner, biz, rice } = await shop();
  const staff = await createUser(db);
  await join(staff, await invite(owner, biz));
  await as(db, staff, (tx) => tx.query(`select public.record_sale($1, $2, $3::jsonb)`, [uuid(), biz, JSON.stringify([{ product_id: rice, quantity: 1, total_minor: naira(60000) }])]));
  const before = await db.query(`select count(*)::int as n from public.entries where business_id = $1`, [biz]);

  await as(db, owner, (tx) => tx.query(`select public.remove_member($1, $2)`, [biz, staff]));
  await assert.rejects(as(db, staff, (tx) => tx.query(`select public.record_sale($1, $2, $3::jsonb)`, [uuid(), biz, JSON.stringify([{ product_id: rice, quantity: 1, total_minor: naira(60000) }])])));
  assert.equal((await db.query(`select count(*)::int as n from public.entries where business_id = $1`, [biz])).rows[0].n, before.rows[0].n);

  assert.equal(await join(staff, await invite(owner, biz, 'manager')), biz);
  const back = await as(db, owner, (tx) => rows(tx, `select * from public.list_members($1)`, [biz]));
  assert.equal(back.find((m) => m.user_id === staff).role, 'manager');
});

test('an active member cannot use up a code by joining again', async () => {
  const { owner, biz } = await shop();
  const code = await invite(owner, biz);
  await assert.rejects(join(owner, code), /already_member/);
  const user = await createUser(db);
  assert.equal(await join(user, code), biz);
});

test('after the free period, invites and joining need Clario Plus; people already added stay', async () => {
  const { owner, biz } = await shop();
  const staff = await createUser(db);
  await join(staff, await invite(owner, biz));
  const pending = await invite(owner, biz);
  await endFreePeriod(biz);
  await assert.rejects(as(db, owner, (tx) => tx.query(`select * from public.create_staff_invite($1, 'staff')`, [biz])), /plus_required/);
  await assert.rejects(join(await createUser(db), pending), /plus_required/);
  const members = await as(db, owner, (tx) => rows(tx, `select * from public.list_members($1)`, [biz]));
  assert.equal(members.length, 2);
});

test('deleting the business removes its invites; a deleted owner leaves nothing behind', async () => {
  const { owner, biz } = await shop();
  const code = await invite(owner, biz);
  await as(db, owner, (tx) => tx.query(`select public.delete_my_account()`));
  assert.equal((await db.query(`select count(*)::int as n from public.business_invites where business_id = $1`, [biz])).rows[0].n, 0);
  assert.equal(await join(await createUser(db), code), null);
});

test('exports contain the records, costs only for those who may see them', async () => {
  const { owner, biz } = await shop();
  const records = await exportOf(owner, biz, 'records');
  const sale = records.find((r) => r.kind === 'sale');
  assert.equal(Number(sale.amount_minor), naira(120000));
  assert.equal(Number(sale.goods_cost_minor), naira(100000));
  assert.match(sale.items, /2.* x Rice \(bag\)/);
  assert.equal(records.find((r) => r.kind === 'expense').expense_category, 'Rent');

  const products = await exportOf(owner, biz, 'products');
  assert.equal(products[0].name, 'Rice (bag)');
  assert.equal(Number(products[0].unit_cost_minor), naira(50000));

  const debts = await exportOf(owner, biz, 'debts');
  assert.equal(debts[0].debtor_name, 'John');
  assert.equal(Number(debts[0].balance_minor), naira(15000));
});

test('staff and outsiders cannot export; exports need Clario Plus after the free period', async () => {
  const { owner, biz } = await shop();
  const staff = await createUser(db);
  await join(staff, await invite(owner, biz));
  await assert.rejects(exportOf(staff, biz, 'records'));
  await assert.rejects(exportOf(await createUser(db), biz, 'products'));
  await assert.rejects(exportOf(owner, biz, 'everything'));
  await endFreePeriod(biz);
  await assert.rejects(exportOf(owner, biz, 'records'), /plus_required/);
});

test('after 10 wrong codes in an hour, even a right code is refused for that person', async () => {
  const { owner, biz } = await shop();
  const guesser = await createUser(db);
  for (let i = 0; i < 10; i++) assert.equal(await join(guesser, 'WRONG' + String(i).padStart(3, '2')), null);
  const code = await invite(owner, biz);
  await assert.rejects(join(guesser, code), /too_many_attempts/);
  // Someone else is not affected, and the code still works for them.
  assert.equal(await join(await createUser(db), code), biz);
  // An hour later the guesser may try again.
  await db.query(`update public.join_attempts set attempted_at = now() - interval '61 minutes' where user_id = $1`, [guesser]);
  assert.equal(await join(guesser, await invite(owner, biz)), biz);
});
