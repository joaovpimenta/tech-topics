# Tech Topics

Este repositório mantém o site Tech Topics e seus artigos.

Para manutenção, workflows, fila ou ferramentas locais, comece com `node scripts/doctor.mjs --json` e consulte somente o ramo pertinente em [docs/agents/README.md](docs/agents/README.md). O vocabulário editorial está em [CONTEXT.md](CONTEXT.md).

Ao criar um artigo, não carregue toda a documentação no contexto por padrão. Use `node scripts/compose-article-brief.mjs --list` para ver as tasks, os frameworks e o catálogo compacto dos temas publicados. Leia artigos completos somente quando o catálogo indicar possível sobreposição. Depois de escolher um tema inédito, componha o brief mínimo com uma task e de um a três frameworks do registry. Esse brief é o contrato ativo de escrita e inclui apenas as lentes selecionadas. O compositor apenas monta instruções; não invoca LLM nem escreve o artigo. Não há provedor, seleção de modelo ou orquestração automática de escrita no repositório. Use a fonte Markdown do estágio indicado abaixo. JSON de artigo só pode ser consultado em comparações do histórico Git ou para inspecionar artefatos de rollback; não mantenha nem crie fontes JSON no checkout atual.

Consulte os documentos detalhados somente na etapa em que forem necessários:

1. `docs/EDITORIAL.md` para escopo, pesquisa e revisão humana;
2. `node scripts/compose-cover-brief.mjs` antes de gerar ou revisar a capa; consulte `docs/VISUAL_STYLE.md` integralmente se houver dúvida ou alteração de estilo;
3. `docs/ARTICLE_FORMAT.md` ao investigar formato ou renderização;
4. `docs/TTS.md` para decisões de pronúncia e marcação multilíngue;
5. `docs/PUBLISHING.md` antes de concluir e publicar.

`generation/` contém instruções compactas para o modelo externo que fará a escrita; `docs/` explica as políticas; scripts de lint e testes garantem invariantes objetivas. Não copie a mesma regra entre camadas. Quando uma regra objetiva mudar, altere primeiro sua validação e depois a documentação humana correspondente.

## Piloto de autoria v2

Na #143, Bulkhead usa `articles/bulkhead/article.md` e `cover.jpg` co-localizada; as demais 18 fontes continuam em `content/articles/` (19 artigos no catálogo). Para alterar essa estrutura, executar a migração ou avaliar seus gates, leia [o piloto](docs/specs/article-v2-pilot.md). Migre os demais somente após o aceite explícito do piloto pelo mantenedor.

## Princípios

- Escreva os artigos em português brasileiro.
- Mantenha uma única fonte Markdown por slug, nos diretórios definidos para o estágio atual da migração. JSON de artigo só pode ser lido em comparação de revisões Git históricas ou para inspecionar artefatos de rollback; nunca crie nem restaure fontes JSON no checkout atual.
- Não substitua, remova nem edite artigos existentes durante a criação de um novo artigo, salvo instrução explícita.
- Evite temas já cobertos, inclusive equivalentes semânticos, sinônimos e variações superficiais.
- Preserve compatibilidade com GitHub Pages, o layout editorial e a identidade visual existentes.
- O conteúdo deve ser tecnicamente rigoroso, didático e fundamentado em fontes confiáveis.
- Antes de gerar capas ou ilustrações conceituais, use o brief visual extraído de `docs/VISUAL_STYLE.md` por `scripts/compose-cover-brief.mjs`.
- Toda capa e toda ilustração conceitual deve ser uma pintura em aquarela editorial visível, seguindo integralmente o style anchor de `docs/VISUAL_STYLE.md`. Essa é uma regra permanente: o formato do arquivo, filtros ou formas planas não transformam uma arte vetorial em aquarela.
- Use JPG raster para capas e ilustrações conceituais. Use blocos Mermaid para diagramas técnicos e gráficos estruturais. Reserve SVG para favicon e ícones compartilhados; não crie ou versione SVGs de diagramas.
- Inclua diagramas quando esclarecerem uma relação técnica. Se houver Mermaid, forneça legenda, descrição acessível e fallback; não acrescente diagramas apenas para satisfazer o lint.
- Siga as regras de acessibilidade, composição visual e text-to-speech documentadas.
- Não declare recursos, interações, imagens, simuladores ou arquivos que não existam de fato.
- Não altere o carregador compartilhado ou a arquitetura comum do site sem instrução explícita quando a tarefa for apenas criar um artigo.

## Áudio público e TTS — decisões e segurança

Para tarefas sobre Kokoro, comece em [docs/KOKORO_ACTIONS.md](docs/KOKORO_ACTIONS.md) e consulte somente o ADR correspondente: [0001 — prosódia e codecs](docs/adr/0001-kokoro-dora-prosody-and-encoding.md), [0002 — execução e skips](docs/adr/0002-kokoro-execution-cost-and-parallelism.md) ou [0003 — player e capítulos](docs/adr/0003-unified-article-audio-and-chapter-synchronization.md). A síntese de arquivos MP3 utiliza **somente Kokoro**. O Chatterbox e a geração pré-commit foram removidos; a Web Speech API do navegador continua como alternativa de reprodução do dispositivo (não é backend de MP3). As workflows de áudio (`kokoro-audio.yml` e os jobs `publish-audio`/`republish-edited-audio` em `pages.yml`) e seleção de pauta (`select-next-topic.yml` e `select-next-topic` em `pages.yml`) têm atualmente um gate global literal `false`: nenhum modo manual, backfill, geração nova, exceção de refresh ou avanço automático de pauta executa efeito real. Smoke tests simulados não provam geração acústica. Retomar síntese exige autorização explícita para mudar esse gate; uma prova real depende de execução bem-sucedida do workflow e revisão do áudio produzido. O contrato de segmentação e os detalhes da engine são definidos no [ADR 0004](docs/adr/0004-tts-segmentation-backend-boundary.md).

