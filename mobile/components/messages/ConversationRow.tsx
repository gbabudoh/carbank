import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { BorderRadius, Colors, Elevation, FontSize, Gradients, Spacing } from '../../constants/theme';
import { VIDEO_ASPECT } from '../../constants/video';
import { Conversation, carTitle } from '../../types/car';
import CarThumb from '../listing/CarThumb';
import { shortTime } from './time';

/** One person asking about one car, in the inbox. */
export default function ConversationRow({ item, myId }: { item: Conversation; myId?: string }) {
  const { car, person, lastMessage, unread } = item;
  const isNew = unread > 0;
  const mine = lastMessage.senderId === myId;

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.85}
      onPress={() => router.push(`/chat/${car.id}/${person.id}`)}
      accessibilityRole="link"
      accessibilityLabel={`${person.fullName}, about ${carTitle(car)}${isNew ? `, ${unread} new` : ''}`}
    >
      <View style={styles.picture}>
        <CarThumb videoUrl={car.exteriorVideoUrl} />
      </View>

      <View style={styles.body}>
        <View style={styles.line}>
          <Text style={[styles.name, isNew && styles.nameNew]} numberOfLines={1}>{person.fullName}</Text>
          <Text style={[styles.time, isNew && styles.timeNew]}>{shortTime(lastMessage.createdAt)}</Text>
        </View>
        <Text style={styles.car} numberOfLines={1}>{carTitle(car)}</Text>
        <View style={styles.line}>
          <Text style={[styles.text, isNew && styles.textNew]} numberOfLines={1}>
            {mine && 'You: '}{lastMessage.content}
          </Text>
          {isNew && (
            <View style={styles.count}>
              <Text style={styles.countText}>{unread > 99 ? '99+' : unread}</Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    marginBottom: 10,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.hairline,
    backgroundColor: Colors.surface,
    ...Elevation.sm,
  },
  picture: {
    width: 104,
    aspectRatio: VIDEO_ASPECT,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: Gradients.auth[0],
  },
  body: { flex: 1, minWidth: 0, gap: 2 },
  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  name: { flex: 1, color: Colors.text, fontSize: FontSize.md, fontWeight: '600' },
  nameNew: { fontWeight: '800' },
  time: { color: Colors.textDim, fontSize: FontSize.xs },
  timeNew: { color: Colors.accent, fontWeight: '700' },
  car: { color: Colors.accent, fontSize: FontSize.sm, fontWeight: '600' },
  text: { flex: 1, color: Colors.textMuted, fontSize: FontSize.sm, lineHeight: 20 },
  textNew: { color: Colors.text, fontWeight: '700' },
  count: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.accent,
  },
  countText: { color: Colors.onAccent, fontSize: FontSize.xs, fontWeight: '800' },
});
