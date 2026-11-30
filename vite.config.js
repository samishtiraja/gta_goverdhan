import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    open: false,
    allowedHosts: ['coleman-impennate-verdie.ngrok-free.dev', '.ngrok-free.dev'],
  },
  preview: {
    port: 4173,
    host: true,
    allowedHosts: ['coleman-impennate-verdie.ngrok-free.dev', '.ngrok-free.dev'],
  },
});
