import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';

// UI test files opt into jsdom with a `// @vitest-environment jsdom` comment.
export default defineConfig({
  plugins: [preact()],
  test: { environment: 'node', testTimeout: 20000 },
});
