import { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet, Alert, ActivityIndicator,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Colors, Gradients, Elevation, Spacing, FontSize, BorderRadius,
} from '../../constants/theme';
import ScreenBackground from '../../components/ui/ScreenBackground';
import GradientButton from '../../components/ui/GradientButton';
import { createListing, getUploadUrl } from '../../services/api';
import { startPaystackPayment, startFlutterwavePayment } from '../../services/paystack';
import { CONDITION_LABELS, CarCondition } from '../../types/car';
import { NIGERIAN_STATES, lgasFor, areaHintsFor } from '../../constants/nigeria';
import SelectField from '../../components/ui/SelectField';

const STEPS = ['VIN & Specs', 'Exterior Video', 'Interior Video', 'Price & Pay'];

async function uploadVideo(type: 'exterior' | 'interior', fileUri: string): Promise<string> {
  const { uploadUrl, publicUrl } = await getUploadUrl(type);

  const response = await fetch(fileUri);
  const blob = await response.blob();

  await fetch(uploadUrl, {
    method: 'PUT',
    body: blob,
    headers: { 'Content-Type': 'video/mp4' },
  });

  return publicUrl;
}

export default function SellScreen() {
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [uploadingExterior, setUploadingExterior] = useState(false);
  const [uploadingInterior, setUploadingInterior] = useState(false);

  const [vin, setVin] = useState('');
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [year, setYear] = useState('');
  const [mileage, setMileage] = useState('');
  const [owners, setOwners] = useState('1');
  const [condition, setCondition] = useState<CarCondition>('FOREIGN_USED');
  const [customDuty, setCustomDuty] = useState(true);

  const [exteriorVideoUri, setExteriorVideoUri] = useState('');
  const [exteriorPublicUrl, setExteriorPublicUrl] = useState('');
  const [interiorVideoUri, setInteriorVideoUri] = useState('');
  const [interiorPublicUrl, setInteriorPublicUrl] = useState('');

  const [price, setPrice] = useState('');
  const [state, setState] = useState('');
  const [lga, setLga] = useState('');
  const [area, setArea] = useState('');

  const pickAndUploadVideo = async (type: 'exterior' | 'interior') => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['videos'],
      quality: 0.7,
      videoMaxDuration: 45,
    });

    if (result.canceled || !result.assets[0]) return;

    const uri = result.assets[0].uri;
    const setUploading = type === 'exterior' ? setUploadingExterior : setUploadingInterior;
    const setUri = type === 'exterior' ? setExteriorVideoUri : setInteriorVideoUri;
    const setPublicUrl = type === 'exterior' ? setExteriorPublicUrl : setInteriorPublicUrl;

    setUploading(true);
    setUri(uri);
    try {
      const publicUrl = await uploadVideo(type, uri);
      setPublicUrl(publicUrl);
      Alert.alert('Uploaded', `${type === 'exterior' ? 'Exterior' : 'Interior'} video uploaded successfully!`);
    } catch (err) {
      Alert.alert('Upload Failed', 'Could not upload video. Please try again.');
      setUri('');
    } finally {
      setUploading(false);
    }
  };

  const nextStep = () => {
    if (step === 0) {
      if (!vin || vin.length !== 17) { Alert.alert('Error', 'Enter a valid 17-character VIN'); return; }
      if (!make || !model || !year) { Alert.alert('Error', 'Please fill in make, model, and year'); return; }
    }
    if (step === 1 && !exteriorPublicUrl) {
      Alert.alert('Error', 'Please upload an exterior video');
      return;
    }
    if (step === 2 && !interiorPublicUrl) {
      Alert.alert('Error', 'Please upload an interior video');
      return;
    }
    setStep(step + 1);
  };

  const handleSubmit = async (provider: 'paystack' | 'flutterwave') => {
    if (!price || parseInt(price) < 100000) {
      Alert.alert('Error', 'Enter a valid price (minimum ₦100,000)');
      return;
    }
    if (!state || !lga) {
      Alert.alert('Error', 'Select the state and local government where the car is located');
      return;
    }
    setLoading(true);
    try {
      const listing = await createListing({
        vin,
        make,
        model,
        year: parseInt(year),
        mileageKm: parseInt(mileage) || 0,
        previousOwners: parseInt(owners) || 1,
        condition,
        priceNaira: parseInt(price),
        state,
        lga,
        area: area || undefined,
        customDutyPaid: customDuty,
        exteriorVideoUrl: exteriorPublicUrl,
        interiorVideoUrl: interiorPublicUrl,
      });

      const paymentFn = provider === 'paystack' ? startPaystackPayment : startFlutterwavePayment;
      const payment = await paymentFn('BASIC', listing.id);

      router.push({
        pathname: '/payment',
        params: { url: payment.checkoutUrl, reference: payment.reference },
      });
    } catch (err: any) {
      const data = err?.response?.data;

      if (data?.code === 'LISTING_LIMIT_REACHED') {
        Alert.alert(
          'Listing limit reached',
          data.error,
          data.tier === 'SHOWROOM'
            ? [{ text: 'OK' }]
            : [
                { text: 'Not now', style: 'cancel' },
                { text: 'Upgrade', onPress: () => router.push('/(tabs)/profile') },
              ]
        );
        return;
      }

      Alert.alert('Error', data?.error || 'Failed to create listing');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScreenBackground>
      <ScrollView style={styles.container} contentContainerStyle={styles.inner}>
        <Text style={styles.heading}>Sell Your Car</Text>

        <View style={styles.stepIndicator}>
          <View style={styles.stepTrack} />
          <LinearGradient
            colors={Gradients.accent}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={[styles.stepProgress, { width: `${(step / (STEPS.length - 1)) * 100}%` }]}
          />
          {STEPS.map((s, i) => (
            <View key={s} style={styles.stepItem}>
              <View style={[styles.stepCircle, i <= step && styles.stepCircleActive]}>
                {i < step ? (
                  <Ionicons name="checkmark" size={15} color={Colors.onAccent} />
                ) : (
                  <Text style={[styles.stepNum, i <= step && styles.stepNumActive]}>{i + 1}</Text>
                )}
              </View>
              <Text style={[styles.stepLabel, i <= step && styles.stepLabelActive]}>{s}</Text>
            </View>
          ))}
        </View>

      {step === 0 && (
        <View>
          <Text style={styles.label}>VIN (Chassis Number)</Text>
          <TextInput style={styles.input} placeholder="17-character VIN" placeholderTextColor={Colors.textDim} value={vin} onChangeText={setVin} maxLength={17} autoCapitalize="characters" />
          <Text style={styles.label}>Make</Text>
          <TextInput style={styles.input} placeholder="e.g. Toyota" placeholderTextColor={Colors.textDim} value={make} onChangeText={setMake} />
          <Text style={styles.label}>Model</Text>
          <TextInput style={styles.input} placeholder="e.g. Camry" placeholderTextColor={Colors.textDim} value={model} onChangeText={setModel} />
          <Text style={styles.label}>Year</Text>
          <TextInput style={styles.input} placeholder="e.g. 2020" placeholderTextColor={Colors.textDim} value={year} onChangeText={setYear} keyboardType="numeric" />
          <Text style={styles.label}>Mileage (km)</Text>
          <TextInput style={styles.input} placeholder="e.g. 45000" placeholderTextColor={Colors.textDim} value={mileage} onChangeText={setMileage} keyboardType="numeric" />
          <Text style={styles.label}>Previous Owners</Text>
          <TextInput style={styles.input} placeholder="e.g. 1" placeholderTextColor={Colors.textDim} value={owners} onChangeText={setOwners} keyboardType="numeric" />
          <Text style={styles.label}>Condition</Text>
          <View style={styles.chipRow}>
            {(['FOREIGN_USED', 'NIGERIAN_USED', 'BRAND_NEW'] as CarCondition[]).map((c) => (
              <TouchableOpacity key={c} style={[styles.chip, condition === c && styles.chipActive]} onPress={() => setCondition(c)}>
                <Text style={[styles.chipText, condition === c && styles.chipTextActive]}>{CONDITION_LABELS[c]}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <TouchableOpacity style={styles.dutyRow} onPress={() => setCustomDuty(!customDuty)}>
            <Ionicons name={customDuty ? 'checkbox' : 'square-outline'} size={24} color={Colors.accent} />
            <Text style={styles.dutyText}>Custom Duty Paid</Text>
          </TouchableOpacity>
        </View>
      )}

      {step === 1 && (
        <View>
          <Text style={styles.stepTitle}>Exterior & Engine Video</Text>
          <Text style={styles.stepDesc}>Walk around the body, show tires, pop the hood while engine is idling (30s max, 720p).</Text>
          <TouchableOpacity style={styles.uploadBtn} onPress={() => pickAndUploadVideo('exterior')} disabled={uploadingExterior}>
            {uploadingExterior ? (
              <ActivityIndicator color={Colors.accent} />
            ) : (
              <>
                <Ionicons name={exteriorPublicUrl ? 'checkmark-circle' : 'videocam'} size={24} color={Colors.accent} />
                <Text style={styles.uploadBtnText}>
                  {exteriorPublicUrl ? 'Exterior Video Uploaded' : 'Select Exterior Video'}
                </Text>
              </>
            )}
          </TouchableOpacity>
          {exteriorVideoUri ? <Text style={styles.fileHint}>Selected: {exteriorVideoUri.split('/').pop()}</Text> : null}
        </View>
      )}

      {step === 2 && (
        <View>
          <Text style={styles.stepTitle}>Interior & Dashboard Video</Text>
          <Text style={styles.stepDesc}>Show odometer reading, infotainment, seat condition, and AC blowing (30s max, 720p).</Text>
          <TouchableOpacity style={styles.uploadBtn} onPress={() => pickAndUploadVideo('interior')} disabled={uploadingInterior}>
            {uploadingInterior ? (
              <ActivityIndicator color={Colors.accent} />
            ) : (
              <>
                <Ionicons name={interiorPublicUrl ? 'checkmark-circle' : 'videocam'} size={24} color={Colors.accent} />
                <Text style={styles.uploadBtnText}>
                  {interiorPublicUrl ? 'Interior Video Uploaded' : 'Select Interior Video'}
                </Text>
              </>
            )}
          </TouchableOpacity>
          {interiorVideoUri ? <Text style={styles.fileHint}>Selected: {interiorVideoUri.split('/').pop()}</Text> : null}
        </View>
      )}

      {step === 3 && (
        <View>
          <Text style={styles.label}>Price (₦)</Text>
          <TextInput style={styles.input} placeholder="e.g. 14500000" placeholderTextColor={Colors.textDim} value={price} onChangeText={setPrice} keyboardType="numeric" />
          <View style={styles.selectGap}>
            <SelectField
              label="State"
              value={state}
              options={NIGERIAN_STATES}
              placeholder="Where is the car?"
              onChange={(v) => {
                setState(v);
                setLga('');
                setArea('');
              }}
            />
          </View>

          <View style={styles.selectGap}>
            <SelectField
              label="Local Government"
              value={lga}
              options={lgasFor(state)}
              placeholder="Select LGA"
              onChange={(v) => {
                setLga(v);
                setArea('');
              }}
              disabled={!state}
              disabledHint="Choose a state first"
            />
          </View>

          <View style={styles.selectGap}>
            <SelectField
              label="Town / Area (optional)"
              value={area}
              options={areaHintsFor(lga)}
              placeholder="e.g. Lekki Phase 1"
              onChange={setArea}
              disabled={!lga}
              disabledHint="Choose an LGA first"
              allowCustom
            />
            <Text style={styles.hint}>
              Buyers search by area — pick one or type your own.
            </Text>
          </View>

          <Text style={styles.label}>Payment Method</Text>
          <View style={styles.payBtnRow}>
            <GradientButton
              label="Pay ₦500 with Paystack"
              onPress={() => handleSubmit('paystack')}
              loading={loading}
            />
            <GradientButton
              label="Pay ₦500 with Flutterwave"
              variant="gold"
              onPress={() => handleSubmit('flutterwave')}
              loading={loading}
            />
          </View>
        </View>
      )}

        <View style={styles.navRow}>
          {step > 0 && (
            <GradientButton
              label="Back"
              variant="outline"
              onPress={() => setStep(step - 1)}
              style={styles.navBack}
            />
          )}
          {step < 3 && (
            <GradientButton label="Next" onPress={nextStep} style={styles.navNext} />
          )}
        </View>
      </ScrollView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  inner: { paddingHorizontal: Spacing.md, paddingTop: Spacing.md, paddingBottom: Spacing.xxl },
  heading: { fontSize: FontSize.xl, fontWeight: '800', color: Colors.text, marginBottom: Spacing.lg, letterSpacing: -0.4 },
  stepIndicator: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: Spacing.lg },
  // Rail sits behind the step circles; the gradient overlay fills it to
  // the current step.
  stepTrack: {
    position: 'absolute',
    left: '12%',
    right: '12%',
    top: 14,
    height: 2,
    backgroundColor: Colors.border,
  },
  stepProgress: { position: 'absolute', left: '12%', top: 14, height: 2, maxWidth: '76%' },
  stepItem: { alignItems: 'center', flex: 1 },
  stepCircle: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: Colors.surface,
    justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: Colors.borderStrong,
  },
  stepCircleActive: { backgroundColor: Colors.accent, borderColor: Colors.accent },
  stepNum: { color: Colors.textDim, fontSize: FontSize.xs, fontWeight: '700' },
  stepNumActive: { color: Colors.onAccent },
  stepLabel: { color: Colors.textDim, fontSize: 10, marginTop: 5, fontWeight: '600' },
  stepLabelActive: { color: Colors.text },
  label: { color: Colors.textMuted, fontSize: FontSize.sm, marginBottom: Spacing.xs, marginTop: Spacing.sm },
  input: {
    backgroundColor: Colors.surface,
    color: Colors.text,
    fontSize: FontSize.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipRow: { flexDirection: 'row', gap: Spacing.sm, flexWrap: 'wrap', marginTop: Spacing.xs },
  chip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.border,
    marginRight: Spacing.xs,
  },
  chipActive: { backgroundColor: Colors.accent, borderColor: Colors.accent },
  chipText: { color: Colors.textMuted, fontSize: FontSize.sm },
  chipTextActive: { color: Colors.onAccent, fontWeight: '700' },
  dutyRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginTop: Spacing.md },
  dutyText: { color: Colors.text, fontSize: FontSize.md },
  stepTitle: { fontSize: FontSize.lg, fontWeight: '700', color: Colors.text, marginBottom: Spacing.sm },
  stepDesc: { color: Colors.textMuted, fontSize: FontSize.sm, marginBottom: Spacing.md, lineHeight: 20 },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surface,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: Colors.accent,
    paddingVertical: 28,
    borderRadius: BorderRadius.lg,
    gap: Spacing.sm,
  },
  uploadBtnText: { color: Colors.accent, fontSize: FontSize.md, fontWeight: '700' },
  fileHint: { color: Colors.textDim, fontSize: FontSize.xs, marginTop: Spacing.sm, textAlign: 'center' },
  navRow: { flexDirection: 'row', marginTop: Spacing.lg, gap: Spacing.sm },
  navBack: { flex: 1 },
  navNext: { flex: 2 },
  payBtnRow: { gap: Spacing.sm, marginTop: Spacing.sm },
  selectGap: { marginBottom: Spacing.md },
  hint: { color: Colors.textDim, fontSize: FontSize.xs, marginTop: Spacing.xs },
});
