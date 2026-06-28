import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { Alert } from 'react-native';
import * as api from '../data/api';
import { computeStreak } from '../utils/streak';
import { initReminders } from '../utils/reminders';

const AppContext = createContext(null);

function reportError(title, e) {
  const message = e?.message || 'Something went wrong. Please try again.';
  console.warn(title, message);
  Alert.alert(title, message);
}

export function AppProvider({ children }) {
  const [booting, setBooting] = useState(true); // db init + first load
  const [equipment, setEquipment] = useState([]);
  const [phase, setPhase] = useState(null);
  const [gap, setGap] = useState([]);
  const [movements, setMovements] = useState([]);
  const [complexes, setComplexes] = useState([]);
  const [workouts, setWorkouts] = useState([]); // named workout library (static seed)
  const [recentSessions, setRecentSessions] = useState([]);
  const [progress, setProgress] = useState({}); // movementId → learned base target
  const [profile, setProfile] = useState(null); // { goal, startDate } | null

  // Dynamic data that changes after each workout.
  const refreshDynamic = useCallback(async () => {
    const [g, sessions, prog] = await Promise.all([
      api.fetchMuscleGap(),
      api.fetchRecentSessions(),
      api.getMovementProgress(),
    ]);
    setGap(g);
    setRecentSessions(sessions);
    setProgress(prog);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await api.initDb();
        await api.ensureBootstrap();
        const [eq, ph, mv, cx, wk, prof] = await Promise.all([
          api.fetchEquipment(),
          api.fetchActivePhase(),
          api.fetchMovements(),
          api.fetchComplexes(),
          api.fetchWorkouts(),
          api.getProfile(),
        ]);
        if (!mounted) return;
        setEquipment(eq);
        setPhase(ph);
        setMovements(mv);
        setComplexes(cx);
        setWorkouts(wk);
        setProfile(prof);
        await refreshDynamic();
        initReminders(); // re-arm a daily reminder if one is set (best-effort)
      } catch (e) {
        reportError("Couldn't open your workout data", e);
      } finally {
        if (mounted) setBooting(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [refreshDynamic]);

  const streak = useMemo(() => computeStreak(recentSessions), [recentSessions]);

  const completeWorkout = useCallback(
    async (payload) => {
      try {
        await api.completeWorkout({ ...payload, phaseId: phase?.id ?? null });
        await refreshDynamic();
        return true;
      } catch (e) {
        reportError("Couldn't save your workout", e);
        return false;
      }
    },
    [phase?.id, refreshDynamic]
  );

  // Save onboarding / profile edits. `days` (1–6 per week) is stored in the
  // profile `goal` column (kept as a string) so there's no schema migration.
  const setDays = useCallback(async (days) => {
    try {
      await api.setGoal(String(days));
      setProfile(await api.getProfile());
      return true;
    } catch (e) {
      reportError("Couldn't save your plan", e);
      return false;
    }
  }, []);

  // Save onboarding / profile edits (days, fitness level, owned equipment).
  const saveProfile = useCallback(async (fields) => {
    try {
      await api.saveProfile(fields);
      setProfile(await api.getProfile());
      return true;
    } catch (e) {
      reportError("Couldn't save your profile", e);
      return false;
    }
  }, []);

  const value = useMemo(
    () => ({
      booting,
      equipment,
      phase,
      gap,
      movements,
      complexes,
      workouts,
      recentSessions,
      progress,
      streak,
      // days/week lives in the profile `goal` column as a string; null if unset
      // or holding a legacy value (e.g. old 'sc'/'running') → forces onboarding.
      days: /^[1-6]$/.test(String(profile?.goal)) ? parseInt(profile.goal, 10) : null,
      startDate: profile?.startDate ?? null,
      fitnessLevel: profile?.fitnessLevel ?? null,
      ownedEquipment: profile?.ownedEquipment ?? [],
      completeWorkout,
      setDays,
      saveProfile,
    }),
    [booting, equipment, phase, gap, movements, complexes, workouts, recentSessions, progress, streak, profile, completeWorkout, setDays, saveProfile]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
