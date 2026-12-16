import { defineConfig } from 'vite';

// `npm run start` serves the app on port 8081 via the Vite dev server.
export default defineConfig({
  server: {
    port: 8081,
    strictPort: true,
    host: true,
  },
  build: {
    outDir: 'dist',
  },
});