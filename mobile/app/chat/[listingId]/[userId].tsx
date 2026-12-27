import { Fragment, useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { isAxiosError } from 'axios';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useHeaderHeight } from '@react-navigation/elements';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BorderRadius, Colors, FontSize, Spacing } from '../../../constants/theme';
import ConversationCar from '../../../components/messages/ConversationCar';
import MessageBox from '../../../components/messages/MessageBox';
import { clock, dayName } from '../../../components/messages/time';
import Avatar from '../../../components/ui/Avatar';
import ScreenBackground from '../../../components/ui/ScreenBackground';
import { getConversation, sendMessage } from '../../../services/api';
import { useRefresh } from '../../../services/useRefresh';
import { useAuthStore } from '../../../store/auth';
import { useInboxStore } from '../../../store/inbox';
import { ChatMessage, ConversationDetail } from '../../../types/car';

const REFRESH_MS = 5000;

/** Adds messages to the ones on screen, oldest first and without repeats. */
function merge(shown: ChatMessage[], more: ChatMessage[]) {
  const all = new Map([...shown, ...more].map((m) => [m.id, m]));
  if (all.size === shown.length) return shown;
  return [...all.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export default function ChatScreen() {
  const { listingId, userId } = useLocalSearchParams<{ listingId: string; userId: string }>();
  const [info, setInfo] = useState<Omit<ConversationDetail, 'messages' | 'hasMore'> | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState('');
  const myId = useAuthStore((s) => s.user?.id);
  const refreshUnread = useInboxStore((s) => s.refreshUnread);

  const list = useRef<ScrollView>(null);
  const loaded = useRef(false);
  /** Follow new messages, unless they scrolled up to read old ones */
  const atEnd = useRef(true);
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();

  const load = useCallback(async () => {
    try {
      const { messages: latest, hasMore, ...rest } = await getConversation(listingId, userId);
      setInfo(rest);
      setMessages((shown) => merge(shown, latest));
      // Later checks only see the newest page, not how far back we have gone
      if (!loaded.current) setHasOlder(hasMore);
      loaded.current = true;
      setError('');
      refreshUnread();
    } catch (err) {
      const missing = isAxiosError(err) && err.response?.status === 404;
      setError(missing ? 'This conversation is no longer available.' : 'Could not load. Check your connection.');
    }
  }, [listingId, userId, refreshUnread]);

  useRefresh(load, REFRESH_MS);

  const loadOlder = async () => {
    setLoadingOlder(true);
    try {
      const older = await getConversation(listingId, userId, messages[0].id);
      atEnd.current = false;
      setMessages((shown) => merge(shown, older.messages));
      setHasOlder(older.hasMore);
    } catch {
      // The button stays, to try again
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleSend = async (content: string) => {
    const message = await sendMessage({ listingId, receiverId: userId, content });
    atEnd.current = true;
    setMessages((shown) => merge(shown, [message]));
  };

  const person = info?.person;
  const title = person && (
    <View style={styles.person}>
      <Avatar name={person.fullName} url={person.avatarUrl} size={34} />
      <Text style={styles.personName} numberOfLines={1}>{person.fullName}</Text>
    </View>
  );

  return (
    <ScreenBackground>
      <Stack.Screen options={{ headerTitle: () => title ?? null }} />

      {!info ? (
        <View style={styles.center}>
          {error ? (
            <>
              <Text style={styles.note}>{error}</Text>
              <TouchableOpacity onPress={load} accessibilityRole="button" hitSlop={8}>
                <Text style={styles.action}>Try again</Text>
              </TouchableOpacity>
            </>
          ) : (
            <ActivityIndicator size="large" color={Colors.accent} />
          )}
        </View>
      ) : (
        <KeyboardAvoidingView
          style={styles.fill}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={headerHeight}
        >
          <ConversationCar car={info.car} />

          <ScrollView
            ref={list}
            style={styles.fill}
            contentContainerStyle={styles.messages}
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={100}
            onScroll={({ nativeEvent: { contentOffset, contentSize, layoutMeasurement } }) => {
              atEnd.current = contentSize.height - contentOffset.y - layoutMeasurement.height < 60;
            }}
            onContentSizeChange={() => atEnd.current && list.current?.scrollToEnd({ animated: false })}
            // The keyboard opening makes the list shorter
            onLayout={() => atEnd.current && list.current?.scrollToEnd({ animated: false })}
          >
            {hasOlder && (
              <TouchableOpacity onPress={loadOlder} disabled={loadingOlder} style={styles.older} accessibilityRole="button">
                <Text style={styles.action}>{loadingOlder ? 'Loading...' : 'Show older messages'}</Text>
              </TouchableOpacity>
            )}
            {messages.map((m, i) => {
              const mine = m.senderId === myId;
              const day = dayName(m.createdAt);
              const newDay = i === 0 || dayName(messages[i - 1].createdAt) !== day;
              return (
                <Fragment key={m.id}>
                  {newDay && <Text style={styles.day}>{day}</Text>}
                  <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
                    <Text style={[styles.text, mine && styles.textMine]} selectable>{m.content}</Text>
                    <Text style={[styles.time, mine && styles.timeMine]}>{clock(m.createdAt)}</Text>
                  </View>
                </Fragment>
              );
            })}
          </ScrollView>

          <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, Spacing.sm) }]}>
            {!!error && <Text style={styles.offline}>{error}</Text>}
            {info.cannotReply ? (
              <Text style={styles.note}>{info.cannotReply}</Text>
            ) : (
              <MessageBox placeholder="Type a message" label={`Message to ${info.person.fullName}`} onSend={handleSend} />
            )}
          </View>
        </KeyboardAvoidingView>
      )}
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.sm, padding: Spacing.lg },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  personName: { flexShrink: 1, color: Colors.onAccent, fontSize: FontSize.lg, fontWeight: '700' },

  messages: { flexGrow: 1, justifyContent: 'flex-end', padding: Spacing.md, gap: 6 },
  older: { alignSelf: 'center', paddingVertical: Spacing.sm },
  action: { color: Colors.accent, fontSize: FontSize.sm, fontWeight: '700' },
  day: {
    alignSelf: 'center',
    marginVertical: Spacing.sm,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
    backgroundColor: Colors.surfaceSunken,
    color: Colors.textMuted,
    fontSize: FontSize.xs,
    fontWeight: '600',
  },
  bubble: { maxWidth: '80%', paddingHorizontal: 14, paddingTop: 9, paddingBottom: 7, borderRadius: 18 },
  theirs: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    borderBottomLeftRadius: 5,
  },
  mine: { alignSelf: 'flex-end', backgroundColor: Colors.accent, borderBottomRightRadius: 5 },
  text: { color: Colors.text, fontSize: FontSize.md, lineHeight: 21 },
  textMine: { color: Colors.onAccent },
  time: { color: Colors.textDim, fontSize: FontSize.xs, alignSelf: 'flex-end', marginTop: 2 },
  timeMine: { color: 'rgba(255,255,255,0.8)' },

  bottom: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    backgroundColor: Colors.background,
  },
  note: { color: Colors.textMuted, fontSize: FontSize.sm, textAlign: 'center', paddingVertical: Spacing.sm },
  offline: { color: Colors.error, fontSize: FontSize.sm, textAlign: 'center', marginBottom: Spacing.sm },
});
