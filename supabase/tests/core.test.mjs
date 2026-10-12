import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { freshDb, createUser, as, one, uuid } from './helpers.mjs';

const naira = (n) => n * 100; // amounts are stored in kobo
const DAY_START = '2026-10-01T00:00:00Z';
const DAY_END = '2026-10-02T00:00:00Z';
const NOON = '2026-10-01T12:00:00Z';

let db;
before(async () => {
  db = await freshDb();
});

async function newBusiness(currency = 'NGN') {
  const owner = await createUser(db);
  const businessId = await as(db, owner, (tx) =>
    one(tx, `select public.create_business($2, 'Ade Stores', 'retail', 'NG', $1, 'Africa/Lagos')`, [currency, uuid()]));
  return { owner, businessId };
}

async function addMember(businessId, role) {
  const user = await createUser(db);
  await db.query(
    `insert into public.business_members (business_id, user_id, role) values ($1, $2, $3)`,
    [businessId, user, role]);
  return user;
}

async function newProduct(tx, businessId, { price, cost, qty = 0 }) {
  const id = uuid();
  await tx.query(
    `select public.create_product($1, $2, 'Shirt', $3, $4, $5)`,
    [businessId, id, naira(price), cost == null ? null : naira(cost), qty]);
  return id;
}

async function sell(tx, businessId, productId, qty, total, at = NOON) {
  const id = uuid();
  await tx.query(`select public.record_sale($1, $2, $3::jsonb, $4)`, [
    id, businessId, JSON.stringify([{ product_id: productId, quantity: qty, total_minor: naira(total) }]), at]);
  return id;
}

const summary = (tx, businessId) =>
  one(tx, `select public.period_summary($1, $2, $3)`, [businessId, DAY_START, DAY_END]);

// ------------------------------------------------------------ onboarding

test('creating a business makes the creator its owner', async () => {
  const { owner, businessId } = await newBusiness();
  const role = await as(db, owner, (tx) =>
    one(tx, `select role from public.business_members where business_id = $1`, [businessId]));
  assert.equal(role, 'owner');
});

test('a business cannot be created with an unknown currency or timezone', async () => {
  const user = await createUser(db);
  await assert.rejects(as(db, user, (tx) =>
    tx.query(`select public.create_business(gen_random_uuid(), 'X', 'retail', 'NG', 'XYZ', 'UTC')`)));
  await assert.rejects(as(db, user, (tx) =>
    tx.query(`select public.create_business(gen_random_uuid(), 'X', 'retail', 'NG', 'NGN', 'Mars/Base')`)), /timezone/);
});

// ------------------------------------------------------------ profit math

test('profit uses the actual selling price, not the target price', async () => {
  const { owner, businessId } = await newBusiness();
  const s = await as(db, owner, async (tx) => {
    const shirt = await newProduct(tx, businessId, { price: 700, cost: 500, qty: 10 });
    await sell(tx, businessId, shirt, 1, 700); // profit 200
    await sell(tx, businessId, shirt, 1, 600); // profit 100
    await sell(tx, businessId, shirt, 1, 400); // loss 100
    return summary(tx, businessId);
  });
  assert.equal(s.revenue_minor, naira(1700));
  assert.equal(s.cost_of_goods_sold_minor, naira(1500));
  assert.equal(s.gross_profit_minor, naira(200));
});

test('selling reduces stock', async () => {
  const { owner, businessId } = await newBusiness();
  const stock = await as(db, owner, async (tx) => {
    const shirt = await newProduct(tx, businessId, { price: 700, cost: 500, qty: 10 });
    await sell(tx, businessId, shirt, 3, 2100);
    return one(tx, `select stock_quantity from public.products where id = $1`, [shirt]);
  });
  assert.equal(Number(stock), 7);
});

test('changing the cost later does not rewrite past profit', async () => {
  const { owner, businessId } = await newBusiness();
  const s = await as(db, owner, async (tx) => {
    const shirt = await newProduct(tx, businessId, { price: 700, cost: 500, qty: 10 });
    await sell(tx, businessId, shirt, 1, 700);
    // Restock at a much higher price; the earlier sale keeps its ₦500 cost.
    await tx.query(`select public.record_stock_purchase($1, $2, $3::jsonb)`, [
      uuid(), businessId, JSON.stringify([{ product_id: shirt, quantity: 9, total_minor: naira(9 * 900) }])]);
    return summary(tx, businessId);
  });
  assert.equal(s.gross_profit_minor, naira(200));
});

