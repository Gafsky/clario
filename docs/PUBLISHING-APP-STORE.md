# Publishing Clario on the Apple App Store, step by step

Written for the founder, so it can be done without help. Follow the steps in
order. Costs are marked **💰**.

> **Good news first**
> - **No Mac is needed.** Expo builds the iPhone app on its own computers, and
>   uploads it to Apple for you.
> - **No 12-testers / 14-days rule** like Google. You can test on your own iPhone
>   with **TestFlight** and submit for review whenever you are ready.
> - Apple **reviews every version** by hand, usually within 1–2 days.

---

## Part 0: What must be done in the app first (development work)

These are not finished yet. Apple will reject the app without them. Ask for
them to be built before Part 4.

| Item | Why |
|---|---|
| **Cancel Apple sign-in when an account is deleted** | "Delete my account" is built, but Apple also expects the app to tell Apple to revoke its sign-in for that person when they delete their account. This needs a small server function and a private key from the Apple account (after Part 1). |
| **Apple sign-in switched on for the real app** | The app has a "Continue with Apple" button, but the build setting (`usesAppleSignIn`) and the Supabase Apple setting still point at the Expo Go test app. Both must use `com.saadaiautomation.clario`. |
| **iPhone only (no iPad)** | The project currently says it supports iPad, which would force you to make iPad screenshots too. Switching it to iPhone-only avoids that. Clario still opens on iPads. |
| **"No special encryption" setting** | Clario only uses normal HTTPS. One setting (`ITSAppUsesNonExemptEncryption: false`) answers Apple's export question automatically on every upload. |
| **First iPhone test build** | Clario has only been built for Android so far. The first iPhone build may need small fixes (especially for the on-phone AI). |
| **iPhone-size screenshots** | Apple needs **6.9-inch iPhone** screenshots (1320 × 2868 or 1290 × 2796). The Google ones are the wrong size. |
| **Support web page** | Apple asks for a **Support URL** (a web page, not an email). A simple page on the Clario Netlify site will do. |

---

## Part 1: Join the Apple Developer Program 💰 $99 per year

1. On your **iPhone**, install the **Apple Developer** app from the App Store.
2. Open it → **Account** → sign in with the Apple ID that will own Clario (one you
   will keep forever, with two-factor authentication on).
3. Tap **Enroll now** and choose:
   - **Individual**: quickest. Your own name shows as the seller on the App Store.
   - **Organisation**: shows "SAAD AI AUTOMATION" as the seller, but needs a
     registered company and a free **D-U-N-S number**, which can take 1–2 weeks.
4. Scan your government ID when asked, then pay **$99** (renews every year; if it
   lapses, Clario is removed from the App Store).
5. Approval usually takes **1–2 days**. You'll get an email.

---

## Part 2: Create the app in App Store Connect (free)

1. Go to **appstoreconnect.apple.com** and sign in.
2. **Apps → + → New App**:
   - Platform: **iOS** · Name: **Clario** (if taken, try "Clario: Business Profit")
   - Primary language: **English (U.K.)** or **English (U.S.)**
   - Bundle ID: **com.saadaiautomation.clario** (if it isn't in the list yet,
     Part 3 creates it; come back afterwards)
   - SKU: `clario-ios-1` (any private code)
   - User access: **Full access**
3. Click **Create**.

> ⚠️ The bundle ID **`com.saadaiautomation.clario`** is fixed forever after the
> first upload, so never change it.

---

## Part 3: Make the iPhone build and upload it (free)

On the laptop, open **PowerShell** and type these one at a time:

```powershell
cd C:\dev\clario\apps\mobile
npx eas-cli@latest login
```

Sign in with the **Expo account `gafsky`**. Then:

```powershell
npx eas-cli@latest build --platform ios --profile production
```

- It asks you to **log in to your Apple account**. Say **Yes**, enter the Apple ID
  from Part 1 and the 6-digit code Apple sends to your iPhone.
- Let Expo **create and manage the certificates and provisioning profile**
  (answer **Yes** to each). Expo stores them in the `gafsky` account. **Never
  delete that Expo account.**
- The build takes about 30–45 minutes. Free builds stop at 45 minutes; if one is
  cut off, run the same command again.

When it says **Build finished**, upload it to Apple:

