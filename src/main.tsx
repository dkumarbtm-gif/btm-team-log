import { render } from 'preact';
import './styles.css';
import { configState, loadConfig } from './config';
import { App } from './ui/App';
import { NotSetUp } from './ui/Gate';

async function start() {
  const root = document.getElementById('app')!;
  try {
    const cfg = await loadConfig();
    const state = configState(cfg, window.location.hostname);
    if (state === 'not-set-up') { render(<NotSetUp />, root); return; }
    const store = state === 'demo'
      ? (await import('./store/demo')).createDemoStore()
      : (await import('./store/supabase')).createSupabaseStore((await import('./store/api')).createSupabaseApi(cfg.supabaseUrl, cfg.supabaseKey));
    render(<App store={store} appUrl={cfg.appUrl} />, root);
  } catch (e) {
    console.error(e);
    render(<NotSetUp />, root);
  }
}

void start();
