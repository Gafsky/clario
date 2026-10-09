import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space, type Palette } from '@/theme/tokens';
import {
  AmountField,
  Button,
  Card,
  Field,
  IconButton,
  Insight,
  LoadingRows,
  LogoMark,
  Money,
  Notice,
  Row,
  Screen,
  Segmented,
  StateView,
  Stepper,
  Text,
  Tile,
} from '@/ui';
import { ArrowLeft, Package, Plus, Tag, Warning, WifiSlash } from '@/ui/icons';

const swatches: (keyof Palette)[] = ['canvas', 'surface', 'sunken', 'ink', 'inkMuted', 'brand', 'brandSoft', 'hero', 'gain', 'loss', 'warn', 'rule'];

// Every component and state in one place, in the current light/dark scheme.
// Used to review the design system; not part of the product.
export default function DesignGallery() {
  const { colors, scheme } = useTheme();
  const [qty, setQty] = useState(3);
  const [amount, setAmount] = useState<number | null>(1_500_000);
  const [seg, setSeg] = useState<'a' | 'b' | 'c'>('a');

  const section = (title: string) => (
    <Text variant="heading" style={styles.section} accessibilityRole="header">
      {title}
    </Text>
  );

  return (
    <Screen
      header={
        <View style={styles.header}>
          <IconButton icon={ArrowLeft} label="Back" onPress={() => router.back()} />
        </View>
      }
    >
      <View style={styles.titleRow}>
        <LogoMark size={36} variant="brand" />
        <View style={styles.flex}>
          <Text variant="title" accessibilityRole="header">
            Design system
          </Text>
          <Text variant="caption" tone="muted">
            Emerald, {scheme} theme. Switch your phone to {scheme === 'light' ? 'dark' : 'light'} mode to see the other.
          </Text>
        </View>
      </View>

      {section('Colour')}
      <View style={styles.swatches}>
        {swatches.map((name) => (
          <View key={name} style={styles.swatch}>
            <View style={[styles.chip, { backgroundColor: colors[name], borderColor: colors.rule }]} />
            <Text variant="micro" tone="muted">
              {name}
            </Text>
          </View>
        ))}
      </View>

      {section('Type')}
      <View style={styles.stack}>
        <Text variant="display">Display</Text>
        <Text variant="title">Title — screen names</Text>
        <Text variant="heading">Heading — card titles</Text>
        <Text variant="body">Body — everything you read. Long product names wrap neatly instead of being cut off.</Text>
        <Text variant="label">Label — buttons and fields</Text>
        <Text variant="caption" tone="muted">
          Caption — supporting detail
        </Text>
      </View>

      {section('Money')}
      <View style={styles.stack}>
        <Money minor={1_240_000} currency="NGN" variant="figureHero" />
        <Money minor={-10_000} currency="NGN" variant="figureLarge" tone="signed" />
        <Money minor={20_000} currency="NGN" sign="always" tone="signed" />
        <View style={styles.columns}>
          {[1_240_000, 48_200_000, 950].map((m) => (
            <Money key={m} minor={m} currency="NGN" align="right" />
          ))}
        </View>
      </View>

      {section('Controls')}
      <View style={styles.stack}>
        <Segmented
          options={[
            { value: 'a', label: 'Today' },
            { value: 'b', label: 'Week' },
            { value: 'c', label: 'Month' },
          ]}
          value={seg}
          onChange={setSeg}
          accessibilityLabel="Example"
        />
        <Button label="Record sale" icon={Plus} size="large" />
        <View style={styles.inline}>
          <Button label="Secondary" variant="secondary" />
          <Button label="Quiet" variant="quiet" />
          <Button label="Delete" variant="danger" />
        </View>
        <View style={styles.inline}>
          <Button label="Saving" loading />
          <Button label="Disabled" disabled />
        </View>
        <Stepper label="Quantity" value={qty} onChange={setQty} unit="pieces" />
      </View>

      {section('Inputs')}
      <View style={styles.stack}>
        <Field label="Product name" placeholder="e.g. Plain shirt" />
        <Field label="SKU" value="SHIRT-01" error="That code is already used by another product" />
        <AmountField label="Amount received" currency="NGN" valueMinor={amount} onChangeMinor={setAmount} helper="Numbers only — commas are added for you" />
      </View>

      {section('Cards and rows')}
      <View style={styles.stack}>
        <Card title="Needs attention" count={1} action={{ label: 'See all', onPress: () => {} }}>
          <Row leading={<Tile icon={Warning} tone="warn" />} title="Ankara fabric is running low" detail="3 left" />
          <Row
            divider
            leading={<Tile icon={Tag} />}
            title="A very long product name that has to wrap onto a second line on small phones"
            detail="Shows how rows cope with long text"
            trailing={<Money minor={99_999_999} currency="NGN" />}
            trailingDetail="12 left"
            onPress={() => {}}
          />
        </Card>
        <Insight>Shirts brought in most of this week’s profit. Restocking before Saturday keeps that going.</Insight>
      </View>

      {section('Messages')}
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
      </View>

      {section('Empty, loading and error states')}
      <View style={styles.stack}>
        <Card>
          <StateView icon={Package} title="No products yet" body="Add what you sell and Clario will track stock and profit for you." action={{ label: 'Add a product', onPress: () => {} }} />
        </Card>
        <Card>
          <LoadingRows />
        </Card>
        <Card>
          <StateView icon={WifiSlash} tone="error" title="You’re offline" body="Today’s figures will appear when you reconnect." action={{ label: 'Try again', onPress: () => {} }} />
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', paddingTop: space[2], paddingBottom: space[2] },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  flex: { flex: 1 },
  section: { marginTop: space[8], marginBottom: space[3] },
  stack: { gap: space[3] },
  inline: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
  columns: { alignItems: 'flex-end', gap: space[1] },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: space[3] },
  swatch: { width: 72, gap: space[1] },
  chip: { height: 40, borderRadius: radius.sm, borderWidth: 1 },
});
