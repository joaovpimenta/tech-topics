import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { escapeCell, renderMarkdown } from "./lib/report/markdown.mjs";
import { renderHtml } from "./lib/report/html.mjs";
import { metaFromEnv } from "./lib/report/env.mjs";
import { parseJUnit } from "./lib/report/parsers/junit.mjs";
import { parseLcov } from "./lib/report/parsers/lcov.mjs";
import { parseNpmAudit } from "./lib/report/parsers/npm-audit.mjs";
import { parseGithubJob } from "./lib/report/parsers/github-job.mjs";
import { parseSarif } from "./lib/report/parsers/sarif.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = name => readFileSync(path.join(here, "fixtures", "report", name), "utf8");
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;

const meta = JSON.parse(fixture("meta.json"));
const report = {
  ...meta,
  tests: parseJUnit(fixture("junit.xml"), { root: "/repo" }),
  coverage: parseLcov(fixture("lcov.info"), { threshold: 90, root: "/home/runner/work/tech-topics/tech-topics" }),
  vulnerabilities: parseNpmAudit(JSON.parse(fixture("npm-audit.json")), {
    manifestText: fixture("manifest.json"),
    manifestPath: "package.json",
    lockText: fixture("lock.json")
  }),
  findings: parseSarif(JSON.parse(fixture("sarif.json")), { root: "/repo" }).findings,
  job: parseGithubJob(JSON.parse(fixture("github-job.json")), { logText: fixture("job.log") })
};

assert.deepEqual(
  { total: report.tests.total, passed: report.tests.passed, failed: report.tests.failed, skipped: report.tests.skipped },
  { total: 3, passed: 1, failed: 1, skipped: 1 }
);
assert.match(report.tests.cases[1].message, /expected 2 results, got 1/);
assert.equal(report.tests.cases[1].file, "scripts/test-recommendations.cjs");
assert.equal(report.tests.cases[1].line, 42);
assert.equal(report.tests.cases[2].status, "skipped");

assert.deepEqual(report.coverage.files.map(file => file.path), ["app.js", "article.js"]);
assert.equal(report.coverage.files[0].percent, 50);
assert.deepEqual(report.coverage.files[0].missingLines, [3, 4]);
assert.equal(report.coverage.total, 66.7);

assert.equal(report.vulnerabilities.length, 2);
assert.deepEqual(
  { pkg: report.vulnerabilities[0].package, installed: report.vulnerabilities[0].installed, fixed: report.vulnerabilities[0].fixed },
  { pkg: "lodash", installed: "4.17.20", fixed: "4.17.21" }
);
assert.equal(report.vulnerabilities[0].declarationLine, 5);
assert.match(report.vulnerabilities[0].declaration, /"lodash": "4\.17\.20"/);
assert.equal(report.vulnerabilities[1].fixed, null);

const sarif = parseSarif(JSON.parse(fixture("sarif.json")), { root: "/repo" });
assert.equal(sarif.total, 2);
assert.equal(sarif.findings[0].level, "error");
assert.equal(sarif.findings[1].file, "scripts/lib/x.mjs");
assert.equal(sarif.findings[1].line, 10);

assert.equal(report.job.reason, "no-response");
assert.equal(report.job.step, "Run all validation gates");
assert.equal(report.job.errorLine, "registry request failed after 30s");
assert.match(report.job.message, /não respondeu/);
assert.equal(parseGithubJob({ conclusion: "cancelled" }).reason, "cancelled");
assert.equal(parseGithubJob({ conclusion: "failure" }, { logText: "The job running on runner has exceeded the maximum execution time of 20 minutes" }).reason, "timeout");

