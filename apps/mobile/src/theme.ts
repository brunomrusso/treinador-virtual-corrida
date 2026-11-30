import { useColorScheme } from 'react-native';

const light = { bg: '#f3f1ee', card: '#ffffff', ink: '#16181d', muted: '#5d626c', line: '#e3dfd9', accentText: '#a92e18', okBg: '#e4efe7', warnBg: '#fff6df' };
const dark = { bg: '#121315', card: '#1c1e22', ink: '#eef0f3', muted: '#9aa1ab', line: '#2c2f35', accentText: '#ff7a5c', okBg: '#1d3226', warnBg: '#2a2410' };
export const brand = { red: '#d23f25', trail: '#2f6b3a', ok: '#1f7a4a', warn: '#c58a00', phases: ['#e9a493', '#de6b4f', '#d23f25', '#7d8590'], trailPhases: ['#9cc3a3', '#5d9a69', '#2f6b3a', '#7d8590'] };

export type Colors = typeof light;
export function useColors(): Colors { return useColorScheme() === 'dark' ? dark : light; }
