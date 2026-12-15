# Estado real do backlog — medido em 02/12/2026

> Leia **antes** de `_ordem.md`. Aquele arquivo foi gerado uma vez a partir da auditoria de
> **11/10/2026** e nenhum script o mantém: os estados que ele mostra têm quase dois meses e
> **não foram reverificados**. Planejar por ele superestima muito o que falta.

## O que foi medido

| Medida | Valor |
|---|---|
| Arquivos de item em `docs/pendencias/` | **1.083** |
| Itens marcados como entregues (`IMPLEMENTADO`, `JÁ PRONTO`, `CONCLUÍDO`…) | ~166 |
| `PARCIAL` | 445 |
| `NÃO IMPLEMENTADO` | 299 |
| `BLOQUEADO` | 133 — **44** dizem explicitamente que travam no dono |
| `NÃO VERIFICÁVEL` / `DIVERGENTE` | 24 / 23 |
| Prioridade dos não entregues | **9 P0**, 109 P1, 274 P2, 485 P3 |

## Duas correções que mudam o tamanho da fila

### 1. 17% do backlog é o MESMO item contado várias vezes

Agrupando por título (sem o prefixo de id): **897 títulos distintos em 1.083 arquivos → 186 itens
excedentes**, em 124 grupos. Exemplos:

| Repetições | Item | Arquivos |
|---|---|---|
| 8× | "Economia em aba oculta / preservar rascunho / ensaio de reversão" | `…-005`, e 7 outros |
| 7× | "Views sem w-full / scroll / padding duplo" | `…-l11`, e 6 outros |
| 4× | "Sentry front + edges" | `031`, `032`, `sl037`, `sl056` |
| 4× | "Testes reais, contratos de provedor, isolamento, concorrência" | `182`, `183`, `185`, `ia181` |
| 2× | "Monitor de uptime externo + SLO" | `sl003`, `sl102` |

Consequência prática: fechar "Sentry front + edges" fecha **4** linhas da fila, não 1.

### 2. Parte dos itens marcados como NÃO entregues já está entregue

Estou reverificando os **85 itens P1** marcados `PARCIAL`/`NÃO IMPLEMENTADO`. Cada achado de "já
está pronto" passa por **refutação adversarial de duas lentes** (ligação ponta a ponta e cobertura
do escopo): um componente que exista sem estar ligado, ou uma entrega que cubra só parte do
critério de aceite, volta para "ainda falta".

**Resultado dos 85, completo**: **26 sobreviveram à refutação** como já entregues — **31%**. A
refutação derrubou vários que na primeira leitura pareciam prontos (a primeira passada dava 44%),
e é por isso que o número honesto é 31%.

Os 26 estão marcados `✅ ENTREGUE (reverificado em 02/12/2026)` no próprio arquivo, com a prova
(arquivo:linha ou objeto do banco) e o registro de que nenhuma lente derrubou:

| | | |
|---|---|---|
| A11Y-CRM-01 | ARQ-19 | B4 |
| B8 | DASH-024 | DASH-032 |
| DASH-034 | DASH-084 | F72 |
| F89 | IA-075 | L-11 |
| OBS-3 | S019 | S026 |
| S066 | S067 | S070 |
| SEC-02 | TC-59 | U03 |
| U04 | X118 | X140 |
| X143 | X156 | |

Os outros 59: **34** ainda faltam de verdade, **20** dependem do dono (DDL em produção, segredo,
decisão de negócio, pessoa real) e **1** ficou incerto pela via somente-leitura. Um dos "fecha
rápido" era o **X095**, e ele foi entregue no mesmo dia (`envio-de-arquivo-no-lugar-da-url-x095.md`).

Exemplo do padrão, conferido à mão: **A11Y-CRM-01** ("faltam 2 aria-labels") estava `PARCIAL`,
mas os dois existem — `ContactDetailPanel.tsx:552` e `ContactNotes.tsx:249`.

#### Segundo lote reverificado (02/12/2026, tarde)

Outros **40 itens** marcados `PARCIAL`/`NÃO IMPLEMENTADO` foram reverificados com a mesma
refutação adversarial: **14 já estavam entregues** (35%) e 26 realmente faltam. Somando com o
primeiro lote, a taxa de documento defasado se mantém entre **31% e 35%** — ou seja, cerca de
**um terço** de tudo que o backlog declara pendente já existe no código.

