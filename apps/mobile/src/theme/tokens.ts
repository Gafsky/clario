// Clario design tokens — direction "Emerald" (chosen by the founder, 2026-10-09).
// Every colour, size and duration in the app comes from here; screens never
// invent their own values.
//
// Calm and trustworthy, like a good private bank: deep emerald for the brand,
// clean white cards on a cool off-white canvas, and Familjen Grotesk, whose
// digits are equal-width so figures line up and which includes ₦ and ₵.

export type ColorScheme = 'light' | 'dark';

export type Palette = {
  canvas: string; // screen background
  surface: string; // cards, sheets, inputs
  sunken: string; // segmented controls, tiles, pressed rows
  ink: string; // primary text
  inkMuted: string; // secondary text (≥ 4.5:1 on canvas, surface and sunken)
  inkFaint: string; // disabled text and decoration only — not readable text
  rule: string; // card borders and dividers
  ruleStrong: string; // input borders
  brand: string; // primary actions, active tab, links on canvas
  onBrand: string; // text/icons on brand
  brandSoft: string; // quick-action tiles, avatar
  link: string;
  hero: string; // the profit card and sign-in backdrop
  onHero: string;
  onHeroMuted: string;
  heroRule: string;
  heroBar: string;
  heroBarOn: string;
  heroChip: string;
  heroChipText: string;
  mark: string; // the dot in the Clario mark
  gain: string;
  gainSoft: string;
  loss: string;
  lossSoft: string;
  warn: string;
  warnSoft: string;
  scrim: string;
  shadow: string;
};

// Contrast checked against WCAG 2.2 AA for every text/background pair.
export const palettes: Record<ColorScheme, Palette> = {
  light: {
    canvas: '#F5F7F6',
    surface: '#FFFFFF',
    sunken: '#EBF0EE',
    ink: '#0D1F19',
    inkMuted: '#5B6A64',
    inkFaint: '#9AA8A2',
    rule: '#E2E8E5',
    ruleStrong: '#CBD5D0',
    brand: '#0B4A39',
    onBrand: '#FFFFFF',
    brandSoft: '#E1EFE8',
    link: '#0B6B50',
    hero: '#0B4A39',
    onHero: '#F2FBF7',
    onHeroMuted: '#B4CFC4',
    heroRule: 'rgba(255,255,255,0.14)',
    heroBar: 'rgba(255,255,255,0.18)',
    heroBarOn: '#9DE7C3',
    heroChip: 'rgba(255,255,255,0.13)',
    heroChipText: '#BFF0D8',
    mark: '#2FB57F',
    gain: '#0F7A55',
    gainSoft: '#DDF2E8',
    loss: '#B93A26',
    lossSoft: '#FBE4DE',
    warn: '#9A5800',
    warnSoft: '#FBEBD3',
    scrim: 'rgba(13,31,25,0.4)',
    shadow: 'rgba(11,74,57,0.35)',
  },
  dark: {
    canvas: '#0A100E',
    surface: '#111A17',
    sunken: '#18231F',
    ink: '#E6EEEA',
    inkMuted: '#93A39C',
    inkFaint: '#55645E',
    rule: '#1E2925',
    ruleStrong: '#2C3A35',
    brand: '#34C08A',
    onBrand: '#03140D',
    brandSoft: '#14302A',
    link: '#5FD3A3',
    hero: '#0F3B2F',
    onHero: '#EAF7F1',
    onHeroMuted: '#9CC2B3',
    heroRule: 'rgba(255,255,255,0.10)',
    heroBar: 'rgba(255,255,255,0.12)',
    heroBarOn: '#7FE0B5',
    heroChip: 'rgba(255,255,255,0.09)',
    heroChipText: '#9FEBC6',
    mark: '#34C08A',
    gain: '#5BCF95',
    gainSoft: '#13291F',
    loss: '#F08573',
    lossSoft: '#341A15',
    warn: '#E8B04F',
    warnSoft: '#2E2412',
    scrim: 'rgba(0,0,0,0.55)',
    shadow: 'rgba(0,0,0,0.5)',
  },
};

// 4-point grid.
export const space = {
  0: 0,
  0.5: 2,
  1: 4,
  1.5: 6,
  2: 8,
  3: 12,
  3.5: 14,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

export const layout = {
  gutter: 16, // screen side padding
  minTouch: 48, // minimum tap target
  maxContentWidth: 560, // keeps lines readable on tablets
  tabBarHeight: 64, // excluding the bottom safe area
} as const;

export const radius = {
  sm: 8,
  tile: 12,
  button: 16,
  action: 18,
  card: 22,
  sheet: 26,
  pill: 999,
} as const;

export const fonts = {
  regular: 'FamiljenGrotesk_400Regular',
  medium: 'FamiljenGrotesk_500Medium',
  semibold: 'FamiljenGrotesk_600SemiBold',
  bold: 'FamiljenGrotesk_700Bold',
} as const;

type TypeStyle = { fontFamily: string; fontSize: number; lineHeight: number; letterSpacing?: number };

export const type = {
  display: { fontFamily: fonts.semibold, fontSize: 34, lineHeight: 37, letterSpacing: -1 }, // sign-in headline
  title: { fontFamily: fonts.semibold, fontSize: 22, lineHeight: 28, letterSpacing: -0.4 }, // screen titles
  heading: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22, letterSpacing: -0.2 }, // card titles, top bar
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21 },
  bodyStrong: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21, letterSpacing: -0.1 },
  label: { fontFamily: fonts.medium, fontSize: 13, lineHeight: 18 },
  labelStrong: { fontFamily: fonts.semibold, fontSize: 13, lineHeight: 18 },
  caption: { fontFamily: fonts.regular, fontSize: 12.5, lineHeight: 17 },
  micro: { fontFamily: fonts.medium, fontSize: 11, lineHeight: 14 },

  // Figures — digits are equal-width in this typeface.
  figureHero: { fontFamily: fonts.semibold, fontSize: 42, lineHeight: 48, letterSpacing: -1.4 },
  figureEntry: { fontFamily: fonts.semibold, fontSize: 48, lineHeight: 54, letterSpacing: -1.6 },
  figureLarge: { fontFamily: fonts.semibold, fontSize: 24, lineHeight: 30, letterSpacing: -0.6 },
  figure: { fontFamily: fonts.semibold, fontSize: 15, lineHeight: 21 },
  figureSmall: { fontFamily: fonts.semibold, fontSize: 13.5, lineHeight: 18 },
} satisfies Record<string, TypeStyle>;

export type TypeVariant = keyof typeof type;

export const motion = {
  quick: 120,
  base: 200,
  gentle: 280,
  pressedScale: 0.97,
} as const;
