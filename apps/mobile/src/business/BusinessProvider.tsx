import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useAuth } from '@/auth/AuthProvider';
import { readCurrentBusiness, saveCurrentBusiness } from '@/lib/currentBusiness';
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

export type BusinessChoice = { id: string; name: string; role: Role };

type State =
  | { status: 'loading'; business: null; businesses: BusinessChoice[] }
  | { status: 'ready'; business: Business | null; businesses: BusinessChoice[] } // null = signed in but no business yet
  | { status: 'error'; business: null; businesses: BusinessChoice[] };

// reload(id) also opens that business, and remembers it for next time.
type Value = State & { reload: (openBusinessId?: string) => Promise<void> };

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

// Loads the businesses the signed-in person belongs to, and opens the one they last used. A failed request is an
// error state (with retry) — never mistaken for "no business yet", which would
// send an existing owner back through setup.
export function BusinessProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [state, setState] = useState<State>({ status: 'loading', business: null, businesses: [] });

  const load = useCallback(async (openBusinessId?: string) => {
    if (!userId) {
      setState({ status: 'ready', business: null, businesses: [] });
      return;
    }
    setState({ status: 'loading', business: null, businesses: [] });
    if (openBusinessId) await saveCurrentBusiness(userId, openBusinessId);
    const wanted = openBusinessId ?? (await readCurrentBusiness(userId));
    const { data, error } = await supabase
      .from('business_members')
      .select('role, businesses(id, name, business_type, country_code, currency_code, timezone)')
      .eq('user_id', userId)
      .eq('status', 'active')
      .order('joined_at', { ascending: true })
      .returns<MembershipRow[]>();

    if (error) {
      console.warn('[business] load failed', error);
      setState({ status: 'error', business: null, businesses: [] });
      return;
    }
    const rows = (data ?? []).filter((r) => r.businesses);
    const businesses = rows.map((r) => ({ id: r.businesses!.id, name: r.businesses!.name, role: r.role }));
    const row = rows.find((r) => r.businesses!.id === wanted) ?? rows[0];
    const b = row?.businesses;
    let permissions: ReadonlySet<string> = new Set();
    if (b) {
      const perms = await supabase.from('role_permissions').select('permission').eq('role', row.role);
      if (perms.error) {
        console.warn('[business] permissions failed', perms.error);
        setState({ status: 'error', business: null, businesses: [] });
        return;
      }
      permissions = new Set(perms.data.map((p: { permission: string }) => p.permission));
    }
    setState({
      status: 'ready',
      businesses,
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
