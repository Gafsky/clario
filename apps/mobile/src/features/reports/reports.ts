// Sums and chart geometry for the Reports screen. No screen code, so it can be tested.

export type DayFigures = { day: string; sales: number | null; profit: number | null };

// The period the reports cover: from the start of the day (days - 1) days ago until now.
export function rangeFor(days: number, now: Date = new Date()): { from: string; to: string } {
  const start = new Date(now);
  start.setDate(start.getDate() - (days - 1));
  start.setHours(0, 0, 0, 0);
  return { from: start.toISOString(), to: new Date(now.getTime() + 1).toISOString() };
}

// A null means this person isn't allowed to see that figure, so there is no total.
export function total(values: (number | null)[]): number | null {
  if (values.some((v) => v == null)) return null;
  return (values as number[]).reduce((sum, v) => sum + v, 0);
}

export type Column = { day: string; value: number; height: number };
export type Columns = { columns: Column[]; zeroFromBottom: number };

const MIN_HEIGHT = 2; // a small figure is still visible next to a large one

// Heights for a column chart with one baseline. Losses hang below it, on the same scale.
export function columnsFor(days: { day: string; value: number }[], plotHeight: number): Columns {
  const top = Math.max(0, ...days.map((d) => d.value));
  const bottom = Math.min(0, ...days.map((d) => d.value));
  const span = top - bottom;
  const scale = span > 0 ? plotHeight / span : 0;
  return {
    zeroFromBottom: (0 - bottom) * scale,
    columns: days.map((d) => ({
      ...d,
      height: d.value === 0 ? 0 : Math.max(MIN_HEIGHT, Math.abs(d.value) * scale),
    })),
  };
}

// The day with the largest figure, to label on the chart (null when nothing happened).
export function bestDay<T extends { value: number }>(days: T[]): T | null {
  return days.reduce<T | null>((best, d) => (d.value > 0 && (!best || d.value > best.value) ? d : best), null);
}

// A bar's share of the largest bar, for ranked lists.
export const shareOf = (value: number, largest: number): number => (largest > 0 ? Math.max(0, Math.min(1, value / largest)) : 0);