test('restocking at a new price gives a weighted-average cost', async () => {
  const { owner, businessId } = await newBusiness();
  const cost = await as(db, owner, async (tx) => {
    const shirt = await newProduct(tx, businessId, { price: 700, cost: 500, qty: 10 });
    await tx.query(`select public.record_stock_purchase($1, $2, $3::jsonb)`, [
      uuid(), businessId, JSON.stringify([{ product_id: shirt, quantity: 10, total_minor: naira(7000) }])]);
    return one(tx, `select unit_cost_minor from public.product_costs where product_id = $1`, [shirt]);
  });
  assert.equal(Number(cost), naira(600)); // (10×500 + 10×700) / 20
});

test('a sale of a product with no known cost is flagged, not guessed', async () => {
  const { owner, businessId } = await newBusiness();
  const s = await as(db, owner, async (tx) => {
    const shirt = await newProduct(tx, businessId, { price: 700, cost: null, qty: 5 });
    await sell(tx, businessId, shirt, 1, 700);
    return summary(tx, businessId);
  });
  assert.equal(s.revenue_minor, naira(700));
  assert.equal(s.gross_profit_minor, 0);
  assert.equal(s.sale_lines_missing_cost, 1);
});

// ------------------------------------- keeping money categories separate

test('expenses, withdrawals and loans never count as sales or each other', async () => {
  const { owner, businessId } = await newBusiness();
  const s = await as(db, owner, async (tx) => {
    const shirt = await newProduct(tx, businessId, { price: 700, cost: 500, qty: 10 });
    await sell(tx, businessId, shirt, 1, 700);
    const money = (kind, amount, cat = null) => tx.query(
      `select public.record_money_entry($1, $2, $3, $4, $5, $6)`,
      [uuid(), businessId, kind, naira(amount), NOON, cat]);
    await money('expense', 80, 'transport');
    await money('owner_withdrawal', 30000);
    await money('financing_in', 100000);
    return summary(tx, businessId);
  });
  assert.equal(s.revenue_minor, naira(700));
  assert.equal(s.expenses_minor, naira(80));
  assert.equal(s.net_profit_minor, naira(120)); // 200 gross − 80 expense; withdrawal is NOT an expense
  assert.equal(s.owner_withdrawals_minor, naira(30000));
  assert.equal(s.financing_in_minor, naira(100000)); // loan is NOT revenue
});

// ----------------------------------------------- history and corrections

test('a reversal cancels a sale, restores stock, and can only happen once', async () => {
  const { owner, businessId } = await newBusiness();
  await as(db, owner, async (tx) => {
    const shirt = await newProduct(tx, businessId, { price: 700, cost: 500, qty: 10 });
    const sale = await sell(tx, businessId, shirt, 2, 1400);
    await tx.query(`select public.reverse_entry($1, $2, 'Typed the wrong quantity')`, [uuid(), sale]);

    const s = await summary(tx, businessId);
    assert.equal(s.revenue_minor, 0);
    assert.equal(s.gross_profit_minor, 0);
    assert.equal(Number(await one(tx, `select stock_quantity from public.products where id = $1`, [shirt])), 10);
    // Both the original and its reversal stay in the history.
    assert.equal(Number(await one(tx, `select count(*) from public.entries where kind = 'sale' and business_id = $1`, [businessId])), 2);
  });
  await assert.rejects(as(db, owner, async (tx) => {
    const sale = await one(tx, `select id from public.entries where business_id = $1 and reverses_entry_id is null and kind = 'sale'`, [businessId]);
    await tx.query(`select public.reverse_entry($1, $2, 'again')`, [uuid(), sale]);
  }), /already been reversed/);
});

