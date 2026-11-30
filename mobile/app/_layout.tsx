import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Colors } from '../constants/theme';
import { useAuthStore } from '../store/auth';
import HeaderBack from '../components/ui/HeaderBack';

export default function RootLayout() {
  const loadUser = useAuthStore((s) => s.loadUser);

  useEffect(() => {
    loadUser();
  }, []);

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          // Matches the canvas gradient's first stop so headers blend
          // into the page rather than banding against it.
          headerStyle: { backgroundColor: '#FFFFFF' },
          headerTitleStyle: { fontWeight: '700', color: Colors.text },
          headerTintColor: Colors.accent,
          contentStyle: { backgroundColor: Colors.background },
          headerShadowVisible: false,
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="listing/[id]"
          options={{
            title: 'Car Details',
            presentation: 'card',
            headerLeft: () => <HeaderBack />,
          }}
        />
        <Stack.Screen
          name="call/[roomId]"
          options={{ title: 'Video Call', presentation: 'fullScreenModal', headerShown: false }}
        />
        <Stack.Screen
          name="payment"
          options={{
            title: 'Payment',
            presentation: 'modal',
            headerLeft: () => <HeaderBack />,
          }}
        />
      </Stack>
    </>
  );
}
