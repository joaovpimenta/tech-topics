import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { runValidation } from "./lib/validation-runner.mjs";

const directory = await mkdtemp(path.join(os.tmpdir(), "tech-topics-validation-"));
const reportPath = path.join(directory, "report.json");
const summaryPath = path.join(directory, "summary.md");

try {
  let tick = 0;
  const now = () => new Date(Date.UTC(2026, 10, 30, 14, 0, tick++));
  const called = [];

  const result = await runValidation([["a", ["a"]], ["b", ["b"]], ["c", ["c"]]], {
    run: async name => {
      called.push(name);
      if (name === "b") throw new Error("b falhou");
    },
    reportPath,
    summaryPath,
    meta: {
      workflow: { name: "Validate Tech Topics", runId: 7, runUrl: "https://example.test/7", sha: "abcdef1234567" },
      repository: { url: "https://github.com/o/r" }
    },
    now
  });

  assert.equal(result.ok, false);
  assert.deepEqual(result.report.checks.map(check => check.status), ["passed", "failed", "skipped"]);
  assert.deepEqual(called, ["a", "b"]);

  const stored = JSON.parse(await readFile(reportPath, "utf8"));
  assert.equal(stored.checks[1].detail, "b falhou");
  assert.equal(stored.checks[2].detail, "não executado após falha anterior");

  const markdown = await readFile(summaryPath, "utf8");
  assert.match(markdown, /3 verificações: 1 passou, 1 falhou, 1 foi pulada\./);
  assert.match(markdown, /\*\*FALHOU\*\*/);
  assert.match(markdown, /b falhou/);
  assert.match(markdown, /não executado após falha anterior/);

  const passing = await runValidation([["a", []]], { run: async () => {}, now });
  assert.equal(passing.ok, true);
  assert.equal(passing.report.checks[0].status, "passed");
} finally {
  await rm(directory, { recursive: true, force: true });
}

console.log("PASS: validation runner reports passed, failed and skipped gates");
