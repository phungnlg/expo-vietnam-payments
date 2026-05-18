import { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator, StyleSheet, Pressable } from 'react-native';
import { router } from 'expo-router';
import { useOrderStore, type FailureReason } from '@/state/orderStore';
import { api } from '@/api/client';

const POLL_MS = 3000;

const REASON_LABEL: Record<FailureReason, string> = {
  MERCHANT_TIMEOUT: 'Merchant did not confirm within 60s. Order expired.',
  SIGNATURE_INVALID: 'Gateway signature mismatch.',
  GATEWAY_DECLINED: 'Payment gateway declined the transaction.',
  AMOUNT_MISMATCH: 'Paid amount does not match the order amount.',
  BANK_REJECT: 'Issuing bank rejected the transfer.',
  USER_CANCEL: 'Cancelled by user.',
};

export default function ResultScreen() {
  const { orderId, status, expiresAt, failureReason, setStatus, reset } = useOrderStore();
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!orderId || status === 'PAID' || status === 'FAILED') return;
    const t = setInterval(async () => {
      try {
        const r = await api.get(`/orders/${orderId}`);
        const s = r.data?.status;
        if (s === 'PAID' || s === 'FAILED') {
          setStatus(s, r.data?.failureReason ?? null);
        }
      } catch {}
      setNow(Date.now());
    }, POLL_MS);
    return () => clearInterval(t);
  }, [orderId, status, setStatus]);

  useEffect(() => {
    if (!expiresAt) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [expiresAt]);

  useEffect(() => {
    if (status === 'PENDING' && expiresAt && now >= expiresAt) {
      setStatus('FAILED', 'MERCHANT_TIMEOUT');
    }
  }, [status, expiresAt, now, setStatus]);

  const remainingMs = expiresAt ? Math.max(0, expiresAt - now) : 0;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const color = status === 'PAID' ? '#22c55e' : status === 'FAILED' ? '#ef4444' : '#22d3ee';

  const onCancel = async () => {
    if (!orderId) return;
    try {
      await api.post(`/orders/${orderId}/cancel`);
    } catch {}
    setStatus('FAILED', 'USER_CANCEL');
  };

  return (
    <View style={styles.root}>
      <Text style={[styles.status, { color }]}>{status}</Text>
      <Text style={styles.id}>{orderId ?? 'no order'}</Text>

      {status === 'PENDING' && (
        <>
          <ActivityIndicator color={color} style={{ marginTop: 16 }} />
          <Text style={styles.countdown}>{remainingSec}s</Text>
          <Text style={styles.hint}>Waiting for merchant confirmation</Text>
          <Pressable style={styles.cancel} onPress={onCancel}>
            <Text style={styles.cancelText}>Cancel</Text>
          </Pressable>
        </>
      )}

      {status === 'FAILED' && failureReason && (
        <Text style={styles.reason}>{REASON_LABEL[failureReason]}</Text>
      )}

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
  countdown: { color: '#22d3ee', fontSize: 36, fontWeight: '800', marginTop: 12 },
  hint: { color: '#64748b', marginTop: 8, fontSize: 12 },
  reason: { color: '#fca5a5', marginTop: 16, fontSize: 14, textAlign: 'center' },
  cancel: { marginTop: 20, paddingVertical: 10, paddingHorizontal: 20, borderRadius: 10, borderWidth: 1, borderColor: '#64748b' },
  cancelText: { color: '#cbd5e1', fontWeight: '600' },
  btn: { backgroundColor: '#22d3ee', padding: 14, borderRadius: 12, marginTop: 24, paddingHorizontal: 24 },
  btnText: { color: '#0f172a', fontWeight: '800' },
});
