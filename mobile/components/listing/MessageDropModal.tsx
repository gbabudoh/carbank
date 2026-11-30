import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, Modal, StyleSheet, Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, FontSize, BorderRadius } from '../../constants/theme';
import { sendMessage } from '../../services/api';

interface Props {
  visible: boolean;
  onClose: () => void;
  listingId: string;
  receiverId: string;
  carTitle: string;
}

const QUICK_MESSAGES = [
  'Is this car still available?',
  'What is the last price?',
  'Can I schedule a video inspection?',
  'Is the AC working well?',
];

export default function MessageDropModal({ visible, onClose, listingId, receiverId, carTitle }: Props) {
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const handleSend = async (text: string) => {
    setSending(true);
    try {
      await sendMessage({ listingId, receiverId, content: text });
      Alert.alert('Sent!', 'Your message was delivered.');
      setMessage('');
      onClose();
    } catch {
      Alert.alert('Error', 'Failed to send');
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>Message about {carTitle}</Text>
            <TouchableOpacity onPress={onClose}>
              <Ionicons name="close" size={24} color={Colors.textMuted} />
            </TouchableOpacity>
          </View>

          {QUICK_MESSAGES.map((q) => (
            <TouchableOpacity key={q} style={styles.quickBtn} onPress={() => handleSend(q)} disabled={sending}>
              <Text style={styles.quickText}>{q}</Text>
            </TouchableOpacity>
          ))}

          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              placeholder="Or type a custom message..."
              placeholderTextColor={Colors.textDim}
              value={message}
              onChangeText={setMessage}
            />
            <TouchableOpacity
              style={styles.sendBtn}
              onPress={() => message.trim() && handleSend(message)}
              disabled={sending || !message.trim()}
            >
              <Ionicons name="send" size={18} color={Colors.background} />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: Colors.overlay, justifyContent: 'flex-end' },
  sheet: { backgroundColor: Colors.surface, borderTopLeftRadius: BorderRadius.xl, borderTopRightRadius: BorderRadius.xl, padding: Spacing.lg },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.md },
  title: { color: Colors.text, fontSize: FontSize.lg, fontWeight: '700' },
  quickBtn: {
    backgroundColor: Colors.background,
    paddingVertical: 12,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
    marginBottom: Spacing.sm,
  },
  quickText: { color: Colors.text, fontSize: FontSize.md },
  inputRow: { flexDirection: 'row', marginTop: Spacing.sm, gap: Spacing.sm },
  input: {
    flex: 1,
    backgroundColor: Colors.background,
    color: Colors.text,
    fontSize: FontSize.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
  },
  sendBtn: { backgroundColor: Colors.accent, width: 44, height: 44, borderRadius: BorderRadius.md, justifyContent: 'center', alignItems: 'center' },
});