Os 14 fechados neste lote: OBS-1, FILA-AL, E22, SL-025, X065, X080, A11Y-06, X003, F69, TC-62,
X059, X149, X159, DASH-069. Cada um com a prova no próprio arquivo.

Dois itens do lote são **o mesmo item** sob códigos diferentes (F69 e TC-62, "busca no servidor";
E22 e SL-025, "auto-merge do sync"), o que reforça a correção nº 1 acima.

### Estimativa do que realmente falta

Dos ~877 itens não entregues, aplicando as duas correções **medidas** (17% de duplicatas e 31%
de já-entregues no que resta): sobram de verdade da ordem de **~500 itens distintos** — e, pela
proporção medida nos 85 P1, cerca de **1 em cada 4** depende do dono (DDL em produção, segredo,
decisão de negócio, pessoa real), não de engenharia. A medição foi feita só na faixa P1; estender
a P2/P3 deve mexer no número, e é trabalho de reverificação, não de implementação.

## O gargalo real não é o backlog

Medido no banco oficial em 02/12/2026 (ver `docs/PRONTO_PRODUCAO.md`): **3** mensagens saíram pela
tela do app em 7 dias contra **637** espelhadas do WhatsApp; **0** sessões criadas em 7 dias; **0**
atendente online. O negócio roda no WhatsApp, não no Zapp.

**E isso não é um negócio parado — é o contrário.** Remedido às 16:28 de 02/12, agora pelo marcador
`client_message_id` (o UUID que o front gera; mensagem espelhada não tem):

| medida (7 dias) | valor |
|---|---|
| mensagens no total | **10.465** (~1.500 por dia) |
| de contato | 9.817 |
| de atendente | 648 |
| de atendente **com `client_message_id`** (saiu pela tela) | **3** — a última em 26/11 |
| de atendente **sem** marcador (espelhada do WhatsApp) | **645 — 99,5%** |
| mensagens com status de falha | **0** |

Os dois marcadores independentes (`delivery_post_started_at` no `PRONTO_PRODUCAO.md` e
`client_message_id` aqui) chegam ao mesmo número: **3**. A diferença entre 637 e 645 é só a janela,
medida 1,5 h depois.

Isso muda a leitura de tudo o que está acima. A equipe atende **1.500 mensagens por dia** — o
sistema importa, e o caminho de envio do app **não tem uma única falha registrada em 7 dias**. O
problema não é software quebrado nem backlog: é que **99,5% do atendimento acontece fora do app**.
Enquanto isso não mudar, nenhum item desta pasta move o faturamento, e qualquer métrica que dependa
de ação na tela (sessão, presença, fechamento, fila, outbox do CRM) vai continuar em zero sem que
exista defeito algum.

Isso explica de uma vez os "vazios" que aparecem como defeito: sem conversa fechada na tela não há
`conversation_closures`, sem closure não há fila de sincronismo do CRM, sem vínculo de CRM a
projeção comercial do Talk X fica no default. **Terminar itens de backlog não move o negócio
enquanto ninguém trabalha dentro do app.**

## Uma decisão sua destrava 8 itens

Se o ZAPP pode **gravar** no CRM 360 de terceiros (`pgxfvjmuubtbowutlide`, que o `AGENTS.md`
declara somente leitura): `crm_sync_outbox` tem **481 itens pendentes** esperando isso (o mais
recente é de 07/10, ou seja a fila não anda há quase dois meses), e dele dependem **X036, X037,
X038, X041, X056, X125, X126 e CRM-R2**.

## O que NÃO é defeito (para ninguém "consertar" de novo)

**"0 atendentes online" é ausência de uso, não bug.** O caminho de escrita da presença funciona:
`public.agent_presence` tem 6 linhas de 6 usuários distintos, e a mais recente é de **01/12/2026
14:44**, todas com `offline` gravado corretamente pelo próprio `useAgentPresence` ao sair. Quem
olhar só o número "0 online" vai achar que o heartbeat está quebrado; ele não está.

**DASH-034 ("NPS sem teto de 500") já estava entregue.** A agregação vive na RPC
`public.nps_metrics(p_from timestamptz DEFAULT NULL, p_to timestamptz DEFAULT NULL)` — os dois
argumentos têm `DEFAULT`, então a chamada do front com só `p_from` resolve. `useNPSMetrics` em
`src/hooks/business/useNPSSurveys.ts:43` a usa; o teto de 500 ficou só na LISTA, e o painel diz
"Baseado nas últimas 500 respostas" (`NPSDashboard.tsx:146`). A RPC devolve `total_responses = 0`
hoje porque não há resposta de NPS no período, e o KPI corretamente mostra "sem respostas".

