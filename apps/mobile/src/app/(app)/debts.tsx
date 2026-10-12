import { useMemo, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { can, useCurrentBusiness } from '@/business/BusinessProvider';
import { listDebts } from '@/features/debts/api';
import { DebtStatusBadge } from '@/features/debts/DebtStatusBadge';
import { dueState, toDay } from '@/lib/debts';
import { useLoader } from '@/lib/useLoader';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Card, IconButton, Money, Row, Screen, ScreenHeader, SearchField, Segmented, StateView, Text, Tile } from '@/ui';
import { HandCoins, LockSimple, Plus, User, WifiSlash } from '@/ui/icons';

export default function Debts() {
  const business = useCurrentBusiness();
  const { colors } = useTheme();
  const { status, data, error, reload, refreshing, refresh } = useLoader(() => listDebts(business.id), [business.id]);
  const [show, setShow] = useState<'open' | 'closed'>('open');
  const [query, setQuery] = useState('');
  const today = toDay(new Date());
  const canAdd = can(business, 'debts.record');

  const open = useMemo(() => (data ?? []).filter((d) => d.status === 'open'), [data]);
  const totalOwed = open.reduce((s, d) => s + d.balance, 0);
  const overdue = open.filter((d) => dueState(d.dueOn, today) === 'overdue').length;

  const shown = useMemo(() => {
    const list = (data ?? []).filter((d) => (show === 'open' ? d.status === 'open' : d.status !== 'open'));
    const q = query.trim().toLowerCase();
    const filtered = q ? list.filter((d) => d.debtorName.toLowerCase().includes(q) || d.reason?.toLowerCase().includes(q)) : list;
    // Open: soonest due first (no date last). Closed: newest first.
    return show === 'open'
      ? [...filtered].sort((a, b) => (a.dueOn ?? '9999').localeCompare(b.dueOn ?? '9999'))
      : filtered;
  }, [data, show, query]);

  const header = <ScreenHeader title="Debts" right={canAdd ? <IconButton icon={Plus} label="Add a debt" onPress={() => router.push({ pathname: '/record', params: { kind: 'debt' } })} /> : undefined} />;

  if (!can(business, 'debts.view')) {
    return <Screen header={header}><StateView icon={LockSimple} title="You can’t see debts in this business" /></Screen>;
  }

  return (
    <Screen header={header} refreshing={refreshing} onRefresh={refresh}>
      {status === 'loading' && <ActivityIndicator style={styles.loading} />}
      {status === 'error' && !data && <StateView icon={WifiSlash} tone="error" title="Couldn’t load debts" body={error ?? undefined} action={{ label: 'Try again', onPress: reload }} />}

      {data && data.length === 0 && (
        <StateView
          icon={HandCoins}
          title="Nobody owes you anything"
          body="When someone takes goods now and pays later, record it here. Clario keeps track and reminds you who to chase."
          action={canAdd ? { label: 'Record a debt', onPress: () => router.push({ pathname: '/record', params: { kind: 'debt' } }) } : undefined}
        />
      )}

      {data && data.length > 0 && (
        <View style={styles.stack}>
          <View style={[styles.summary, { backgroundColor: colors.hero }]}>
            <Text variant="label" tone="onHeroMuted">
              People owe you
            </Text>
            <Money minor={totalOwed} currency={business.currencyCode} variant="figureHero" tone="onHero" />
            <Text variant="labelStrong" tone="heroChipText">
              {open.length === 0 ? 'All paid up' : `${open.length} ${open.length === 1 ? 'debt' : 'debts'}${overdue ? ` · ${overdue} overdue` : ''}`}
            </Text>
          </View>

          <Segmented
            options={[
              { value: 'open', label: `Still owed${open.length ? ` (${open.length})` : ''}` },
              { value: 'closed', label: 'Paid or written off' },
            ]}
            value={show}
            onChange={setShow}
            accessibilityLabel="Show"
          />
          {data.length > 6 && <SearchField value={query} onChangeText={setQuery} placeholder="Search by name" />}

          {shown.length === 0 ? (
            <Text variant="body" tone="muted" align="center" style={styles.none}>
              {query ? `Nobody matches “${query.trim()}”.` : show === 'open' ? 'Nothing is owed right now.' : 'No paid or written-off debts yet.'}
            </Text>
          ) : (
            <Card>
              {shown.map((d, i) => (
                <Row
                  key={d.id}
                  divider={i > 0}
                  leading={<Tile icon={User} tone={d.status === 'open' && dueState(d.dueOn, today) === 'overdue' ? 'loss' : 'neutral'} />}
                  title={d.debtorName}
                  detail={d.reason ?? undefined}
                  trailing={
                    <View style={styles.trailing}>
                      <Money minor={d.status === 'open' ? d.balance : d.amount} currency={business.currencyCode} tone={d.status === 'open' ? 'ink' : 'muted'} />
                      <DebtStatusBadge debt={d} today={today} />
                    </View>
                  }
                  onPress={() => router.push({ pathname: '/debt/[id]', params: { id: d.id } })}
                />
              ))}
            </Card>
          )}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: space[10] },
  stack: { gap: space[4] },
  summary: { borderRadius: radius.card, padding: space[4], gap: space[1] },
  none: { marginTop: space[6] },
  trailing: { alignItems: 'flex-end', gap: space[1] },
});
