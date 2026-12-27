import { useEffect } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { Tabs } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontSize, Gradients, Spacing } from '../../constants/theme';
import HeaderBack from '../../components/ui/HeaderBack';
import { useAuthStore } from '../../store/auth';
import { useInboxStore } from '../../store/inbox';

function FeedTitle() {
  const user = useAuthStore((s) => s.user);
  const place = [user?.lga, user?.state].filter(Boolean).join(', ');

  return (
    <View>
      <Text style={styles.brand}>CarBank</Text>
      {!!place && (
        <View style={styles.placeRow}>
          <Ionicons name="location" size={12} color="#6EE7B7" />
          <Text style={styles.place} numberOfLines={1}>{place}</Text>
        </View>
      )}
    </View>
  );
}

const UNREAD_MS = 30000;

export default function TabsLayout() {
  const { unread, setUnread, refreshUnread } = useInboxStore();

  useEffect(() => {
    refreshUnread();
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') refreshUnread();
    }, UNREAD_MS);
    return () => {
      clearInterval(timer);
      // Signed out: the next person has their own messages
      setUnread(0);
    };
  }, [refreshUnread, setUnread]);

  return (
    <Tabs
      // Back returns to the tab you came from, not always the feed
      backBehavior="history"
      screenOptions={{
        tabBarStyle: {
          backgroundColor: Colors.surface,
          borderTopColor: Colors.border,
          height: 60,
          paddingBottom: 8,
        },
        tabBarActiveTintColor: Colors.accent,
        tabBarInactiveTintColor: Colors.textDim,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        headerBackground: () => (
          <LinearGradient
            colors={Gradients.header}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        ),
        headerLeft: () => <HeaderBack />,
        headerLeftContainerStyle: { paddingLeft: Spacing.sm },
        headerTitleAlign: 'left',
        headerTitleStyle: { fontWeight: '700', color: Colors.onAccent },
        headerTintColor: Colors.onAccent,
        headerShadowVisible: false,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Browse',
          // Home screen: there is nothing to go back to
          headerLeft: undefined,
          headerLeftContainerStyle: undefined,
          headerTitle: () => <FeedTitle />,
          tabBarLabel: 'Feed',
          tabBarIcon: ({ color, size }) => <Ionicons name="play-circle" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: 'Search',
          tabBarIcon: ({ color, size }) => <Ionicons name="search" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="sell"
        options={{
          title: 'Sell',
          tabBarIcon: ({ color, size }) => <Ionicons name="add-circle" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="inbox"
        options={{
          title: 'Inbox',
          tabBarBadge: unread ? (unread > 99 ? '99+' : unread) : undefined,
          tabBarBadgeStyle: { backgroundColor: Colors.error, color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
          tabBarIcon: ({ color, size }) => <Ionicons name="chatbubbles" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => <Ionicons name="person" size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  brand: { color: Colors.onAccent, fontSize: FontSize.xl, fontWeight: '800', letterSpacing: -0.5 },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  place: { color: 'rgba(255,255,255,0.82)', fontSize: FontSize.sm },
});