## Defeitos em produção, achados em 02/12 (não estavam no backlog)

Nenhum dos dois aparece como item de pendência, e os dois foram achados olhando o estado real:

1. **Transcrição de áudio morta há 18 dias.** `ai-transcribe-audio` acumulou **5.331 chamadas com
   HTTP 401** desde 14/11 (~600/dia, **zero** transcrições): os dois provedores recusam a
   credencial (`elevenlabs_http_401` e, no fallback, `openrouter_http_401`). Quem chama é o webhook
   do WhatsApp, então **todo áudio de cliente desde 14/11 chegou sem transcrição**. O volume era um
   defeito à parte: a Edge gravava `failed`, que a trava do IA-124 reivindica, então cada evento da
   mesma mensagem pagava a chamada recusada de novo (788 áudios em 7 dias → ~4.200 chamadas).
   Corrigido (estado terminal `unavailable`, o webhook não sobrescreve mais o terminal, e a UI
   deixou de mostrar selo nenhum). **Falta trocar as duas chaves no painel do Supabase — só o dono
   faz isso.** Segue aberto.
2. **`run_queue_rebalance` — RESOLVIDO (reverificado em 12/12/2026).** O diagnóstico de 02/12 (288
   falhas em 24 h, 0 sucessos, de 5 em 5 minutos) estava certo na época: `resolve_contact_guard_actor()`
   levantava `authentication_required` porque na Supabase Cloud o papel `postgres` (dono dos jobs do
   pg_cron) **não é superusuário**, então o ramo "job interno" da guarda nunca disparava. Duas coisas
   ficaram provadas depois: (a) o caminho proposto na **PR #3476** — `EXECUTE 'SET LOCAL ROLE …'`
   dentro de bloco `DO` sobre uma função `SECURITY DEFINER` — **não é executável no Postgres**
   ("cannot set parameter role within security-definer function"), como registra
   `20261207010000_par078_cron_rebalance_observabilidade.sql`; (b) a correção que funciona é
   `20261204240000_run_queue_rebalance_tick.sql`: wrapper `SECURITY INVOKER` que declara o contexto
   `service_role` antes de entrar na função. Produção confirma: job 43 (`run_queue_rebalance`,
   comando `SELECT public.run_queue_rebalance_tick();`) com **288 sucessos e 0 falhas nas últimas
   24 h**, último em `2026-12-12T02:20Z`. A PR #3476 pode ser fechada como obsoleta.

## Como manter este arquivo honesto

Ao fechar um item, atualize a linha `- **Estado**:` do arquivo dele **no mesmo PR do fix** (regra
do `AGENTS.md`). Ao reverificar em lote, registre a prova no próprio item, como foi feito nos
itens marcados `✅ ENTREGUE (reverificado em …)`.

<!-- secao recuperada de main (consolidacao 2026-12-19): ## Dois defeitos VIVOS em produção, achados em 02/12 (não estavam no backlog) -->

Nenhum dos dois aparece como item de pendência, e os dois foram achados olhando o estado real:

1. **Transcrição de áudio morta há 18 dias.** `ai-transcribe-audio` acumulou **5.331 chamadas com
   HTTP 401** desde 14/11 (~600/dia, **zero** transcrições): os dois provedores recusam a
   credencial (`elevenlabs_http_401` e, no fallback, `openrouter_http_401`). Quem chama é o webhook
   do WhatsApp, então **todo áudio de cliente desde 14/11 chegou sem transcrição**. O volume era um
   defeito à parte: a Edge gravava `failed`, que a trava do IA-124 reivindica, então cada evento da
   mesma mensagem pagava a chamada recusada de novo (788 áudios em 7 dias → ~4.200 chamadas).
   Corrigido (estado terminal `unavailable`, o webhook não sobrescreve mais o terminal, e a UI
   deixou de mostrar selo nenhum). **Falta trocar as duas chaves no painel do Supabase — só o dono
   faz isso.**
