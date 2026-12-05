import { Platform } from 'react-native';
import { fmtPace, fmtRaceTime, type RaceResult } from '@tvc/engine';
import { loadActivityDetail } from './strava';

/**
 * Card de prova para compartilhar (Instagram, WhatsApp): imagem 1080×1350 desenhada num canvas (só na web/PWA).
 * Traçado do Strava (quando ligado), nome, data e cidade, tempo, ritmo, distância, D+ e medalha.
 */
export const canShareCard = () => Platform.OS === 'web' && typeof document !== 'undefined';

const BG = '#090B0D', INK = '#F2F4F7', MUTED = '#8A94A3', ACCENT = '#B4FF00', LINE = '#232A33';
const MEDAL: Record<number, string> = { 1: '#F5C542', 2: '#C9D1DB', 3: '#D08A4E' };
const FONT_D = 'SpaceGrotesk_700Bold, "Space Grotesk", system-ui, sans-serif';
const FONT_B = 'Inter_400Regular, Inter, system-ui, sans-serif';
const FONT_S = 'Inter_600SemiBold, Inter, system-ui, sans-serif';

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise(res => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
}

/** Quebra o texto em até `max` linhas que caibam em `width` */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number): string[] {
  const words = text.split(/\s+/); const lines: string[] = []; let cur = '';
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width <= width || !cur) cur = t; else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > max) { lines.length = max; lines[max - 1] = lines[max - 1].replace(/\s*\S*$/, '…'); }
  return lines;
}

