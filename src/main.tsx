import { createRoot } from 'react-dom/client';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import App from './App.tsx';
import './index.css';
import { ensureServiceWorker } from './services/reminders';

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void ensureServiceWorker();
  });
}

createRoot(document.getElementById('root')!).render(<App />);
