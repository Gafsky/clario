// Deterministic Business Health Score formula (0-100).
// Intentionally NOT AI-generated per turn — the score must be consistent
// and explainable. Gemini is only used later to narrate *why* the score is
// what it is (see ai/businessAI.ts), never to compute the number itself.

interface ScoreInputs {
  cashFlowTrend: number;   // -1 to 1 (declining to growing)
  inventoryHealth: number; // 0 to 1 (share of products above their threshold)
  salesTrend: number;      // -1 to 1
  expenseRatio: number;    // expenses / income, lower is better
}

export function calculateHealthScore(inputs: ScoreInputs): number {
  const weights = {
    cashFlowTrend: 0.35,
    inventoryHealth: 0.25,
    salesTrend: 0.25,
    expenseRatio: 0.15
  };

  // TODO: tune weights and normalization once we have real business data to calibrate against.
  const normalizedExpenseRatio = Math.max(0, 1 - inputs.expenseRatio);

  const raw =
    inputs.cashFlowTrend * weights.cashFlowTrend +
    inputs.inventoryHealth * weights.inventoryHealth +
    inputs.salesTrend * weights.salesTrend +
    normalizedExpenseRatio * weights.expenseRatio;

  return Math.round(((raw + 1) / 2) * 100); // maps roughly -1..1 range to 0..100
}
