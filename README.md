# Tech Topics

A responsive editorial journal built as a static site for GitHub Pages.

## Repository operations

Start with `node scripts/doctor.mjs --json` for environment diagnostics and commands. The [agent navigation map](docs/agents/README.md) routes maintenance, editorial queue and local TTS tasks to their documentation. CI uses `.node-version` and validates the site and articles once on Ubuntu, matching the GitHub Pages runner. Python is optional for local site tasks; lightweight TTS tests require it in CI, without downloading speech models.

After `npm ci`, run `node scripts/validate-site.mjs` for the validation suite and a temporary HTML preview. `node scripts/build-site.mjs` builds the production artifact in `dist/` from committed inputs and full Git history. Pages deploys that directory; repository tooling and documentation stay outside the public package.

## Installable app (PWA)

The manifest uses repository-relative URLs and standalone display. On Android Chrome, use **Install app** when offered, or the browser menu. On iPhone, use Safari → Share → **Add to Home Screen**. Installation depends on browser/platform support; this is not an App Store release.

The service worker caches the app shell, compiled article HTML and selected assets. Cached pages can be opened offline after installation; external resources and audio may still need a connection. The worker serves its versioned cache first, keeping an open tab on a consistent version. An installed update waits for existing tabs to close before activation. Offline availability depends on the browser retaining site storage; see [the recovery guide](docs/migrations/pwa-recovery.md).

Scheduled publication reads a selected topic from the [editorial queue](docs/TOPIC_QUEUE.md). Topic selection after deployment is frozen during the migration. When enabled under the existing policy, selection follows a successfully deployed genuinely new article; converting an existing article does not count as a new publication.

Articles are sorted by valid `publishedAt` dates, newest first, both during the build and in the browser. For articles published on the same day, the first-addition Git commit timestamp breaks ties (not the last edit). The workflow fetches full history for this purpose. Adding an article never replaces older articles.

## GitHub Pages setup

1. Create or open a GitHub repository and push this project to the `main` branch.
2. In **Settings → Pages**, set the source to **GitHub Actions**.
3. The included workflow deploys automatically on site-relevant pushes to `main` (docs/tooling-only changes are ignored) and can also be started manually from the **Actions** tab.

The site is a static multi-article archive. Each article is authored in `content/articles/<slug>.md` and has its own cover image under `assets/`. The Pages workflow runs `node scripts/validate-site.mjs`, which compiles Markdown sources into one HTML page per slug and a lightweight metadata catalog before publishing. The homepage loads the catalog and each card opens `<slug>/`; `article.html?slug=<slug>` remains compatible.

## Article contract

Every article Markdown file must provide `slug`, `language`, `title`, `category`, `date`, `publishedAt` (ISO `YYYY-MM-DD`), `read`, `image`, `alt`, `dek`, `excerpt` and canonical `tags` in its YAML frontmatter. The `image` path must point to a committed local cover generated for that article. Use a unique URL-safe slug and never overwrite an existing article when adding a new topic. Articles are ordered newest first during the build.

Every cover must be a visibly painted editorial watercolor on textured paper, following `docs/VISUAL_STYLE.md`. Use `assets/<slug>/<slug>-cover.jpg` for covers. Use Mermaid when a technical diagram helps explain a relationship; do not create or version SVGs for diagrams. Existing SVG favicon and icon assets remain allowed.

## Composable article briefs

Article generation is split into a task, one to three domain frameworks and a compact authoring contract. The allowlisted modules live under `generation/`; deterministic format and security rules remain in lint and tests.

List the available modules and the compact catalog of published topics. Inspect full articles only when a candidate topic may overlap, then compose only what the current article needs:

```bash
node scripts/compose-article-brief.mjs --list
node scripts/compose-article-brief.mjs \
  --topic "Circuit Breaker" \
  --task explain-concept \
  --framework distributed-systems \
  --framework backend \
  --depth advanced
```

The brief is written to stdout and should not be committed. The composer does not call an LLM or create an article: it selects and combines the requested task, frameworks and authoring contract for a separate writing step. There is no LLM provider, model selection, API call or automatic article-writing orchestration in this repository. Write the result to `content/articles/<slug>.md` using `generation/templates/article.md`; Markdown is the editorial source, and the site compiler turns it into the public HTML artifact. The composer rejects unknown modules, unsafe registry paths, oversized composition and exact topic duplicates. Once the opening paragraph is final, `node scripts/compose-cover-brief.mjs` emits the compact cover guidance from `docs/VISUAL_STYLE.md`.