test('recorded entries cannot be edited or deleted, even by the owner', async () => {
  const { owner, businessId } = await newBusiness();
  const saleId = await as(db, owner, async (tx) => {
    const shirt = await newProduct(tx, businessId, { price: 700, cost: 500, qty: 10 });
    return sell(tx, businessId, shirt, 1, 700);
  });
  await assert.rejects(as(db, owner, (tx) =>
    tx.query(`update public.entries set amount_minor = 1 where id = $1`, [saleId])), /permission denied/);
  await assert.rejects(as(db, owner, (tx) =>
    tx.query(`delete from public.entries where id = $1`, [saleId])), /permission denied/);
  // Even with full database access, the history is protected.
  await assert.rejects(db.query(`delete from public.entries where id = $1`, [saleId]), /append-only/);
});

test('sending the same sale twice (e.g. a retry on bad network) records it once', async () => {
  const { owner, businessId } = await newBusiness();
  const count = await as(db, owner, async (tx) => {
    const shirt = await newProduct(tx, businessId, { price: 700, cost: 500, qty: 10 });
    const id = uuid();
    const args = [id, businessId, JSON.stringify([{ product_id: shirt, quantity: 1, total_minor: naira(700) }])];
    await tx.query(`select public.record_sale($1, $2, $3::jsonb)`, args);
    await tx.query(`select public.record_sale($1, $2, $3::jsonb)`, args);
    return one(tx, `select stock_quantity from public.products where id = $1`, [shirt]);
  });
  assert.equal(Number(count), 9);
});

test('product changes are written to the audit log, stock movements are not', async () => {
  const { owner, businessId } = await newBusiness();
  const actions = await as(db, owner, async (tx) => {
    const shirt = await newProduct(tx, businessId, { price: 700, cost: 500, qty: 10 });
    await sell(tx, businessId, shirt, 1, 700);
    const { rows } = await tx.query(
      `select table_name, action, actor_id from public.audit_log where record_id = $1 order by id`, [shirt]);
    return rows;
  });
  assert.deepEqual(actions.map((r) => `${r.table_name}.${r.action}`), ['products.insert', 'product_costs.insert']);
  assert.ok(actions.every((r) => r.actor_id === owner));
});

test('the currency cannot change once money has been recorded', async () => {
  const { owner, businessId } = await newBusiness();
  await as(db, owner, (tx) => tx.query(
    `select public.record_money_entry($1, $2, 'expense', 100, now(), 'rent')`, [uuid(), businessId]));
  await assert.rejects(
    db.query(`update public.businesses set currency_code = 'USD' where id = $1`, [businessId]), /currency_locked/);
});

// --------------------------------------------------------------- debts

test('debts track payments and reject overpayment', async () => {
  const { owner, businessId } = await newBusiness();
  const staff = await addMember(businessId, 'staff');
  const debtId = uuid();
  await as(db, staff, async (tx) => {
    await tx.query(`select public.create_debt($1, $2, 'John', $3)`, [debtId, businessId, naira(15000)]);
    await tx.query(`select public.record_debt_payment($1, $2, $3)`, [uuid(), debtId, naira(5000)]);
  });
  const balance = await as(db, owner, (tx) =>
    one(tx, `select balance_minor from public.debt_balances where debt_id = $1`, [debtId]));
  assert.equal(Number(balance), naira(10000));
  await assert.rejects(as(db, staff, (tx) =>
    tx.query(`select public.record_debt_payment($1, $2, $3)`, [uuid(), debtId, naira(10001)])), /not more than what is owed/);
});

// -------------------------------------------------- staff permissions