const markdown = renderMarkdown(report);
assert.match(markdown, /^## Relatório de execução — Validate Tech Topics/);
assert.match(markdown, /4 verificações: 2 passaram, 1 falhou, 1 foi pulada\./);
assert.match(markdown, /\*\*FALHOU\*\*/);
assert.match(markdown, /Motivo: \*\*sem resposta de um serviço externo\*\* na etapa `Run all validation gates`\./);
assert.match(markdown, /\*\*Erro relatado:\*\* registry request failed after 30s/);
assert.match(markdown, /Cobertura total: 66,7% \(limite 90%\)\./);
assert.match(markdown, /\[app\.js:3\]\(https:\/\/github\.com\/joaovpimenta\/tech-topics\/blob\/2dca577d1f7542859c32ac6e490f0cde00000000\/app\.js#L3\)/);
assert.match(markdown, /3 testes: 1 passou, 1 falhou, 1 pulado\./);
assert.match(markdown, /recommendations › falls back to tags/);
assert.match(markdown, /\[scripts\/test-recommendations\.cjs:42\]\(https:\/\/github\.com\/joaovpimenta\/tech-topics\/blob\/2dca577d1f7542859c32ac6e490f0cde00000000\/scripts\/test-recommendations\.cjs#L42\)/);
assert.match(markdown, /lodash — Prototype Pollution in lodash/);
assert.match(markdown, /\[abrir\]\(https:\/\/github\.com\/advisories\/GHSA-0000-0000-0000\)/);
assert.match(markdown, /Declaração de lodash em package\.json:5/);
assert.match(markdown, /"lodash": "4\.17\.20"/);
assert.match(markdown, /### Achados de análise/);
assert.match(markdown, /2 achados: 1 erro, 1 aviso\./);
assert.match(markdown, /trivy\.CVE-2024-0001/);
assert.match(markdown, /\[scripts\/lib\/x\.mjs:10\]\(https:\/\/github\.com\/joaovpimenta\/tech-topics\/blob\/2dca577d1f7542859c32ac6e490f0cde00000000\/scripts\/lib\/x\.mjs#L10\)/);
assert.match(markdown, /\*\*erro\*\*/);
assert.doesNotMatch(markdown, EMOJI);

assert.equal(escapeCell("a|b"), "a\\|b");
assert.equal(escapeCell("<script>alert(1)</script>"), "&lt;script&gt;alert(1)&lt;/script&gt;");

const injected = renderMarkdown({
  ...meta,
  checks: [{ name: "Check <script>alert(1)</script>", status: "failed", detail: "linha | coluna" }]
});
assert.match(injected, /&lt;script&gt;/);
assert.doesNotMatch(injected, /<script>/);
assert.match(injected, /linha \\\| coluna/);

const unsafe = renderMarkdown({
  checks: [{ name: "Check", status: "passed", link: "javascript:alert(1)" }],
  vulnerabilities: [{ package: "x", advisoryUrl: "javascript:alert(1)" }]
});
assert.doesNotMatch(unsafe, /javascript:/);
assert.doesNotMatch(renderHtml({ checks: [{ name: "Check", status: "passed", link: "javascript:alert(1)" }] }), /javascript:/);

const empty = renderMarkdown({});
assert.match(empty, /Nenhuma verificação registrada\./);
assert.doesNotMatch(empty, /### Cobertura/);
assert.doesNotMatch(empty, EMOJI);

const auditOnly = renderMarkdown({ vulnerabilities: report.vulnerabilities });
assert.doesNotMatch(auditOnly, /### Resultado/);
assert.match(auditOnly, /### Dependências vulneráveis/);

const html = renderHtml(report);
assert.match(html, /^<!doctype html>/);
assert.match(html, /<table>/);
assert.match(html, /status-failed/);
assert.match(html, /Cobertura total: 66,7%/);
assert.match(html, /finding-error/);
assert.match(html, /Achados de análise/);
assert.doesNotMatch(html, /<script>alert/);
assert.doesNotMatch(html, EMOJI);

const envMeta = metaFromEnv({
  GITHUB_WORKFLOW: "Validate Tech Topics",
  GITHUB_RUN_ID: "42",
  GITHUB_REPOSITORY: "o/r",
  GITHUB_SERVER_URL: "https://github.com",
  GITHUB_EVENT_NAME: "push",
  GITHUB_REF_NAME: "main",
  GITHUB_SHA: "abcdef1234567"
}, { startedAt: "2026-11-30T14:00:00Z" });
assert.equal(envMeta.workflow.runUrl, "https://github.com/o/r/actions/runs/42");
assert.equal(envMeta.repository.url, "https://github.com/o/r");

const reportWorkflow = parseYaml(readFileSync(path.join(here, "..", ".github", "workflows", "governance-report.yml"), "utf8"));
assert.deepEqual(reportWorkflow.on.workflow_run.workflows, ["Governance", "Dependabot Auto-Merge"]);
assert.equal(reportWorkflow.permissions.actions, "read");
const reportStep = reportWorkflow.jobs.report.steps.find(step => step.name === "Build the execution report");
assert.match(reportStep.run, /scripts\/governance-report\.mjs --run/);

const validateWorkflow = parseYaml(readFileSync(path.join(here, "..", ".github", "workflows", "validate.yml"), "utf8"));
const gateStep = validateWorkflow.jobs.validate.steps.find(step => step.name === "Run all validation gates");
assert.equal(gateStep.env.TECH_TOPICS_VALIDATION_REPORT, "validation-report.json");
assert.equal(validateWorkflow.jobs.browser["runs-on"], "ubuntu-24.04");

console.log("PASS: governance report renders deterministic Markdown and HTML from execution artifacts");
