import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { parseLineupRequest } from './debug/lineup/lineupRequest';
import { resolvePreferredRendererBackend } from './renderer/rendererPreference';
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

const ACTIVE_RUN_PHASES = new Set(['playing', 'upgrade', 'paused', 'boss_intro']);

function isMidRunPhase(): boolean {
  if (typeof document === 'undefined' || !document.body) return false;
  const phase = document.body.dataset.phase ?? document.body.dataset.state ?? '';
  return ACTIVE_RUN_PHASES.has(phase);
}

/**
 * Safe PWA Service Worker registration (`registerType: 'prompt'`):
 * Defers updates while a run is active (`playing`/`upgrade`/`paused`/`boss_intro`) so a new
 * deploy can never force-reload the tab mid-expedition; applies cleanly on return to Title.
 */
function registerDeferredServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || isElectronDesktop()) return;
  let pendingUpdate = false;
  const updateSW = registerSW({
    immediate: false,
    onNeedRefresh() {
      pendingUpdate = true;
    },
  });
  if (typeof document !== 'undefined' && document.body && typeof MutationObserver !== 'undefined') {
    const observer = new MutationObserver(() => {
      if (!pendingUpdate || isMidRunPhase()) return;
      if (document.body.dataset.phase === 'title') {
        pendingUpdate = false;
        void updateSW(true);
      }
    });
    observer.observe(document.body, { attributes: true, attributeFilter: ['data-phase'] });
  }
}

registerDeferredServiceWorker();

async function bootstrap(): Promise<void> {
  const lineup = parseLineupRequest(window.location.search);
  if (lineup) {
    const { mountAct1Lineup } = await import('./debug/lineup/act1Lineup');
    mountAct1Lineup(document.getElementById('root')!, lineup);
    return;
  }
  if (new URLSearchParams(window.location.search).get('medir') === 'sala') {
    const { mountGpuSpike } = await import('./debug/gpuSpike/spikePage');
    mountGpuSpike(document.getElementById('root')!);
    return;
  }
  if (typeof window !== 'undefined' && resolvePreferredRendererBackend({ search: window.location.search }).backend === 'hybrid') {
    const mod = await import('./renderer/hybrid/HybridRenderer');
    mod.registerHybridRendererBackend();
  }
  createRoot(document.getElementById('root')!).render(<App />);
  loadOptionalWebFonts();
}

void bootstrap();
