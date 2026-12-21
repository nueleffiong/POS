import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { startOutboxSyncWorker } from './lib/outbox';

// Supabase POS outbox: flush queued sales on start, on reconnect, and
// every 30s. No-ops until Supabase env vars are set and a Supabase
// session exists (see SUPABASE_MIGRATION.md), so this is safe to start
// unconditionally at boot.
startOutboxSyncWorker();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Service worker registration optional in preview environments
    });
  });
}

createRoot(document.getElementById('root')!).render(<App />);

