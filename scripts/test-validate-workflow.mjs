import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { parse } from "yaml";

const workflow = new URL("../.github/workflows/validate.yml", import.meta.url);
const { jobs } = parse(readFileSync(workflow, "utf8"));
const required = Object.values(jobs).filter(job => job.name === "Content and application lint");
assert.equal(required.length, 1, "The protected check must have exactly one producer");
const [gate] = required;
assert.deepEqual(new Set(gate.needs), new Set(["validate", "browser"]));
assert.equal(gate.if, "always()", "Failures and cancellations must reach the protected check");
const step = gate.steps.find(entry => entry.env?.BROWSER_RESULT);
assert.equal(step.env.VALIDATE_RESULT, "${{ needs.validate.result }}");
assert.equal(step.env.BROWSER_RESULT, "${{ needs.browser.result }}");
assert.equal(step.if, undefined, "The final decision must always run");
assert.ok(!step["continue-on-error"] && !gate["continue-on-error"]);

const states = ["success", "failure", "cancelled", "skipped", ""];
for (const lint of states) {
  for (const browser of states) {
    // Exercise the exact decision shipped in Actions without passing repository secrets.
    const result = spawnSync("bash", ["-e", "-c", step.run], {
      env: { VALIDATE_RESULT: lint, BROWSER_RESULT: browser },
      encoding: "utf8"
    });
    assert.ifError(result.error);
    const pass = lint === "success" && browser === "success";
    assert.equal(result.status, pass ? 0 : 1, `lint=${lint}, browser=${browser}: ${result.stderr}`);
  }
}
console.log("PASS: only successful lint and browser checks release the protected check.");
