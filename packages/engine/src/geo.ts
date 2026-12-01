/** Decodifica um trajeto no formato "encoded polyline" do Google (usado pelo Strava) em [lat, lng]. */
export function decodePolyline(str: string): [number, number][] {
  const out: [number, number][] = [];
  let i = 0, lat = 0, lng = 0;
  const next = () => {
    let result = 0, shift = 0, b: number;
    do { b = str.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20 && i <= str.length);
    return result & 1 ? ~(result >> 1) : result >> 1;
  };
  while (i < str.length) { lat += next(); lng += next(); out.push([lat / 1e5, lng / 1e5]); }
  return out;
}

/**
 * Projeta trajetos (lat/lng) num retângulo w×h, mantendo a proporção (longitude corrigida pela latitude)
 * e com margem. Devolve as linhas já em pixels.
 */
export function projectRoutes(routes: [number, number][][], w: number, h: number, pad = 16): [number, number][][] {
  const pts = routes.flat();
  if (!pts.length) return [];
  const lat0 = (Math.min(...pts.map(p => p[0])) + Math.max(...pts.map(p => p[0]))) / 2;
  const k = Math.cos((lat0 * Math.PI) / 180);
  const xs = pts.map(p => p[1] * k), ys = pts.map(p => p[0]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const spanX = Math.max(maxX - minX, 1e-6), spanY = Math.max(maxY - minY, 1e-6);
  const scale = Math.min((w - pad * 2) / spanX, (h - pad * 2) / spanY);
  const offX = (w - spanX * scale) / 2, offY = (h - spanY * scale) / 2;
  return routes.map(r => r.map(([la, lo]) => [offX + (lo * k - minX) * scale, offY + (maxY - la) * scale] as [number, number]));
}

/** Codifica [lat, lng] no formato "encoded polyline" (precisão 5), o inverso de decodePolyline. */
export function encodePolyline(pts: [number, number][]): string {
  let out = '', pLat = 0, pLng = 0;
  const enc = (v: number) => {
    let n = v < 0 ? ~(v << 1) : v << 1, s = '';
    while (n >= 0x20) { s += String.fromCharCode((0x20 | (n & 0x1f)) + 63); n >>= 5; }
    return s + String.fromCharCode(n + 63);
  };
  for (const [la, lo] of pts) {
    const lat = Math.round(la * 1e5), lng = Math.round(lo * 1e5);
    out += enc(lat - pLat) + enc(lng - pLng);
    pLat = lat; pLng = lng;
  }
  return out;
}

/** Simplifica o trajeto (Douglas-Peucker) até caber em `max` pontos, preservando a forma. */
export function simplifyRoute(pts: [number, number][], max = 200): [number, number][] {
  if (pts.length <= max) return pts;
  const dist = (p: [number, number], a: [number, number], b: [number, number]) => {
    const dx = b[1] - a[1], dy = b[0] - a[0];
    const len = dx * dx + dy * dy;
    if (!len) return Math.hypot(p[1] - a[1], p[0] - a[0]);
    const t = Math.max(0, Math.min(1, ((p[1] - a[1]) * dx + (p[0] - a[0]) * dy) / len));
    return Math.hypot(p[1] - (a[1] + t * dx), p[0] - (a[0] + t * dy));
  };
  const rdp = (eps: number) => {
    const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
    const stack: [number, number][] = [[0, pts.length - 1]];
    while (stack.length) {
      const [s, e] = stack.pop()!;
      let idx = -1, dmax = eps;
      for (let i = s + 1; i < e; i++) { const d = dist(pts[i], pts[s], pts[e]); if (d > dmax) { dmax = d; idx = i; } }
      if (idx > 0) { keep[idx] = 1; stack.push([s, idx], [idx, e]); }
    }
    return pts.filter((_, i) => keep[i]);
  };
  let eps = 1e-5, out = rdp(eps);
  while (out.length > max) { eps *= 1.6; out = rdp(eps); }
  return out;
}

export type MapStyle = 'dark' | 'outdoors';
const STYLE_ID: Record<MapStyle, string> = { dark: 'mapbox/dark-v11', outdoors: 'mapbox/outdoors-v12' };
const hex = (c: string) => c.replace('#', '');

/**
 * URL de imagem estática do Mapbox com o trajeto desenhado (contorno escuro + linha na cor do app),
 * marcador de início e de fim e enquadramento automático. Mantém a URL abaixo do limite (8192) simplificando os trajetos.
 */
export function staticMapUrl(opts: { routes: [number, number][][]; token: string; style: MapStyle; width: number; height: number; color?: string; startColor?: string }): string | null {
  const routes = opts.routes.filter(r => r.length > 1);
  if (!routes.length || !opts.token) return null;
  const color = hex(opts.color ?? '#C6F432'), startColor = hex(opts.startColor ?? '#5EEAD4');
  const w = Math.max(80, Math.min(1280, Math.round(opts.width))), h = Math.max(80, Math.min(1280, Math.round(opts.height)));
  let budget = Math.max(40, Math.floor(260 / routes.length));
  for (;;) {
    const enc = routes.map(r => encodeURIComponent(encodePolyline(simplifyRoute(r, budget))));
    const first = routes[0][0], last = routes[routes.length - 1][routes[routes.length - 1].length - 1];
    const ll = (p: [number, number]) => `${p[1].toFixed(5)},${p[0].toFixed(5)}`;
    const overlays = [
      ...enc.map(p => `path-7+0B0D10-0.55(${p})`),
      ...enc.map(p => `path-4+${color}-1(${p})`),
      `pin-s+${startColor}(${ll(first)})`,
      `pin-s+${color}(${ll(last)})`,
    ].join(',');
    const url = `https://api.mapbox.com/styles/v1/${STYLE_ID[opts.style]}/static/${overlays}/auto/${w}x${h}@2x?padding=36&access_token=${encodeURIComponent(opts.token)}`;
    if (url.length <= 8000 || budget <= 20) return url;
    budget = Math.floor(budget * 0.7);
  }
}
