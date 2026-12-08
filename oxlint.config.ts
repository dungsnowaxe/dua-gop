import { defineConfig } from 'oxlint';
import solidV2 from 'eslint-plugin-solid/configs/v2';

export default defineConfig({
  settings: solidV2.settings,
  ignorePatterns: [
    '**/dist/**',
    '**/styled-system/**',
    '**/.wrangler/**',
    '**/*.gen.*',
    '**/file-routes.d.ts',
    '**/migrations/**',
  ],
  overrides: [
    {
      files: ['apps/web/src/**/*.{ts,tsx}'],
      jsPlugins: ['eslint-plugin-solid'],
      rules: solidV2.rules,
    },
  ],
});
