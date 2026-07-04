import React, { useCallback, useState } from 'react';
import {
  View,
  Text,
  ScrollView,
  Pressable,
  StyleSheet,
  Image,
  Modal,
  TextInput,
  Alert,
  ActivityIndicator,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';

import * as api from '../data/api';
import { capturePhoto, deletePhotoFile } from '../utils/photos';
import { Masthead, Eyebrow, Card, Button } from '../components/ui';
import { colors, fonts } from '../theme/colors';

const GAP = 10;
const COLS = 3;
const THUMB = (Dimensions.get('window').width - 44 - GAP * (COLS - 1)) / COLS;

function shortDate(iso) {
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

export default function ProgressScreen() {
  const [photos, setPhotos] = useState([]);
  const [weights, setWeights] = useState([]);
  const [loading, setLoading] = useState(true); // first load only
  const [viewer, setViewer] = useState(null); // a photo row
  const [weighIn, setWeighIn] = useState(false);
  const [wInput, setWInput] = useState('');

  const load = useCallback(() => {
    let on = true;
    (async () => {
      try {
        const [p, w] = await Promise.all([api.fetchProgressPhotos(), api.fetchWeights()]);
        if (!on) return;
        setPhotos(p);
        setWeights(w);
      } catch (e) {
        if (on) Alert.alert('Couldn’t load your progress', e.message || 'Please try again.');
      } finally {
        if (on) setLoading(false);
      }
    })();
    return () => {
      on = false;
    };
  }, []);
  useFocusEffect(load);

  const addPhoto = async (source) => {
    try {
      const uri = await capturePhoto(source);
      if (!uri) return;
      await api.addProgressPhoto({ uri });
      load();
    } catch (e) {
      Alert.alert('Couldn’t add photo', e.message || 'Please try again.');
    }
  };
  const chooseSource = () =>
    Alert.alert('Add progress photo', undefined, [
      { text: 'Take photo', onPress: () => addPhoto('camera') },
      { text: 'Choose from library', onPress: () => addPhoto('library') },
      { text: 'Cancel', style: 'cancel' },
    ]);

  const removePhoto = (p) =>
    Alert.alert('Delete photo?', 'This removes it from WorkoutFlow (your camera-roll copy stays).', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await api.deleteProgressPhoto(p.id);
            await deletePhotoFile(p.uri);
            setViewer(null);
            load();
          } catch (e) {
            Alert.alert('Couldn’t delete photo', e.message || 'Please try again.');
          }
        },
      },
    ]);

  const saveWeight = async () => {
    const kg = parseFloat(wInput.replace(',', '.'));
    if (!kg || kg <= 0) return;
    try {
      await api.logWeight({ weightKg: Math.round(kg * 10) / 10 });
      setWInput('');
      setWeighIn(false);
      load();
    } catch (e) {
      Alert.alert('Couldn’t save your weight', e.message || 'Please try again.');
    }
  };

  const first = photos[0];
  const latest = photos[photos.length - 1];
  const hasCompare = photos.length >= 2;

  const wVals = weights.map((w) => w.weightKg);
  const wMin = Math.min(...wVals);
  const wMax = Math.max(...wVals);
  const wLatest = wVals[wVals.length - 1];
  const wFirst = wVals[0];
  const wDelta = wVals.length >= 2 ? Math.round((wLatest - wFirst) * 10) / 10 : null;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Eyebrow color={colors.muted}>Your progress</Eyebrow>
        <Masthead size={36} style={{ marginTop: 4 }}>
          Progress
        </Masthead>

        {loading ? (
          <ActivityIndicator color={colors.ink} style={styles.loader} />
        ) : (
        <>
        {/* Weight */}
        <Text style={styles.section}>BODY WEIGHT</Text>
        <Card>
          {wVals.length === 0 ? (
            <Text style={styles.empty}>Log your weight now and then to see the trend.</Text>
          ) : (
            <>
              <View style={styles.weightHead}>
                <Text style={styles.weightNow}>{wLatest} kg</Text>
                {wDelta != null && (
                  <Text style={[styles.weightDelta, { color: wDelta <= 0 ? colors.success : colors.muted }]}>
                    {wDelta > 0 ? `+${wDelta}` : wDelta} kg
                  </Text>
                )}
              </View>
              <View style={styles.spark}>
                {weights.map((w, i) => {
                  const h = wMax === wMin ? 18 : 6 + ((w.weightKg - wMin) / (wMax - wMin)) * 30;
                  return <View key={w.id} style={[styles.sparkBar, { height: h }, i === weights.length - 1 && { backgroundColor: colors.gold }]} />;
                })}
              </View>
            </>
          )}
          <Button title="Log weight" kind="ghost" onPress={() => setWeighIn(true)} style={{ marginTop: 14 }} />
        </Card>

        {/* Photos */}
        <Text style={styles.section}>PROGRESS PHOTOS</Text>
        {hasCompare && (
          <View style={styles.compare}>
            <View style={styles.compareCol}>
              <Image source={{ uri: first.uri }} style={styles.compareImg} />
              <Text style={styles.compareLabel}>First · {shortDate(first.date)}</Text>
            </View>
            <View style={styles.compareCol}>
              <Image source={{ uri: latest.uri }} style={styles.compareImg} />
              <Text style={styles.compareLabel}>Latest · {shortDate(latest.date)}</Text>
            </View>
          </View>
        )}

        {photos.length === 0 ? (
          <Card>
            <Text style={styles.empty}>Add a photo to start your visual progress timeline.</Text>
          </Card>
        ) : (
          <View style={styles.grid}>
            {[...photos].reverse().map((p) => (
              <Pressable key={p.id} onPress={() => setViewer(p)}>
                <Image source={{ uri: p.uri }} style={styles.thumb} />
              </Pressable>
            ))}
          </View>
        )}

        <Button title="Add photo" onPress={chooseSource} style={{ marginTop: 16 }} />
        <Text style={styles.note}>Photos stay on your phone. We also save a copy to your camera roll.</Text>
        </>
        )}
      </ScrollView>

      {/* Weight entry */}
      <Modal visible={weighIn} transparent animationType="fade" onRequestClose={() => setWeighIn(false)}>
        <Pressable style={styles.backdrop} onPress={() => setWeighIn(false)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            <Text style={styles.sheetTitle}>Log weight</Text>
            <View style={styles.inputRow}>
              <TextInput
                value={wInput}
                onChangeText={setWInput}
                keyboardType="decimal-pad"
                placeholder="0.0"
                placeholderTextColor={colors.muted}
                style={styles.input}
                autoFocus
              />
              <Text style={styles.kg}>kg</Text>
            </View>
            <Button title="Save" onPress={saveWeight} style={{ marginTop: 16 }} />
          </Pressable>
        </Pressable>
      </Modal>

      {/* Photo viewer */}
      <Modal visible={!!viewer} transparent animationType="fade" onRequestClose={() => setViewer(null)}>
        <View style={styles.viewer}>
          {viewer && <Image source={{ uri: viewer.uri }} style={styles.viewerImg} resizeMode="contain" />}
          <View style={styles.viewerBar}>
            <Pressable onPress={() => setViewer(null)} hitSlop={12}>
              <Text style={styles.viewerClose}>Close</Text>
            </Pressable>
            <Pressable onPress={() => viewer && removePhoto(viewer)} hitSlop={12}>
              <Text style={styles.viewerDelete}>Delete</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 22, paddingBottom: 48 },
  section: {
    fontSize: 11.5,
    fontWeight: fonts.weightBlack,
    letterSpacing: 1.2,
    color: colors.muted,
    marginTop: 28,
    marginBottom: 12,
  },
  empty: { fontSize: 14, color: colors.muted, lineHeight: 20 },
  note: { fontSize: 12, color: colors.muted, marginTop: 12, lineHeight: 17 },
  loader: { marginTop: 60 },

  weightHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  weightNow: { fontSize: 34, fontWeight: fonts.weightBlack, color: colors.ink, letterSpacing: -1 },
  weightDelta: { fontSize: 15, fontWeight: fonts.weightBold },
  spark: { flexDirection: 'row', alignItems: 'flex-end', gap: 4, height: 40, marginTop: 14 },
  sparkBar: { flex: 1, borderRadius: 3, backgroundColor: colors.line },

  compare: { flexDirection: 'row', gap: GAP, marginBottom: 14 },
  compareCol: { flex: 1 },
  compareImg: { width: '100%', aspectRatio: 0.8, borderRadius: 14, backgroundColor: colors.accentSoft },
  compareLabel: { fontSize: 12, color: colors.muted, marginTop: 6, fontWeight: fonts.weightBold, textAlign: 'center' },

  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GAP },
  thumb: { width: THUMB, height: THUMB, borderRadius: 12, backgroundColor: colors.accentSoft },

  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 24, paddingBottom: 40 },
  sheetTitle: { fontSize: 18, fontWeight: fonts.weightBold, color: colors.ink, marginBottom: 16 },
  inputRow: { flexDirection: 'row', alignItems: 'baseline', borderBottomWidth: 1.5, borderBottomColor: colors.line, paddingBottom: 8 },
  input: { flex: 1, fontSize: 40, fontWeight: fonts.weightBlack, color: colors.ink, padding: 0 },
  kg: { fontSize: 18, color: colors.muted, fontWeight: fonts.weightBold },

  viewer: { flex: 1, backgroundColor: '#000', justifyContent: 'center' },
  viewerImg: { width: '100%', height: '80%' },
  viewerBar: { position: 'absolute', bottom: 40, left: 0, right: 0, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 28 },
  viewerClose: { color: colors.white, fontSize: 16, fontWeight: fonts.weightBold },
  viewerDelete: { color: '#FF6B6B', fontSize: 16, fontWeight: fonts.weightBold },
});
