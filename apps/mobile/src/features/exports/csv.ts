// Turns exported records into spreadsheet files (CSV). No screen code, so it can be tested.

type Cell = string | number | null | undefined;

// Spreadsheets run a cell starting with these as a formula. A typed name is
// never a formula, so it is opened as plain text.
const textCell = (value: Cell): Cell => (typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value);

const quoted = (value: Cell): string => {
  if (value == null) return '';
  const s = String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

// The mark at the start tells Excel the file is UTF-8, so ₦ and accented names show correctly.
export const toCsv = (header: string[], rows: Cell[][]): string => `﻿${[header, ...rows].map((r) => r.map(quoted).join(',')).join('\r\n')}\r\n`;

// Plain numbers, so spreadsheets can add them up: 123456 kobo is 1234.56.
export function major(minor: number | string | null | undefined, minorUnits: number): string | null {
  if (minor == null) return null;
  const n = Number(minor);
  const unit = 10 ** minorUnits;
  const whole = Math.floor(Math.abs(n) / unit);
  const fraction = minorUnits > 0 ? `.${String(Math.abs(n) % unit).padStart(minorUnits, '0')}` : '';
  return `${n < 0 ? '-' : ''}${whole}${fraction}`;
}

export function localDateTime(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export type RecordRow = {
  occurred_at: string;
  kind: string;
  amount_minor: number;
  counterparty_name: string | null;
  note: string | null;
  is_correction: boolean;
  expense_category: string | null;
  items: string | null;
  goods_cost_minor: number | null;
};

const MONEY_OUT = new Set(['expense', 'stock_purchase', 'owner_withdrawal']);

// Money in is positive and money out negative, so a column total means something.
export function recordsCsv(rows: RecordRow[], minorUnits: number, kindLabel: (kind: string) => string, showCosts: boolean): string {
  const header = ['Date', 'Type', 'Details', 'Customer or supplier', 'Note', 'Correction', 'Amount', ...(showCosts ? ['Goods cost'] : [])];
  return toCsv(
    header,
    rows.map((r) => [
      localDateTime(r.occurred_at),
      kindLabel(r.kind),
      textCell(r.items ?? r.expense_category),
      textCell(r.counterparty_name),
      textCell(r.note),
      r.is_correction ? 'Yes' : '',
      major(MONEY_OUT.has(r.kind) ? -Number(r.amount_minor) : r.amount_minor, minorUnits),
      ...(showCosts ? [major(r.goods_cost_minor, minorUnits)] : []),
    ]),
  );
}

export type ProductRow = {
  name: string;
  category: string | null;
  sku: string | null;
  selling_price_minor: number;
  unit_cost_minor: number | null;
  stock_quantity: number;
  low_stock_threshold: number | null;
};

export function productsCsv(rows: ProductRow[], minorUnits: number, showCosts: boolean): string {
  const header = ['Product', 'Category', 'Code', 'Selling price', ...(showCosts ? ['Buying cost'] : []), 'In stock', 'Warn when at'];
  return toCsv(
    header,
    rows.map((r) => [
      textCell(r.name),
      textCell(r.category),
      textCell(r.sku),
      major(r.selling_price_minor, minorUnits),
      ...(showCosts ? [major(r.unit_cost_minor, minorUnits)] : []),
      r.stock_quantity,
      r.low_stock_threshold,
    ]),
  );
}

export type DebtRow = {
  debtor_name: string;
  reason: string | null;
  amount_minor: number;
  paid_minor: number;
  balance_minor: number;
  incurred_on: string;
  due_on: string | null;
  status: string;
};

const DEBT_STATUS: Record<string, string> = { open: 'Still owed', settled: 'Paid', written_off: 'Written off' };

export function debtsCsv(rows: DebtRow[], minorUnits: number): string {
  return toCsv(
    ['Who owes', 'What for', 'Amount', 'Paid', 'Still owed', 'Date', 'Due', 'Status'],
    rows.map((r) => [
      textCell(r.debtor_name),
      textCell(r.reason),
      major(r.amount_minor, minorUnits),
      major(r.paid_minor, minorUnits),
      major(r.balance_minor, minorUnits),
      r.incurred_on,
      r.due_on,
      DEBT_STATUS[r.status] ?? r.status,
    ]),
  );
}
