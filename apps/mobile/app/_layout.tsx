import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold } from '@expo-google-fonts/inter';
import { SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { useFonts } from 'expo-font';
import { router, Stack, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../src/state/AuthContext';
import { PlanProvider, usePlan } from '../src/state/PlanContext';
import { c } from '../src/theme';
import { registerServiceWorker } from '../src/lib/pwa';

registerServiceWorker();

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ Inter_400Regular, Inter_500Medium, Inter_600SemiBold, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold });
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <PlanProvider>
          <StatusBar style="light" />
          {fontsLoaded ? <Gate /> : <Splash />}
        </PlanProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

function Splash() {
  return <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }]}><ActivityIndicator color={c.accent} size="large" /></View>;
}

/** Direciona: sem login → boas-vindas; sem plano → cadastro; com plano → abas. */
function Gate() {
  const { session, loading, consent } = useAuth();
  const { plan, loading: planLoading } = usePlan();
  const segments = useSegments();
  const busy = loading || (!!session && planLoading);

  useEffect(() => {
    if (busy) return;
    const area = segments[0];
    if (area === 'legal' || area === 'reset-password') return; // termos, privacidade e nova senha abrem com ou sem login
    if (!session) { if (area !== '(auth)') router.replace('/welcome'); return; }
    if (consent === 'missing') { if (area !== 'consent') router.replace('/consent'); return; }
    if (!plan) { if (area !== 'onboarding') router.replace('/onboarding'); return; }
    if (area === '(auth)' || area === 'onboarding' || area === 'consent') router.replace('/');
  }, [busy, session, plan, segments, consent]);

  return (
    <>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg }, animation: 'fade' }}>
        <Stack.Screen name="session/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="injury" options={{ presentation: 'modal' }} />
      </Stack>
      {busy ? <Splash /> : null}
    </>
  );
}
