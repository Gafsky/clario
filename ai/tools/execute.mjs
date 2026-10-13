// Runs Clario's AI tools against the database, as the person asking. Every
// tool maps to a tested, permission-checked database function, so the model
// can only ever see what that person's role allows.
//
// `query(sql, params)` must run as the signed-in person (row-level security
// applies). The generator passes a PGlite transaction; the production server
// will pass a Supabase client bound to the person's session.

import { formatMoney } from '../../apps/mobile/src/lib/money.ts';

const PERIODS = new Set(['today', 'week', 'month']);

export class ToolError extends Error {}

function need(cond, message) {
  if (!cond) throw new ToolError(message);
}

const num = (v) => (v == null ? null : Number(v));

// Dates written out ("14 Sept", "Tue 6 Oct") so the model copies them as-is.
const isoDay = (v) => (v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
const dayText = (v, weekday = false) => {
  const iso = isoDay(v);
  if (!iso) return null;
  return new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', ...(weekday ? { weekday: 'short' } : {}) }).replace(',', '');
};

// Money is handed to the model already written out ("₦12,400"), so it only
// ever copies figures and never converts kobo or adds commas itself.
export async function executeTool(name, args, ctx) {
  const { query, businessId, timezone, now, currency } = ctx;
  const money = (v) => (v == null ? null : formatMoney(Number(v), currency));
  const one = async (sql, params) => (await query(sql, params)).rows[0];
  const all = async (sql, params) => (await query(sql, params)).rows;

  const periodRange = async (period) => {
    need(PERIODS.has(period), 'period must be today, week or month');
    const s = (await one(`select public.home_summary($1, $2, $3, $4) as s`, [businessId, period, now, timezone])).s;
    return { from: s.from, to: new Date(new Date(now).getTime() + 1).toISOString() };
  };

  switch (name) {
    case 'get_summary': {
      need(PERIODS.has(args.period), 'period must be today, week or month');
      const s = (await one(`select public.home_summary($1, $2, $3, $4) as s`, [businessId, args.period, now, timezone])).s;
      const pick = (f) => ({
        sales: money(f.revenue_minor),
        goods_cost: money(f.cost_of_goods_sold_minor),
        expenses: money(f.expenses_minor),
        profit: money(f.net_profit_minor),
        taken_out: money(f.owner_withdrawals_minor),
        money_received: money(f.financing_in_minor),
        debt_payments: money(f.debt_payments_minor),
        items_without_cost: num(f.sale_lines_missing_cost),
      });
      // The comparison is worked out here, so the model never subtracts.
      const now_ = num(s.current.net_profit_minor);
      const then = num(s.previous.net_profit_minor);
      const profit_change =
        now_ == null || then == null
          ? null
          : { direction: now_ > then ? 'up' : now_ < then ? 'down' : 'same', by: money(Math.abs(now_ - then)) };
      return { period: args.period, current: pick(s.current), previous_same_time: pick(s.previous), profit_change };
    }
    case 'get_daily_figures': {
      const days = Number(args.days);
      need(Number.isInteger(days) && days >= 1 && days <= 31, 'days must be 1 to 31');
      const rows = await all(`select * from public.daily_series($1, $2, $3, $4)`, [businessId, days, timezone, now]);
      const dayOf = (r) => dayText(r.day, true);
      const best = rows
        .filter((r) => r.profit_minor != null && Number(r.profit_minor) > 0)
        .sort((a, b) => Number(b.profit_minor) - Number(a.profit_minor))[0];
      return {
        days: rows.map((r) => ({ day: dayOf(r), sales: money(r.revenue_minor), profit: money(r.profit_minor), expenses: money(r.expenses_minor) })),
        hidden: rows.length > 0 && rows.every((r) => r.profit_minor == null),
        best_profit_day: best ? { day: dayOf(best), profit: money(best.profit_minor) } : null,
      };
    }
    case 'get_top_products': {
      need(['revenue', 'profit', 'quantity'].includes(args.by), 'by must be revenue, profit or quantity');
      const { from, to } = await periodRange(args.period);
      const limit = Math.min(Math.max(Number(args.limit ?? 3), 1), 10);
      const rows = await all(`select * from public.top_products($1, $2, $3, $4, $5)`, [businessId, from, to, args.by, limit]);
      return rows.map((r) => ({ product: r.product_name, quantity: num(r.quantity), sales: money(r.revenue_minor), profit: money(r.profit_minor) }));
    }
    case 'get_restock_advice': {
      const limit = Math.min(Math.max(Number(args.limit ?? 5), 1), 10);
      const rows = await all(`select * from public.restock_suggestions($1, 14, $2, $3)`, [businessId, limit, now]);
      return rows.map((r) => ({ product: r.product_name, stock: num(r.stock), sold_last_14_days: num(r.sold), days_left: num(r.days_left), alert_at: num(r.low_stock_threshold) }));
    }
    case 'get_debts': {
      need(['open', 'overdue', 'due_soon'].includes(args.which), 'which must be open, overdue or due_soon');
      const today = (await one(`select ($1::timestamptz at time zone $2)::date as d`, [now, timezone])).d;
      const t = today instanceof Date ? today.toISOString().slice(0, 10) : String(today);
      const extra = args.which === 'overdue' ? `and due_on < $2::date` : args.which === 'due_soon' ? `and due_on between $2::date and $2::date + 3` : `and $2::date is not null`;
      const rows = await all(
        `select debtor_name, balance_minor, due_on, reason from public.debt_balances where business_id = $1 and status = 'open' ${extra} order by due_on nulls last, debtor_name`,
        [businessId, t],
      );
      return {
        count: rows.length,
        total: money(rows.reduce((s, r) => s + Number(r.balance_minor), 0)),
        debts: rows.map((r) => ({
          name: r.debtor_name,
          owes: money(r.balance_minor),
          due: dayText(r.due_on),
          for: r.reason,
        })),
      };
    }
    case 'get_expenses_by_category': {
      const { from, to } = await periodRange(args.period);
      const rows = await all(`select * from public.expenses_by_category($1, $2, $3)`, [businessId, from, to]);
      // The total comes with the breakdown, so one lookup answers "how much did I spend".
      return {
        period: args.period,
        total: money(rows.reduce((s, r) => s + Number(r.total_minor), 0)),
        categories: rows.map((r) => ({ category: r.label, spent: money(r.total_minor) })),
      };
    }
    case 'find_product': {
      need(typeof args.name === 'string' && args.name.trim().length > 0, 'name is required');
      const rows = await all(
        `select p.name, p.selling_price_minor, p.stock_quantity, p.track_stock, p.low_stock_threshold, c.unit_cost_minor
         from public.products p left join public.product_costs c on c.product_id = p.id
         where p.business_id = $1 and p.archived_at is null and p.name ilike '%' || $2 || '%'
         order by length(p.name) limit 3`,
        [businessId, args.name.trim()],
      );
      return rows.map((r) => ({
        product: r.name,
        price: money(r.selling_price_minor),
        stock: r.track_stock ? num(r.stock_quantity) : null,
        alert_at: num(r.low_stock_threshold),
        buying_cost: money(r.unit_cost_minor),
        profit_each: r.unit_cost_minor == null ? null : money(Number(r.selling_price_minor) - Number(r.unit_cost_minor)),
      }));
    }
    default:
      throw new ToolError(`unknown tool ${name}`);
  }
}
