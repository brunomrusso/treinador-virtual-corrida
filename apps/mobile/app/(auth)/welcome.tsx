import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { Icon, type IconName } from '../../src/components/Icon';
import { Btn, Display, T } from '../../src/components/ui';
import { c, f } from '../../src/theme';

const BENEFITS: [IconName, string][] = [
  ['refresh', 'Perdeu um treino ou se lesionou? O plano se readapta.'],
  ['mountain', 'Trail de verdade: cada treino em trilha, esteira ou rua.'],
  ['calendar', 'Você escolhe os dias. A gente encaixa o resto.'],
];

/** Tela de início: o que o app faz, em uma olhada. */
export default function Welcome() {
  const insets = useSafeAreaInsets();
  const [w, setW] = useState(390);
  const s = w / 390;
  const profile = [[0, 230], [40, 210], [70, 218], [110, 160], [140, 175], [175, 110], [205, 130], [240, 60], [275, 92], [300, 80], [335, 130], [365, 118], [390, 140]]
    .map(([x, y]) => `${x * s},${y}`).join(' L');
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} onLayout={e => setW(e.nativeEvent.layout.width)}>
      <Svg width={w} height={300} style={{ position: 'absolute', top: 0, left: 0 }} accessibilityElementsHidden>
        {[60, 90, 120, 150, 180, 210, 240, 270].map((y, i) => (
          <Path key={i} d={`M-20 ${y} C ${60 * s} ${y - 40}, ${120 * s} ${y + 40}, ${200 * s} ${y - 10} S ${330 * s} ${y - 60}, ${w + 30} ${y}`} stroke="#1E242C" strokeWidth={1.2} fill="none" />
        ))}
        <Path d={`M${profile} L${w},300 L0,300 Z`} fill="#12161B" />
        <Path d={`M${profile}`} stroke={c.accent} strokeWidth={3} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        <Circle cx={240 * s} cy={60} r={6} fill={c.bg} stroke={c.accent} strokeWidth={3} />
      </Svg>

      <View style={{ paddingTop: insets.top + 20, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="logo" size={20} color={c.accentInk} strokeWidth={2.4} />
        </View>
        <Display size={18}>Passada</Display>
      </View>

      <View style={{ marginTop: 'auto', paddingHorizontal: 24, paddingBottom: insets.bottom + 24, gap: 22, maxWidth: 560, width: '100%', alignSelf: 'center' }}>
        <View style={{ gap: 12 }}>
          <Display size={40} style={{ lineHeight: 42 }}>Seu treinador de corrida. Do primeiro 5 km à ultra.</Display>
          <T muted size={16}>Planilha feita para o seu histórico e para a sua prova — e que se refaz quando a vida acontece.</T>
        </View>
        <View style={{ gap: 12 }}>
          {BENEFITS.map(([icon, text]) => (
            <View key={icon} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: c.raised, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={icon} size={18} color={c.accent} />
              </View>
              <T style={{ flex: 1, fontFamily: f.body }}>{text}</T>
            </View>
          ))}
        </View>
        <View style={{ gap: 6 }}>
          <Btn label="Montar meu plano grátis" onPress={() => router.push({ pathname: '/login', params: { mode: 'up' } })} style={{ minHeight: 56 }} />
          <Btn label="Já tenho conta · Entrar" kind="ghost" onPress={() => router.push({ pathname: '/login', params: { mode: 'in' } })} />
        </View>
      </View>
    </View>
  );
}
