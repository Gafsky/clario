// Reads the parameters Supabase adds to the redirect after Google/Apple
// sign-in (in the query string or the #fragment). Written by hand because
// URL.searchParams is not reliable in every React Native JS engine.
export function parseAuthRedirect(url: string): Record<string, string> {
  const params: Record<string, string> = {};
  const queryStart = url.indexOf('?');
  const hashStart = url.indexOf('#');
  const parts: string[] = [];
  if (queryStart !== -1) parts.push(url.slice(queryStart + 1, hashStart > queryStart ? hashStart : undefined));
  if (hashStart !== -1) parts.push(url.slice(hashStart + 1));

  for (const part of parts) {
    for (const pair of part.split('&')) {
      if (!pair) continue;
      const eq = pair.indexOf('=');
      const rawKey = eq === -1 ? pair : pair.slice(0, eq);
      const rawValue = eq === -1 ? '' : pair.slice(eq + 1);
      try {
        params[decodeURIComponent(rawKey.replace(/\+/g, ' '))] = decodeURIComponent(rawValue.replace(/\+/g, ' '));
      } catch {
        // Ignore malformed pairs instead of failing the whole sign-in.
      }
    }
  }
  return params;
}
