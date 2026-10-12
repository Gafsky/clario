import { allocateTotal, type CartLine } from '@/lib/cart';
import type { EntryKind, EntryRow } from '@/lib/entries';
import { UserFacingError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

// Requests about the ledger: recording sales, listing activity, looking at one
// entry and correcting it. Writes go through permission-checked functions;
// reads through row-level security (staff only see their own sales).

export class SalesError extends UserFacingError {}

function fail(context: string, error: { message: string } | null): never {
  console.warn(`[sales] ${context}`, error);
  const m = error?.message ?? '';
  if (/fetch|network|timed out/i.test(m)) throw new SalesError('Couldn’t reach Clario. Check your connection and try again. Nothing was saved twice.');
  if (/permission_denied/.test(m)) throw new SalesError('You don’t have permission to do that.');
  if (/product_not_found/.test(m)) throw new SalesError('One of these products was removed. Go back and pick again.');
  if (/already been reversed/.test(m)) throw new SalesError('This has already been corrected.');
  if (/invalid_input: (.+)/.test(m)) {
    const detail = m.match(/invalid_input: (.+)/)![1];
    throw new SalesError(detail.charAt(0).toUpperCase() + detail.slice(1) + '.');
  }
  throw new SalesError('Something went wrong. Please try again.');
}

// entryId is generated once per sale screen, so a retry can't record it twice.
export async function recordSale(businessId: string, entryId: string, lines: CartLine[], totalPaid: number, customer: string | null) {
  const parts = allocateTotal(lines, totalPaid);
  const { error } = await supabase.rpc('record_sale', {
    p_entry_id: entryId,
    p_business_id: businessId,
    p_lines: lines.map((l, i) => ({ product_id: l.productId, quantity: l.quantity, total_minor: parts[i] })),
    p_customer_name: customer,
  });
  if (error) fail('record sale', error);
}

export type ActivityFilter = 'all' | 'sales' | 'stock' | 'money';

const kindsFor: Record<ActivityFilter, EntryKind[] | null> = {
  all: null,
  sales: ['sale'],
  stock: ['stock_purchase', 'stock_adjustment'],
  money: ['expense', 'owner_withdrawal', 'financing_in'],
};

export async function listActivity(businessId: string, filter: ActivityFilter, limit = 60): Promise<EntryRow[]> {
  let q = supabase
    .from('entries')
    .select('id, kind, occurred_at, amount_minor, counterparty_name, expense_category, reverses_entry_id, entry_lines(quantity, products(name))')
    .eq('business_id', businessId)
    .order('occurred_at', { ascending: false })
    .order('recorded_at', { ascending: false })
    .limit(limit);
  const kinds = kindsFor[filter];
  if (kinds) q = q.in('kind', kinds);
  const { data, error } = await q.returns<EntryRow[]>();
  if (error) fail('list', error);
  return data;
}

export type EntryLineDetail = {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  lineTotal: number;
  unitCost: number | null; // null = unknown or not visible
  costTotal: number | null;
};

export type EntryDetail = {
  id: string;
  kind: EntryKind;
  occurredAt: string;
  recordedAt: string;
  recordedBy: string;
  recordedByName: string | null;
  amount: number;
  counterparty: string | null;
  note: string | null;
  adjustmentReason: string | null;
  expenseCategory: string | null;
  reversesEntryId: string | null;
  lines: EntryLineDetail[];
  correction: { id: string; recordedAt: string; recordedBy: string; recordedByName: string | null; reason: string | null } | null;
};

type DetailRow = {
  id: string;
  kind: EntryKind;
  occurred_at: string;
  recorded_at: string;
  recorded_by: string;
  amount_minor: number;
  counterparty_name: string | null;
  note: string | null;
  adjustment_reason: string | null;
  expense_category: string | null;
  reverses_entry_id: string | null;
  entry_lines: {
    id: string;
    product_id: string;
    quantity: number | string;
    line_total_minor: number;
    products: { name: string } | null;
    entry_line_costs: { unit_cost_minor: number; cost_total_minor: number } | { unit_cost_minor: number; cost_total_minor: number }[] | null;
  }[];
};

async function namesFor(userIds: string[]): Promise<Map<string, string | null>> {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return new Map();
  const { data } = await supabase.from('profiles').select('user_id, display_name').in('user_id', ids);
  return new Map((data ?? []).map((p: { user_id: string; display_name: string | null }) => [p.user_id, p.display_name]));
}

export async function getEntry(entryId: string): Promise<EntryDetail | null> {
  const [entryResult, correctionResult] = await Promise.all([
    supabase
      .from('entries')
      .select(
        'id, kind, occurred_at, recorded_at, recorded_by, amount_minor, counterparty_name, note, adjustment_reason, expense_category, reverses_entry_id, entry_lines(id, product_id, quantity, line_total_minor, products(name), entry_line_costs(unit_cost_minor, cost_total_minor))',
      )
      .eq('id', entryId)
      .maybeSingle<DetailRow>(),
    supabase.from('entries').select('id, recorded_at, recorded_by, note').eq('reverses_entry_id', entryId).maybeSingle(),
  ]);
  if (entryResult.error) fail('get', entryResult.error);
  if (correctionResult.error) fail('get correction', correctionResult.error);
  const e = entryResult.data;
  if (!e) return null;
  const c = correctionResult.data as { id: string; recorded_at: string; recorded_by: string; note: string | null } | null;
  const names = await namesFor([e.recorded_by, ...(c ? [c.recorded_by] : [])]);

  return {
    id: e.id,
    kind: e.kind,
    occurredAt: e.occurred_at,
    recordedAt: e.recorded_at,
    recordedBy: e.recorded_by,
    recordedByName: names.get(e.recorded_by) ?? null,
    amount: Number(e.amount_minor),
    counterparty: e.counterparty_name,
    note: e.note,
    adjustmentReason: e.adjustment_reason,
    expenseCategory: e.expense_category,
    reversesEntryId: e.reverses_entry_id,
    lines: (e.entry_lines ?? []).map((l) => {
      const cost = Array.isArray(l.entry_line_costs) ? l.entry_line_costs[0] : l.entry_line_costs;
      return {
        id: l.id,
        productId: l.product_id,
        productName: l.products?.name ?? 'Product',
        quantity: Number(l.quantity),
        lineTotal: Number(l.line_total_minor),
        unitCost: cost ? Number(cost.unit_cost_minor) : null,
        costTotal: cost ? Number(cost.cost_total_minor) : null,
      };
    }),
    correction: c ? { id: c.id, recordedAt: c.recorded_at, recordedBy: c.recorded_by, recordedByName: names.get(c.recorded_by) ?? null, reason: c.note } : null,
  };
}

// reversalId is generated once per correction, so a retry can't apply it twice.
export async function correctEntry(reversalId: string, entryId: string, reason: string) {
  const { error } = await supabase.rpc('reverse_entry', { p_reversal_id: reversalId, p_entry_id: entryId, p_reason: reason });
  if (error) fail('correct', error);
}
