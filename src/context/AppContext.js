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
        const [eq, ph, mv, cx, prof] = await Promise.all([
          api.fetchEquipment(),
          api.fetchActivePhase(),
          api.fetchMovements(),
          api.fetchComplexes(),
          api.getProfile(),
        ]);
        if (!mounted) return;
        setEquipment(eq);
        setPhase(ph);
        setMovements(mv);
        setComplexes(cx);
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

  const setGoal = useCallback(async (goal) => {
    try {
      await api.setGoal(goal);
      setProfile(await api.getProfile());
    } catch (e) {
      reportError("Couldn't save your goal", e);
    }
  }, []);

  // Save onboarding / profile edits (goal, fitness level, owned equipment).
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

  const completeRun = useCallback(
    async (minutes) => {
      try {
        await api.completeRun(minutes);
        await refreshDynamic();
        return true;
      } catch (e) {
        reportError("Couldn't log your run", e);
        return false;
      }
    },
    [refreshDynamic]
  );

  const value = useMemo(
    () => ({
      booting,
      equipment,
      phase,
      gap,
      movements,
      complexes,
      recentSessions,
      progress,
      streak,
      goal: profile?.goal ?? null,
      startDate: profile?.startDate ?? null,
      fitnessLevel: profile?.fitnessLevel ?? null,
      ownedEquipment: profile?.ownedEquipment ?? [],
      completeWorkout,
      completeRun,
      setGoal,
      saveProfile,
    }),
    [booting, equipment, phase, gap, movements, complexes, recentSessions, progress, streak, profile, completeWorkout, completeRun, setGoal, saveProfile]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