2. **`run_queue_rebalance` falha em 100% das execuções.** **288 falhas em 24 h, 0 sucessos**, de 5
   em 5 minutos: `resolve_contact_guard_actor()` levanta `authentication_required` porque na
   Supabase Cloud o papel `postgres` (dono dos jobs do pg_cron) **não é superusuário**
   (`pg_roles.rolsuper = false`, conferido), então o ramo "job interno" da guarda nunca vale lá — e
   o replay da CI roda como superusuário, por isso não pegou. Já existe correção pronta de outra
   sessão na **PR #3476** (o comando do job entra pelo ramo service_role, sem afrouxar a guarda).
   Conferido: `postgres` É membro de `service_role`, e a guarda lê o GUC `role`
   (`current_setting('role')`), que `SET LOCAL ROLE` altera. **É migration em produção: espera a
   decisão do dono.**


<!-- secao recuperada de r4034 (consolidacao 2026-12-19): ## Dois defeitos VIVOS em produção, achados em 02/12 (não estavam no backlog) -->

Nenhum dos dois aparece como item de pendência, e os dois foram achados olhando o estado real:

1. **Transcrição de áudio morta há 18 dias.** `ai-transcribe-audio` acumulou **5.331 chamadas com
   HTTP 401** desde 14/11 (~600/dia, **zero** transcrições): os dois provedores recusam a
   credencial (`elevenlabs_http_401` e, no fallback, `openrouter_http_401`). Quem chama é o webhook
   do WhatsApp, então **todo áudio de cliente desde 14/11 chegou sem transcrição**. O volume era um
   defeito à parte: a Edge gravava `failed`, que a trava do IA-124 reivindica, então cada evento da
   mesma mensagem pagava a chamada recusada de novo (788 áudios em 7 dias → ~4.200 chamadas).
   Corrigido (estado terminal `unavailable`, o webhook não sobrescreve mais o terminal, e a UI
   deixou de mostrar selo nenhum). **Falta trocar as duas chaves no painel do Supabase — só o dono
   faz isso.**
2. **`run_queue_rebalance` falha em 100% das execuções.** **288 falhas em 24 h, 0 sucessos**, de 5
   em 5 minutos: `resolve_contact_guard_actor()` levanta `authentication_required` porque na
   Supabase Cloud o papel `postgres` (dono dos jobs do pg_cron) **não é superusuário**
   (`pg_roles.rolsuper = false`, conferido), então o ramo "job interno" da guarda nunca vale lá — e
   o replay da CI roda como superusuário, por isso não pegou. Já existe correção pronta de outra
   sessão na **PR #3476** (o comando do job entra pelo ramo service_role, sem afrouxar a guarda).
   Conferido: `postgres` É membro de `service_role`, e a guarda lê o GUC `role`
   (`current_setting('role')`), que `SET LOCAL ROLE` altera. **É migration em produção: espera a
   decisão do dono.**


<!-- secao recuperada de r4037 (consolidacao 2026-12-19): ## Dois defeitos VIVOS em produção, achados em 02/12 (não estavam no backlog) -->

Nenhum dos dois aparece como item de pendência, e os dois foram achados olhando o estado real:

1. **Transcrição de áudio morta há 18 dias.** `ai-transcribe-audio` acumulou **5.331 chamadas com
   HTTP 401** desde 14/11 (~600/dia, **zero** transcrições): os dois provedores recusam a
   credencial (`elevenlabs_http_401` e, no fallback, `openrouter_http_401`). Quem chama é o webhook
   do WhatsApp, então **todo áudio de cliente desde 14/11 chegou sem transcrição**. O volume era um
   defeito à parte: a Edge gravava `failed`, que a trava do IA-124 reivindica, então cada evento da
   mesma mensagem pagava a chamada recusada de novo (788 áudios em 7 dias → ~4.200 chamadas).
   Corrigido (estado terminal `unavailable`, o webhook não sobrescreve mais o terminal, e a UI
   deixou de mostrar selo nenhum). **Falta trocar as duas chaves no painel do Supabase — só o dono
   faz isso.**
2. **`run_queue_rebalance` falha em 100% das execuções.** **288 falhas em 24 h, 0 sucessos**, de 5
   em 5 minutos: `resolve_contact_guard_actor()` levanta `authentication_required` porque na
   Supabase Cloud o papel `postgres` (dono dos jobs do pg_cron) **não é superusuário**
   (`pg_roles.rolsuper = false`, conferido), então o ramo "job interno" da guarda nunca vale lá — e
   o replay da CI roda como superusuário, por isso não pegou. Já existe correção pronta de outra
   sessão na **PR #3476** (o comando do job entra pelo ramo service_role, sem afrouxar a guarda).
   Conferido: `postgres` É membro de `service_role`, e a guarda lê o GUC `role`
   (`current_setting('role')`), que `SET LOCAL ROLE` altera. **É migration em produção: espera a
   decisão do dono.**


