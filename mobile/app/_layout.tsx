import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Colors, Gradients } from '../constants/theme';
import { useAuthStore } from '../store/auth';
import { useCallAlerts } from '../services/callAlerts';
import { useScreenTracking } from '../services/screenTracking';
import IncomingCall from '../components/call/IncomingCall';
import HeaderBack from '../components/ui/HeaderBack';

export default function RootLayout() {
  const { user, loadUser, refreshUser } = useAuthStore();
  useCallAlerts(user, refreshUser);
  useScreenTracking();

  useEffect(() => {
    loadUser();
  }, []);

  return (
    <>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          // Solid midpoint of the tab header gradient, so pushed screens match
          headerStyle: { backgroundColor: Gradients.header[1] },
          headerTitleStyle: { fontWeight: '700', color: Colors.onAccent },
          headerTintColor: Colors.onAccent,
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
          name="dealer/[id]"
          options={{ title: 'Dealer Catalogue', headerLeft: () => <HeaderBack /> }}
        />
        <Stack.Screen
          name="my-cars"
          options={{ title: 'My Cars', headerLeft: () => <HeaderBack fallback="/(tabs)/profile" /> }}
        />
        <Stack.Screen
          name="chat/[listingId]/[userId]"
          options={{ title: 'Messages', headerLeft: () => <HeaderBack fallback="/(tabs)/inbox" /> }}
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
      <IncomingCall />
    </>
  );
}
