import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apiDir = resolve(repoRoot, 'apps/api');
const migrationsDir = resolve(apiDir, 'migrations');

const tempDir = mkdtempSync(join(tmpdir(), 'duagop-drizzle-check-'));

try {
  cpSync(migrationsDir, tempDir, { recursive: true });
  const before = readdirSync(tempDir).sort();

  execFileSync(
    'pnpm',
    [
      'exec',
      'drizzle-kit',
      'generate',
      '--dialect',
      'sqlite',
      '--schema',
      './src/db/schema.ts',
      '--out',
      tempDir,
    ],
    { cwd: apiDir, stdio: 'pipe' },
  );

  const after = readdirSync(tempDir).sort();
  if (JSON.stringify(before) !== JSON.stringify(after)) {
    const added = after.filter((f) => !before.includes(f));
    console.error(
      `Schema drift detected! Committed migrations in apps/api/migrations do not match apps/api/src/db/schema.ts.`,
    );
    console.error(`Uncommitted migrations that would be generated: ${added.join(', ')}`);
    console.error('Run `pnpm --filter @duagop/api db:generate` and commit the generated SQL.');
    process.exit(1);
  }

  console.log('check:schema passed — migrations match schema.ts.');
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
