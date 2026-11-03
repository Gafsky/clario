import { useMemo, useRef, useState } from 'react';
import { StyleSheet, Text as RNText, View } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as Localization from 'expo-localization';
import { router, useLocalSearchParams } from 'expo-router';
import { displayNameOf, useAuth } from '@/auth/AuthProvider';
import { signOut } from '@/auth/signIn';
import { useBusiness } from '@/business/BusinessProvider';
import { countriesFor, timezoneFor, type Country } from '@/lib/countries';
import { currencies, type CurrencyCode } from '@/lib/money';
import { phoneTimezone } from '@/lib/phoneTimezone';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/theme/ThemeProvider';
import { radius, space } from '@/theme/tokens';
import { Button, Choice, Field, IconButton, Notice, Screen, Text } from '@/ui';
import { ArrowLeft, DotsThree, Factory, ForkKnife, Globe, Storefront, Truck, Wrench, type IconProps } from '@/ui/icons';

const businessTypes: { value: string; label: string; detail: string; icon: React.ComponentType<IconProps> }[] = [
  { value: 'retail', label: 'Retail shop', detail: 'You sell to customers from a shop, stall or online', icon: Storefront },
  { value: 'wholesale', label: 'Wholesale', detail: 'You sell in bulk to other sellers', icon: Truck },
  { value: 'manufacturing', label: 'Manufacturing', detail: 'You make the products you sell', icon: Factory },
  { value: 'dropshipping', label: 'Dropshipping', detail: 'Suppliers send orders straight to your customers', icon: Globe },
  { value: 'services', label: 'Services', detail: 'You sell your time or skills', icon: Wrench },
  { value: 'food', label: 'Food and drinks', detail: 'Restaurant, catering, bakery or drinks', icon: ForkKnife },
  { value: 'other', label: 'Something else', detail: 'Clario works for most kinds of business', icon: DotsThree },
];

const STEPS = 3;

