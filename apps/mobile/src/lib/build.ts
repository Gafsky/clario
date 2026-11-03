// Tester builds (eas.json "test" profile) set this; Play Store and App Store builds don't.
// Tester-only screens and error details check it.
export const TEST_BUILD = process.env.EXPO_PUBLIC_TEST_BUILD === '1' || __DEV__;
