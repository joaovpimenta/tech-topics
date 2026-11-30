import { appendFileSync, writeFileSync } from "node:fs";
import { renderMarkdown } from "./report/markdown.mjs";

export async function runValidation(checks, {
  run,
  reportPath = null,
  summaryPath = null,
  meta = {},
  now = () => new Date()
} = {}) {
  const startedAt = now();
  const results = [];
  let failed = false;

  for (const [name, args] of checks) {
    if (failed) {
      results.push({ name, status: "skipped", detail: "não executado após falha anterior" });
      continue;
    }
    const start = now().getTime();
    try {
      await run(name, args);
      results.push({ name, status: "passed", durationMs: Math.max(0, now().getTime() - start) });
    } catch (error) {
      failed = true;
      results.push({
        name,
        status: "failed",
        durationMs: Math.max(0, now().getTime() - start),
        detail: error instanceof Error ? error.message : String(error)
      });
    }
  }

  const finishedAt = now();
  const report = {
    ...meta,
    workflow: meta.workflow
      ? {
          ...meta.workflow,
          startedAt: meta.workflow.startedAt ?? startedAt.toISOString(),
          finishedAt: finishedAt.toISOString()
        }
      : null,
    checks: results,
    generatedAt: finishedAt.toISOString()
  };

  if (reportPath) writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  if (summaryPath) appendFileSync(summaryPath, renderMarkdown(report), "utf8");

  return { ok: !failed, report };
}
