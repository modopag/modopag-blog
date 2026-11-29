// Roda um arquivo TS de teste/script com o esbuild que já vem com o Astro (sem dependência nova).
// Uso: node scripts/run-ts.mjs <arquivo.ts> [args...]
import { build } from 'esbuild';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const [entry, ...args] = process.argv.slice(2);
// Saída dentro de node_modules/.cache para os imports de pacotes resolverem.
mkdirSync(resolve('node_modules/.cache'), { recursive: true });
const dir = mkdtempSync(join(resolve('node_modules/.cache'), 'run-ts-'));
const out = join(dir, 'out.mjs');
try {
  await build({
    entryPoints: [resolve(entry)], bundle: true, platform: 'node', format: 'esm', outfile: out,
    alias: { '@': resolve('src') }, packages: 'external', logLevel: 'error',
  });
  const r = spawnSync(process.execPath, [entry.endsWith('.test.ts') ? '--test' : '', out, ...args].filter(Boolean), { stdio: 'inherit' });
  process.exitCode = r.status ?? 1;
} finally { rmSync(dir, { recursive: true, force: true }); }
