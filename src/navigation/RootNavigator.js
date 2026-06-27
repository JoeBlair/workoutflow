import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { useApp } from '../context/AppContext';
import { GOALS } from '../utils/schedule';
import GoalScreen from '../screens/GoalScreen';
import OnboardingScreen from '../screens/OnboardingScreen';
import WeekScreen from '../screens/WeekScreen';
import PlanScreen from '../screens/PlanScreen';
import ProfileScreen from '../screens/ProfileScreen';
import AboutScreen from '../screens/AboutScreen';
import HistoryScreen from '../screens/HistoryScreen';
import SessionDetailScreen from '../screens/SessionDetailScreen';
import EquipmentScreen from '../screens/EquipmentScreen';
import SuggestionScreen from '../screens/SuggestionScreen';
import RunSessionScreen from '../screens/RunSessionScreen';
import ExerciseScreen from '../screens/ExerciseScreen';
import { colors, fonts } from '../theme/colors';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

function Splash() {
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
      <ActivityIndicator color={colors.accent} size="large" />
    </View>
  );
}

function Tabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.line, height: 84, paddingTop: 12 },
        tabBarLabelStyle: { fontSize: 10.5, fontWeight: fonts.weightBold, letterSpacing: 0.6, textTransform: 'uppercase' },
        tabBarIcon: ({ focused }) => (
          <View style={{ width: 6, height: 6, borderRadius: 3, marginBottom: 3, backgroundColor: focused ? colors.accent : 'transparent' }} />
        ),
      }}
    >
      <Tab.Screen name="Week" component={WeekScreen} />
      <Tab.Screen name="Plan" component={PlanScreen} />
      <Tab.Screen name="History" component={HistoryScreen} />
      <Tab.Screen name="You" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

const stackHeader = {
  headerStyle: { backgroundColor: colors.bg },
  headerShadowVisible: false,
  headerTintColor: colors.ink,
  headerTitle: '',
};

export default function RootNavigator() {
  const { booting, goal } = useApp();

  if (booting) return <Splash />;

  // Treat a missing OR no-longer-existing goal (e.g. a saved 'running' after the
  // running plan was removed) as needing onboarding, so it prompts a clean re-pick.
  const needsOnboarding = !goal || !GOALS[goal];

  return (
    <NavigationContainer>
      {needsOnboarding ? (
        <OnboardingScreen />
      ) : (
        <Stack.Navigator>
          <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
          <Stack.Screen name="Equipment" component={EquipmentScreen} options={stackHeader} />
          <Stack.Screen name="Suggestion" component={SuggestionScreen} options={stackHeader} />
          <Stack.Screen
            name="Run"
            component={RunSessionScreen}
            options={{ presentation: 'fullScreenModal', headerShown: false }}
          />
          <Stack.Screen
            name="Goal"
            component={GoalScreen}
            options={{ ...stackHeader, presentation: 'modal', headerShown: true, title: 'Change plan' }}
          />
          <Stack.Screen
            name="Exercise"
            component={ExerciseScreen}
            options={{ ...stackHeader, presentation: 'modal', headerShown: true, title: 'How to' }}
          />
          <Stack.Screen
            name="About"
            component={AboutScreen}
            options={{ ...stackHeader, presentation: 'modal', headerShown: true, title: 'About' }}
          />
          <Stack.Screen
            name="SessionDetail"
            component={SessionDetailScreen}
            options={{ ...stackHeader, presentation: 'modal', headerShown: true, title: 'Session' }}
          />
        </Stack.Navigator>
      )}
    </NavigationContainer>
  );
}
