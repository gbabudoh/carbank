import { useEffect, useState, useCallback } from 'react';
import {
  View, Text, FlatList, TouchableOpacity, StyleSheet, ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Elevation, Spacing, FontSize, BorderRadius } from '../../constants/theme';
import ScreenBackground from '../../components/ui/ScreenBackground';
import { getInbox, markMessageRead } from '../../services/api';
import { MessageDrop } from '../../types/car';

export default function InboxScreen() {
  const [messages, setMessages] = useState<MessageDrop[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const data = await getInbox();
      setMessages(data);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  if (loading) {
    return (
      <ScreenBackground>
        <View style={styles.center}><ActivityIndicator size="large" color={Colors.accent} /></View>
      </ScreenBackground>
    );
  }

  if (messages.length === 0) {
    return (
      <ScreenBackground>
        <View style={styles.center}>
          <View style={styles.emptyIcon}>
            <Ionicons name="chatbubbles-outline" size={44} color={Colors.accent} />
          </View>
          <Text style={styles.emptyText}>No messages yet</Text>
        </View>
      </ScreenBackground>
    );
  }

  return (
    <ScreenBackground>
      <FlatList
        data={messages}
        keyExtractor={(m) => m.id}
        style={styles.list}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={[styles.card, !item.isRead && styles.unread]}
            activeOpacity={0.85}
            onPress={() => {
              if (!item.isRead) markMessageRead(item.id).catch(() => {});
              router.push(`/listing/${item.listingId}`);
            }}
          >
            <View style={styles.cardHeader}>
              <View style={styles.senderRow}>
                {!item.isRead && <View style={styles.unreadDot} />}
                <Text style={styles.senderName}>{item.sender?.fullName}</Text>
              </View>
              {item.listing && (
                <Text style={styles.carInfo}>
                  {item.listing.year} {item.listing.make} {item.listing.model}
                </Text>
              )}
            </View>
            <Text style={styles.content} numberOfLines={2}>{item.content}</Text>
            <Text style={styles.time}>{new Date(item.createdAt).toLocaleDateString()}</Text>
          </TouchableOpacity>
        )}
      />
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  emptyIcon: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: Colors.accentTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  emptyText: { color: Colors.text, fontSize: FontSize.lg, fontWeight: '700', marginTop: Spacing.xs },
  list: { flex: 1, paddingHorizontal: Spacing.md, paddingTop: Spacing.md },
  card: {
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.hairline,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    ...Elevation.sm,
  },
  unread: { borderLeftWidth: 3, borderLeftColor: Colors.accent },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.xs },
  senderRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.xs },
  unreadDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: Colors.accent },
  senderName: { color: Colors.text, fontWeight: '700', fontSize: FontSize.md },
  carInfo: { color: Colors.textMuted, fontSize: FontSize.sm },
  content: { color: Colors.textMuted, fontSize: FontSize.sm, lineHeight: 20 },
  time: { color: Colors.textDim, fontSize: FontSize.xs, marginTop: Spacing.xs },
});
