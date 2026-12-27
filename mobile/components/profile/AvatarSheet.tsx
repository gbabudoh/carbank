import { useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontSize, Spacing } from '../../constants/theme';
import { AvatarFit, removeAvatar, saveAvatar } from '../../services/api';
import { User } from '../../types/car';
import Avatar from '../ui/Avatar';
import BottomSheet from '../ui/BottomSheet';
import Chip from '../ui/Chip';
import GradientButton from '../ui/GradientButton';

const SIZE = 168;
const LIMIT_MB = 10;

interface Props {
  user: User;
  visible: boolean;
  onClose: () => void;
  onChanged: (avatarUrl: string | null) => void;
}

/** Choose, preview and save a profile picture or logo. */
export default function AvatarSheet({ user, visible, onClose, onChanged }: Props) {
  const isDealer = user.tier !== 'BASIC';
  const [picked, setPicked] = useState<string | null>(null);
  // Logos usually must not be trimmed; photos look better filling the circle
  const [fit, setFit] = useState<AvatarFit>(isDealer ? 'contain' : 'cover');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const close = () => {
    if (busy) return;
    setPicked(null);
    setError('');
    onClose();
  };

  const choose = async () => {
    setError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
      if (!result.canceled) setPicked(result.assets[0].uri);
    } catch {
      setError('Could not open your pictures. Please try again.');
    }
  };

  const run = async (work: () => Promise<string | null>) => {
    setBusy(true);
    setError('');
    try {
      onChanged(await work());
      setPicked(null);
      onClose();
    } catch (err: any) {
      setError(err?.response?.data?.error ?? 'Something went wrong. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    const picture = await (await fetch(picked!)).blob();
    if (picture.size > LIMIT_MB * 1024 * 1024) {
      setError(`That picture is too big. The limit is ${LIMIT_MB} MB.`);
      return;
    }
    await run(() => saveAvatar(picture, fit));
  };

  return (
    <BottomSheet visible={visible} title={isDealer ? 'Picture or logo' : 'Profile picture'} onClose={close}>
      <View style={styles.content}>
        {picked ? (
          <View style={styles.preview}>
            <Image
              source={{ uri: picked }}
              style={fit === 'cover' ? styles.fill : styles.whole}
              resizeMode={fit}
              onError={() => { setPicked(null); setError('We could not read that picture. Please use a JPG or PNG.'); }}
              accessibilityLabel="Preview of your picture"
            />
          </View>
        ) : (
          <Avatar name={user.fullName} url={user.avatarUrl} size={SIZE} />
        )}

        {picked ? (
          <View style={styles.choices}>
            <Chip label="Fill the circle" selected={fit === 'cover'} onPress={() => setFit('cover')} />
            <Chip label="Show all of it" selected={fit === 'contain'} onPress={() => setFit('contain')} />
          </View>
        ) : (
          <Text style={styles.hint}>
            Buyers and sellers see this on your cars. A clear photo or logo helps people trust you.
          </Text>
        )}

        {!!error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}

        {picked ? (
          <>
            <GradientButton label="Save picture" onPress={save} loading={busy} style={styles.button} />
            <TouchableOpacity style={styles.link} onPress={choose} disabled={busy} accessibilityRole="button">
              <Text style={styles.linkText}>Choose a different one</Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <GradientButton
              label={user.avatarUrl ? 'Change picture' : 'Choose a picture'}
              icon={<Ionicons name="image" size={18} color={Colors.onAccent} />}
              onPress={choose}
              disabled={busy}
              style={styles.button}
            />
            {!!user.avatarUrl && (
              <TouchableOpacity
                style={styles.link}
                onPress={() => run(removeAvatar)}
                disabled={busy}
                accessibilityRole="button"
              >
                <Text style={[styles.linkText, styles.remove]}>{busy ? 'Removing…' : 'Remove picture'}</Text>
              </TouchableOpacity>
            )}
          </>
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { alignItems: 'center', gap: Spacing.md, paddingBottom: Spacing.sm },
  preview: {
    width: SIZE, height: SIZE, borderRadius: SIZE / 2, overflow: 'hidden',
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: Colors.borderStrong,
  },
  fill: { width: '100%', height: '100%' },
  // The same margin the server leaves around a logo
  whole: { width: '72.6%', height: '72.6%' },
  choices: { flexDirection: 'row', gap: Spacing.sm },
  hint: { color: Colors.textMuted, fontSize: FontSize.sm, textAlign: 'center', lineHeight: 19, maxWidth: 300 },
  error: { color: Colors.error, fontSize: FontSize.sm, fontWeight: '600', textAlign: 'center' },
  button: { alignSelf: 'stretch' },
  link: { minHeight: 44, justifyContent: 'center', paddingHorizontal: Spacing.md },
  linkText: { color: Colors.accent, fontSize: FontSize.md, fontWeight: '700' },
  remove: { color: Colors.error },
});
