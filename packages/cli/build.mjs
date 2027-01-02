// Builds dist/: the command and, apart, the thread that converts documents (US-26), which the command starts by its path.
import path from 'node:path';
import { build } from 'esbuild';

// Another folder, for the test that runs what this builds.
const out = process.argv[2] ?? 'dist';
const common = { bundle: true, platform: 'node', format: 'esm', target: 'node24', logLevel: 'warning' };
await build({
  ...common,
  entryPoints: ['src/cli/index.ts'],
  outfile: path.join(out, 'index.js'),
  banner: { js: '#!/usr/bin/env node' },
});
await build({
  ...common,
  entryPoints: ['src/infrastructure/document-worker.ts'],
  outfile: path.join(out, 'document-worker.js'),
  // jszip and mammoth are CommonJS and ask for Node's modules with require.
  banner: { js: "import { createRequire } from 'node:module';\nconst require = createRequire(import.meta.url);" },
});
