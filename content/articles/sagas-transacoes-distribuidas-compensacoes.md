---
slug: sagas-transacoes-distribuidas-compensacoes
language: pt-BR
title: "Sagas: coordenar transações distribuídas com compensações"
category: "Arquitetura · Sistemas distribuídos"
date: "14 de dezembro de 2026"
publishedAt: "2026-12-14"
read: "10 min de leitura"
image: assets/sagas-transacoes-distribuidas-compensacoes/sagas-transacoes-distribuidas-compensacoes-cover.jpg
alt: "No balcão de uma floricultura, a florista devolve rosas claras ao balde enquanto um buquê de flores alaranjadas continua embrulhado ao lado."
dek: "Uma reserva foi confirmada, a cobrança ficou sem resposta e outro cliente já comprou parte do estoque. Como cancelar só o que pertence ao primeiro pedido?"
excerpt: "Aprenda a coordenar uma saga, distinguir recusa de resposta perdida e recuperar compensações interrompidas sem desfazer o trabalho de outros pedidos."
tags:
  - arquitetura
  - sistemas-distribuidos
  - bancos-de-dados
---

Posso devolver essas rosas ao balde? Pode, o entregador não consegue chegar a tempo do casamento. E o buquê laranja que está aqui do lado? Esse fica embrulhado, é de outra cliente. Na floricultura, basta saber quais flores a gente separou para cada encomenda. Em uma saga, precisamos guardar essa mesma informação em cada serviço para compensar uma etapa já concluída sem desfazer o trabalho de outro pedido.

## As quatro rosas que reapareceram no sistema

A loja tinha dez rosas brancas. O pedido de casamento reservou seis, deixando quatro disponíveis. Enquanto a equipe tentava conseguir um entregador, outra cliente comprou as quatro restantes. Quando o casamento ficou sem entrega, um funcionário abriu o histórico, viu que o saldo anterior era dez e restaurou esse valor.

Agora o site aceita vender dez rosas. No balde há seis. **Restaurar o saldo anterior apagou o efeito de uma venda legítima.** Para corrigir a encomenda, a loja precisa liberar as seis rosas vinculadas àquela reserva, uma única vez. A compra das outras quatro continua valendo.

