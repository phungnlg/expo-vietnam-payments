import { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { router } from 'expo-router';
import { BANKS, buildVietQR, createVietQROrder } from '@/payments/vietqr';
import { useOrderStore } from '@/state/orderStore';

export default function VietQRScreen() {
  const { amount, setOrder } = useOrderStore();
  const [bin, setBin] = useState(BANKS[0].bin);
  const [order, setLocalOrder] = useState<{ orderId: string; accountNumber: string; addInfo: string; expiresAt: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await createVietQROrder(amount);
        if (cancelled) return;
        setLocalOrder({ orderId: r.orderId, accountNumber: r.accountNumber, addInfo: r.addInfo, expiresAt: r.expiresAt });
        setOrder(r.orderId, 'PENDING', r.expiresAt);
      } catch (e: any) {
        if (!cancelled) setError(e?.message ?? 'create_failed');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [amount, setOrder]);

  const payload = useMemo(() => {
    if (!order) return '';
    return buildVietQR({ bankBin: bin, accountNumber: order.accountNumber, amount, addInfo: order.addInfo });
  }, [bin, amount, order]);

  const bank = BANKS.find((b) => b.bin === bin)!;

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.err}>Error: {error}</Text>
        <Pressable style={styles.btn} onPress={() => router.back()}>
          <Text style={styles.btnText}>Back</Text>
        </Pressable>
      </View>
    );
  }

  if (!order) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#22d3ee" size="large" />
        <Text style={styles.hint}>Creating order...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.qrWrap}>
        <QRCode value={payload} size={240} backgroundColor="#fff" color="#000" />
      </View>
      <Text style={styles.bank}>{bank.name}</Text>
      <Text style={styles.acct}>Account {order.accountNumber}</Text>
      <Text style={styles.amount}>{amount.toLocaleString('vi-VN')} VND</Text>
      <Text style={styles.hint}>Add note: {order.addInfo}</Text>
      <Text style={styles.hint}>Scan with any bank app supporting NAPAS 247</Text>

      <Text style={styles.section}>Bank</Text>
      <View style={styles.banks}>
        {BANKS.map((b) => {
          const active = b.bin === bin;
          return (
            <Pressable
              key={b.bin}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => setBin(b.bin)}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{b.shortName}</Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable style={styles.cta} onPress={() => router.replace('/result')}>
        <Text style={styles.ctaText}>I've paid - check status</Text>
      </Pressable>

      <Text style={styles.section}>Payload</Text>
      <Text style={styles.payload}>{payload}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0f172a' },
  center: { flex: 1, backgroundColor: '#0f172a', alignItems: 'center', justifyContent: 'center', padding: 20 },
  content: { padding: 20, alignItems: 'center' },
  qrWrap: { backgroundColor: '#fff', padding: 16, borderRadius: 16 },
  bank: { color: '#e2e8f0', fontSize: 18, fontWeight: '700', marginTop: 16 },
  acct: { color: '#94a3b8', fontSize: 14, marginTop: 4 },
  amount: { color: '#22d3ee', fontSize: 28, fontWeight: '800', marginTop: 8 },
  hint: { color: '#64748b', fontSize: 12, marginTop: 8 },
  err: { color: '#ef4444', fontSize: 16, marginBottom: 16 },
  section: { color: '#94a3b8', alignSelf: 'flex-start', marginTop: 24, marginBottom: 8, fontWeight: '600' },
  banks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignSelf: 'flex-start' },
  chip: { backgroundColor: '#1e293b', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999 },
  chipActive: { backgroundColor: '#22d3ee' },
  chipText: { color: '#cbd5e1', fontWeight: '600' },
  chipTextActive: { color: '#0f172a' },
  cta: { backgroundColor: '#22d3ee', paddingVertical: 14, paddingHorizontal: 24, borderRadius: 12, marginTop: 24 },
  ctaText: { color: '#0f172a', fontWeight: '800' },
  btn: { backgroundColor: '#22d3ee', padding: 14, borderRadius: 12, marginTop: 24 },
  btnText: { color: '#0f172a', fontWeight: '800' },
  payload: {
    color: '#94a3b8',
    fontSize: 11,
    fontFamily: 'Courier',
    alignSelf: 'flex-start',
  },
});
