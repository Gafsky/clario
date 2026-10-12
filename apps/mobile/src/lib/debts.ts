import { formatMoney, type CurrencyCode } from './money.ts';

// Dates for debts are plain calendar days ("2026-10-16"), compared in the
// phone's own calendar so "overdue" means overdue where the person is.

const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function toDay(date: Date): string {
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${m}-${d}`;
}

export function fromDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(day: string, n: number): string {
  const d = fromDay(day);
  d.setDate(d.getDate() + n);
  return toDay(d);
}

function daysBetween(from: string, to: string): number {
  return Math.round((fromDay(to).getTime() - fromDay(from).getTime()) / 86_400_000);
}

export type DueState = 'none' | 'overdue' | 'today' | 'soon' | 'later';

// soon = within the next 3 days
export function dueState(dueOn: string | null, today: string): DueState {
  if (!dueOn) return 'none';
  const n = daysBetween(today, dueOn);
  if (n < 0) return 'overdue';
  if (n === 0) return 'today';
  if (n <= 3) return 'soon';
  return 'later';
}

export function formatDay(day: string, today: string): string {
  const d = fromDay(day);
  const sameYear = d.getFullYear() === fromDay(today).getFullYear();
  return `${SHORT_DAYS[d.getDay()]} ${d.getDate()} ${SHORT_MONTHS[d.getMonth()]}${sameYear ? '' : ` ${d.getFullYear()}`}`;
}

// "Due Fri 16 Oct" · "Due today" · "Due tomorrow" · "3 days overdue" · "No due date"
export function dueText(dueOn: string | null, today: string): string {
  if (!dueOn) return 'No due date';
  const n = daysBetween(today, dueOn);
  if (n === 0) return 'Due today';
  if (n === 1) return 'Due tomorrow';
  if (n === -1) return '1 day overdue';
  if (n < 0) return `${-n} days overdue`;
  return `Due ${formatDay(dueOn, today)}`;
}

export const dueChoices = [
  { key: 'none', label: 'No date', days: null },
  { key: 'week', label: 'In a week', days: 7 },
  { key: 'twoWeeks', label: 'In 2 weeks', days: 14 },
  { key: 'month', label: 'In a month', days: 30 },
] as const;

// A polite reminder the owner can send by WhatsApp or SMS from their phone.
export function reminderMessage(input: {
  debtorName: string;
  balance: number;
  currency: CurrencyCode;
  dueOn: string | null;
  today: string;
  businessName: string;
  reason?: string | null;
}): string {
  const first = input.debtorName.trim().split(/\s+/)[0];
  const amount = formatMoney(input.balance, input.currency);
  const what = input.reason ? ` for ${input.reason.replace(/\.$/, '')}` : '';
  const state = dueState(input.dueOn, input.today);
  const when =
    state === 'overdue'
      ? ` It was due on ${formatDay(input.dueOn!, input.today)}.`
      : state === 'today'
        ? ' It’s due today.'
        : input.dueOn
          ? ` It’s due on ${formatDay(input.dueOn, input.today)}.`
          : '';
  return `Hello ${first}, this is a friendly reminder from ${input.businessName} that ${amount}${what} is still outstanding.${when} Thank you!`;
}
