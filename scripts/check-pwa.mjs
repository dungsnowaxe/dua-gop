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

for (const [size, purpose] of [
  [192, 'any'],
  [512, 'any'],
  [512, 'maskable'],
]) {
  const icon = manifest.icons?.find(
    (entry) => entry.sizes === `${size}x${size}` && (entry.purpose ?? 'any') === purpose,
  );
  if (icon?.type !== 'image/png' || !/^\/[\w-]+\.png$/.test(icon.src)) {
    fail(`Missing local ${size}x${size} PNG icon (${purpose})`);
  }
  const iconPath = resolve(distDir, icon.src.slice(1));
  if (!existsSync(iconPath)) fail(`Missing ${iconPath}`);
  const png = readFileSync(iconPath);
  if (
    png.length < 24 ||
    png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' ||
    png.readUInt32BE(16) !== size ||
    png.readUInt32BE(20) !== size
  ) {
    fail(`${icon.src} is not a ${size}x${size} PNG`);
  }
}

const swPath = resolve(distDir, 'sw.js');
if (!existsSync(swPath)) {
  fail(`Missing ${swPath}`);
}

const robotsPath = resolve(distDir, 'robots.txt');
if (!existsSync(robotsPath)) {
  fail(`Missing ${robotsPath}`);
}
const robots = readFileSync(robotsPath, 'utf8');
if (!robots.includes('Disallow: /s/')) {
  fail('robots.txt must disallow /s/');
}

console.log(
  'check:pwa passed — standalone manifest, launcher icons, service worker output, and robots.txt verified.',
);
