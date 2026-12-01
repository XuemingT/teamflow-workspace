import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ['VITE_', 'REACT_APP_']);
  return {
    plugins: [react()],
    // Preserve existing split-hosting deployments while adopting Vite's env API.
    define: {
      'import.meta.env.REACT_APP_REMOTE_SERVER': JSON.stringify(env.REACT_APP_REMOTE_SERVER || ''),
    },
    build: {
      outDir: 'build',
      rollupOptions: {
        output: { manualChunks: { 'react-vendor': ['react', 'react-dom', 'react-router', 'react-router-dom'] } },
      },
    },
    server: {
      host: '127.0.0.1',
      port: 3000,
      strictPort: true,
      proxy: {
        '/api': 'http://127.0.0.1:4000',
        '/socket.io': { target: 'http://127.0.0.1:4000', ws: true },
      },
    },
  };
});
