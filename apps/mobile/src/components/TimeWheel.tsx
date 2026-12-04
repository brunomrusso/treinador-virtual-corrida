import { useEffect, useRef } from 'react';
import { Platform, ScrollView, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { c, f } from '../theme';

/**
 * Seletor de horário em roletas (hora · minutos · AM/PM), no estilo do relógio do celular.
 * Trabalha em 24 h por fora (hour 0–23); os minutos andam de 15 em 15.
 */
const ITEM = 40, VISIBLE = 5, PAD = ITEM * Math.floor(VISIBLE / 2);
const HOURS = Array.from({ length: 12 }, (_, i) => String(i + 1));          // 1..12
const MINUTES = [0, 15, 30, 45];
const AMPM = ['AM', 'PM'];
const web = Platform.OS === 'web';

function Wheel({ items, index, onIndex, width, label }: { items: string[]; index: number; onIndex: (i: number) => void; width: number; label: string }) {
  const ref = useRef<ScrollView>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const current = useRef(index);

  // valor mudou por fora (ou primeira vez): posiciona a roleta
  useEffect(() => {
    if (current.current !== index) { current.current = index; ref.current?.scrollTo({ y: index * ITEM, animated: false }); }
  }, [index]);

  const settle = (y: number) => {
    const i = Math.max(0, Math.min(items.length - 1, Math.round(y / ITEM)));
    ref.current?.scrollTo({ y: i * ITEM, animated: true });
    if (i !== current.current) { current.current = i; onIndex(i); }
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const y = e.nativeEvent.contentOffset.y;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => settle(y), 140); // parou de rolar: encaixa no item mais próximo
  };

  return (
    <ScrollView
      ref={ref}
      accessibilityLabel={`${label}: ${items[index]}`}
      style={[{ width, height: ITEM * VISIBLE }, web ? ({ scrollSnapType: 'y mandatory', scrollbarWidth: 'none' } as any) : null]}
      contentContainerStyle={{ paddingVertical: PAD }}
      showsVerticalScrollIndicator={false}
      snapToInterval={ITEM}
      decelerationRate="fast"
      scrollEventThrottle={32}
      onScroll={onScroll}
      onLayout={() => ref.current?.scrollTo({ y: index * ITEM, animated: false })}
      nestedScrollEnabled
    >
      {items.map((it, i) => {
        const d = Math.abs(i - index);
        return (
          <View key={it} style={[{ height: ITEM, alignItems: 'center', justifyContent: 'center' }, web ? ({ scrollSnapAlign: 'center' } as any) : null]}>
            <Text style={{ fontFamily: d === 0 ? f.semi : f.medium, fontSize: d === 0 ? 22 : 18, color: d === 0 ? c.ink : c.muted, opacity: d === 0 ? 1 : d === 1 ? 0.6 : 0.3 }}>{it}</Text>
          </View>
        );
      })}
    </ScrollView>
  );
}

export function TimeWheel({ hour, minute, onChange }: { hour: number; minute: number; onChange: (hour: number, minute: number) => void }) {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  const pm = hour >= 12;
  const mi = Math.max(0, MINUTES.indexOf(minute));
  const to24 = (h: number, isPm: boolean) => (h % 12) + (isPm ? 12 : 0);

  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: ITEM * VISIBLE }}>
        {/* faixa do item escolhido */}
        <View pointerEvents="none" style={{ position: 'absolute', left: -8, right: -8, top: PAD, height: ITEM, borderRadius: 12, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.line }} />
        <Wheel label="Hora" items={HOURS} index={h12 - 1} width={64} onIndex={i => onChange(to24(i + 1, pm), minute)} />
        <Text style={{ fontFamily: f.semi, fontSize: 22, color: c.ink }}>:</Text>
        <Wheel label="Minutos" items={MINUTES.map(m => String(m).padStart(2, '0'))} index={mi} width={64} onIndex={i => onChange(hour, MINUTES[i])} />
        <Wheel label="Período" items={AMPM} index={pm ? 1 : 0} width={64} onIndex={i => onChange(to24(h12, i === 1), minute)} />
      </View>
    </View>
  );
}
