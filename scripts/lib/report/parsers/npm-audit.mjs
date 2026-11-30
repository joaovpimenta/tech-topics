export function parseNpmAudit(audit, { manifestText = "", manifestPath = "package.json", lockText = "" } = {}) {
  const entries = audit?.vulnerabilities ?? {};
  const lockedVersions = parseLockVersions(lockText);
  const items = [];

  for (const [name, entry] of Object.entries(entries)) {
    const advisories = Array.isArray(entry.via) ? entry.via.filter(item => item && typeof item === "object") : [];
    const advisory = advisories[0] ?? {};
    const fix = entry.fixAvailable;
    const declaration = findDeclaration(manifestText, name);

    items.push({
      package: name,
      installed: lockedVersions.get(name) ?? null,
      fixed: fix && typeof fix === "object" ? fix.version ?? null : null,
      severity: entry.severity ?? advisory.severity ?? null,
      title: advisory.title ?? (typeof entry.via?.[0] === "string" ? entry.via[0] : null),
      advisoryUrl: advisory.url ?? null,
      manifest: manifestPath,
      declaration: declaration?.text ?? null,
      declarationLine: declaration?.line ?? null
    });
  }

  return items;
}

export function findDeclaration(manifestText, name) {
  const escaped = String(name).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`"${escaped}"\\s*:`);
  const lines = String(manifestText ?? "").split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    if (pattern.test(lines[index])) return { line: index + 1, text: lines[index].trim() };
  }
  return null;
}

function parseLockVersions(lockText) {
  const versions = new Map();
  if (!lockText) return versions;

  let lock;
  try {
    lock = JSON.parse(lockText);
  } catch {
    return versions;
  }

  if (lock?.packages && typeof lock.packages === "object") {
    for (const [path, entry] of Object.entries(lock.packages)) {
      if (!entry?.version) continue;
      const marker = path.lastIndexOf("node_modules/");
      if (marker < 0) continue;
      versions.set(path.slice(marker + "node_modules/".length), entry.version);
    }
    return versions;
  }

  const walk = (dependencies = {}) => {
    for (const [name, entry] of Object.entries(dependencies)) {
      if (entry?.version) versions.set(name, entry.version);
      if (entry?.dependencies) walk(entry.dependencies);
    }
  };
  walk(lock?.dependencies);
  return versions;
}
