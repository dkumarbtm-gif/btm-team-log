import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  base: '/btm-team-log/',
  plugins: [preact()],
  // The Supabase SDK is loaded only once the app is set up (not for the local preview).
  build: { chunkSizeWarningLimit: 700 },
});
