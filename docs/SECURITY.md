# Security review — 19 November 2026

What was checked, what was found, and what was fixed. Run these again before each major release.

## Results

| Area | How it was checked | Result |
|---|---|---|
| Database rules | Supabase security advisor; audit of every function, grant, view and table | No problems. Every privileged function checks the caller first and has a fixed search path. Row security is on for every table. Views run as the caller. No storage buckets; GraphQL is off. |
| Strangers on the internet | Live requests to every table and function with only the app's public key | Everything refused (401). Nothing readable, nothing callable, nothing writable. |
| One business reaching another | Live test with two made-up users (undone afterwards): 23 attempts to read, change, invite, remove, export or report on another business | All 23 refused; the other business unchanged. |
| Sign-in | Supabase auth settings and the app's sign-in code | Google uses PKCE; Apple uses a one-time nonce. Refresh tokens rotate; email, phone and anonymous sign-in are off. **Fixed:** removed the Expo Go test redirect (`exp://**`) and test Apple app ID; turned on Google's nonce check. |
| Invite codes | Code review and tests | One-time, stored only as a hash, expire in 7 days, owner only. **Added:** at most 10 wrong codes per person per hour (migration 14). |
| Account deletion | Tests and a live check | Owners' businesses erased completely; staff identities scrubbed; ledger can't be deleted any other way. |
| Exports | Tests | Only owner and manager; costs only for those allowed; cells starting with `= + - @` can't run as spreadsheet formulas. |
| Leaked secrets | Search of every file and the whole git history | None. `.env` and secrets are git-ignored; secrets live only in `~/.clario-secrets` and GitHub/EAS secret stores. |
| App dependencies | `npm audit` | **Fixed:** 6 high → 0 (updated Expo patches; `decode-uri-component` 0.5.1 bundled as CommonJS in `vendor/` because the router's copy could be frozen by a malformed link). 3 moderate remain in `@expo/fingerprint` (build-time only, not in the app). |
| App code | Review | Session in the phone's secure storage; no secrets or personal data logged; HTTPS only; no `eval` or HTML injection. **Fixed:** phone backups of app data off (`allowBackup: false`); the AI download now must match its MD5 fingerprint as well as its size. |
| Links into the app | Code and tests | **Fixed:** a link that opens Clario now goes to its screen after sign-in, and only Clario's own screens are allowed (`src/lib/pendingLink.ts`). |
| Website | Response headers, live page check | HTTPS with HSTS. **Added:** Content-Security-Policy (no scripts at all), no framing, nosniff, referrer and permissions policies (`website/_headers`). All pages still load. |
| GitHub | Repository settings and the backup job | Private repo. **Turned on:** dependency alerts and automatic security fixes. **Pinned** the backup job's Supabase action to an exact commit. Backups need the `SUPABASE_DB_URL` secret, which is masked in logs. |

## Known and accepted

- **Supabase free plan:** no leaked-password check (not relevant: no passwords) and no built-in request rate limiting on the database API. Every action is permission-checked, so the risk is cost or load, not data.
- **AI file on Hugging Face:** anyone who controls the `Gafsky` Hugging Face account could replace it; the app would refuse it (fingerprint), but turn on two-factor sign-in for Hugging Face, Expo, GitHub, Google and Supabase.
- **Apple sign-in token revoke** on account deletion: needs the Apple Developer key; to do before the App Store.

## Owner's checklist

- Two-factor sign-in on: Google (both accounts), GitHub (Gafsky), Expo (gafsky), Supabase, Hugging Face, Netlify, Kaggle.
- Never paste keys or passwords into chats or code; save them in `C:\Users\HACKER SAAD\.clario-secrets\`.
- If the database password is reset, the backup's GitHub secret must be updated.
