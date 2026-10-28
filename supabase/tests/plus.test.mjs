import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, createUser, as, one, uuid } from './helpers.mjs';

let db;
before(async () => {
  db = await freshDb();
});

const naira = (n) => n * 100;
const rows = (tx, sql, params) => tx.query(sql, params).then((r) => r.rows);

async function shop(currency = 'NGN', country = 'NG', tz = 'Africa/Lagos') {
  const owner = await createUser(db);
  const biz = uuid();
  const rice = uuid();
  await as(db, owner, async (tx) => {
    await tx.query(`select public.create_business($1, 'Shop', 'retail', $2, $3, $4)`, [biz, country, currency, tz]);
    await tx.query(`select public.create_product($1, $2, 'Rice (bag)', $3, $4, 10, null, null, null, true, 2)`, [biz, rice, naira(60000), naira(50000)]);
    await tx.query(`select public.record_sale($1, $2, $3::jsonb)`, [uuid(), biz, JSON.stringify([{ product_id: rice, quantity: 1, total_minor: naira(60000) }])]);
  });
  return { owner, biz, rice };
}

// Ends a business's free period (as the system would, three months later).
const endFreePeriod = (biz) => db.query(`update public.businesses set free_until = now() - interval '1 minute' where id = $1`, [biz]);
const grant = (biz, status, end) =>
  db.query(`insert into public.subscriptions (business_id, source, status, current_period_end) values ($1, 'grant', $2, ${end})`, [biz, status]);

const PAID = [
  [`select * from public.top_products($1, now() - interval '30 days', now())`, 'reports: best sellers'],
  [`select * from public.daily_series($1)`, 'reports: daily figures'],
  [`select * from public.restock_suggestions($1)`, 'reports: restock'],
  [`select * from public.expenses_by_category($1, now() - interval '30 days', now())`, 'reports: spending'],
  [`select * from public.ai_find_product($1, 'rice')`, 'AI: product lookup'],
  [`select * from public.ai_debts($1, 'open', current_date)`, 'AI: debts'],
];

test('a new business gets 3 free months with everything, and sees local prices', async () => {
  const { owner, biz } = await shop();
  const s = await as(db, owner, (tx) => one(tx, `select public.plan_status($1)`, [biz]));
  assert.equal(s.state, 'free_period');
  assert.ok(s.free_days_left >= 89 && s.free_days_left <= 93, `free_days_left ${s.free_days_left}`);
  assert.deepEqual([s.currency_code, s.price_app_minor, s.price_web_minor], ['NGN', naira(1000), naira(800)]);
  for (const [sql, label] of PAID) await as(db, owner, (tx) => tx.query(sql, [biz])).catch((e) => assert.fail(`${label}: ${e.message}`));
});

test('without a local price, Plus is shown in US dollars', async () => {
  const { owner, biz } = await shop('GBP', 'GB', 'Europe/London');
  const s = await as(db, owner, (tx) => one(tx, `select public.plan_status($1)`, [biz]));
  assert.deepEqual([s.currency_code, s.price_app_minor, s.price_web_minor], ['USD', 150, 120]);
});

test('after the free period, paid features stop; records and the free features keep working', async () => {
  const { owner, biz, rice } = await shop();
  await endFreePeriod(biz);
  assert.equal((await as(db, owner, (tx) => one(tx, `select public.plan_status($1)`, [biz]))).state, 'free');
  for (const [sql, label] of PAID) {
    await assert.rejects(as(db, owner, (tx) => tx.query(sql, [biz])), /plus_required/, label);
  }
  await as(db, owner, async (tx) => {
    // Free forever: recording, today's figures, debts, and every past record.
    await tx.query(`select public.record_sale($1, $2, $3::jsonb)`, [uuid(), biz, JSON.stringify([{ product_id: rice, quantity: 1, total_minor: naira(60000) }])]);
    await tx.query(`select public.record_money_entry($1, $2, 'expense', $3, now(), 'transport')`, [uuid(), biz, naira(1500)]);
    await tx.query(`select public.create_debt($1, $2, 'John', $3)`, [uuid(), biz, naira(5000)]);
    const home = await one(tx, `select public.home_summary($1, 'today')`, [biz]);
    assert.equal(Number(home.current.revenue_minor), naira(120000));
    // Opening stock, two sales and an expense: every record is still readable.
    assert.equal((await rows(tx, `select id from public.entries where business_id = $1`, [biz])).length, 4);
    assert.equal((await rows(tx, `select id from public.products where business_id = $1`, [biz])).length, 1);
  });
});

