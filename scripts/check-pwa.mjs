import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';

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

const launcherIcons = [];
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
  launcherIcons.push(icon.src);
}

function checkWorker(source) {
  const origin = 'https://pwa-check.invalid';
  const shell = '/index.html';
  const shellFiles = new Set([
    shell,
    '/registerSW.js',
    '/manifest.webmanifest',
    '/bat-dua.svg',
    ...launcherIcons,
  ]);
  const precached = new Set();
  const routes = [];

  class NetworkOnly {
    constructor(options) {
      this.options = options;
    }
  }

  class NavigationRoute {
    constructor(handler, { allowlist = [/./], denylist = [] } = {}) {
      this.handler = handler;
      // Workbox NavigationRoute tests pathname + search, with denylist taking precedence.
      this.match = ({ url, request }) => {
        const path = url.pathname + url.search;
        return (
          request.mode === 'navigate' &&
          !denylist.some((pattern) => pattern.test(path)) &&
          allowlist.some((pattern) => pattern.test(path))
        );
      };
    }
  }

  const workbox = {
    clientsClaim() {},
    cleanupOutdatedCaches() {},
    precacheAndRoute(entries, options = {}) {
      if (Object.keys(options).length) throw new Error('Unsupported Workbox precache options');
      for (const entry of entries) {
        const raw = typeof entry === 'string' ? entry : entry.url;
        const path = new URL(raw, origin).pathname;
        const isAsset = /^\/assets\/(?:[\w.-]+\/)*[\w.-]+\.(js|css|svg|png|woff2)$/.test(path);
        if ((raw !== path && `/${raw}` !== path) || (!shellFiles.has(path) && !isAsset)) {
          throw new Error(`Non-shell precache URL: ${raw}`);
        }
        if (!statSync(resolve(distDir, path.slice(1)), { throwIfNoEntry: false })?.isFile()) {
          throw new Error(`Missing precached file: ${path}`);
        }
        precached.add(path);
      }
    },
    createHandlerBoundToURL(raw) {
      const { origin: target, pathname, search } = new URL(raw, origin);
      if (target !== origin || search || !precached.has(pathname)) {
        throw new Error(`Navigation fallback is not precached: ${raw}`);
      }
      return pathname;
    },
    NetworkOnly,
    NavigationRoute,
    registerRoute(route, handler, method = 'GET') {
      if (route instanceof NavigationRoute) {
        routes.push({ match: route.match, handler: route.handler, method: 'GET' });
      } else if (typeof route === 'function') {
        routes.push({ match: route, handler, method });
      } else {
        throw new Error('Unsupported Workbox route registration');
      }
    },
  };
  const define = (dependencies, factory) => {
    const [dependency] = dependencies;
    if (dependencies.length !== 1 || !/^\.\/[\w-]+$/.test(dependency)) {
      throw new Error('Unsupported generated service worker module');
    }
    if (!statSync(resolve(distDir, `${dependency}.js`), { throwIfNoEntry: false })?.isFile()) {
      throw new Error(`Missing generated service worker module: ${dependency}.js`);
    }
    factory(workbox);
  };

  // Evaluate trusted local build output against just the generated Workbox API.
  // No imports, real network, or cache side effects; bound registration and matching.
  const context = createContext(
    { self: { define, location: new URL(origin), skipWaiting() {} }, define, URL },
    { codeGeneration: { strings: false, wasm: false }, microtaskMode: 'afterEvaluate' },
  );
  runInContext(source, context, { filename: 'sw.js', timeout: 1000 });
  if (!precached.has(shell)) throw new Error(`Missing ${shell} from precache`);

  function handlerFor(path, mode) {
    const url = new URL(path, origin);
    // Workbox uses the first matching route for the request method.
    context.matchRoute = () =>
      routes.find(
        ({ method, match }) =>
          method === 'GET' && match({ url, request: { mode, method }, sameOrigin: true }),
      )?.handler;
    return runInContext('matchRoute()', context, { timeout: 1000 });
  }

  for (const prefix of ['/api', '/hooks', '/s']) {
    for (const path of [prefix, `${prefix}?check=1`, `${prefix}/`, `${prefix}/fixture/nested`]) {
      for (const mode of ['navigate', 'same-origin']) {
        const handler = handlerFor(path, mode);
        if (
          !(handler instanceof NetworkOnly) ||
          handler.options?.fetchOptions?.cache !== 'no-store' ||
          handler.options?.plugins?.length
        ) {
          throw new Error(`Expected NetworkOnly with no-store for ${mode} GET ${path}`);
        }
      }
    }
  }
  for (const path of ['/', '/settings?check=1']) {
    if (handlerFor(path, 'navigate') !== shell) {
      throw new Error(`Expected the precached shell for navigation to ${path}`);
    }
  }
}

const swPath = resolve(distDir, 'sw.js');
if (!existsSync(swPath)) {
  fail(`Missing ${swPath}`);
}
try {
  checkWorker(readFileSync(swPath, 'utf8'));
} catch (error) {
  fail(`Invalid service worker policy: ${error.message}`);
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
  'check:pwa passed — standalone manifest, launcher icons, shell precache, network-only routes, and robots.txt verified.',
);
