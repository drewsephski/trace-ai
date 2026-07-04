const fs = require('fs');
const path = require('path');

function removePathSafe(targetPath) {
  fs.rmSync(targetPath, { recursive: true, force: true });
}

function removeMatchingDirectoryChildren(parentDir, shouldRemove) {
  if (!fs.existsSync(parentDir)) return;
  for (const entry of fs.readdirSync(parentDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    if (shouldRemove(entry.name)) removePathSafe(path.join(parentDir, entry.name));
  }
}

function removeFilesByName(rootDir, fileNames) {
  if (!fs.existsSync(rootDir)) return;
  const pending = [rootDir];

  while (pending.length > 0) {
    const current = pending.pop();
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        pending.push(fullPath);
        continue;
      }
      if (fileNames.has(entry.name)) removePathSafe(fullPath);
    }
  }
}

function pruneBetterSqlite3(nodeModulesDir) {
  const moduleRoot = path.join(nodeModulesDir, 'better-sqlite3');
  removePathSafe(path.join(moduleRoot, 'src'));
  removePathSafe(path.join(moduleRoot, 'deps'));
  removePathSafe(path.join(moduleRoot, 'build', 'Release', 'obj'));
  removePathSafe(path.join(moduleRoot, 'build', 'Release', 'test_extension.node'));
}

function pruneNodePty(nodeModulesDir, platform, arch) {
  const prebuildsRoot = path.join(nodeModulesDir, 'node-pty', 'prebuilds');
  const expectedPrebuild = `${platform}-${arch}`;

  removeMatchingDirectoryChildren(prebuildsRoot, (name) => name !== expectedPrebuild);
  removePathSafe(path.join(nodeModulesDir, 'node-pty', 'src'));
  removePathSafe(path.join(nodeModulesDir, 'node-pty', 'deps'));
}

function pruneTreeSitter(nodeModulesDir) {
  const webTreeSitterRoot = path.join(nodeModulesDir, 'web-tree-sitter');
  removePathSafe(path.join(webTreeSitterRoot, 'debug'));
  removePathSafe(path.join(webTreeSitterRoot, 'src'));
  removeFilesByName(path.join(webTreeSitterRoot, 'lib'), new Set(['parser.c', 'query.c', 'tree-sitter.c']));
}

function prunePackagedAppResources({ resourcesDir, platform, arch }) {
  const nodeModulesDir = path.join(resourcesDir, 'app.asar.unpacked', 'node_modules');
  if (!fs.existsSync(nodeModulesDir)) return;

  pruneBetterSqlite3(nodeModulesDir);
  pruneNodePty(nodeModulesDir, platform, arch);
  pruneTreeSitter(nodeModulesDir);
}

module.exports = {
  prunePackagedAppResources,
};
