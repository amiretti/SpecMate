import { defineConfig } from 'vitest/config';

// `npm test`: unit, architecture and integration tests in seconds. The end-to-end check of AC-2 (npm ci, build and
// the template's own suite inside a created repo) takes minutes and needs network: `npm run test:e2e` (plan decision 7).
// `npm run coverage` adds v8 coverage and fails below the thresholds: 100 % of branches in the critical-zone modules
// (project-guard section 5). A module joins the list when its story is done with it covered.
export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    exclude: ['test/e2e/**', 'test/fixtures/**'],
    testTimeout: 60_000,
    coverage: {
      provider: 'v8',
      thresholds: {
        'src/domain/brief.ts': { branches: 100, functions: 100, lines: 100, statements: 100 },
        'src/domain/composition.ts': { branches: 100, functions: 100, lines: 100, statements: 100 },
        'src/domain/scenes.ts': { branches: 100, functions: 100, lines: 100, statements: 100 },
        'src/domain/map.ts': { branches: 100, functions: 100, lines: 100, statements: 100 },
        'src/domain/content.ts': { branches: 100, functions: 100, lines: 100, statements: 100 },
        'src/domain/documents.ts': { branches: 100, functions: 100, lines: 100, statements: 100 },
        'src/domain/html-to-markdown.ts': { branches: 100, functions: 100, lines: 100, statements: 100 },
        'src/domain/pdf-layout.ts': { branches: 100, functions: 100, lines: 100, statements: 100 },
      },
    },
  },
});
