const NETWORK_FAILURE = /(ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|ENOTFOUND|socket hang up|502 Bad Gateway|503 Service Unavailable|504 Gateway Timeout|no response|network request failed)/i;
const TIMEOUT_FAILURE = /(exceeded the maximum execution time|timed out|time limit)/i;
const EXIT_CODE_NOISE = /process completed with exit code/i;

export function parseGithubJob(job, { logText = "" } = {}) {
  const steps = Array.isArray(job?.steps) ? job.steps : [];
  const failedStep = steps.find(step => ["failure", "timed_out", "cancelled"].includes(String(step.conclusion ?? "").toLowerCase()));
  const log = String(logText ?? "");
  const lines = logLines(log);
  const conclusion = String(job?.conclusion ?? "").toLowerCase();

  let reason = "error";
  if (conclusion === "cancelled") reason = "cancelled";
  else if (NETWORK_FAILURE.test(log)) reason = "no-response";
  else if (conclusion === "timed_out" || TIMEOUT_FAILURE.test(log)) reason = "timeout";
  else if (failedStep) reason = "exit-code";

  return {
    conclusion: job?.conclusion ?? null,
    reason,
    step: failedStep?.name ?? null,
    exitCode: Number.isInteger(job?.exitCode) ? job.exitCode : null,
    message: messageFor(reason),
    errorLine: findErrorLine(lines),
    htmlUrl: job?.html_url ?? null,
    logExcerpt: excerpt(lines)
  };
}

function messageFor(reason) {
  if (reason === "cancelled") return "A execução foi cancelada antes de concluir.";
  if (reason === "no-response") return "Uma chamada externa não respondeu. Verifique a rede ou o serviço dependido.";
  if (reason === "timeout") return "A execução excedeu o tempo limite configurado.";
  if (reason === "exit-code") return "O comando da etapa terminou com um código de saída diferente de zero.";
  return "A execução terminou com falha.";
}

function logLines(log) {
  return log
    .split(/\r?\n/)
    .map(cleanLine)
    .filter(line => line);
}

function cleanLine(line) {
  let value = String(line ?? "");
  const prefixed = value.match(/^[^\t]*\t[^\t]*\t(.*)$/);
  if (prefixed) value = prefixed[1];
  value = value.replace(/^\d{4}-\d{2}-\d{2}T[\d:.]+Z?\s*/, "");
  value = value.replace(/^##\[(error|warning|notice|debug)\]\s*/i, "$1: ");
  return value.trim();
}

function findErrorLine(lines) {
  for (const line of lines) {
    if (EXIT_CODE_NOISE.test(line)) continue;
    if (isErrorLine(line)) return normalizeError(line);
  }
  return null;
}

function normalizeError(line) {
  let value = line.trim();
  while (/^(error|erro|fatal):\s*/i.test(value)) value = value.replace(/^(error|erro|fatal):\s*/i, "");
  return value || null;
}

function excerpt(lines) {
  const errorIndex = lines.findIndex(line => isErrorLine(line) && !EXIT_CODE_NOISE.test(line));
  if (errorIndex === -1) return lines.slice(-30).join("\n");

  const window = lines.slice(Math.max(0, errorIndex - 6), Math.min(lines.length, errorIndex + 2));
  const exitLine = lines.find(line => EXIT_CODE_NOISE.test(line));
  if (exitLine && !window.includes(exitLine)) window.push(exitLine);
  return window.join("\n");
}

function isErrorLine(line) {
  return /^(error|erro|fatal)\b[:\s]/i.test(line) || /\b(error|erro|fatal):\s/i.test(line);
}
