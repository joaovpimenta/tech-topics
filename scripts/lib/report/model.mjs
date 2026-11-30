const STATUS_ALIASES = new Map([
  ["passed", "passed"],
  ["pass", "passed"],
  ["ok", "passed"],
  ["success", "passed"],
  ["succeeded", "passed"],
  ["green", "passed"],
  ["failed", "failed"],
  ["failure", "failed"],
  ["fail", "failed"],
  ["error", "failed"],
  ["errored", "failed"],
  ["red", "failed"],
  ["skipped", "skipped"],
  ["skip", "skipped"],
  ["neutral", "skipped"],
  ["cancelled", "skipped"],
  ["canceled", "skipped"],
  ["warning", "warning"],
  ["warn", "warning"],
  ["timed_out", "warning"],
  ["timedout", "warning"]
]);

export const STATUS_LABELS = Object.freeze({
  passed: "PASSOU",
  failed: "FALHOU",
  skipped: "PULADO",
  warning: "ATENÇÃO",
  unknown: "DESCONHECIDO"
});

export const JOB_REASONS = Object.freeze({
  timeout: "tempo limite excedido",
  "no-response": "sem resposta de um serviço externo",
  cancelled: "cancelado",
  error: "erro de execução",
  "exit-code": "comando terminou com código de saída diferente de zero"
});

const SEVERITY_LABELS = new Map([
  ["critical", "crítica"],
  ["critica", "crítica"],
  ["crítica", "crítica"],
  ["high", "alta"],
  ["alta", "alta"],
  ["moderate", "moderada"],
  ["medium", "moderada"],
  ["moderada", "moderada"],
  ["low", "baixa"],
  ["baixa", "baixa"],
  ["info", "informativa"],
  ["informational", "informativa"]
]);

export const FINDING_LEVELS = Object.freeze({
  error: "erro",
  warning: "aviso",
  note: "nota",
  none: "info"
});

export function findingLevelLabel(value) {
  return FINDING_LEVELS[String(value ?? "").toLowerCase()] ?? "info";
}

export function normalizeStatus(value) {
  const key = String(value ?? "").trim().toLowerCase();
  return STATUS_ALIASES.get(key) ?? "unknown";
}

export function summarizeChecks(checks = []) {
  const counts = { total: checks.length, passed: 0, failed: 0, skipped: 0, warning: 0, unknown: 0 };
  for (const check of checks) counts[normalizeStatus(check.status)] += 1;
  return counts;
}

export function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return null;
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const seconds = ms / 1000;
  if (seconds < 60) return `${decimal(seconds, seconds < 10 ? 1 : 0)} s`;
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  if (minutes < 60) return `${minutes} min ${String(rest).padStart(2, "0")} s`;
  const hours = Math.floor(minutes / 60);
  return `${hours} h ${String(minutes % 60).padStart(2, "0")} min`;
}

export function formatPercent(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return null;
  return `${decimal(number, 1)}%`;
}

export function severityLabel(value) {
  const key = String(value ?? "").trim().toLowerCase();
  return SEVERITY_LABELS.get(key) ?? (String(value ?? "").trim() || null);
}

export function createReport(input = {}) {
  return {
    schemaVersion: 1,
    workflow: input.workflow ?? null,
    repository: input.repository ?? null,
    policy: input.policy ?? null,
    checks: (input.checks ?? []).map(check => ({ ...check, status: normalizeStatus(check.status) })),
    job: input.job ?? null,
    coverage: input.coverage ?? null,
    tests: input.tests ?? null,
    findings: input.findings ?? [],
    vulnerabilities: input.vulnerabilities ?? [],
    artifacts: input.artifacts ?? [],
    generatedAt: input.generatedAt ?? null
  };
}

function decimal(value, digits) {
  return value.toFixed(digits).replace(".", ",").replace(/,0$/, "");
}
