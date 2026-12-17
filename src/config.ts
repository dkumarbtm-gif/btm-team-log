import type { FirebaseOptions } from 'firebase/app';

/** public/app-config.json. None of these values are secret; the Entra client secret never goes here. */
export type AppConfig = { firebase: FirebaseOptions; tenantId: string; appUrl: string };

export async function loadConfig(): Promise<AppConfig> {
  const res = await fetch(`${import.meta.env.BASE_URL}app-config.json`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`app-config.json: ${res.status}`);
  return (await res.json()) as AppConfig;
}

/** Demo mode only on this Mac; anywhere else an unfinished config shows "not set up yet". */
export function configState(cfg: AppConfig, host: string): 'ready' | 'demo' | 'not-set-up' {
  const f = cfg.firebase ?? {};
  const ready = [f.apiKey, f.authDomain, f.projectId, f.appId, cfg.tenantId].every((v) => typeof v === 'string' && v.trim() !== '');
  if (ready) return 'ready';
  return host === 'localhost' || host === '127.0.0.1' ? 'demo' : 'not-set-up';
}
