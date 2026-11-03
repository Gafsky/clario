import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { router } from 'expo-router';
import { can, useCurrentBusiness } from '@/business/BusinessProvider';
import { debtsCsv, productsCsv, recordsCsv, type DebtRow, type ProductRow, type RecordRow } from '@/features/exports/csv';
import { rangeFor } from '@/features/reports/reports';
import { entryKindLabel, type EntryKind } from '@/lib/entries';
import { toDay } from '@/lib/debts';
import { currencies } from '@/lib/money';
import { supabase } from '@/lib/supabase';
import { space } from '@/theme/tokens';
import { Button, Card, Notice, Row, Screen, ScreenHeader, Segmented, StateView, Text, Tile } from '@/ui';
import { HandCoins, LockSimple, Package, Receipt } from '@/ui/icons';

type Span = '30' | '90' | '365';
const SPANS: readonly { value: Span; label: string }[] = [
  { value: '30', label: '30 days' },
  { value: '90', label: '90 days' },
  { value: '365', label: '1 year' },
];

type Kind = 'records' | 'products' | 'debts';

export default function Exports() {
  const business = useCurrentBusiness();
  const [span, setSpan] = useState<Span>('30');
  const [busy, setBusy] = useState<Kind | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const minorUnits = currencies[business.currencyCode].minorUnits;
  const showCosts = can(business, 'products.view_cost');
  const owner = business.role === 'owner';

  async function exportFile(kind: Kind) {
    setBusy(kind);
    setError(null);
    try {
      const range = kind === 'records' ? rangeFor(Number(span)) : { from: null, to: null };
      const { data, error: failed } = await supabase.rpc('export_data', { p_business_id: business.id, p_kind: kind, p_from: range.from, p_to: range.to });
      if (failed) {
        if (/plus_required/.test(failed.message)) {
          setLocked(true);
          return;
        }
        throw failed;
      }
      const csv =
        kind === 'records'
          ? recordsCsv(data as RecordRow[], minorUnits, (k) => entryKindLabel(k as EntryKind), showCosts)
          : kind === 'products'
            ? productsCsv(data as ProductRow[], minorUnits, showCosts)
            : debtsCsv(data as DebtRow[], minorUnits);

      const file = new File(Paths.cache, `clario-${kind}-${toDay(new Date())}.csv`);
      file.create({ overwrite: true });
      file.write(csv);
      await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text', dialogTitle: 'Save or send your export' });
    } catch (e) {
      console.warn('[exports] failed', e);
      setError('Your export couldn’t be made. Check your internet connection and try again.');
    } finally {
      setBusy(null);
    }
  }

  if (locked) {
    return (
      <Screen header={<ScreenHeader title="Export" />}>
        <StateView
          icon={LockSimple}
          title="Exports are part of Clario Plus"
          body={owner ? 'Your records stay free in the app. Get Clario Plus to export them.' : 'Ask the business owner about Clario Plus.'}
          action={owner ? { label: 'See Clario Plus', onPress: () => router.push('/plus') } : undefined}
        />
      </Screen>
    );
  }

  return (
    <Screen header={<ScreenHeader title="Export" />}>
      <View style={styles.stack}>
        <Text variant="body" tone="muted">
          Make a spreadsheet file that opens in Excel or Google Sheets, then save it or send it to your accountant.
        </Text>

        {error && <Notice tone="error" title={error} />}

        <Card title="Sales and money">
          <View style={styles.block}>
            <Row leading={<Tile icon={Receipt} tone="brand" />} title="Everything you recorded" detail="Sales, stock bought, expenses and money in or out" />
            <Segmented options={SPANS} value={span} onChange={setSpan} accessibilityLabel="How far back" />
            <Button label="Export records" variant="secondary" loading={busy === 'records'} disabled={busy != null} onPress={() => exportFile('records')} />
          </View>
        </Card>

        <Card title="Products and stock">
          <View style={styles.block}>
            <Row leading={<Tile icon={Package} tone="brand" />} title="Your product list" detail="Prices and what’s in stock today" />
            <Button label="Export products" variant="secondary" loading={busy === 'products'} disabled={busy != null} onPress={() => exportFile('products')} />
          </View>
        </Card>

        {can(business, 'debts.view') && (
          <Card title="Debts">
            <View style={styles.block}>
              <Row leading={<Tile icon={HandCoins} tone="brand" />} title="Who owes you" detail="Every debt, what’s paid and what’s still owed" />
              <Button label="Export debts" variant="secondary" loading={busy === 'debts'} disabled={busy != null} onPress={() => exportFile('debts')} />
            </View>
          </Card>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space[4] },
  block: { gap: space[3], paddingBottom: space[3] },
});
