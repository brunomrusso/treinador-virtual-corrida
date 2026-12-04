import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '../../src/components/Icon';
import { c, f } from '../../src/theme';

export default function TabsLayout() {
  // No app instalado (tela cheia) o sistema reserva a área da barra de gestos embaixo:
  // a barra de abas cresce na mesma medida para os nomes não serem cortados.
  const bottom = useSafeAreaInsets().bottom;
  return (
    <Tabs screenOptions={{
      headerShown: false,
      sceneStyle: { backgroundColor: c.bg },
      tabBarActiveTintColor: c.accent,
      tabBarInactiveTintColor: c.muted,
      tabBarStyle: { backgroundColor: c.surface2, borderTopColor: c.lineSoft, height: 62 + Math.max(bottom, 10), paddingTop: 8, paddingBottom: Math.max(bottom, 10) },
      tabBarLabelStyle: { fontSize: 11, fontFamily: f.medium },
    }}>
      <Tabs.Screen name="index" options={{ title: 'Início', tabBarIcon: ({ color }) => <Icon name="home" size={22} color={color} /> }} />
      <Tabs.Screen name="plan" options={{ title: 'Plano', tabBarIcon: ({ color }) => <Icon name="chart" size={22} color={color} /> }} />
      <Tabs.Screen name="progress" options={{ title: 'Evolução', tabBarIcon: ({ color }) => <Icon name="trend" size={22} color={color} /> }} />
      <Tabs.Screen name="races" options={{ title: 'Provas', tabBarIcon: ({ color }) => <Icon name="flag" size={22} color={color} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'Perfil', tabBarIcon: ({ color }) => <Icon name="user" size={22} color={color} /> }} />
    </Tabs>
  );
}
