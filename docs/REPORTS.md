# Relatórios de execução

Relatórios determinísticos montados a partir de artefatos reais da execução (JUnit, LCOV, `npm audit`, SARIF e job do GitHub). Sem IA, sem emoji e sem conteúdo inventado: o relatório só mostra o que existe nos arquivos de entrada.

O mesmo gerador serve para o job summary do Actions e para inspeção local. `scripts/validate-site.mjs` grava `validation-report.json` quando `TECH_TOPICS_VALIDATION_REPORT` existe e anexa o resumo quando `GITHUB_STEP_SUMMARY` existe.

## Arquivos

- `scripts/lib/report/model.mjs`: status, rótulos e formatação.
- `scripts/lib/report/view.mjs`: normaliza o JSON em uma visão de apresentação.
- `scripts/lib/report/markdown.mjs`: renderiza Markdown para `$GITHUB_STEP_SUMMARY`.
- `scripts/lib/report/html.mjs`: renderiza um HTML autônomo para artifact ou Pages.
- `scripts/lib/report/parsers/`: JUnit, LCOV, `npm audit`, SARIF e job do GitHub.
- `scripts/lib/report/env.mjs`: metadados a partir das variáveis do Actions.
- `scripts/lib/report/github-run.mjs`: busca a execução e o job com `gh`.
- `scripts/lib/validation-runner.mjs`: coleta os gates sem parar no primeiro erro.
- `scripts/governance-report.mjs`: CLI que compõe e grava o relatório.
- `scripts/test-governance-report.mjs`: testes dos parsers e dos dois renderizadores.
- `scripts/test-validation-runner.mjs`: testes da coleta de gates.
- `.github/workflows/governance-report.yml`: relatório de execuções do Governance e do Dependabot Auto-Merge.

## Uso

Com um relatório base já pronto:

```sh
node scripts/governance-report.mjs --input report.json --format md
```

Com os artefatos da execução:

```sh
node scripts/governance-report.mjs \
  --meta meta.json \
  --junit coverage/junit.xml \
  --lcov coverage/lcov.info \
  --coverage-threshold 90 \
  --audit npm-audit.json \
  --manifest package.json \
  --lock package-lock.json \
  --job job.json \
  --log job.log \
  --sarif quality.sarif \
  --repo-root "$GITHUB_WORKSPACE" \
  --output -
```

A partir de uma execução do GitHub, sem baixar artefato:

```sh
GH_TOKEN=... node scripts/governance-report.mjs \
  --run 46070318918 \
  --repo owner/repo \
  --with-log \
  --output -
```

`--run` consulta a API com `gh`, monta a tabela de jobs e classifica o job com falha. `--with-log` baixa o log desse job para extrair a linha de erro e o trecho relevante. `--job-name` escolhe um job específico.

Sem `--output`, o CLI anexa em `$GITHUB_STEP_SUMMARY` quando a variável existe; fora do Actions imprime em stdout. `--output -` força stdout.

Os links de arquivo usam `repository.url` + `workflow.sha` para montar `blob/<sha>/<arquivo>#L<linha>`. Sem esses campos, o caminho aparece como texto. Apenas URLs `http` e `https` são renderizadas como link.

## Formato do relatório

```json
{
  "workflow": { "name": "...", "runId": 1, "runUrl": "...", "event": "pull_request", "ref": "main", "sha": "...", "startedAt": "...", "finishedAt": "..." },
  "repository": { "url": "https://github.com/org/repo" },
  "policy": { "ref": "governance-v1.0.0" },
  "checks": [{ "name": "Lint", "status": "failed", "detail": "2 erros", "link": "...", "durationMs": 1200 }],
  "job": { "conclusion": "failure", "reason": "no-response", "step": "...", "exitCode": 1, "message": "...", "errorLine": "...", "logExcerpt": "...", "htmlUrl": "..." },
  "coverage": { "threshold": 90, "total": 87.4, "files": [{ "path": "app.js", "percent": 81.2, "covered": 130, "total": 160, "missingLines": [12, 13] }] },
  "tests": { "total": 120, "passed": 118, "failed": 1, "skipped": 1, "cases": [{ "name": "...", "suite": "...", "status": "failed", "durationMs": 12, "message": "...", "file": "scripts/x.mjs", "line": 42 }] },
  "findings": [{ "tool": "Qlty", "rule": "bandit.B101", "level": "warning", "message": "...", "file": "scripts/x.mjs", "line": 10, "url": "..." }],
  "vulnerabilities": [{ "package": "lodash", "installed": "4.17.20", "fixed": "4.17.21", "severity": "high", "title": "...", "advisoryUrl": "...", "manifest": "package.json", "declaration": "\"lodash\": \"4.17.20\"", "declarationLine": 5 }],
  "artifacts": [{ "name": "quality-report", "url": "..." }],
  "generatedAt": "2026-11-30T14:03:15Z"
}
```

Status aceitos: `passed`, `failed`, `skipped`, `warning` (e aliases como `success`, `failure`, `timed_out`).

Motivos de falha do job: `timeout`, `no-response`, `cancelled`, `error`, `exit-code`. O parser classifica pelo `conclusion` e por padrões do log (rede, tempo limite, etapa com falha).

## Ligação na CI

Há dois caminhos, ambos sem tocar nos arquivos gerenciados pelo control plane:

1. `scripts/validate-site.mjs` coleta todos os gates, grava `validation-report.json` e anexa o resumo em `$GITHUB_STEP_SUMMARY`. O job `Content and application lint` já usa esse caminho.
2. `.github/workflows/governance-report.yml` escuta `workflow_run` de `Governance` e `Dependabot Auto-Merge`, busca a execução com `--run` e publica o relatório.

Um passo manual mínimo:

```yaml
- name: Build execution report
  if: always()
  env:
    GH_TOKEN: ${{ github.token }}
  run: |
    node scripts/governance-report.mjs \
      --meta governance-meta.json \
      --junit coverage/junit.xml \
      --lcov coverage/lcov.info \
      --job job.json \
      --repo-root "$GITHUB_WORKSPACE"
```

O summary é isolado por step, limitado a 1 MiB e a 20 summaries por job. HTML é sanitizado: `<details>` e `<sub>` funcionam; CSS, `style`, `<script>` e `iframe` não. Para HTML completo, use `--format html` e publique como artifact ou em Pages.

## Regras

- Não inferir causa que não esteja no artefato; quando não houver dado, omitir a seção.
- Não usar emoji; status é texto (`PASSOU`, `FALHOU`, `PULADO`, `ATENÇÃO`).
- Não incluir segredo, token ou caminho absoluto de máquina no relatório publicado.
- Truncar mensagens longas; o detalhe completo fica no log ou no artifact.
