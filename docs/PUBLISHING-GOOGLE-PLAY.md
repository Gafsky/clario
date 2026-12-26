# Publishing Clario on Google Play — step by step

Written for the founder, so it can be done without help. Follow the steps in
order. Nothing here needs code changes; everything is already set up in the
project. Costs are marked **💰**.

> **Two Google rules to know before paying**
> 1. **New personal developer accounts** must run a **closed test with at least 12
>    testers for 14 days in a row** before the app can go public. (Organisation
>    accounts with a D-U-N-S number skip this, but getting D-U-N-S can take weeks.)
> 2. The **first upload is done by hand** in Play Console. Later updates can be
>    uploaded the same way.

---

## Part 1 — Have these ready first (free)

| Item | Status | What to do |
|---|---|---|
| **Privacy policy web page** | ✅ Live | **https://clario.saadabdulgafar049.workers.dev/privacy/** (source: `website/privacy/index.html`; update with `npx wrangler deploy` from the repo root; Cloudflare Worker "clario", see wrangler.jsonc). |
| **Support email** | ✅ Chosen | abdulgafarsaad89@gmail.com |
| **12+ testers' Gmail addresses** | Collect | Friends, family, customers with **Android** phones. They must keep the test app installed for 14 days. |
| **App icon 512×512 PNG** | ✅ In the project | `apps/mobile/assets/icon.png` (resize to 512×512 if Play asks). |
| **Feature graphic 1024×500 PNG** | ✅ Ready | `docs/store/feature-graphic.png` (source: `docs/store/feature-graphic.html`). |
| **2–8 phone screenshots** | ✅ Ready (5) | `docs/store/screenshots/` — Home, record a sale, Stock, Debts, Activity (1080×2160, sample shop data). Add an Ask Clario one later from a real phone. |
| **Account deletion** | ✅ Built | In the app: **Your account → Delete my account**. Web page for the Data safety form: **https://clario.saadabdulgafar049.workers.dev/delete-account/** |
| **Google sign-in "published"** | Check | Google Cloud Console → *APIs & Services → OAuth consent screen* → status must be **In production** (not *Testing*), or only listed testers can sign in. |

---

## Part 2 — Open the Google Play developer account 💰 $25 (one time)

1. Go to **play.google.com/console** and sign in with the Google account that
   will own Clario (use a business Gmail you will keep forever).
2. Choose **Yourself** (personal account) unless you have a D-U-N-S number.
3. Pay the **$25** registration fee and complete **identity verification**
   (government ID, phone number). Verification can take a few days.

---

## Part 3 — Create the app in Play Console (free)

1. Play Console → **Create app**.
2. App name: **Clario** · Default language: **English** · **App** · **Free**.
3. Tick the declarations and click **Create app**.

> ⚠️ Clario's Android ID is **`com.saadaiautomation.clario`**. It is fixed forever
> after the first upload, so never change it.

---

## Part 4 — Make the Play Store file (.aab) (free)

The build runs on Expo's servers (free plan). On the laptop:

1. Open **PowerShell**.
2. Type these lines one at a time, pressing Enter after each:

   ```powershell
   cd C:\dev\clario\apps\mobile
   npx eas-cli@latest login
   ```

   Sign in with the **Expo account `gafsky`** (expo.dev).

3. Start the Play Store build:

   ```powershell
   npx eas-cli@latest build --platform android --profile production
   ```

   - If it asks to create or use an Android keystore, answer **Yes / use the
     existing one**. Expo keeps the app's signing key safely in the `gafsky`
     account — **never delete that Expo account or the Clario project in it.**
   - The build takes about 40 minutes (free builds stop at 45 minutes; if one is
     cut off, just run the same command again).
   - When it finishes, it prints a link. Open it and **download the `.aab` file**.

---

## Part 5 — Closed test: 12 testers for 14 days (free)

1. Play Console → your app → **Test and release → Testing → Closed testing**
   → **Create track** (name it "Testers").
2. **Testers** tab → **Create email list** → paste your testers' Gmail
   addresses (one per line, at least 12) → **Save**.
3. **Create new release** → **Upload** the `.aab` from Part 4.
   - Accept **Play App Signing** when offered (Google keeps the final signing key;
     the Expo key becomes the "upload key").
   - Release name: e.g. `1.0.0 (1)` · Release notes: "First test version."
4. **Save → Review release → Start rollout to Closed testing.**
5. Copy the **"Join on Android"** link from the Testers tab and send it to every
   tester. Each tester: open the link → **Become a tester** → install Clario from
   the Play Store → **keep it installed and open it now and then**.
6. Wait **14 days** with at least 12 testers opted in. Don't pause the track.

While waiting, do Part 6.

---

## Part 6 — Store listing and policy forms (free)

Play Console → your app → **Grow → Store presence → Main store listing**:

- **Short and full description**: copy from `docs/store/LISTING.md`.
- Upload the **icon**, **feature graphic** and **screenshots**.

Play Console → **Policy and programs → App content** — complete every item:

| Form | What to answer |
|---|---|
| **Privacy policy** | Paste the link from Part 1. |
| **App access** | "All or some functionality is restricted" → explain: *sign in with any Google account; a new business is created on first sign-in.* |
| **Ads** | No ads. |
| **Content rating** | Fill the questionnaire (business/productivity app, no violence etc.). |
| **Target audience** | 18 and over. |
| **Data safety** | Collected: **name, email address** (account), **user-generated business records** (sales, products, expenses, debts — "Financial info / other"). Purpose: app functionality. Encrypted in transit: **Yes**. Users can request deletion: **Yes** (in the app, or at https://clario.saadabdulgafar049.workers.dev/delete-account/). Not shared with third parties for ads. |
| **Financial features** | Clario is a bookkeeping/business tool — it does not provide loans, banking or payments to others. |
| **Government / news / health apps** | No. |

---

## Part 7 — Go public

After 14 days: Play Console → **Dashboard → Apply for production access** →
answer Google's questions about the test (who tested, what you changed). Google
usually replies within a few days. Then:

**Test and release → Production → Create new release → Add from library**
(choose the build that was in closed testing) → **Review → Start rollout**.

---

## Before going public (both stores)

- Someone has received a real Ask Clario answer on a real phone. The store text describes this feature.
- Supabase → Authentication → URL Configuration: remove `exp://**` from the redirect list. Supabase → Providers → Apple: remove `host.exp.Exponent`. These only exist so the app can be tried in Expo Go.

---

## Later updates

1. Run Part 4 again (the version number goes up automatically).
2. Play Console → the track you want (testing or production) → **Create new
   release → Upload** the new `.aab` → roll out.

---

## Where everything lives

| What | Where |
|---|---|
| Code backup | github.com/Gafsky/clario (private) |
| App builds & signing key | expo.dev — account **gafsky**, project **clario** |
| Database & sign-in | supabase.com — project **clario-dev** |
| AI file the app downloads | huggingface.co/Gafsky/clario-ai |
| AI training | kaggle.com — account **abdulgafarbnsaad** |
| Android ID | `com.saadaiautomation.clario` |

## Not needed for the first Play release

- **In-app payments** (Clario Plus): every business has 3 free months, so payment
  can be added in a later update. The Plus button already says payment opens at
  launch. When ready: Play Console → **Monetize → Subscriptions** (₦1,000/month),
  then connect it to Clario (needs development work).
- **iPhone (App Store)**: separate account, **💰 $99/year**, done later.
