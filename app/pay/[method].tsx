import { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator, StyleSheet, Pressable } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { useOrderStore } from '@/state/orderStore';
import { createMomoOrder, openMomo } from '@/payments/momo';
import { createZaloPayOrder, openZaloPay } from '@/payments/zalopay';

export default function PayScreen() {
  const { method } = useLocalSearchParams<{ method: 'momo' | 'zalopay' }>();
  const { amount, setOrder } = useOrderStore();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (method === 'momo') {
          const r = await createMomoOrder(amount);
          if (cancelled) return;
          setOrder(r.orderId, 'PENDING', r.expiresAt ?? null);
          await openMomo(r);
        } else if (method === 'zalopay') {
          const r = await createZaloPayOrder(amount);
          if (cancelled) return;
          setOrder(r.orderId, 'PENDING', r.expiresAt ?? null);
          await openZaloPay(r);
        }
        if (!cancelled) router.replace('/result');
      } catch (e: any) {
        if (!cancelled) setError(e?.message ?? 'failed');
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [method, amount, setOrder]);

  return (
    <View style={styles.root}>
      {busy && <ActivityIndicator color="#22d3ee" size="large" />}
      <Text style={styles.text}>
        {busy ? `Opening ${method}...` : error ? `Error: ${error}` : 'Redirected'}
      </Text>
      {error && (
        <Pressable style={styles.btn} onPress={() => router.back()}>
          <Text style={styles.btnText}>Back</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0f172a', alignItems: 'center', justifyContent: 'center', padding: 20 },
  text: { color: '#e2e8f0', marginTop: 16, fontSize: 16 },
  btn: { backgroundColor: '#22d3ee', padding: 14, borderRadius: 12, marginTop: 24 },
  btnText: { color: '#0f172a', fontWeight: '800' },
});
