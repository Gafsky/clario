// ⚠ SAMPLE DATA — invented figures used to show the design before real data
// exists (Stages 5–9). Nothing here is saved, and every screen that uses it
// shows a "Sample figures" label. Delete this folder once the real screens
// are wired to the database.
import type { CurrencyCode } from '@/lib/money';

export type Period = 'today' | 'week' | 'month';

type PeriodFigures = {
  label: string;
  comparison: string;
  profit: number;
  previousProfit: number;
  sales: number;
  costOfGoods: number;
  expenses: number;
  bars: { label: string; value: number }[]; // most recent last
};

export const sample = {
  businessName: 'Ade Stores',
  currency: 'NGN' as CurrencyCode,
  periods: {
    today: {
      label: 'Profit today',
      comparison: 'yesterday',
      profit: 1_240_000,
      previousProfit: 930_000,
      sales: 4_820_000,
      costOfGoods: 2_930_000,
      expenses: 650_000,
      bars: [
        { label: 'Sat', value: 520_000 },
        { label: 'Sun', value: 760_000 },
        { label: 'Mon', value: 410_000 },
        { label: 'Tue', value: 850_000 },
        { label: 'Wed', value: 660_000 },
        { label: 'Thu', value: 930_000 },
        { label: 'Fri', value: 1_240_000 },
      ],
    },
    week: {
      label: 'Profit this week',
      comparison: 'last week',
      profit: 5_370_000,
      previousProfit: 5_810_000,
      sales: 21_450_000,
      costOfGoods: 13_100_000,
      expenses: 2_980_000,
      bars: [
        { label: 'W36', value: 4_600_000 },
        { label: 'W37', value: 5_120_000 },
        { label: 'W38', value: 4_380_000 },
        { label: 'W39', value: 6_020_000 },
        { label: 'W40', value: 5_810_000 },
        { label: 'W41', value: 5_370_000 },
      ],
    },
    month: {
      label: 'Profit this month',
      comparison: 'September',
      profit: 6_610_000,
      previousProfit: 21_900_000,
      sales: 26_270_000,
      costOfGoods: 16_030_000,
      expenses: 3_630_000,
      bars: [
        { label: 'May', value: 17_400_000 },
        { label: 'Jun', value: 19_900_000 },
        { label: 'Jul', value: 18_100_000 },
        { label: 'Aug', value: 23_300_000 },
        { label: 'Sep', value: 21_900_000 },
        { label: 'Oct', value: 6_610_000 },
      ],
    },
  } satisfies Record<Period, PeriodFigures>,
  attention: {
    lowStock: { name: 'Ankara fabric', left: 3, perDay: 2 },
    debt: { name: 'John', amount: 1_500_000, due: 'Due Friday' },
  },
  insight: 'Plain shirts made 61% of this week’s profit, and only 12 are left. At this pace they run out on Saturday.',
  recent: [
    { id: '1', kind: 'sale', title: '3 × Plain shirt', time: new Date(2026, 9, 9, 9, 42), amount: 1_500_000 },
    { id: '2', kind: 'expense', title: 'Transport to market', time: new Date(2026, 9, 9, 8, 15), amount: -200_000 },
    { id: '3', kind: 'sale', title: '2 × Ankara fabric', time: new Date(2026, 9, 9, 8, 2), amount: 2_400_000 },
    { id: '4', kind: 'debt_payment', title: 'Mama Tunde paid back', time: new Date(2026, 9, 8, 17, 30), amount: 500_000 },
  ] as const,
  product: { name: 'Plain shirt', price: 500_000, cost: 350_000, stock: 12, unit: 'pieces' },
};
