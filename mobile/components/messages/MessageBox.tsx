import { useState } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { isAxiosError } from 'axios';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Elevation, FontSize, Spacing } from '../../constants/theme';

interface Props {
  placeholder: string;
  label: string;
  /** Rejects if the message was not sent; the text is then kept */
  onSend: (text: string) => Promise<void>;
  onEdit?: () => void;
}

/** Where a message is typed and sent. */
export default function MessageBox({ placeholder, label, onSend, onEdit }: Props) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [typing, setTyping] = useState(false);
  const [error, setError] = useState('');
  const ready = !!text.trim() && !sending;

  const send = async () => {
    if (!ready) return;
    setSending(true);
    setError('');
    try {
      await onSend(text.trim());
      setText('');
    } catch (err) {
      const reason = isAxiosError(err) && err.response?.data?.error;
      setError(typeof reason === 'string' ? reason : 'Message not sent. Please try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <View>
      <View style={[styles.box, typing && styles.boxActive]}>
        <TextInput
          style={[styles.input, webInput]}
          placeholder={placeholder}
          placeholderTextColor={Colors.textDim}
          value={text}
          onChangeText={(next) => {
            setText(next);
            setError('');
            onEdit?.();
          }}
          onFocus={() => setTyping(true)}
          onBlur={() => setTyping(false)}
          accessibilityLabel={label}
          maxLength={500}
          multiline
          numberOfLines={Platform.OS === 'web' ? 1 : undefined}
        />
        <TouchableOpacity
          style={[styles.send, !ready && styles.sendOff]}
          onPress={send}
          disabled={!ready}
          accessibilityRole="button"
          accessibilityLabel="Send message"
        >
          {sending
            ? <ActivityIndicator size="small" color={Colors.onAccent} />
            : <Ionicons name="send" size={17} color={Colors.onAccent} />}
        </TouchableOpacity>
      </View>
      {!!error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
    </View>
  );
}

// The border of the box shows focus instead of the browser's own outline,
// and the field grows with the text as it already does on phones
const webInput = Platform.OS === 'web' ? ({ outlineStyle: 'none', fieldSizing: 'content' } as object) : null;

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
    backgroundColor: Colors.surface,
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: Colors.borderStrong,
    paddingLeft: 18,
    paddingRight: 5,
    paddingVertical: 5,
    ...Elevation.sm,
  },
  boxActive: { borderColor: Colors.accent },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 40,
    maxHeight: 120,
    color: Colors.text,
    fontSize: FontSize.md,
    lineHeight: 20,
    paddingHorizontal: 0,
    paddingVertical: 10,
    textAlignVertical: 'center',
  },
  send: {
    backgroundColor: Colors.accent,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendOff: { opacity: 0.4 },
  error: { color: Colors.error, fontSize: FontSize.sm, fontWeight: '600', marginTop: Spacing.sm, marginLeft: 18 },
});