The agent or human coordinating the work supplies the brief to a chosen model, checks the topic against the catalog, and reviews the resulting Markdown for accuracy, references, accessibility and pronunciation. Run `node scripts/validate-site.mjs`, inspect the HTML preview and obtain the editorial review required by [EDITORIAL.md](docs/EDITORIAL.md) and [PUBLISHING.md](docs/PUBLISHING.md) before publication. The model, research and human review are external steps; the composer and CI do not perform them automatically.

### Public article audio

Kokoro ONNX FP32 with voice `pf_dora` is the only backend that generates published MP3 files; the browser's Web Speech API is a separate device playback option. The current Actions workflow has a global literal `false` effect gate, so manual runs, backfills, new-article synthesis and the normally permitted refresh of changed existing narration cannot generate audio. Normal CI uses lightweight simulated TTS checks and does not load the model or prove a real synthesis. Resuming generation requires an explicitly authorized workflow change; a real-generation proof would then require a successful synthesis run and review of its actual audio artifact. See [Kokoro Actions](docs/KOKORO_ACTIONS.md) for the precise controls and constraints.

#### Isolated local TTS preview

For an authorized real Kokoro preview, run the following locally without calling Actions or changing a GitHub Release. The migration freeze remains in force until the workflow policy is changed. Start from a clean checkout of the committed revision you want to narrate. The TTS reader requires `dist/` to contain compiled HTML whose source SHA matches `HEAD`; the build below creates that local artifact but does not deploy it. Python 3.11, Node 22, `curl`, and FFmpeg with `libmp3lame` and `ffprobe` are required. The setup downloads about 354 MB of model and voice files and installs the Python packages; no GPU or API key is used. Inference runs locally on CPU with four ONNX threads.

```bash
npm ci
node scripts/build-site.mjs

TTS_PREVIEW_DIR=/tmp/tech-topics-tts-preview
mkdir -p "$TTS_PREVIEW_DIR"
python3.11 -m venv "$TTS_PREVIEW_DIR/venv"
"$TTS_PREVIEW_DIR/venv/bin/python" -m pip install \
  'kokoro-onnx==0.6.1' 'misaki-fork==0.9.6' \
  'phonemizer-fork==3.3.2' 'espeakng-loader==0.2.4' 'soundfile==0.13.1'

curl --fail --location --retry 3 --silent --show-error \
  'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/kokoro-v1.0.onnx' \
  --output "$TTS_PREVIEW_DIR/kokoro-v1.0.onnx"
curl --fail --location --retry 3 --silent --show-error \
  'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.1/voices-v1.0.bin' \
  --output "$TTS_PREVIEW_DIR/voices-v1.0.bin"
printf '%s  %s\n' \
  'beb0d1848dee9a49da392cc3df26958d46cfa35d321edf434f52949153f0df3a' "$TTS_PREVIEW_DIR/kokoro-v1.0.onnx" \
  'bca610b8308e8d99f32e6fe4197e7ec01679264efed0cac9140fe9c29f1fbf7d' "$TTS_PREVIEW_DIR/voices-v1.0.bin" \
  | sha256sum --check

mkdir -p "$TTS_PREVIEW_DIR/output"
env OMP_NUM_THREADS=4 OPENBLAS_NUM_THREADS=4 \
  "$TTS_PREVIEW_DIR/venv/bin/python" tools/tts/kokoro_release.py prepare \
  --slug four-golden-signals --max-chars 1200 \
  --output-dir "$TTS_PREVIEW_DIR/output"
env OMP_NUM_THREADS=4 OPENBLAS_NUM_THREADS=4 \
  "$TTS_PREVIEW_DIR/venv/bin/python" tools/tts/kokoro_release.py synthesize \
  --slug four-golden-signals --output-dir "$TTS_PREVIEW_DIR/output" \
  --model "$TTS_PREVIEW_DIR/kokoro-v1.0.onnx" \
  --voices "$TTS_PREVIEW_DIR/voices-v1.0.bin"
ffmpeg -hide_banner -loglevel error -y \
  -i "$TTS_PREVIEW_DIR/output/four-golden-signals.wav" \
  -af 'loudnorm=I=-19:TP=-1:LRA=11' -ar 24000 -ac 1 \
  -c:a libmp3lame -b:a 128k \
  "$TTS_PREVIEW_DIR/output/four-golden-signals.mp3"
ffprobe -v error -show_entries format=duration,bit_rate \
  -show_entries stream=codec_name,sample_rate,channels -of json \
  "$TTS_PREVIEW_DIR/output/four-golden-signals.mp3"
```

