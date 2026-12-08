import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.env.WORKERS_CI !== '1') {
  console.error(
    'Refusing to deploy: deploy:ci only runs inside Cloudflare Workers Builds (WORKERS_CI=1).',
  );
  process.exit(1);
}

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = resolve(repoRoot, 'apps/api');

function run(cmd, args) {
  console.log(`> ${cmd} ${args.join(' ')}`);
  execFileSync(cmd, args, { cwd: apiDir, stdio: 'inherit' });
}

// 1. Log current D1 Time Travel bookmark before mutating the remote DB.
run('pnpm', ['exec', 'wrangler', 'd1', 'time-travel', 'info', 'DB']);

// 2. Apply committed Drizzle migrations; failure aborts deploy.
run('pnpm', ['exec', 'wrangler', 'd1', 'migrations', 'apply', 'DB', '--remote']);

// 3. Deploy the single Cloudflare Worker (API + built SPA assets).
run('pnpm', ['exec', 'wrangler', 'deploy']);
