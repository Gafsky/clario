import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { displayNameOf, useAuth } from '@/auth/AuthProvider';
import { signOut } from '@/auth/signIn';
import { can, useBusiness, useCurrentBusiness } from '@/business/BusinessProvider';
import { hasPlusAccess } from '@/features/plan/plan';
import { usePlan } from '@/features/plan/usePlan';
import { TEST_BUILD } from '@/lib/build';
import { countryByCode } from '@/lib/countries';
import { currencies } from '@/lib/money';
import { phoneTimezone } from '@/lib/phoneTimezone';
import { initialsOf } from '@/lib/names';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button, Card, IconButton, Row, Screen, Text, Tile } from '@/ui';
import { ArrowLeft, Export, Info, Plus, SignOut, Storefront, UserPlus, Users } from '@/ui/icons';

const providerName: Record<string, string> = { google: 'Google', apple: 'Apple' };
const roleName = { owner: 'Owner', manager: 'Manager', staff: 'Staff' } as const;
const typeName: Record<string, string> = {
  retail: 'Retail shop',
  wholesale: 'Wholesale',
  manufacturing: 'Manufacturing',
  dropshipping: 'Dropshipping',
  services: 'Services',
  food: 'Food and drinks',
  other: 'Other',
};

export default function Account() {
  const { session } = useAuth();
  const business = useCurrentBusiness();
  const { businesses, reload } = useBusiness();
  const { plan } = usePlan(business.id);
  const others = businesses.filter((b) => b.id !== business.id);
  const canManage = can(business, 'members.manage');
  const canExport = can(business, 'sales.view_all');
  const country = countryByCode(business.countryCode);
  const { colors } = useTheme();
  const [signingOut, setSigningOut] = useState(false);
  const name = displayNameOf(session);
  const provider = session?.user.app_metadata.provider as string | undefined;

  return (
    <Screen
      header={
        <View style={styles.header}>
          <IconButton icon={ArrowLeft} label="Back" onPress={() => router.back()} />
        </View>
      }
    >
      <View style={styles.identity}>
        <View style={[styles.avatar, { backgroundColor: colors.brandSoft }]}>
          <Text variant="title" tone="brand">
            {initialsOf(name)}
          </Text>
        </View>
        <Text variant="title" align="center" accessibilityRole="header">
          {name}
        </Text>
        <Text variant="body" tone="muted" align="center">
          {[session?.user.email, provider && `Signed in with ${providerName[provider] ?? provider}`].filter(Boolean).join(' · ')}
        </Text>
      </View>

      <View style={styles.stack}>
        <Card title="Your business">
          <Row
            leading={<Tile icon={Storefront} tone="brand" />}
            title={business.name}
            detail={`${typeName[business.businessType] ?? business.businessType} · ${roleName[business.role]}`}
          />
          <Row
            divider
            title={country ? `${country.flag}  ${country.name}` : business.countryCode}
            detail={`${currencies[business.currencyCode]?.name ?? business.currencyCode} (${currencies[business.currencyCode]?.symbol ?? ''})`}
          />
          <Row
            divider
            title="“Today” follows this phone’s time"
            detail={phoneTimezone() ?? business.timezone}
          />
        </Card>

        {others.length > 0 && (
          <Card title="Your other businesses">
            {others.map((b, i) => (
              <Row key={b.id} divider={i > 0} leading={<Tile icon={Storefront} />} title={b.name} detail={`${roleName[b.role]} · Tap to open`} onPress={() => reload(b.id)} />
            ))}
          </Card>
        )}

        <Card>
          {canManage && <Row leading={<Tile icon={Users} tone="brand" />} title="People" detail="Add staff or a manager" onPress={() => router.push('/staff')} />}
          {canExport && <Row divider={canManage} leading={<Tile icon={Export} tone="brand" />} title="Export" detail="Your records as a spreadsheet" onPress={() => router.push('/exports')} />}
          <Row
            divider={canManage || canExport}
            leading={<Tile icon={Plus} tone="brand" />}
            title="Add another business"
            onPress={() => (hasPlusAccess(plan) ? router.push({ pathname: '/onboarding', params: { add: '1' } }) : router.push('/plus'))}
          />
          <Row divider leading={<Tile icon={UserPlus} tone="brand" />} title="Join a business" detail="With a code from the owner" onPress={() => router.push('/join')} />
        </Card>

        {TEST_BUILD && (
          <Card title="While Clario is being built">
            <Row
              leading={<Tile icon={Info} tone="brand" />}
              title="Design gallery"
              detail="Every building block and state"
              onPress={() => router.push('/design')}
            />
          </Card>
        )}

        <Button
          label="Sign out of this phone"
          icon={SignOut}
          variant="danger"
          size="large"
          loading={signingOut}
          onPress={async () => {
            setSigningOut(true);
            await signOut();
            // The session listener moves the app back to the sign-in screen.
          }}
        />
        <Button label="Delete my account" variant="quiet" onPress={() => router.push('/delete-account')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', paddingTop: space[2], paddingBottom: space[2] },
  identity: { alignItems: 'center', gap: space[1.5], marginTop: space[4], marginBottom: space[8] },
  avatar: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: space[2] },
  stack: { gap: space[4] },
});
