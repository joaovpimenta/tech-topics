---
slug: "backpressure-em-streams-e-filas"
language: "pt-BR"
title: "Backpressure: ajustar a produção à capacidade do consumidor"
category: "Sistemas distribuídos · Mensageria"
date: "6 de dezembro de 2026"
publishedAt: "2026-12-06"
read: "24 min de leitura"
image: "assets/backpressure-em-streams-e-filas/backpressure-em-streams-e-filas-cover.jpg"
alt: "Aquarela editorial de uma oficina de encadernação iluminada: à esquerda, um impressor em avental azul-acinzentado pausa segurando uma pilha de cadernos de papel; ao centro, uma bandeja estreita entre duas bancadas está quase cheia com três pilhas de cadernos; à direita, uma encadernadora em avental verde-oliva costura um livro de lombada em tom ferrugem e ergue a palma da mão para pedir pausa, com três elipses e uma seta da direita para a esquerda pretas tracejadas sobrepostas."
dek: "Como sinais de demanda, buffers limitados, controle por crédito e políticas de transbordamento impedem que produtores rápidos saturem consumidores lentos em streams e filas."
speechMarkup:
  title:
    - text: "Backpressure"
      lang: "en-US"
    - text: ": ajustar a produção à capacidade do consumidor"
      lang: "pt-BR"
  dek:
    - text: "Como sinais de demanda, "
      lang: "pt-BR"
    - text: "buffers"
      lang: "en-US"
    - text: " limitados, controle por crédito e políticas de transbordamento impedem que produtores rápidos saturem consumidores lentos em "
      lang: "pt-BR"
    - text: "streams"
      lang: "en-US"
    - text: " e filas."
      lang: "pt-BR"
excerpt: "Um guia técnico sobre backpressure em streams e filas: demanda explícita, buffers finitos, propagação entre estágios, políticas de perda e contraste com load shedding."
tags:
  - "mensageria"
  - "sistemas-distribuidos"
  - "resiliencia"
  - "desempenho"
level: "intermediario"
---

Na oficina de encadernação iluminada pela janela lateral, o impressor segura uma pilha recém-dobrada de cadernos de papel e pergunta ao colega da mesa vizinha se pode empurrá-la logo para a bandeja estreita de passagem entre as bancadas, já tomada quase até a borda por cadernos à espera. A encadernadora interrompe a costura de um volume, ergue a palma da mão aberta em direção ao impressor e responde que amontoar folhas no chão não acelera a agulha nem o fio de linho. O impressor insiste se parar a prensa por alguns instantes não desperdiça o ritmo da manhã, e ela explica com calma que esperar até dois livros costurados liberarem espaço na bandeja mantém todas as páginas intactas e a oficina em cadência constante. Em software, <span lang="en-US">backpressure</span> é exatamente esse sinal vindo de quem consome de volta para quem produz: em vez de empilhar dados sem limite até o colapso ou jogar trabalho fora apenas no desespero, <span lang="en-US">streams</span> e filas finitas propagam capacidade disponível para que o ritmo de entrada acompanhe o que o destino consegue realmente processar.

<div class="article-callout"><p><strong>Ideia central:</strong> filas e <span lang="en-US">buffers</span> existem para absorver variação temporária, não para fabricar vazão. Quando um produtor sustenta ritmo maior que o do consumidor, apenas duas saídas preservam a estabilidade do sistema: propagar <span lang="en-US">backpressure</span> para desacelerar a origem ou aplicar uma política explícita de descarte, amostragem ou rejeição antes que a memória e a latência saiam do controle.</p></div>

<nav aria-label="Neste artigo"><strong>Neste guia</strong><ul><li><a href="#bp-problema">Filas não criam capacidade</a></li><li><a href="#bp-intuitivo">O que backpressure resolve e onde para</a></li><li><a href="#bp-mecanismos">Bloqueio, pull, marcas d’água e créditos</a></li><li><a href="#bp-propagacao">Propagação, rede e modos de falha</a></li><li><a href="#bp-politicas">Buffers finitos e políticas de perda</a></li><li><a href="#bp-exemplos">Do exemplo em Node.js à produção</a></li><li><a href="#bp-contraste">Contraste com load shedding e rate limiting</a></li><li><a href="#bp-fontes">Fontes</a></li></ul></nav>

<a name="bp-problema"></a>

## 1. Filas absorvem variação; elas não criam capacidade

Todo encadeamento de processamento tem pelo menos um estágio que produz itens à taxa média <span data-tts-say="lambda">λ</span> e outro que os consome à taxa sustentável <span data-tts-say="mi">μ</span>. Quando ocorre uma rajada curta, um <span lang="en-US">buffer</span> intermediário guarda o excedente momentâneo para que o consumidor o drene nos segundos seguintes, desde que a taxa média de chegada permaneça abaixo da taxa de serviço.

O problema começa quando <code data-tts-say="lambda maior que mi">λ &gt; μ</code> de forma sustentada, ou quando uma queda parcial de dependência derruba <span data-tts-say="mi">μ</span> abaixo de <span data-tts-say="lambda">λ</span> por minutos seguidos. Se o canal intermediário crescer sem teto, a fila deixa de amortecer variação e passa a esconder a sobrecarga enquanto acumula três efeitos compostos:

- **Crescimento linear de memória:** cada item retido ocupa <span lang="en-US">payload</span>, cabeçalhos, ponteiros e estruturas de controle. Em processos com coleta de lixo, a promoção desses objetos para gerações antigas aumenta pausas de parada e pode culminar em encerramento por falta de memória (OOM).
- **Explosão da latência de fila:** pela aproximação de espera em regime contínuo, se há <span data-tts-say="quê">Q</span> itens na frente e a vazão efetiva é <span data-tts-say="mi">μ</span>, um novo item espera cerca de <code data-tts-say="W quê aproximadamente Q dividido por mi">Wq ≈ Q / μ</code>. Pela Lei de Little (<code data-tts-say="L igual a lambda vezes W">L = λ × W</code>), aumentar o estoque interno sem aumentar <span data-tts-say="mi">μ</span> prolonga o tempo de residência no sistema.
- **Trabalho já expirado:** quando o tempo de fila ultrapassa o <span lang="en-US">deadline</span> do cliente, o consumidor passa a gastar CPU e conexões processando mensagens cujo resultado não interessa mais a quem pediu — enquanto novas repetições alimentam ainda mais a entrada.

