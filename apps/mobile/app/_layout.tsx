import { router, Stack, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../src/state/AuthContext';
import { PlanProvider, usePlan } from '../src/state/PlanContext';
import { brand } from '../src/theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <PlanProvider>
          <StatusBar style="light" />
          <Gate />
        </PlanProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

/** Direciona: sem login → login; sem plano → cadastro; com plano → abas. */
function Gate() {
  const { session, loading } = useAuth();
  const { plan, loading: planLoading } = usePlan();
  const segments = useSegments();
  const busy = loading || (!!session && planLoading);

  useEffect(() => {
    if (busy) return;
    const area = segments[0];
    if (!session) { if (area !== '(auth)') router.replace('/login'); return; }
    if (!plan) { if (area !== 'onboarding') router.replace('/onboarding'); return; }
    if (area === '(auth)' || area === 'onboarding') router.replace('/');
  }, [busy, session, plan, segments]);

  return (
    <>
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="session/[id]" options={{ presentation: 'modal' }} />
        <Stack.Screen name="injury" options={{ presentation: 'modal' }} />
      </Stack>
      {busy ? (
        <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', backgroundColor: brand.red }]}>
          <ActivityIndicator color="#fff" size="large" />
        </View>
      ) : null}
    </>
  );
}
