import { describe, expect, it } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const { findInstallerArtifacts, verifyDesktopArtifactSize } = require('../../scripts/verify-desktop-artifact-size');

function writeFixture(filePath: string, size: number) {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, Buffer.alloc(size));
}

describe('desktop artifact size verification', () => {
  it('finds installer artifacts and ignores updater metadata', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'trace-artifact-size-'));

    try {
      writeFixture(join(tmp, 'Trace-1.0.0-mac-arm64.dmg'), 10);
      writeFixture(join(tmp, 'mac-arm64', 'Trace.app', 'Contents', 'Resources', 'hub', 'aionext-codex.zip'), 10);
      writeFixture(join(tmp, 'latest-mac.yml'), 10);

      expect(findInstallerArtifacts(tmp).map((artifact: { path: string }) => artifact.path)).toEqual([
        join(tmp, 'Trace-1.0.0-mac-arm64.dmg'),
      ]);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('rejects installer artifacts that exceed the configured budget', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'trace-artifact-size-'));

    try {
      writeFixture(join(tmp, 'Trace-1.0.0-mac-arm64.dmg'), 11);

      expect(() => verifyDesktopArtifactSize({ rootDir: tmp, maxBytes: 10 })).toThrow(
        'Desktop artifact size budget exceeded'
      );
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});
