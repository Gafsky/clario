// Clario design tokens. Every colour, size and duration in the app comes from
// here — screens never invent their own values.
//
// Concept: "the calm ledger". Warm paper, deep green-black ink, hairline rules
// instead of boxes, numbers as the hero, and one marigold accent that only
// ever marks something Clario itself is telling you.

export type ColorScheme = 'light' | 'dark';

export type Palette = {
  canvas: string; // screen background
  surface: string; // sheets, inputs, raised areas
  sunken: string; // pressed rows, input wells
  ink: string; // primary text and primary action fill
  inkMuted: string; // secondary text (AA on every background)
  inkFaint: string; // disabled text and decoration only — NOT readable text
  onInk: string; // text on an ink-filled surface
  rule: string; // hairlines
  ruleStrong: string; // input borders, focused dividers
  accent: string; // Clario's voice marker; graphics only in light mode
  gain: string;
  gainTint: string;
  loss: string;
  lossTint: string;
  warn: string;
  warnTint: string;
  scrim: string;
};

// Contrast checked against WCAG 2.2: ink/inkMuted/gain/loss/warn ≥ 4.5:1 on
// canvas, surface and their tints in both schemes.
export const palettes: Record<ColorScheme, Palette> = {
  light: {
    canvas: '#F4F1E9',
    surface: '#FBF9F4',
    sunken: '#EBE6DA',
    ink: '#17201C',
    inkMuted: '#56605A',
    inkFaint: '#7D857F',
    onInk: '#F4F1E9',
    rule: '#DCD5C6',
    ruleStrong: '#BDB4A2',
    accent: '#B97A10',
    gain: '#24704A',
    gainTint: '#E2EDE3',
    loss: '#AE3626',
    lossTint: '#F5E2DC',
    warn: '#8A5F00',
    warnTint: '#F3E8CC',
    scrim: 'rgba(23, 32, 28, 0.32)',
  },
  dark: {
    canvas: '#101512',
    surface: '#171D19',
    sunken: '#0B0F0D',
    ink: '#ECE7DC',
    inkMuted: '#A2AAA3',
    inkFaint: '#7A827C',
    onInk: '#101512',
    rule: '#28302B',
    ruleStrong: '#3C4640',
    accent: '#E0A63C',
    gain: '#6DBF8D',
    gainTint: '#17291E',
    loss: '#EE8574',
    lossTint: '#331C17',
    warn: '#DDB054',
    warnTint: '#2E2614',
    scrim: 'rgba(0, 0, 0, 0.5)',
  },
};

// 4-point grid.
export const space = {
  0: 0,
  0.5: 2,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

export const layout = {
  gutter: 20, // screen side padding
  minTouch: 48, // minimum tap target
  maxContentWidth: 560, // keeps lines readable on tablets
  hairline: 1,
} as const;

export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
  pill: 999,
} as const;

// Two families, two jobs:
//  * IBM Plex Sans — the interface: labels, buttons, data, numbers
//    (has ₦ and ₵, and its digits are tabular by default so columns align).
//  * Newsreader — Clario's voice: the sentences Clario says to you.
export const fonts = {
  sans: 'IBMPlexSans_400Regular',
  sansMedium: 'IBMPlexSans_500Medium',
  sansSemiBold: 'IBMPlexSans_600SemiBold',
  voice: 'Newsreader_400Regular',
  voiceMedium: 'Newsreader_500Medium',
  voiceItalic: 'Newsreader_400Regular_Italic',
} as const;

type TypeStyle = {
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  letterSpacing?: number;
  textTransform?: 'uppercase';
};

export const type = {
  // Clario's voice
  voiceLarge: { fontFamily: fonts.voice, fontSize: 30, lineHeight: 36, letterSpacing: -0.4 },
  voice: { fontFamily: fonts.voice, fontSize: 22, lineHeight: 28, letterSpacing: -0.2 },
  voiceSmall: { fontFamily: fonts.voice, fontSize: 18, lineHeight: 24 },

  // Interface
  title: { fontFamily: fonts.sansSemiBold, fontSize: 20, lineHeight: 26, letterSpacing: -0.2 },
  heading: { fontFamily: fonts.sansSemiBold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.sans, fontSize: 16, lineHeight: 22 },
  bodyStrong: { fontFamily: fonts.sansMedium, fontSize: 16, lineHeight: 22 },
  label: { fontFamily: fonts.sansMedium, fontSize: 14, lineHeight: 18 },
  caption: { fontFamily: fonts.sans, fontSize: 13, lineHeight: 18 },
  overline: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },

  // Figures (money and counts)
  figureHero: { fontFamily: fonts.sansMedium, fontSize: 40, lineHeight: 46, letterSpacing: -1 },
  figureLarge: { fontFamily: fonts.sansMedium, fontSize: 26, lineHeight: 32, letterSpacing: -0.4 },
  figure: { fontFamily: fonts.sansMedium, fontSize: 16, lineHeight: 22 },
  figureSmall: { fontFamily: fonts.sans, fontSize: 14, lineHeight: 18 },
} satisfies Record<string, TypeStyle>;

export type TypeVariant = keyof typeof type;

export const motion = {
  quick: 120, // press feedback
  base: 200, // most transitions
  gentle: 280, // sheets, larger moves
  pressedScale: 0.98,
} as const;
