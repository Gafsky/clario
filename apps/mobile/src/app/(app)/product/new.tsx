import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { can, useCurrentBusiness } from '@/business/BusinessProvider';
import { ApiError, createProduct, newId } from '@/features/products/api';
import { useProductForm } from '@/features/products/ProductForm';
import { space } from '@/theme/tokens';
import { Button, Notice, Screen, ScreenHeader, StateView } from '@/ui';
import { LockSimple } from '@/ui/icons';

export default function NewProduct() {
  const business = useCurrentBusiness();
  // Generated once per form, so a retry after a dropped connection can't add it twice.
  const productId = useRef(newId()).current;
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { form, submit } = useProductForm({
    mode: 'create',
    currency: business.currencyCode,
    canSeeCost: can(business, 'products.view_cost'),
    saving,
    onSubmit: async (input) => {
      setSaving(true);
      setError(null);
      try {
        await createProduct(business.id, productId, input);
        router.replace({ pathname: '/product/[id]', params: { id: productId, added: '1' } });
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Couldn’t save the product. Please try again.');
        setSaving(false);
      }
    },
  });

  if (!can(business, 'products.manage')) {
    return (
      <Screen header={<ScreenHeader title="New product" kind="close" />}>
        <StateView icon={LockSimple} title="Only the owner or a manager can add products" body="Ask them to add it, or to change your role." />
      </Screen>
    );
  }

  return (
    <Screen
      header={<ScreenHeader title="New product" kind="close" />}
      footer={
        <View style={styles.footer}>
          {error && <Notice tone="error" title={error} />}
          <Button label="Save product" size="large" fill loading={saving} onPress={submit} />
        </View>
      }
    >
      {form}
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: { gap: space[2] },
});