The WAV, MP3, sentence-level `chapters.json`, segment plan and metrics stay under `/tmp/tech-topics-tts-preview/output`; no command above creates or replaces a Release. `--max-chars 1200` keeps complete text segments, so the sample can exceed 1,200 characters slightly. The generated `.md` file is boilerplate that says the audio came from GitHub Actions; for a local preview, do not publish that note. One verified run on source SHA `4516825` produced 91.64 seconds of audio in 155.50 seconds of synthesis with 15 sentence chapters. The manual Actions path remains blocked by the workflow gate described above.

## Local preview

```bash
node scripts/validate-site.mjs
mkdir -p /tmp/tech-topics-preview
node scripts/build-markdown-preview.mjs --output-dir /tmp/tech-topics-preview/site
cd /tmp/tech-topics-preview/site
python3 -m http.server 4173
```

Then open `http://localhost:4173`.

## Local TTS (Kokoro Dora)

The optional local TTS setup uses the same Kokoro model, Dora voice, G2P packages,
four ONNX intra-op threads and narration preset as the GitHub workflow. It stores
the shared virtual environment, model cache and generated files under
`%LOCALAPPDATA%\TechTopics\KokoroDora`, outside the repository. No audio is
uploaded or published by this local command. An existing model cache in
`.local/kokoro/models/` is reused during installation.

