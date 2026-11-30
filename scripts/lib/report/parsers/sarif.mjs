import { normalizePath } from "../paths.mjs";

const LEVEL_RANK = { error: 0, warning: 1, note: 2, none: 3 };

export function parseSarif(sarif, { root = "" } = {}) {
  const findings = [];

  for (const run of Array.isArray(sarif?.runs) ? sarif.runs : []) {
    const tool = run?.tool?.driver?.name ?? run?.tool?.driver?.fullName ?? "análise";
    for (const result of Array.isArray(run?.results) ? run.results : []) {
      const location = result?.locations?.[0]?.physicalLocation;
      const uri = location?.artifactLocation?.uri ?? "";
      findings.push({
        tool,
        rule: result?.ruleId ?? result?.rule?.id ?? "regra",
        level: normalizeLevel(result?.level ?? result?.kind),
        message: String(result?.message?.text ?? result?.message?.markdown ?? "").trim(),
        file: uri ? normalizePath(uri, root) : null,
        line: Number.isFinite(Number(location?.region?.startLine)) ? Number(location.region.startLine) : null,
        url: result?.helpUri ?? null
      });
    }
  }

  const seen = new Set();
  const unique = findings.filter(finding => {
    const key = [finding.tool, finding.rule, finding.file, finding.line, finding.message].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  unique.sort((a, b) => (LEVEL_RANK[a.level] ?? 9) - (LEVEL_RANK[b.level] ?? 9));

  return { total: unique.length, findings: unique };
}

function normalizeLevel(value) {
  const key = String(value ?? "").trim().toLowerCase();
  if (["error", "erro"].includes(key)) return "error";
  if (["warning", "warn", "aviso"].includes(key)) return "warning";
  if (["note", "notice", "nota"].includes(key)) return "note";
  return "none";
}