<!-- secao recuperada de r4062 (consolidacao 2026-12-19): ## Dois defeitos VIVOS em produção, achados em 02/12 (não estavam no backlog) -->

Nenhum dos dois aparece como item de pendência, e os dois foram achados olhando o estado real:

1. **Transcrição de áudio morta há 18 dias.** `ai-transcribe-audio` acumulou **5.331 chamadas com
   HTTP 401** desde 14/11 (~600/dia, **zero** transcrições): os dois provedores recusam a
   credencial (`elevenlabs_http_401` e, no fallback, `openrouter_http_401`). Quem chama é o webhook
   do WhatsApp, então **todo áudio de cliente desde 14/11 chegou sem transcrição**. O volume era um
   defeito à parte: a Edge gravava `failed`, que a trava do IA-124 reivindica, então cada evento da
   mesma mensagem pagava a chamada recusada de novo (788 áudios em 7 dias → ~4.200 chamadas).
   Corrigido (estado terminal `unavailable`, o webhook não sobrescreve mais o terminal, e a UI
   deixou de mostrar selo nenhum). **Falta trocar as duas chaves no painel do Supabase — só o dono
   faz isso.**
2. **`run_queue_rebalance` falha em 100% das execuções.** **288 falhas em 24 h, 0 sucessos**, de 5
   em 5 minutos: `resolve_contact_guard_actor()` levanta `authentication_required` porque na
   Supabase Cloud o papel `postgres` (dono dos jobs do pg_cron) **não é superusuário**
   (`pg_roles.rolsuper = false`, conferido), então o ramo "job interno" da guarda nunca vale lá — e
   o replay da CI roda como superusuário, por isso não pegou. Já existe correção pronta de outra
   sessão na **PR #3476** (o comando do job entra pelo ramo service_role, sem afrouxar a guarda).
   Conferido: `postgres` É membro de `service_role`, e a guarda lê o GUC `role`
   (`current_setting('role')`), que `SET LOCAL ROLE` altera. **É migration em produção: espera a
   decisão do dono.**


<!-- secao recuperada de r4073 (consolidacao 2026-12-19): ## Dois defeitos VIVOS em produção, achados em 02/12 (não estavam no backlog) -->

Nenhum dos dois aparece como item de pendência, e os dois foram achados olhando o estado real:

1. **Transcrição de áudio morta há 18 dias.** `ai-transcribe-audio` acumulou **5.331 chamadas com
   HTTP 401** desde 14/11 (~600/dia, **zero** transcrições): os dois provedores recusam a
   credencial (`elevenlabs_http_401` e, no fallback, `openrouter_http_401`). Quem chama é o webhook
   do WhatsApp, então **todo áudio de cliente desde 14/11 chegou sem transcrição**. O volume era um
   defeito à parte: a Edge gravava `failed`, que a trava do IA-124 reivindica, então cada evento da
   mesma mensagem pagava a chamada recusada de novo (788 áudios em 7 dias → ~4.200 chamadas).
   Corrigido (estado terminal `unavailable`, o webhook não sobrescreve mais o terminal, e a UI
   deixou de mostrar selo nenhum). **Falta trocar as duas chaves no painel do Supabase — só o dono
   faz isso.**
2. **`run_queue_rebalance` falha em 100% das execuções.** **288 falhas em 24 h, 0 sucessos**, de 5
   em 5 minutos: `resolve_contact_guard_actor()` levanta `authentication_required` porque na
   Supabase Cloud o papel `postgres` (dono dos jobs do pg_cron) **não é superusuário**
   (`pg_roles.rolsuper = false`, conferido), então o ramo "job interno" da guarda nunca vale lá — e
   o replay da CI roda como superusuário, por isso não pegou. Já existe correção pronta de outra
   sessão na **PR #3476** (o comando do job entra pelo ramo service_role, sem afrouxar a guarda).
   Conferido: `postgres` É membro de `service_role`, e a guarda lê o GUC `role`
   (`current_setting('role')`), que `SET LOCAL ROLE` altera. **É migration em produção: espera a
   decisão do dono.**


<!-- Linhas exclusivas de versoes anteriores, recuperadas de forma que nenhuma fique fora da main (consolidacao 2026-12-19). -->
## Dois defeitos VIVOS em produção, achados em 02/12 (não estavam no backlog)  <!-- main -->