export default function Onboarding() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const { reload } = useBusiness();
  const adding = useLocalSearchParams<{ add?: string }>().add === '1'; // another business, not the first
  const firstName = displayNameOf(session).split(/[\s@]/)[0];

  const locale = Localization.getLocales()[0];
  const phoneZone = phoneTimezone();
  const countryList = useMemo(() => countriesFor(locale?.regionCode), [locale?.regionCode]);

  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [type, setType] = useState<string | null>(null);
  const [country, setCountry] = useState<Country>(countryList[0]);
  const [currency, setCurrency] = useState<CurrencyCode>(countryList[0].currency);
  const [changingCurrency, setChangingCurrency] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Generated once, so retrying after a dropped connection can't create two businesses.
  const businessId = useRef(Crypto.randomUUID()).current;

  const trimmed = name.trim();
  const canContinue = step === 0 ? trimmed.length > 0 && trimmed.length <= 120 : step === 1 ? !!type : true;

  const create = async () => {
    setSaving(true);
    setError(null);
    const args = {
      p_business_id: businessId,
      p_name: trimmed,
      p_business_type: type,
      p_country_code: country.code,
      p_currency_code: currency,
      p_timezone: timezoneFor(country, phoneZone),
    };
    let { error: rpcError } = await supabase.rpc('create_business', args);
    if (rpcError && /timezone/i.test(rpcError.message)) {
      // A phone time zone the server doesn't know: fall back rather than block setup.
      ({ error: rpcError } = await supabase.rpc('create_business', { ...args, p_timezone: 'UTC' }));
    }
    if (rpcError) {
      console.warn('[onboarding] create_business failed', rpcError);
      setError(
        /plus_required/.test(rpcError.message)
          ? 'More than one business is part of Clario Plus.'
          : /fetch|network/i.test(rpcError.message)
          ? 'Couldn’t reach Clario. Check your connection and try again — nothing was created twice.'
          : 'Couldn’t create your business. Please try again.',
      );
      setSaving(false);
      return;
    }
    await reload(businessId); // the app moves to Home once the business is found
  };

  const next = () => {
    if (!canContinue) return;
    if (step < STEPS - 1) setStep(step + 1);
    else create();
  };

  const header = (
    <View style={styles.header}>
      <View style={styles.headerRow}>
        {step > 0 ? (
          <IconButton icon={ArrowLeft} label="Back" onPress={() => setStep(step - 1)} />
        ) : adding ? (
          <IconButton icon={ArrowLeft} label="Back" onPress={() => router.back()} />
        ) : (
          <View style={styles.headerSpacer} />
        )}
        <Text variant="label" tone="muted">
          Step {step + 1} of {STEPS}
        </Text>
        <View style={styles.headerSpacer} />
      </View>
      <View style={styles.progress} accessibilityElementsHidden>
        {Array.from({ length: STEPS }, (_, i) => (
          <View key={i} style={[styles.progressBar, { backgroundColor: i <= step ? colors.brand : colors.sunken }]} />
        ))}
      </View>
    </View>
  );

  return (
    <Screen
      header={header}
      footer={
        <View style={styles.footer}>
          {error && <Notice tone="error" title={error} />}
          <Button
            label={step < STEPS - 1 ? 'Continue' : trimmed.length <= 22 ? `Create ${trimmed}` : 'Create my business'}
            size="large"
            fill
            disabled={!canContinue}
            loading={saving}
            onPress={next}
          />
        </View>
      }
    >
      {step === 0 && (
        <View style={styles.step}>
          <View style={styles.intro}>
            {!adding && (
              <Text variant="labelStrong" tone="brand">
                Welcome, {firstName}
              </Text>
            )}
            <Text variant="title" accessibilityRole="header">
              What’s your business called?
            </Text>
            <Text variant="body" tone="muted">
              This is how it appears in Clario. You can change it later.
            </Text>
          </View>
          <Field
            label="Business name"
            placeholder="e.g. Ade Stores"
            value={name}
            onChangeText={setName}
            autoFocus
            autoCapitalize="words"
            autoCorrect={false}
            maxLength={120}
            returnKeyType="next"
            onSubmitEditing={next}
          />
          {!adding && (
            <>
              <Button label="Work for a business? Join with a code" variant="quiet" onPress={() => router.push('/join')} />
              <Button label="Not you? Sign out" variant="quiet" onPress={() => signOut()} />
            </>
          )}
        </View>
      )}

      {step === 1 && (
        <View style={styles.step}>
          <View style={styles.intro}>
            <Text variant="title" accessibilityRole="header">
              What does {trimmed} do?
            </Text>
            <Text variant="body" tone="muted">
              Pick the closest. Clario uses it to give advice that fits your business.
            </Text>
          </View>
          <View style={styles.choices} accessibilityRole="radiogroup">
            {businessTypes.map((t) => (
              <Choice key={t.value} label={t.label} detail={t.detail} icon={t.icon} selected={type === t.value} onPress={() => setType(t.value)} />
            ))}
          </View>
        </View>
      )}

      {step === 2 && (
        <View style={styles.step}>
          <View style={styles.intro}>
            <Text variant="title" accessibilityRole="header">
              Where is {trimmed}?
            </Text>
            <Text variant="body" tone="muted">
              This sets the currency for your prices and figures.
            </Text>
          </View>

          <View style={[styles.currencyCard, { backgroundColor: colors.brandSoft }]}>
            <View style={styles.flex}>
              <Text variant="caption" tone="muted">
                Money will be shown in
              </Text>
              <Text variant="bodyStrong">
                {currencies[currency].symbol} · {currencies[currency].name}
              </Text>
            </View>
            <Button label={changingCurrency ? 'Done' : 'Change'} variant="quiet" onPress={() => setChangingCurrency(!changingCurrency)} />
          </View>

          {changingCurrency && (
            <View style={styles.chips} accessibilityRole="radiogroup">
              {(Object.keys(currencies) as CurrencyCode[]).map((code) => {
                const on = code === currency;
                return (
                  <Button
                    key={code}
                    label={`${currencies[code].symbol} ${code}`}
                    variant={on ? 'primary' : 'secondary'}
                    onPress={() => setCurrency(code)}
                  />
                );
              })}
              <Text variant="caption" tone="muted" style={styles.lockNote}>
                Choose carefully: the currency can’t be changed after you record money.
              </Text>
            </View>
          )}

          <View style={styles.choices} accessibilityRole="radiogroup">
            {countryList.map((c) => (
              <Choice
                key={c.code}
                label={c.name}
                detail={`${currencies[c.currency].name} (${currencies[c.currency].symbol})`}
                leading={
                  <View style={[styles.flag, { backgroundColor: colors.sunken }]}>
                    <RNText style={styles.flagText}>{c.flag}</RNText>
                  </View>
                }
                selected={country.code === c.code}
                onPress={() => {
                  setCountry(c);
                  setCurrency(c.currency);
                }}
              />
            ))}
          </View>
          <Text variant="caption" tone="muted" align="center">
            More countries are coming.
          </Text>
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingTop: space[2], gap: space[3], paddingBottom: space[2] },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerSpacer: { width: 40, height: 40 },
  progress: { flexDirection: 'row', gap: space[1.5] },
  progressBar: { flex: 1, height: 4, borderRadius: 2 },
  step: { gap: space[5], paddingTop: space[2] },
  intro: { gap: space[2] },
  choices: { gap: space[2] },
  currencyCard: { flexDirection: 'row', alignItems: 'center', borderRadius: radius.button, paddingLeft: space[4], paddingVertical: space[2] },
  flex: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
  lockNote: { width: '100%' },
  flag: { width: 38, height: 38, borderRadius: radius.tile, alignItems: 'center', justifyContent: 'center' },
  flagText: { fontSize: 22 },
  footer: { gap: space[2] },
});