export async function renderRaceCard(r: RaceResult, opts: { medal?: 1 | 2 | 3; pr?: string | null; logoUrl?: string }): Promise<Blob> {
  const W = 1080, H = 1350, P = 84;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d')!;
  try { await (document as any).fonts?.ready; } catch { /* segue com a fonte que tiver */ }

  // Fundo com brilho verde discreto no topo
  ctx.fillStyle = BG; ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W * 0.75, 120, 40, W * 0.75, 120, 900);
  g.addColorStop(0, 'rgba(180,255,0,0.14)'); g.addColorStop(1, 'rgba(180,255,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  // Traçado do percurso (Strava), encaixado na metade de cima
  const box = { x: P, y: 150, w: W - 2 * P, h: 520 };
  let drewRoute = false;
  if (r.stravaId) {
    try {
      const d = await loadActivityDetail([r.stravaId]);
      const pts = d.profile.filter(p => p[4] != null && p[5] != null).map(p => [p[5] as number, p[4] as number]);
      if (pts.length > 1) {
        const lat0 = pts.reduce((a, p) => a + p[1], 0) / pts.length;
        const kx = Math.cos((lat0 * Math.PI) / 180);
        const xs = pts.map(p => p[0] * kx), ys = pts.map(p => -p[1]);
        const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
        const s = Math.min(box.w / (maxX - minX || 1), box.h / (maxY - minY || 1));
        const ox = box.x + (box.w - (maxX - minX) * s) / 2, oy = box.y + (box.h - (maxY - minY) * s) / 2;
        ctx.lineJoin = 'round'; ctx.lineCap = 'round';
        ctx.strokeStyle = 'rgba(180,255,0,0.25)'; ctx.lineWidth = 22; ctx.beginPath();
        xs.forEach((x, i) => { const X = ox + (x - minX) * s, Y = oy + (ys[i] - minY) * s; i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.stroke();
        ctx.strokeStyle = ACCENT; ctx.lineWidth = 8; ctx.stroke();
        const end = (i: number, fill: string) => { ctx.beginPath(); ctx.arc(ox + (xs[i] - minX) * s, oy + (ys[i] - minY) * s, 14, 0, Math.PI * 2); ctx.fillStyle = fill; ctx.fill(); ctx.lineWidth = 5; ctx.strokeStyle = BG; ctx.stroke(); };
        end(0, '#5EEAD4'); end(xs.length - 1, ACCENT);
        drewRoute = true;
      }
    } catch { /* sem traçado */ }
  }
  if (!drewRoute) {
    // Sem mapa: grande número da distância como elemento visual
    ctx.fillStyle = 'rgba(180,255,0,0.12)'; ctx.font = `700 360px ${FONT_D}`; ctx.textAlign = 'center';
    ctx.fillText(`${String(Math.round(r.km * 10) / 10).replace('.', ',')}K`, W / 2, box.y + box.h - 60);
    ctx.textAlign = 'left';
  }

  // Logo
  const logo = opts.logoUrl ? await loadImage(opts.logoUrl) : null;
  if (logo) { const lh = 58; ctx.drawImage(logo, P, 60, (logo.width / logo.height) * lh, lh); }
  else { ctx.fillStyle = ACCENT; ctx.font = `700 46px ${FONT_D}`; ctx.fillText('RUNQUIVO', P, 106); }

  // Medalha / recorde
  let y = 760;
  if (opts.pr || opts.medal) {
    const label = opts.pr ? `RECORDE PESSOAL · ${opts.pr.toUpperCase()}` : `${opts.medal}º MELHOR TEMPO NA DISTÂNCIA`;
    const color = opts.pr ? ACCENT : MEDAL[opts.medal!];
    ctx.font = `600 30px ${FONT_S}`;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = color; roundRect(ctx, P, y - 40, tw + 44, 56, 28); ctx.fill();
    ctx.fillStyle = BG; ctx.fillText(label, P + 22, y - 2);
    y += 60;
  }

  // Nome da prova
  ctx.fillStyle = INK; ctx.font = `700 68px ${FONT_D}`;
  for (const l of wrap(ctx, r.name, W - 2 * P, 2)) { y += 70; ctx.fillText(l, P, y); }
  const d = r.date;
  const where = [r.city, r.country && !/^bra[sz]il$/i.test(r.country) ? r.country : null].filter(Boolean).join(', ');
  ctx.fillStyle = MUTED; ctx.font = `400 32px ${FONT_B}`;
  y += 52; ctx.fillText(`${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}${where ? ` · ${where}` : ''}`, P, y);

  // Números
  y = Math.max(y + 60, 1090);
  ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(P, y - 70); ctx.lineTo(W - P, y - 70); ctx.stroke();
  const stats: [string, string][] = [
    ['TEMPO', r.timeSec ? fmtRaceTime(r.timeSec) : '—'],
    ['DISTÂNCIA', `${String(Math.round(r.km * 10) / 10).replace('.', ',')} km`],
    r.timeSec ? ['RITMO', `${fmtPace(r.timeSec / 60 / r.km)}/km`] : ['MODALIDADE', r.mode === 'trail' ? 'Trail' : 'Rua'],
    ...(r.dplus ? [['SUBIDA', `${r.dplus.toLocaleString('pt-BR')} m`] as [string, string]] : []),
  ];
  const colW = (W - 2 * P) / stats.length;
  stats.forEach(([k, v], i) => {
    const x = P + i * colW;
    ctx.fillStyle = MUTED; ctx.font = `600 24px ${FONT_S}`; ctx.fillText(k, x, y);
    ctx.fillStyle = i === 0 ? ACCENT : INK; ctx.font = `700 ${stats.length > 3 ? 50 : 58}px ${FONT_D}`; ctx.fillText(v, x, y + 66);
  });

  ctx.fillStyle = MUTED; ctx.font = `400 24px ${FONT_B}`; ctx.textAlign = 'right';
  ctx.fillText('runquivo · seu treinador de corrida', W - P, H - 50);
  return await new Promise<Blob>((res, rej) => cv.toBlob(b => (b ? res(b) : rej(new Error('Não foi possível gerar a imagem'))), 'image/png'));
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

/** Compartilha pela folha do sistema (celular) ou baixa o arquivo (computador). */
export async function shareOrDownload(blob: Blob, filename: string, title: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], filename, { type: 'image/png' });
  const nav = navigator as any;
  if (nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title }); return 'shared'; }
    catch (e: any) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'downloaded';
}
