import './index.css';
import { initializeSavedStorage } from './state/savedStorage';

async function start() {
  try {
    await initializeSavedStorage();
    await import('./mountApp');
  } catch (error) {
    console.error('Could not start SkiWays.', error);
    const root = document.getElementById('root');
    if (root) {
      root.setAttribute('role', 'alert');
      root.textContent = 'SkiWays could not start. Close and reopen the app before clearing any data.';
    }
  }
}

void start();
