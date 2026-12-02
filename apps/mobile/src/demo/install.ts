// Demo build only (web, EXPO_PUBLIC_DEMO=1): Clario with a sample shop, for
// showing the app on social media. It never talks to Clario's database: every
// request the app makes is answered here from the sample data below, in memory.
// Imported first in app/_layout.tsx, so it runs before the database client starts.
import { Platform } from 'react-native';

const DEMO = Platform.OS === 'web' && process.env.EXPO_PUBLIC_DEMO === '1';

if (DEMO) install();

function install() {
  const uid = '00000000-0000-4000-8000-000000000001';
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const exp = Math.floor(Date.now() / 1000) + 30 * 86400;
  const session = {
    access_token: `${b64({ alg: 'none' })}.${b64({ sub: uid, exp, role: 'authenticated' })}.demo`,
    token_type: 'bearer',
    expires_in: 30 * 86400,
    expires_at: exp,
    refresh_token: 'demo',
    user: { id: uid, aud: 'authenticated', email: 'demo@clario.app', app_metadata: { provider: 'google' }, user_metadata: { full_name: 'Amaka Obi' }, created_at: '2026-10-09T00:00:00Z' },
  };
  try {
    localStorage.setItem(`sb-${new URL(process.env.EXPO_PUBLIC_SUPABASE_URL!).hostname.split('.')[0]}-auth-token`, JSON.stringify(session));
  } catch {
    // Private browsing: the demo still loads, signed out.
  }

  const N = (naira: number) => naira * 100;
  const perms = ['business.view', 'business.manage', 'members.manage', 'products.view', 'products.manage', 'products.view_cost', 'purchases.record', 'purchases.view', 'stock.adjust', 'sales.record', 'sales.view_all', 'finance.view_profit', 'expenses.record', 'expenses.view', 'withdrawals.record', 'withdrawals.view', 'financing.record', 'financing.view', 'debts.record', 'debts.view', 'entries.reverse', 'audit.view', 'subscription.manage', 'ai.use'];
  const business = { role: 'owner', businesses: { id: 'b1', name: 'Amaka Fashion Store (demo)', business_type: 'retail', country_code: 'NG', currency_code: 'NGN', timezone: 'Africa/Lagos' } };
  type Product = { id: string; name: string; category: string; sku: null; selling_price_minor: number; target_price_minor: null; stock_quantity: number; track_stock: boolean; low_stock_threshold: number; notes: null; archived_at: null; product_costs: { unit_cost_minor: number }[] };
  const prod = (id: string, name: string, category: string, price: number, cost: number, stock: number, low: number): Product => ({ id, name, category, sku: null, selling_price_minor: N(price), target_price_minor: null, stock_quantity: stock, track_stock: true, low_stock_threshold: low, notes: null, archived_at: null, product_costs: [{ unit_cost_minor: N(cost) }] });
  const products = [
    prod('p1', 'Ankara fabric (6 yards)', 'Fabric', 12000, 8500, 3, 4),
    prod('p2', 'Plain shirt', 'Clothing', 5000, 3500, 24, 5),
    prod('p3', 'Lace fabric (5 yards)', 'Fabric', 25000, 17000, 9, 3),
    prod('p4', 'Men’s kaftan', 'Clothing', 18000, 12500, 7, 3),
    prod('p5', 'Gele head tie', 'Accessories', 4500, 2800, 2, 4),
    prod('p6', 'Leather slippers', 'Footwear', 9000, 6000, 15, 4),
    prod('p7', 'Beaded necklace', 'Accessories', 3500, 1800, 30, 6),
    prod('p8', 'Children’s gown', 'Clothing', 7500, 4800, 11, 3),
  ];
  const byId = (id: string) => products.find((p) => p.id === id)!;
  const at = (hh: number, mm: number) => {
    const d = new Date();
    d.setHours(hh, mm, 0, 0);
    return d.toISOString();
  };
  const line = (id: string, pid: string, q: number, total?: number) => {
    const p = byId(pid);
    const c = p.product_costs[0].unit_cost_minor;
    return { id, product_id: pid, quantity: q, line_total_minor: total ?? p.selling_price_minor * q, products: { name: p.name }, entry_line_costs: [{ unit_cost_minor: c, cost_total_minor: c * q }] };
  };
  type Line = ReturnType<typeof line>;
  type Entry = { id: string; kind: string; occurred_at: string; recorded_at: string; recorded_by: string; amount_minor: number; counterparty_name: string | null; note: string | null; adjustment_reason: null; expense_category: string | null; reverses_entry_id: null; entry_lines: Line[] };
  const sale = (id: string, t: string, who: string | null, lines: Line[]): Entry => ({ id, kind: 'sale', occurred_at: t, recorded_at: t, recorded_by: uid, amount_minor: lines.reduce((s, l) => s + l.line_total_minor, 0), counterparty_name: who, note: null, adjustment_reason: null, expense_category: null, reverses_entry_id: null, entry_lines: lines });
  const expense = (id: string, t: string, amount: number, note: string, category: string): Entry => ({ id, kind: 'expense', occurred_at: t, recorded_at: t, recorded_by: uid, amount_minor: amount, counterparty_name: null, note, adjustment_reason: null, expense_category: category, reverses_entry_id: null, entry_lines: [] });
  const entries: Entry[] = [
    sale('e1', at(16, 40), 'Mrs Adeyemi', [line('l1', 'p3', 2), line('l1b', 'p5', 1)]),
    expense('e2', at(15, 5), N(4500), 'Keke to the market', 'transport'),
    sale('e3', at(13, 22), null, [line('l3', 'p4', 2), line('l3b', 'p6', 1)]),
    sale('e4', at(11, 48), 'Chioma', [line('l4', 'p1', 3), line('l4b', 'p7', 2)]),
    expense('e5', at(10, 15), N(8000), 'Electricity token', 'electricity'),
    sale('e6', at(9, 30), null, [line('l6', 'p2', 4), line('l6b', 'p8', 1)]),
  ];
  // Today's figures move when a sale or expense is recorded in the demo.
  const today = { revenue: N(182000), cogs: N(121250), expenses: N(12500) };
  const fig = (rev: number, cogs: number, exps: number) => ({ currency_code: 'NGN', revenue_minor: rev, cost_of_goods_sold_minor: cogs, gross_profit_minor: rev - cogs, sale_lines_missing_cost: 0, expenses_minor: exps, net_profit_minor: rev - cogs - exps, owner_withdrawals_minor: 0, financing_in_minor: 0 });
  const day = (n: number) => {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const debtRow = (id: string, name: string, amount: number, paid: number, due: string, reason: string) => ({ debt_id: id, business_id: 'b1', debtor_name: name, reason, notes: null, amount_minor: N(amount), paid_minor: N(paid), balance_minor: N(amount - paid), incurred_on: day(-10), due_on: due, sale_entry_id: null, written_off_at: null, write_off_reason: null, status: amount - paid <= 0 ? 'settled' : 'open', created_at: new Date().toISOString() });
  const debts = [
    debtRow('d1', 'John Okafor', 15000, 5000, day(-3), 'Sale on credit'),
    debtRow('d2', 'Mama Tunde', 8000, 0, day(0), 'Gele head tie and slippers'),
    debtRow('d3', 'Chidi', 25000, 10000, day(12), 'Lace fabric'),
    debtRow('d4', 'Aisha', 6000, 0, day(20), 'Children’s gown'),
    debtRow('d5', 'Blessing', 6000, 6000, day(-20), 'Beaded necklace'),
  ];
  const team = [
    { user_id: uid, display_name: 'Amaka Obi', role: 'owner', joined_at: '2026-10-09' },
    { user_id: 'u2', display_name: 'Tolu Ade', role: 'staff', joined_at: '2026-11-01' },
  ];

  const ok = (body: unknown, count?: number) =>
    new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json', 'access-control-expose-headers': 'content-range', 'content-range': `*/${count ?? (Array.isArray(body) ? body.length : 1)}` },
    });
  const fail = (message: string) => new Response(JSON.stringify({ code: 'P0001', message }), { status: 400, headers: { 'content-type': 'application/json' } });

  const realFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (!/supabase\.co/.test(raw)) return realFetch(input, init);
    const u = decodeURIComponent(raw);
    const method = (init?.method ?? 'GET').toUpperCase();
    const body = typeof init?.body === 'string' ? JSON.parse(init.body || '{}') : {};
    const rpc = u.match(/\/rest\/v1\/rpc\/(\w+)/)?.[1];

    if (rpc === 'plan_status') return ok({ state: 'free_period', free_days_left: 60, free_until: new Date(Date.now() + 60 * 86400000).toISOString(), plus_until: null, currency_code: 'NGN', price_app_minor: 100000, price_web_minor: 80000 });
    if (rpc === 'home_summary') return ok({ period: 'today', current: fig(today.revenue, today.cogs, today.expenses), previous: fig(N(165500), N(110850), N(12500)) });
    if (rpc === 'daily_series') {
      const n = body.p_days ?? 7;
      const shape = [38000, 42150, 48250, -6000, 31000, 0, 52000];
      return ok(Array.from({ length: n }, (_, i) => {
        const v = shape[(i + 7 * n) % 7];
        return { day: day(i - n + 1), revenue_minor: N(Math.max(0, v) * 4), profit_minor: N(v), expenses_minor: N(5000) };
      }));
    }
    if (rpc === 'top_products') {
      const top: [string, string, number, number, number][] = [['p3', 'Lace fabric (5 yards)', 14, 350000, 112000], ['p4', 'Men’s kaftan', 9, 162000, 49500], ['p1', 'Ankara fabric (6 yards)', 11, 132000, 38500], ['p2', 'Plain shirt', 20, 100000, 30000]];
      return ok(top.map(([product_id, product_name, quantity, r, g]) => ({ product_id, product_name, quantity, revenue_minor: N(r), profit_minor: N(g), lines_missing_cost: 0 })));
    }
    if (rpc === 'expenses_by_category') return ok([['rent', 'Rent', 60000], ['transport', 'Transport', 24500], ['electricity', 'Electricity', 16000]].map(([category, label, t]) => ({ category, label, total_minor: N(t as number) })));
    if (rpc === 'list_members') return ok(team);
    if (rpc === 'list_staff_invites') return ok([]);
    if (rpc === 'create_staff_invite') return ok([{ code: 'KM7P2XQ9', expires_at: new Date(Date.now() + 7 * 86400000).toISOString() }]);
    if (rpc === 'export_data' || rpc === 'join_business' || rpc === 'delete_my_account') return fail('Not available in the demo');
    if (rpc === 'record_sale' || rpc === 'record_credit_sale') {
      const lines: Line[] = (body.p_lines ?? []).map((l: { product_id: string; quantity: number; total_minor: number }, i: number) => line(`n${Date.now()}${i}`, l.product_id, l.quantity, l.total_minor));
      const s = sale(body.p_entry_id, new Date().toISOString(), body.p_customer_name ?? body.p_debtor_name ?? null, lines);
      entries.unshift(s);
      today.revenue += s.amount_minor;
      today.cogs += lines.reduce((t, l) => t + l.entry_line_costs[0].cost_total_minor, 0);
      for (const l of lines) byId(l.product_id).stock_quantity -= l.quantity;
      return ok(body.p_entry_id);
    }
    if (rpc === 'record_money_entry') {
      const e = { ...expense(body.p_entry_id, new Date().toISOString(), body.p_amount_minor, body.p_note ?? '', body.p_expense_category ?? 'other'), kind: body.p_kind };
      entries.unshift(e);
      if (body.p_kind === 'expense') today.expenses += body.p_amount_minor;
      return ok(body.p_entry_id);
    }
    if (rpc) return ok(null); // other changes: accepted, nothing stored

    if (u.includes('/rest/v1/business_members')) return ok([business]);
    if (u.includes('/rest/v1/role_permissions')) return ok(perms.map((permission) => ({ permission })));
    if (u.includes('/rest/v1/profiles')) return ok([{ user_id: uid, display_name: 'Amaka Obi' }]);
    if (u.includes('/rest/v1/low_stock_products')) return ok(products.filter((p) => p.stock_quantity <= p.low_stock_threshold).sort((a, b) => a.stock_quantity - b.stock_quantity).map((p) => ({ id: p.id, name: p.name, stock_quantity: p.stock_quantity, low_stock_threshold: p.low_stock_threshold })));
    if (u.includes('/rest/v1/debt_balances')) {
      const one = u.match(/debt_id=eq\.(\w+)/);
      if (one) return ok(debts.filter((d) => d.debt_id === one[1]));
      if (u.includes('sale_entry_id=eq')) return ok([]);
      if (u.includes('due_on=lte')) return ok(debts.filter((d) => d.status === 'open' && d.due_on <= day(3)).sort((a, b) => a.due_on.localeCompare(b.due_on)));
      return ok(debts);
    }
    if (u.includes('/rest/v1/entries')) {
      if (u.includes('debt_id=eq') || u.includes('reverses_entry_id=eq')) return ok([]);
      const one = u.match(/[?&]id=eq\.([\w-]+)/);
      if (one) return ok(entries.filter((e) => e.id === one[1]));
      return ok(entries);
    }
    if (u.includes('/rest/v1/products')) {
      if (method === 'HEAD') return new Response(null, { status: 200, headers: { 'content-range': `*/${products.length}`, 'access-control-expose-headers': 'content-range' } });
      const one = u.match(/[?&]id=eq\.([\w-]+)/);
      return ok(one ? products.filter((p) => p.id === one[1]) : products);
    }
    // Sign-in, sign-out and anything else: the demo stays offline.
    if (u.includes('/auth/v1/')) return ok({});
    return ok([]);
  };
}
