# Clario design system — "Emerald"

Chosen by the founder on 2026-10-09 from three mockup directions, after the first "calm ledger" look
(cream, serif, gold) was rejected as looking AI-generated.

Source of truth: `apps/mobile/src/theme/tokens.ts` and `apps/mobile/src/ui/`.
Live reference: Home → your initials → Design gallery.

## Character

Calm and trustworthy, like a good private bank.

- **Deep emerald** (`#0B4A39`) is the brand: primary buttons, the profit card, the sign-in backdrop, the app icon.
- **Clean white cards** on a cool off-white canvas. Cards group related rows; the canvas never shows bare text lists.
- **Familjen Grotesk** for everything. It has ₦ and ₵, and its digits are equal-width, so figures line up.
- **The Clario mark** — a "C" with a dot — appears on the app icon, sign-in, and next to every Clario insight.
- **One strong number per screen** (profit on Home, amount on Record) with supporting figures smaller.
- **Thumb first.** A tab bar with a central + to record a sale from anywhere; a number keypad for money.

## Rules

| Rule | Why |
|---|---|
| Colours, sizes and spacing come only from `tokens.ts` | Every screen looks like the same product |
| Text colours meet WCAG AA (4.5:1) in light and dark | Readability; checked with a script for every pair |
| Green = money in / profit, red = loss, amber = needs attention — always with an icon or sign | Colour is never the only signal |
| Money uses `<Money>` and minor units; amounts are typed on `<Keypad>` | One formatter, identical on iOS and Android |
| Tap targets ≥ 48 pt (small buttons use extra touch area) | One-handed use |
| No control that does nothing: unbuilt features show a "Coming soon" screen or are left out | Honest product |
| Sample figures always carry a "Sample figures" chip | No fake data presented as real |
| Icons come from `src/ui/icons.ts` only (Phosphor; filled when active) | One family; importing the whole library bloats the app |
| Respect the phone's text size (capped for big figures), Reduce Motion, and haptics only on meaningful taps | Accessibility and polish |

## Components

`Text`, `Money`, `Button`, `IconButton`, `Card`, `Row`, `Tile`, `Segmented`, `Keypad`, `Stepper`, `Field`,
`AmountField`, `Notice`, `Insight`, `StateView`, `LoadingRows`, `Screen`, `Logo`, plus Home's `ProfitCard`
and `QuickActions`, and the custom `TabBar`.

## App icon and splash

Generated from the mark's vector geometry (`assets/icon.png`, Android adaptive foreground/background/monochrome,
`splash-icon.png`, `favicon.png`). Splash background: emerald (light) / `#0F3B2F` (dark).

## Not done yet

- Native Google one-tap button styling (currently the browser-sheet flow with Google's branded button).
- Sheets, toasts, date picker, search — added with the features that need them.
- Translations (English only for now).
