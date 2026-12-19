import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/*.png', 'logo.svg', 'logo-wordmark.svg'],
      manifest: {
        name: 'GBJ I — Férias no Rio de Verão',
        short_name: 'GBJ I',
        description: 'Aventura e investigação em mundo aberto para jogar com os amigos.',
        lang: 'pt-BR',
        start_url: '/',
        display: 'fullscreen',
        orientation: 'landscape',
        background_color: '#1b1035',
        theme_color: '#ff7a1a',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,wasm,ogg,mp3,woff2}'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallbackDenylist: [/^\/api/],
      },
    }),
  ],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 3000,
    rollupOptions: {
      output: {
        manualChunks: { three: ['three'], r3f: ['@react-three/fiber', '@react-three/drei'], rapier: ['@react-three/rapier'] },
      },
    },
  },
  server: { port: 5173 },
});
