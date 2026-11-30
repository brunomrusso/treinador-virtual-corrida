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
