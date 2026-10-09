import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { Tag, X } from '@/ui/icons';
import { formatMoney } from '@/lib/money';
import { PreviewLabel } from '@/preview/PreviewLabel';
import { sample } from '@/preview/sample';
import { space } from '@/theme/tokens';
import { AmountField, Button, Field, Icon, Notice, Row, Rule, Screen, Stepper, Text } from '@/ui';

export default function RecordSale() {
  const { product, currency } = sample;
  const [quantity, setQuantity] = useState(1);
  const [amount, setAmount] = useState<number | null>(product.price);
  const [amountEdited, setAmountEdited] = useState(false);
  const [customer, setCustomer] = useState('');
  const [attempted, setAttempted] = useState(false);

  const usual = product.price * quantity;
  const profit = amount == null ? null : amount - product.cost * quantity;

  const changeQuantity = (next: number) => {
    setQuantity(next);
    // Until the person types their own amount, follow the usual price.
    if (!amountEdited) setAmount(product.price * next);
  };

  return (
    <Screen
      header={
        <View style={styles.header}>
          <Text variant="title" accessibilityRole="header">
            Record a sale
          </Text>
          <Button label="Close" icon={X} variant="quiet" onPress={() => router.back()} />
        </View>
      }
      footer={
        <Button
          label={amount == null ? 'Record sale' : `Record sale · ${formatMoney(amount, currency)}`}
          size="large"
          fill
          disabled={amount == null || amount === 0}
          onPress={() => setAttempted(true)}
        />
      }
    >
      <PreviewLabel />

      <Rule />
      <Row
        leading={<Icon as={Tag} color="inkMuted" />}
        title={product.name}
        detail={`${product.stock} in stock · usually ${formatMoney(product.price, currency)} each`}
        onPress={() => {}}
        accessibilityLabel={`Product: ${product.name}. Tap to change.`}
      />

      <View style={styles.form}>
        <Stepper label="How many" value={quantity} onChange={changeQuantity} max={999} unit={product.unit} />

        <AmountField
          label="Amount received"
          currency={currency}
          valueMinor={amount}
          onChangeMinor={(minor) => {
            setAmountEdited(true);
            setAmount(minor);
          }}
          helper={`Usual price for ${quantity}: ${formatMoney(usual, currency)}`}
          error={amount === 0 ? 'Enter what the customer paid' : null}
        />

        {profit != null && amount !== 0 && (
          <View style={styles.outcome} accessibilityLiveRegion="polite">
            <Text variant="voiceSmall" tone={profit > 0 ? 'gain' : profit < 0 ? 'loss' : 'ink'}>
              {profit > 0
                ? `You’ll make ${formatMoney(profit, currency)} on this sale.`
                : profit < 0
                  ? `This sale loses ${formatMoney(-profit, currency)}.`
                  : 'This sale breaks even.'}
            </Text>
            {amount != null && amount < usual && (
              <Text variant="caption" tone="muted">
                {formatMoney(usual - amount, currency)} below your usual price.
              </Text>
            )}
          </View>
        )}

        <Field
          label="Customer (optional)"
          value={customer}
          onChangeText={setCustomer}
          placeholder="e.g. Mama Tunde"
          autoCapitalize="words"
          returnKeyType="done"
        />

        {attempted && (
          <Notice tone="info" title="Preview only — nothing was saved">
            Recording sales is built in Stage 6, once the app is connected to the database.
          </Notice>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: space[3],
    paddingBottom: space[2],
  },
  form: { gap: space[6], marginTop: space[6] },
  outcome: { gap: space[1] },
});
