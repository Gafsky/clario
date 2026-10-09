// ⚠ DESIGN PREVIEW ONLY — invented figures used to judge the design before
// real data exists (Stages 5–9). Nothing here is saved, and every screen that
// uses it shows a "Design preview" label. Delete this folder once the real
// screens are wired to the database.
import type { CurrencyCode } from '@/lib/money';

export const sample = {
  businessName: 'Ade Stores',
  ownerInitial: 'A',
  currency: 'NGN' as CurrencyCode,
  today: {
    sales: 4_820_000,
    costOfGoods: 2_930_000,
    expenses: 650_000,
    profit: 1_240_000,
    profitYesterday: 930_000,
    withdrawals: 0,
  },
  attention: {
    lowStock: { name: 'Ankara fabric', left: 3, perDay: 2 },
    debt: { name: 'John', amount: 1_500_000, due: 'Due Friday' },
  },
  insight:
    'Plain shirts brought in 61% of this week’s profit, and 12 are left. At this pace they’ll run out on Saturday.',
  recent: [
    { id: '1', kind: 'sale', title: '3 × Plain shirt', time: new Date(2026, 9, 9, 9, 42), amount: 1_500_000 },
    { id: '2', kind: 'expense', title: 'Transport to market', time: new Date(2026, 9, 9, 8, 15), amount: -200_000 },
    { id: '3', kind: 'sale', title: '2 × Ankara fabric', time: new Date(2026, 9, 9, 8, 2), amount: 2_400_000 },
    { id: '4', kind: 'debt_payment', title: 'Mama Tunde paid back', time: new Date(2026, 9, 8, 17, 30), amount: 500_000 },
  ] as const,
  product: { name: 'Plain shirt', price: 500_000, cost: 350_000, stock: 12, unit: 'pieces' },
};
