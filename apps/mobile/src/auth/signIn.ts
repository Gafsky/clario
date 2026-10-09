import { Platform } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { parseAuthRedirect } from '@/lib/authRedirect';
import { supabase } from '@/lib/supabase';

WebBrowser.maybeCompleteAuthSession(); // finishes the popup flow on web previews

export type SignInResult = 'signed-in' | 'cancelled';

// A message the person can act on. Raw provider errors stay in the logs.
export class SignInError extends Error {}

function friendly(error: unknown): SignInError {
  const message = error instanceof Error ? error.message : String(error);
  if (/provider is not enabled/i.test(message)) {
    return new SignInError('This sign-in option isn’t switched on yet.');
  }
  if (/network|fetch|timed? ?out/i.test(message)) {
    return new SignInError('Couldn’t reach Clario. Check your connection and try again.');
  }
  return new SignInError('Sign-in didn’t work. Please try again.');
}

// Google: secure browser sheet + PKCE. Works in Expo Go and in release builds.
export async function signInWithGoogle(): Promise<SignInResult> {
  try {
    const redirectTo = Linking.createURL('auth-callback');
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo, skipBrowserRedirect: true, queryParams: { prompt: 'select_account' } },
    });
    if (error) throw error;

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
    if (result.type !== 'success') return 'cancelled';

    const params = parseAuthRedirect(result.url);
    if (params.error === 'access_denied') return 'cancelled';
    if (params.error || !params.code) throw new Error(params.error_description ?? params.error ?? 'missing code');

    const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(params.code);
    if (exchangeError) throw exchangeError;
    return 'signed-in';
  } catch (error) {
    console.warn('[auth] Google sign-in failed', error);
    throw friendly(error);
  }
}

export async function isAppleSignInAvailable(): Promise<boolean> {
  return Platform.OS === 'ios' && (await AppleAuthentication.isAvailableAsync());
}

// Apple: native sheet on iPhone. A random nonce ties Apple's answer to this
// request so it can't be replayed.
export async function signInWithApple(): Promise<SignInResult> {
  try {
    const rawNonce = Crypto.randomUUID();
    const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
    const credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashedNonce,
    });
    if (!credential.identityToken) throw new Error('Apple returned no identity token');

    const { data, error } = await supabase.auth.signInWithIdToken({
      provider: 'apple',
      token: credential.identityToken,
      nonce: rawNonce,
    });
    if (error) throw error;

    // Apple shares the person's name only the first time, so save it now.
    const name = [credential.fullName?.givenName, credential.fullName?.familyName].filter(Boolean).join(' ');
    if (name && data.user) {
      await supabase.auth.updateUser({ data: { full_name: name } });
      await supabase.from('profiles').update({ display_name: name }).eq('user_id', data.user.id);
    }
    return 'signed-in';
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'ERR_REQUEST_CANCELED') {
      return 'cancelled';
    }
    console.warn('[auth] Apple sign-in failed', error);
    throw friendly(error);
  }
}

export async function signOut() {
  // 'local' signs out this device only; other devices stay signed in.
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) console.warn('[auth] sign-out failed', error);
}
