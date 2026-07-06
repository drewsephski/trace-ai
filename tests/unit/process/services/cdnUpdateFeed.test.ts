/**
 * @license
 * Copyright 2025 Trace (trace.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it, vi } from 'vitest';
import type { UpdateInfo } from 'electron-updater';
import type { AppUpdater } from 'electron-updater/out/AppUpdater';
import type { ProviderRuntimeOptions } from 'electron-updater/out/providers/Provider';
import { CdnGenericProvider } from '@/process/services/cdnGenericProvider';
import {
  buildCdnFeedOptions,
  buildGitHubReleaseAssetUrl,
  buildReleaseAssetUrl,
  DEFAULT_RELEASE_ASSET_BASE_URL,
  normalizeReleaseAssetBaseUrl,
} from '@/process/services/updateFeed';

const makeRuntimeOptions = (): ProviderRuntimeOptions => ({
  isUseMultipleRangeRequest: true,
  platform: 'darwin',
  executor: {
    request: vi.fn(),
  } as unknown as ProviderRuntimeOptions['executor'],
});

describe('CDN update feed options', () => {
  it('builds a custom electron-updater provider pointed at the release CDN by default', () => {
    const options = buildCdnFeedOptions();

    expect(options.provider).toBe('custom');
    expect(options.url).toBe(DEFAULT_RELEASE_ASSET_BASE_URL);
    expect(options.updateProvider).toBe(CdnGenericProvider);
  });

  it('normalizes HTTPS release base overrides and rejects unsafe values', () => {
    expect(normalizeReleaseAssetBaseUrl(' https://downloads.example.com/releases/ ')).toBe(
      'https://downloads.example.com/releases'
    );
    expect(normalizeReleaseAssetBaseUrl('http://downloads.example.com/releases')).toBeUndefined();
    expect(normalizeReleaseAssetBaseUrl('not a url')).toBeUndefined();
  });

  it('builds primary CDN asset URLs and GitHub fallback URLs', () => {
    expect(buildReleaseAssetUrl('Trace-2.1.31-win-x64.exe', '2.1.31')).toBe(
      `${DEFAULT_RELEASE_ASSET_BASE_URL}/2.1.31/Trace-2.1.31-win-x64.exe`
    );
    expect(buildGitHubReleaseAssetUrl('Trace-2.1.31-win-x64.exe', '2.1.31')).toBe(
      'https://github.com/drewsephski/trace-ai/releases/download/v2.1.31/Trace-2.1.31-win-x64.exe'
    );
  });
});

describe('CdnGenericProvider', () => {
  it('resolves relative update files under the version directory', () => {
    const provider = new CdnGenericProvider(
      {
        provider: 'custom',
        url: 'https://static.trace.com/releases',
      },
      {} as AppUpdater,
      makeRuntimeOptions()
    );

    const files = provider.resolveFiles({
      version: '2.1.14',
      files: [
        {
          url: 'Trace-2.1.14-mac-arm64.dmg',
          sha512: 'sha512-value',
        },
      ],
      path: 'Trace-2.1.14-mac-arm64.dmg',
      sha512: 'sha512-value',
      releaseDate: '2026-06-08T00:00:00.000Z',
    } satisfies UpdateInfo);

    expect(files[0]?.url.href).toBe('https://static.trace.com/releases/2.1.14/Trace-2.1.14-mac-arm64.dmg');
  });
});
