export function normalizePath(file, root = "") {
  const clean = String(file ?? "").trim().replace(/^file:\/\//, "").replace(/\\/g, "/");
  const base = String(root ?? "").replace(/\\/g, "/").replace(/\/+$/, "");
  return base && clean.startsWith(`${base}/`) ? clean.slice(base.length + 1) : clean;
}
