export function metaFromEnv(env = process.env, { startedAt = new Date().toISOString() } = {}) {
  const server = env.GITHUB_SERVER_URL ?? "https://github.com";
  const repository = env.GITHUB_REPOSITORY ?? "";
  const runId = Number(env.GITHUB_RUN_ID);

  return {
    workflow: {
      name: env.GITHUB_WORKFLOW ?? null,
      runId: Number.isInteger(runId) && runId > 0 ? runId : null,
      runUrl: repository && Number.isInteger(runId) && runId > 0 ? `${server}/${repository}/actions/runs/${runId}` : null,
      event: env.GITHUB_EVENT_NAME ?? null,
      ref: env.GITHUB_REF_NAME ?? env.GITHUB_REF ?? null,
      sha: env.GITHUB_SHA ?? null,
      startedAt,
      finishedAt: null
    },
    repository: repository ? { url: `${server}/${repository}` } : null
  };
}
