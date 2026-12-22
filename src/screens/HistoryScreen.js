import React, { useCallback, useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable, ActivityIndicator, Alert, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';

import { useApp } from '../context/AppContext';
import * as api from '../data/api';
import { weeklyVolume } from '../utils/stats';
import { completedDayKeys, dayKey } from '../utils/streak';
import { Masthead, Eyebrow, Card } from '../components/ui';
import { colors, fonts } from '../theme/colors';
import Sprout from '../components/Sprout';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const FMT_LABEL = { amrap: 'AMRAP', emom: 'EMOM', tabata: 'TABATA' };

function monthMatrix(year, month) {
  const first = new Date(year, month, 1);
  const startOffset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

function shortDate(iso) {
  return new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

export default function HistoryScreen() {
  const navigation = useNavigation();
  const { recentSessions, streak } = useApp();
  const [history, setHistory] = useState([]);
  const [highlights, setHighlights] = useState([]);
  const [loading, setLoading] = useState(true); // first load only

  // Reload whenever the tab gains focus (after a workout completes).
  useFocusEffect(
    useCallback(() => {
      let on = true;
      (async () => {
        try {
          const [h, hi] = await Promise.all([api.fetchWorkoutHistory(), api.fetchProgressHighlights()]);
          if (!on) return;
          setHistory(h);
          setHighlights(hi);
        } catch (e) {
          if (on) Alert.alert('Couldn’t load your history', e.message || 'Please try again.');
        } finally {
          if (on) setLoading(false);
        }
      })();
      return () => {
        on = false;
      };
    }, [])
  );

  const done = useMemo(() => completedDayKeys(recentSessions), [recentSessions]);
  const weeks = useMemo(() => weeklyVolume(history, 8), [history]);
  const maxReps = Math.max(1, ...weeks.map((w) => w.reps));
  // A trend needs ≥2 weeks with data — otherwise a lone bar reads as broken.
  const weeksWithData = weeks.filter((w) => w.sessions > 0).length;
  const hasTrend = weeksWithData >= 2;

  const now = new Date();
  const cells = useMemo(() => monthMatrix(now.getFullYear(), now.getMonth()), [now]);
  const todayKey = dayKey(now);
  const monthLabel = now.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Eyebrow color={colors.muted}>Your record</Eyebrow>
        <Masthead size={38} style={{ marginTop: 4 }}>
          Progress
        </Masthead>

        <View style={styles.stats}>
          <Card style={styles.statCard}>
            <Text style={styles.statNum}>{streak}</Text>
            <Text style={styles.statLabel}>day streak</Text>
          </Card>
          <Card style={styles.statCard}>
            <Text style={styles.statNum}>{done.size}</Text>
            <Text style={styles.statLabel}>sessions done</Text>
          </Card>
        </View>

        {loading ? (
          <ActivityIndicator color={colors.ink} style={styles.loader} />
        ) : (
        <>
        {/* Weekly volume — only once there's enough to be a trend */}
        <Text style={styles.section}>WEEKLY VOLUME</Text>
        <Card>
          {hasTrend ? (
            <>
              <View style={styles.chart}>
                {weeks.map((w, i) => {
                  const h = Math.round((w.reps / maxReps) * 92);
                  const isNow = i === weeks.length - 1;
                  return (
                    <View key={w.key} style={styles.barCol}>
                      <View style={styles.barTrack}>
                        <View style={[styles.bar, { height: Math.max(w.reps ? 4 : 0, h) }, isNow && styles.barNow]} />
                      </View>
                    </View>
                  );
                })}
              </View>
              <Text style={styles.chartCaption}>Reps logged per week · last 8 weeks</Text>
            </>
          ) : (
            <Text style={styles.empty}>
              Log a few more sessions and your weekly volume trend will appear here.
            </Text>
          )}
        </Card>

        {/* Getting stronger */}
        {highlights.length > 0 && (
          <>
            <Text style={styles.section}>GETTING STRONGER</Text>
            <Card>
              {highlights.slice(0, 6).map((h, i) => (
                <View key={h.name} style={[styles.hiRow, i > 0 && styles.hiRowBorder]}>
                  <Text style={styles.hiName}>{h.name}</Text>
                  <Text style={styles.hiDelta}>
                    {h.base}
                    <Text style={styles.hiArrow}> → </Text>
                    {h.current}
                    {h.measure === 'time' ? 's' : ''}
                    <Text style={h.delta > 0 ? styles.hiUp : styles.hiDown}>
                      {h.delta > 0 ? `  ↑${h.delta}` : `  ↓${-h.delta}`}
                    </Text>
                  </Text>
                </View>
              ))}
            </Card>
          </>
        )}

        {/* Recent workouts */}
        <Text style={styles.section}>RECENT WORKOUTS</Text>
        {history.length === 0 ? (
          <Card style={{ alignItems: 'center' }}>
            <Sprout mode="wave" size={110} />
            <Text style={[styles.empty, { textAlign: 'center', marginTop: 8 }]}>
              No workouts logged yet. Your sessions will show up here.
            </Text>
          </Card>
        ) : (
          <View style={styles.list}>
            {history.slice(0, 12).map((s) => (
              <Pressable
                key={s.id}
                style={styles.wRow}
                onPress={() => navigation.navigate('SessionDetail', { id: s.id })}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.wFormat}>{s.name || FMT_LABEL[s.format] || s.format}</Text>
                  <Text style={styles.wMeta}>
                    {shortDate(s.date)} · {s.moves} {s.moves === 1 ? 'move' : 'moves'}
                    {s.totalReps ? ` · ${s.totalReps} reps` : ''}
                  </Text>
                </View>
                {s.rpe != null && (
                  <View style={styles.rpePill}>
                    <Text style={styles.rpeNum}>{s.rpe}</Text>
                    <Text style={styles.rpeLabel}>RPE</Text>
                  </View>
                )}
                <Text style={styles.chevron}>›</Text>
              </Pressable>
            ))}
          </View>
        )}

        </>
        )}

        {/* Calendar */}
        <Text style={styles.section}>{monthLabel.toUpperCase()}</Text>
        <Card>
          <View style={styles.weekRow}>
            {WEEKDAYS.map((w, i) => (
              <Text key={i} style={styles.weekday}>
                {w}
              </Text>
            ))}
          </View>
          <View style={styles.grid}>
            {cells.map((d, i) => {
              if (!d) return <View key={i} style={styles.cell} />;
              const k = dayKey(d);
              const isDone = done.has(k);
              const isToday = k === todayKey;
              return (
                <View key={i} style={styles.cell}>
                  <View style={[styles.dot, isDone && styles.dotDone, isToday && styles.dotToday]}>
                    <Text style={[styles.dayNum, isDone && styles.dayNumDone]}>{d.getDate()}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 22, paddingBottom: 48 },
  stats: { flexDirection: 'row', gap: 12, marginTop: 18 },
  statCard: { flex: 1, alignItems: 'center', paddingVertical: 22 },
  statNum: { fontSize: 40, fontWeight: fonts.weightBlack, color: colors.ink, letterSpacing: -1 },
  statLabel: { fontSize: 12, color: colors.muted, marginTop: 4, textTransform: 'uppercase', letterSpacing: 1 },

  section: {
    fontSize: 11.5,
    fontWeight: fonts.weightBlack,
    letterSpacing: 1.2,
    color: colors.muted,
    marginTop: 28,
    marginBottom: 12,
  },

  chart: { flexDirection: 'row', alignItems: 'flex-end', height: 96, gap: 6 },
  barCol: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
  barTrack: { width: '100%', height: 96, justifyContent: 'flex-end' },
  bar: { width: '100%', borderRadius: 5, backgroundColor: colors.line },
  barNow: { backgroundColor: colors.gold },
  chartCaption: { fontSize: 12, color: colors.muted, marginTop: 12 },

  hiRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12 },
  hiRowBorder: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  hiName: { fontSize: 15, color: colors.ink, fontWeight: fonts.weightMed, flexShrink: 1, paddingRight: 10 },
  hiDelta: { fontSize: 15, color: colors.charcoal, fontWeight: fonts.weightBold },
  hiArrow: { color: colors.muted, fontWeight: fonts.weightMed },
  hiUp: { color: colors.gold, fontWeight: fonts.weightBlack },
  hiDown: { color: colors.muted, fontWeight: fonts.weightBlack },

  list: { gap: 10 },
  wRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 18,
  },
  wFormat: { fontSize: 16, fontWeight: fonts.weightBold, color: colors.ink, letterSpacing: 0.3 },
  wMeta: { fontSize: 13, color: colors.muted, marginTop: 3 },
  rpePill: { alignItems: 'center', marginRight: 12 },
  rpeNum: { fontSize: 18, fontWeight: fonts.weightBlack, color: colors.ink },
  rpeLabel: { fontSize: 9, color: colors.muted, letterSpacing: 1, fontWeight: fonts.weightBold },
  chevron: { fontSize: 22, color: colors.muted },
  empty: { fontSize: 14, color: colors.muted, lineHeight: 20 },
  loader: { marginTop: 40 },

  weekRow: { flexDirection: 'row', marginBottom: 8 },
  weekday: { flex: 1, textAlign: 'center', fontSize: 11, color: colors.muted, fontWeight: fonts.weightBold },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  dot: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  dotDone: { backgroundColor: colors.success },
  dotToday: { borderWidth: 2, borderColor: colors.sage },
  dayNum: { fontSize: 13, color: colors.charcoal },
  dayNumDone: { color: colors.white, fontWeight: fonts.weightBold },
});
