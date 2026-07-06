import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

const {
  getActionsArtifactName,
  getActionsArtifactMissingMessage,
  getAioncoreCacheDir,
  prepareAioncore,
} = require('../../../packages/shared-scripts/src/prepare-aioncore');

describe('prepare-aioncore GitHub Actions artifact resolver', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    delete process.env.TRACE_AIONCORE_CACHE_DIR;

    for (const dir of tempDirs.splice(0)) {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it.each([
    ['win32', 'x64', 'aioncore-manual-windows-x64'],
    ['win32', 'arm64', 'aioncore-manual-windows-arm64'],
    ['darwin', 'x64', 'aioncore-manual-macos-x64'],
    ['darwin', 'arm64', 'aioncore-manual-macos-arm64'],
    ['linux', 'x64', 'aioncore-manual-linux-x64'],
    ['linux', 'arm64', 'aioncore-manual-linux-arm64'],
  ])('maps %s-%s to %s', (platform, arch, artifactName) => {
    expect(getActionsArtifactName(platform, arch)).toBe(artifactName);
  });

  it('explains which Trace Core manual artifact is missing for the requested platform', () => {
    expect(
      getActionsArtifactMissingMessage({
        runId: '27319522909',
        platform: 'win32',
        arch: 'x64',
        expectedArtifactName: 'aioncore-manual-windows-x64',
        availableArtifactNames: ['aioncore-manual-macos-arm64', 'aioncore-manual-linux-x64'],
      })
    ).toBe(
      [
        'Trace Core run 27319522909 does not contain artifact [ aioncore-manual-windows-x64 ] required for [ win32-x64 ].',
        'Available artifacts: aioncore-manual-macos-arm64, aioncore-manual-linux-x64.',
        'Re-run Trace Core Manual Build with platform [ windows-x64 ] or all.',
      ].join(' ')
    );
  });

  it('allows CI and local builds to override the Trace Core archive cache directory', () => {
    process.env.TRACE_AIONCORE_CACHE_DIR = '/tmp/trace-aioncore-cache';

    expect(getAioncoreCacheDir()).toBe('/tmp/trace-aioncore-cache');
  });

  it('reuses an existing slim download-mode bundle when the manifest matches', () => {
    const projectRoot = mkdtempSync(join(tmpdir(), 'trace-aioncore-reuse-'));
    tempDirs.push(projectRoot);

    const runtimeDir = join(projectRoot, 'resources', 'bundled-aioncore', 'darwin-arm64');
    mkdirSync(runtimeDir, { recursive: true });
    writeFileSync(join(runtimeDir, 'aioncore'), 'existing');
    writeFileSync(
      join(runtimeDir, 'manifest.json'),
      JSON.stringify(
        {
          platform: 'darwin',
          arch: 'arm64',
          version: 'v0.1.40',
          generatedAt: '2026-07-03T00:00:00.000Z',
          sourceType: 'download',
          source: { url: 'https://example.test/aioncore.tar.gz' },
          managedResourcesMode: 'download',
          files: ['aioncore'],
        },
        null,
        2
      ) + '\n'
    );

    const result = prepareAioncore({
      projectRoot,
      platform: 'darwin',
      arch: 'arm64',
      version: 'v0.1.40',
      managedResourcesMode: 'download',
    });

    expect(result).toEqual({ prepared: true, dir: runtimeDir, sourceType: 'download' });
  });
});