- A narração de arquivos mantém **somente `pf_dora`** e a fonemização PT-BR/EN-US. O padrão vigente integrado à `main` (PR #58, `tools/tts/kokoro_release.py`) é o preset **`equilibrado`** (velocidade **1.00**) com **128 kbps** em MP3 mono 24 kHz e `loudnorm` atual.
- O Kokoro sintetiza **frase por frase**, contando tokens reais após G2P (alvo ~300, máximo 350, guarda fonética de 500); frases longas podem ter múltiplas inferências mas um único `sentence_index`. Marcadores e destaque pertencem à frase, não aos cortes técnicos por vírgula.
- `trim=True` explícito, pausa de 25 ms nos cortes internos; **`continuous=False`**, a não ser que haja prova de duração no ONNX e teste de qualidade, conforme ADR 0001.
- Comparar codecs usando **o mesmo WAV**, sem invocar novamente Kokoro por bitrate.
- **Bloqueio TTS atual:** apesar da exceção de política para alterações de fala em artigo existente após deploy Pages, o job de efeitos em `kokoro-audio.yml` (assim como os callers em `pages.yml`) contém um gate global literal `false`. Portanto também essa exceção, assim como modos manuais, backfill e novos artigos, está inexecutável até mudança autorizada do workflow. PRs e CI usam testes rápidos simulados, sem inferência pesada; os modos `preview`, `review`, `compare` e `publish` não produzem áudio enquanto o gate estiver ativo.
- Não disparar `publish` para artigos com Release existente sem autorização explícita de substituição. Uma validação simulada ou um release histórico não prova que uma mudança atual gerou áudio real; a prova exige um job de síntese executado com sucesso e revisão do artefato produzido.
- Cada job usa **uma instância Kokoro e quatro threads**, sem profiling ou amostragem de CPU/RSS. Não executar várias instâncias no mesmo runner.
- O código do player unificado (PR #53) está na `main`: clique, destaque e scroll por bloco dependem dos capítulos correspondentes; validar a experiência no navegador antes de declarar QA visual concluído.
- Mudanças na engine não devem alterar a semântica de frases, os cortes por vírgula, `sentence_index` nem os timestamps no player; são responsabilidade do planejamento e da montagem, não do sintetizador. Consulte o ADR 0004.
- Nenhuma alteração deve ser mesclada sem autorização humana explícita. Validação automatizada não substitui **escuta auditiva** nem confirma integridade de Releases.

## Execução

- Liste tasks, frameworks e temas publicados com `node scripts/compose-article-brief.mjs --list`.
- Gere o brief em stdout e use somente os módulos selecionados; não concatene a pasta `generation/` inteira nem persista o brief no repositório.
- Se houver um assunto explícito para a execução, use-o apenas se ainda não tiver sido coberto conforme `docs/EDITORIAL.md`.
- Na tarefa agendada de publicação, consuma apenas a última seleção válida da [fila editorial](docs/TOPIC_QUEUE.md) (atualmente o avanço automático em `select-next-topic.yml` também está pausado por gate literal `false`). Caso não haja uma seleção inédita, informe o impedimento sem escolher outra pauta. Na execução manual sem seleção, escolha um novo tema relevante dentro do escopo editorial.
- Trate o repositório como fonte de verdade para formato, build, validação e publicação.
- Antes de concluir, execute as verificações obrigatórias definidas em `docs/PUBLISHING.md`.
- Uma tarefa só está concluída quando as validações obrigatórias passaram e o estado da publicação foi verificado.


## Validação automatizada

A qualidade estrutural dos artigos é validada por `scripts/lint-articles.mjs` e pelos testes do projeto via `node scripts/validate-site.mjs` (Node `.node-version` 22; Python `.python-version` 3.11 para testes leves de TTS). Em PRs, o workflow `.github/workflows/validate.yml` só aprova `Content and application lint` se `validate` e `browser` passarem. Na `main`, a validação do Pages antecede o deploy. Não considere um artigo pronto enquanto a validação não passar. Regras subjetivas, como rigor factual, qualidade da metáfora e aparência de aquarela, continuam exigindo revisão editorial ou visual humana.

## Blast radius, limites da prova e reversão

- **Blast radius:** alterações em `scripts/lib/`, `app.js`, `article.js`, `cards.js`, `header.js`, `speech.js`, `audio.js`, `styles.css`, `sw.js` ou `generation/taxonomy/tags.json` afetam todo o site, catálogo e os 19 artigos publicados; alterações em `content/articles/<slug>.md` ou `articles/bulkhead/` ficam restritas ao slug, ao catálogo e às verificações de paridade/narração de `pages.yml`.
- **Limites da prova:** `node scripts/validate-site.mjs` cobre lint estrutural, sintaxe, testes unitários, registry, fila, testes leves de TTS e preview temporário (`--preview`), mas não executa a suíte Playwright do job `browser` (`test-ui-browser.py`, `test-markdown-preview-browser.py`, `test-html-site-browser.py`, `test-recommendations-browser.py`, `test-pilot-routes-browser.py`, `audit-publication-parity.py`), nem síntese real do Kokoro (bloqueada pelo gate `false`), nem revisão humana de rigor factual, aquarela e escuta.
- **Reversão:** reverta o commit ou PR na `main` e revalide com `node scripts/validate-site.mjs` para republicar `dist/` via `pages.yml`; o rerun de uma execução antiga reexecuta a revisão original, enquanto correções em novo commit preservam o histórico e permitem reconciliar Releases/fila em leitura caso algum artefato externo tenha sido alterado.
