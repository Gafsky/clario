import { useEffect, useState } from 'react';
import { currencies, formatMoney, formatMoneyInputAsTyped, parseMoneyInput, type CurrencyCode } from '@/lib/money';
import { Field, type FieldProps } from './Field';
import { Text } from './Text';

type Props = Omit<FieldProps, 'value' | 'onChangeText' | 'prefix' | 'keyboardType'> & {
  currency: CurrencyCode;
  valueMinor: number | null;
  onChangeMinor: (minor: number | null) => void;
};

// Money entry: numeric keypad, thousands grouped as you type, emits minor
// units (never a float) to the caller.
export function AmountField({ currency, valueMinor, onChangeMinor, large = true, ...field }: Props) {
  const [text, setText] = useState(() =>
    valueMinor == null ? '' : formatMoney(valueMinor, currency, { symbol: false }),
  );

  // Follow outside changes (e.g. the quantity changed the suggested amount)
  // without clobbering what the person is typing.
  useEffect(() => {
    if (parseMoneyInput(text, currency) !== valueMinor) {
      setText(valueMinor == null ? '' : formatMoney(valueMinor, currency, { symbol: false }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valueMinor, currency]);

  return (
    <Field
      {...field}
      large={large}
      value={text}
      keyboardType="decimal-pad"
      inputMode="decimal"
      prefix={
        <Text variant={large ? 'figureLarge' : 'body'} tone="muted">
          {currencies[currency].symbol}
        </Text>
      }
      onChangeText={(next) => {
        const formatted = formatMoneyInputAsTyped(next, currency);
        if (formatted === null) return; // ignore the keystroke
        setText(formatted);
        onChangeMinor(parseMoneyInput(formatted, currency));
      }}
    />
  );
}
