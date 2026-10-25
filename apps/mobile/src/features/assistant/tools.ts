// Clario's AI tools: the only way the assistant sees business figures.
//
// One copy of this code serves both the phone (calling Supabase as the signed-in
// person) and the training kit (ai/tools/execute.mjs, calling the same database
// functions in a test database), so the model is trained on exactly what the
// app will hand it. Every lookup is a permission-checked database function:
// the model only ever sees what that person's role allows.
//
// Money is handed over already written out ("₦12,400"), and comparisons and
// totals are worked out here, so the model only copies figures.
import { formatMoney, type CurrencyCode } from '../../lib/money.ts';

// Calls a database function with named arguments, like supabase.rpc(). Returns
// the rows of a table function, or the value of a single-value function.
export type Rpc = (fn: string, args: Record<string, unknown>) => Promise<unknown>;

export type ToolContext = {
  rpc: Rpc;
  businessId: string;
  timezone: string; // the phone's time zone
  now: string; // ISO timestamp
  currency: CurrencyCode;
  // Whether this person may see buying costs (products.view_cost). The database
  // hides them either way; this only lets the tool say "not allowed" instead of
  // a blank that looks like "never entered".
  canSeeCosts: boolean;
};

export class ToolError extends Error {}

const PERIODS = new Set(['today', 'week', 'month']);
type Row = Record<string, unknown>;

function need(cond: unknown, message: string): asserts cond {
  if (!cond) throw new ToolError(message);
}

const num = (v: unknown) => (v == null ? null : Number(v));

// Dates written out the same way on every phone ("14 Sept", "Tue 6 Oct"),
// independent of the phone's language settings.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const isoDay = (v: unknown) => (v == null ? null : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10));
export function dayText(v: unknown, weekday = false): string | null {
  const iso = isoDay(v);
  if (!iso) return null;
  const d = new Date(`${iso}T12:00:00Z`);
  const text = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  return weekday ? `${WEEKDAYS[d.getUTCDay()]} ${text}` : text;
}

// The person's calendar day in their time zone, as YYYY-MM-DD.
export function localDay(now: string, timezone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(now));
  const get = (t: string) => parts.find((p) => p.type === t)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

const rowsOf = (r: unknown): Row[] => (Array.isArray(r) ? (r as Row[]) : r == null ? [] : [r as Row]);
// A single-value function comes back as the value (Supabase) or as one row with one column (SQL).
const valueOf = (r: unknown): unknown => {
  if (Array.isArray(r)) return r.length ? Object.values(r[0] as Row)[0] : null;
  return r;
};

