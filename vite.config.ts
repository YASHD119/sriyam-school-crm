import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: 3001,
    host: true,
    allowedHosts: true,
    proxy: {
      '/api': {
        target: 'https://crm.sriyamschool.com',
        changeOrigin: true,
        secure: true
      },
      '/uploads': {
        target: 'https://crm.sriyamschool.com',
        changeOrigin: true,
        secure: true
      }
    }
  }
});
