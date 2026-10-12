import { useState } from 'react';
import { ActivityIndicator, Share, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { can, useCurrentBusiness } from '@/business/BusinessProvider';
import { DebtError, getDebt, writeOffDebt, type Debt, type DebtPayment } from '@/features/debts/api';
import { DebtStatusBadge } from '@/features/debts/DebtStatusBadge';
import { formatWhen } from '@/lib/dates';
import { dueText, formatDay, reminderMessage, toDay } from '@/lib/debts';
import { formatMoney } from '@/lib/money';
import { useLoader } from '@/lib/useLoader';
import { space } from '@/theme/tokens';
import { Button, Card, Field, IconButton, Money, Notice, Row, Screen, ScreenHeader, StateView, Text } from '@/ui';
import { ChatCircle, HandCoins, PencilSimple, WifiSlash } from '@/ui/icons';

export default function DebtScreen() {
  const { id, saved } = useLocalSearchParams<{ id: string; saved?: string }>();
  const { status, data, error, reload, refreshing, refresh } = useLoader(() => getDebt(id), [id]);
  const business = useCurrentBusiness();
  const fromNew = saved === '1';
  const header = (
    <ScreenHeader
      kind={fromNew ? 'close' : 'back'}
      onLeave={fromNew ? () => router.dismissAll() : undefined}
      right={data && data.debt.status === 'open' && can(business, 'debts.record') ? <IconButton icon={PencilSimple} label="Edit debt" onPress={() => router.push({ pathname: '/debt/[id]/edit', params: { id } })} /> : undefined}
    />
  );

  if (status === 'loading') return <Screen header={header}><ActivityIndicator style={styles.loading} /></Screen>;
  if (status === 'error') return <Screen header={header}><StateView icon={WifiSlash} tone="error" title="Couldn’t load this debt" body={error ?? undefined} action={{ label: 'Try again', onPress: reload }} /></Screen>;
  if (!data) return <Screen header={header}><StateView icon={HandCoins} title="Debt not found" body="It may belong to another business." /></Screen>;
  return <DebtView debt={data.debt} payments={data.payments} header={header} fromNew={fromNew} reload={reload} refreshing={refreshing} refresh={refresh} />;
}

function DebtView({ debt, payments, header, fromNew, reload, refreshing, refresh }: { debt: Debt; payments: DebtPayment[]; header: React.ReactNode; fromNew: boolean; reload: () => void; refreshing: boolean; refresh: () => void }) {
  const business = useCurrentBusiness();
  const currency = business.currencyCode;
  const today = toDay(new Date());
  const open = debt.status === 'open';
  const canRecord = can(business, 'debts.record');
  const canWriteOff = open && canRecord && can(business, 'entries.reverse');
  const [writingOff, setWritingOff] = useState(false);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const remind = () =>
    Share.share({
      message: reminderMessage({ debtorName: debt.debtorName, balance: debt.balance, currency, dueOn: debt.dueOn, today, businessName: business.name, reason: debt.reason }),
    }).catch(() => {});

  const writeOff = async () => {
    if (!reason.trim()) {
      setError('Say briefly why, for example “Moved away” or “Agreed to forgive it”.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await writeOffDebt(debt.id, reason.trim());
      setWritingOff(false);
      reload();
    } catch (e) {
      setError(e instanceof DebtError ? e.message : 'Couldn’t write it off. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen
      header={header}
      refreshing={refreshing}
      onRefresh={refresh}
      footer={
        open && canRecord ? (
          <View style={styles.footerRow}>
            <View style={styles.flex}>
              <Button label="Remind" icon={ChatCircle} variant="secondary" size="large" fill onPress={remind} />
            </View>
            <View style={styles.flex}>
              <Button label="Record payment" size="large" fill onPress={() => router.push({ pathname: '/debt/[id]/pay', params: { id: debt.id } })} />
            </View>
          </View>
        ) : undefined
      }
    >
      <View style={styles.stack}>
        {fromNew && <Notice tone="success" title="Debt saved">Clario will show it on Home when it’s due.</Notice>}
        {debt.status === 'written_off' && (
          <Notice tone="warning" title="Written off">
            {`On ${formatWhen(new Date(debt.writtenOffAt!))}${debt.writeOffReason ? `: “${debt.writeOffReason}”` : ''}. Clario no longer counts it as owed.`}
          </Notice>
        )}

        <View style={styles.hero}>
          <Text variant="title" accessibilityRole="header">
            {debt.debtorName}
          </Text>
          <Text variant="label" tone="muted">
            {debt.status === 'settled' ? 'Paid in full' : debt.status === 'written_off' ? 'Was still owed' : 'Still owes you'}
          </Text>
          <Money minor={debt.status === 'settled' ? debt.amount : debt.balance} currency={currency} variant="figureHero" tone={debt.status === 'written_off' ? 'muted' : 'ink'} />
          {debt.paid > 0 && debt.status !== 'settled' && (
            <Text variant="body" tone="muted">
              {formatMoney(debt.paid, currency)} paid of {formatMoney(debt.amount, currency)}
            </Text>
          )}
          <DebtStatusBadge debt={debt} today={today} />
        </View>

        <Card title="Details">
          {debt.reason && <Row title="For" trailing={<Text variant="bodyStrong" numberOfLines={2}>{debt.reason}</Text>} />}
          <Row divider={!!debt.reason} title="Since" trailing={<Text variant="bodyStrong">{formatDay(debt.incurredOn, today)}</Text>} />
          <Row divider title="Due" trailing={<Text variant="bodyStrong">{debt.dueOn ? formatDay(debt.dueOn, today) : 'No date'}</Text>} trailingDetail={open && debt.dueOn ? dueText(debt.dueOn, today) : undefined} />
          {debt.saleEntryId && <Row divider title="From a sale on credit" detail="See what they bought" onPress={() => router.push({ pathname: '/entry/[id]', params: { id: debt.saleEntryId! } })} />}
          {debt.notes && <Row divider title="Notes" detail={debt.notes} />}
        </Card>

        <Card title="Payments">
          {payments.length === 0 ? (
            <Text variant="body" tone="muted" style={styles.empty}>
              Nothing paid yet.
            </Text>
          ) : (
            payments.map((p, i) => (
              <Row
                key={p.id}
                divider={i > 0}
                title={p.isCorrection ? 'Payment corrected' : 'Paid'}
                detail={[formatWhen(new Date(p.occurredAt)), p.note].filter(Boolean).join(' · ')}
                trailing={<Money minor={p.amount} currency={currency} sign="always" tone={p.amount > 0 ? 'gain' : 'ink'} />}
                onPress={() => router.push({ pathname: '/entry/[id]', params: { id: p.id } })}
              />
            ))
          )}
        </Card>

        {canWriteOff && !writingOff && (
          <View style={styles.leftAlign}>
            <Button label="Write off this debt" variant="danger" onPress={() => setWritingOff(true)} />
          </View>
        )}
        {writingOff && (
          <Card title="Write off this debt?">
            <View style={styles.form}>
              <Text variant="body" tone="muted">
                {`Use this if you won’t get the ${formatMoney(debt.balance, currency)} back. Payments already received still count. This can’t be undone.`}
              </Text>
              <Field label="Why?" placeholder="e.g. Moved away, agreed to forgive it" value={reason} onChangeText={setReason} maxLength={300} autoFocus />
              {error && <Notice tone="error" title={error} />}
              <View style={styles.footerRow}>
                <Button label="Write it off" variant="danger" loading={saving} onPress={writeOff} />
                <Button label="Cancel" variant="quiet" onPress={() => { setWritingOff(false); setError(null); }} />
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
  empty: { paddingVertical: space[3] },
  leftAlign: { alignItems: 'flex-start' },
  form: { gap: space[3], paddingVertical: space[3] },
});
