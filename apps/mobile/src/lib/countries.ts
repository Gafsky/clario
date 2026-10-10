import type { CurrencyCode } from './money';

// timezone: set for countries with one time zone. For countries with several
// (US, Canada) the phone's own time zone is used instead.
export type Country = { code: string; name: string; flag: string; currency: CurrencyCode; timezone?: string };

// Countries whose currency Clario supports today. More come with more currencies.
export const countries: Country[] = [
  { code: 'NG', name: 'Nigeria', flag: '🇳🇬', currency: 'NGN', timezone: 'Africa/Lagos' },
  { code: 'GH', name: 'Ghana', flag: '🇬🇭', currency: 'GHS', timezone: 'Africa/Accra' },
  { code: 'KE', name: 'Kenya', flag: '🇰🇪', currency: 'KES', timezone: 'Africa/Nairobi' },
  { code: 'ZA', name: 'South Africa', flag: '🇿🇦', currency: 'ZAR', timezone: 'Africa/Johannesburg' },
  { code: 'GB', name: 'United Kingdom', flag: '🇬🇧', currency: 'GBP', timezone: 'Europe/London' },
  { code: 'US', name: 'United States', flag: '🇺🇸', currency: 'USD' },
  { code: 'CA', name: 'Canada', flag: '🇨🇦', currency: 'CAD' },
  { code: 'AT', name: 'Austria', flag: '🇦🇹', currency: 'EUR', timezone: 'Europe/Vienna' },
  { code: 'BE', name: 'Belgium', flag: '🇧🇪', currency: 'EUR', timezone: 'Europe/Brussels' },
  { code: 'FI', name: 'Finland', flag: '🇫🇮', currency: 'EUR', timezone: 'Europe/Helsinki' },
  { code: 'FR', name: 'France', flag: '🇫🇷', currency: 'EUR', timezone: 'Europe/Paris' },
  { code: 'DE', name: 'Germany', flag: '🇩🇪', currency: 'EUR', timezone: 'Europe/Berlin' },
  { code: 'IE', name: 'Ireland', flag: '🇮🇪', currency: 'EUR', timezone: 'Europe/Dublin' },
  { code: 'IT', name: 'Italy', flag: '🇮🇹', currency: 'EUR', timezone: 'Europe/Rome' },
  { code: 'NL', name: 'Netherlands', flag: '🇳🇱', currency: 'EUR', timezone: 'Europe/Amsterdam' },
  { code: 'PT', name: 'Portugal', flag: '🇵🇹', currency: 'EUR', timezone: 'Europe/Lisbon' },
  { code: 'ES', name: 'Spain', flag: '🇪🇸', currency: 'EUR', timezone: 'Europe/Madrid' },
];

// The phone's own country first (if supported), then the rest in list order.
export function countriesFor(regionCode: string | null | undefined): Country[] {
  const mine = countries.find((c) => c.code === regionCode?.toUpperCase());
  return mine ? [mine, ...countries.filter((c) => c !== mine)] : countries;
}

export function countryByCode(code: string): Country | undefined {
  return countries.find((c) => c.code === code.toUpperCase());
}

// Where the business is decides what "today" means, not the phone's settings
// (a Lagos shop owner with a phone set to London time still needs Lagos days).
export function timezoneFor(country: Country, phoneTimezone: string | null | undefined): string {
  return country.timezone ?? phoneTimezone ?? 'UTC';
}
