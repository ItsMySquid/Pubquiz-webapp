import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [vue(), tailwindcss()],
  server: {
    port: 5173,
    proxy: { '/api': process.env.PUBQUIZ_API_TARGET || 'http://localhost:3000', '/uploads': process.env.PUBQUIZ_API_TARGET || 'http://localhost:3000', '/socket.io': { target: process.env.PUBQUIZ_API_TARGET || 'http://localhost:3000', ws: true } },
  },
});
