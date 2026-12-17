import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

export default defineConfig({
  base: '/btm-team-log/',
  plugins: [preact()],
  // The Firebase SDK is one ~580 kB chunk, loaded only once the app is set up.
  build: { chunkSizeWarningLimit: 700 },
});