test('a subscription restores Plus; a cancelled one lasts until the end of what was paid', async () => {
  const { owner, biz } = await shop();
  await endFreePeriod(biz);
  await grant(biz, 'active', `now() + interval '30 days'`);
  assert.equal((await as(db, owner, (tx) => one(tx, `select public.plan_status($1)`, [biz]))).state, 'plus');
  for (const [sql] of PAID) await as(db, owner, (tx) => tx.query(sql, [biz]));
  await db.query(`update public.subscriptions set status = 'cancelled' where business_id = $1`, [biz]);
  await as(db, owner, (tx) => tx.query(PAID[0][0], [biz]));
  await db.query(`update public.subscriptions set current_period_end = now() - interval '1 minute' where business_id = $1`, [biz]);
  await assert.rejects(as(db, owner, (tx) => tx.query(PAID[0][0], [biz])), /plus_required/);
  const expiredByStatus = await shop();
  await endFreePeriod(expiredByStatus.biz);
  await grant(expiredByStatus.biz, 'expired', `now() + interval '30 days'`);
  await assert.rejects(as(db, expiredByStatus.owner, (tx) => tx.query(PAID[0][0], [expiredByStatus.biz])), /plus_required/);
});

test('staff accounts need Plus; staff are still told "not allowed" before anything about Plus', async () => {
  const { biz } = await shop();
  const staff = await createUser(db);
  await db.query(`insert into public.business_members (business_id, user_id, role) values ($1, $2, 'staff')`, [biz, staff]);
  await endFreePeriod(biz);
  await assert.rejects(as(db, staff, (tx) => tx.query(PAID[0][0], [biz])), /permission_denied/);
  const another = await createUser(db);
  await assert.rejects(
    db.query(`insert into public.business_members (business_id, user_id, role) values ($1, $2, 'manager')`, [biz, another]),
    /plus_required: staff accounts/,
  );
});

test('a second business needs Plus and never restarts the free period', async () => {
  const { owner, biz } = await shop();
  const second = uuid();
  await as(db, owner, (tx) => tx.query(`select public.create_business($1, 'Second', 'food', 'NG', 'NGN', 'Africa/Lagos')`, [second]));
  const [a, b] = await Promise.all(
    [biz, second].map((id) => db.query(`select free_until from public.businesses where id = $1`, [id]).then((r) => r.rows[0].free_until.getTime())),
  );
  assert.equal(b, a, 'the second business shares the first one’s free period');
  await endFreePeriod(biz);
  await endFreePeriod(second);
  await assert.rejects(
    as(db, owner, (tx) => tx.query(`select public.create_business($1, 'Third', 'food', 'NG', 'NGN', 'Africa/Lagos')`, [uuid()])),
    /plus_required: more than one business/,
  );
  await grant(biz, 'active', `now() + interval '30 days'`);
  await as(db, owner, (tx) => tx.query(`select public.create_business($1, 'Third', 'food', 'NG', 'NGN', 'Africa/Lagos')`, [uuid()]));
});

test('nobody can give themselves Plus or a longer free period', async () => {
  const { owner, biz } = await shop();
  await assert.rejects(
    as(db, owner, (tx) => tx.query(`insert into public.subscriptions (business_id, source, status, current_period_end) values ($1, 'grant', 'active', now() + interval '1 year')`, [biz])),
    /permission denied/,
  );
  await assert.rejects(as(db, owner, (tx) => tx.query(`update public.businesses set free_until = now() + interval '10 years' where id = $1`, [biz])), /permission denied/);
  await assert.rejects(as(db, owner, (tx) => tx.query(`update public.plan_prices set amount_minor = 1`)), /permission denied/);
  const other = await shop();
  await assert.rejects(as(db, other.owner, (tx) => tx.query(`select public.plan_status($1)`, [biz])), /permission_denied/);
  await assert.rejects(as(db, null, (tx) => tx.query(`select public.plan_status($1)`, [biz])), /permission denied/);
});
