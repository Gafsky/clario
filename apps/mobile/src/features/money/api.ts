import { UserFacingError } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

// Money that moves without products: running costs, the owner taking money
// out, and money coming in that isn't from sales (loans, contributions).
// Each is a different kind of entry so they are never mixed up.

export type MoneyKind = 'expense' | 'owner_withdrawal' | 'financing_in';

// Mirrors public.expense_categories.
export const expenseCategories = [
  { key: 'transport', label: 'Transport' },
  { key: 'delivery', label: 'Delivery' },
  { key: 'packaging', label: 'Packaging' },
  { key: 'electricity', label: 'Electricity' },
  { key: 'internet', label: 'Internet and phone' },
  { key: 'rent', label: 'Rent' },
  { key: 'salaries', label: 'Staff salaries' },
  { key: 'advertising', label: 'Advertising' },
  { key: 'repairs', label: 'Repairs' },
  { key: 'other', label: 'Other' },
] as const;

export type ExpenseCategory = (typeof expenseCategories)[number]['key'];

export class MoneyError extends UserFacingError {}

// entryId is generated once per form, so a retry can't record it twice.
export async function recordMoneyEntry(input: {
  businessId: string;
  entryId: string;
  kind: MoneyKind;
  amount: number;
  occurredAt: Date;
  category?: ExpenseCategory;
  counterparty?: string | null;
  note?: string | null;
}) {
  const { error } = await supabase.rpc('record_money_entry', {
    p_entry_id: input.entryId,
    p_business_id: input.businessId,
    p_kind: input.kind,
    p_amount_minor: input.amount,
    p_occurred_at: input.occurredAt.toISOString(),
    p_expense_category: input.kind === 'expense' ? (input.category ?? 'other') : null,
    p_counterparty_name: input.counterparty || null,
    p_note: input.note || null,
  });
  if (error) {
    console.warn('[money] record failed', error);
    if (/fetch|network|timed out/i.test(error.message)) throw new MoneyError('Couldn’t reach Clario. Check your connection and try again. Nothing was saved twice.');
    if (/permission_denied/.test(error.message)) throw new MoneyError('You don’t have permission to record this.');
    if (/invalid_input/.test(error.message)) throw new MoneyError('Check the amount and date, then try again.');
    throw new MoneyError('Couldn’t save. Please try again.');
  }
}
