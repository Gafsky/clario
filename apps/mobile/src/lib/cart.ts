// The items in a sale being recorded, and the money maths behind it.
// All amounts are integers in minor units (kobo, cents).

export type CartLine = {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: number; // usual selling price for one
  unitCost: number | null; // null = unknown or not visible to this person
  stock: number;
  trackStock: boolean;
};

// What the items come to at their usual prices.
export function listTotal(lines: CartLine[]): number {
  return lines.reduce((sum, l) => sum + Math.round(l.unitPrice * l.quantity), 0);
}

// Splits what the customer actually paid across the items, in proportion to
// their usual prices, so a discount lowers each item's revenue fairly. The
// parts always add up exactly to the total (any rounding goes on the last).
export function allocateTotal(lines: CartLine[], total: number): number[] {
  if (lines.length === 0) return [];
  const values = lines.map((l) => Math.round(l.unitPrice * l.quantity));
  const sum = values.reduce((a, b) => a + b, 0);
  const shares = sum > 0 ? values.map((v) => Math.floor((total * v) / sum)) : lines.map(() => Math.floor(total / lines.length));
  const remainder = total - shares.reduce((a, b) => a + b, 0);
  shares[shares.length - 1] += remainder;
  return shares;
}

// Profit for the sale: what was paid minus what the items cost. Items with an
// unknown cost are left out and counted, never guessed.
export function saleProfit(lines: CartLine[], total: number): { profit: number; itemsWithoutCost: number } {
  const parts = allocateTotal(lines, total);
  let profit = 0;
  let itemsWithoutCost = 0;
  lines.forEach((l, i) => {
    if (l.unitCost == null) itemsWithoutCost += 1;
    else profit += parts[i] - Math.round(l.unitCost * l.quantity);
  });
  return { profit, itemsWithoutCost };
}

// Items being sold beyond what Clario thinks is in stock.
export function overStock(lines: CartLine[]): CartLine[] {
  return lines.filter((l) => l.trackStock && l.quantity > l.stock);
}

export function addToCart(lines: CartLine[], line: Omit<CartLine, 'quantity'>): CartLine[] {
  const existing = lines.find((l) => l.productId === line.productId);
  if (existing) return lines.map((l) => (l === existing ? { ...l, quantity: l.quantity + 1 } : l));
  return [...lines, { ...line, quantity: 1 }];
}

export function setQuantity(lines: CartLine[], productId: string, quantity: number): CartLine[] {
  return quantity <= 0 ? lines.filter((l) => l.productId !== productId) : lines.map((l) => (l.productId === productId ? { ...l, quantity } : l));
}
