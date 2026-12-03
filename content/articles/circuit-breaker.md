---
slug: circuit-breaker
language: pt-BR
title: "Circuit Breaker: interromper chamadas para dar tempo à recuperação"
category: "Resiliência · Sistemas distribuídos"
date: "3 de dezembro de 2026"
publishedAt: "2026-12-03"
read: "12 min de leitura"
image: assets/circuit-breaker/circuit-breaker-cover.jpg
alt: "Em uma padaria, uma pessoa mantém fechado o portão diante de um forno com defeito enquanto outra espera com uma bandeja para testá-lo."
dek: "Como detectar falhas recentes, rejeitar chamadas temporariamente e testar a recuperação sem sobrecarregar uma dependência."
excerpt: "Entenda os estados de Circuit Breaker, janelas de falhas, sondas limitadas, isolamento e operação segura em sistemas distribuídos."
tags:
  - arquitetura
  - confiabilidade
  - resiliencia
  - sistemas-distribuidos
speechMarkup:
  title:
    - text: "Circuit Breaker"
      lang: en-US
    - text: ": interromper chamadas para dar tempo à recuperação"
      lang: pt-BR
---

Na padaria, o forno começa a falhar e uma pessoa fecha o pequeno portão que dá acesso a ele. Vamos continuar colocando bandejas lá dentro? Uma colega espera o forno esfriar e segura uma única bandeja para testá-lo antes de liberar o trabalho de todos. Em sistemas distribuídos, um <span lang="en-US">Circuit Breaker</span> faz uma escolha semelhante: interrompe temporariamente chamadas a uma dependência que parece falhar e permite testes limitados antes de voltar ao fluxo normal.

## Quando esperar por uma dependência custa caro

Um serviço de checkout consulta um cálculo remoto de frete. Se a dependência demora até o limite de tempo em todas as chamadas, cada requisição em andamento retém recursos e atrasa a resposta. Com chegada estável de 100 chamadas por segundo e espera média de dois segundos, uma aproximação da lei de Little indica cerca de 200 chamadas simultaneamente em espera. É um exemplo de regime estável, não uma previsão de capacidade: filas, limites e variações alteram o resultado.

Um disjuntor de software observa resultados recentes e, diante de evidência suficiente de falha, passa a rejeitar novas tentativas rapidamente. O cliente pode informar indisponibilidade ou usar uma alternativa explicitamente segura. Isso reduz espera e carga direcionada à dependência; não repara o serviço nem garante sucesso ao usuário. A [descrição do padrão pela Microsoft](https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker) distingue essa proteção das tentativas de recuperação da própria dependência.

## Três estados e uma decisão local

O disjuntor envolve a chamada ao recurso protegido e mantém uma pequena máquina de estados:

1. **Fechado:** chamadas passam; seus resultados alimentam a janela de observação. Quando a política encontra falhas suficientes, o circuito abre.
2. **Aberto:** chamadas novas são recusadas sem consultar a dependência. Um intervalo de espera dá tempo para recuperação.
3. **Semifechado:** terminado o intervalo, uma quantidade limitada de chamadas de teste passa. Evidência suficiente de sucesso fecha o circuito; falhas conforme a política voltam a abri-lo.

