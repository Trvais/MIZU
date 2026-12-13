import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  const destino = env.VITE_PROXY_TARGET || 'http://localhost:4000';
  return {
    plugins: [react()],
    server: {
      port: 5180,
      strictPort: true,
      proxy: { '/api': { target: destino, changeOrigin: true } },
    },
    preview: {
      port: 5180,
      strictPort: true,
      proxy: { '/api': { target: destino, changeOrigin: true } },
    },
    build: { chunkSizeWarningLimit: 1500 },
  };
});
