import { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { BANKS, buildVietQR } from '@/payments/vietqr';
import { useOrderStore } from '@/state/orderStore';

const DEMO_ACCT = '0123456789';
const DEMO_INFO = 'POC VN PAY';

export default function VietQRScreen() {
  const { amount } = useOrderStore();
  const [bin, setBin] = useState(BANKS[0].bin);
  const payload = useMemo(
    () => buildVietQR({ bankBin: bin, accountNumber: DEMO_ACCT, amount, addInfo: DEMO_INFO }),
    [bin, amount],
  );
  const bank = BANKS.find((b) => b.bin === bin)!;

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.qrWrap}>
        <QRCode value={payload} size={240} backgroundColor="#fff" color="#000" />
      </View>
      <Text style={styles.bank}>{bank.name}</Text>
      <Text style={styles.acct}>Account {DEMO_ACCT}</Text>
      <Text style={styles.amount}>{amount.toLocaleString('vi-VN')} VND</Text>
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

      <Text style={styles.section}>Payload</Text>
      <Text style={styles.payload}>{payload}</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0f172a' },
  content: { padding: 20, alignItems: 'center' },
  qrWrap: { backgroundColor: '#fff', padding: 16, borderRadius: 16 },
  bank: { color: '#e2e8f0', fontSize: 18, fontWeight: '700', marginTop: 16 },
  acct: { color: '#94a3b8', fontSize: 14, marginTop: 4 },
  amount: { color: '#22d3ee', fontSize: 28, fontWeight: '800', marginTop: 8 },
  hint: { color: '#64748b', fontSize: 12, marginTop: 8 },
  section: { color: '#94a3b8', alignSelf: 'flex-start', marginTop: 24, marginBottom: 8, fontWeight: '600' },
  banks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignSelf: 'flex-start' },
  chip: { backgroundColor: '#1e293b', paddingVertical: 8, paddingHorizontal: 12, borderRadius: 999 },
  chipActive: { backgroundColor: '#22d3ee' },
  chipText: { color: '#cbd5e1', fontWeight: '600' },
  chipTextActive: { color: '#0f172a' },
  payload: {
    color: '#94a3b8',
    fontSize: 11,
    fontFamily: 'Courier',
    alignSelf: 'flex-start',
  },
});
