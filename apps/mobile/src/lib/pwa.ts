import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

/**
 * App instalável pela web (PWA): ícone na tela inicial, abre em tela cheia, sem loja.
 * Android/Chrome/Edge: o navegador avisa que dá para instalar (beforeinstallprompt) e o app mostra o botão.
 * iPhone/iPad (Safari): não existe botão automático; o app mostra o caminho Compartilhar → Adicionar à Tela de Início.
 */
type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

const web = Platform.OS === 'web' && typeof window !== 'undefined';
let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(l => l());

if (web) {
  // Precisa ser registrado logo no início: o navegador dispara o evento uma vez, pouco depois de abrir a página
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e as InstallEvent; notify(); });
  window.addEventListener('appinstalled', () => { deferred = null; notify(); });
}

/** Registra o service worker (só no site publicado; em desenvolvimento atrapalharia o recarregamento). */
export function registerServiceWorker() {
  if (!web || !('serviceWorker' in navigator) || process.env.NODE_ENV !== 'production') return;
  const go = () => { navigator.serviceWorker.register('/sw.js').catch(() => { /* sem SW: o app funciona igual */ }); };
  // O código do app pode rodar depois do "load" da página: nesse caso, registra na hora
  if (document.readyState === 'complete') go(); else window.addEventListener('load', go, { once: true });
}

export function isStandalone() {
  if (!web) return true; // app nativo: já está "instalado"
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true;
}

export function isIOS() {
  if (!web) return false;
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

export type InstallState = 'installed' | 'prompt' | 'ios' | 'unsupported';

/** Em que situação está a instalação neste aparelho, atualizado quando o navegador libera ou o app é instalado. */
export function useInstallState(): InstallState {
  const calc = (): InstallState => (isStandalone() ? 'installed' : deferred ? 'prompt' : isIOS() ? 'ios' : 'unsupported');
  const [state, setState] = useState<InstallState>(calc);
  useEffect(() => {
    const l = () => setState(calc());
    listeners.add(l);
    l();
    return () => { listeners.delete(l); };
  }, []);
  return state;
}

/** Abre a janela de instalação do navegador. Devolve true se a pessoa aceitou. */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const ev = deferred;
  await ev.prompt();
  const { outcome } = await ev.userChoice;
  deferred = null;
  notify();
  return outcome === 'accepted';
}

const DISMISS_KEY = 'rq_install_dismissed';
export function installDismissed() { try { return localStorage.getItem(DISMISS_KEY) === '1'; } catch { return false; } }
export function dismissInstall() { try { localStorage.setItem(DISMISS_KEY, '1'); } catch { /* sem storage */ } }
