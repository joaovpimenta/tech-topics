import {
  JOB_REASONS,
  STATUS_LABELS,
  findingLevelLabel,
  formatDuration,
  formatPercent,
  normalizeStatus,
  severityLabel,
  summarizeChecks
} from "./model.mjs";

const MAX_DETAIL = 240;
const MAX_MISSING_LINES = 6;

export function truncate(value, max = MAX_DETAIL) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export function buildView(input) {
  const report = {
    workflow: input.workflow ?? null,
    repository: input.repository ?? null,
    policy: input.policy ?? null,
    checks: (input.checks ?? []).map(check => ({ ...check, status: normalizeStatus(check.status) })),
    job: input.job ?? null,
    coverage: input.coverage ?? null,
    tests: input.tests ?? null,
    findings: input.findings ?? null,
    vulnerabilities: input.vulnerabilities ?? null,
    artifacts: input.artifacts ?? [],
    generatedAt: input.generatedAt ?? null
  };

  return {
    title: report.workflow?.name ? `Relatório de execução — ${report.workflow.name}` : "Relatório de execução",
    meta: buildMeta(report),
    checks: buildChecks(report),
    job: buildJob(report),
    coverage: buildCoverage(report),
    tests: buildTests(report),
    findings: buildFindings(report),
    vulnerabilities: buildVulnerabilities(report),
    artifacts: (report.artifacts ?? []).map(item => ({ name: item.name, url: safeUrl(item.url) })),
    footer: buildFooter(report)
  };
}

function safeUrl(value) {
  const url = String(value ?? "").trim();
  return /^https?:\/\//i.test(url) ? url : null;
}

function fileHref(report, file, line) {
  if (!file) return null;
  const repoUrl = safeUrl(report.repository?.url);
  const sha = report.workflow?.sha;
  if (!repoUrl || !sha) return null;
  const clean = String(file).replace(/^\/+/, "").replace(/\\/g, "/");
  return `${repoUrl}/blob/${sha}/${clean}${line ? `#L${line}` : ""}`;
}

function buildMeta(report) {
  const workflow = report.workflow ?? {};
  const items = [];
  if (workflow.runId) items.push({ text: `Execução #${workflow.runId}`, href: safeUrl(workflow.runUrl) });
  if (workflow.event) items.push({ text: `evento ${workflow.event}` });
  if (workflow.ref) items.push({ text: `branch ${workflow.ref}` });
  if (workflow.sha) {
    const repoUrl = safeUrl(report.repository?.url);
    items.push({
      text: `commit ${workflow.sha.slice(0, 7)}`,
      href: repoUrl ? `${repoUrl}/commit/${workflow.sha}` : null
    });
  }
  if (workflow.startedAt && workflow.finishedAt) {
    const duration = formatDuration(Date.parse(workflow.finishedAt) - Date.parse(workflow.startedAt));
    if (duration) items.push({ text: `duração ${duration}` });
  }
  if (report.policy?.ref) items.push({ text: `política ${report.policy.ref}` });
  return items;
}

function buildChecks(report) {
  if (!report.checks.length) return null;
  const counts = summarizeChecks(report.checks);
  return {
    summaryText: summarySentence(counts),
    rows: report.checks.map(check => ({
      name: check.name ?? check.id ?? "verificação",
      href: safeUrl(check.link),
      status: check.status,
      statusLabel: STATUS_LABELS[check.status],
      detail: truncate(check.detail ?? check.summary ?? "") || durationDetail(check.durationMs)
    }))
  };
}

function durationDetail(durationMs) {
  const duration = formatDuration(durationMs);
  return duration ? `duração ${duration}` : "";
}

