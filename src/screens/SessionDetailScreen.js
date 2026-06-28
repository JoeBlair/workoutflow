import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRoute } from '@react-navigation/native';

import * as api from '../data/api';
import { Masthead, Eyebrow, Card } from '../components/ui';
import { colors, fonts } from '../theme/colors';

const FMT_LABEL = { amrap: 'AMRAP', emom: 'EMOM', tabata: 'TABATA' };

function longDate(iso) {
  return new Date(iso).toLocaleDateString(undefined, {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

function avg(sets) {
  const vals = sets.map((s) => s.value).filter((v) => typeof v === 'number');
  if (!vals.length) return null;
  return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
}

export default function SessionDetailScreen() {
  const route = useRoute();
  const { id } = route.params || {};
  const [detail, setDetail] = useState(undefined); // undefined = loading

  useEffect(() => {
    let on = true;
    (async () => {
      const d = await api.fetchSessionDetail(id);
      if (on) setDetail(d);
    })();
    return () => {
      on = false;
    };
  }, [id]);

  if (detail === undefined) {
    return (
      <SafeAreaView style={[styles.safe, styles.centered]}>
        <ActivityIndicator color={colors.ink} />
      </SafeAreaView>
    );
  }
  if (!detail) {
    return (
      <SafeAreaView style={[styles.safe, styles.centered]}>
        <Text style={styles.empty}>This session couldn&apos;t be found.</Text>
      </SafeAreaView>
    );
  }

  const unit = detail.movements[0]?.sets[0]?.unit;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Eyebrow color={colors.muted}>{longDate(detail.date)}</Eyebrow>
        <Masthead size={40} style={{ marginTop: 4 }}>
          {detail.name || FMT_LABEL[detail.format] || detail.format}
        </Masthead>

        <View style={styles.metaRow}>
          <View style={styles.metaItem}>
            <Text style={styles.metaNum}>{detail.duration_minutes ?? 20}</Text>
            <Text style={styles.metaLabel}>minutes</Text>
          </View>
          {detail.rpe != null && (
            <View style={styles.metaItem}>
              <Text style={styles.metaNum}>{detail.rpe}</Text>
              <Text style={styles.metaLabel}>effort (RPE)</Text>
            </View>
          )}
          <View style={styles.metaItem}>
            <Text style={styles.metaNum}>{detail.movements.length}</Text>
            <Text style={styles.metaLabel}>moves</Text>
          </View>
        </View>

        <Text style={styles.section}>WHAT YOU DID</Text>
        {detail.movements.length === 0 ? (
          <Card>
            <Text style={styles.empty}>No per-move detail was logged for this session.</Text>
          </Card>
        ) : (
          <Card>
            {detail.movements.map((m, i) => {
              const a = avg(m.sets);
              const u = m.sets[0]?.unit === 'sec' ? 's' : '';
              return (
                <View key={m.name} style={[styles.mvBlock, i > 0 && styles.mvBorder]}>
                  <View style={styles.mvHead}>
                    <Text style={styles.mvName}>{m.name}</Text>
                    {a != null && (
                      <Text style={styles.mvAvg}>
                        avg {a}
                        {u}
                      </Text>
                    )}
                  </View>
                  <View style={styles.setsWrap}>
                    {m.sets.map((s, j) => (
                      <View key={j} style={styles.setChip}>
                        <Text style={styles.setText}>
                          {s.value}
                          {s.unit === 'sec' ? 's' : ''}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              );
            })}
          </Card>
        )}

        <Text style={styles.caption}>Each tile is one round / interval you logged on the dial.</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  centered: { alignItems: 'center', justifyContent: 'center' },
  scroll: { padding: 22, paddingBottom: 40 },
  metaRow: { flexDirection: 'row', gap: 26, marginTop: 18 },
  metaItem: {},
  metaNum: { fontSize: 30, fontWeight: fonts.weightBlack, color: colors.ink, letterSpacing: -1 },
  metaLabel: { fontSize: 11.5, color: colors.muted, textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 2 },
  section: {
    fontSize: 11.5,
    fontWeight: fonts.weightBlack,
    letterSpacing: 1.2,
    color: colors.muted,
    marginTop: 30,
    marginBottom: 12,
  },
  mvBlock: { paddingVertical: 14 },
  mvBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  mvHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  mvName: { fontSize: 16, fontWeight: fonts.weightBold, color: colors.ink, flexShrink: 1, paddingRight: 10 },
  mvAvg: { fontSize: 13, color: colors.muted, fontWeight: fonts.weightBold },
  setsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  setChip: {
    minWidth: 44,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
  },
  setText: { fontSize: 15, fontWeight: fonts.weightBold, color: colors.ink },
  caption: { fontSize: 12, color: colors.muted, marginTop: 14, lineHeight: 17 },
  empty: { fontSize: 14, color: colors.muted, lineHeight: 20 },
});
