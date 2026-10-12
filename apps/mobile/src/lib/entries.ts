// Turns ledger entries (public.entries) into plain-English lines for lists.

export type EntryKind =
  | 'sale'
  | 'stock_purchase'
  | 'stock_adjustment'
  | 'expense'
  | 'owner_withdrawal'
  | 'financing_in'
  | 'debt_payment';

export type EntryRow = {
  id: string;
  kind: EntryKind;
  occurred_at: string;
  amount_minor: number;
  counterparty_name: string | null;
  expense_category: string | null;
  reverses_entry_id: string | null;
  entry_lines?: { quantity: number; products: { name: string } | null }[];
};

const kindLabel: Record<EntryKind, string> = {
  sale: 'Sale',
  stock_purchase: 'Stock bought',
  stock_adjustment: 'Stock count',
  expense: 'Expense',
  owner_withdrawal: 'Taken out',
  financing_in: 'Money received',
  debt_payment: 'Debt repaid',
};

const expenseLabels: Record<string, string> = {
  transport: 'Transport',
  delivery: 'Delivery',
  packaging: 'Packaging',
  electricity: 'Electricity',
  internet: 'Internet and phone',
  rent: 'Rent',
  salaries: 'Staff salaries',
  advertising: 'Advertising',
  repairs: 'Repairs',
  other: 'Other expense',
};

function formatQty(q: number): string {
  const n = Math.abs(Number(q));
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(3)));
}

function linesTitle(lines: EntryRow['entry_lines']): string | null {
  if (!lines?.length) return null;
  const first = lines[0];
  const name = first.products?.name ?? 'Item';
  const head = `${formatQty(first.quantity)} × ${name}`;
  return lines.length > 1 ? `${head} and ${lines.length - 1} more` : head;
}

export function entryTitle(e: EntryRow): string {
  let title: string;
  switch (e.kind) {
    case 'sale':
    case 'stock_purchase':
    case 'stock_adjustment':
      title = linesTitle(e.entry_lines) ?? kindLabel[e.kind];
      break;
    case 'expense':
      title = expenseLabels[e.expense_category ?? 'other'] ?? 'Expense';
      break;
    case 'owner_withdrawal':
      title = 'Taken out by you';
      break;
    case 'financing_in':
      title = e.counterparty_name ? `Money from ${e.counterparty_name}` : 'Money received';
      break;
    case 'debt_payment':
      title = e.counterparty_name ? `${e.counterparty_name} paid back` : 'Debt repaid';
      break;
  }
  return e.reverses_entry_id ? `Corrected: ${title}` : title;
}

export function expenseLabel(category: string): string {
  return expenseLabels[category] ?? 'Expense';
}

export function entryKindLabel(kind: EntryKind): string {
  return kindLabel[kind];
}

// Money coming in shows "+" (green), money going out shows "−".
export function entrySignedAmount(e: EntryRow): number {
  const out = e.kind === 'expense' || e.kind === 'owner_withdrawal' || e.kind === 'stock_purchase';
  return out ? -e.amount_minor : e.amount_minor;
}