test('staff can sell but cannot see costs, profit, expenses or withdrawals', async () => {
  const { owner, businessId } = await newBusiness();
  const staff = await addMember(businessId, 'staff');
  const shirt = await as(db, owner, async (tx) => {
    const id = await newProduct(tx, businessId, { price: 700, cost: 500, qty: 10 });
    await tx.query(`select public.record_money_entry($1, $2, 'owner_withdrawal', 5000)`, [uuid(), businessId]);
    await tx.query(`select public.record_money_entry($1, $2, 'expense', 5000, now(), 'rent')`, [uuid(), businessId]);
    await sell(tx, businessId, id, 1, 700, new Date().toISOString());
    return id;
  });

  await as(db, staff, async (tx) => {
    await sell(tx, businessId, shirt, 1, 700, new Date().toISOString());
    assert.equal(Number(await one(tx, `select count(*) from public.products`)), 1);
    assert.equal(Number(await one(tx, `select count(*) from public.product_costs`)), 0);
    assert.equal(Number(await one(tx, `select count(*) from public.entry_line_costs`)), 0);
    // Only their own sale is visible; no expenses or withdrawals.
    const { rows } = await tx.query(`select kind, recorded_by from public.entries`);
    assert.deepEqual(rows.map((r) => r.kind), ['sale']);
    assert.equal(rows[0].recorded_by, staff);

    const s = await one(tx, `select public.period_summary($1, now() - interval '1 day', now() + interval '1 day')`, [businessId]);
    assert.equal(s.revenue_minor, null);
    assert.equal(s.gross_profit_minor, null);
    assert.equal(s.expenses_minor, null);
    assert.equal(s.owner_withdrawals_minor, null);
  });

  for (const attempt of [
    `select public.record_money_entry('${uuid()}', '${businessId}', 'expense', 100, now(), 'rent')`,
    `select public.record_money_entry('${uuid()}', '${businessId}', 'owner_withdrawal', 100)`,
    `select public.create_product('${businessId}', '${uuid()}', 'Hat', 100)`,
    `select public.record_stock_adjustment('${uuid()}', '${businessId}', '[{"product_id":"${shirt}","quantity":5}]', 'other')`,
  ]) {
    await assert.rejects(as(db, staff, (tx) => tx.query(attempt)), /permission_denied/, attempt);
  }
});

test('staff cannot reverse sales', async () => {
  const { owner, businessId } = await newBusiness();
  const staff = await addMember(businessId, 'staff');
  const saleId = await as(db, owner, async (tx) => {
    const shirt = await newProduct(tx, businessId, { price: 700, cost: 500, qty: 10 });
    return sell(tx, businessId, shirt, 1, 700);
  });
  await assert.rejects(as(db, staff, (tx) =>
    tx.query(`select public.reverse_entry($1, $2, 'oops')`, [uuid(), saleId])), /permission_denied/);
});

test('a manager sees profit but not owner withdrawals, loans or the audit log', async () => {
  const { owner, businessId } = await newBusiness();
  const manager = await addMember(businessId, 'manager');
  await as(db, owner, async (tx) => {
    const shirt = await newProduct(tx, businessId, { price: 700, cost: 500, qty: 10 });
    await sell(tx, businessId, shirt, 1, 700);
    await tx.query(`select public.record_money_entry($1, $2, 'owner_withdrawal', 5000, $3)`, [uuid(), businessId, NOON]);
  });
  await as(db, manager, async (tx) => {
    const s = await summary(tx, businessId);
    assert.equal(s.gross_profit_minor, naira(200));
    assert.equal(s.owner_withdrawals_minor, null);
    assert.equal(s.financing_in_minor, null);
    assert.equal(Number(await one(tx, `select count(*) from public.entries where kind = 'owner_withdrawal'`)), 0);
    assert.equal(Number(await one(tx, `select count(*) from public.audit_log`)), 0);
  });
});

test('a revoked member loses all access immediately', async () => {
  const { owner, businessId } = await newBusiness();
  const staff = await addMember(businessId, 'staff');
  await as(db, owner, (tx) => newProduct(tx, businessId, { price: 700, cost: 500, qty: 10 }));
  await db.query(
    `update public.business_members set status = 'revoked', revoked_at = now() where user_id = $1`, [staff]);
  await as(db, staff, async (tx) => {
    assert.equal(Number(await one(tx, `select count(*) from public.businesses`)), 0);
    assert.equal(Number(await one(tx, `select count(*) from public.products`)), 0);
  });
});

// ------------------------------------------------ business isolation