On Windows, install 64-bit Python 3.11 first. For NVIDIA GPU inference, keep the
GPU driver current and compatible with CUDA 12.x; the setup script installs
ONNX Runtime GPU 1.26 with its CUDA 12.x and cuDNN 9 runtime packages. It does
not need a system CUDA toolkit.
ONNX Runtime documents the [CUDA provider requirements](https://onnxruntime.ai/docs/execution-providers/CUDA-ExecutionProvider.html)
and [Python GPU installation](https://onnxruntime.ai/docs/install/).

From the repository root, install the pinned workflow dependencies and download
the model and voice pack once:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\tools\tts\setup-local.ps1 -AddToPath
```

The script checks the ONNX CUDA provider, loads the model and Dora voice,
checks PT-BR and EN-US phonemization, runs a short in-memory inference, and
verifies the bundled FFmpeg. The first setup downloads large CUDA/cuDNN wheels;
reserve a few gigabytes of free space. It adds
`tools/tts` to the current Windows user's `PATH`; open a new terminal to use
`kokoro-dora` from any project. If you do not want the PATH entry, omit
`-AddToPath` and invoke `tools/tts/kokoro-dora.cmd` from this repository.
On a machine without a compatible NVIDIA runtime, use
`.\tools\tts\setup-local.ps1 -CpuOnly` instead.

The GPU setup keeps only `onnxruntime-gpu`, as required by the
[ONNX Runtime installation guide](https://onnxruntime.ai/docs/get-started/with-python).
`kokoro-onnx` currently declares the CPU distribution name `onnxruntime` in its
[package metadata](https://github.com/thewh1teagle/kokoro-onnx/blob/main/pyproject.toml),
so `pip check` may flag that declaration even though the GPU package supplies
the `onnxruntime` Python module. The setup avoids installing both runtime
variants; use `kokoro-dora doctor --device cuda --load-model` to verify actual
CUDA inference.

Check the installation and synthesize a Tech Topics article locally:

```powershell
kokoro-dora doctor --device cuda --load-model
kokoro-dora article --slug bulkhead --device auto
```

For a CPU-only installation, check it with
`kokoro-dora doctor --device cpu --load-model`.

For another project, put the narration in a UTF-8 text file. Blank lines start
new paragraphs; choose the language for the file:

```powershell
kokoro-dora text --input .\roteiro.txt --lang pt-BR --device auto
kokoro-dora text --input .\script.txt --lang en-US --name english-demo
```

The command writes WAV, MP3, sentence chapters and metrics to
`%LOCALAPPDATA%\TechTopics\KokoroDora\output\` by default. Use `--output-dir` to
choose another location, `--format wav` to skip MP3 encoding, or `--device cpu`
to force CPU. `auto` prefers CUDA when the provider is available and falls back
to CPU if the GPU runtime or model session cannot initialize. Unsupported ONNX
operations may still run on CPU; inference errors are reported. Each invocation
uses one model instance and four intra-op threads.

The local defaults match the public narration settings: FP32 `kokoro-v1.0.onnx`,
voice `pf_dora`, PT-BR/EN-US eSpeak G2P, preset `equilibrado` at speed 1.00,
300 target / 350 maximum tokenizer tokens, 500 phonetic-character guard,
explicit `trim=True` and `continuous=False`. Output is mono 24 kHz PCM WAV;
MP3 uses 128 kbps and `loudnorm=I=-19:TP=-1:LRA=11`. The article command reads
the existing Tech Topics markup and lexicon. The text command handles plain
text in one selected language. Both are local-only; publication and Releases
remain governed by the GitHub workflow and its existing safeguards.


A validação determinística dos artigos roda localmente, na GitHub Action de Pull Requests e no job de validação do Pages em `main`. Ela cobre o frontmatter Markdown, a estrutura da abertura, segurança do HTML compilado, assets, Mermaid quando presente, tabelas roláveis e regras básicas de responsividade.


`node scripts/validate-site.mjs` é o comando único usado localmente, na validação de Pull Requests e antes do deploy. Ele evita que os workflows mantenham listas diferentes de verificações.

## Article v2 pilot

[Issue #143](https://github.com/joaovpimenta/tech-topics/issues/143) introduces self-contained sources. Bulkhead is the pilot in `articles/bulkhead/article.md`, with `cover.jpg` beside it; the other 17 articles retain their current flat sources until maintainer approval. See [the pilot review](docs/specs/article-v2-pilot.md) and [ADR 0007](docs/adr/0007-self-contained-articles-and-clean-routes.md).

## Biblioteca de artigos

- [Chaos engineering: testar a resiliência sem criar um incidente](content/articles/chaos-engineering-experimentos-de-falha.md)
- [Raft: como um cluster concorda sobre um log](content/articles/consenso-raft.md)
- [CQRS: separar comandos e consultas sem esconder a consistência](content/articles/cqrs-projecoes-e-consistencia.md)
- [Four Golden Signals: da experiência do usuário ao diagnóstico](content/articles/four-golden-signals.md)
- [GitHub como sistema de gestão: Projects, Issues e governança como código](content/articles/github-governance-as-code.md)
- [Hashing consistente: como redistribuir chaves sem mover o mundo](content/articles/hashing-consistente.md)
- [Hedged Requests: trocar requisições extras por menor tail latency](content/articles/hedged-requests.md)
- [Leases e fencing tokens: quando o antigo dono ainda está vivo](content/articles/leases-e-fencing-tokens.md)
- [Load shedding: recusar cedo para continuar servindo](content/articles/load-shedding-controle-de-sobrecarga.md)
- [mTLS entre serviços: identidade além do canal cifrado](content/articles/mtls-entre-servicos-identidade-alem-do-canal-cifrado.md)
- [Quóruns de leitura e escrita: o que N, R e W realmente garantem](content/articles/quoruns-de-leitura-e-escrita.md)
- [Rastreamento distribuído: contexto, spans e amostragem](content/articles/rastreamento-distribuido-contexto-spans-e-amostragem.md)
- [Rate Limiting: Token Bucket, Leaky Bucket e limites sob rajadas](content/articles/rate-limiting-token-bucket-leaky-bucket.md)
- [Relógios lógicos: Lamport, vetores e causalidade sem relógio global](content/articles/relogios-logicos-lamport-vetores-e-causalidade-sem-relogio-global.md)
- [Retries sem tempestade: backoff, jitter e orçamentos de repetição](content/articles/retries-backoff-jitter.md)
- [Seis estilos de API: REST, GraphQL, gRPC, Webhooks, SSE e WebSockets](content/articles/seis-estilos-de-api-rest-graphql-grpc-webhooks-sse-websockets.md)
- [Transactional Outbox: do commit local à entrega confiável](content/articles/transactional-outbox.md)
- [Bulkhead: isolar recursos para conter falhas em cascata](articles/bulkhead/article.md)
