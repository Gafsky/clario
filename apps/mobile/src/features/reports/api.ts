import { phoneTimezone } from '@/lib/phoneTimezone';
import { supabase } from '@/lib/supabase';
import { rangeFor, type DayFigures } from './reports';

export type TopProduct = { id: string; name: string; quantity: number; revenue: number; profit: number | null; missingCost: number };
export type ExpenseLine = { category: string; label: string; total: number };
export type ReportData = { days: DayFigures[]; top: TopProduct[]; expenses: ExpenseLine[] };

// The database refused because the free period is over and there's no Clario Plus.
export class PlusRequired extends Error {}

const fail = (error: { message: string }): never => {
  if (/plus_required/.test(error.message)) throw new PlusRequired();
  throw new Error(error.message);
};

// Each part is only asked for when this person's role can see it.
export async function loadReports(businessId: string, days: number, can: { sales: boolean; expenses: boolean }): Promise<ReportData> {
  const { from, to } = rangeFor(days);
  const [daily, top, expenses] = await Promise.all([
    supabase.rpc('daily_series', { p_business_id: businessId, p_days: days, p_timezone: phoneTimezone() ?? null }),
    can.sales ? supabase.rpc('top_products', { p_business_id: businessId, p_from: from, p_to: to }) : Promise.resolve({ data: [], error: null }),
    can.expenses ? supabase.rpc('expenses_by_category', { p_business_id: businessId, p_from: from, p_to: to }) : Promise.resolve({ data: [], error: null }),
  ]);
  const problem = daily.error ?? top.error ?? expenses.error;
  if (problem) fail(problem);
  return {
    days: (daily.data ?? []).map((d: { day: string; revenue_minor: number | null; profit_minor: number | null }) => ({
      day: d.day,
      sales: d.revenue_minor == null ? null : Number(d.revenue_minor),
      profit: d.profit_minor == null ? null : Number(d.profit_minor),
    })),
    top: (top.data ?? []).map((p: { product_id: string; product_name: string; quantity: number; revenue_minor: number; profit_minor: number | null; lines_missing_cost: number }) => ({
      id: p.product_id,
      name: p.product_name,
      quantity: Number(p.quantity),
      revenue: Number(p.revenue_minor),
      profit: p.profit_minor == null ? null : Number(p.profit_minor),
      missingCost: Number(p.lines_missing_cost),
    })),
    expenses: (expenses.data ?? []).map((e: { category: string; label: string; total_minor: number }) => ({ category: e.category, label: e.label, total: Number(e.total_minor) })),
  };
}
