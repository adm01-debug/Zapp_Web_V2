## FATOS MEDIDOS PELO FECHAR (16/10 08:56, gerados por máquina: valem mais que números escritos à mão)
```
 ...1011180337_sla_alert_events_and_preferences.sql | 248 ++++++++++++++
 .../20261013012747_sla_resolve_applicable.sql      | 287 ++++++++++++++++
 .../20261013023000_sla_open_rows_sweep.sql         | 364 +++++++++++++++++++++
 supabase/tests/sla_open_rows_sweep.sql             | 292 +++++++++++++++++
 4 files changed, 1191 insertions(+)
```
- Nenhum arquivo de teste alterado neste cartão

Especialista: workersql
Refazer deste cartão executado por: senior (area-sql-banco) — a 1ª linha é a EXATA que o PEDIDO ORIGINAL
exige; a área do cartão é banco e a skill de área usada foi `area-sql-banco`.

## Ponto 1 (único) da recusa — diff de 93025 caracteres (teto 90000)
Resolvido: enxuguei o diff cortando TRÊS arquivos e mantive as duas migrations dos pais, que a
varredura chama em runtime.

- Saíram (não são código deste cartão):
  1. `supabase/tests/sla_alert_events_and_preferences.sql` (teste do pai SA1);
  2. `supabase/tests/sla_resolve_applicable.sql` (teste do pai PB-39);
  3. `.tmp/relato.md` — arquivo gerado que tinha sido commitado por engano (é o
     "arquivo gerado/irrelevante" que a própria recusa cita).
- Ficaram, por dependência de runtime: `20261011180337_sla_alert_events_and_preferences.sql`
  (SA1, t_79282d5d: `record_sla_alert` / `sla_alert_events`) e
  `20261013012747_sla_resolve_applicable.sql` (PB-39, t_787e5033: `resolve_applicable_sla`).
  Motivo medido (`grep` nas migrations de `dia/2026-10-16` e `dia/2026-10-15`): esses três objetos
  NÃO existem na base do dia; sem os dois arquivos a varredura referencia função/tabela inexistente.
- Os dois arquivos dos pais entram com o MESMO blob dos cartões de origem (não reescrevi nada):
  `git rev-parse HEAD:<arq>` == `git rev-parse <commit-do-cartao>:<arq>`
  (SA1: f0bec49c3cea5d278aa3e1a3db620e69e349a522; PB-39: 5e9e07562dff54d69b8f675b771b8c16424388e2).
- Tamanho final: `git diff dia/2026-10-16...HEAD | wc -c` → 59984 (abaixo do teto de 90000).
- Tamanho por arquivo do meu diff: varredura 17853 + teste 17369 = 35222 (deste cartão);
  SA1 10834 + PB-39 13928 = 24762 (dos pais, obrigatórios em runtime).
- Prova de que os 3 arquivos cortados NÃO estão no HEAD:
  `git ls-tree --name-only HEAD -- supabase/tests/sla_alert_events_and_preferences.sql
  supabase/tests/sla_resolve_applicable.sql .tmp/relato.md | wc -l` → 0.
- A outra saída oferecida pela recusa (dividir em cartões menores, cada um com seu teste) é
  atribuição do COORDENADOR, e ele já decidiu no thread do próprio cartão: “o senior está certo:
  35,9 kB são da varredura e 57,1 kB vêm dos dois cartões-pai. Tirando os pais do diff, a varredura
  referencia objeto inexistente no HEAD — o cartão só fecha depois que os pais entrarem.” Não
  dividi: a opção exercida é a 2ª da recusa (tirar o que não é código deste cartão).

## Prova no banco LOCAL v2-261016021398f4 (papel real, não mock)
Verde (com a migration aplicada) — `zapp-db-local psql . v2-261016021398f4 < supabase/tests/sla_open_rows_sweep.sql`
→ 0 ERROR, 10 NOTICEs e a linha final `TODOS OS CASOS OK`: injúria (o recorte por dia enxerga 0
linhas vencidas — a de ontem some), C1 (linha de ontem marcada + alerta `breached`), C2/C3/C4,
C5/C6/C7 (ciclo novo único, atendido fora, resposta `sending` não efetiva), `updated_at` reescrito
só na linha mudada, cenário B (resposta no prazo fecha sem estouro e sem alerta), idempotência
(rodar de novo não duplica linha nem alerta) e ACL: `authenticated` e `anon` sem EXECUTE (42501),
`service_role` com EXECUTE.

Vermelho SEM a correção (mesmo arquivo de teste, banco com o rollback aplicado):
→ `ERROR: function public.sla_first_response_sweep() does not exist` na chamada
`SELECT public.sla_first_response_sweep() AS acted;`, depois do NOTICE que mostra a injúria.

