import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { displayNameOf, useAuth } from '@/auth/AuthProvider';
import { signOut } from '@/auth/signIn';
import { useCurrentBusiness } from '@/business/BusinessProvider';
import { countryByCode } from '@/lib/countries';
import { currencies } from '@/lib/money';
import { phoneTimezone } from '@/lib/phoneTimezone';
import { initialsOf } from '@/lib/names';
import { useTheme } from '@/theme/ThemeProvider';
import { space } from '@/theme/tokens';
import { Button, Card, IconButton, Row, Screen, Text, Tile } from '@/ui';
import { ArrowLeft, Info, SignOut, Storefront } from '@/ui/icons';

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

        <Card title="While Clario is being built">
          <Row
            leading={<Tile icon={Info} tone="brand" />}
            title="Design gallery"
            detail="Every building block and state"
            onPress={() => router.push('/design')}
          />
          <Row
            divider
            leading={<Tile icon={Info} tone="brand" />}
            title="Record a sale (sample)"
            detail="Try the keypad with a sample product"
            onPress={() => router.push({ pathname: '/record', params: { preview: '1' } })}
          />
        </Card>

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