function summarySentence(counts) {
  const plural = counts.total === 1 ? "verificação" : "verificações";
  const parts = [`${counts.passed} ${counts.passed === 1 ? "passou" : "passaram"}`];
  if (counts.failed) parts.push(`${counts.failed} ${counts.failed === 1 ? "falhou" : "falharam"}`);
  if (counts.skipped) parts.push(`${counts.skipped} ${counts.skipped === 1 ? "foi pulada" : "foram puladas"}`);
  if (counts.warning) parts.push(`${counts.warning} com atenção`);
  if (counts.unknown) parts.push(`${counts.unknown} sem status`);
  return `${counts.total} ${plural}: ${parts.join(", ")}.`;
}

function buildJob(report) {
  const job = report.job;
  if (!job) return null;
  const conclusion = String(job.conclusion ?? "").toLowerCase();
  const failed = ["failure", "timed_out", "cancelled", "startup_failure"].includes(conclusion) || Boolean(job.reason);
  if (!failed) return null;
  return {
    reasonLabel: JOB_REASONS[job.reason] ?? JOB_REASONS.error,
    step: job.step ?? null,
    message: job.message ? truncate(job.message, 400) : null,
    errorLine: job.errorLine ? truncate(job.errorLine, 300) : null,
    exitCode: Number.isInteger(job.exitCode) ? job.exitCode : null,
    excerpt: job.logExcerpt ? truncateBlock(job.logExcerpt, 4000) : null,
    href: safeUrl(job.htmlUrl)
  };
}

function buildCoverage(report) {
  const coverage = report.coverage;
  if (!coverage) return null;
  const threshold = Number.isFinite(coverage.threshold) ? coverage.threshold : 90;
  const files = Array.isArray(coverage.files) ? coverage.files : [];
  const below = files
    .filter(file => Number(file.percent) < threshold)
    .sort((a, b) => Number(a.percent) - Number(b.percent));
  const total = Number.isFinite(coverage.total) ? coverage.total : null;

  const parts = [];
  if (total !== null) parts.push(`Cobertura total: ${formatPercent(total)} (limite ${formatPercent(threshold)}).`);
  if (below.length) parts.push(`${below.length} ${below.length === 1 ? "arquivo abaixo" : "arquivos abaixo"} do limite.`);
  else parts.push("Nenhum arquivo abaixo do limite.");

  return {
    summaryText: parts.join(" "),
    failing: below.length > 0 || (total !== null && total < threshold),
    rows: below.map(file => ({
      path: file.path,
      firstMissing: file.missingLines?.[0] ?? null,
      href: fileHref(report, file.path, file.missingLines?.[0]),
      percentText: formatPercent(file.percent) ?? "—",
      linesText: Number.isFinite(file.covered) && Number.isFinite(file.total) ? `${file.covered}/${file.total}` : null,
      missingText: formatMissingLines(file.missingLines)
    }))
  };
}

function formatMissingLines(lines) {
  if (!Array.isArray(lines) || !lines.length) return null;
  const shown = lines.slice(0, MAX_MISSING_LINES).join(", ");
  return lines.length > MAX_MISSING_LINES ? `${shown} (+${lines.length - MAX_MISSING_LINES})` : shown;
}

function buildTests(report) {
  const tests = report.tests;
  if (!tests) return null;
  const cases = Array.isArray(tests.cases) ? tests.cases : [];
  const failedCases = cases.filter(item => item.status === "failed");
  const total = Number.isFinite(tests.total) ? tests.total : cases.length;
  const passed = Number.isFinite(tests.passed) ? tests.passed : cases.filter(item => item.status === "passed").length;
  const skipped = Number.isFinite(tests.skipped) ? tests.skipped : cases.filter(item => item.status === "skipped").length;
  const failed = Number.isFinite(tests.failed) ? tests.failed : failedCases.length;

  return {
    summaryText: `${total} ${total === 1 ? "teste" : "testes"}: ${passed} ${passed === 1 ? "passou" : "passaram"}, ${failed} ${failed === 1 ? "falhou" : "falharam"}, ${skipped} ${skipped === 1 ? "pulado" : "pulados"}.`,
    rows: failedCases.map(item => ({
      name: item.name ?? "teste",
      suite: item.suite ?? null,
      file: item.file ?? null,
      line: item.line ?? null,
      href: fileHref(report, item.file, item.line),
      durationText: formatDuration(item.durationMs),
      message: truncate(item.message ?? "sem mensagem")
    }))
  };
}

