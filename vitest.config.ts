import { defineConfig } from 'vitest/config';
import path from 'path';
import { execSync } from 'child_process';

const aliases = {
  '@/': path.resolve(__dirname, './packages/desktop/src') + '/',
  '@process/': path.resolve(__dirname, './packages/desktop/src/process') + '/',
  '@renderer/': path.resolve(__dirname, './packages/desktop/src/renderer') + '/',
  '@worker/': path.resolve(__dirname, './packages/desktop/src/process/worker') + '/',
  '@mcp/models/': path.resolve(__dirname, './packages/desktop/src/common/models') + '/',
  '@mcp/types/': path.resolve(__dirname, './packages/desktop/src/common') + '/',
  '@mcp/': path.resolve(__dirname, './packages/desktop/src/common') + '/',
};

const COVERAGE_RATCHET_THRESHOLD = {
  statements: 80,
  branches: 80,
  functions: 80,
  lines: 80,
} as const;

const isCoverageSourceFile = (filePath: string): boolean => {
  return (
    /^packages\/.+\/src\/.+\.(ts|tsx)$/.test(filePath) &&
    !filePath.endsWith('.d.ts') &&
    !filePath.includes('/tests/') &&
    !filePath.includes('.test.') &&
    !filePath.includes('.dom.test.')
  );
};

const getChangedCoverageFiles = (): string[] => {
  const explicitFiles = process.env.TRACE_COVERAGE_CHANGED_FILES;
  if (explicitFiles) {
    return explicitFiles
      .split(',')
      .map((file) => file.trim())
      .filter(isCoverageSourceFile);
  }

  if (process.env.TRACE_COVERAGE_RATCHET !== '1') {
    return [];
  }

  try {
    const baseRef = process.env.TRACE_COVERAGE_BASE_REF || 'origin/main';
    return execSync(`git diff --name-only --diff-filter=ACMR ${baseRef}...HEAD`, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .split('\n')
      .map((file) => file.trim())
      .filter(isCoverageSourceFile);
  } catch {
    return [];
  }
};

const changedFileCoverageThresholds = Object.fromEntries(
  getChangedCoverageFiles().map((file) => [file, COVERAGE_RATCHET_THRESHOLD])
);

export default defineConfig({
  resolve: {
    alias: aliases,
  },
  test: {
    globals: true,
    testTimeout: 10000,
    // Use projects to run different environments (Vitest 4+)
    projects: [
      // Node environment tests (existing tests)
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          include: [
            'tests/unit/**/*.test.ts',
            'tests/unit/**/test_*.ts',
            'tests/contract/**/*.test.ts',
            'tests/integration/**/*.test.ts',
            'tests/regression/**/*.test.ts',
          ],
          exclude: ['tests/unit/**/*.dom.test.ts', 'tests/unit/**/*.dom.test.tsx'],
          setupFiles: ['./tests/vitest.setup.ts'],
        },
      },
      // jsdom environment tests (React component/hook tests)
      {
        extends: true,
        test: {
          name: 'dom',
          environment: 'jsdom',
          include: ['tests/unit/**/*.dom.test.ts', 'tests/unit/**/*.dom.test.tsx'],
          setupFiles: ['./tests/vitest.dom.setup.ts'],
          testTimeout: 30000,
        },
      },
    ],
    benchmark: {
      include: ['tests/bench/**/*.bench.ts'],
      outputFile: './bench-results.json',
    },
    coverage: {
      provider: 'v8',
      reporter: ['text', 'text-summary', 'html', 'lcov'],
      reportsDirectory: './coverage',
      // Cover ALL source code by default — new files are automatically included.
      // Only exclude files that genuinely cannot be unit-tested (entry points,
      // type-only files, static assets, etc.).
      include: ['packages/desktop/src/**/*.{ts,tsx}', 'packages/**/src/**/*.{ts,tsx}'],
      exclude: [
        // Type declaration files (no runtime code)
        'packages/**/src/**/*.d.ts',

        // Electron entry points (require Electron runtime)
        'packages/desktop/src/index.ts',
        'packages/desktop/src/preload.ts',

        // Shims / polyfills
        'packages/desktop/src/common/utils/shims/**',

        // Pure type / constant files
        'packages/desktop/src/common/types/**',

        // Static assets and i18n JSON (no logic)
        'packages/desktop/src/renderer/**/*.json',
        'packages/desktop/src/renderer/**/*.svg',
        'packages/desktop/src/renderer/**/*.css',

        // i18n config (JSON-only)
        'packages/desktop/src/common/config/i18n-config.json',
      ],
      // Thresholds apply to the included file set.
      // Global coverage stays informational while legacy coverage ramps up.
      // Set TRACE_COVERAGE_RATCHET=1 (or TRACE_COVERAGE_CHANGED_FILES) to enforce
      // the stated 80% target on new/changed source files first.
      thresholds: {
        statements: 0,
        branches: 0,
        functions: 0,
        lines: 0,
        ...changedFileCoverageThresholds,
      },
    },
  },
});
