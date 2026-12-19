import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiKey = env.GEMINI_API_KEY || process.env.GEMINI_API_KEY || '';
  return {
    plugins: [react()],
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(apiKey),
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      // Forward /api calls to the Express server (see server/).
      proxy: {
        '/api': `http://localhost:${env.API_PORT || 4000}`,
      },
    },
  };
});
