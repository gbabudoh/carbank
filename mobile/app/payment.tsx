import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  ActivityIndicator,
  StyleSheet,
  TouchableOpacity,
  Platform,
  Linking,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { useLocalSearchParams, router } from 'expo-router';
import { Colors, Spacing, FontSize, BorderRadius } from '../constants/theme';
import { goBack } from '../components/ui/HeaderBack';
import { confirmPayment } from '../services/paystack';

type ResultState = {
  kind: 'success' | 'pending' | 'error';
  title: string;
  message: string;
};

export default function PaymentScreen() {
  const { url, reference, trxref, tx_ref } = useLocalSearchParams<{
    url?: string;
    reference?: string;
    trxref?: string;
    tx_ref?: string;
  }>();

  const activeReference = reference || trxref || tx_ref || '';
  const isCallbackReturn = Boolean(trxref || tx_ref);

  const [verifying, setVerifying] = useState(false);
  const [resultState, setResultState] = useState<ResultState | null>(null);

  const verify = useCallback(async (ref: string) => {
    if (!ref) {
      setResultState({
        kind: 'error',
        title: 'Missing Reference',
        message: 'No payment reference was provided to verify.',
      });
      return;
    }

    setVerifying(true);
    try {
      const result = await confirmPayment(ref);
      if (result.status === 'success') {
        setResultState({
          kind: 'success',
          title: 'Payment Successful',
          message: 'Your payment is confirmed and your listing/plan is now active.',
        });
      } else if (result.status === 'underpaid') {
        setResultState({
          kind: 'error',
          title: 'Payment Incomplete',
          message: `The amount received was less than the price, so nothing was activated. Please contact support with reference ${ref}.`,
        });
      } else {
        setResultState({
          kind: 'pending',
          title: 'Payment Pending',
          message: 'We are still confirming your payment. It will activate shortly once completed.',
        });
      }
    } catch {
      setResultState({
        kind: 'error',
        title: 'Verification Error',
        message: 'Could not verify payment right now. Please try again or check your profile.',
      });
    } finally {
      setVerifying(false);
    }
  }, []);

  useEffect(() => {
    if (isCallbackReturn && activeReference) {
      verify(activeReference);
    }
  }, [isCallbackReturn, activeReference, verify]);

  const handleNavigationChange = (navState: { url: string }) => {
    if (
      !verifying &&
      (navState.url.includes('carbank://payment-callback') ||
        navState.url.includes('payment-callback'))
    ) {
      verify(activeReference);
    }
  };

  const openCheckoutInBrowser = async () => {
    if (!url) return;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      await Linking.openURL(url);
    }
  };

  if (verifying) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.accent} />
        <Text style={styles.verifyingText}>Verifying payment...</Text>
      </View>
    );
  }

  if (resultState) {
    return (
      <View style={styles.center}>
        <View style={styles.card}>
          <Text
            style={[
              styles.cardTitle,
              resultState.kind === 'error' && styles.errorTitle,
            ]}
          >
            {resultState.title}
          </Text>
          <Text style={styles.cardBody}>{resultState.message}</Text>
          {resultState.kind !== 'success' && activeReference ? (
            <TouchableOpacity
              style={[styles.button, styles.secondaryButton]}
              onPress={() => verify(activeReference)}
            >
              <Text style={styles.secondaryButtonText}>Retry Verification</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity
            style={styles.button}
            onPress={() => router.replace('/(tabs)')}
          >
            <Text style={styles.buttonText}>Back to Home</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  if (!url) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>No payment URL provided</Text>
        <TouchableOpacity
          style={[styles.button, { marginTop: Spacing.md }]}
          onPress={() => goBack()}
        >
          <Text style={styles.buttonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (Platform.OS === 'web') {
    return (
      <View style={styles.center}>
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Complete Payment</Text>
          <Text style={styles.cardBody}>
            Open the secure checkout page in a new tab, complete your payment, then click Verify below.
          </Text>
          {activeReference ? (
            <Text style={styles.refText}>Ref: {activeReference}</Text>
          ) : null}
          <TouchableOpacity style={styles.button} onPress={openCheckoutInBrowser}>
            <Text style={styles.buttonText}>Open Checkout Page</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.button, styles.secondaryButton]}
            onPress={() => verify(activeReference)}
          >
            <Text style={styles.secondaryButtonText}>I've Paid — Verify Payment</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.linkButton}
            onPress={() => goBack()}
          >
            <Text style={styles.linkText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  }

  return (
    <WebView
      source={{ uri: url }}
      style={styles.webview}
      onNavigationStateChange={handleNavigationChange}
      startInLoadingState
      renderLoading={() => (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.accent} />
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.background,
    padding: Spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: Colors.surface,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  cardTitle: {
    color: Colors.text,
    fontSize: FontSize.xl,
    fontWeight: '700',
  },
  errorTitle: {
    color: Colors.error,
  },
  cardBody: {
    color: Colors.textMuted,
    fontSize: FontSize.md,
    lineHeight: 22,
  },
  refText: {
    color: Colors.textDim,
    fontSize: FontSize.sm,
  },
  button: {
    backgroundColor: Colors.accent,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
  },
  buttonText: {
    color: Colors.onAccent,
    fontSize: FontSize.md,
    fontWeight: '600',
  },
  secondaryButton: {
    backgroundColor: Colors.surfaceLight,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
  },
  secondaryButtonText: {
    color: Colors.text,
    fontSize: FontSize.md,
    fontWeight: '600',
  },
  linkButton: {
    alignItems: 'center',
    paddingVertical: Spacing.xs,
  },
  linkText: {
    color: Colors.textDim,
    fontSize: FontSize.sm,
  },
  errorText: { color: Colors.error, fontSize: FontSize.lg },
  verifyingText: { color: Colors.text, fontSize: FontSize.md, marginTop: Spacing.md },
  webview: { flex: 1 },
});
