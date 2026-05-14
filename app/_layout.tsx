import { Stack } from 'expo-router';

export default function RootLayout() {
  return (
    <Stack screenOptions={{ headerStyle: { backgroundColor: '#0f172a' }, headerTintColor: '#fff' }}>
      <Stack.Screen name="index" options={{ title: 'VN Payments POC' }} />
      <Stack.Screen name="vietqr" options={{ title: 'VietQR' }} />
      <Stack.Screen name="pay/[method]" options={{ title: 'Pay' }} />
      <Stack.Screen name="result" options={{ title: 'Result' }} />
    </Stack>
  );
}