export async function executeTool(name: string, args: Record<string, unknown>, ctx: ToolContext): Promise<unknown> {
  const { rpc, businessId, timezone, now, currency, canSeeCosts } = ctx;
  const money = (v: unknown) => (v == null ? null : formatMoney(Number(v), currency));

  const summary = async (period: string) =>
    valueOf(await rpc('home_summary', { p_business_id: businessId, p_period: period, p_now: now, p_timezone: timezone })) as Record<string, Row>;

  const periodRange = async (period: unknown) => {
    need(typeof period === 'string' && PERIODS.has(period), 'period must be today, week or month');
    const s = await summary(period);
    return { from: s.from as unknown as string, to: new Date(new Date(now).getTime() + 1).toISOString() };
  };

  switch (name) {
    case 'get_summary': {
      need(typeof args.period === 'string' && PERIODS.has(args.period), 'period must be today, week or month');
      const s = await summary(args.period);
      const pick = (f: Row) => ({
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
      const current = num(s.current.net_profit_minor);
      const before = num(s.previous.net_profit_minor);
      const profit_change =
        current == null || before == null
          ? null
          : { direction: current > before ? 'up' : current < before ? 'down' : 'same', by: money(Math.abs(current - before)) };
      return { period: args.period, current: pick(s.current), previous_same_time: pick(s.previous), profit_change };
    }
    case 'get_daily_figures': {
      const days = Number(args.days);
      need(Number.isInteger(days) && days >= 1 && days <= 31, 'days must be 1 to 31');
      const rows = rowsOf(await rpc('daily_series', { p_business_id: businessId, p_days: days, p_timezone: timezone, p_now: now }));
      const best = rows
        .filter((r) => r.profit_minor != null && Number(r.profit_minor) > 0)
        .sort((a, b) => Number(b.profit_minor) - Number(a.profit_minor))[0];
      return {
        days: rows.map((r) => ({ day: dayText(r.day, true), sales: money(r.revenue_minor), profit: money(r.profit_minor), expenses: money(r.expenses_minor) })),
        hidden: rows.length > 0 && rows.every((r) => r.profit_minor == null),
        best_profit_day: best ? { day: dayText(best.day, true), profit: money(best.profit_minor) } : null,
      };
    }
    case 'get_top_products': {
      need(['revenue', 'profit', 'quantity'].includes(args.by as string), 'by must be revenue, profit or quantity');
      const { from, to } = await periodRange(args.period);
      const limit = Math.min(Math.max(Number(args.limit ?? 3), 1), 10);
      const rows = rowsOf(await rpc('top_products', { p_business_id: businessId, p_from: from, p_to: to, p_by: args.by, p_limit: limit }));
      return rows.map((r) => ({ product: r.product_name, quantity: num(r.quantity), sales: money(r.revenue_minor), profit: money(r.profit_minor) }));
    }
    case 'get_restock_advice': {
      const limit = Math.min(Math.max(Number(args.limit ?? 5), 1), 10);
      const rows = rowsOf(await rpc('restock_suggestions', { p_business_id: businessId, p_days: 14, p_limit: limit, p_now: now }));
      return rows.map((r) => ({ product: r.product_name, stock: num(r.stock), sold_last_14_days: num(r.sold), days_left: num(r.days_left), alert_at: num(r.low_stock_threshold) }));
    }
    case 'get_debts': {
      need(['open', 'overdue', 'due_soon'].includes(args.which as string), 'which must be open, overdue or due_soon');
      const rows = rowsOf(await rpc('ai_debts', { p_business_id: businessId, p_which: args.which, p_today: localDay(now, timezone) }));
      return {
        count: rows.length,
        total: money(rows.reduce((s, r) => s + Number(r.balance_minor), 0)),
        debts: rows.map((r) => ({ name: r.debtor_name, owes: money(r.balance_minor), due: dayText(r.due_on), for: r.reason })),
      };
    }
    case 'get_expenses_by_category': {
      const { from, to } = await periodRange(args.period);
      const rows = rowsOf(await rpc('expenses_by_category', { p_business_id: businessId, p_from: from, p_to: to }));
      // The total comes with the breakdown, so one lookup answers "how much did I spend".
      return {
        period: args.period,
        total: money(rows.reduce((s, r) => s + Number(r.total_minor), 0)),
        categories: rows.map((r) => ({ category: r.label, spent: money(r.total_minor) })),
      };
    }
    case 'find_product': {
      need(typeof args.name === 'string' && args.name.trim().length > 0, 'name is required');
      const rows = rowsOf(await rpc('ai_find_product', { p_business_id: businessId, p_name: args.name.trim() }));
      return rows.map((r) => ({
        product: r.product_name,
        price: money(r.selling_price_minor),
        stock: r.track_stock ? num(r.stock_quantity) : null,
        alert_at: num(r.low_stock_threshold),
        buying_cost: canSeeCosts ? money(r.unit_cost_minor) : 'not_allowed',
        profit_each: !canSeeCosts ? 'not_allowed' : r.unit_cost_minor == null ? null : money(Number(r.selling_price_minor) - Number(r.unit_cost_minor)),
      }));
    }
    default:
      throw new ToolError(`unknown tool ${name}`);
  }
}