const SEVERITY_ORDER = { critical: 0, high: 1, moderate: 2, low: 3, info: 4 };
const FINDING_ORDER = { error: 0, warning: 1, note: 2, none: 3 };
const FINDING_LABELS = {
  error: ["erro", "erros"],
  warning: ["aviso", "avisos"],
  note: ["nota", "notas"],
  none: ["informativo", "informativos"]
};
const MAX_FINDINGS = 25;

function buildFindings(report) {
  if (!Array.isArray(report.findings)) return null;
  const findings = report.findings.slice().sort((a, b) => (FINDING_ORDER[a.level] ?? 9) - (FINDING_ORDER[b.level] ?? 9));
  if (!findings.length) return null;

  const counts = { error: 0, warning: 0, note: 0, none: 0 };
  for (const finding of findings) counts[finding.level] = (counts[finding.level] ?? 0) + 1;
  const parts = [];
  for (const level of ["error", "warning", "note", "none"]) {
    const count = counts[level] ?? 0;
    if (!count) continue;
    const [singular, plural] = FINDING_LABELS[level];
    parts.push(`${count} ${count === 1 ? singular : plural}`);
  }

  const shown = findings.slice(0, MAX_FINDINGS);
  return {
    summaryText: `${findings.length} ${findings.length === 1 ? "achado" : "achados"}: ${parts.join(", ")}.`,
    hidden: findings.length - shown.length,
    rows: shown.map(finding => ({
      rule: finding.rule ?? "regra",
      tool: finding.tool ?? null,
      file: finding.file ?? null,
      line: finding.line ?? null,
      href: fileHref(report, finding.file, finding.line),
      level: finding.level,
      levelLabel: findingLevelLabel(finding.level),
      message: truncate(finding.message ?? "", 160) || "sem mensagem",
      url: safeUrl(finding.url)
    }))
  };
}

function buildVulnerabilities(report) {
  if (!Array.isArray(report.vulnerabilities)) return null;
  const items = report.vulnerabilities.slice().sort((a, b) => {
    const bySeverity = (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9);
    return bySeverity !== 0 ? bySeverity : String(a.package).localeCompare(String(b.package));
  });

  const counts = new Map();
  for (const item of items) {
    const label = severityLabel(item.severity) ?? "sem severidade";
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }

  return {
    summaryText: items.length
      ? `${items.length} ${items.length === 1 ? "vulnerabilidade" : "vulnerabilidades"}: ${[...counts].map(([label, count]) => `${count} ${label}`).join(", ")}.`
      : "Nenhuma vulnerabilidade conhecida nos artefatos analisados.",
    rows: items.map(item => ({
      package: item.package,
      installed: item.installed ?? "—",
      fixed: item.fixed ?? "—",
      severity: severityLabel(item.severity) ?? "—",
      title: truncate(item.title ?? "", 120) || null,
      advisoryUrl: safeUrl(item.advisoryUrl),
      manifest: item.manifest ?? "package.json",
      declaration: item.declaration ?? null,
      declarationLine: item.declarationLine ?? null
    }))
  };
}

function buildFooter(report) {
  const parts = [];
  if (report.generatedAt) {
    const stamp = String(report.generatedAt)
      .replace("T", " ")
      .replace(/\.\d+/, "")
      .replace(/Z$/, " UTC");
    parts.push(`Gerado em ${stamp}`);
  }
  parts.push("Relatório determinístico gerado a partir dos artefatos da execução");
  return parts.join(" · ");
}

function truncateBlock(value, max) {
  const text = String(value ?? "").replace(/\r\n/g, "\n").trim();
  return text.length > max ? `${text.slice(0, max)}\n… (truncado)` : text;
}
