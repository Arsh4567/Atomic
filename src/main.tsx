import { createRoot } from 'react-dom/client';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import '@fontsource-variable/familjen-grotesk';
import App from './App.tsx';
import './index.css';
import { cacheAppForOffline } from './services/reminders';
import { initPwaInstallListeners } from './hooks/usePwaInstall';

initPwaInstallListeners();

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void cacheAppForOffline();
  });
}

// After a new release the old page can ask for a file that is gone. Load the new version, once.
window.addEventListener('vite:preloadError', (event) => {
  try {
    const last = Number(sessionStorage.getItem('elohabit.reloadedAt') ?? 0);
    if (!navigator.onLine || Date.now() - last < 60_000) return;
    sessionStorage.setItem('elohabit.reloadedAt', String(Date.now()));
  } catch {
    return;
  }
  event.preventDefault();
  window.location.reload();
});

createRoot(document.getElementById('root')!).render(<App />);