test('one business can never see or touch another business', async () => {
  const a = await newBusiness();
  const b = await newBusiness();
  const bShirt = await as(db, b.owner, (tx) => newProduct(tx, b.businessId, { price: 700, cost: 500, qty: 10 }));
  await as(db, b.owner, (tx) => sell(tx, b.businessId, bShirt, 1, 700));

  await as(db, a.owner, async (tx) => {
    for (const table of ['businesses', 'business_members', 'products', 'product_costs', 'entries',
                         'entry_lines', 'entry_line_costs', 'debts', 'audit_log']) {
      const n = await one(tx, `select count(*) from public.${table} where business_id = $1`
        .replace('business_id', table === 'businesses' ? 'id' : 'business_id'), [b.businessId]);
      assert.equal(Number(n), 0, `leak in ${table}`);
    }
  });

  // Can't read B's numbers, record into B, or sell B's product inside A.
  await assert.rejects(as(db, a.owner, (tx) => summary(tx, b.businessId)), /permission_denied/);
  await assert.rejects(as(db, a.owner, (tx) => sell(tx, b.businessId, bShirt, 1, 700)), /permission_denied/);
  await assert.rejects(as(db, a.owner, (tx) => sell(tx, a.businessId, bShirt, 1, 700)), /product_not_found/);
  // Can't reverse B's entries either.
  const bSale = await as(db, b.owner, (tx) => one(tx, `select id from public.entries where kind = 'sale' and business_id = $1`, [b.businessId]));
  await assert.rejects(as(db, a.owner, (tx) =>
    tx.query(`select public.reverse_entry($1, $2, 'x')`, [uuid(), bSale])), /permission_denied/);
});

test('signed-out visitors can read nothing and call nothing', async () => {
  const { businessId } = await newBusiness();
  await assert.rejects(as(db, null, (tx) => tx.query(`select * from public.businesses`)), /permission denied/);
  await assert.rejects(as(db, null, (tx) => tx.query(`select * from public.entries`)), /permission denied/);
  await assert.rejects(as(db, null, (tx) =>
    tx.query(`select public.period_summary($1, now() - interval '1 day', now())`, [businessId])), /permission denied/);
  await assert.rejects(as(db, null, (tx) =>
    tx.query(`select public.create_business(gen_random_uuid(), 'X', 'retail', 'NG', 'NGN')`)), /permission denied/);
});

test('internal helpers cannot be called directly to skip permission checks', async () => {
  const { businessId } = await newBusiness();
  const staff = await addMember(businessId, 'staff');
  await assert.rejects(as(db, staff, (tx) => tx.query(
    `select private.insert_stock_adjustment($1, $2, '[]', 'other', now(), null)`, [uuid(), businessId])),
    /permission denied/);
  await assert.rejects(as(db, staff, (tx) => tx.query(
    `select private.audit_row_change()`)), /permission denied|trigger/);
});

test('signed-in users cannot write tables directly, only through the checked functions', async () => {
  const { owner, businessId } = await newBusiness();
  await assert.rejects(as(db, owner, (tx) => tx.query(
    `insert into public.entries (id, business_id, kind, occurred_at, amount_minor, currency_code, recorded_by)
     values ($1, $2, 'sale', now(), 100, 'NGN', $3)`, [uuid(), businessId, owner])), /permission denied/);
  await assert.rejects(as(db, owner, (tx) => tx.query(
    `insert into public.business_members (business_id, user_id, role) values ($1, $2, 'owner')`,
    [businessId, owner])), /permission denied/);
  await assert.rejects(as(db, owner, (tx) => tx.query(
    `update public.products set stock_quantity = 1000 where business_id = $1`, [businessId])), /permission denied/);
});

// ------------------------------------------------------ bad input

test('malformed or unsafe input is rejected with a clear error', async () => {
  const { owner, businessId } = await newBusiness();
  const shirt = await as(db, owner, (tx) => newProduct(tx, businessId, { price: 700, cost: 500, qty: 10 }));
  const bad = [
    [],
    [{ product_id: shirt, quantity: -1, total_minor: 100 }],
    [{ product_id: shirt, quantity: 0, total_minor: 100 }],
    [{ product_id: shirt, quantity: 1, total_minor: -100 }],
    [{ product_id: shirt, quantity: 1.0005, total_minor: 100 }],
    [{ product_id: 'not-a-uuid', quantity: 1, total_minor: 100 }],
    [{ product_id: shirt, quantity: 1, total_minor: 1.5 }],
    [{ product_id: shirt, quantity: 1, total_minor: 1 }, { product_id: shirt, quantity: 1, total_minor: 1 }],
  ];
  for (const lines of bad) {
    await assert.rejects(as(db, owner, (tx) => tx.query(
      `select public.record_sale($1, $2, $3::jsonb)`, [uuid(), businessId, JSON.stringify(lines)])),
      /invalid_input/, JSON.stringify(lines));
  }
  await assert.rejects(as(db, owner, (tx) => tx.query(
    `select public.record_money_entry($1, $2, 'expense', 0, now(), 'rent')`, [uuid(), businessId])), /invalid_input/);
  await assert.rejects(as(db, owner, (tx) => tx.query(
    `select public.record_sale($1, $2, $3::jsonb, now() + interval '7 days')`,
    [uuid(), businessId, JSON.stringify([{ product_id: shirt, quantity: 1, total_minor: 100 }])])), /invalid_input/);
});

