import { fileRoutes } from 'filesystem-routing/vite';
import { defineConfig, type BuildEnvironment } from 'vite';
import { VitePWA, type VitePluginPWAAPI } from 'vite-plugin-pwa';
import solid from '@solidjs/vite-plugin';

const pwa = VitePWA({
  outDir: 'dist/client',
  registerType: 'autoUpdate',
  injectRegister: 'script',
  manifest: {
    name: 'Dưa Góp',
    short_name: 'Dưa Góp',
    description: 'Theo dõi gói dùng chung và chia tiền góp',
    display: 'standalone',
    start_url: '/',
    scope: '/',
    background_color: '#ffffff',
    theme_color: '#f8f4e8',
    lang: 'vi',
    icons: [
      { src: '/bat-dua-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/bat-dua-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/bat-dua-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  workbox: {
    skipWaiting: true,
    clientsClaim: true,
    globPatterns: ['index.html', 'registerSW.js', 'bat-dua*', 'assets/**/*.{js,css,svg,png,woff2}'],
    // Never serve cached shell or cached responses for API, hooks, or share links (§3).
    navigateFallbackDenylist: [/^\/(api|hooks|s)(\/|\?|$)/],
    runtimeCaching: [
      {
        urlPattern: ({ url }) =>
          url.origin === self.location.origin && /^\/(api|hooks|s)(\/|$)/.test(url.pathname),
        handler: 'NetworkOnly',
        options: { fetchOptions: { cache: 'no-store' } },
      },
    ],
  },
}).map((plugin) =>
  plugin.name === 'vite-plugin-pwa:build'
    ? // Skip early generation: the client shell does not exist until Solid has prerendered it.
      {
        ...plugin,
        closeBundle: undefined,
        applyToEnvironment: (env: BuildEnvironment) => env.name === 'client',
      }
    : plugin,
);

export default defineConfig({
  plugins: [
    solid({ start: true, extensions: ['.jsx', '.tsx'], diagnostics: true }),
    fileRoutes({ types: true }),
    pwa,
    {
      name: 'duagop:pwa-prerendered-shell',
      apply: 'build',
      buildApp: {
        order: 'post',
        async handler(builder) {
          const api: VitePluginPWAAPI | undefined = builder.config.plugins.find(
            (plugin) => plugin.name === 'vite-plugin-pwa',
          )?.api;
          if (!api) throw new Error('Missing Vite PWA build API');
          await api.generateSW();
        },
      },
    },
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
