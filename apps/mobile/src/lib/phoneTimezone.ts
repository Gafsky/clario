import * as Localization from 'expo-localization';

// The time zone the phone is set to, e.g. "Africa/Lagos". Read fresh each time
// so travelling or changing the setting is picked up.
export function phoneTimezone(): string | undefined {
  try {
    return Localization.getCalendars()[0]?.timeZone ?? undefined;
  } catch {
    return undefined;
  }
}
