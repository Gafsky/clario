// Small, pure helpers for products and stock levels.

export type StockStatus = 'ok' | 'low' | 'out' | 'untracked';

export function stockStatus(p: { trackStock: boolean; stock: number; lowStockThreshold: number | null }): StockStatus {
  if (!p.trackStock) return 'untracked';
  if (p.stock <= 0) return 'out';
  if (p.lowStockThreshold != null && p.stock <= p.lowStockThreshold) return 'low';
  return 'ok';
}

// Quantities can be fractional (1.5 kg) — up to 3 decimal places, like the database.
export function formatQuantity(q: number): string {
  const rounded = Math.round(q * 1000) / 1000;
  const [whole, frac] = String(Math.abs(rounded)).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return (rounded < 0 ? '−' : '') + grouped + (frac ? '.' + frac : '');
}

// What a person typed into a quantity box → a number, or null if it isn't one.
export function parseQuantity(input: string, { allowZero = true } = {}): number | null {
  const cleaned = input.replace(/[\s,]/g, '');
  if (!/^\d+(\.\d{0,3})?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n) || n >= 100_000_000_000 || (!allowZero && n === 0)) return null;
  return n;
}

// Profit on one item at the selling price, and as a share of that price.
export function unitMargin(sellingPrice: number, unitCost: number | null): { amount: number; percent: number | null } | null {
  if (unitCost == null) return null;
  const amount = sellingPrice - unitCost;
  return { amount, percent: sellingPrice > 0 ? Math.round((amount / sellingPrice) * 100) : null };
}
