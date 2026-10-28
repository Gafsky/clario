import { router } from 'expo-router';
import { formatMoney, type CurrencyCode } from '@/lib/money';
import { Notice, Text } from '@/ui';
import { endingText, planNotice, type PlanStatus } from './plan';

// Home's only mention of Clario Plus: from 7 days before the free period ends.
export function PlanNotice({ plan }: { plan: PlanStatus | null }) {
  const notice = planNotice(plan);
  if (!notice || !plan) return null;
  const price = plan.price_app_minor == null ? null : formatMoney(plan.price_app_minor, plan.currency_code as CurrencyCode);
  const open = () => router.push('/plus');
  const action = (
    <Text variant="labelStrong" tone="link" onPress={open} accessibilityRole="link">
      See Clario Plus
    </Text>
  );
  if (notice.kind === 'ending') {
    return (
      <Notice tone="warning" title={endingText(notice.daysLeft)} action={action}>
        {`Your records and the everyday tools stay free. Ask Clario, reports and staff accounts continue with Clario Plus${price ? ` for ${price} a month` : ''}.`}
      </Notice>
    );
  }
  return (
    <Notice title="You’re on the free plan" action={action}>
      Recording, today’s profit, debts and all your records stay free. Clario Plus adds Ask Clario, reports and staff accounts.
    </Notice>
  );
}
