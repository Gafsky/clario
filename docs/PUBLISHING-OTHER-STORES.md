# Publishing Clario on free Android stores

For the founder. These stores cost nothing to join (check each one's sign-up page:
fees and rules change). The Clario file and the store text are the same for all of them.

## ⚠️ Read first: one signing key for every store

Android only lets a phone update an app if the new version is signed with the **same
key** as the one installed. Every Clario file (website, Huawei, Samsung, Google Play)
is signed with the key Expo keeps in the `gafsky` account.

**When you later set up Google Play**, Play asks how to sign the app ("Play App
Signing"). Choose **"Use a different key" / "Export and upload a key from Java
keystore"** and upload Clario's existing key, so people who installed Clario from the
website or another store can still update from Google Play. Ask for help with this
step: the key is exported with `npx eas-cli@latest credentials -p android`.
If Google generates a new key instead, people would have to uninstall and reinstall.

## What to upload

| Item | Where |
|---|---|
| App file (APK) | The latest one on https://clario.saadabdulgafar049.workers.dev/download/ (also on github.com/Gafsky/clario-download/releases) |
| App file (AAB), if a store asks for it | Ask for a fresh `production` build |
| Icon 512×512 | `apps/mobile/assets/icon.png` |
| Feature graphic 1024×500 | `docs/store/feature-graphic.png` |
| Screenshots | `docs/store/screenshots/` |
| Short and full description | `docs/store/LISTING.md` |
| Privacy policy | https://clario.saadabdulgafar049.workers.dev/privacy/ |
| Delete-account page | https://clario.saadabdulgafar049.workers.dev/delete-account/ |
| Support | https://clario.saadabdulgafar049.workers.dev/support/ · abdulgafarsaad89@gmail.com |
| Category | Business (or Finance) |
| Price | Free |
| For reviewers | "Sign in with any Google account; a new business is created on first sign-in." |

## 1. Our own website (live)

https://clario.saadabdulgafar049.workers.dev/download/ — anyone can download it today. Share
this link on WhatsApp, Instagram and with customers.

## 2. Huawei AppGallery (confirmed for individuals in Nigeria)

1. Go to **developer.huawei.com** → **Sign up** with your email and create a HUAWEI ID.
2. **Console → Identity verification → Individual**. Upload your **government ID**
   (full name in English) and a **bank document** in the same name (bank card,
   account letter or statement, valid for at least 6 months). Approval takes **1–2 working days**.
3. **AppGallery Connect → My apps → New app**: Android, name **Clario**, language English,
   category Business.
4. Fill in the listing from the table above, upload the APK, set **Free**, choose
   countries (Nigeria first, or all).
5. **Submit for review.**

Clario signs in with Google through a web page, which works on Huawei phones without
Google services.

## 3. Others to try (check each sign-up page in your browser)

| Store | Why | Where |
|---|---|---|
| Samsung Galaxy Store | Samsung phones are common in Nigeria | seller.samsungapps.com |
| Palm Store (Tecno, Infinix, itel) | Most popular phones in Nigeria | search "Transsion developer" / "Palm Store developer" |
| Xiaomi GetApps | Xiaomi and Redmi phones | global.developer.mi.com |
| APKPure | Big free download site | developer.apkpure.com |
| Uptodown | Big free download site | uptodown.dev |

The automated check couldn't read these sites (they block robots), so their rules for
Nigeria aren't confirmed. Each needs the same items as above.

## Payments later

Clario Plus can't be bought in any store yet. When paying is added: Google Play and
Apple require their own billing; other stores have their own rules (check each one).
The **website version can use Paystack**.
