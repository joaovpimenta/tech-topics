import { normalizePath } from "../paths.mjs";

export function parseLcov(text, { threshold = 90, root = "" } = {}) {
  const files = [];
  let current = null;

  for (const rawLine of String(text ?? "").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith("SF:")) {
      current = { path: normalizePath(line.slice(3), root), lines: [] };
    } else if (line.startsWith("DA:") && current) {
      const [number, count] = line.slice(3).split(",");
      current.lines.push({ line: Number(number), count: Number(count) });
    } else if (line === "end_of_record" && current) {
      files.push(finish(current));
      current = null;
    }
  }
  if (current) files.push(finish(current));

  const covered = files.reduce((sum, file) => sum + file.covered, 0);
  const totalLines = files.reduce((sum, file) => sum + file.total, 0);

  return {
    threshold,
    total: totalLines ? round((covered / totalLines) * 100) : null,
    files
  };
}

function finish(file) {
  const total = file.lines.length;
  const covered = file.lines.filter(item => item.count > 0).length;
  return {
    path: file.path,
    total,
    covered,
    percent: total ? round((covered / total) * 100) : 0,
    missingLines: file.lines.filter(item => item.count === 0).map(item => item.line).sort((a, b) => a - b)
  };
}

function round(value) {
  return Math.round(value * 10) / 10;
}
