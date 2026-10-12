import { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { dueDebts, type Debt } from '@/features/debts/api';
import { listLowStock, type LowStock } from '@/features/products/api';
import type { EntryRow } from '@/lib/entries';
import { phoneTimezone } from '@/lib/phoneTimezone';
import { supabase } from '@/lib/supabase';

export type Period = 'today' | 'week' | 'month';

// Mirrors public.period_summary. A null figure means this person isn't
// allowed to see it (e.g. profit for staff).
export type PeriodFigures = {
  currency_code: string;
  revenue_minor: number | null;
  cost_of_goods_sold_minor: number | null;
  gross_profit_minor: number | null;
  sale_lines_missing_cost: number | null;
  expenses_minor: number | null;
  net_profit_minor: number | null;
  owner_withdrawals_minor: number | null;
  financing_in_minor: number | null;
};

export type HomeData = {
  current: PeriodFigures;
  previous: PeriodFigures;
  recent: EntryRow[];
  lowStock: LowStock[];
  productCount: number;
  dueDebts: Debt[];
};

type State = { status: 'loading' | 'ready' | 'error'; data: HomeData | null; refreshing: boolean };

export function useHomeData(businessId: string, period: Period, canSeeProducts: boolean, canSeeDebts: boolean) {
  const [state, setState] = useState<State>({ status: 'loading', data: null, refreshing: false });
  const latest = useRef(0);

  const load = useCallback(
    async (mode: 'initial' | 'refresh' | 'quiet' = 'initial') => {
      const request = ++latest.current;
      setState((s) => ({
        status: mode === 'initial' && !s.data ? 'loading' : s.status,
        data: s.data,
        refreshing: mode === 'refresh',
      }));

      const lowStockRequest = canSeeProducts ? listLowStock(businessId).then((rows) => ({ rows, error: null }), (error) => ({ rows: [] as LowStock[], error })) : Promise.resolve({ rows: [] as LowStock[], error: null });
      const debtsRequest = canSeeDebts ? dueDebts(businessId).then((rows) => ({ rows, error: null }), (error) => ({ rows: [] as Debt[], error })) : Promise.resolve({ rows: [] as Debt[], error: null });
      const [summary, recent, low, products, debts] = await Promise.all([
        supabase.rpc('home_summary', { p_business_id: businessId, p_period: period, p_timezone: phoneTimezone() ?? null }),
        supabase
          .from('entries')
          .select('id, kind, occurred_at, amount_minor, counterparty_name, expense_category, reverses_entry_id, entry_lines(quantity, products(name))')
          .eq('business_id', businessId)
          .order('occurred_at', { ascending: false })
          .limit(5)
          .returns<EntryRow[]>(),
        lowStockRequest,
        canSeeProducts
          ? supabase.from('products').select('id', { count: 'exact', head: true }).eq('business_id', businessId).is('archived_at', null)
          : Promise.resolve({ count: 0, error: null }),
        debtsRequest,
      ]);
      if (request !== latest.current) return; // a newer request (e.g. period switch) won

      if (summary.error || recent.error || low.error || products.error || debts.error) {
        console.warn('[home] load failed', summary.error ?? recent.error ?? low.error ?? products.error ?? debts.error);
        // Keep showing what we had; only show the error screen if there's nothing.
        setState((s) => ({ status: s.data ? 'ready' : 'error', data: s.data, refreshing: false }));
        return;
      }
      setState({
        status: 'ready',
        data: { current: summary.data.current, previous: summary.data.previous, recent: recent.data ?? [], lowStock: low.rows, productCount: products.count ?? 0, dueDebts: debts.rows },
        refreshing: false,
      });
    },
    [businessId, period, canSeeProducts, canSeeDebts],
  );

  useEffect(() => {
    load('initial');
  }, [load]);

  // Coming back to Home (e.g. after recording something) refreshes quietly.
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      load('quiet');
    }, [load]),
  );

  return { ...state, reload: () => load('initial'), refresh: () => load('refresh') };
}
