import React, { useState } from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';

import { useApp } from '../context/AppContext';
import { Masthead, Eyebrow, Button, DaysPicker } from '../components/ui';
import { colors } from '../theme/colors';

// "Change my plan" modal — pick how many days a week you train.
export default function GoalScreen() {
  const navigation = useNavigation();
  const { days, setDays } = useApp();
  const [pick, setPick] = useState(days || 3);
  const [saving, setSaving] = useState(false);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Eyebrow color={colors.accent}>Your plan</Eyebrow>
        <Masthead size={34} style={{ marginTop: 4 }}>
          How many days a week?
        </Masthead>
        <Text style={styles.sub}>We balance the week for you — full body, upper and lower.</Text>

        <View style={{ marginTop: 24 }}>
          <DaysPicker value={pick} onChange={setPick} />
        </View>
      </ScrollView>
      <View style={styles.bottom}>
        <Button
          title={saving ? 'Saving…' : 'Save plan'}
          disabled={!pick || saving}
          onPress={async () => {
            setSaving(true);
            await setDays(pick);
            if (navigation.canGoBack()) navigation.goBack();
          }}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 22, paddingBottom: 20 },
  sub: { fontSize: 14, color: colors.muted, marginTop: 10, lineHeight: 20 },
  bottom: { paddingHorizontal: 22, paddingBottom: 14, paddingTop: 8 },
});