Um cálculo ilustrativo torna a escala concreta. Suponha um coletor que recebe 10.000 eventos por segundo de 2 KiB (20.000 KiB por segundo, perto de 19,5 MiB por segundo), enquanto o consumidor acoplado ao banco sustenta 7.500 eventos por segundo (15.000 KiB por segundo). O excedente líquido é de 2.500 eventos por segundo (5.000 KiB por segundo). Em apenas três minutos (180 s), a fila acumula 450.000 eventos pendentes, somando 900.000 KiB (cerca de 879 MiB) apenas de carga útil bruta, antes de contar metadados de fila ou alocação do <span lang="en-US">runtime</span>. Pior ainda: o evento recém-chegado encontra uma espera estimada de 450.000 dividido por 7.500, isto é, 60 s apenas de fila antes de iniciar seu processamento.

Como resumiu Fred Hebert no ensaio [<em lang="en-US">Queues Don't Fix Overload</em>](https://ferd.ca/queues-don-t-fix-overload.html), aumentar uma fila diante de uma torneira que despeja mais água do que o ralo escoa apenas adia o transbordamento e amplia o estrago quando ele ocorre. O capítulo [<em lang="en-US">Handling Overload</em>, do livro de SRE do Google](https://sre.google/sre-book/handling-overload/), reforça a mesma lição operacional: manter trabalho em filas longas degrada latência e consome recursos mesmo depois de o prazo útil expirar.

<a name="bp-intuitivo"></a>

## 2. O que backpressure resolve e onde ele termina

<span lang="en-US">Backpressure</span> (contrapressão) é um laço de realimentação negativa pelo qual um consumidor lento comunica sua capacidade disponível ao estágio anterior, fazendo a produção desacelerar até convergir para a vazão sustentável do gargalo. Em vez de aceitar tudo em um <span lang="en-US">buffer</span> elástico, o sistema estabelece um teto explícito de estoque em trânsito e exige sinal de espaço livre antes de liberar novos dados.

Entender os limites do conceito evita expectativas irreais na arquitetura:

- **Não aumenta a vazão do gargalo:** se o banco grava no máximo 7.500 registros por segundo, aplicar <span lang="en-US">backpressure</span> não transforma o sistema em 10.000 por segundo. Ele apenas impede que os 2.500 excedentes destruam memória e latência.
- **Não controla fontes externas inelásticas:** um sensor físico, um fluxo de mercado financeiro em tempo real ou milhões de navegadores na internet pública não diminuem sua geração de eventos porque um servidor local fechou o socket. Chamamos essas origens de produtores quentes (<span lang="en-US">hot producers</span>) ou não cooperativos. Quando a pressão atinge uma fronteira que não pode esperar nem desacelerar, ela precisa converter-se em descarte controlado, coalescência ou rejeição explícita na borda.
- **Não cria durabilidade nem semântica exatamente uma vez:** controlar o ritmo em memória não impede perda de dados se o processo cair, nem elimina duplicatas quando conexões são reabertas após falhas de rede.

<a name="bp-mecanismos"></a>

## 3. Quatro mecanismos de controle: bloqueio, pull, marcas d’água e créditos

Embora apareça em camadas tão distintas quanto um socket do kernel e um <span lang="en-US">pipeline</span> distribuído de processamento de eventos, todo mecanismo real de <span lang="en-US">backpressure</span> administra algum subconjunto do mesmo estado em cada fronteira: ocupação atual da fila local, limite ou marca d’água, saldo de créditos concedidos e itens em voo ainda não confirmados. As implementações clássicas dividem-se em quatro famílias.

### 3.1 Bloqueio em fila ou canal limitado

É a forma mais direta dentro de um mesmo processo: uma fila limitada (<span lang="en-US">bounded blocking queue</span>) ou canal com capacidade fixa C suspende a <span lang="en-US">thread</span> ou <span lang="en-US">coroutine</span> produtora quando o estoque atinge C, acordando-a somente quando o consumidor retira um item. A semântica é simples e garante teto estrito de memória.

O custo é acoplar o recurso de execução do produtor à velocidade do consumidor. Em arquiteturas reativas de poucos <span lang="en-US">event loops</span>, bloquear a <span lang="en-US">thread</span> trava outros fluxos independentes; além disso, grafos com ciclos de dependência podem entrar em <span lang="en-US">deadlock</span> se A bloqueia esperando espaço em B enquanto B bloqueia esperando resposta de A.

### 3.2 Pull explícito pelo consumidor

Em sistemas baseados em log particionado, como descreve a [documentação oficial do Apache Kafka](https://kafka.apache.org/documentation/), o <span lang="en-US">broker</span> não empurra registros de forma arbitrária para os clientes. Cada consumidor invoca <code lang="en-US" data-tts-say="poll">poll()</code> no seu próprio ritmo para buscar o próximo lote de mensagens mantido em disco pelo <span lang="en-US">broker</span>.

Nesse modelo, se um consumidor fica mais lento por causa de uma consulta pesada ao banco, ele simplesmente demora mais entre chamadas sucessivas a <code lang="en-US" data-tts-say="poll">poll()</code>. O desequilíbrio não estoura o <span lang="en-US">heap</span> do consumidor nem bloqueia o produtor; ele se torna visível como <span lang="en-US">consumer lag</span>, a diferença entre o último <span lang="en-US">offset</span> gravado na partição e o <span lang="en-US">offset</span> processado. O cuidado operacional está nos temporizadores de grupo: se um lote retornado por <code lang="en-US" data-tts-say="max poll records">max.poll.records</code> demorar mais que <code lang="en-US" data-tts-say="max poll interval m s">max.poll.interval.ms</code> para concluir antes da chamada seguinte, o coordenador assume que o consumidor travou e dispara um rebalanceamento, reentregando o lote e potencialmente amplificando a carga.

### 3.3 Marcas d’água e sinal de drenagem

Em <span lang="en-US">runtimes</span> assíncronos de I/O não bloqueante, pausar uma chamada não significa bloquear a <span lang="en-US">thread</span>, mas suspender a entrega de novos pedaços. O [guia de backpressure em streams do Node.js](https://nodejs.org/en/learn/modules/backpressuring-in-streams) e a [documentação da API de Stream](https://nodejs.org/api/stream.html) baseiam-se no parâmetro <code lang="en-US" data-tts-say="high water mark">highWaterMark</code>: um limiar consultivo que marca quantos bytes ou objetos o <span lang="en-US">buffer</span> interno tolera acumular antes de sinalizar pressão. No Node.js 22, os valores padrão são de 65.536 bytes (64 KiB) para fluxos binários e 16 objetos em <code lang="en-US" data-tts-say="object mode">objectMode</code>.

Quando o código chama <code lang="en-US" data-tts-say="write">writable.write(chunk)</code>, o método retorna um booleano: <code lang="en-US" data-tts-say="true">true</code> indica que o estoque interno segue abaixo do limiar; <code lang="en-US" data-tts-say="false">false</code> avisa que o limite foi atingido ou ultrapassado e que o produtor deve parar de enviar até receber o evento <code lang="en-US" data-tts-say="drain">drain</code>. O detalhe crítico é que <code lang="en-US" data-tts-say="high water mark">highWaterMark</code> não impõe um teto físico rígido: se o produtor ignorar o retorno <code lang="en-US" data-tts-say="false">false</code> e continuar chamando <code lang="en-US" data-tts-say="write">write()</code>, o Node.js continuará alocando memória até falhar. Por isso a própria documentação recomenda compor estágios com <code lang="en-US" data-tts-say="pipeline">pipeline()</code>, que escuta sinais de pausa e retomada automaticamente.

A mesma lógica aparece formalizada na [especificação <span lang="en-US">Streams</span> da <span lang="en-US" data-tts-say="what W G">WHATWG</span>](https://streams.spec.whatwg.org/), adotada por navegadores e plataformas modernas de borda. Cada controlador expõe a propriedade calculada <code lang="en-US" data-tts-say="desired size">desiredSize</code>, definida como <code lang="en-US" data-tts-say="high water mark menos total queue size">highWaterMark − totalQueueSize</code>. Valores positivos significam espaço disponível e autorizam a fonte a produzir no método <code lang="en-US" data-tts-say="pull">pull(controller)</code>; valores iguais a zero ou negativos sinalizam fila cheia e fazem quem escreve aguardar a promessa <code lang="en-US" data-tts-say="writer ready">writer.ready</code>. Ao encadear fluxos com <code lang="en-US" data-tts-say="pipe to">pipeTo()</code> ou <code lang="en-US" data-tts-say="pipe through">pipeThrough()</code>, o sinal de capacidade propaga-se automaticamente do destino final até a origem.

### 3.4 Demanda explícita, créditos e janelas deslizantes

Quando produtor e consumidor se comunicam através de fronteiras assíncronas ou de rede, o modelo híbrido mais expressivo é o **empurrar limitado por créditos** (<span lang="en-US">push</span> sob demanda). Em vez de esperar o <span lang="en-US">buffer</span> encher para avisar que está cheio, o consumidor emite antecipadamente uma permissão explícita para receber até n unidades.

Esse padrão reaparece em pelo menos quatro especificações fundamentais:

- **Reactive Streams e Java <code lang="en-US" data-tts-say="flow">Flow</code>:** a [especificação Reactive Streams na JVM](https://github.com/reactive-streams/reactive-streams-jvm), incorporada ao JDK a partir do Java 9 em [<code lang="en-US" data-tts-say="java util concurrent flow">java.util.concurrent.Flow</code>](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Flow.html), exige pelas regras do protocolo que o <span lang="en-US">Subscriber</span> declare demanda via <code lang="en-US" data-tts-say="request n">Subscription.request(n)</code> antes que o <span lang="en-US">Publisher</span> possa emitir qualquer item por <code lang="en-US" data-tts-say="on next">onNext</code>. Enquanto houver saldo positivo de demanda, os dados fluem sem ida e volta por item; quando o saldo chega a zero, a emissão cessa sem desperdiçar memória.
- **TCP (<a href="https://www.rfc-editor.org/rfc/rfc9293">RFC 9293</a>):** o receptor anuncia continuamente na janela de recepção (<code lang="en-US" data-tts-say="r w n d">rwnd</code>) quanto espaço livre resta no <span lang="en-US">buffer</span> do socket. O transmissor respeita o menor valor entre a janela do receptor e a janela de congestionamento (<code lang="en-US" data-tts-say="mínimo entre r w n d e c w n d">min(rwnd, cwnd)</code>). Se a aplicação receptora parar de ler do socket, <code lang="en-US" data-tts-say="r w n d">rwnd</code> cai até zero, pausando o remetente enquanto sondas periódicas (<span lang="en-US">zero-window probes</span>) consultam quando o espaço reabre.
- **HTTP/2 (<a href="https://www.rfc-editor.org/rfc/rfc9113">RFC 9113</a>) e <span lang="en-US" data-tts-mode="word">QUIC</span> (<a href="https://www.rfc-editor.org/rfc/rfc9000">RFC 9000</a>):** como HTTP/2 multiplexa dezenas de fluxos independentes na mesma conexão TCP, depender apenas de <code lang="en-US" data-tts-say="r w n d">rwnd</code> travaria todos os fluxos quando apenas um ficasse lento. Por isso o HTTP/2 define controle por créditos separado por fluxo e por conexão (iniciando em 65.535 bytes por padrão), renovado por quadros <code lang="en-US" data-tts-say="window update">WINDOW_UPDATE</code>. O <span lang="en-US" data-tts-mode="word">QUIC</span> estende esse controle por fluxo e por conexão sobre UDP sem acoplar entregas independentes à ordenação única do TCP.
- **Motores de <span lang="en-US">streaming</span> distribuído (Apache Flink):** conforme documentado em [<span lang="en-US">Monitoring Back Pressure</span> do Apache Flink](https://nightlies.apache.org/flink/flink-docs-stable/docs/ops/monitoring/back_pressure/), cada canal de entrada mantém <span lang="en-US">buffers</span> exclusivos somados a um conjunto flutuante compartilhado. Cada unidade de crédito equivale a um <span lang="en-US">buffer</span> disponível no receptor; um operador a montante só envia um bloco de rede se houver crédito maior que zero, propagando a estagnação de operador em operador até a fonte e expondo métricas como <code lang="en-US" data-tts-say="back pressured time m s per second">backPressuredTimeMsPerSecond</code> e <code lang="en-US" data-tts-say="idle time m s per second">idleTimeMsPerSecond</code>.

<!-- tech-topics:mermaid {"label":"Diagrama de sequência ilustrativo mostrando créditos fluindo do consumidor lento ao produtor via request(n) e o fluxo de itens parando quando o crédito se esgota."} -->

```mermaid
sequenceDiagram
  participant P as Produtor
  participant O as "Operador intermediário"
  participant C as "Consumidor lento"
  C->>O: "request(2)"
  O->>P: "request(2)"
  P->>O: item 1
  O->>C: item 1
  P->>O: item 2
  O->>C: item 2
  Note over P,C: "Crédito esgotado (saldo = 0); emissão pausada sem crescer fila"
  C->>O: "Processa item 1 e pede request(1)"
  O->>P: "request(1)"
  P->>O: item 3
  O->>C: item 3
```

<figcaption>Fluxo ilustrativo de controle por créditos: a permissão de envio parte do consumidor até o produtor em sentido contrário ao dos dados, evitando acúmulo arbitrário quando o consumo desacelera.</figcaption>

<details class="mermaid-fallback"><summary>Ver o código Mermaid</summary><pre class="code-block">sequenceDiagram
  participant P as Produtor
  participant O as "Operador intermediário"
  participant C as "Consumidor lento"
  C-&gt;&gt;O: "request(2)"
  O-&gt;&gt;P: "request(2)"
  P-&gt;&gt;O: item 1
  O-&gt;&gt;C: item 1
  P-&gt;&gt;O: item 2
  O-&gt;&gt;C: item 2
  Note over P,C: "Crédito esgotado (saldo = 0); emissão pausada sem crescer fila"
  C-&gt;&gt;O: "Processa item 1 e pede request(1)"
  O-&gt;&gt;P: "request(1)"
  P-&gt;&gt;O: item 3
  O-&gt;&gt;C: item 3</pre></details>

<div class="article-table-scroll" tabindex="0" role="region" aria-label="Comparação entre os quatro mecanismos de backpressure"><table><thead><tr><th scope="col">Mecanismo</th><th scope="col">Quem dita o ritmo</th><th scope="col">Estado mantido</th><th scope="col">Custo típico</th><th scope="col">Risco operacional</th></tr></thead><tbody><tr><td>Fila limitada bloqueante</td><td>Consumidor, ao liberar vaga</td><td>Capacidade fixa C e fila</td><td>Acoplamento de <span lang="en-US">threads</span></td><td><span lang="en-US">Starvation</span> ou <span lang="en-US">deadlock</span> em ciclos</td></tr><tr><td>Pull explícito (Kafka)</td><td>Consumidor, em cada <code lang="en-US" data-tts-say="poll">poll()</code></td><td><span lang="en-US">Offset</span> e retenção no <span lang="en-US">broker</span></td><td>Latência de lote e disco</td><td>Rebalanceamento se exceder <code lang="en-US" data-tts-say="max poll interval m s">max.poll.interval.ms</code></td></tr><tr><td>Marca d’água (Node / <span lang="en-US" data-tts-say="what W G">WHATWG</span>)</td><td>Destino, via booleano ou <code lang="en-US" data-tts-say="desired size">desiredSize</code></td><td><code lang="en-US" data-tts-say="high water mark">highWaterMark</code> e fila local</td><td>Alocação até o limiar</td><td>Ignorar retorno <code lang="en-US" data-tts-say="false">false</code> rompe o limite</td></tr><tr><td>Créditos / janela deslizante</td><td>Consumidor, concedendo unidades antecipadas</td><td>Saldo de créditos ou bytes em voo</td><td>Mensagens de controle extras</td><td>Janela curta estrangula RTT alto</td></tr></tbody></table></div>

<a name="bp-propagacao"></a>

## 4. Propagação entre estágios, rede e modos de falha distribuídos

Em uma única função, o sinal de capacidade fica na memória do processo. Em um sistema distribuído, a pressão precisa atravessar fronteiras onde o estado vive em locais distintos: <span lang="en-US">buffers</span> de envio e recepção do sistema operacional, filas de entrada em memória, logs duráveis em <span lang="en-US">brokers</span> e conexões de banco em <span lang="en-US">pools</span> limitados. Quatro fenômenos costumam surpreender quem implementa <span lang="en-US">backpressure</span> ponta a ponta pela primeira vez.

### 4.1 Bloqueio de cabeça de linha (Head-of-Line Blocking)

Quando vários clientes ou partições compartilham o mesmo recurso sem isolamento, a lentidão de um único consumidor pode frear todos os demais. Isso acontece no TCP ao fechar a janela de uma conexão multiplexada, mas também em nível de aplicação: um consumidor que recebe eventos de dez locatários na mesma fila interna trava nove locatários saudáveis quando o décimo dispara lotes pesados.

A separação em janelas independentes por fluxo no HTTP/2 e no <span lang="en-US" data-tts-mode="word">QUIC</span> resolve o bloqueio no nível de quadro de aplicação, enquanto o padrão [<span lang="en-US">Bulkhead</span>](article.html?slug=bulkhead) isola recursos, filas e <span lang="en-US">pools</span> entre classes de trabalho para impedir que um consumidor lento propague pressão para fluxos não relacionados.

### 4.2 Produto largura de banda por atraso (BDP) e bufferbloat

Em controle por janela ou créditos pela rede, o tamanho do crédito concedido de cada vez precisa acompanhar o produto entre a largura de banda do enlace e o tempo de ida e volta (RTT): <code data-tts-say="bê dê pê igual a largura de banda vezes érre tê tê">BDP = largura de banda × RTT</code>. Uma janela menor que o BDP deixa o transmissor ocioso esperando novos créditos, desperdiçando capacidade mesmo sem haver sobrecarga no consumidor.

Veja um exemplo numérico ilustrativo. Em um enlace de 100 Mbit/s (12,5 <span data-tts-say="megabytes">MB</span> por segundo) entre duas regiões separadas por RTT de 40 ms (0,04 s), o BDP vale 500 <span data-tts-say="kilobytes">KB</span> (cerca de 488 KiB). Se o protocolo mantiver uma janela fixa de apenas 64 KiB (65.536 bytes), um único fluxo enviará no máximo 65.536 dividido por 0,04, cerca de 1,64 <span data-tts-say="megabytes">MB</span> por segundo (13,1 Mbit/s), aproveitando perto de 13% do enlace disponível. Por outro lado, superdimensionar <span lang="en-US">buffers</span> em dezenas de megabytes provoca <span lang="en-US">bufferbloat</span>: quando a saturação real aparece, leva segundos para drenar e oculta o gargalo dos alertas de latência.

### 4.3 Interação com timeouts, retries e cancelamento

Propagar lentidão para trás consome o orçamento de tempo do estágio anterior. Se um produtor HTTP síncrono fica pausado esperando crédito de escrita enquanto a chamada já tem <span lang="en-US">deadline</span> de 500 ms, o cliente desiste, fecha a conexão e, sem coordenação, dispara uma nova tentativa que encontra o mesmo funil. O artigo sobre [<span lang="en-US">retries</span>, <span lang="en-US">backoff</span> e <span lang="en-US">jitter</span>](article.html?slug=retries-backoff-jitter) detalha por que repetir chamadas diante de saturação multiplica a carga oferecida.

Por isso canais reativos e <span lang="en-US">streams</span> propagam não só demanda para cima (<code lang="en-US" data-tts-say="request n">request(n)</code>), mas também **cancelamento** (<code lang="en-US" data-tts-say="cancel">cancel()</code>): quando o receptor ou o cliente desiste por <span lang="en-US">timeout</span>, o estágio anterior deve interromper leitura, consulta ou produção restante para não gerar dados órfãos.

### 4.4 Reinícios, falhas de nó e entrega duplicada

Backpressure regula ritmo, não garante processamento único. Se um trabalhador puxou um lote de 200 mensagens, gravou 120 efeitos no banco e caiu antes de confirmar o progresso ao <span lang="en-US">broker</span>, a nova instância ou partição rebalanceada receberá as 200 mensagens novamente. Por isso o consumidor precisa combinar controle de fluxo com idempotência ou registro transacional no destino.

<!-- tech-topics:mermaid {"label":"Fluxo ilustrativo de propagação de pressão do gargalo até a borda, dividindo entre produtor cooperativo que desacelera e fonte externa que aciona política de perda ou rejeição."} -->

```mermaid
flowchart LR
  subgraph Origem["Fronteira de entrada"]
    H["Fonte externa não controlável"]
    C["Produtor cooperativo"]
  end
  subgraph Pipeline["Estágios internos limitados"]
    B["Fila limitada / Broker"]
    W["Worker com créditos"]
    D["Banco saturado (gargalo)"]
  end
  H -->|"Taxa λ acima de μ"| P{"Fila atingiu teto?"}
  P -->|"Sim"| L["Política de perda ou rejeição 429/503"]
  P -->|"Não"| B
  C -->|"Emite sob demanda"| B
  B --> W
  W --> D
  D -.->|"Menos créditos / atraso no poll"| W
  W -.->|"Pausa ou menor janela"| B
  B -.->|"Retém request(n) / drain"| C
```

<figcaption>Diagrama conceitual ilustrativo: setas tracejadas mostram a redução de créditos voltando estágio por estágio; produtores cooperativos reduzem a emissão, enquanto fontes externas exigem uma política de borda.</figcaption>

<details class="mermaid-fallback"><summary>Ver o código Mermaid</summary><pre class="code-block">flowchart LR
  subgraph Origem["Fronteira de entrada"]
    H["Fonte externa não controlável"]
    C["Produtor cooperativo"]
  end
  subgraph Pipeline["Estágios internos limitados"]
    B["Fila limitada / Broker"]
    W["Worker com créditos"]
    D["Banco saturado (gargalo)"]
  end
  H --&gt;|"Taxa λ acima de μ"| P{"Fila atingiu teto?"}
  P --&gt;|"Sim"| L["Política de perda ou rejeição 429/503"]
  P --&gt;|"Não"| B
  C --&gt;|"Emite sob demanda"| B
  B --&gt; W
  W --&gt; D
  D -.-&gt;|"Menos créditos / atraso no poll"| W
  W -.-&gt;|"Pausa ou menor janela"| B
  B -.-&gt;|"Retém request(n) / drain"| C</pre></details>

<a name="bp-politicas"></a>

## 5. Buffers finitos e políticas de perda quando a fonte não pode desacelerar

Todo sistema real acaba encostando em algum produtor que não aceita pausar: cliques de usuários, <span lang="en-US">webhooks</span> externos, sensores industriais, métricas de telemetria ou pacotes de rede. Nessas fronteiras, um <span lang="en-US">buffer</span> limitado precisa declarar com clareza qual garantia o domínio prefere sacrificar quando a capacidade enche — frescor do dado, completude histórica ou latência síncrona.

<div class="article-table-scroll" tabindex="0" role="region" aria-label="Políticas de transbordamento em buffers limitados"><table><thead><tr><th scope="col">Política</th><th scope="col">O que acontece ao lotar</th><th scope="col">O que preserva</th><th scope="col">O que sacrifica</th><th scope="col">Uso adequado</th></tr></thead><tbody><tr><td><code lang="en-US" data-tts-say="block">block</code> (suspender)</td><td>Pausa o emissor até abrir espaço</td><td>Todos os itens já aceitos</td><td>Latência do emissor e risco de esgotar conexões</td><td>Leitura de arquivo, lote interno, produtor elástico</td></tr><tr><td><code lang="en-US" data-tts-say="drop newest">drop-newest</code></td><td>Descarta o item que acabou de chegar</td><td>Itens antigos na fila e latência limitada</td><td>Eventos recentes durante o pico</td><td>Alertas e filas FIFO onde ordem inicial importa</td></tr><tr><td><code lang="en-US" data-tts-say="drop oldest">drop-oldest</code> (<span lang="en-US">ring buffer</span>)</td><td>Sobrescreve o item mais antigo da fila</td><td>Estado mais recente e memória fixa</td><td>Histórico envelhecido no pico</td><td>Telemetria em tempo real, posição, preços</td></tr><tr><td><span lang="en-US">Conflation</span> / <span lang="en-US">sampling</span></td><td>Agrupa ou mantém apenas último estado por chave</td><td>Frescor por entidade e limite de memória</td><td>Transições intermediárias dentro da janela</td><td>Atualizações de presença, placares, estoque</td></tr><tr><td><span lang="en-US">Spill</span> em disco / log durável</td><td>Descarrega excesso para armazenamento com retenção fixa</td><td>Durabilidade durante rajadas mais longas</td><td>Latência de I/O, custo de disco e atraso de entrega</td><td>Eventos de negócio e auditoria com recuperação</td></tr><tr><td>Rejeição na borda (429 / 503)</td><td>Devolve erro imediato antes de enfileirar</td><td>Saúde do serviço e orçamento do cliente</td><td>Admissão do excesso atual</td><td>APIs públicas e chamadas com <span lang="en-US">deadline</span> curto</td></tr></tbody></table></div>

Observe que mesmo políticas de <span lang="en-US">spill</span> em disco continuam finitas: todo log durável possui teto de armazenamento e janela de retenção (configurada em bytes ou em tempo). Se a indisponibilidade do consumidor ultrapassar a capacidade do disco ou da retenção, o sistema volta a precisar de bloqueio de publicação ou rejeição na entrada.

<a name="bp-exemplos"></a>

## 6. Do exemplo mínimo em Node.js ao pipeline de produção

Para ver a diferença prática entre ignorar e respeitar sinais de pressão, compare dois laços mínimos em Node.js escrevendo um milhão de linhas em um destino lento. No primeiro exemplo, o produtor ignora o valor booleano retornado por <code lang="en-US" data-tts-say="write">write()</code>; a fila interna cresce continuamente na memória porque o laço síncrono produz muito mais rápido do que o disco ou socket consegue escoar. No segundo exemplo, aguardando explicitamente o evento <code lang="en-US" data-tts-say="drain">drain</code> quando <code lang="en-US" data-tts-say="write">write()</code> devolve <code lang="en-US" data-tts-say="false">false</code>, o produtor suspende a geração de novas linhas até que o <span lang="en-US">buffer</span> abaixo de <code lang="en-US" data-tts-say="high water mark">highWaterMark</code> esvazie.

<pre class="code-block"><code>// Incorreto: ignora o retorno booleano de write() e acumula tudo em RAM&#10;for (let i = 0; i &lt; 1_000_000; i++) {&#10;  destino.write(`evento-${i}\n`);&#10;}&#10;&#10;// Correto: respeita backpressure aguardando o evento drain&#10;import { once } from "node:events";&#10;&#10;async function escreverComControle(destino, total) {&#10;  for (let i = 0; i &lt; total; i++) {&#10;    const podeContinuar = destino.write(`evento-${i}\n`);&#10;    if (!podeContinuar) {&#10;      await once(destino, "drain");&#10;    }&#10;  }&#10;  destino.end();&#10;}</code></pre>

Em <span lang="en-US">pipelines</span> compostos por múltiplos estágios (<span lang="en-US">Readable</span>, <span lang="en-US">Transform</span> e <span lang="en-US">Writable</span>), preferir <code lang="en-US" data-tts-say="pipeline">pipeline(origem, transformacao, destino)</code> do módulo <code lang="en-US" data-tts-say="stream promises">node:stream/promises</code> substitui esse laço manual com segurança adicional: além de propagar pausa e retomada em toda a cadeia, <code lang="en-US" data-tts-say="pipeline">pipeline()</code> fecha descritores e destrói fluxos intermediários quando qualquer ponta falha ou é cancelada, evitando vazamentos de memória e sockets pendurados.

### Um pipeline próximo de produção: ingestão de eventos sob pico

Considere agora um fluxo completo de ingestão em ambiente distribuído, composto por quatro camadas em série:

1. **Borda HTTP (produtores externos):** clientes enviam telemetria e comandos com prazo de resposta de 300 ms.
2. **Tópico particionado em log durável:** retém eventos em disco com cota máxima por partição.
3. **Grupo de <span lang="en-US">workers</span> consumidores:** lê lotes via <code lang="en-US" data-tts-say="poll">poll()</code> e distribui para uma fila interna limitada de 64 itens por instância.
4. **Banco de dados:** possui um <span lang="en-US">pool</span> fixo de 20 conexões por <span lang="en-US">worker</span>, sustentando 2.500 gravações por segundo no total.

Suponha uma rajada ilustrativa que eleva a entrada de 2.000 eventos por segundo para 6.000 eventos por segundo durante 10 minutos, enquanto uma lentidão de índice reduz o banco para 1.800 por segundo. Sem <span lang="en-US">backpressure</span> coordenado, os <span lang="en-US">workers</span> continuariam puxando lotes grandes, empilhando dezenas de milhares de objetos na fila interna até travar por GC ou estourar <code lang="en-US" data-tts-say="max poll interval m s">max.poll.interval.ms</code> e causar rebalanceamentos repetidos em cascata.

Com propagação correta por fronteira, cada camada traduz o atraso de maneira previsível:

- O <span lang="en-US">pool</span> de 20 conexões do banco satura e impede a retirada de novos itens da fila interna de 64 posições.
- Com a fila interna cheia, o <span lang="en-US">worker</span> suspende a próxima chamada a <code lang="en-US" data-tts-say="poll">poll()</code> (ou reduz <code lang="en-US" data-tts-say="max poll records">max.poll.records</code> de modo que o lote caiba bem abaixo de <code lang="en-US" data-tts-say="max poll interval m s">max.poll.interval.ms</code>), mantendo o <span lang="en-US">heap</span> estável.
- O excedente permanece armazenado em disco no tópico particionado, aparecendo nos painéis como aumento de <span lang="en-US">consumer lag</span> sem derrubar os <span lang="en-US">workers</span>.
- Se o disco do tópico se aproxima da cota ou os produtores enviam chamadas síncronas sem tolerância à espera, a borda HTTP interrompe a admissão de eventos não críticos com resposta 503 ou 429 acompanhada do cabeçalho <code lang="en-US" data-tts-say="Retry After">Retry-After</code> com <span lang="en-US">jitter</span>, protegendo o núcleo.

Para operar esse fluxo sem pontos cegos, combine métricas locais de saturação com os [<span lang="en-US">Four Golden Signals</span>](article.html?slug=four-golden-signals): acompanhe tempo em estado de <span lang="en-US">backpressure</span> por estágio (ou razão entre espera e processamento), ocupação percentual das filas limitadas, <span lang="en-US">consumer lag</span> em segundos além de contagem de mensagens, pausas de memória e taxa de descarte ou rejeição na fronteira de entrada.

<a name="bp-contraste"></a>

## 7. Backpressure, load shedding, rate limiting e padrões vizinhos

Na prática, engenheiros frequentemente confundem <span lang="en-US">backpressure</span> com mecanismos vizinhos de proteção contra carga. Embora trabalhem juntos, cada um atua em uma fronteira e responde a uma pergunta distinta.

<div class="article-table-scroll" tabindex="0" role="region" aria-label="Contraste entre backpressure e padrões vizinhos de controle de carga"><table><thead><tr><th scope="col">Padrão</th><th scope="col">Quem inicia a contenção</th><th scope="col">O que acontece com o excesso</th><th scope="col">Fronteira típica</th><th scope="col">Risco se usado sozinho</th></tr></thead><tbody><tr><td><span lang="en-US">Backpressure</span></td><td>Consumidor ou estágio a jusante</td><td>Adiado na origem ou contido em <span lang="en-US">buffer</span> limitado</td><td><span lang="en-US">Pipelines</span> internos, <span lang="en-US">streams</span>, RPC com fluxo, <span lang="en-US">pull</span> em <span lang="en-US">broker</span></td><td>Travamento de ponta a ponta ou <span lang="en-US">timeouts</span> em cascata</td></tr><tr><td><a href="article.html?slug=load-shedding-controle-de-sobrecarga"><span lang="en-US">Load shedding</span></a></td><td>Servidor saturado na admissão</td><td>Rejeitado, cancelado ou degradado imediatamente</td><td>Borda HTTP/RPC e entradas síncronas</td><td>Descartar trabalho que poderia esperar em fila durável</td></tr><tr><td><a href="article.html?slug=rate-limiting-token-bucket-leaky-bucket"><span lang="en-US">Rate limiting</span></a></td><td>Política de cota configurada</td><td>Rejeitado (429) ou moldado em fila</td><td>API pública por cliente, chave ou rota</td><td>Cota nominal pode ainda saturar um <span lang="en-US">backend</span> degradado</td></tr><tr><td><a href="article.html?slug=bulkhead"><span lang="en-US">Bulkhead</span></a></td><td>Alocação prévia de compartimentos</td><td>Contido dentro do <span lang="en-US">pool</span> da classe afetada</td><td><span lang="en-US">Pools</span> de <span lang="en-US">threads</span>, conexões e partições isoladas</td><td>Subutilização de capacidade ociosa em outros <span lang="en-US">pools</span></td></tr><tr><td><span lang="en-US">Circuit breaker</span></td><td>Cliente observando falhas na dependência</td><td>Falha rápida sem tentar a rede</td><td>Chamadas síncronas entre serviços</td><td>Não regula ritmo contínuo antes da falha total</td></tr></tbody></table></div>

Uma arquitetura madura combina as peças conforme o tipo de produtor: **<span lang="en-US">backpressure</span>** entre estágios cooperativos e <span lang="en-US">workers</span> internos para manter uso de memória constante; **<span lang="en-US">bulkhead</span>** para impedir que um consumidor lento trave canais saudáveis; e **<span lang="en-US">rate limiting</span>** somado a **<span lang="en-US">load shedding</span>** na borda pública onde os clientes não conseguem esperar nem desacelerar indefinidamente.

### Critérios práticos de decisão

**Use <span lang="en-US">backpressure</span> como mecanismo primário quando:** o produtor consegue desacelerar ou esperar sem quebrar seu contrato (leitura de arquivos, <span lang="en-US">pipelines</span> ETL, processamento assíncrono, consumo por <span lang="en-US">pull</span> em filas ou tópicos, <span lang="en-US">streaming</span> bidirecional com controle de janela) e a preservação dos dados sem descarte supera a latência imediata da origem.

**Evite depender apenas de <span lang="en-US">backpressure</span> quando:** os emissores forem externos e inelásticos, o contrato exigir resposta síncrona em milissegundos, houver acoplamento de múltiplos fluxos sobre uma fila única sem isolamento, ou quando bloquear um estágio crítico puder propagar indisponibilidade para saúde do serviço, monitoramento ou rotas administrativas. Nesses pontos, converta a pressão acumulada em política de descarte, fila durável isolada ou rejeição explícita com prazo.

## Resumo mental

<div class="article-callout"><p><strong>Volte à oficina de encadernação:</strong> a bandeja estreita entre as mesas é o <span lang="en-US">buffer</span> limitado; a pilha do impressor é a taxa de produção; a mão erguida da encadernadora é o sinal de demanda que volta antes que folhas caiam no chão. Sem retorno de capacidade, filas crescem até destruir memória e latência. Com <span lang="en-US">backpressure</span>, o ritmo converge para o gargalo real — e na borda onde ninguém pode parar de imprimir, você decide de forma explícita o que descartar, resumir ou recusar cedo.</p></div>

## Perguntas de revisão

1. Por que adicionar uma fila maior não resolve um desequilíbrio sustentado em que <code data-tts-say="lambda maior que mi">λ &gt; μ</code>?
2. Qual é a diferença prática entre controlar fluxo por <code lang="en-US" data-tts-say="high water mark">highWaterMark</code> com evento <code lang="en-US" data-tts-say="drain">drain</code> e usar demanda explícita com <code lang="en-US" data-tts-say="request n">request(n)</code>?
3. Em Apache Kafka, por que lotes grandes demais em <code lang="en-US" data-tts-say="max poll records">max.poll.records</code> podem disparar rebalanceamentos repetidos quando o consumidor desacelera?
4. Por que o HTTP/2 define quadros <code lang="en-US" data-tts-say="window update">WINDOW_UPDATE</code> por fluxo além do controle de janela já existente no TCP?
5. Como o produto largura de banda por RTT (BDP) ajuda a detectar janelas de crédito pequenas demais ou <span lang="en-US">buffers</span> grandes demais?
6. Em qual ponto de um sistema distribuído o <span lang="en-US">backpressure</span> deixa de bastar e precisa ser convertido em <span lang="en-US">load shedding</span> ou política de descarte?

## Exercícios

### 1. Calcule o tempo até o esgotamento e o BDP do enlace

Um <span lang="en-US">pipeline</span> de telemetria recebe 8.000 eventos por segundo de 4 KiB cada e seu consumidor processa 6.000 eventos por segundo usando um <span lang="en-US">buffer</span> em memória limitado a 256 MiB para carga útil. Calcule em quantos segundos o <span lang="en-US">buffer</span> atinge o limite e qual será o atraso estimado do último evento na fila nesse instante. Em seguida, calcule o BDP mínimo de um enlace de 200 Mbit/s com RTT de 30 ms e verifique se uma janela de fluxo de 64 KiB satura ou estrangula essa conexão.

### 2. Reproduza localmente no Node.js

Crie dois scripts curtos usando as classes <span lang="en-US">Readable</span> e <span lang="en-US">Writable</span> com um consumidor artificial que leva 5 ms por gravação em lote de 10.000 itens de 16 KiB cada: no primeiro, escreva em laço síncrono ignorando o retorno de <code lang="en-US" data-tts-say="write">write()</code> e imprima o consumo de memória residente; no segundo, conecte ambos usando <code lang="en-US" data-tts-say="pipeline">pipeline()</code> do módulo <code lang="en-US" data-tts-say="stream promises">node:stream/promises</code>. Compare o pico de memória residente, o tempo total e o momento em que o produtor pausa.

### 3. Projete as fronteiras de perda de um serviço misto

Desenhe a topologia entre um <span lang="en-US">gateway</span> público, um tópico particionado e um consumidor de banco que recebe dois tipos de eventos: ordens de pagamento (exigem durabilidade) e batimentos de telemetria a cada segundo (só interessa o valor mais recente por dispositivo). Escolha onde aplicar bloqueio ou créditos, onde usar <span lang="en-US">conflation</span> ou <code lang="en-US" data-tts-say="drop oldest">drop-oldest</code> e quando devolver 429 ou 503 com <code lang="en-US" data-tts-say="Retry After">Retry-After</code>.

<a name="bp-fontes"></a>

## Fontes

Fontes consultadas e verificadas em 6 de dezembro de 2026. Exemplos numéricos, cena da oficina de encadernação e diagramas são materiais didáticos ilustrativos próprios, distintos das medições normativas das especificações citadas.

1. Fred Hebert — [<em lang="en-US">Queues Don't Fix Overload</em>](https://ferd.ca/queues-don-t-fix-overload.html). Relação entre tamanho de fila, latência e colapso sob sobrecarga sustentada.
2. Google SRE Book — [<em lang="en-US">Handling Overload</em>](https://sre.google/sre-book/handling-overload/) e [<em lang="en-US">Addressing Cascading Failures</em>](https://sre.google/sre-book/addressing-cascading-failures/). Limites de filas, custos por requisição e descarte sob sobrecarga.
3. IETF — [RFC 9293: <span lang="en-US">Transmission Control Protocol</span> (TCP)](https://www.rfc-editor.org/rfc/rfc9293). Janela de recepção (<code lang="en-US" data-tts-say="r w n d">rwnd</code>), controle de fluxo deslizante e <span lang="en-US">zero-window probing</span>.
4. IETF — [RFC 9113: HTTP/2](https://www.rfc-editor.org/rfc/rfc9113). Controle de fluxo por créditos por fluxo e por conexão com <code lang="en-US" data-tts-say="window update">WINDOW_UPDATE</code> e janela inicial de 65.535 bytes.
5. IETF — [RFC 9000: <span lang="en-US" data-tts-mode="word">QUIC</span>](https://www.rfc-editor.org/rfc/rfc9000). Controle de fluxo independente por fluxo e por conexão sobre UDP sem bloqueio cruzado de transporte.
6. Reactive Streams — [<span lang="en-US">Reactive Streams JVM Specification</span>](https://github.com/reactive-streams/reactive-streams-jvm). Protocolo assíncrono não bloqueante baseado em demanda explícita via <code lang="en-US" data-tts-say="Subscription request n">Subscription.request(n)</code>.
7. Oracle Java SE 21 — [<code lang="en-US" data-tts-say="java util concurrent flow">java.util.concurrent.Flow</code>](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Flow.html). Interfaces padrão do JDK alinhadas às regras de Reactive Streams.
8. <span lang="en-US" data-tts-say="what W G">WHATWG</span> — [<span lang="en-US">Streams Standard</span>](https://streams.spec.whatwg.org/). Estratégias de enfileiramento, <code lang="en-US" data-tts-say="high water mark">highWaterMark</code>, <code lang="en-US" data-tts-say="desired size">desiredSize</code>, <code lang="en-US" data-tts-say="writer ready">writer.ready</code> e propagação em <span lang="en-US">pipelines</span>.
9. Node.js — [<span lang="en-US">Backpressuring in Streams</span>](https://nodejs.org/en/learn/modules/backpressuring-in-streams) e [<span lang="en-US">Stream API</span>](https://nodejs.org/api/stream.html). Semântica de <code lang="en-US" data-tts-say="write">write()</code>, evento <code lang="en-US" data-tts-say="drain">drain</code>, <code lang="en-US" data-tts-say="high water mark">highWaterMark</code> e <code lang="en-US" data-tts-say="pipeline">pipeline()</code> em <span lang="en-US">stream promises</span>.
10. Apache Kafka — [<span lang="en-US">Apache Kafka Documentation</span>](https://kafka.apache.org/documentation/). Modelo de consumo por <span lang="en-US">pull</span> com <code lang="en-US" data-tts-say="poll">poll()</code>, <code lang="en-US" data-tts-say="max poll records">max.poll.records</code>, <code lang="en-US" data-tts-say="max poll interval m s">max.poll.interval.ms</code> e retenção particionada.
11. Apache Flink — [<span lang="en-US">Monitoring Back Pressure</span>](https://nightlies.apache.org/flink/flink-docs-stable/docs/ops/monitoring/back_pressure/). Controle de fluxo baseado em créditos com <span lang="en-US">buffers</span> exclusivos ou flutuantes e métricas por operador.

<a href="index.html#recent-posts" class="article-back">← Todos os artigos</a>
