import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontSize, Spacing } from '../../constants/theme';
import ConversationRow from '../../components/messages/ConversationRow';
import ScreenBackground from '../../components/ui/ScreenBackground';
import { getConversations } from '../../services/api';
import { useRefresh } from '../../services/useRefresh';
import { useAuthStore } from '../../store/auth';
import { useInboxStore } from '../../store/inbox';
import { Conversation } from '../../types/car';

const REFRESH_MS = 15000;

export default function InboxScreen() {
  const [conversations, setConversations] = useState<Conversation[] | null>(null);
  const [failed, setFailed] = useState(false);
  const myId = useAuthStore((s) => s.user?.id);
  const setUnread = useInboxStore((s) => s.setUnread);

  const load = useCallback(async () => {
    try {
      const data = await getConversations();
      setConversations(data);
      setUnread(data.filter((c) => c.unread > 0).length);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [setUnread]);

  useRefresh(load, REFRESH_MS);

  if (!conversations) {
    return (
      <ScreenBackground>
        <View style={styles.center}>
          {failed ? (
            <>
              <Text style={styles.hint}>Could not load your messages. Check your connection.</Text>
              <TouchableOpacity onPress={load} accessibilityRole="button" hitSlop={8}>
                <Text style={styles.retry}>Try again</Text>
              </TouchableOpacity>
            </>
          ) : (
            <ActivityIndicator size="large" color={Colors.accent} />
          )}
        </View>
      </ScreenBackground>
    );
  }

  return (
    <ScreenBackground>
      <FlatList
        data={conversations}
        keyExtractor={(c) => `${c.car.id}:${c.person.id}`}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => <ConversationRow item={item} myId={myId} />}
        ListEmptyComponent={
          <View style={styles.center}>
            <View style={styles.emptyIcon}>
              <Ionicons name="chatbubbles-outline" size={44} color={Colors.accent} />
            </View>
            <Text style={styles.emptyText}>No messages yet</Text>
            <Text style={styles.hint}>When you message a seller, or a buyer asks about your car, it shows here.</Text>
          </View>
        }
      />
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: Spacing.sm, padding: Spacing.lg },
  list: { flexGrow: 1, padding: Spacing.md },
  emptyIcon: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: Colors.accentTint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  emptyText: { color: Colors.text, fontSize: FontSize.lg, fontWeight: '700' },
  hint: { color: Colors.textMuted, fontSize: FontSize.sm, textAlign: 'center', maxWidth: 280, lineHeight: 19 },
  retry: { color: Colors.accent, fontSize: FontSize.md, fontWeight: '700' },
});
