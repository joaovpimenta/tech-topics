import { buildView } from "./view.mjs";

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderHtml(input) {
  const view = buildView(input);
  const e = escapeHtml;
  const sections = [];

  sections.push(`<h1>${e(view.title)}</h1>`);
  if (view.meta.length) {
    const meta = view.meta
      .map(item => (item.href ? `<a href="${e(item.href)}">${e(item.text)}</a>` : e(item.text)))
      .join(" · ");
    sections.push(`<p class="meta">${meta}</p>`);
  }

  const hasContent = Boolean(view.checks || view.job || view.coverage || view.tests || view.findings || view.vulnerabilities || view.artifacts.length);

  if (view.checks) {
    sections.push("<h2>Resultado</h2>");
    sections.push(`<p>${e(view.checks.summaryText)}</p>`);
    sections.push(tableHtml(
      ["Verificação", "Resultado", "Detalhe"],
      view.checks.rows.map(row => [
        row.href ? `<a href="${e(row.href)}">${e(row.name)}</a>` : e(row.name),
        `<span class="status status-${e(row.status)}">${e(row.statusLabel)}</span>`,
        e(row.detail || "—")
      ]),
      { raw: true }
    ));
  } else if (!hasContent) {
    sections.push("<h2>Resultado</h2>");
    sections.push("<p>Nenhuma verificação registrada.</p>");
  }

  if (view.job) {
    sections.push("<h2>Falha do job</h2>");
    sections.push(`<p>Motivo: <strong>${e(view.job.reasonLabel)}</strong>${view.job.step ? ` na etapa <code>${e(view.job.step)}</code>` : ""}.</p>`);
    if (view.job.exitCode !== null) sections.push(`<p>Código de saída: <code>${e(view.job.exitCode)}</code>.</p>`);
    if (view.job.message) sections.push(`<p>${e(view.job.message)}</p>`);
    if (view.job.errorLine) sections.push(`<p><strong>Erro relatado:</strong> ${e(view.job.errorLine)}</p>`);
    if (view.job.excerpt) {
      sections.push(`<details><summary>Trecho do log</summary><pre>${e(view.job.excerpt)}</pre></details>`);
    }
  }

  if (view.coverage) {
    sections.push("<h2>Cobertura</h2>");
    sections.push(`<p>${e(view.coverage.summaryText)}</p>`);
    if (view.coverage.rows.length) {
      sections.push(tableHtml(
        ["Arquivo", "Cobertura", "Linhas", "Sem cobertura"],
        view.coverage.rows.map(row => [
          row.href ? `<a href="${e(row.href)}">${e(row.path)}${row.firstMissing ? `:${row.firstMissing}` : ""}</a>` : e(row.path),
          e(row.percentText),
          e(row.linesText ?? "—"),
          e(row.missingText ?? "—")
        ]),
        { raw: true }
      ));
    }
  }

  if (view.tests) {
    sections.push("<h2>Testes</h2>");
    sections.push(`<p>${e(view.tests.summaryText)}</p>`);
    if (view.tests.rows.length) {
      sections.push(tableHtml(
        ["Teste", "Arquivo", "Duração", "Motivo"],
        view.tests.rows.map(row => [
          e(row.suite ? `${row.suite} › ${row.name}` : row.name),
          row.href ? `<a href="${e(row.href)}">${e(row.file)}${row.line ? `:${row.line}` : ""}</a>` : e(row.file ?? "—"),
          e(row.durationText ?? "—"),
          e(row.message)
        ]),
        { raw: true }
      ));
    }
  }

  if (view.findings) {
    sections.push("<h2>Achados de análise</h2>");
    sections.push(`<p>${e(view.findings.summaryText)}</p>`);
    if (view.findings.rows.length) {
      sections.push(tableHtml(
        ["Regra", "Arquivo", "Nível", "Mensagem"],
        view.findings.rows.map(row => {
          const label = `${row.tool ? `${row.tool}: ` : ""}${row.rule}`;
          return [
            row.url ? `<a href="${e(row.url)}">${e(label)}</a>` : e(label),
            row.href ? `<a href="${e(row.href)}">${e(row.file)}${row.line ? `:${row.line}` : ""}</a>` : e(row.file ?? "—"),
            `<span class="finding-${e(row.level)}">${e(row.levelLabel)}</span>`,
            e(row.message)
          ];
        }),
        { raw: true }
      ));
    }
    if (view.findings.hidden) {
      sections.push(`<p class="meta">Exibindo ${view.findings.rows.length} de ${view.findings.rows.length + view.findings.hidden} achados. O restante está no artifact SARIF.</p>`);
    }
  }

  if (view.vulnerabilities) {
    sections.push("<h2>Dependências vulneráveis</h2>");
    sections.push(`<p>${e(view.vulnerabilities.summaryText)}</p>`);
    if (view.vulnerabilities.rows.length) {
      sections.push(tableHtml(
        ["Pacote", "Instalada", "Correção", "Severidade", "Advisory"],
        view.vulnerabilities.rows.map(row => [
          e(row.title ? `${row.package} — ${row.title}` : row.package),
          e(row.installed),
          e(row.fixed),
          e(row.severity),
          row.advisoryUrl ? `<a href="${e(row.advisoryUrl)}">abrir</a>` : "—"
        ]),
        { raw: true }
      ));
      for (const row of view.vulnerabilities.rows) {
        if (!row.declaration) continue;
        sections.push(`<details><summary>Declaração de ${e(row.package)} em ${e(row.manifest)}${row.declarationLine ? `:${row.declarationLine}` : ""}</summary><pre>${e(row.declaration)}</pre></details>`);
      }
    }
  }

  if (view.artifacts.length) {
    sections.push("<h2>Artefatos</h2>");
    sections.push(`<ul>${view.artifacts.map(item => `<li>${item.url ? `<a href="${e(item.url)}">${e(item.name)}</a>` : e(item.name)}</li>`).join("")}</ul>`);
  }

  sections.push(`<footer>${e(view.footer)}</footer>`);

  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${e(view.title)}</title>
<style>
:root { color-scheme: light dark; --line: #d0d7de; --muted: #57606a; --fail: #cf222e; --warn: #9a6700; --bg: #f6f8fa; }
@media (prefers-color-scheme: dark) { :root { --line: #30363d; --muted: #8b949e; --fail: #ff7b72; --warn: #d29922; --bg: #161b22; } }
body { margin: 0; font: 16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif; }
main { max-width: 960px; margin: 0 auto; padding: 32px 20px 64px; }
h1 { font-size: 1.5rem; margin: 0 0 8px; }
h2 { font-size: 1.125rem; margin: 32px 0 8px; }
.meta, footer { color: var(--muted); font-size: .875rem; }
table { border-collapse: collapse; width: 100%; font-size: .9375rem; }
th, td { text-align: left; padding: 6px 10px; border-bottom: 1px solid var(--line); vertical-align: top; }
th { font-weight: 600; }
.status-failed { color: var(--fail); font-weight: 600; }
.status-warning { color: var(--warn); font-weight: 600; }
.status-skipped { color: var(--muted); }
.finding-error { color: var(--fail); font-weight: 600; }
.finding-warning { color: var(--warn); font-weight: 600; }
pre { overflow-x: auto; padding: 12px; background: var(--bg); border-radius: 6px; font-size: .875rem; }
code, pre { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; }
details { margin: 8px 0; }
footer { margin-top: 40px; border-top: 1px solid var(--line); padding-top: 12px; }
</style>
</head>
<body>
<main>
${sections.join("\n")}
</main>
</body>
</html>
`;
}

function tableHtml(headers, rows, { raw = false } = {}) {
  const head = `<thead><tr>${headers.map(header => `<th scope="col">${escapeHtml(header)}</th>`).join("")}</tr></thead>`;
  const body = `<tbody>${rows
    .map(row => `<tr>${row.map(cell => `<td>${raw ? cell : escapeHtml(cell)}</td>`).join("")}</tr>`)
    .join("")}</tbody>`;
  return `<table>${head}${body}</table>`;
}
