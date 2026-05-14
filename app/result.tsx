import { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator, StyleSheet, Pressable } from 'react-native';
import { router } from 'expo-router';
import { useOrderStore } from '@/state/orderStore';
import { api } from '@/api/client';

const POLL_MS = 3000;
const MAX_TRIES = 20;

export default function ResultScreen() {
  const { orderId, status, setStatus, reset } = useOrderStore();
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!orderId || status === 'PAID' || status === 'FAILED') return;
    const t = setInterval(async () => {
      try {
        const r = await api.get(`/orders/${orderId}`);
        const s = r.data?.status;
        if (s === 'PAID' || s === 'FAILED') setStatus(s);
      } catch {}
      setTries((n) => n + 1);
    }, POLL_MS);
    return () => clearInterval(t);
  }, [orderId, status, setStatus]);

  useEffect(() => {
    if (tries >= MAX_TRIES && status === 'PENDING') setStatus('FAILED');
  }, [tries, status, setStatus]);

  const color = status === 'PAID' ? '#22c55e' : status === 'FAILED' ? '#ef4444' : '#22d3ee';

  return (
    <View style={styles.root}>
      <Text style={[styles.status, { color }]}>{status}</Text>
      <Text style={styles.id}>{orderId ?? 'no order'}</Text>
      {status === 'PENDING' && <ActivityIndicator color={color} style={{ marginTop: 16 }} />}
      <Text style={styles.hint}>polling /orders/:id every {POLL_MS / 1000}s ({tries}/{MAX_TRIES})</Text>
      <Pressable
        style={styles.btn}
        onPress={() => {
          reset();
          router.replace('/');
        }}
      >
        <Text style={styles.btnText}>New payment</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0f172a', alignItems: 'center', justifyContent: 'center', padding: 20 },
  status: { fontSize: 48, fontWeight: '900' },
  id: { color: '#94a3b8', marginTop: 8, fontFamily: 'Courier' },
  hint: { color: '#64748b', marginTop: 24, fontSize: 12 },
  btn: { backgroundColor: '#22d3ee', padding: 14, borderRadius: 12, marginTop: 24, paddingHorizontal: 24 },
  btnText: { color: '#0f172a', fontWeight: '800' },
});
