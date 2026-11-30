import { buildView } from "./view.mjs";

const MAX_CELL = 240;

export function escapeCell(value) {
  return truncateCell(String(value ?? ""))
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/`/g, "\\`")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\r?\n/g, "<br>")
    .trim();
}

export function md(value) {
  return { markdown: String(value) };
}

export function table(headers, rows) {
  const head = `| ${headers.map(escapeCell).join(" | ")} |`;
  const rule = `| ${headers.map(() => "---").join(" | ")} |`;
  const body = rows.map(row => `| ${row.map(renderCell).join(" | ")} |`);
  return [head, rule, ...body].join("\n");
}

export function details(summary, body) {
  return `<details><summary>${escapeCell(summary)}</summary>\n\n${body}\n\n</details>`;
}

export function codeFence(text, language = "") {
  const value = String(text ?? "").replace(/\r\n/g, "\n").replace(/\s+$/, "");
  const longest = Math.max(0, ...(value.match(/`+/g) ?? []).map(run => run.length));
  const fence = "`".repeat(Math.max(3, longest + 1));
  return `${fence}${language}\n${value}\n${fence}`;
}

export function renderMarkdown(input) {
  const view = buildView(input);
  const out = [`## ${escapeCell(view.title)}`, ""];

  if (view.meta.length) {
    out.push(view.meta.map(item => (item.href ? `[${escapeCell(item.text)}](${item.href})` : escapeCell(item.text))).join(" · "), "");
  }

  const hasContent = Boolean(view.checks || view.job || view.coverage || view.tests || view.findings || view.vulnerabilities || view.artifacts.length);

  if (view.checks) {
    out.push("### Resultado", "", view.checks.summaryText, "");
    out.push(table(
      ["Verificação", "Resultado", "Detalhe"],
      view.checks.rows.map(row => [
        row.href ? md(`[${escapeCell(row.name)}](${row.href})`) : row.name,
        row.status === "failed" || row.status === "warning" ? `**${row.statusLabel}**` : row.statusLabel,
        row.detail || "—"
      ])
    ), "");
  } else if (!hasContent) {
    out.push("### Resultado", "", "Nenhuma verificação registrada.", "");
  }

  if (view.job) {
    out.push("### Falha do job", "");
    out.push(`Motivo: **${view.job.reasonLabel}**${view.job.step ? ` na etapa \`${escapeCell(view.job.step)}\`` : ""}.`);
    if (view.job.exitCode !== null) out.push(`Código de saída: \`${view.job.exitCode}\`.`);
    if (view.job.message) out.push("", escapeCell(view.job.message));
    if (view.job.errorLine) out.push("", `**Erro relatado:** ${escapeCell(view.job.errorLine)}`);
    if (view.job.excerpt) out.push("", details("Trecho do log", codeFence(view.job.excerpt, "text")));
    out.push("");
  }

  if (view.coverage) {
    out.push("### Cobertura", "", view.coverage.summaryText, "");
    if (view.coverage.rows.length) {
      out.push(table(
        ["Arquivo", "Cobertura", "Linhas", "Sem cobertura"],
        view.coverage.rows.map(row => [
          row.href ? md(`[${escapeCell(row.path)}${row.firstMissing ? `:${row.firstMissing}` : ""}](${row.href})`) : row.path,
          row.percentText,
          row.linesText ?? "—",
          row.missingText ?? "—"
        ])
      ), "");
    }
  }

  if (view.tests) {
    out.push("### Testes", "", view.tests.summaryText, "");
    if (view.tests.rows.length) {
      out.push(table(
        ["Teste", "Arquivo", "Duração", "Motivo"],
        view.tests.rows.map(row => [
          row.suite ? `${row.suite} › ${row.name}` : row.name,
          row.href ? md(`[${escapeCell(row.file)}${row.line ? `:${row.line}` : ""}](${row.href})`) : row.file ?? "—",
          row.durationText ?? "—",
          row.message
        ])
      ), "");
    }
  }

  if (view.findings) {
    out.push("### Achados de análise", "", view.findings.summaryText, "");
    out.push(table(
      ["Regra", "Arquivo", "Nível", "Mensagem"],
      view.findings.rows.map(row => {
        const label = `${row.tool ? `${row.tool}: ` : ""}${row.rule}`;
        return [
          row.url ? md(`[${escapeCell(label)}](${row.url})`) : label,
          row.href ? md(`[${escapeCell(row.file)}${row.line ? `:${row.line}` : ""}](${row.href})`) : row.file ?? "—",
          row.level === "error" ? `**${row.levelLabel}**` : row.levelLabel,
          row.message
        ];
      })
    ), "");
    if (view.findings.hidden) {
      out.push(`<sub>Exibindo ${view.findings.rows.length} de ${view.findings.rows.length + view.findings.hidden} achados. O restante está no artifact SARIF.</sub>`, "");
    }
  }

  if (view.vulnerabilities) {
    out.push("### Dependências vulneráveis", "", view.vulnerabilities.summaryText, "");
    if (view.vulnerabilities.rows.length) {
      out.push(table(
        ["Pacote", "Instalada", "Correção", "Severidade", "Advisory"],
        view.vulnerabilities.rows.map(row => [
          row.title ? `${row.package} — ${row.title}` : row.package,
          row.installed,
          row.fixed,
          row.severity,
          row.advisoryUrl ? md(`[abrir](${row.advisoryUrl})`) : "—"
        ])
      ), "");
      for (const row of view.vulnerabilities.rows) {
        if (!row.declaration) continue;
        out.push(details(
          `Declaração de ${row.package} em ${row.manifest}${row.declarationLine ? `:${row.declarationLine}` : ""}`,
          codeFence(row.declaration, "json")
        ), "");
      }
    }
  }

  if (view.artifacts.length) {
    out.push("### Artefatos", "");
    for (const item of view.artifacts) {
      out.push(`- ${item.url ? `[${escapeCell(item.name)}](${item.url})` : escapeCell(item.name)}`);
    }
    out.push("");
  }

  out.push("---", "", `<sub>${escapeCell(view.footer)}</sub>`);
  return `${out.join("\n").replace(/\n{3,}/g, "\n\n").trim()}\n`;
}

function renderCell(cell) {
  if (cell && typeof cell === "object" && "markdown" in cell) return cell.markdown;
  return escapeCell(cell);
}

function truncateCell(value) {
  const text = value.replace(/\s+/g, " ").trim();
  return text.length > MAX_CELL ? `${text.slice(0, MAX_CELL - 1).trimEnd()}…` : text;
}
