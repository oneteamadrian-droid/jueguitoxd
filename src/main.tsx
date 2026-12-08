import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { parseRendererBackend } from './renderer/rendererContract';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  registerSW({ immediate: true });
}

async function bootstrap(): Promise<void> {
  if (typeof window !== 'undefined' && parseRendererBackend(window.location.search) === 'pixi') {
    const mod = await import('./renderer/pixi/PixiGameRenderer');
    mod.registerPixiRendererBackend();
  }
  createRoot(document.getElementById('root')!).render(<App />);
}

void bootstrap();