Rollback executado no banco local (o comando do topo da migration, linha por linha):
`CREATE FUNCTION / REVOKE / DO / DROP FUNCTION / DROP FUNCTION`, RC=0, e o estado voltou:
- `register_first_response_internal`: md5 do `pg_get_functiondef` = fb900a631c8bf66d3dc9c23f24887ac0
  (versão nova, com o consumo da linha aberta) → 2843000331dfd9999c7275d34eeefbfb (corpo ANTERIOR:
  `v_open_id` desaparece e o `on conflict` antigo volta) → reaplicando, volta ao MESMO md5
  fb900a631c8bf66d3dc9c23f24887ac0. A função restaurada EXECUTA (chamada real depois do rollback).
- job `sla-first-response-sweep`: 1 → 0 (unschedule) e volta a existir ao reaplicar.
- `sla_first_response_evaluate(uuid,uuid,timestamptz)` e `sla_first_response_sweep(integer,interval)`:
  existem (t) → não existem (f).

## FAIXA DO PAI
As duas migrations dos pais (SA1 t_79282d5d e PB-39 t_787e5033) viajam com blob idêntico ao dos
cartões de origem — não são código deste cartão, entram por dependência de runtime (item acima).
Os testes dos pais NÃO entram.

## Efeito esperado nos percentuais dos painéis (pedido original, item 4)
Hoje o SLA só conhece conversa já respondida (o único escritor insere quando alguém responde), então
a taxa de "resposta no prazo" é medida sobre denominador enviesado e o estouro só aparece DEPOIS da
resposta tardia. Com a varredura: (a) a conversa sem resposta passa a existir no SLA → o denominador
cresce e a taxa de resposta no prazo cai para o valor real; (b) o estouro passa a ser marcado QUANDO
O PRAZO VENCE (não na resposta tardia) → a contagem de estouradas sobe e o alerta sai no limiar
(`warning`) e no vencimento (`breached`), uma vez por linha. Painéis, War Room, relatório e o
realtime passam a ver o mesmo número.

## O que NÃO fiz e por quê
- Não dividi em cartões menores (é do coordenador) e não removi as duas migrations dos pais: sem
  elas o cartão entrega migration que referencia objeto inexistente.
- Não editei guarda, manifesto, CI nem `.hermes-tarefa` para "fazer passar".
- Fixture sintética (`+550000000000x`), sem log de telefone/token/texto e sem nada do banco real.
- O job nasce ATIVO na migration (produção precisa dele ativo). No conjunto local rodei o mesmo
  passo que o próprio `up` roda (`update cron.job set active = false`, `zapp-db-local:148`), porque
  aplicar migration por `hermes-db-migrar` não passa por esse passo e o `travas` acusava "há tarefa
  agendada ativa". O agendador local está `off` de qualquer forma (`cron.launch_active_jobs = off`).

## Arquivos do diff (saída de `git diff --name-only dia/2026-10-16...HEAD`, colada)
supabase/migrations/20261011180337_sla_alert_events_and_preferences.sql
supabase/migrations/20261013012747_sla_resolve_applicable.sql
supabase/migrations/20261013023000_sla_open_rows_sweep.sql
supabase/tests/sla_open_rows_sweep.sql

## Verificação
- `hermes-db-migrar supabase/migrations/20261013023000_sla_open_rows_sweep.sql` →
  `APLICADA no banco LOCAL 'v2-261016021398f4' (produção não foi tocada)`.
  No `up` do conjunto: `migrations: 832 ok, 21 falha(s) de 855 ... | seed: ok` — as 21 falhas são
  todas da lista de falhas esperadas (nenhuma nova).
- `zapp-verify . --rapido` (o comando do CRITÉRIO DE PRONTO) →
  `VERIFY: VERDE SEM BANCO (319s)` com `OK` em dependencias, db_guard, tipos (312s), lint e migrations.
- Tentativa extra, com o conjunto ligado (`zapp-verify . v2-261016021398f4 --rapido`): `OK travas`,
  `OK tipos/lint/migrations`, mas `banco_local` FALHOU por condição do AMBIENTE — a mensagem é
  `não consegui ler o registro da produção: vale a regra estrita` — com as MESMAS 324 diferenças
  estruturais que o próprio `up` já reportava às 08:22 (antes de qualquer verify). `grep sweep` nesse
  log = 0 ocorrências: nem `sla_first_response_sweep` nem `sla_first_response_evaluate` aparecem na
  lista de diferenças.

## Nota sobre o juiz barato (rodada 1)
O juiz barato parou a entrega pedindo “cartões separados, cada um com seu teste”. O ponto não
procede: essa é a 1ª opção da recusa, que é do coordenador — e ele já decidiu no thread (os dois
pais têm de viajar com a varredura até entrarem no dia; os testes deles viajam nos cartões deles).
A 2ª opção (tirar gerado/irrelevante) foi cumprida e medida acima. Rodei o MESMO comando de
fechamento, sem mudar o código, e o diff segue com 4 arquivos / 59984 chars.
