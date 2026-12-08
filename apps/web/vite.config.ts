import { fileRoutes } from 'filesystem-routing/vite';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import solid from '@solidjs/vite-plugin';

export default defineConfig({
  plugins: [
    solid({ start: true, extensions: ['.jsx', '.tsx'], diagnostics: true }),
    fileRoutes({ types: true }),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      manifest: {
        name: 'Dưa Góp',
        short_name: 'Dưa Góp',
        description: 'Theo dõi gói dùng chung và chia tiền góp',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        background_color: '#ffffff',
        theme_color: '#111827',
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,svg,png,woff2}'],
        // Never serve cached shell or cached responses for API, hooks, or share links (§3).
        navigateFallbackDenylist: [/^\/api\//, /^\/hooks\//, /^\/s\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.pathname.startsWith('/api/') ||
              url.pathname.startsWith('/hooks/') ||
              url.pathname.startsWith('/s/'),
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ],
  server: {
    port: 3000,
    proxy: {
      '/api': 'http://localhost:8787',
      '/hooks': 'http://localhost:8787',
    },
  },
  build: {
    target: 'esnext',
    assetsInlineLimit: 0,
  },
});
