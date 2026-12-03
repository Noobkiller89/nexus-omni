import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    server: {
      port: 2000,
      strictPort: true,
      host: '0.0.0.0',
      allowedHosts: true,
      watch: {
        // Evita que Vite recargue la página cuando el backend escribe en sus archivos de datos
        ignored: [
          '**/server/data/**',
          '**/server/uploads/**',
          '**/server/temp_share/**',
          '**/server/bot_profile/**',
          '**/.git/**',
        ],
      },
      proxy: {
        '/api': {
          target: env.VITE_BACKEND_URL || 'http://localhost:2001',
          changeOrigin: true,
        }
      }
    },
    plugins: [react()],
    define: {
      'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY)
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      }
    }
  };
});
