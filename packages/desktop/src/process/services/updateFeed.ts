/**
 * @license
 * Copyright 2025 Trace (trace.com)
 * SPDX-License-Identifier: Apache-2.0
 */

import { CdnGenericProvider } from './cdnGenericProvider';
import type { CdnGenericProviderConfiguration } from './cdnGenericProvider';

export const GITHUB_RELEASE_DOWNLOAD_BASE_URL = 'https://github.com/drewsephski/trace-ai/releases/download';
export const DEFAULT_RELEASE_ASSET_BASE_URL = 'https://d2nzqv5njd04kn.cloudfront.net/releases';
export const RELEASE_ASSET_BASE_ENV_VARS = [
  'TRACE_RELEASE_ASSET_BASE_URL',
  'NEXT_PUBLIC_RELEASE_ASSET_BASE_URL',
] as const;

type ReleaseAssetEnv = Partial<Record<(typeof RELEASE_ASSET_BASE_ENV_VARS)[number], string | undefined>>;

export const normalizeReleaseAssetBaseUrl = (base: string | undefined): string | undefined => {
  const normalized = base?.trim().replace(/\/+$/, '');
  if (!normalized) return undefined;

  try {
    const url = new URL(normalized);
    if (url.protocol !== 'https:') return undefined;
    return url.toString().replace(/\/+$/, '');
  } catch {
    return undefined;
  }
};

export const resolveReleaseAssetBaseUrl = (env: ReleaseAssetEnv = process.env): string =>
  normalizeReleaseAssetBaseUrl(env.TRACE_RELEASE_ASSET_BASE_URL) ??
  normalizeReleaseAssetBaseUrl(env.NEXT_PUBLIC_RELEASE_ASSET_BASE_URL) ??
  DEFAULT_RELEASE_ASSET_BASE_URL;

export const buildReleaseAssetUrl = (
  assetName: string,
  version: string,
  baseUrl: string = resolveReleaseAssetBaseUrl()
): string => `${normalizeReleaseAssetBaseUrl(baseUrl) ?? DEFAULT_RELEASE_ASSET_BASE_URL}/${version}/${assetName}`;

export const buildGitHubReleaseAssetUrl = (assetName: string, version: string): string =>
  `${GITHUB_RELEASE_DOWNLOAD_BASE_URL}/v${version}/${assetName}`;

export const getReleaseAssetBaseHostname = (baseUrl: string = resolveReleaseAssetBaseUrl()): string =>
  new URL(baseUrl).hostname;

export const CDN_UPDATE_BASE_URL = resolveReleaseAssetBaseUrl();

export type CdnFeedOptions = CdnGenericProviderConfiguration & {
  updateProvider: typeof CdnGenericProvider;
};

export function buildCdnFeedOptions(baseUrl: string = resolveReleaseAssetBaseUrl()): CdnFeedOptions {
  return {
    provider: 'custom',
    url: normalizeReleaseAssetBaseUrl(baseUrl) ?? DEFAULT_RELEASE_ASSET_BASE_URL,
    updateProvider: CdnGenericProvider,
  };
}
