import { useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, ScrollView } from 'react-native';
import { router } from 'expo-router';
import { useOrderStore, type Method } from '@/state/orderStore';

const METHODS: { id: Method; label: string; sub: string }[] = [
  { id: 'vietqr', label: 'VietQR', sub: 'Bank QR transfer (NAPAS 247)' },
  { id: 'momo', label: 'MoMo', sub: 'E-wallet deeplink' },
  { id: 'zalopay', label: 'ZaloPay', sub: 'E-wallet deeplink' },
];

export default function Home() {
  const { amount, method, setAmount, setMethod } = useOrderStore();
  const [raw, setRaw] = useState(String(amount));

  const proceed = () => {
    const a = Math.max(1000, Math.round(Number(raw) || 0));
    setAmount(a);
    if (method === 'vietqr') router.push('/vietqr');
    else router.push(`/pay/${method}`);
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.label}>Amount (VND)</Text>
      <TextInput
        style={styles.input}
        keyboardType="number-pad"
        value={raw}
        onChangeText={setRaw}
        placeholder="50000"
        placeholderTextColor="#64748b"
      />

      <Text style={[styles.label, { marginTop: 24 }]}>Method</Text>
      {METHODS.map((m) => {
        const active = method === m.id;
        return (
          <Pressable
            key={m.id}
            style={[styles.row, active && styles.rowActive]}
            onPress={() => setMethod(m.id)}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.rowTitle, active && styles.rowTitleActive]}>{m.label}</Text>
              <Text style={styles.rowSub}>{m.sub}</Text>
            </View>
            <View style={[styles.dot, active && styles.dotActive]} />
          </Pressable>
        );
      })}

      <Pressable style={styles.cta} onPress={proceed}>
        <Text style={styles.ctaText}>Continue</Text>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0f172a' },
  content: { padding: 20 },
  label: { color: '#94a3b8', fontSize: 13, fontWeight: '600', marginBottom: 8 },
  input: {
    backgroundColor: '#1e293b',
    color: '#fff',
    borderRadius: 12,
    padding: 16,
    fontSize: 24,
    fontWeight: '700',
  },
  row: {
    backgroundColor: '#1e293b',
    borderRadius: 12,
    padding: 16,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
  },
  rowActive: { borderColor: '#22d3ee' },
  rowTitle: { color: '#e2e8f0', fontSize: 16, fontWeight: '700' },
  rowTitleActive: { color: '#22d3ee' },
  rowSub: { color: '#64748b', fontSize: 12, marginTop: 2 },
  dot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: '#475569',
  },
  dotActive: { backgroundColor: '#22d3ee', borderColor: '#22d3ee' },
  cta: {
    backgroundColor: '#22d3ee',
    padding: 16,
    borderRadius: 12,
    marginTop: 24,
    alignItems: 'center',
  },
  ctaText: { color: '#0f172a', fontSize: 16, fontWeight: '800' },
});
