import { useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useAuth } from '@/auth/AuthProvider';
import { can, useCurrentBusiness } from '@/business/BusinessProvider';
import { newId } from '@/features/products/api';
import { debtForSale, type Debt } from '@/features/debts/api';
import { correctEntry, getEntry, SalesError, type EntryDetail } from '@/features/sales/api';
import { formatWhen } from '@/lib/dates';
import { entryKindLabel, expenseLabel } from '@/lib/entries';
import { formatMoney } from '@/lib/money';
import { formatQuantity } from '@/lib/stock';
import { useLoader } from '@/lib/useLoader';
import { space } from '@/theme/tokens';
import { Button, Card, Field, Money, Notice, Row, Screen, ScreenHeader, StateView, Text } from '@/ui';
import { ArrowCounterClockwise, Receipt, WifiSlash } from '@/ui/icons';

const savedTitle: Partial<Record<string, string>> = {
  sale: 'Sale recorded',
  expense: 'Expense recorded',
  owner_withdrawal: 'Money taken out recorded',
  financing_in: 'Money received recorded',
};

function savedBody(kind: string, showCosts: boolean) {
  switch (kind) {
    case 'sale':
      return `Stock has been updated${showCosts ? ' and profit worked out' : ''}.`;
    case 'expense':
      return 'It now counts against your profit for that day.';
    case 'owner_withdrawal':
      return 'Kept separate from expenses, so your profit is unchanged.';
    case 'financing_in':
      return 'Kept separate from sales, so it doesn’t count as profit.';
    default:
      return '';
  }
}

const anotherHref: Partial<Record<string, Href>> = {
  sale: '/record',
  expense: { pathname: '/record', params: { kind: 'expense' } },
  owner_withdrawal: { pathname: '/record', params: { kind: 'withdrawal' } },
  financing_in: { pathname: '/record', params: { kind: 'loan' } },
};

const recordPermission: Record<string, string> = {
  sale: 'sales.record',
  stock_purchase: 'purchases.record',
  stock_adjustment: 'stock.adjust',
  expense: 'expenses.record',
  owner_withdrawal: 'withdrawals.record',
  financing_in: 'financing.record',
  debt_payment: 'debts.record',
};

export default function EntryScreen() {
  const { id, saved } = useLocalSearchParams<{ id: string; saved?: string }>();
  const business = useCurrentBusiness();
  const { status, data, error, reload, refreshing, refresh } = useLoader(async () => {
    const entry = await getEntry(id);
    // A sale on credit has a debt for the unpaid part.
    const debt = entry && entry.kind === 'sale' && !entry.reversesEntryId && can(business, 'debts.view') ? await debtForSale(id) : null;
    return entry ? { entry, debt } : null;
  }, [id]);
  const fromSale = saved === '1';
  const header = <ScreenHeader kind={fromSale ? 'close' : 'back'} onLeave={fromSale ? () => router.dismissAll() : undefined} />;

  if (status === 'loading') return <Screen header={header}><ActivityIndicator style={styles.loading} /></Screen>;
  if (status === 'error') return <Screen header={header}><StateView icon={WifiSlash} tone="error" title="Couldn’t load this entry" body={error ?? undefined} action={{ label: 'Try again', onPress: reload }} /></Screen>;
  if (!data) return <Screen header={header}><StateView icon={Receipt} title="Not found" body="It may belong to someone else’s sales, which your role can’t see." /></Screen>;
  return <EntryView entry={data.entry} debt={data.debt} header={header} fromSale={fromSale} reload={reload} refreshing={refreshing} refresh={refresh} />;
}

