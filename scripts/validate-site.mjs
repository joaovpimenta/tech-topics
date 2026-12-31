import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runValidation } from "./lib/validation-runner.mjs";
import { metaFromEnv } from "./lib/report/env.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const checks = [
  ["Check repository diagnostics", ["scripts/test-repository-health.mjs"]],
  ["Run governance report tests", ["scripts/test-governance-report.mjs"]],
  ["Run validation runner tests", ["scripts/test-validation-runner.mjs"]],
  ["Run validate workflow gate tests", ["scripts/test-validate-workflow.mjs"]],
  ["Run article contract tests", ["scripts/test-article-contract.mjs"]],
  ["Run Markdown article compiler tests", ["scripts/test-markdown-article.mjs"]],
  ["Run article v2 contract tests", ["scripts/test-markdown-v2.mjs"]],
  ["Run migration baseline contract tests", ["scripts/test-migration-baseline.mjs"]],
  ["Run migration comparison tests", ["scripts/test-migration-compare.mjs"]],
  ["Run migration effect workflow tests", ["scripts/test-migration-effects.mjs"]],
  ["Validate generation registry", ["scripts/validate-generation.mjs"]],
  ["Run generation composer tests", ["scripts/test-generation.cjs"]],
  ["Run topic queue tests", ["scripts/test-topic-queue.mjs"]],
  ["Build article manifest", ["scripts/build-articles.mjs"]],
  ["Lint article content", ["scripts/lint-articles.mjs"]],
  ["Check application syntax", ["--check", "app.js"]],
  ["Check shared card syntax", ["--check", "cards.js"]],
  ["Run recommendation selection tests", ["scripts/test-recommendations.cjs"]],
  ["Check shared header syntax", ["--check", "header.js"]],
  ["Check article syntax", ["--check", "article.js"]],
  ["Check speech syntax", ["--check", "speech.js"]],
  ["Run speech pronunciation and player tests", ["scripts/test-speech.cjs"]],
  ["Run recorded audio + Media Session tests", ["scripts/test-audio.cjs"]],
  ["Check simulator syntax", ["--check", "fgs-simulator.js"]],
  ["Check Mermaid syntax", ["--check", "mermaid-theme.js"]],
  ["Run PWA tests", ["scripts/test-pwa.cjs"]],
  ["Run FGS tests", ["scripts/test-fgs.cjs"]],
  ["Run diagram tests", ["scripts/test-diagrams.cjs"]],
  ["Run deterministic Markdown HTML preview tests", ["scripts/test-markdown-preview.mjs"]],
  ["Run Markdown-only article pipeline tests", ["scripts/test-markdown-article-pipeline.mjs"]],
  ["Run local TTS tests", ["scripts/test-tts.mjs"]],
  ["Build local HTML preview artifact", ["scripts/build-site.mjs", "--preview"]]
];

function run(label, args) {
  return new Promise((resolve, reject) => {
    console.log("\n=== " + label + " ===");
    const child = spawn(process.execPath, args, { cwd: root, stdio: "inherit" });
    child.on("error", reject);
    child.on("close", code => {
      if (code === 0) resolve();
      else reject(new Error(label + " failed with exit code " + code));
    });
  });
}

const startedAt = new Date().toISOString();
const result = await runValidation(checks, {
  run,
  reportPath: process.env.TECH_TOPICS_VALIDATION_REPORT || null,
  summaryPath: process.env.GITHUB_STEP_SUMMARY || null,
  meta: metaFromEnv(process.env, { startedAt })
});

for (const check of result.report.checks) {
  console.log(`${check.status.toUpperCase()} ${check.name}${check.detail ? `: ${check.detail}` : ""}`);
}

if (!result.ok) {
  const failed = result.report.checks.find(check => check.status === "failed");
  console.error(`\nFAIL: ${failed?.name ?? "validation"} failed.`);
  process.exit(1);
}

console.log("\nPASS: all Tech Topics validation gates passed.");
