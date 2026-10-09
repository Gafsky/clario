import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { ArrowLeft, Package, Plus, WifiSlash } from '@/ui/icons';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space, type Palette } from '@/theme/tokens';
import {
  AmountField,
  Button,
  Field,
  Insight,
  LoadingRows,
  Money,
  Notice,
  Row,
  Rule,
  Screen,
  SectionHeader,
  StateView,
  Stepper,
  Text,
} from '@/ui';

const swatches: (keyof Palette)[] = ['canvas', 'surface', 'sunken', 'ink', 'inkMuted', 'rule', 'accent', 'gain', 'loss', 'warn'];

// Every component and state in one place, in the current light/dark scheme.
// Used to review the design system; not part of the product.
export default function DesignGallery() {
  const { colors, scheme } = useTheme();
  const [qty, setQty] = useState(3);
  const [amount, setAmount] = useState<number | null>(1_500_000);

  return (
    <Screen
      header={
        <View style={styles.header}>
          <Button label="Back" icon={ArrowLeft} variant="quiet" onPress={() => router.back()} />
        </View>
      }
    >
      <Text variant="title" accessibilityRole="header">
        Clario design system
      </Text>
      <Text variant="caption" tone="muted">
        Showing the {scheme} theme. Switch your phone to {scheme === 'light' ? 'dark' : 'light'} mode to see the other.
      </Text>

      <SectionHeader title="Colour" />
      <View style={styles.swatches}>
        {swatches.map((name) => (
          <View key={name} style={styles.swatch}>
            <View style={[styles.chip, { backgroundColor: colors[name], borderColor: colors.rule }]} />
            <Text variant="caption" tone="muted">
              {name}
            </Text>
          </View>
        ))}
      </View>

      <SectionHeader title="Type" />
      <View style={styles.stack}>
        <Text variant="voiceLarge">Clario’s voice, large</Text>
        <Text variant="voice">Clario’s voice, for answers</Text>
        <Text variant="voiceSmall">Clario’s voice, small — insights and outcomes</Text>
        <Text variant="title">Title — screen names</Text>
        <Text variant="heading">Heading — groups</Text>
        <Text variant="body">Body — everything you read. Long product names wrap neatly instead of being cut off.</Text>
        <Text variant="label">Label — buttons and fields</Text>
        <Text variant="caption" tone="muted">
          Caption — supporting detail
        </Text>
        <Text variant="overline" tone="muted">
          Overline — section titles
        </Text>
      </View>

      <SectionHeader title="Money" />
      <View style={styles.stack}>
        <Money minor={1_240_000} currency="NGN" variant="figureHero" />
        <Money minor={-10_000} currency="NGN" variant="figureLarge" tone="signed" />
        <Money minor={20_000} currency="NGN" sign="always" tone="signed" />
        <View style={styles.columns}>
          {[1_240_000, 48_200_000, 950].map((m) => (
            <Money key={m} minor={m} currency="NGN" align="right" />
          ))}
        </View>
        <Text variant="caption" tone="muted">
          Digits share one width, so columns of figures line up. Green and red only ever mean profit and loss, and always come with a sign.
        </Text>
      </View>

      <SectionHeader title="Buttons" />
      <View style={styles.stack}>
        <Button label="Record" icon={Plus} size="large" />
        <View style={styles.inline}>
          <Button label="Secondary" variant="secondary" />
          <Button label="Quiet" variant="quiet" />
          <Button label="Delete" variant="danger" />
        </View>
        <View style={styles.inline}>
          <Button label="Saving" loading />
          <Button label="Disabled" disabled />
        </View>
      </View>

      <SectionHeader title="Inputs" />
      <View style={styles.stack}>
        <Field label="Product name" placeholder="e.g. Plain shirt" />
        <Field label="SKU" value="SHIRT-01" error="That code is already used by another product" />
        <AmountField label="Amount received" currency="NGN" valueMinor={amount} onChangeMinor={setAmount} helper="Numbers only — commas are added for you" />
        <Stepper label="How many" value={qty} onChange={setQty} unit="pieces" />
      </View>

      <SectionHeader title="Ledger rows" />
      <Rule />
      <Row title="Sales" trailing={<Money minor={4_820_000} currency="NGN" />} />
      <Row
        title="A very long product name that has to wrap onto a second line on small phones"
        detail="Shows how rows cope with long text"
        trailing={<Money minor={99_999_999} currency="NGN" />}
        trailingDetail="12 left"
        onPress={() => {}}
        divider={false}
      />

      <SectionHeader title="Messages" />
      <View style={styles.stack}>
        <Notice tone="info" title="Sales sync when you’re back online" />
        <Notice tone="success" title="Sale recorded">
          Stock for Plain shirt is now 9.
        </Notice>
        <Notice tone="warning" title="Only 3 left">
          Ankara fabric usually sells 2 a day.
        </Notice>
        <Notice tone="error" title="Couldn’t save the sale" action={<Button label="Try again" variant="secondary" />}>
          Check your connection. Nothing was lost — it’s kept on this phone.
        </Notice>
        <Insight>Shirts brought in most of this week’s profit. Restocking before Saturday keeps that going.</Insight>
      </View>

      <SectionHeader title="Empty, loading and error states" />
      <View style={[styles.frame, { borderColor: colors.rule }]}>
        <StateView icon={Package} title="No products yet" body="Add what you sell and Clario will track stock and profit for you." action={{ label: 'Add a product', onPress: () => {} }} />
      </View>
      <View style={[styles.frame, { borderColor: colors.rule }]}>
        <LoadingRows />
      </View>
      <View style={[styles.frame, { borderColor: colors.rule }]}>
        <StateView icon={WifiSlash} tone="error" title="You’re offline" body="Today’s figures will appear when you reconnect." action={{ label: 'Try again', onPress: () => {} }} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', paddingTop: space[2], marginLeft: -space[3] },
  stack: { gap: space[4] },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
  columns: { alignItems: 'flex-end', gap: space[1] },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
  swatch: { width: 72, gap: space[1] },
  chip: { height: 40, borderRadius: radius.sm, borderWidth: 1 },
  frame: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: space[4], marginBottom: space[3] },
});
