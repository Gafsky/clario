import { Redirect } from 'expo-router';

// Google sends people back to clario://auth-callback. The sign-in code itself
// is handled by the browser session in auth/signIn.ts; if the app is opened
// through this link directly, just continue to the right screen.
export default function AuthCallback() {
  return <Redirect href="/" />;
}