Esses nomes descrevem a passagem de chamadas, não a saúde comprovada do servidor. Uma implementação pode exigir várias sondas e uma taxa mínima de sucesso; outra pode reagir à primeira falha. O temporizador de abertura também não é o limite de duração de uma chamada: são parâmetros diferentes. No [Resilience4j](https://resilience4j.readme.io/docs/circuitbreaker), por exemplo, a janela, o número mínimo de chamadas e as permissões no estado semifechado são configuráveis.

Considere uma janela das últimas 20 chamadas concluídas, mínimo de 10 observações e abertura a partir de 50% de falhas. Se 12 chamadas concluíram e 7 foram classificadas como falha, a taxa é 7/12, aproximadamente 58%, e a política abre o circuito. Com apenas 2 falhas em 2 chamadas, a taxa seria 100%, mas o mínimo de 10 impediria a abertura. São parâmetros ilustrativos: pouco tráfego pode atrasar a detecção, enquanto uma amostra curta pode reagir a um ruído passageiro.

## Que falhas devem contar?

A contagem só funciona se representar o problema que se quer proteger. Falhas de conexão, respostas de servidor e limites de tempo podem indicar indisponibilidade; uma entrada inválida de um cliente normalmente não deve condenar a dependência para todos. Uma resposta de limite de taxa pode exigir tratamento específico segundo o contrato do fornecedor e o escopo da cota. Classifique por operação e causa observável, registre exceções ignoradas e teste a política com exemplos reais.

Janelas por contagem dão peso às últimas N conclusões; janelas por tempo mostram uma fatia recente do relógio. Na primeira, resultados antigos podem permanecer relevantes durante períodos sem tráfego; na segunda, o tamanho da amostra varia com a carga. Algumas bibliotecas também abrem por proporção de chamadas lentas. Isso antecipa degradação, mas o limiar de lentidão deve refletir o orçamento de latência e não transforma uma chamada lenta em erro por si só.

Os resultados chegam depois do envio: chamadas já em andamento podem concluir após a abertura, e abrir o circuito não as cancela necessariamente. Uma rajada pode entrar antes que observações suficientes existam. Por isso, limite concorrência e duração separadamente; o disjuntor não é uma fila limitada nem um controle de admissão.

## Recuperação sem uma segunda onda

Após o intervalo aberto, permita poucas sondas que representem a operação protegida. Um teste de saúde superficial pode passar enquanto a operação real continua falhando; uma operação real de escrita, por sua vez, pode causar efeitos. Escolha sondas seguras e trate tempos limite, cancelamento e operações de efeito colateral como parte do contrato. O resultado desconhecido de uma escrita não prova que ela deixou de acontecer.

Se houver 50 instâncias do cliente e cada uma liberar duas sondas, a dependência pode receber até 100 sondas quase juntas. Distribuir o instante de teste, limitar concorrência e observar a capacidade da dependência ajudam a evitar essa concentração. Mesmo com sondas bem-sucedidas, retomar toda a carga de uma vez pode derrubar um serviço parcialmente recuperado; uma retomada gradual é uma política adicional, não uma garantia intrínseca do padrão.

Um circuito pode existir por processo, por instância de cliente ou em uma camada compartilhada. Estado local evita uma dependência adicional de coordenação, mas cada processo enxerga amostras diferentes e um reinício pode apagar seu histórico. Estado compartilhado amplia a visão e também introduz custo, contenção e uma nova falha possível. Não suponha que todos os clientes concordam sobre o estado ou que o circuito fornece consenso.

## A fronteira define quem perde acesso

Um circuito para todo o serviço remoto é simples, mas pode bloquear funções saudáveis quando só uma operação, região ou partição falha. Em contraste, um circuito para cada usuário ou chave pode gerar muitos estados com amostras pequenas. Escolha a fronteira de acordo com o domínio de falha, o contrato e o volume de chamadas. A [Microsoft recomenda distinguir recursos independentes](https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker), como partições de dados, para que o erro de uma não esconda a saúde das demais.

O circuito não substitui outras proteções:

- **Limite de tempo** encerra a espera de uma tentativa; o circuito decide se novas tentativas devem ser iniciadas.
- **Retry** repete uma operação diante de falha potencialmente transitória. Deve respeitar um orçamento e parar ao receber a rejeição de circuito aberto, sem repetir imediatamente essa rejeição.
- **Bulkhead** reserva recursos em compartimentos; ele limita o dano mesmo antes de o circuito acumular evidência.
- **Controle de carga** limita a entrada conforme capacidade; um circuito observa a provável indisponibilidade de uma dependência específica.

A ordem dos componentes importa: se cada tentativa passar pelo circuito, sua janela pode contar tentativas individuais; se o circuito envolver o conjunto de tentativas, pode contar apenas o resultado final da operação lógica. A unidade de medição muda os limiares e deve ser explícita. Repetir escritas exige idempotência ou deduplicação adequadas; um circuito não as fornece.

## Implantar, medir e ajustar

Comece por uma dependência remota cuja falha já tenha impacto observável. Defina a operação e a classificação de resultados; estabeleça limites de tempo e concorrência; então use histórico de tráfego e falhas para escolher janela, mínimo de amostras, limiar, intervalo aberto e número de sondas. Registre os valores e seu motivo, aplique a uma pequena parcela do tráfego e tenha como reverter a configuração. Não existe limiar universal.

Meça chamadas permitidas e recusadas, sucessos, falhas classificadas, duração, transições e tempo em cada estado. Separe erros da dependência das rejeições locais e acompanhe o efeito no usuário. Um circuito frequentemente aberto pode indicar uma dependência ruim, configuração sensível demais ou classificação errada. Alertas devem considerar duração e impacto, não apenas cada transição isolada. O [Resilience4j documenta métricas e configuração](https://resilience4j.readme.io/docs/getting-started-3) que ajudam a instrumentar essa avaliação.

Teste falha prolongada, recuperação parcial, baixo tráfego, rajadas concorrentes e reinício do processo. Verifique se a resposta alternativa é aceitável: preço antigo, autorização presumida ou confirmação falsa de pagamento podem ser piores que uma indisponibilidade explícita. Para operações locais baratas ou falhas raras já tratadas com limites adequados, o estado extra e a complexidade operacional podem não compensar.

## Resumo mental

O circuito é uma decisão temporária baseada em observações: fechado deixa passar, aberto recusa, semifechado experimenta com cuidado. Sua utilidade depende de uma fronteira correta, falhas bem classificadas e recuperação controlada. Ele compra tempo e reduz trabalho provavelmente inútil; não corrige a causa, não limita toda a concorrência e não garante que uma operação seja segura para repetir.

## Perguntas de revisão

1. Por que uma taxa de falha alta calculada sobre duas chamadas pode ser uma base ruim para abrir o circuito?
2. O que acontece com as chamadas que já estavam em andamento quando o circuito abriu?
3. Por que 50 clientes com duas sondas cada podem sobrecarregar uma dependência em recuperação?
4. Como muda a contagem quando o circuito envolve todas as tentativas de uma operação, em vez de cada tentativa separadamente?

## Exercícios

1. Em uma janela com mínimo de 10 chamadas e limiar de 50%, calcule a decisão para 9 falhas em 9 chamadas e depois para 6 falhas em 12. Explique a diferença.
2. Desenhe os três estados e simule abertura, duas sondas bem-sucedidas e uma sonda com falha. Declare a regra usada para decidir quando fechar.
3. Para um checkout que depende de frete e pagamento, escolha uma fronteira de circuito para cada operação e descreva uma resposta segura ao usuário quando cada uma estiver indisponível.

## Fontes

- [Microsoft Azure Architecture Center: Circuit Breaker pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker) — estados, aplicação e limites do padrão.
- [Resilience4j: CircuitBreaker](https://resilience4j.readme.io/docs/circuitbreaker) — janelas, classificação e parâmetros de implementação.
- [Resilience4j: Getting Started](https://resilience4j.readme.io/docs/getting-started-3) — configuração e métricas.
- [Martin Fowler: Circuit Breaker](https://martinfowler.com/bliki/CircuitBreaker.html) — explicação do padrão e sua relação com dependências remotas.
