import { defineConfig } from 'vitest/config';

export default defineConfig({
  server: {
    port: 8081,
    strictPort: true,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
