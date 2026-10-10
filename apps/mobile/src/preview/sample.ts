// ⚠ SAMPLE DATA — a made-up product used only by the "Record a sale (sample)"
// preview (Account → While Clario is being built). Never shown as real data:
// that screen carries a "Sample figures" chip. Delete once recording is live.
import type { CurrencyCode } from '@/lib/money';

export const sample = {
  currency: 'NGN' as CurrencyCode,
  product: { name: 'Plain shirt', price: 500_000, cost: 350_000, stock: 12, unit: 'pieces' },
};
