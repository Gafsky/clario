# Clario

AI-powered business companion for small businesses — record what happens,
Clario keeps the books and explains them.

## Repository layout

| Path | What it is |
|---|---|
| `apps/mobile/` | The iOS + Android app (Expo / React Native, TypeScript) |
| `supabase/migrations/` | Database schema, security rules and server-side business logic (Postgres) |
| `supabase/tests/` | Automated database tests (run locally, no accounts needed) |
| `docs/` | Architecture and data-model decisions |
| `archive/firebase-pwa-scaffold/` | The earlier Firebase/PWA scaffold, kept for reference only — not built or deployed |

## Running things

```bash
# Database tests (from the repo root)
npm install
npm run test:db

# Mobile app (from apps/mobile) — then scan the QR code with Expo Go
cd apps/mobile
npm install
npx expo start
```

## Rules for this codebase

- No secrets in source code or Git. Real keys live in environment variables / the hosting provider's secret store.
- Money is always an integer in minor units (kobo, cents) plus a currency code.
- Financial history is append-only; corrections are reversals.
- Every permission is enforced in the database, not only in the app.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/DATA_MODEL.md](docs/DATA_MODEL.md).
