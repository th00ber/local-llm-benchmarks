import { defineConfig } from 'vite'

export default defineConfig({
  root: 'src',
  server: {
    port: 8081,
    open: true
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true
  }
})
