# ADR 0008 — Aceite da migração Markdown por paridade do artefato HTML

- **Estado:** Aceito
- **Data:** 2026-10-30
- **Escopo:** encerramento da migração de fontes JSON para Markdown e política de retomada seletiva do Kokoro
- **Relacionado:** [issues #87, #94, #97, #104, #105, #106 e #129](https://github.com/joaovpimenta/tech-topics/issues/87)

## Contexto

A migração alterou o formato da fonte e também o compilador, o extrator TTS e outras ferramentas. Por isso, comparar hashes do código dessas ferramentas com a baseline anterior não demonstra, por si só, uma regressão no site publicado. A propriedade que importa ao leitor e ao player é o comportamento do HTML compilado e montado no navegador.

O workflow de validação já compila cada revisão e executa `scripts/audit-publication-parity.py`. O auditor serve os diretórios `dist` de cada revisão, impede tráfego externo e síntese de voz, compara os blocos narráveis do player montado com sua reconstrução independente e compara os resultados entre as revisões. A identidade do artefato é conferida por SHA e `buildId`.

## Decisões

1. **Usar o HTML produzido como evidência principal de paridade publicada** para texto falado, idiomas, frases, índices e mapeamento do player. Executar cada revisão com seu próprio compilador e medir o resultado do artefato; não exigir hashes idênticos de ferramentas que mudaram deliberadamente para suportar Markdown.
2. **Manter baselines históricas imutáveis.** Hashes divergentes continuam registrados como proveniência da ferramenta. Eles não são tratados isoladamente como regressão se a comparação independente dos artefatos demonstra equivalência.
3. **Manter verificações de metadados fora da auditoria de fala.** Ordem dos artigos e `addedAt` continuam exigindo comparação do catálogo/histórico Git; o auditor de HTML não prova esses campos.
4. **Aceitar a validação de cliente antigo, offline e rollback** conforme orientação explícita do mantenedor em 30/10/2026. Registrar essa aceitação sem inventar run ou artefato que não foi fornecido.
5. **Reativar apenas o refresh Kokoro seletivo previamente aprovado.** Após deploy Pages bem-sucedido em `main`, uma mudança real de fala em artigo existente pode gerar um job por slug, com backup e substituição pareada de MP3 e capítulos v2. Dispatch manual, `compare` manual, backfill, áudio de artigo novo e avanço da fila continuam desativados.

## Evidências e limites

O estado reconciliado de 28/10 em #87/#129 registra zero diferenças de narração, framing e seleção, e DOM/capítulos em 18/18. A captura registra também drift zero da baseline Python/DOM. O critério de aceite para comparar HTML compilado e montado no browser é representado atualmente por `scripts/audit-publication-parity.py`, chamado nos workflows de PR e Pages.

Os commits históricos citados no registro M06 (`fca72c3`, `916fe47` e `b9a6b81`) não estão disponíveis na base de objetos local em 30/10/2026. Portanto, esta ADR não afirma uma nova execução histórica do auditor nem transforma o resultado registrado em 28/10 em execução desta revisão. A ordem/`addedAt` e o vínculo reproduzível entre aqueles snapshots ainda precisam de evidência preservada para que #94/#87 sejam encerradas.

A validação de atualização de cliente, offline e rollback é considerada aceita pelo mantenedor; esta autorização não inclui deploy de rollback, rerun antigo nem modificação de Release. Nenhuma síntese Kokoro ou publicação de áudio foi executada durante esta decisão.

## Consequências

- A revisão de HTML produzido passa a ser o critério decisivo para equivalência do que o leitor e o player recebem.
- A comparação de metadados e proveniência histórica continua necessária, mas fica separada da paridade de fala e DOM.
- A configuração integrada pode voltar a executar somente o refresh seletivo de fala após deploy; os caminhos de geração manual, backfill e artigo novo permanecem fechados.
- O fechamento de #87 depende de integrar esta decisão, preservar o resultado de CI/Pages e resolver a evidência histórica de ordem/`addedAt`.

## Referências

- [ADR 0002 — custos, filtros e paralelismo](0002-kokoro-execution-cost-and-parallelism.md)
- [ADR 0003 — player e capítulos](0003-unified-article-audio-and-chapter-synchronization.md)
- [ADR 0004 — segmentação independente do motor](0004-tts-segmentation-backend-boundary.md)
- [ADR 0007 — artigos autocontidos e rotas](0007-self-contained-articles-and-clean-routes.md)
- [Guia de evidências da migração](../migrations/README.md)
- [Issue #87](https://github.com/joaovpimenta/tech-topics/issues/87)
