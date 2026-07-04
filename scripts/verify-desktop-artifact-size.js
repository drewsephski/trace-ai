#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

const DEFAULT_MAX_BYTES = 320 * 1024 * 1024;
const INSTALLER_EXTENSIONS = new Set(['.deb', '.dmg', '.exe', '.msi', '.zip']);

function isMacAppBundlePath(filePath) {
  return filePath.split(path.sep).some((part) => part.endsWith('.app'));
}

function parseMaxBytes(value) {
  if (!value) return DEFAULT_MAX_BYTES;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`Invalid max artifact size: ${value}`);
  }
  return parsed;
}

function findInstallerArtifacts(rootDir) {
  if (!fs.existsSync(rootDir)) return [];

  const artifacts = [];
  const pending = [rootDir];

  while (pending.length > 0) {
    const current = pending.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (entry.name.endsWith('.app')) continue;
        pending.push(fullPath);
        continue;
      }

      if (INSTALLER_EXTENSIONS.has(path.extname(entry.name)) && !isMacAppBundlePath(fullPath)) {
        const stat = fs.statSync(fullPath);
        artifacts.push({ path: fullPath, size: stat.size });
      }
    }
  }

  return artifacts.sort((a, b) => a.path.localeCompare(b.path));
}

function formatMiB(bytes) {
  return `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
}

function verifyDesktopArtifactSize({ rootDir, maxBytes }) {
  const artifacts = findInstallerArtifacts(rootDir);
  if (artifacts.length === 0) {
    throw new Error(`No desktop installer artifacts found under ${rootDir}`);
  }

  const oversized = artifacts.filter((artifact) => artifact.size > maxBytes);
  for (const artifact of artifacts) {
    const relativePath = path.relative(process.cwd(), artifact.path) || artifact.path;
    console.log(`${relativePath}: ${formatMiB(artifact.size)}`);
  }

  if (oversized.length > 0) {
    const summary = oversized
      .map((artifact) => `${path.basename(artifact.path)} (${formatMiB(artifact.size)} > ${formatMiB(maxBytes)})`)
      .join(', ');
    throw new Error(`Desktop artifact size budget exceeded: ${summary}`);
  }
}

if (require.main === module) {
  try {
    verifyDesktopArtifactSize({
      rootDir: path.resolve(process.argv[2] || 'out'),
      maxBytes: parseMaxBytes(process.env.TRACE_MAX_DESKTOP_ARTIFACT_BYTES),
    });
  } catch (error) {
    console.error(`❌ ${error.message}`);
    process.exit(1);
  }
}

module.exports = {
  DEFAULT_MAX_BYTES,
  findInstallerArtifacts,
  verifyDesktopArtifactSize,
};
