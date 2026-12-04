import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName = 'back' | 'more' | 'clock' | 'chart' | 'trend' | 'user' | 'flag' | 'refresh' | 'mountain' | 'calendar' | 'lock' | 'info' | 'check' | 'close' | 'logo' | 'home';

/** Ícones de traço (stroke), no estilo do protótipo. */
export function Icon({ name, size = 20, color = '#F2F4F7', strokeWidth = 2 }: { name: IconName; size?: number; color?: string; strokeWidth?: number }) {
  const p = { fill: 'none', stroke: color, strokeWidth, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {name === 'back' && <Path d="M15 18l-6-6 6-6" {...p} />}
      {name === 'more' && <><Circle cx={5} cy={12} r={1.8} fill={color} /><Circle cx={12} cy={12} r={1.8} fill={color} /><Circle cx={19} cy={12} r={1.8} fill={color} /></>}
      {name === 'clock' && <><Circle cx={12} cy={12} r={9} {...p} /><Path d="M12 7v5l3 2" {...p} /></>}
      {name === 'chart' && <Path d="M4 20V10M10 20V4M16 20v-7M22 20H2" {...p} />}
      {name === 'trend' && <><Path d="M3 17l6-6 4 4 8-8" {...p} /><Path d="M15 7h6v6" {...p} /></>}
      {name === 'user' && <><Circle cx={12} cy={8} r={4} {...p} /><Path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" {...p} /></>}
      {name === 'flag' && <Path d="M4 21V4h12l-2 4 2 4H4" {...p} />}
      {name === 'refresh' && <><Path d="M21 12a9 9 0 1 1-3-6.7" {...p} /><Path d="M21 4v5h-5" {...p} /></>}
      {name === 'mountain' && <Path d="M3 20l6-10 4 6 3-4 5 8z" {...p} />}
      {name === 'calendar' && <><Rect x={3} y={4} width={18} height={17} rx={3} {...p} /><Path d="M3 9h18M8 2v4M16 2v4" {...p} /></>}
      {name === 'lock' && <><Rect x={4} y={11} width={16} height={10} rx={2} {...p} /><Path d="M8 11V7a4 4 0 0 1 8 0v4" {...p} /></>}
      {name === 'info' && <><Circle cx={12} cy={12} r={9} {...p} /><Path d="M12 8h.01M11 12h1v5h1" {...p} /></>}
      {name === 'check' && <Path d="M5 12l5 5 9-10" {...p} />}
      {name === 'close' && <Path d="M6 6l12 12M18 6L6 18" {...p} />}
      {name === 'home' && <Path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" {...p} />}
      {name === 'logo' && <Path d="M3 18l5-7 4 4 3-5 6 8" {...p} />}
    </Svg>
  );
}
