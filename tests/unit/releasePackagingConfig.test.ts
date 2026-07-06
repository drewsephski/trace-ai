import { describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { desktopDownloadGroups, releaseBase, releaseVersion } from '../../packages/web/lib/landing-content';

const projectRoot = resolve(__dirname, '../..');

function readProjectFile(path: string): string {
  return readFileSync(resolve(projectRoot, path), 'utf8');
}

function yamlBlock(content: string, key: string): string {
  const startMatch = content.match(new RegExp(`^${key}:\\s*$`, 'm'));
  if (!startMatch || startMatch.index === undefined) return '';

  const blockStart = startMatch.index + startMatch[0].length;
  const rest = content.slice(blockStart);
  const nextTopLevelKey = rest.search(/^[a-zA-Z][a-zA-Z0-9]*:\s*$/m);
  return nextTopLevelKey === -1 ? rest : rest.slice(0, nextTopLevelKey);
}

describe('release packaging configuration', () => {
  it('keeps landing package and download metadata on the current release version', () => {
    const rootPackage = JSON.parse(readProjectFile('package.json')) as { version: string };
    const webPackage = JSON.parse(readProjectFile('packages/web/package.json')) as { version: string };
    const landingContent = readProjectFile('packages/web/lib/landing-content.ts');

    expect(webPackage.version).toBe(rootPackage.version);
    expect(landingContent).toContain(`export const releaseVersion = '${rootPackage.version}';`);
  });

  it('keeps mac zip artifacts enabled', () => {
    const config = readProjectFile('packages/desktop/electron-builder.yml');
    const macBlock = yamlBlock(config, 'mac');

    expect(macBlock).toContain('    - dmg');
    expect(macBlock).toContain('    - zip');
  });

  it('does not build Windows zip artifacts', () => {
    const config = readProjectFile('packages/desktop/electron-builder.yml');
    const winBlock = yamlBlock(config, 'win');

    expect(winBlock).toContain('    - nsis');
    expect(winBlock).not.toContain('    - zip');
  });

  it('uploads mac zip artifacts without a stale Windows zip glob', () => {
    const workflow = readProjectFile('.github/workflows/_build-reusable.yml');

    expect(workflow).toContain('out/Trace-*-mac-*.zip');
    expect(workflow).not.toContain('out/Trace-*-win32-*.zip');
  });

  it('retries mac prepackaged builds with both dmg and zip targets', () => {
    const script = readProjectFile('scripts/build-with-builder.js');

    expect(script).toMatch(/--mac\s+dmg\s+zip\s+--\$\{targetArch\}\s+--prepackaged/);
  });

  it('builds desktop release artifacts in slim managed-resource mode', () => {
    const workflow = readProjectFile('.github/workflows/_build-reusable.yml');
    const prepareScript = readProjectFile('scripts/prepareAioncore.js');

    expect(workflow).toContain('TRACE_MANAGED_RESOURCES_MODE: download');
    expect(prepareScript).toContain("process.env.TRACE_MANAGED_RESOURCES_MODE === 'bundled' ? 'bundled' : 'download'");
  });

  it('caches Trace Core release archives across CI builds', () => {
    const workflow = readProjectFile('.github/workflows/_build-reusable.yml');

    expect(workflow).toContain('Cache Trace Core archives');
    expect(workflow).toContain('TRACE_AIONCORE_CACHE_DIR: ${{ runner.temp }}/aioncore-cache');
    expect(workflow).toContain('aioncore-cache-${{ matrix.platform }}-${{ matrix.arch }}-${{ hashFiles');
  });

  it('pins Bun for deterministic release installs', () => {
    const releaseWorkflow = readProjectFile('.github/workflows/build-and-release.yml');
    const reusableBuildWorkflow = readProjectFile('.github/workflows/_build-reusable.yml');

    expect(releaseWorkflow).toContain('bun-version: 1.3.5');
    expect(reusableBuildWorkflow).toContain('bun-version: 1.3.5');
    expect(`${releaseWorkflow}\n${reusableBuildWorkflow}`).not.toContain('bun-version: latest');
  });

  it('enforces a desktop artifact size budget before upload', () => {
    const workflow = readProjectFile('.github/workflows/_build-reusable.yml');

    expect(workflow).toContain('Verify desktop artifact size budget');
    expect(workflow).toContain('node scripts/verify-desktop-artifact-size.js out');
    expect(workflow).toContain('TRACE_MAX_DESKTOP_ARTIFACT_BYTES: 335544320');
  });

  it('keeps landing download URLs aligned with release asset names', () => {
    const expectedAssetsByOption = new Map([
      ['macOS:arm64:DMG', `Trace-${releaseVersion}-mac-arm64.dmg`],
      ['macOS:x64:DMG', `Trace-${releaseVersion}-mac-x64.dmg`],
      ['Windows:x64:EXE', `Trace-${releaseVersion}-win-x64.exe`],
      ['Windows:arm64:EXE', `Trace-${releaseVersion}-win-arm64.exe`],
      ['Linux:x64:DEB', `Trace-${releaseVersion}-linux-amd64.deb`],
      ['Linux:arm64:DEB', `Trace-${releaseVersion}-linux-arm64.deb`],
    ]);

    const downloadUrls = desktopDownloadGroups.flatMap((group) =>
      group.options.map((option) => {
        const optionKey = `${group.platform}:${option.arch}:${option.format}`;
        const assetName = expectedAssetsByOption.get(optionKey);

        return {
          optionKey,
          href: option.href,
          expectedHref: assetName ? `${releaseBase}/${assetName}` : undefined,
        };
      })
    );

    expect(downloadUrls).toEqual(
      [...expectedAssetsByOption.keys()].map((optionKey) => ({
        optionKey,
        href: `${releaseBase}/${expectedAssetsByOption.get(optionKey)}`,
        expectedHref: `${releaseBase}/${expectedAssetsByOption.get(optionKey)}`,
      }))
    );
  });

  it('fails release asset preparation when a mac zip is missing', () => {
    const tempDir = mkdtempSync(resolve(tmpdir(), 'trace-release-assets-'));
    const artifactsDir = resolve(tempDir, 'build-artifacts');
    const outputDir = resolve(tempDir, 'release-assets');

    try {
      const env = { ...process.env, MOCK_VERSION: '1.0.0' };
      const createResult = spawnSync('bash', ['scripts/create-mock-release-artifacts.sh', artifactsDir], {
        cwd: projectRoot,
        env,
        encoding: 'utf8',
      });
      expect(createResult.status).toBe(0);

      rmSync(resolve(artifactsDir, 'macos-build-arm64', 'Trace-1.0.0-mac-arm64.zip'), { force: true });

      const prepareResult = spawnSync('bash', ['scripts/prepare-release-assets.sh', artifactsDir, outputDir], {
        cwd: projectRoot,
        env,
        encoding: 'utf8',
      });

      expect(prepareResult.status).not.toBe(0);
      expect(`${prepareResult.stdout}\n${prepareResult.stderr}`).toContain('Missing macOS zip artifact');
    } finally {
      rmSync(tempDir, { force: true, recursive: true });
    }
  });
});
