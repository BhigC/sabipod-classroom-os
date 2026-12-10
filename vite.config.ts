import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['manifest-icon-192.svg', 'manifest-icon-512.svg'],
      manifest: {
        name: 'SomaLoop Classroom OS',
        short_name: 'SomaLoop',
        description:
          'Offline-first Grade 1 literacy and numeracy Classroom OS with bidirectional QR sync and Teacher TaRL Copilot.',
        theme_color: '#B45309',
        background_color: '#FFFBF4',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/manifest-icon-192.svg',
            sizes: '192x192',
            type: 'image/svg+xml',
            purpose: 'any',
          },
          {
            src: '/manifest-icon-512.svg',
            sizes: '512x512',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,json}'],
      },
    }),
  ],
});
