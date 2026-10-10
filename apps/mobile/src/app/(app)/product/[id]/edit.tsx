import { useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { can, useCurrentBusiness } from '@/business/BusinessProvider';
import { ApiError, getProduct, setArchived, updateProduct, type Product } from '@/features/products/api';
import { useProductForm } from '@/features/products/ProductForm';
import { useLoader } from '@/lib/useLoader';
import { space } from '@/theme/tokens';
import { Button, Notice, Screen, ScreenHeader, StateView } from '@/ui';
import { Archive, Package, WifiSlash } from '@/ui/icons';

export default function EditProduct() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { status, data, error, reload } = useLoader(() => getProduct(id), [id]);
  const header = <ScreenHeader title="Edit product" kind="close" />;

  if (status === 'loading') return <Screen header={header}><ActivityIndicator style={styles.loading} /></Screen>;
  if (status === 'error') return <Screen header={header}><StateView icon={WifiSlash} tone="error" title="Couldn’t load this product" body={error ?? undefined} action={{ label: 'Try again', onPress: reload }} /></Screen>;
  if (!data) return <Screen header={header}><StateView icon={Package} title="Product not found" /></Screen>;
  return <EditForm product={data} header={header} />;
}

function EditForm({ product, header }: { product: Product; header: React.ReactNode }) {
  const business = useCurrentBusiness();
  const canSeeCost = can(business, 'products.view_cost');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);

  const { form, submit } = useProductForm({
    mode: 'edit',
    product,
    currency: business.currencyCode,
    canSeeCost,
    saving,
    onSubmit: async (input) => {
      setSaving(true);
      setError(null);
      try {
        await updateProduct(product, input, canSeeCost);
        router.back();
      } catch (e) {
        setError(e instanceof ApiError ? e.message : 'Couldn’t save your changes. Please try again.');
        setSaving(false);
      }
    },
  });

  const archive = async () => {
    setSaving(true);
    try {
      await setArchived(product.id, true);
      router.dismissTo('/stock');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Couldn’t archive the product. Please try again.');
      setSaving(false);
    }
  };

  return (
    <Screen
      header={header}
      footer={
        <View style={styles.footer}>
          {error && <Notice tone="error" title={error} />}
          <Button label="Save changes" size="large" fill loading={saving} onPress={submit} />
        </View>
      }
    >
      {form}
      <View style={styles.archive}>
        {confirmArchive ? (
          <Notice
            tone="warning"
            title={`Archive ${product.name}?`}
            action={
              <View style={styles.confirmRow}>
                <Button label="Archive" variant="danger" onPress={archive} />
                <Button label="Keep it" variant="quiet" onPress={() => setConfirmArchive(false)} />
              </View>
            }
          >
            It disappears from your stock list and can’t be sold. Its history is kept, and you can bring it back.
          </Notice>
        ) : (
          <View style={styles.archiveButton}>
            <Button label="Archive product" icon={Archive} variant="danger" onPress={() => setConfirmArchive(true)} />
          </View>
        )}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  loading: { marginTop: space[10] },
  footer: { gap: space[2] },
  archive: { marginTop: space[8] },
  archiveButton: { alignItems: 'flex-start' },
  confirmRow: { flexDirection: 'row', gap: space[2] },
});
