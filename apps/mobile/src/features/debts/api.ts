import { allocateTotal, type CartLine } from '@/lib/cart';
import { addDays, toDay } from '@/lib/debts';
import { UserFacingError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

// Money owed TO the business. Writes go through permission-checked database
// functions; reads through row-level security.

export type DebtStatus = 'open' | 'settled' | 'written_off';

export type Debt = {
  id: string;
  debtorName: string;
  reason: string | null;
  notes: string | null;
  amount: number;
  paid: number;
  balance: number;
  incurredOn: string;
  dueOn: string | null;
  saleEntryId: string | null;
  writtenOffAt: string | null;
  writeOffReason: string | null;
  status: DebtStatus;
  createdAt: string;
};

type DebtRow = {
  debt_id: string;
  debtor_name: string;
  reason: string | null;
  notes: string | null;
  amount_minor: number;
  paid_minor: number;
  balance_minor: number;
  incurred_on: string;
  due_on: string | null;
  sale_entry_id: string | null;
  written_off_at: string | null;
  write_off_reason: string | null;
  status: DebtStatus;
  created_at: string;
};

const columns = 'debt_id, debtor_name, reason, notes, amount_minor, paid_minor, balance_minor, incurred_on, due_on, sale_entry_id, written_off_at, write_off_reason, status, created_at';

const toDebt = (r: DebtRow): Debt => ({
  id: r.debt_id,
  debtorName: r.debtor_name,
  reason: r.reason,
  notes: r.notes,
  amount: Number(r.amount_minor),
  paid: Number(r.paid_minor),
  balance: Number(r.balance_minor),
  incurredOn: r.incurred_on,
  dueOn: r.due_on,
  saleEntryId: r.sale_entry_id,
  writtenOffAt: r.written_off_at,
  writeOffReason: r.write_off_reason,
  status: r.status,
  createdAt: r.created_at,
});

export class DebtError extends UserFacingError {}

function fail(context: string, error: { message: string } | null): never {
  console.warn(`[debts] ${context}`, error);
  const m = error?.message ?? '';
  if (/fetch|network|timed out/i.test(m)) throw new DebtError('Couldn’t reach Clario. Check your connection and try again. Nothing was saved twice.');
  if (/permission_denied/.test(m)) throw new DebtError('You don’t have permission to do that.');
  if (/not more than what is owed/.test(m)) throw new DebtError('That’s more than what is owed.');
  if (/written off/.test(m)) throw new DebtError('This debt was written off.');
  if (/less than the sale total/.test(m)) throw new DebtError('If they paid everything, it isn’t a debt. Choose “Paid in full”.');
  if (/invalid_input: (.+)/.test(m)) {
    const detail = m.match(/invalid_input: (.+)/)![1];
    throw new DebtError(detail.charAt(0).toUpperCase() + detail.slice(1) + '.');
  }
  throw new DebtError('Something went wrong. Please try again.');
}

export async function listDebts(businessId: string): Promise<Debt[]> {
  const { data, error } = await supabase
    .from('debt_balances')
    .select(columns)
    .eq('business_id', businessId)
    .order('created_at', { ascending: false })
    .limit(300)
    .returns<DebtRow[]>();
  if (error) fail('list', error);
  return data.map(toDebt);
}

// Open debts that are overdue or due in the next 3 days (phone's calendar).
export async function dueDebts(businessId: string, limit = 3): Promise<Debt[]> {
  const soon = addDays(toDay(new Date()), 3);
  const { data, error } = await supabase
    .from('debt_balances')
    .select(columns)
    .eq('business_id', businessId)
    .eq('status', 'open')
    .lte('due_on', soon)
    .order('due_on')
    .limit(limit)
    .returns<DebtRow[]>();
  if (error) fail('due', error);
  return data.map(toDebt);
}

export type DebtPayment = { id: string; amount: number; occurredAt: string; note: string | null; isCorrection: boolean };

export async function getDebt(debtId: string): Promise<{ debt: Debt; payments: DebtPayment[] } | null> {
  const [d, p] = await Promise.all([
    supabase.from('debt_balances').select(columns).eq('debt_id', debtId).maybeSingle<DebtRow>(),
    supabase
      .from('entries')
      .select('id, amount_minor, occurred_at, note, reverses_entry_id')
      .eq('debt_id', debtId)
      .eq('kind', 'debt_payment')
      .order('occurred_at', { ascending: false }),
  ]);
  if (d.error) fail('get', d.error);
  if (p.error) fail('payments', p.error);
  if (!d.data) return null;
  return {
    debt: toDebt(d.data),
    payments: (p.data ?? []).map((e: { id: string; amount_minor: number; occurred_at: string; note: string | null; reverses_entry_id: string | null }) => ({
      id: e.id,
      amount: Number(e.amount_minor),
      occurredAt: e.occurred_at,
      note: e.note,
      isCorrection: !!e.reverses_entry_id,
    })),
  };
}

export async function debtForSale(saleEntryId: string): Promise<Debt | null> {
  const { data, error } = await supabase.from('debt_balances').select(columns).eq('sale_entry_id', saleEntryId).maybeSingle<DebtRow>();
  if (error) fail('for sale', error);
  return data ? toDebt(data) : null;
}

// ids are generated once per form, so a retry can't record anything twice.
export async function createDebt(businessId: string, debtId: string, input: { debtorName: string; amount: number; incurredOn: string; dueOn: string | null; reason: string | null; notes: string | null }) {
  const { error } = await supabase.rpc('create_debt', {
    p_debt_id: debtId,
    p_business_id: businessId,
    p_debtor_name: input.debtorName,
    p_amount_minor: input.amount,
    p_incurred_on: input.incurredOn,
    p_due_on: input.dueOn,
    p_reason: input.reason,
    p_notes: input.notes,
  });
  if (error) fail('create', error);
}

export async function recordPayment(entryId: string, debtId: string, amount: number, occurredAt: Date, note: string | null) {
  const { error } = await supabase.rpc('record_debt_payment', {
    p_entry_id: entryId,
    p_debt_id: debtId,
    p_amount_minor: amount,
    p_occurred_at: occurredAt.toISOString(),
    p_note: note,
  });
  if (error) fail('payment', error);
}

export async function updateDebt(debtId: string, input: { debtorName: string; dueOn: string | null; reason: string | null; notes: string | null }) {
  const { error } = await supabase.rpc('update_debt', {
    p_debt_id: debtId,
    p_debtor_name: input.debtorName,
    p_due_on: input.dueOn,
    p_reason: input.reason,
    p_notes: input.notes,
  });
  if (error) fail('update', error);
}

export async function writeOffDebt(debtId: string, reason: string) {
  const { error } = await supabase.rpc('write_off_debt', { p_debt_id: debtId, p_reason: reason });
  if (error) fail('write off', error);
}

export async function recordCreditSale(input: {
  businessId: string;
  saleId: string;
  debtId: string;
  lines: CartLine[];
  total: number;
  paidNow: number;
  debtorName: string;
  dueOn: string | null;
}) {
  const parts = allocateTotal(input.lines, input.total);
  const { error } = await supabase.rpc('record_credit_sale', {
    p_entry_id: input.saleId,
    p_debt_id: input.debtId,
    p_business_id: input.businessId,
    p_lines: input.lines.map((l, i) => ({ product_id: l.productId, quantity: l.quantity, total_minor: parts[i] })),
    p_paid_now_minor: input.paidNow,
    p_debtor_name: input.debtorName,
    p_due_on: input.dueOn,
  });
  if (error) fail('credit sale', error);
}
