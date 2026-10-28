import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { supabase } from '@/lib/supabase';
import type { PlanStatus } from './plan';

// The business's plan, refreshed whenever a screen using it comes into view.
// While loading (or offline) it is null: screens then show everything, and the
// database still refuses paid features if the free period is over.
export function usePlan(businessId: string): { plan: PlanStatus | null; reload: () => void } {
  const [plan, setPlan] = useState<PlanStatus | null>(null);

  const reload = useCallback(() => {
    supabase.rpc('plan_status', { p_business_id: businessId }).then(({ data, error }) => {
      if (error) console.warn('[plan] status failed', error);
      else setPlan(data as PlanStatus);
    });
  }, [businessId]);

  useEffect(reload, [reload]);
  useFocusEffect(reload);
  return { plan, reload };
}
