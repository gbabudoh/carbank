import { useEffect, useState } from 'react';
import { View, Text, ActivityIndicator, StyleSheet, Alert } from 'react-native';
import { WebView } from 'react-native-webview';
import { useLocalSearchParams, router } from 'expo-router';
import { Colors, Spacing, FontSize } from '../constants/theme';
import { confirmPayment } from '../services/paystack';

export default function PaymentScreen() {
  const { url, reference } = useLocalSearchParams<{ url: string; reference: string }>();
  const [verifying, setVerifying] = useState(false);

  const handleNavigationChange = async (navState: { url: string }) => {
    if (navState.url.includes('carbank://payment-callback') || navState.url.includes('payment-callback')) {
      setVerifying(true);
      try {
        const result = await confirmPayment(reference);
        if (result.status === 'success') {
          Alert.alert('Payment Successful', 'Your listing is now active!', [
            { text: 'OK', onPress: () => router.replace('/(tabs)') },
          ]);
        } else {
          Alert.alert('Payment Pending', 'We are still confirming your payment. It will activate shortly.', [
            { text: 'OK', onPress: () => router.replace('/(tabs)') },
          ]);
        }
      } catch {
        Alert.alert('Error', 'Could not verify payment. Please check your inbox.', [
          { text: 'OK', onPress: () => router.replace('/(tabs)') },
        ]);
      }
    }
  };

  if (!url) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>No payment URL provided</Text>
      </View>
    );
  }

  if (verifying) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={Colors.accent} />
        <Text style={styles.verifyingText}>Verifying payment...</Text>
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
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: Colors.background },
  errorText: { color: Colors.error, fontSize: FontSize.lg },
  verifyingText: { color: Colors.text, fontSize: FontSize.md, marginTop: Spacing.md },
  webview: { flex: 1 },
});
