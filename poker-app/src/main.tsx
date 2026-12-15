import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import './styles/global.css';

// Offline-App: Service Worker nur in der gebauten Seite (nicht im Entwicklungsserver) anmelden.
// Bei integrale (GitHub Pages) ohne Service Worker, damit nach Updates nie alte Dateien hängen bleiben.
const INTEGRALE = import.meta.env.VITE_INTEGRALE === '1';
if (import.meta.env.PROD && !INTEGRALE && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}

// integrale-Kopfzeile (Navigation und gemeinsames Guthaben) von der Hauptseite einbinden.
if (INTEGRALE) {
  const v = import.meta.env.VITE_BUILD_ID ?? '';
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = new URL(`../css/header.css?v=${v}`, location.href).href;
  document.head.appendChild(css);
  import(/* @vite-ignore */ new URL(`../js/header.js?v=${v}`, location.href).href).catch(() => undefined);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
