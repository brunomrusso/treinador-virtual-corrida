import { Image, Pressable, type StyleProp, type ViewStyle } from 'react-native';

/**
 * Elementos oficiais de marca do Strava (Strava Brand Guidelines).
 * Os arquivos vêm do pacote oficial e não podem ser alterados (cor, proporção, texto).
 */

/** Botão oficial "Connect with Strava" — 48 px de altura (a versão @2x é escolhida automaticamente). */
export function ConnectWithStrava({ onPress, disabled, style }: { onPress: () => void; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Connect with Strava"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [{ alignSelf: 'flex-start', opacity: disabled ? 0.5 : pressed ? 0.85 : 1 }, style]}
    >
      <Image source={require('../../assets/strava/connect-with-strava.png')} style={{ width: 237, height: 48 }} resizeMode="contain" />
    </Pressable>
  );
}

/** Logo "Powered by Strava" — discreto, sempre menor que a marca do app. */
export function PoweredByStrava({ height = 14, style }: { height?: number; style?: StyleProp<ViewStyle> }) {
  const width = Math.round((365 / 37) * height);
  return (
    <Image
      accessibilityLabel="Powered by Strava"
      source={require('../../assets/strava/powered-by-strava.png')}
      style={[{ width, height, opacity: 0.85 }, style as any]}
      resizeMode="contain"
    />
  );
}
