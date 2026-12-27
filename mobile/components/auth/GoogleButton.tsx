import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { GOOGLE_CLIENT_ID } from '../../constants/config';
import { Colors, FontSize } from '../../constants/theme';

export interface GoogleButtonProps {
  onCredential: (credential: string) => void;
  onError: (message: string) => void;
}

export const googleAvailable = !!GOOGLE_CLIENT_ID;

let script: Promise<void> | null = null;

function loadGoogle() {
  script ??= new Promise<void>((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = 'https://accounts.google.com/gsi/client';
    tag.async = true;
    tag.onload = () => resolve();
    tag.onerror = () => {
      script = null;
      tag.remove();
      reject(new Error('Google did not load'));
    };
    document.head.appendChild(tag);
  });
  return script;
}

/** Google draws this button itself; on the web it allows no other. */
export default function GoogleButton({ onCredential }: GoogleButtonProps) {
  const holder = useRef<View>(null);
  const latest = useRef(onCredential);
  latest.current = onCredential;
  const [width, setWidth] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!width) return;
    let gone = false;
    loadGoogle()
      .then(() => {
        const el = holder.current as unknown as HTMLElement | null;
        if (gone || !el) return;
        const { id } = (window as any).google.accounts;
        id.initialize({
          client_id: GOOGLE_CLIENT_ID,
          callback: (res: { credential: string }) => latest.current(res.credential),
        });
        el.replaceChildren();
        id.renderButton(el, {
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          logo_alignment: 'center',
          // The widest Google allows is 400
          width: Math.min(Math.floor(width), 400),
        });
      })
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
    };
  }, [width]);

  if (failed) return <Text style={styles.failed}>Google sign-in could not load.</Text>;
  return (
    <View style={styles.row} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <View ref={holder} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { minHeight: 44, alignItems: 'center' },
  failed: { color: Colors.textMuted, fontSize: FontSize.sm, textAlign: 'center' },
});
