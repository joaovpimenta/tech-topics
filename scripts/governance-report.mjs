import fs from "node:fs";
import path from "node:path";
import { renderMarkdown } from "./lib/report/markdown.mjs";
import { renderHtml } from "./lib/report/html.mjs";
import { parseJUnit } from "./lib/report/parsers/junit.mjs";
import { parseLcov } from "./lib/report/parsers/lcov.mjs";
import { parseNpmAudit } from "./lib/report/parsers/npm-audit.mjs";
import { parseGithubJob } from "./lib/report/parsers/github-job.mjs";
import { parseSarif } from "./lib/report/parsers/sarif.mjs";
import { fetchRunReport } from "./lib/report/github-run.mjs";

const USAGE = `Usage: node scripts/governance-report.mjs [options]

Monta um relatório determinístico a partir dos artefatos da execução.

Opções:
  --input <arquivo>            Relatório base em JSON (schema 1)
  --meta <arquivo>             Metadados: workflow, repositório, política, verificações
  --junit <arquivo>            Resultados de teste em JUnit XML
  --lcov <arquivo>             Cobertura em LCOV
  --coverage-threshold <n>     Limite de cobertura por arquivo (padrão: 90)
  --audit <arquivo>            Saída JSON do npm audit
  --manifest <arquivo>         Manifesto para localizar a declaração da dependência
  --lock <arquivo>             Lockfile para resolver a versão instalada
  --job <arquivo>              Job do GitHub em JSON (gh api .../jobs/<id>)
  --log <arquivo>              Log do job para classificar a falha
  --sarif <arquivo>            Achados de análise em SARIF (pode repetir)
  --run <id>                   Monta o relatório a partir de uma execução do GitHub
  --repo <owner/nome>          Repositório para --run (padrão: GITHUB_REPOSITORY)
  --with-log                   Busca o log do job com falha em --run
  --job-name <nome>            Job específico para --run
  --repo-root <diretório>      Prefixo a remover dos caminhos do LCOV/SARIF (padrão: cwd)
  --format <md|html>           Formato de saída (padrão: md)
  --output <arquivo|->         Destino; sem --output, usa GITHUB_STEP_SUMMARY ou stdout
  --help                       Mostra esta ajuda
`;

const args = process.argv.slice(2);
const options = parseArgs(args);

if (options.help) {
  console.log(USAGE);
  process.exit(0);
}

const format = options.format ?? "md";
if (!["md", "html"].includes(format)) fail(`Formato desconhecido: ${format}. Use md ou html.`);

let report = options.input ? readJson(options.input) : {};
if (options.run) {
  report = {
    ...report,
    ...fetchRunReport({
      runId: options.run,
      repo: options.repo,
      withLog: Boolean(options.withLog),
      jobName: options.jobName
    })
  };
}
if (options.meta) report = { ...report, ...readJson(options.meta) };

if (options.junit) report.tests = parseJUnit(readText(options.junit), { root: coverageRoot(options.repoRoot) });
if (options.lcov) {
  report.coverage = parseLcov(readText(options.lcov), {
    threshold: Number(options.coverageThreshold ?? 90),
    root: coverageRoot(options.repoRoot)
  });
}
if (options.audit) {
  report.vulnerabilities = parseNpmAudit(readJson(options.audit), {
    manifestText: options.manifest ? readText(options.manifest) : "",
    manifestPath: options.manifest ? path.basename(options.manifest) : "package.json",
    lockText: options.lock ? readText(options.lock) : ""
  });
}
if (options.job) {
  report.job = parseGithubJob(readJson(options.job), { logText: options.log ? readText(options.log) : "" });
}
if (options.sarif) {
  report.findings = options.sarif.flatMap(file => parseSarif(readJson(file), { root: coverageRoot(options.repoRoot) }).findings);
}

const rendered = format === "html" ? renderHtml(report) : renderMarkdown(report);
const destination = options.output ?? null;

if (destination && destination !== "-") {
  fs.writeFileSync(destination, rendered, "utf8");
  console.error(`Relatório gravado em ${destination}`);
} else if (destination === "-" || !process.env.GITHUB_STEP_SUMMARY) {
  process.stdout.write(rendered);
} else {
  fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, rendered, "utf8");
  console.error("Relatório anexado ao job summary.");
}

function parseArgs(argv) {
  const parsed = {};
  const flags = {
    "--input": "input",
    "--meta": "meta",
    "--junit": "junit",
    "--lcov": "lcov",
    "--coverage-threshold": "coverageThreshold",
    "--audit": "audit",
    "--manifest": "manifest",
    "--lock": "lock",
    "--job": "job",
    "--log": "log",
    "--sarif": "sarif",
    "--run": "run",
    "--repo": "repo",
    "--job-name": "jobName",
    "--repo-root": "repoRoot",
    "--format": "format",
    "--output": "output"
  };
  const booleans = new Set(["--with-log"]);

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--help" || token === "-h") {
      parsed.help = true;
      continue;
    }
    if (booleans.has(token)) {
      parsed.withLog = true;
      continue;
    }
    const key = flags[token];
    if (!key) fail(`Argumento desconhecido: ${token}. Use --help.`);
    const value = argv[index + 1];
    if (!value || value.startsWith("--")) fail(`Faltou valor para ${token}.`);
    if (key === "sarif") (parsed.sarif ??= []).push(value);
    else parsed[key] = value;
    index += 1;
  }
  return parsed;
}

function readText(file) {
  return fs.readFileSync(path.resolve(file), "utf8").replace(/^\uFEFF/, "");
}

function coverageRoot(repoRoot) {
  if (!repoRoot) return process.cwd();
  return repoRoot.startsWith("/") ? repoRoot : path.resolve(repoRoot);
}

function readJson(file) {
  try {
    return JSON.parse(readText(file));
  } catch (error) {
    fail(`Não foi possível ler ${file}: ${error.message}`);
  }
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
