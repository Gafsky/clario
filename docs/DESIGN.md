# Clario design system

Source of truth: `apps/mobile/src/theme/tokens.ts` and `apps/mobile/src/ui/`.
Live reference: open the app and tap the avatar on the Today screen (design gallery).

## Concept: the calm ledger

Clario should feel like a well-kept notebook that talks back.

- **Warm paper, deep ink.** Off-white canvas, green-black text. Dark mode is the same idea inverted.
- **Hairlines, not boxes.** Content is separated by thin ledger rules. Cards and shadows are avoided.
- **Numbers are the hero.** Figures are right-aligned, use digits of equal width, and line up in columns.
- **Two voices.** IBM Plex Sans is the interface. Newsreader (serif) is reserved for *what Clario says to
  you*: headlines like "You've made ₦12,400 profit today", outcomes, insights, empty states.
- **One accent.** Marigold marks only things Clario noticed. It is never used for buttons or decoration.
- **Thumb first.** The main action on every screen is docked at the bottom, within reach.

## Rules

| Rule | Why |
|---|---|
| Colours, sizes and spacing come only from `tokens.ts` | Every screen looks like the same product |
| Green and red mean profit and loss only — always with a + / − sign | Colour-blind users, and money in/out isn't the same as gain/loss |
| Money is shown with `<Money>` and stored as minor units | One formatter, identical on iOS and Android |
| Text that must be read uses `ink` or `inkMuted` (≥ 4.5:1 contrast) | WCAG AA; `inkFaint` and the light-mode accent are decoration only |
| Tap targets are at least 48 pt | One-handed use |
| Respect the phone's text size (capped for large figures) and Reduce Motion | Accessibility |
| Every list has empty, loading and error states (`StateView`, `LoadingRows`, `Notice`) | No blank screens |
| Icons come from `src/ui/icons.ts` only (Phosphor) | One family; importing the whole library bloats the app |

## Fonts

Chosen after checking the font files themselves: many popular fonts (Manrope, Geist, Figtree,
Instrument Sans, Onest, Schibsted Grotesk, Hanken Grotesk) have **no ₦ glyph**. IBM Plex Sans and
Newsreader include ₦ and ₵, and their digits are equal-width by default.

## Components

`Text`, `Money`, `Button`, `Field`, `AmountField`, `Stepper`, `Row`, `Rule`, `SectionHeader`,
`Notice`, `Insight`, `StateView`, `LoadingRows`, `Screen`, `Icon`.

## Not done yet

- App icon and splash artwork (currently Expo placeholders — needs a Clario mark).
- Bottom navigation, sheets, toasts, date picker — added with the features that need them.
- Haptics and motion beyond press feedback.
- Translations (English only for now).
