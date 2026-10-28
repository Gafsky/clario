// Clario Plus, as the app shows it. The database decides what is allowed
// (public.plan_status, private.require_plus); this file only decides what to say.

export type PlanState = 'free_period' | 'plus' | 'free';

export type PlanStatus = {
  state: PlanState;
  free_until: string;
  free_days_left: number;
  plus_until: string | null;
  currency_code: string;
  price_app_minor: number | null;
  price_web_minor: number | null;
};

// Days before the free period ends when Clario first mentions Plus.
export const NOTICE_DAYS = 7;

export type PlanNotice = { kind: 'ending'; daysLeft: number } | { kind: 'ended' } | null;

// During the free period nothing about Plus is shown until the last 7 days.
export function planNotice(status: PlanStatus | null): PlanNotice {
  if (!status) return null;
  if (status.state === 'free') return { kind: 'ended' };
  if (status.state === 'free_period' && status.free_days_left <= NOTICE_DAYS) return { kind: 'ending', daysLeft: Math.max(0, status.free_days_left) };
  return null;
}

// Whether the paid features are open right now (free period or Plus).
export const hasPlusAccess = (status: PlanStatus | null): boolean => status == null || status.state !== 'free';

// Whether Clario should mention Plus at all yet.
export const showsPlus = (status: PlanStatus | null): boolean => status != null && (status.state === 'plus' || planNotice(status) != null);

export function endingText(daysLeft: number): string {
  if (daysLeft <= 0) return 'Your free period ends today';
  if (daysLeft === 1) return 'Your free period ends tomorrow';
  return `Your free period ends in ${daysLeft} days`;
}

export const PLUS_FEATURES = [
  'Ask Clario, your business assistant',
  'Reports and charts',
  'Debt reminders',
  'Staff accounts',
  'Exports',
  'More than one business',
] as const;

export const FREE_FOREVER = [
  'Recording sales, stock and expenses',
  'Today’s profit on Home',
  'Debts: who owes you and payments',
  'Every record you have ever entered',
] as const;
