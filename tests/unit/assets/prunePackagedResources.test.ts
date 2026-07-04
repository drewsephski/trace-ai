import { describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const { prunePackagedAppResources } = require('../../../packages/shared-scripts/src/prune-packaged-resources');

function writeFixture(filePath: string) {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, 'fixture');
}

describe('prunePackagedAppResources', () => {
  it('removes native build leftovers while preserving runtime binaries', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'trace-prune-packaged-'));
    const resourcesDir = join(tmp, 'resources');
    const nodeModulesDir = join(resourcesDir, 'app.asar.unpacked', 'node_modules');

    writeFixture(join(nodeModulesDir, 'better-sqlite3', 'build', 'Release', 'better_sqlite3.node'));
    writeFixture(join(nodeModulesDir, 'better-sqlite3', 'build', 'Release', 'obj', 'gen', 'sqlite3', 'sqlite3.c'));
    writeFixture(join(nodeModulesDir, 'better-sqlite3', 'deps', 'sqlite3', 'sqlite3.c'));
    writeFixture(join(nodeModulesDir, 'better-sqlite3', 'src', 'better_sqlite3.cpp'));
    writeFixture(join(nodeModulesDir, 'node-pty', 'prebuilds', 'darwin-arm64', 'pty.node'));
    writeFixture(join(nodeModulesDir, 'node-pty', 'prebuilds', 'win32-x64', 'pty.node'));
    writeFixture(join(nodeModulesDir, 'web-tree-sitter', 'debug', 'tree-sitter.wasm'));
    writeFixture(join(nodeModulesDir, 'web-tree-sitter', 'lib', 'tree-sitter.wasm'));

    try {
      prunePackagedAppResources({
        resourcesDir,
        platform: 'darwin',
        arch: 'arm64',
      });

      expect(existsSync(join(nodeModulesDir, 'better-sqlite3', 'build', 'Release', 'better_sqlite3.node'))).toBe(true);
      expect(existsSync(join(nodeModulesDir, 'better-sqlite3', 'deps'))).toBe(false);
      expect(existsSync(join(nodeModulesDir, 'better-sqlite3', 'src'))).toBe(false);
      expect(existsSync(join(nodeModulesDir, 'node-pty', 'prebuilds', 'darwin-arm64', 'pty.node'))).toBe(true);
      expect(existsSync(join(nodeModulesDir, 'node-pty', 'prebuilds', 'win32-x64'))).toBe(false);
      expect(existsSync(join(nodeModulesDir, 'web-tree-sitter', 'debug'))).toBe(false);
      expect(existsSync(join(nodeModulesDir, 'web-tree-sitter', 'lib', 'tree-sitter.wasm'))).toBe(true);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
