import { Platform } from 'react-native';

/** Mapbox GL JS (mapa interativo), carregado do servidor do Mapbox só quando o mapa é aberto. Só na web. */
const VERSION = '3.15.0';
let loading: Promise<any> | null = null;

export const MAPBOX_TOKEN = process.env.EXPO_PUBLIC_MAPBOX_TOKEN ?? '';
export const canUseLiveMap = () => Platform.OS === 'web' && typeof window !== 'undefined' && !!MAPBOX_TOKEN;

export function loadMapboxGL(): Promise<any> {
  if (!canUseLiveMap()) return Promise.reject(new Error('Mapa interativo indisponível'));
  const w = window as any;
  if (w.mapboxgl) return Promise.resolve(w.mapboxgl);
  if (loading) return loading;
  loading = new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = `https://api.mapbox.com/mapbox-gl-js/v${VERSION}/mapbox-gl.css`;
    document.head.appendChild(css);
    const js = document.createElement('script');
    js.src = `https://api.mapbox.com/mapbox-gl-js/v${VERSION}/mapbox-gl.js`;
    js.async = true;
    js.onload = () => { w.mapboxgl.accessToken = MAPBOX_TOKEN; resolve(w.mapboxgl); };
    js.onerror = () => { loading = null; reject(new Error('Não foi possível carregar o mapa')); };
    document.head.appendChild(js);
  });
  return loading;
}
