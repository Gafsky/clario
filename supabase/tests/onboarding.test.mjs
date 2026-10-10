import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, createUser, as, one, uuid } from './helpers.mjs';

let db;
before(async () => {
  db = await freshDb();
});

const create = (tx, id, name = 'Saad Ventures', tz = 'Africa/Lagos') =>
  one(tx, `select public.create_business($1, $2, 'retail', 'ng', 'ngn', $3)`, [id, name, tz]);

test('creating a business twice with the same id (a retry) makes only one', async () => {
  const user = await createUser(db);
  const id = uuid();
  await as(db, user, async (tx) => {
    assert.equal(await create(tx, id), id);
    assert.equal(await create(tx, id), id);
    assert.equal(Number(await one(tx, `select count(*) from public.businesses`)), 1);
    assert.equal(await one(tx, `select country_code from public.businesses where id = $1`, [id]), 'NG');
    assert.equal(await one(tx, `select role from public.business_members where business_id = $1`, [id]), 'owner');
  });
});

test("someone else cannot claim or overwrite a business by reusing its id", async () => {
  const a = await createUser(db);
  const b = await createUser(db);
  const id = uuid();
  await as(db, a, (tx) => create(tx, id));
  await assert.rejects(as(db, b, (tx) => create(tx, id, 'Hijack')), /business_id_conflict/);
  const name = await as(db, a, (tx) => one(tx, `select name from public.businesses where id = $1`, [id]));
  assert.equal(name, 'Saad Ventures');
});

test('business names are trimmed and must not be empty or too long', async () => {
  const user = await createUser(db);
  await as(db, user, async (tx) => {
    const id = await create(tx, uuid(), '   Mama Put Kitchen   ');
    assert.equal(await one(tx, `select name from public.businesses where id = $1`, [id]), 'Mama Put Kitchen');
  });
  await assert.rejects(as(db, user, (tx) => create(tx, uuid(), '   ')), /invalid_input/);
  await assert.rejects(as(db, user, (tx) => create(tx, uuid(), 'x'.repeat(121))), /invalid_input/);
});

test("Home figures follow the business's own time zone and compare like with like", async () => {
  const user = await createUser(db);
  const biz = uuid();
  const now = '2026-10-01T10:00:00Z'; // 11:00 in Lagos
  const s = await as(db, user, async (tx) => {
    await create(tx, biz);
    const p = uuid();
    await tx.query(`select public.create_product($1, $2, 'Shirt', 100000, 50000, 100)`, [biz, p]);
    const sell = (at, naira) => tx.query(`select public.record_sale($1, $2, $3::jsonb, $4)`, [
      uuid(), biz, JSON.stringify([{ product_id: p, quantity: 1, total_minor: naira * 100 }]), at]);
    await sell('2026-09-30T23:30:00Z', 1000); // 00:30 on 1 Oct in Lagos → today
    await sell('2026-10-01T09:00:00Z', 2000); // today, 10:00 Lagos
    await sell('2026-09-30T08:00:00Z', 4000); // yesterday 09:00 Lagos → before "this time yesterday"
    await sell('2026-09-30T20:00:00Z', 8000); // yesterday 21:00 Lagos → after, not compared yet
    return one(tx, `select public.home_summary($1, 'today', $2)`, [biz, now]);
  });
  assert.equal(s.current.revenue_minor, 300000);
  assert.equal(s.previous.revenue_minor, 400000);
  assert.equal(s.from, '2026-09-30T23:00:00+00:00'); // midnight in Lagos
});

test('week starts on Monday and month on the 1st, in local time', async () => {
  const user = await createUser(db);
  const biz = uuid();
  const [week, month] = await as(db, user, async (tx) => {
    await create(tx, biz);
    return [
      await one(tx, `select public.home_summary($1, 'week', '2026-10-01T10:00:00Z')`, [biz]), // a Thursday
      await one(tx, `select public.home_summary($1, 'month', '2026-10-01T10:00:00Z')`, [biz]),
    ];
  });
  assert.equal(week.from, '2026-09-27T23:00:00+00:00'); // Monday 28 Sep, 00:00 Lagos
  assert.equal(month.from, '2026-09-30T23:00:00+00:00'); // 1 Oct, 00:00 Lagos
  assert.equal(week.current.revenue_minor, 0);
});

test('Home figures are private to the business', async () => {
  const owner = await createUser(db);
  const stranger = await createUser(db);
  const biz = uuid();
  await as(db, owner, (tx) => create(tx, biz));
  await assert.rejects(as(db, stranger, (tx) => tx.query(`select public.home_summary($1, 'today')`, [biz])), /permission_denied/);
  await assert.rejects(as(db, null, (tx) => tx.query(`select public.home_summary($1, 'today')`, [biz])), /permission denied/);
  await assert.rejects(as(db, owner, (tx) => tx.query(`select public.home_summary($1, 'year')`, [biz])), /invalid_input/);
});

test("Home figures follow the phone's time zone when it sends one", async () => {
  const user = await createUser(db);
  const biz = uuid();
  const now = '2026-10-01T10:00:00Z';
  const [lagos, tokyo, unknown] = await as(db, user, async (tx) => {
    await create(tx, biz); // saved as Africa/Lagos
    return [
      await one(tx, `select public.home_summary($1, 'today', $2)`, [biz, now]),
      await one(tx, `select public.home_summary($1, 'today', $2, 'Asia/Tokyo')`, [biz, now]),
      await one(tx, `select public.home_summary($1, 'today', $2, 'Not/AZone')`, [biz, now]),
    ];
  });
  assert.equal(lagos.timezone, 'Africa/Lagos');
  assert.equal(tokyo.timezone, 'Asia/Tokyo');
  assert.equal(tokyo.from, '2026-09-30T15:00:00+00:00'); // midnight 1 Oct in Tokyo
  assert.equal(unknown.timezone, 'Africa/Lagos'); // unknown zone falls back, never errors
});
