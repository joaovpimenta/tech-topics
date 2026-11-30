import { spawnSync } from "node:child_process";
import { formatDuration } from "./model.mjs";
import { parseGithubJob } from "./parsers/github-job.mjs";

export function fetchRunReport({ runId, repo, withLog = false, jobName = null, env = process.env }) {
  const target = repo ?? env.GITHUB_REPOSITORY ?? ghText(["repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"]).trim();
  const run = ghJson(`repos/${target}/actions/runs/${runId}`);
  const jobs = ghJson(`repos/${target}/actions/runs/${runId}/jobs?per_page=100`).jobs ?? [];
  const failedJob = pickJob(jobs, jobName);

  let logText = "";
  if (withLog && failedJob) {
    try {
      logText = ghText(["run", "view", String(runId), "--log", "--job", String(failedJob.id)]);
    } catch {
      logText = "";
    }
  }

  return {
    workflow: {
      name: run.name ?? null,
      runId: run.id ?? Number(runId),
      runUrl: run.html_url ?? null,
      event: run.event ?? null,
      ref: run.head_branch ?? run.head_sha?.slice(0, 7) ?? null,
      sha: run.head_sha ?? null,
      startedAt: run.run_started_at ?? run.created_at ?? null,
      finishedAt: run.updated_at ?? null
    },
    repository: { url: `https://github.com/${target}` },
    checks: jobs.map(job => ({
      name: job.name,
      status: job.conclusion ?? "unknown",
      detail: jobDetail(job),
      link: job.html_url ?? null
    })),
    job: failedJob ? parseGithubJob(failedJob, { logText }) : null
  };
}

function pickJob(jobs, jobName) {
  if (jobName) return jobs.find(job => job.name === jobName) ?? null;
  return jobs.find(job => ["failure", "timed_out", "cancelled", "startup_failure"].includes(String(job.conclusion ?? "").toLowerCase())) ?? null;
}

function jobDetail(job) {
  const conclusion = String(job.conclusion ?? "").toLowerCase();
  if (conclusion === "skipped") return "não executado";
  const duration = formatDuration(Date.parse(job.completed_at) - Date.parse(job.started_at));
  const failedStep = (Array.isArray(job.steps) ? job.steps : []).find(step =>
    ["failure", "timed_out", "cancelled"].includes(String(step.conclusion ?? "").toLowerCase())
  );
  const parts = [];
  if (failedStep?.name) parts.push(`falhou em ${failedStep.name}`);
  if (duration) parts.push(`duração ${duration}`);
  return parts.join(" · ") || null;
}

function ghJson(path) {
  return JSON.parse(gh(["api", path]));
}

function ghText(args) {
  return gh(args);
}

function gh(args) {
  const result = spawnSync("gh", args, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024, windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error((result.stderr || result.stdout || "gh falhou").trim());
  return result.stdout;
}