Essa diferença aparece sempre que outras operações podem acontecer entre uma decisão e sua correção. No [trabalho original sobre sagas](https://www.cs.cornell.edu/andru/cs711/2002fa/reading/sagas.pdf), Hector Garcia-Molina e Kenneth Salem estudaram transações longas que prendiam recursos do banco por muito tempo. A proposta permitia intercalar transações menores com o trabalho de outros usuários. Se a sequência parasse no meio, outras transações corrigiriam os efeitos já confirmados.

Nos serviços da floricultura, cada banco confirma sua parte de forma independente. A operação que corrige uma etapa se chama **compensação**. Ela também precisa passar pelas regras do serviço, disputar acesso aos dados e confirmar sua própria transação. Por isso pode falhar.

## Quem pode prometer a entrega?

Imagine uma versão simplificada da loja. O estoque aceita reservas firmes até receber uma ordem explícita de liberação ou consumo. A entrega garante uma vaga nas mesmas condições. O provedor de pagamento permite consultar uma cobrança por uma chave escolhida pela loja. Essas hipóteses determinam quais decisões são seguras.

1. Pedidos cria a encomenda 42 como pendente. Se a cliente tocar duas vezes em comprar, uma chave única por cliente e tentativa de compra devolve o mesmo pedido. Reutilizar a chave com outro valor ou endereço gera conflito.
2. Estoque separa seis rosas e devolve o identificador da reserva. Grava a reserva e reduz a disponibilidade na mesma transação, condicionada a haver seis unidades livres.
3. Entregas reserva a vaga e devolve o comprovante. Se recusar por falta de horário, o próximo passo é liberar as rosas. A cobrança ainda nem começou.
4. Pagamentos cobra o valor acordado. Com a aprovação registrada, Pedidos confirma a encomenda e solicita o consumo das reservas. Cada participante consegue reconhecer a repetição dessa solicitação.

O que a loja pode mostrar entre a segunda e a terceira etapa? A cliente vê um pedido em análise. Outra pessoa já vê menos flores disponíveis. Essa diferença é observável mesmo se todos os bancos funcionarem perfeitamente. Uma cliente que desistiu por falta de rosas talvez nunca volte. Nenhuma compensação consegue apagar essa experiência.

Aqui a aprovação da cobrança é o **ponto de compromisso**, também chamado de pivô no [guia de arquitetura da Microsoft](https://learn.microsoft.com/en-us/azure/architecture/patterns/saga). A loja escolheu honrar a venda a partir daí. Se cair antes de registrar a confirmação, precisa recuperar o resultado e terminar o pedido. Um reembolso posterior terá regras e histórico próprios.

Essa escolha depende das reservas firmes. Se a vaga expirar aos dez minutos e a cobrança levar doze, a aprovação pode chegar quando já não há entregador. Conferir o prazo um instante antes de cobrar ainda deixa uma janela de risco. Seria preciso negociar uma garantia que sobreviva à cobrança ou prever uma saída para a venda paga sem vaga, como reagendamento aceito pela cliente ou reembolso acompanhado até a conclusão.

## O dinheiro saiu da conta?

O serviço de pagamentos enviou a cobrança e esperou cinco segundos. A conexão caiu. Do lado de cá, duas histórias produzem o mesmo sintoma. A solicitação pode ter se perdido no caminho ou o provedor pode ter cobrado e perdido apenas a resposta.

Se a loja liberar tudo imediatamente, pode ficar com uma venda paga sem flores. Se tentar uma cobrança com chave nova, pode cobrar duas vezes. O dado que falta é o desfecho **daquela tentativa**.

<!-- tech-topics:mermaid {"label":"Uma aprovação permite confirmar o pedido e uma recusa definitiva permite liberar reservas. Sem resposta, a loja consulta a mesma cobrança até obter um resultado conclusivo."} -->

```mermaid
flowchart TD
  A[Reserva ativa] --> B{Cobrança}
  B -->|Aprovada| C[Confirmar pedido]
  B -->|Recusada| D[Liberar reserva]
  B -->|Sem resposta| E[Consultar operação]
  E -->|Aprovada| C
  E -->|Recusada| D
  E -->|Indefinida| F[Manter pendente]
  F --> E
  D -->|Liberação confirmada| G[Cancelar pedido]
```

<figcaption>Decisão depois de reservar flores e entrega. Enquanto o resultado financeiro for incerto, a loja mantém as reservas e acompanha a cobrança.</figcaption>

<details class="mermaid-fallback"><summary>Ver o código Mermaid</summary><pre class="code-block">flowchart TD
  A[Reserva ativa] --&gt; B{Cobrança}
  B --&gt;|Aprovada| C[Confirmar pedido]
  B --&gt;|Recusada| D[Liberar reserva]
  B --&gt;|Sem resposta| E[Consultar operação]
  E --&gt;|Aprovada| C
  E --&gt;|Recusada| D
  E --&gt;|Indefinida| F[Manter pendente]
  F --&gt; E
  D --&gt;|Liberação confirmada| G[Cancelar pedido]</pre></details>

Antes da chamada, Pagamentos grava a chave da operação, o pedido e o valor. Depois de uma queda, usa a mesma chave para consultar o provedor. Uma resposta de operação inexistente só encerra a dúvida se o contrato também impedir que a solicitação em trânsito seja aceita mais tarde. Uma consulta a uma réplica atrasada, por exemplo, pode omitir uma cobrança recém-concluída.

Se o provedor aceitar repetições idempotentes, a loja pode reenviar a mesma solicitação com a chave original dentro do prazo de proteção contratado. Idempotência significa que repetir a operação preserva o efeito de executá-la uma vez. Um registro local de envio, sozinho, jamais prova o que aconteceu na outra ponta.

No desenho acima, a seta de retorno representa uma consulta agendada. A equipe espaça as tentativas e, depois de um prazo definido, encaminha a investigação a uma pessoa com acesso ao extrato do provedor. O pedido continua pendente. O prazo muda quem cuida do caso, sem transformar incerteza em recusa.

## Duas formas de decidir o próximo passo

Na **coreografia**, cada serviço reage a fatos publicados pelos demais. Estoque recebe o aviso de pedido criado e publica que as rosas foram reservadas. Entregas reage a esse fato. Pagamentos espera a confirmação da vaga. Em caso de recusa da cobrança, Estoque e Entregas podem liberar seus recursos independentemente. Pedidos precisa saber quais reservas existiam e receber as duas confirmações antes de anunciar o cancelamento.

O fluxo parece curto até surgir uma nova condição. Suponha que encomendas corporativas precisem de aprovação antes da cobrança. Quem conhece a regra? Se Pagamentos continuar reagindo a toda vaga confirmada, cobrará cedo demais. Uma saída é criar um fato mais preciso, indicando que o pedido está autorizado para cobrança, e migrar os consumidores para esse contrato.

Na **orquestração**, um coordenador guarda a etapa de cada encomenda e envia comandos aos participantes. Ele sabe quando pedir a cobrança. Estoque continua decidindo se há flores e Pagamentos continua responsável pelo diálogo com o provedor. A regra corporativa ganha um lugar explícito, ao custo de manter um serviço capaz de retomar decisões interrompidas.

Considere duas instâncias do coordenador lendo a versão sete do pedido. Uma recebe a aprovação e outra acorda para investigar a demora. Ambas tentam gravar a próxima decisão condicionada à versão sete e à etapa esperada. A primeira que confirmar incrementa a versão. A outra precisa reler o pedido antes de agir. O envio do comando só ocorre depois que a decisão vencedora estiver gravada.

Assim, pedidos diferentes podem avançar em paralelo. Um único pedido tem uma sequência controlada de decisões. Já a disputa pelas últimas rosas cruza pedidos e continua sob autoridade do estoque. Distribuir os coordenadores por número de pedido pouco ajuda se todas as compras disputam a mesma linha de saldo.

## Onde entra a caixa de saída transacional

Imagine que o coordenador grave a recusa e caia antes de solicitar a liberação. Se depender apenas do código que executaria na linha seguinte, as flores podem ficar presas indefinidamente.

Com o padrão <span lang="en-US">Transactional Outbox</span>, a mesma transação local grava a decisão e uma mensagem de saída para cada liberação necessária. Um processo separado lê as pendências e as encaminha. Se cair depois do envio e antes de registrar o sucesso, pode publicar novamente, como explica a [documentação da Amazon sobre a caixa de saída](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html).

A caixa de saída preserva a intenção de enviar. A saga determina se a intenção correta é liberar, confirmar ou investigar. Uma decisão errada também pode ser entregue com eficiência.

Ao receber uma mensagem, cada participante verifica a identidade e a autorização do remetente, confere se a reserva pertence ao pedido e registra o resultado junto com o efeito local. O identificador do pedido une o histórico. A chave da operação distingue reservar de liberar e permanece estável nas repetições. Se apenas o número do pedido servisse para eliminar duplicatas, a primeira liberação poderia ser descartada como repetição da reserva.

## Liberar uma vez, mesmo com duas tentativas

No banco do estoque, cada reserva tem identificador único, pedido, produto, quantidade e estado. O exemplo em <span lang="en-US">PostgreSQL</span> supõe que cada produto tenha uma única linha de saldo garantida por chave estrangeira e que a quantidade reservada seja positiva. A aplicação fornece os identificadores da reserva e do pedido.

```sql
WITH liberada AS (
  UPDATE reservas
     SET estado = 'liberada'
   WHERE id = $1
     AND pedido_id = $2
     AND estado = 'ativa'
  RETURNING produto_id, quantidade
)
UPDATE estoque AS e
   SET disponivel = e.disponivel + l.quantidade
  FROM liberada AS l
 WHERE e.produto_id = l.produto_id
RETURNING e.produto_id, e.disponivel;
```

A primeira atualização produz uma linha somente quando muda uma reserva ativa para liberada. A segunda soma exatamente a quantidade dessa linha. As duas fazem parte da mesma instrução. Se a transação for desfeita, ambas perdem efeito.

Se duas liberações chegarem juntas no [isolamento padrão do PostgreSQL](https://www.postgresql.org/docs/current/transaction-iso.html), uma pode esperar pela outra. Quando a primeira confirma, a segunda reavalia a condição sobre a versão atualizada. A reserva já está liberada. Sem linha para somar, o saldo permanece em seis.

**Zero linhas alteradas ainda exige interpretação.** A aplicação consulta a reserva sob a mesma autorização. Se já foi liberada para aquele pedido, pode confirmar o resultado anterior. Se foi consumida na montagem do buquê, há um conflito a investigar. Se jamais existiu, é preciso verificar a referência e a ordem das mensagens.

Uma armadilha aparece quando o cancelamento chega antes da reserva. Responder que está tudo livre e esquecer o comando permite que uma reserva atrasada prenda flores depois do cancelamento. Uma solução é registrar o cancelamento sob a chave única daquela tentativa, mesmo sem reserva prévia. A criação disputa essa mesma chave e respeita o estado cancelado. Uma nova tentativa legítima recebe outra chave. O registro precisa sobreviver ao período em que mensagens antigas ainda podem reaparecer.

## Quando a compensação também falha

A cobrança foi recusada. Entregas devolveu a vaga, mas o banco do estoque ficou indisponível. O pedido passa a exibir cancelamento em andamento. O coordenador registra a vaga liberada e mantém apenas a liberação das rosas em aberto. Ao reiniciar, encontra a pendência pelo estado e pela data da próxima tentativa.

Se a confirmação do estoque se perder, repetir a liberação é seguro sob as condições anteriores. Se o estoque responder que as flores já foram consumidas, insistir com o mesmo comando desperdiça capacidade. O atendimento precisa localizar o buquê e decidir se as flores ainda podem voltar à venda. O [guia sobre transações compensatórias](https://learn.microsoft.com/en-us/azure/architecture/patterns/compensating-transaction) discute tanto a retomada quanto a necessidade de intervenção manual.

A ordem também tem significado. Vaga e rosas podem ser liberadas em paralelo se forem independentes. Se o entregador já estiver a caminho com o buquê, o estoque só pode recolocar as flores à venda depois de confirmar o retorno e a condição delas. A dependência física determina a sequência.

## Quanto custa esperar?

Suponha que vinte pedidos por minuto entrem em investigação e que o tempo médio nessa etapa seja de quinze minutos. Em regime estável, haverá em média trezentos pedidos em investigação. Se cada um retiver seis rosas, são mil e oitocentas rosas fora da vitrine. Mesmo que o site responda rapidamente, a loja pode parecer sem estoque.

Durante uma interrupção total das consultas, a fila cresce. Com a mesma entrada e nenhuma saída, meia hora acrescenta seiscentos casos. Se, depois da recuperação, o provedor aceitar trinta resoluções por minuto e continuarem chegando vinte, sobram dez por minuto para eliminar o atraso. A recuperação leva uma hora sob essas hipóteses.

Por isso vale acompanhar a idade da pendência mais antiga, a quantidade de unidades retidas por produto e o ritmo de resoluções por participante. Um índice por estado e próxima tentativa ajuda a localizar trabalho vencido. Limites por dependência evitam que a recuperação de cobranças consuma toda a capacidade necessária para liberar estoque.

## Quando vale adotar uma saga

Se pedido, estoque e vaga vivem no mesmo banco e podem ser confirmados juntos em poucos instantes, comece com uma transação local. Se a regra exige que nenhuma operação observe um estado parcial, avalie reunir os dados sob uma única autoridade ou usar uma transação distribuída com isolamento adequado entre participantes compatíveis. Uma saga expõe resultados intermediários e exige que o negócio saiba conviver com eles.

Para adotar o padrão, escolha primeiro uma encomenda simples. Descreva no papel o que prova a conclusão de cada etapa e quem consegue corrigi-la. Implemente as reservas e as liberações repetíveis. Depois introduza o histórico durável do coordenador e interrompa o processo entre cada gravação e cada envio em ambiente de teste.

Comece com poucos pedidos e compare o histórico com as reservas reais e o extrato financeiro. Guarde a versão das regras em cada execução. Se uma versão nova incluir aprovação corporativa, preserve o caminho antigo para pedidos já iniciados ou migre explicitamente suas etapas. Voltar a versão do programa não devolve automaticamente uma vaga liberada.

## Resumo mental

Uma saga divide uma operação longa em decisões locais que outras pessoas já podem observar. Para cada efeito confirmado, guarde a evidência que permite avançar ou compensar. Para um efeito incerto, preserve a identidade da tentativa e descubra o resultado. O cancelamento termina quando as obrigações abertas têm uma solução comprovada.

## Perguntas de revisão

- Por que restaurar o saldo de dez rosas prejudica uma compra que já terminou?
- Que garantia da entrega permite tratar a aprovação da cobrança como ponto de compromisso?
- Como uma caixa de saída pode funcionar perfeitamente e ainda assim o cliente ser cobrado duas vezes?
- O que o atendimento precisa saber para distinguir uma liberação repetida de uma reserva já consumida?

## Exercícios

1. Desenhe três colunas para saldo disponível, reserva e venda concluída. Comece com doze rosas, reserve sete, venda três para outra pessoa e processe duas liberações da mesma reserva. Confira se terminou com nove disponíveis, nenhuma reservada e três vendidas.
2. Simule uma queda logo depois de o provedor aprovar a cobrança e antes de a loja registrar a resposta. Repita com uma queda antes de o pedido chegar ao provedor. Escreva o que o coordenador sabe ao reiniciar em cada execução. O teste passa se o primeiro passo for seguro nas duas histórias e nenhuma delas criar duas cobranças.
3. Refaça a conta da fila com seiscentos casos acumulados, vinte entradas e vinte resoluções por minuto. Verifique se o atraso diminui. Calcule a capacidade necessária para eliminá-lo em trinta minutos mantendo as entradas. O resultado esperado é de quarenta resoluções por minuto.

## Fontes

- Hector Garcia-Molina e Kenneth Salem, [Sagas](https://www.cs.cornell.edu/andru/cs711/2002fa/reading/sagas.pdf). Formulação original e execução intercalada de transações.
- Microsoft, [padrão de transações em saga](https://learn.microsoft.com/en-us/azure/architecture/patterns/saga). Coordenação, pivô e isolamento.
- Microsoft, [transações compensatórias](https://learn.microsoft.com/en-us/azure/architecture/patterns/compensating-transaction). Dependências, repetição e recuperação.
- Amazon, [caixa de saída transacional](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html). Escrita local e duplicação de mensagens.
- Projeto PostgreSQL, [isolamento de transações](https://www.postgresql.org/docs/current/transaction-iso.html). Concorrência e reavaliação de condições de atualização.
