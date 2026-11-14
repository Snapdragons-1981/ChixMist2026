import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text } from 'react-native';
import { COLORS } from '../utils/theme';

import LoginScreen from '../screens/LoginScreen';
import SignUpScreen from '../screens/SignUpScreen';
import HomeScreen from '../screens/HomeScreen';
import FleetMonitoringScreen from '../screens/FleetMonitoringScreen';
import AlertsScreen from '../screens/AlertsScreen';
import TripsScreen from '../screens/TripsScreen';
import DriversScreen from '../screens/DriversScreen';
import SettingsScreen from '../screens/SettingsScreen';
import ProfileScreen from '../screens/ProfileScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function TabIcon({ label, focused }) {
  const icons = {
    Dashboard: focused ? '📊' : '📈',
    'THI Monitoring': focused ? '🌡️' : '🌡️',
    Alerts: focused ? '🔔' : '🔕',
    Trips: focused ? '🗺️' : '🧭',
    Drivers: focused ? '👤' : '👥',
    Settings: focused ? '⚙️' : '⚙️',
    Profile: focused ? '👤' : '👤',
  };
  return (
    <Text style={{ fontSize: 18 }}>{icons[label] || '📄'}</Text>
  );
}

function OperatorTabs() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused }) => (
          <TabIcon label={route.name} focused={focused} />
        ),
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: COLORS.textMuted,
        tabBarStyle: {
          backgroundColor: COLORS.white,
          borderTopColor: COLORS.border,
          paddingBottom: 4,
          paddingTop: 4,
          height: 64,
        },
        tabBarLabelStyle: {
          fontSize: 10,
          fontWeight: '600',
        },
        headerStyle: {
          backgroundColor: COLORS.primary,
        },
        headerTintColor: COLORS.white,
        headerTitleStyle: {
          fontWeight: '700',
        },
      })}
    >
      <Tab.Screen
        name="Dashboard"
        component={HomeScreen}
        options={{ title: 'Dashboard' }}
      />
      <Tab.Screen name="THI Monitoring" component={FleetMonitoringScreen} options={{ title: 'THI Monitoring' }} />
      <Tab.Screen name="Alerts" component={AlertsScreen} />
      <Tab.Screen name="Trips" component={TripsScreen} />
      <Tab.Screen name="Drivers" component={DriversScreen} />
      <Tab.Screen name="Settings" component={SettingsScreen} />
      <Tab.Screen name="Profile" component={ProfileScreen} />
    </Tab.Navigator>
  );
}

export default function AppNavigator({ isLoggedIn }) {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {!isLoggedIn ? (
        <>
          <Stack.Screen name="Login" component={LoginScreen} />
          <Stack.Screen name="SignUp" component={SignUpScreen} />
        </>
      ) : (
        <Stack.Screen name="OperatorTabs" component={OperatorTabs} />
      )}
    </Stack.Navigator>
  );
}
