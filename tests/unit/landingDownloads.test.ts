import { afterEach, describe, expect, it, vi } from 'vitest';

type LandingContent = typeof import('../../packages/web/lib/landing-content');

const originalReleaseAssetBase = process.env.NEXT_PUBLIC_RELEASE_ASSET_BASE_URL;

function restoreReleaseAssetBaseEnv() {
  if (originalReleaseAssetBase === undefined) {
    delete process.env.NEXT_PUBLIC_RELEASE_ASSET_BASE_URL;
    return;
  }

  process.env.NEXT_PUBLIC_RELEASE_ASSET_BASE_URL = originalReleaseAssetBase;
}

async function loadLandingContent(releaseAssetBase?: string): Promise<LandingContent> {
  vi.resetModules();
  if (releaseAssetBase === undefined) {
    delete process.env.NEXT_PUBLIC_RELEASE_ASSET_BASE_URL;
  } else {
    process.env.NEXT_PUBLIC_RELEASE_ASSET_BASE_URL = releaseAssetBase;
  }

  return import('../../packages/web/lib/landing-content');
}

function desktopOptions(content: LandingContent) {
  return content.desktopDownloadGroups.flatMap((group) => group.options);
}

function expectedGitHubHrefs(content: LandingContent) {
  return [
    `${content.releaseBase}/Trace-${content.releaseVersion}-mac-arm64.dmg`,
    `${content.releaseBase}/Trace-${content.releaseVersion}-mac-x64.dmg`,
    `${content.releaseBase}/Trace-${content.releaseVersion}-win-x64.exe`,
    `${content.releaseBase}/Trace-${content.releaseVersion}-win-arm64.exe`,
    `${content.releaseBase}/Trace-${content.releaseVersion}-linux-amd64.deb`,
    `${content.releaseBase}/Trace-${content.releaseVersion}-linux-arm64.deb`,
  ];
}

function expectedMirrorHrefs(content: LandingContent, mirrorBase: string) {
  return [
    `${mirrorBase}/${content.releaseVersion}/Trace-${content.releaseVersion}-mac-arm64.dmg`,
    `${mirrorBase}/${content.releaseVersion}/Trace-${content.releaseVersion}-mac-x64.dmg`,
    `${mirrorBase}/${content.releaseVersion}/Trace-${content.releaseVersion}-win-x64.exe`,
    `${mirrorBase}/${content.releaseVersion}/Trace-${content.releaseVersion}-win-arm64.exe`,
    `${mirrorBase}/${content.releaseVersion}/Trace-${content.releaseVersion}-linux-amd64.deb`,
    `${mirrorBase}/${content.releaseVersion}/Trace-${content.releaseVersion}-linux-arm64.deb`,
  ];
}

afterEach(() => {
  restoreReleaseAssetBaseEnv();
  vi.resetModules();
});

describe('landing download links', () => {
  it('routes landing download CTAs to the download page', async () => {
    const content = await loadLandingContent();

    expect(content.downloadPageHref).toBe('/download');
  });

  it('uses GitHub release URLs when the mirror env var is unset', async () => {
    const content = await loadLandingContent();
    const options = desktopOptions(content);
    const hrefs = options.map((option) => option.href);
    const fallbackHrefs = options.map((option) => option.fallbackHref);
    const githubHrefs = expectedGitHubHrefs(content);

    expect(content.releaseAssetBase).toBe(content.releaseBase);
    expect(options).toHaveLength(6);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs).toEqual(githubHrefs);
    expect(fallbackHrefs).toEqual(githubHrefs);
  });

  it('uses normalized mirror URLs when the mirror env var has no trailing slash', async () => {
    const mirrorBase = 'https://downloads.example.com/releases';
    const content = await loadLandingContent(mirrorBase);

    expect(content.releaseAssetBase).toBe(mirrorBase);
    expect(desktopOptions(content).map((option) => option.href)).toEqual(expectedMirrorHrefs(content, mirrorBase));
  });

  it('normalizes a trailing slash from the mirror env var without double slashes', async () => {
    const mirrorBase = 'https://downloads.example.com/releases';
    const content = await loadLandingContent(`${mirrorBase}/`);
    const hrefs = desktopOptions(content).map((option) => option.href);

    expect(content.releaseAssetBase).toBe(mirrorBase);
    expect(hrefs).toEqual(expectedMirrorHrefs(content, mirrorBase));
    expect(hrefs.every((href) => !href.includes('/releases//'))).toBe(true);
  });

  it('keeps GitHub release URLs as fallbacks when a mirror is configured', async () => {
    const content = await loadLandingContent('https://downloads.example.com/releases');

    expect(desktopOptions(content).map((option) => option.fallbackHref)).toEqual(expectedGitHubHrefs(content));
    expect(desktopOptions(content).every((option) => option.href !== option.fallbackHref)).toBe(true);
  });

  it('describes CDN primary downloads when a mirror is configured', async () => {
    const content = await loadLandingContent('https://downloads.example.com/releases');

    expect(content.releaseDownloadsUseMirror).toBe(true);
    expect(content.releaseDistributionSummary).toContain('release CDN');
    expect(content.releaseDistributionSummary).toContain('GitHub Releases kept as fallback');
    expect(content.releaseDistributionDescription).toContain('GitHub fallback links');
  });

  it('describes GitHub downloads when no mirror is configured', async () => {
    const content = await loadLandingContent();

    expect(content.releaseDownloadsUseMirror).toBe(false);
    expect(content.releaseDistributionSummary).toBe(
      'Downloads are served from GitHub Releases. Use the release page for checksums, previous versions, and full release notes.'
    );
  });

  it('keeps Linux x64 mapped to the published linux-amd64 deb asset', async () => {
    const content = await loadLandingContent('https://downloads.example.com/releases');
    const linuxX64Option = content.desktopDownloadGroups
      .find((group) => group.platform === 'Linux')
      ?.options.find((option) => option.arch === 'x64');

    expect(linuxX64Option?.href).toBe(
      `https://downloads.example.com/releases/${content.releaseVersion}/Trace-${content.releaseVersion}-linux-amd64.deb`
    );
    expect(linuxX64Option?.fallbackHref).toBe(`${content.releaseBase}/Trace-${content.releaseVersion}-linux-amd64.deb`);
  });
});
