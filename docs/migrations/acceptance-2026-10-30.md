# Aceite e evidências — migração Markdown, 30/10/2026

## Decisões do mantenedor

- A paridade do HTML compilado é a evidência principal para o comportamento publicado. Ferramentas de compilação/extrator podem mudar para suportar Markdown; a diferença de hash deve ser registrada, não confundida automaticamente com diferença de saída.
- A atualização de cliente antigo, leitura offline e rollback seletivo foram considerados testados pelo mantenedor.
- O Kokoro pode retomar a exceção de atualização seletiva para artigos existentes com mudança de fala. Esta autorização não libera modo manual, comparação manual, backfill, novos artigos ou fila editorial.

## Como verificar paridade do HTML

O auditor `scripts/audit-publication-parity.py` constrói e serve o `dist` de cada revisão sob comparação. No Chromium, observa tanto os blocos do player montado quanto uma reconstrução independente pelo mesmo HTML. Compara texto, idioma, frases, índices e referências aos nós do DOM; bloqueia rede externa e substitui a Web Speech API por uma implementação que falha se chamada. Não executa Kokoro e não escreve em Releases.

Os workflows de validação de PR e Pages chamam esse auditor. Para registrar uma comparação, preservar os SHAs completos antes/depois, o `buildId` de cada artefato, o log do job e o resultado por slug. A identidade SHA/`buildId` precisa ser válida para ambos os artefatos.

## Estado histórico registrado

O andamento publicado em 28/10 nas issues #87/#129 reportou:

- diferenças de narração, framing e seleção: **0**;
- drift Python/DOM em relação à baseline capturada: **0**;
- auditoria de DOM/player e capítulos: **18/18**;
- bloqueio restante no comparador de fonte: hashes de `article_selection.py` e `kokoro_release.py` diferentes da ferramenta na baseline antiga.

Esse resultado foi registrado antes desta revisão; não é apresentado como uma nova execução. Os commits históricos abreviados `fca72c3`, `916fe47` e `b9a6b81` não existem na base de objetos local consultada em 30/10. A comparação histórica ainda precisa de refs/artefatos recuperáveis para documentar ordem, `addedAt` e proveniência por snapshot. As baselines existentes permanecem imutáveis.

## Validação de cliente e rollback

Em 30/10/2026, o mantenedor orientou considerar a atualização de cliente antigo, navegação offline e rollback seletivo como testados. Não foi anexado nesta decisão um link de run ou um novo artefato; a aceitação é atribuída ao mantenedor, não a uma execução realizada nesta revisão.

## Retomada do Kokoro

A workflow reativa somente esta sequência: deploy Pages bem-sucedido em `main` → diff narrável entre SHA publicado e atual → seleção de artigos existentes alterados → backup de Release → publicação pareada de MP3 e capítulos v2. Mudanças sem impacto na fala não criam job. Release existente só é substituída nessa exceção com `replace_existing=true`.

Permanecem bloqueados: `workflow_dispatch`, `compare` manual, backfill, síntese de artigo novo e seleção editorial. Os defaults de `generate_audio` e `advance_topic` continuam `false`. Nenhuma síntese foi executada durante esta atualização documental.

## Ainda necessário para fechar #87

1. Integrar e obter CI/Pages verdes para o novo gate seletivo e para esta documentação.
2. Anexar ou recuperar evidência histórica com SHAs completos e resultado por slug, incluindo ordem e `addedAt`; não alterar as baselines para eliminar o drift de hash.
3. Só então atualizar o estado final de #87/#94/#97/#104/#105/#106/#129. A aprovação do mantenedor sobre os testes de cliente e rollback já foi registrada acima.

Veja também [ADR 0008](../adr/0008-markdown-html-migration-acceptance.md) e [o protocolo de comparação](README.md#comparacao-de-publicacao-e-historico-m06).
