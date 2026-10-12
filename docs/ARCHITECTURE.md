# Clario architecture

Status: Stage 1 (2026-10-09). Decisions approved by the founder are marked ✅.

## Stack

| Layer | Choice | Why |
|---|---|---|
| Mobile app ✅ | Expo (React Native) + TypeScript | Real native iOS/Android apps; iOS builds in the cloud (no Mac needed); over-the-air fixes |
| Backend ✅ | Supabase: Postgres + Auth + Edge Functions | Financial data needs relations, constraints, atomic transactions and field-level permissions |
| Business logic | Postgres functions (`supabase/migrations`) | Every write is validated and permission-checked next to the data, in one transaction |
| AI | Server-side only (Supabase Edge Function). Provider chosen at Stage 10 | Keys never reach the phone; AI only sees permission-filtered data |
| Payments | Decided at Stage 13 (see "App store billing" below) | |

## How a request flows

```
Phone app ──(signed-in session)──► Supabase API
                                     │
                     reads ──────────┤ row-level security filters rows by business + permission
                     writes ─────────┤ only via functions like record_sale(), which
                                     │   1. check the caller's permission
                                     │   2. validate input
                                     │   3. write ledger + stock + cost snapshot atomically
                     AI questions ───┘ Edge Function → permission-aware data functions → AI provider
```

The app never writes tables directly. Hiding a button is never the only protection.

## Principles

1. **Business isolation**: every business-owned row has `business_id`; composite foreign keys make
   cross-business references impossible; tests assert no data leaks between businesses.
2. **Money**: `bigint` minor units + currency code. Never floating point.
3. **Append-only ledger**: sales, purchases, expenses, withdrawals, financing and debt payments are
   entries that are never edited or deleted. Mistakes are fixed with a reversal entry.
4. **Idempotent writes**: the app generates each entry's ID, so a retry after a dropped connection
   cannot record a sale twice. This is also the foundation for offline support later.
5. **Permissions as data**: roles map to named permissions (`docs/DATA_MODEL.md`), so the matrix can
   change without rewriting security rules.

## Sign-in (Stage 3)

- **Google** (all phones): Supabase OAuth with PKCE in the system's secure browser sheet
  (`expo-web-browser`). Works in Expo Go and release builds. Planned upgrade: native one-tap Google
  sign-in once we use development builds.
- **Apple** (iPhone only): native Sign in with Apple (`expo-apple-authentication`) + `signInWithIdToken`
  with a hashed nonce. Apple requires it in any iOS app that offers Google sign-in.
- **Email codes / phone SMS**: not offered yet. Supabase's free email can't send codes (templates are
  locked without a custom email provider) and is limited to 2 emails/hour.
- **Session storage**: phone Keychain/Keystore via `expo-secure-store`, this-device-only, split into
  ≤2 KB pieces (`src/lib/chunkedStorage.ts`). Sign-out is per device.
- Before production: remove `exp://**` from Supabase's allowed redirect URLs (Expo Go only), add the
  release app's Apple bundle ID, and publish the Google consent screen.

## Business setup (Stage 4)

- After sign-in the app loads the person's business membership. None → three-step setup (name, type, country/currency); a failed request → retry screen, never setup (so an owner is never asked to create their business again).
- `create_business` takes an app-generated id, so a retry after a dropped connection cannot create two businesses.
- `home_summary` computes today / this week (Monday start) / this month in the business's time zone and compares with the same stretch of the previous period.
- One business per person in the app for now; the database already supports several.

## Products and stock (Stage 5)

- Stock levels change only through ledger entries: opening stock, stock purchases, sales and count corrections. Nothing edits the number directly, so every change has a who/when/why.
- Buying cost per item is a weighted average of purchases; correcting it never changes past sales.
- Archived products are hidden and can't be sold; their history stays.
- `low_stock_products` (security-invoker view) feeds Home's “Needs attention”.
- The app loads the person's role permissions to hide what they can't use; the database enforces the same rules independently.
- Unexpected errors show a plain message; only messages written for people (`UserFacingError`) are shown as-is.

## Sales (Stage 6)

- A sale is picked item by item, then the amount the customer actually paid is typed on the keypad. A discount (or premium) is spread across the items in proportion to their usual prices, so each product's profit stays fair; the parts always add up exactly.
- The app generates the sale id once per sale screen, so a retry after a dropped connection can't record it twice.
- Selling more than Clario thinks is in stock is allowed with a warning; stock goes below zero until stock-in or a count correction.
- Corrections: `reverse_entry` with a required reason. Both entries stay; the original is shown as cancelled. Staff can see a correction of their own sale even when the owner made it.

## Expenses, money taken out, money received (Stage 7)

- Three separate entry kinds, never mixed: `expense` (reduces profit), `owner_withdrawal` (not an expense; reduces cash, not profit), `financing_in` (loans and money put in; not sales or profit).
- The green + opens a menu filtered by the person's permissions. Withdrawals and money received are owner-only.
- Entries can be dated today or yesterday for things recorded late.
- Home shows withdrawals and money received in an “Outside your profit” card.

## Debts (Stage 8)

- Debts are money owed to the business. A debt needs only a name and an amount; reason, due date and notes are optional.
- Sales on credit: `record_credit_sale` records the sale (full amount is revenue that day) and a debt for the unpaid part in one transaction. Repayments are `debt_payment` entries: cash in, never a second sale.
- The amount of a debt can't be edited; it can be written off (owner/manager, with a reason) and a new one recorded. Payments already received still count.
- "Overdue" is worked out on the phone from the due date, using the phone's calendar.
- Reminders use the phone's share menu (WhatsApp, SMS…) with a ready-written message; automatic reminders come with notifications (Stage 14).

## Offline

Not implemented yet, by design. The ledger is already shaped for it (client-generated IDs, idempotent
functions, append-only entries). A proper offline queue will be designed in its own stage — no
"fake offline".

## Known risks and open items

| Item | Notes |
|---|---|
| App store billing | Apple/Google generally require their own in-app billing for digital subscriptions. Paystack inside the app may be rejected. Must be resolved before Stage 13. |
| Negative stock | Sales are currently allowed to take stock below zero (so a forgotten purchase never blocks a real sale). Founder to confirm. |
| Credit sales | How a sale paid partly/later links to a debt is defined in Stage 8. |
| Account deletion | Needed for store approval and privacy; designed in Stage 12. |
| Business time zones | Period figures take explicit start/end times; "today" must be computed in the business's time zone. |
| Disk space | ~28 GB free on the dev machine; Android Studio + emulator need ~15 GB. |
| Deep links on cold start | Opening the app straight to an inner screen (e.g. from a future notification) lands on Home, because the root waits for the business to load before mounting navigation. Fix before notifications (Stage 14). |
| Tests run on PGlite | Real Postgres 17 in WebAssembly with a stand-in for Supabase auth. Re-run against a real Supabase project once one exists. |
