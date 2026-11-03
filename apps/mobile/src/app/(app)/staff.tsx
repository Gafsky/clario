import { useCallback, useEffect, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@/auth/AuthProvider';
import { useCurrentBusiness } from '@/business/BusinessProvider';
import { formatLongDate } from '@/lib/dates';
import { initialsOf } from '@/lib/names';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button, Card, Notice, Row, Screen, ScreenHeader, Segmented, StateView, Text } from '@/ui';
import { LockSimple, WifiSlash } from '@/ui/icons';

type InviteRole = 'staff' | 'manager';
type Member = { user_id: string; display_name: string | null; role: 'owner' | InviteRole };
type Invite = { id: string; role: InviteRole; expires_at: string };
type NewCode = { code: string; expiresAt: string; role: InviteRole };

const ROLES: readonly { value: InviteRole; label: string }[] = [
  { value: 'staff', label: 'Staff' },
  { value: 'manager', label: 'Manager' },
];
const ROLE_HELP: Record<InviteRole, string> = {
  staff: 'Records sales and debts. Can’t see buying costs, profit or expenses.',
  manager: 'Runs the business day to day and sees costs and profit. Can’t add or remove people, take money out or see what you took out.',
};
const roleName = { owner: 'Owner', manager: 'Manager', staff: 'Staff' } as const;

const spaced = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`;

export default function Staff() {
  const business = useCurrentBusiness();
  const { session } = useAuth();
  const { colors } = useTheme();
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [members, setMembers] = useState<Member[]>([]);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [role, setRole] = useState<InviteRole>('staff');
  const [creating, setCreating] = useState(false);
  const [fresh, setFresh] = useState<NewCode | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [m, i] = await Promise.all([
      supabase.rpc('list_members', { p_business_id: business.id }),
      supabase.rpc('list_staff_invites', { p_business_id: business.id }),
    ]);
    if (m.error || i.error) {
      console.warn('[staff] load failed', m.error ?? i.error);
      setStatus('error');
      return;
    }
    setMembers(m.data as Member[]);
    setInvites(i.data as Invite[]);
    setStatus('ready');
  }, [business.id]);

  useEffect(() => {
    load();
  }, [load]);

  async function createCode() {
    setCreating(true);
    setError(null);
    const { data, error: failed } = await supabase.rpc('create_staff_invite', { p_business_id: business.id, p_role: role });
    setCreating(false);
    if (failed) {
      if (/plus_required/.test(failed.message)) setLocked(true);
      else setError(/too many/.test(failed.message) ? 'You have too many open codes. Cancel some first.' : 'Couldn’t make a code. Check your internet connection and try again.');
      return;
    }
    const row = (data as { code: string; expires_at: string }[])[0];
    setFresh({ code: row.code, expiresAt: row.expires_at, role });
    load();
  }

  async function cancel(id: string) {
    setError(null);
    const { error: failed } = await supabase.rpc('cancel_staff_invite', { p_invite_id: id });
    if (failed) setError('Couldn’t cancel that code. Check your internet connection and try again.');
    else {
      setFresh(null);
      load();
    }
  }

  async function remove(userId: string) {
    setError(null);
    const { error: failed } = await supabase.rpc('remove_member', { p_business_id: business.id, p_user_id: userId });
    setRemoving(null);
    if (failed) setError('Couldn’t remove them. Check your internet connection and try again.');
    else load();
  }

  const share = (c: NewCode) =>
    Share.share({ message: `Join ${business.name} on Clario. Install the app, sign in, choose "Join a business" and enter this code: ${spaced(c.code)}. It works once and lasts 7 days.` });

  if (locked) {
    return (
      <Screen header={<ScreenHeader title="People" />}>
        <StateView
          icon={LockSimple}
          title="Adding people is part of Clario Plus"
          body="People you already added can keep working. Get Clario Plus to add more."
          action={{ label: 'See Clario Plus', onPress: () => router.push('/plus') }}
        />
      </Screen>
    );
  }

  if (status === 'error') {
    return (
      <Screen header={<ScreenHeader title="People" />}>
        <StateView icon={WifiSlash} tone="error" title="Couldn’t load your people" body="Check your internet connection and try again." action={{ label: 'Try again', onPress: load }} />
      </Screen>
    );
  }

  return (
    <Screen header={<ScreenHeader title="People" />}>
      <View style={styles.stack}>
        {error && <Notice tone="error" title={error} />}

        <Card title="Add someone">
          <View style={styles.block}>
            <Segmented options={ROLES} value={role} onChange={setRole} accessibilityLabel="Their role" />
            <Text variant="caption" tone="muted">
              {ROLE_HELP[role]}
            </Text>
            <Button label="Make an invite code" variant="secondary" loading={creating} onPress={createCode} />
            {fresh && (
              <View style={[styles.code, { backgroundColor: colors.brandSoft }]}>
                <Text variant="label" tone="muted">{fresh.role === 'staff' ? 'Code for a new staff member' : 'Code for a new manager'}</Text>
                <Text variant="figureLarge" selectable accessibilityLabel={`Invite code ${fresh.code.split('').join(' ')}`}>
                  {spaced(fresh.code)}
                </Text>
                <Text variant="caption" tone="muted" align="center">
                  {`Clario won’t show it again. It works once, until ${formatLongDate(new Date(fresh.expiresAt))}.`}
                </Text>
                <Button label="Share the code" onPress={() => share(fresh)} />
              </View>
            )}
          </View>
        </Card>

        {invites.length > 0 && (
          <Card title="Codes not used yet" count={invites.length}>
            {invites.map((i, n) => (
              <Row
                key={i.id}
                divider={n > 0}
                title={roleName[i.role]}
                detail={`Until ${formatLongDate(new Date(i.expires_at))}`}
                trailing={<Button label="Cancel" variant="quiet" onPress={() => cancel(i.id)} />}
              />
            ))}
          </Card>
        )}

        <Card title="People in this business" count={undefined}>
          {members.map((m, n) => {
            const you = m.user_id === session?.user.id;
            const name = m.display_name ?? 'No name';
            return (
              <View key={m.user_id}>
                <Row
                  divider={n > 0}
                  leading={
                    <View style={[styles.avatar, { backgroundColor: colors.brandSoft }]}>
                      <Text variant="labelStrong" tone="brand">
                        {initialsOf(name)}
                      </Text>
                    </View>
                  }
                  title={you ? `${name} (you)` : name}
                  detail={roleName[m.role]}
                  trailing={m.role !== 'owner' && removing !== m.user_id ? <Button label="Remove" variant="quiet" onPress={() => setRemoving(m.user_id)} /> : undefined}
                />
                {removing === m.user_id && (
                  <View style={styles.confirm}>
                    <Notice tone="warning" title={`Remove ${name}?`}>
                      They lose access straight away. What they recorded stays in your business.
                    </Notice>
                    <Button label={`Remove ${name}`} variant="danger" onPress={() => remove(m.user_id)} />
                    <Button label="Keep them" variant="quiet" onPress={() => setRemoving(null)} />
                  </View>
                )}
              </View>
            );
          })}
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  stack: { gap: space[4] },
  block: { gap: space[3], paddingVertical: space[3] },
  code: { alignItems: 'center', gap: space[2], padding: space[4], borderRadius: radius.card },
  avatar: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  confirm: { gap: space[2], paddingBottom: space[3] },
});
