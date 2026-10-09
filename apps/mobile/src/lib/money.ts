// Money is always an integer number of minor units (kobo, cents) plus a
// currency code — the same representation the database uses. Never do
// arithmetic on formatted strings or floating-point major units.
//
// Formatting is done here rather than with Intl because number formatting in
// the phone's JS engine differs between iOS and Android, and Clario must show
// money identically everywhere.

export type CurrencyCode = 'NGN' | 'USD' | 'GBP' | 'EUR' | 'GHS' | 'KES' | 'ZAR' | 'CAD';

export type Currency = {
  code: CurrencyCode;
  name: string;
  symbol: string;
  minorUnits: number;
  // Prices are normally whole units (no kobo/cents in daily trade), so the
  // keypad offers "00" instead of ".".
  wholeUnitPrices: boolean;
};

// Mirrors public.currencies in the database.
export const currencies: Record<CurrencyCode, Currency> = {
  NGN: { code: 'NGN', name: 'Nigerian naira', symbol: '₦', minorUnits: 2, wholeUnitPrices: true },
  USD: { code: 'USD', name: 'US dollar', symbol: '$', minorUnits: 2, wholeUnitPrices: false },
  GBP: { code: 'GBP', name: 'British pound', symbol: '£', minorUnits: 2, wholeUnitPrices: false },
  EUR: { code: 'EUR', name: 'Euro', symbol: '€', minorUnits: 2, wholeUnitPrices: false },
  GHS: { code: 'GHS', name: 'Ghanaian cedi', symbol: 'GH₵', minorUnits: 2, wholeUnitPrices: false },
  KES: { code: 'KES', name: 'Kenyan shilling', symbol: 'KSh', minorUnits: 2, wholeUnitPrices: true },
  ZAR: { code: 'ZAR', name: 'South African rand', symbol: 'R', minorUnits: 2, wholeUnitPrices: false },
  CAD: { code: 'CAD', name: 'Canadian dollar', symbol: 'CA$', minorUnits: 2, wholeUnitPrices: false },
};

export const MINUS = '−'; // a real minus sign, same width as +

export type FormatOptions = {
  // 'auto': minus only when negative; 'always': + or −; 'never': absolute value
  sign?: 'auto' | 'always' | 'never';
  // 'auto': hide .00 on whole amounts; 'always': always show minor digits
  fraction?: 'auto' | 'always';
  // Show the symbol (₦) — off when a column header already states the currency
  symbol?: boolean;
};

function groupThousands(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function formatMoney(minor: number, code: CurrencyCode, options: FormatOptions = {}): string {
  const { sign = 'auto', fraction = 'auto', symbol = true } = options;
  if (!Number.isSafeInteger(minor)) {
    throw new RangeError(`formatMoney expects an integer number of minor units, got ${minor}`);
  }
  const currency = currencies[code];
  if (!currency) throw new RangeError(`Unknown currency ${code}`);

  const negative = minor < 0;
  const abs = Math.abs(minor);
  const factor = 10 ** currency.minorUnits;
  const whole = Math.floor(abs / factor);
  const rest = abs % factor;

  let text = groupThousands(String(whole));
  if (currency.minorUnits > 0 && (fraction === 'always' || rest !== 0)) {
    text += '.' + String(rest).padStart(currency.minorUnits, '0');
  }
  if (symbol) text = currency.symbol + text;

  if (sign === 'never' || minor === 0) return text;
  if (negative) return MINUS + text;
  return sign === 'always' ? '+' + text : text;
}

// Parses what a person typed ("12,400", "12400.5", "₦ 1,000") into minor
// units. Returns null for anything that isn't a clean, non-negative amount.
export function parseMoneyInput(input: string, code: CurrencyCode): number | null {
  const currency = currencies[code];
  const cleaned = input.replace(/[\s,]/g, '').replace(currency.symbol, '');
  if (cleaned === '') return null;

  const pattern = currency.minorUnits > 0 ? new RegExp(`^(\\d+)(?:\\.(\\d{0,${currency.minorUnits}}))?$`) : /^(\d+)$/;
  const match = pattern.exec(cleaned);
  if (!match) return null;

  const whole = match[1].replace(/^0+(?=\d)/, '');
  const frac = (match[2] ?? '').padEnd(currency.minorUnits, '0');
  const minor = Number(whole + frac);
  return Number.isSafeInteger(minor) && minor <= 1_000_000_000_000_000 ? minor : null;
}

// Keeps a text field readable while the person types: groups thousands but
// leaves a trailing "." or partial decimals alone. Returns null if the new
// text should be rejected (keystroke ignored).
export function formatMoneyInputAsTyped(input: string, code: CurrencyCode): string | null {
  const currency = currencies[code];
  const raw = input.replace(/,/g, '');
  if (raw === '') return '';
  const pattern = currency.minorUnits > 0 ? new RegExp(`^\\d*(\\.\\d{0,${currency.minorUnits}})?$`) : /^\d*$/;
  if (!pattern.test(raw)) return null;
  const [whole, frac] = raw.split('.');
  const normalizedWhole = whole === '' ? '0' : whole.replace(/^0+(?=\d)/, '');
  if (normalizedWhole.length > 15) return null;
  return groupThousands(normalizedWhole) + (frac !== undefined ? '.' + frac : '');
}

export type AmountKey = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '00' | '.' | 'back' | 'clear';

// Applies one keypad press to the amount being typed (plain digits and an
// optional ".", no commas). Keys that would make it invalid are ignored.
export function applyAmountKey(raw: string, key: AmountKey, code: CurrencyCode): string {
  if (key === 'clear') return '';
  if (key === 'back') return raw.slice(0, -1);
  const formatted = formatMoneyInputAsTyped(raw + key, code);
  if (formatted === null) return raw;
  const next = formatted.replace(/,/g, '');
  return next === '0' ? '' : next; // no leading zeros: typing 0 or 00 first does nothing
}
