import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { parseRendererBackend } from './renderer/rendererContract';
import App from './App.tsx';
import './index.css';

const OPTIONAL_WEB_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500;700&family=Outfit:wght@600;700;800&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap';

function isLocalOrLanHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]') return true;
  return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);
}

function isElectronDesktop(): boolean {
  return typeof window !== 'undefined' && Boolean((window as { desktopLan?: unknown }).desktopLan);
}

/**
 * Progressive-enhancement webfont loader: never blocks offline/LAN/Electron startup.
 * On offline/LAN/Electron, system fallback fonts render immediately with zero external requests.
 */
function loadOptionalWebFonts(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (isElectronDesktop() || isLocalOrLanHost(window.location.hostname)) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = OPTIONAL_WEB_FONTS_URL;
  link.media = 'print';
  link.onload = () => {
    link.media = 'all';
  };
  document.head.appendChild(link);
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator && !isElectronDesktop()) {
  registerSW({ immediate: true });
}

async function bootstrap(): Promise<void> {
  if (typeof window !== 'undefined' && parseRendererBackend(window.location.search) === 'pixi') {
    const mod = await import('./renderer/pixi/PixiGameRenderer');
    mod.registerPixiRendererBackend();
  }
  createRoot(document.getElementById('root')!).render(<App />);
  loadOptionalWebFonts();
}

void bootstrap();
