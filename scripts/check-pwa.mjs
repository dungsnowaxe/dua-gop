import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = resolve(repoRoot, 'apps/web/dist/client');

function fail(message) {
  console.error(`check:pwa failed: ${message}`);
  process.exit(1);
}

const manifestPath = resolve(distDir, 'manifest.webmanifest');
if (!existsSync(manifestPath)) {
  fail(`Missing ${manifestPath}`);
}

const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
if (manifest.display !== 'standalone') {
  fail(`Expected manifest.display === "standalone", got "${manifest.display}"`);
}

const swPath = resolve(distDir, 'sw.js');
if (!existsSync(swPath)) {
  fail(`Missing ${swPath}`);
}

const swSource = readFileSync(swPath, 'utf8');
if (!swSource.includes('/api/') || !swSource.includes('/s/')) {
  fail('Service worker is missing explicit /api/ and /s/ exclusions');
}
if (!swSource.includes('NetworkOnly')) {
  fail('Service worker must enforce NetworkOnly for /api/, /hooks/, and /s/');
}

const robotsPath = resolve(distDir, 'robots.txt');
if (!existsSync(robotsPath)) {
  fail(`Missing ${robotsPath}`);
}
const robots = readFileSync(robotsPath, 'utf8');
if (!robots.includes('Disallow: /s/')) {
  fail('robots.txt must disallow /s/');
}

console.log('check:pwa passed — manifest, service worker rules, and robots.txt verified.');
