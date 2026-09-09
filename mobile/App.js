import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { AuthProvider, useAuth } from './src/contexts/AuthContext';
import { TruckProvider } from './src/contexts/TruckContext';
import AppNavigator from './src/navigation/AppNavigator';

function RootNav() {
  const { currentUser } = useAuth();
  return (
    <TruckProvider>
      <AppNavigator isLoggedIn={!!currentUser} />
    </TruckProvider>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <NavigationContainer>
        <RootNav />
        <StatusBar style="light" />
      </NavigationContainer>
    </AuthProvider>
  );
}
