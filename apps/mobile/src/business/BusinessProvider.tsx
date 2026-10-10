import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '@/auth/AuthProvider';
import type { CurrencyCode } from '@/lib/money';
import { supabase } from '@/lib/supabase';

export type Role = 'owner' | 'manager' | 'staff';

export type Business = {
  id: string;
  name: string;
  businessType: string;
  countryCode: string;
  currencyCode: CurrencyCode;
  timezone: string;
  role: Role;
  // What this person may do here (from public.role_permissions). The database
  // enforces the same rules; the app uses this only to hide what they can't use.
  permissions: ReadonlySet<string>;
};

type State =
  | { status: 'loading'; business: null }
  | { status: 'ready'; business: Business | null } // null = signed in but no business yet
  | { status: 'error'; business: null };

type Value = State & { reload: () => Promise<void> };

const BusinessContext = createContext<Value | null>(null);

type MembershipRow = {
  role: Role;
  businesses: {
    id: string;
    name: string;
    business_type: string;
    country_code: string;
    currency_code: string;
    timezone: string;
  } | null;
};

// Loads the business the signed-in person belongs to. A failed request is an
// error state (with retry) — never mistaken for "no business yet", which would
// send an existing owner back through setup.
export function BusinessProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [state, setState] = useState<State>({ status: 'loading', business: null });

  const load = useCallback(async () => {
    if (!userId) {
      setState({ status: 'ready', business: null });
      return;
    }
    setState({ status: 'loading', business: null });
    const { data, error } = await supabase
      .from('business_members')
      .select('role, businesses(id, name, business_type, country_code, currency_code, timezone)')
      .eq('user_id', userId)
      .eq('status', 'active')
      .order('joined_at', { ascending: true })
      .limit(1)
      .returns<MembershipRow[]>();

    if (error) {
      console.warn('[business] load failed', error);
      setState({ status: 'error', business: null });
      return;
    }
    const row = data?.[0];
    const b = row?.businesses;
    let permissions: ReadonlySet<string> = new Set();
    if (b) {
      const perms = await supabase.from('role_permissions').select('permission').eq('role', row.role);
      if (perms.error) {
        console.warn('[business] permissions failed', perms.error);
        setState({ status: 'error', business: null });
        return;
      }
      permissions = new Set(perms.data.map((p: { permission: string }) => p.permission));
    }
    setState({
      status: 'ready',
      business: b
        ? {
            id: b.id,
            name: b.name,
            businessType: b.business_type,
            countryCode: b.country_code,
            currencyCode: b.currency_code as CurrencyCode,
            timezone: b.timezone,
            role: row.role,
            permissions,
          }
        : null,
    });
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  return <BusinessContext.Provider value={{ ...state, reload: load }}>{children}</BusinessContext.Provider>;
}

export function useBusiness(): Value {
  const value = useContext(BusinessContext);
  if (!value) throw new Error('useBusiness must be used inside BusinessProvider');
  return value;
}

// For screens inside the signed-in app, where a business is guaranteed.
export function useCurrentBusiness(): Business {
  const { business } = useBusiness();
  if (!business) throw new Error('useCurrentBusiness used before a business exists');
  return business;
}

export function can(business: Business, permission: string): boolean {
  return business.permissions.has(permission);
}