// ------------------------------------------------------ sign-in profiles

test('a new account takes its display name from Google, safely', async () => {
  const insert = async (meta) => {
    const { rows } = await db.query(
      `insert into auth.users (raw_user_meta_data) values ($1::jsonb) returning id`, [JSON.stringify(meta)]);
    return one(db, `select display_name from public.profiles where user_id = $1`, [rows[0].id]);
  };
  assert.equal(await insert({ full_name: 'Adeola Bello' }), 'Adeola Bello');
  assert.equal(await insert({ name: '  Tunde  ' }), 'Tunde');
  assert.equal(await insert({}), null);
  assert.equal((await insert({ full_name: 'x'.repeat(200) })).length, 80);
});

test("a staff member sees the owner's correction of their own sale, and nothing else of the owner's", async () => {
  const { owner, businessId } = await newBusiness();
  const staff = await addMember(businessId, 'staff');
  const shirt = await as(db, owner, (tx) => newProduct(tx, businessId, { price: 700, cost: 500, qty: 10 }));
  const staffSale = await as(db, staff, (tx) => sell(tx, businessId, shirt, 1, 700));
  const ownerSale = await as(db, owner, (tx) => sell(tx, businessId, shirt, 1, 700));
  await as(db, owner, async (tx) => {
    await tx.query(`select public.reverse_entry($1, $2, 'Wrong price')`, [uuid(), staffSale]);
    await tx.query(`select public.reverse_entry($1, $2, 'Duplicate')`, [uuid(), ownerSale]);
  });
  await as(db, staff, async (tx) => {
    const { rows } = await tx.query(`select id, reverses_entry_id, note from public.entries order by recorded_at`);
    assert.equal(rows.length, 2); // their sale + its correction
    assert.equal(rows[1].reverses_entry_id, staffSale);
    assert.equal(rows[1].note, 'Wrong price');
    assert.ok(!rows.some((r) => r.id === ownerSale || r.reverses_entry_id === ownerSale));
    // The correction's lines are visible too (stock went back up by 1).
    assert.equal(Number(await one(tx, `select count(*) from public.entry_lines`)), 2);
  });
});

test('a manager can record expenses but not money taken out or loans', async () => {
  const { businessId } = await newBusiness();
  const manager = await addMember(businessId, 'manager');
  await as(db, manager, (tx) => tx.query(`select public.record_money_entry($1, $2, 'expense', 5000, now(), 'transport')`, [uuid(), businessId]));
  await assert.rejects(as(db, manager, (tx) => tx.query(`select public.record_money_entry($1, $2, 'owner_withdrawal', 5000)`, [uuid(), businessId])), /permission_denied/);
  await assert.rejects(as(db, manager, (tx) => tx.query(`select public.record_money_entry($1, $2, 'financing_in', 5000)`, [uuid(), businessId])), /permission_denied/);
});

test('an expense recorded for yesterday counts in yesterday, not today', async () => {
  const { owner, businessId } = await newBusiness();
  const s = await as(db, owner, async (tx) => {
    await tx.query(`select public.record_money_entry($1, $2, 'expense', 80000, now() - interval '1 day', 'rent')`, [uuid(), businessId]);
    return one(tx, `select public.home_summary($1, 'today', now(), 'UTC')`, [businessId]);
  });
  assert.equal(s.current.expenses_minor, 0);
});
