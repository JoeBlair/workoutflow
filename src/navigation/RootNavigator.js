import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';

import { useApp } from '../context/AppContext';
import GoalScreen from '../screens/GoalScreen';
import OnboardingScreen from '../screens/OnboardingScreen';
import WeekScreen from '../screens/WeekScreen';
import PlanScreen from '../screens/PlanScreen';
import ProfileScreen from '../screens/ProfileScreen';
import AboutScreen from '../screens/AboutScreen';
import HistoryScreen from '../screens/HistoryScreen';
import SessionDetailScreen from '../screens/SessionDetailScreen';
import ProgressScreen from '../screens/ProgressScreen';
import WorkoutsScreen from '../screens/WorkoutsScreen';
import WorkoutRunScreen from '../screens/WorkoutRunScreen';
import EquipmentScreen from '../screens/EquipmentScreen';
import SuggestionScreen from '../screens/SuggestionScreen';
import RunSessionScreen from '../screens/RunSessionScreen';
import ExerciseScreen from '../screens/ExerciseScreen';
import TutorialScreen from '../screens/TutorialScreen';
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

// Filled icon when the tab is active, outline otherwise.
const tabIcon = (name) => ({
  tabBarIcon: ({ focused, color }) => (
    <Ionicons name={focused ? name : `${name}-outline`} size={24} color={color} />
  ),
});

function Tabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.line, height: 88, paddingTop: 8 },
        tabBarLabelStyle: { fontSize: 10.5, fontWeight: fonts.weightBold, letterSpacing: 0.6, textTransform: 'uppercase' },
      }}
    >
      <Tab.Screen name="Home" component={WeekScreen} options={tabIcon('home')} />
      <Tab.Screen name="Plan" component={PlanScreen} options={tabIcon('calendar')} />
      <Tab.Screen name="Workouts" component={WorkoutsScreen} options={tabIcon('barbell')} />
      <Tab.Screen name="History" component={HistoryScreen} options={tabIcon('time')} />
      <Tab.Screen name="You" component={ProfileScreen} options={tabIcon('person')} />
    </Tab.Navigator>
  );
}

const stackHeader = {
  headerStyle: { backgroundColor: colors.bg },
  headerShadowVisible: false,
  headerTintColor: colors.ink,
  headerTitle: '',
  // Show only the chevron on pushed screens — otherwise iOS leaks the previous
  // route name ("Tabs") as the back-button label.
  headerBackButtonDisplayMode: 'minimal',
};

export default function RootNavigator() {
  const { booting, days } = useApp();

  if (booting) return <Splash />;

  // No valid days/week yet (new user, or a legacy goal value like 'sc'/'running'
  // that no longer parses) → onboarding, for a clean re-pick.
  const needsOnboarding = !days;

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
            name="WorkoutRun"
            component={WorkoutRunScreen}
            options={{ presentation: 'fullScreenModal', headerShown: false }}
          />
          <Stack.Screen
            name="Tutorial"
            component={TutorialScreen}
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
          <Stack.Screen
            name="Progress"
            component={ProgressScreen}
            options={{ ...stackHeader, presentation: 'modal', headerShown: true, title: 'Progress' }}
          />
        </Stack.Navigator>
      )}
    </NavigationContainer>
  );
}