```powershell
npx eas-cli@latest submit --platform ios --latest
```

Log in to Apple again if asked. After about 10–30 minutes, the build appears in
App Store Connect → your app → **TestFlight**.

---

## Part 4: Test on your own iPhone with TestFlight (free)

1. App Store Connect → **TestFlight** → if asked about **export compliance**,
   answer **None of the algorithms mentioned** (only standard HTTPS).
2. **Internal Testing → +** → create a group "Team" → add yourself (and anyone
   else with an App Store Connect login, up to 100 people).
3. On your iPhone install **TestFlight** from the App Store, open the email
   invite, and install Clario.
4. Check: sign in with Apple, create a business, record a sale, download the AI
   and ask a question, and delete a test account.

Want friends without an App Store Connect login to test? Use **External Testing**
(up to 10,000 people via a public link). The first external build gets a short
Apple beta review (about 1 day).

---

## Part 5: Fill in the App Store page (free)

App Store Connect → your app → **App Store** tab → **iOS App 1.0**:

| Field | What to enter |
|---|---|
| **Screenshots** | 6.9-inch iPhone screenshots (3–10). |
| **Promotional text / Description** | Same idea as the Google Play text: track sales, stock, expenses and debts; know your real profit every day. |
| **Keywords** (100 characters) | e.g. `sales,stock,inventory,profit,expenses,debts,shop,business,bookkeeping,naira` |
| **Support URL** | The Clario support page (see Part 0). |
| **Marketing URL** | Optional. |
| **Copyright** | `2026 SAAD AI AUTOMATION` |
| **Build** | Choose the build you tested in TestFlight. |
| **App Review Information** | Your name, phone and email. Sign-in: tick **"Sign-in required"**, then in **Notes** write: *"Sign in with Apple works for any Apple ID. A new business is created on first sign-in. Ask Clario downloads a 354 MB on-device AI file the first time it is opened."* |

**App Information** (left menu):
- Category: **Business** (second: **Finance**)
- Content rights: **does not contain third-party content**
- Age rating: complete the questionnaire. Everything is **None**, so the
  result is **4+**.

**App Privacy** (left menu) → **Privacy Policy URL**:
`https://clario-legal.netlify.app/privacy/` → **Get Started**:
- Data collected: **Contact info → Name, Email address**; **Financial info →
  Other financial info** (business records); **User content → Other user
  content**.
- For each: used for **App Functionality**, **linked to the user**, **not used
  for tracking**.

**Pricing and Availability**: Price **Free (0)** · Availability: Nigeria
first, or all countries.

---

## Part 6: Submit for review

1. Top right → **Add for Review → Submit to App Review**.
2. Apple usually replies within **24–48 hours**.
   - **Approved**: tap **Release this version** (or choose automatic
     release).
   - **Rejected**: Apple explains why in **Resolution Center**. Most fixes are
     small. Reply there or upload a fixed build (Part 3) and submit again.

---

## Later updates

1. Run the two commands in Part 3 again (the build number goes up
   automatically).
2. App Store Connect → **+ Version** (e.g. 1.0.1) → choose the new build → write
   "What's new" → **Submit for review**.

---

## Clario Plus on iPhone (later)

Apple requires **in-app purchase** for Clario Plus inside the iPhone app
(₦1,000 / $1.50 per month). Apple takes **15%** under the **Small Business
Program**: apply at developer.apple.com/app-store/small-business-program
**before** selling anything (otherwise it's 30%).

Setup: App Store Connect → **Monetization → Subscriptions** → create "Clario
Plus Monthly". Connecting it to the app needs development work. The
**Paid Apps Agreement**, bank details and tax forms must be completed in App
Store Connect → **Business** first.

The cheaper website price must **not** be mentioned or linked inside the app
in Nigeria.

---

## Where everything lives

| What | Where |
|---|---|
| Apple account & app | developer.apple.com, appstoreconnect.apple.com |
| iPhone builds & signing certificates | expo.dev, account **gafsky**, project **clario** |
| Bundle ID | `com.saadaiautomation.clario` |
| Privacy policy | https://clario-legal.netlify.app/privacy/ |
| Google Play guide | `docs/PUBLISHING-GOOGLE-PLAY.md` |