function EntryView({ entry, debt, header, fromSale, reload, refreshing, refresh }: { entry: EntryDetail; debt: Debt | null; header: React.ReactNode; fromSale: boolean; reload: () => void; refreshing: boolean; refresh: () => void }) {
  const business = useCurrentBusiness();
  const { session } = useAuth();
  const currency = business.currencyCode;
  const isSale = entry.kind === 'sale';
  const isCorrection = !!entry.reversesEntryId;
  const showCosts = can(business, 'finance.view_profit') && entry.lines.some((l) => l.costTotal != null);
  const costTotal = entry.lines.reduce((s, l) => s + (l.costTotal ?? 0), 0);
  const profit = isSale ? entry.lines.filter((l) => l.costTotal != null).reduce((s, l) => s + l.lineTotal - (l.costTotal ?? 0), 0) : null;
  const unknownCosts = entry.lines.filter((l) => l.costTotal == null).length;
  const canCorrect =
    !isCorrection && !entry.correction && can(business, 'entries.reverse') && can(business, recordPermission[entry.kind] ?? '__none__');

  const [correcting, setCorrecting] = useState(false);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reversalId = useRef(newId()).current;

  const correct = async () => {
    if (!reason.trim()) {
      setError('Say briefly why, for example “Wrong price” or “Recorded twice”.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await correctEntry(reversalId, entry.id, reason.trim());
      setCorrecting(false);
      reload();
    } catch (e) {
      setError(e instanceof SalesError ? e.message : 'Couldn’t correct it. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const by = (name: string | null, userId?: string) => (userId && userId === session?.user.id ? 'you' : (name ?? 'a team member'));

  return (
    <Screen
      header={header}
      refreshing={refreshing}
      onRefresh={refresh}
      footer={
        fromSale ? (
          <View style={styles.footerRow}>
            <View style={styles.flex}>
              <Button label="Done" variant="secondary" size="large" fill onPress={() => router.dismissAll()} />
            </View>
            <View style={styles.flex}>
              <Button label={entry.kind === 'sale' ? 'New sale' : 'Record another'} size="large" fill onPress={() => router.replace(anotherHref[entry.kind] ?? '/new')} />
            </View>
          </View>
        ) : undefined
      }
    >
      <View style={styles.stack}>
        {fromSale && <Notice tone="success" title={savedTitle[entry.kind] ?? 'Saved'}>{savedBody(entry.kind, showCosts)}</Notice>}
        {debt && (
          <Card title="On credit">
            <Row
              title={debt.status === 'settled' ? `${debt.debtorName} has paid it all` : `${debt.debtorName} owes ${formatMoney(debt.balance, currency)}`}
              detail={debt.status === 'open' ? `Paid ${formatMoney(entry.amount - debt.amount + debt.paid, currency)} so far` : undefined}
              onPress={() => router.push({ pathname: '/debt/[id]', params: { id: debt.id } })}
            />
          </Card>
        )}
        {entry.correction && (
          <Notice tone="warning" title="This was corrected">
            {`Cancelled out by ${by(entry.correction.recordedByName, entry.correction.recordedBy)} (${formatWhen(new Date(entry.correction.recordedAt))})${entry.correction.reason ? `: “${entry.correction.reason}”` : ''}. It no longer counts in your figures.`}
          </Notice>
        )}
        {isCorrection && (
          <Notice tone="info" title="This is a correction">
            {`It cancels an earlier ${entryKindLabel(entry.kind).toLowerCase()}${entry.note ? `: “${entry.note}”` : ''}.`}
          </Notice>
        )}

        <View style={styles.hero}>
          <Text variant="label" tone="muted">
            {entryKindLabel(entry.kind)} · {formatWhen(new Date(entry.occurredAt))}
          </Text>
          <Money minor={Math.abs(entry.amount)} currency={currency} variant="figureHero" />
          {profit != null && showCosts && !isCorrection && (
            <Text variant="labelStrong" tone={entry.correction ? 'muted' : profit >= 0 ? 'gain' : 'loss'}>
              {profit >= 0 ? `${formatMoney(profit, currency)} profit` : `${formatMoney(-profit, currency)} loss`}
              {unknownCosts > 0 ? ' (some costs unknown)' : ''}
              {entry.correction ? ' · cancelled' : ''}
            </Text>
          )}
        </View>

        {entry.lines.length > 0 && (
          <Card title="Items">
            {entry.lines.map((l, i) => (
              <Row
                key={l.id}
                divider={i > 0}
                title={`${formatQuantity(Math.abs(l.quantity))} × ${l.productName}`}
                detail={showCosts && l.costTotal != null ? `Cost ${formatMoney(Math.abs(l.costTotal), currency)}` : undefined}
                trailing={l.lineTotal !== 0 ? <Money minor={Math.abs(l.lineTotal)} currency={currency} /> : undefined}
                onPress={() => router.push({ pathname: '/product/[id]', params: { id: l.productId } })}
              />
            ))}
            {showCosts && isSale && (
              <Row divider title="Goods cost" trailing={<Money minor={Math.abs(costTotal)} currency={currency} tone="muted" />} />
            )}
          </Card>
        )}

        <Card title="Details">
          {entry.expenseCategory && <Row title="For" trailing={<Text variant="bodyStrong">{expenseLabel(entry.expenseCategory)}</Text>} />}
          {entry.counterparty && (
            <Row
              divider={!!entry.expenseCategory}
              title={isSale ? 'Customer' : entry.kind === 'expense' ? 'Paid to' : entry.kind === 'financing_in' ? 'From' : entry.kind === 'stock_purchase' ? 'Supplier' : 'Name'}
              trailing={<Text variant="bodyStrong">{entry.counterparty}</Text>}
            />
          )}
          {entry.note && !isCorrection && <Row divider title="Note" detail={entry.note} />}
          <Row
            divider={!!(entry.expenseCategory || entry.counterparty || (entry.note && !isCorrection))}
            title="Recorded by"
            trailing={<Text variant="bodyStrong">{by(entry.recordedByName, entry.recordedBy)}</Text>}
            trailingDetail={formatWhen(new Date(entry.recordedAt))}
          />
        </Card>

        {canCorrect && !correcting && (
          <View style={styles.correctButton}>
            <Button label={`Correct this ${entryKindLabel(entry.kind).toLowerCase()}`} icon={ArrowCounterClockwise} variant="danger" onPress={() => setCorrecting(true)} />
          </View>
        )}
        {correcting && (
          <Card title="Correct this entry">
            <View style={styles.correctForm}>
              <Text variant="body" tone="muted">
                Clario adds a correction that cancels it out: money and stock go back to how they were. Both stay in the history, so nothing disappears.
              </Text>
              <Field label="Why?" placeholder="e.g. Wrong price, recorded twice" value={reason} onChangeText={setReason} maxLength={300} autoFocus />
              {error && <Notice tone="error" title={error} />}
              <View style={styles.footerRow}>
                <Button label="Correct it" variant="danger" loading={saving} onPress={correct} />
                <Button label="Cancel" variant="quiet" onPress={() => { setCorrecting(false); setError(null); }} />
              </View>
            </View>
          </Card>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: space[10] },
  stack: { gap: space[4] },
  hero: { gap: space[1], alignItems: 'flex-start' },
  flex: { flex: 1 },
  footerRow: { flexDirection: 'row', gap: space[3], alignItems: 'center' },
  correctButton: { alignItems: 'flex-start' },
  correctForm: { gap: space[3], paddingVertical: space[3] },
});
