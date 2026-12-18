import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const isPages = mode === 'pages';

  return {
    base: isPages ? '/GoogleSheet_UI_auditor/' : '/',
    plugins: [react()],
    define: isPages
      ? {
          'import.meta.env.VITE_DEMO_MODE': JSON.stringify('true'),
        }
      : undefined,
    server: {
      port: 5174,
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:8005',
          changeOrigin: true,
        },
      },
    },
    build: {
      outDir: isPages ? 'dist-pages' : 'dist',
      emptyOutDir: true,
    },
  };
});

