Especialista: workersql
Refazer deste cartão executado por: senior (area-sql-banco) — a 1ª linha é a EXATA que o PEDIDO ORIGINAL
exige; a área do cartão é banco e a skill de área usada foi `area-sql-banco`.

## Ponto 1 (único) da recusa
Motivo: "diff de 93025 caracteres é grande demais (limite 90000)". Corrigir: "Divida a entrega em cartões
menores e independentes (cada um com seu teste), ou remova do commit arquivos gerados/irrelevantes."

Fiz a opção 1 — a entrega virou a FATIA INDEPENDENTE, com os dois caminhos que o cartão autoriza tocar
(`supabase/migrations/<ts>_sla_open_rows_sweep.sql` e `supabase/tests/`):
- `git diff --name-only dia/2026-10-16...HEAD` → 2 arquivos;
- `git diff --stat dia/2026-10-16...HEAD` → `2 files changed, 687 insertions(+)`;
- `git diff dia/2026-10-16...HEAD | wc -c` → 36743 (era 93025 na entrega recusada; teto 90000);
- por arquivo: migration 17853 + teste 18890.
- `git status --porcelain` → VAZIO (nada fora do commit; os dois pais ficam em `.tmp/pais/`, ignorado pelo `.gitignore`).

Saiu do commit (não é código deste cartão):
 1. `supabase/tests/sla_alert_events_and_preferences.sql` (teste do pai SA1, t_79282d5d) — 24724 chars;
 2. `supabase/tests/sla_resolve_applicable.sql` (teste do pai PB-39, t_787e5033) — 7143 chars;
 3. `.tmp/relato.md` — arquivo gerado que tinha sido commitado por engano (o "arquivo
    gerado/irrelevante" que a recusa cita) — 3303 chars;
 4. as duas MIGRATIONS dos pais (`20261011180337_sla_alert_events_and_preferences.sql`,
    `20261013012747_sla_resolve_applicable.sql`) — 24762 chars: são de outros cartões e ficam nos
    commits deles. Neste workspace elas ficam em `.tmp/pais/` (fora do git) — a prova local foi
    rodada com elas aplicadas no banco local, e tirá-las do disco deixou o `git status` vazio.
- Prova de que os 3 primeiros NÃO estão no HEAD: `git ls-tree --name-only HEAD -- <os três caminhos> | wc -l` → 0.

## Dependência de ordem (declarada, não é código meu)
A varredura chama `resolve_applicable_sla` (PB-39) e `record_sla_alert` / tabela `sla_alert_events`
(SA1); nenhum desses objetos existe em `dia/2026-10-16` nem em `dia/2026-10-15`. Os dois cartões-pai
estão done e têm seus próprios commits (blobs do arquivo, conferidos iguais aos das entregas deles:
SA1 `f0bec49c3cea5d278aa3e1a3db620e69e349a522`, PB-39 `5e9e07562dff54d69b8f675b771b8c16424388e2`).
ESTA fatia entra DEPOIS das duas — ordem decidida pelo coordenador no thread deste cartão ("integrar os
2 pais primeiro e reentregar este refazer sobre a nova base; diff próprio ~33k, dentro do teto").
Se o integrador aplicar esta fatia antes dos pais, o job passa a chamar função inexistente. A prova
abaixo foi rodada no banco local com as duas migrations dos pais aplicadas (elas estão pendentes neste
workspace, fora do commit) — é o mesmo estado da base depois da integração dos pais.

## Prova no banco LOCAL v2-261016021398f4 (papel real, não mock)
Verde (migration aplicada) — `zapp-db-local psql . v2-261016021398f4 < supabase/tests/sla_open_rows_sweep.sql`
→ 0 ERROR, 11 NOTICEs, linha final `TODOS OS CASOS OK`: injúria (o recorte por dia enxerga 0 linhas
vencidas — a de ontem some), C1 (linha de ontem marcada + alerta `breached`), C2/C3/C4 (estouro, aviso e
dentro-do-prazo), C5/C6/C7 (ciclo novo único, atendido fora, resposta `sending` não efetiva),
`updated_at` reescrito só na linha mudada, gatilho `updated_at` (passada seguinte não reescreve C1
estourada nem C4 no prazo — prova por `ctid`), cenário B (resposta no prazo fecha sem estouro e sem
alerta), idempotência (rodar de novo não duplica linha nem alerta) e ACL: `authenticated` e `anon` sem
EXECUTE (42501), `service_role` com EXECUTE.

Vermelho SEM a correção (mesmo teste, banco com o bloco `-- Rollback:` aplicado):
`ERROR: function public.sla_first_response_sweep() does not exist` — depois do NOTICE que demonstra a
injúria. Saída em `.tmp/prova-red.log`.

Mutação (prova que o teste tem dentes): no banco local tirei o filtro da varredura
(`coalesce(first_response_breached,false) = false`) e as guardas do UPDATE do avaliador
(`id = p_open_id AND first_response_at IS NULL AND ...`); o MESMO teste falha:
`ERROR: C1 (ja estourada) foi REESCRITA na passada seguinte (ctid (0,50) -> (0,63))`
(`.tmp/prova-mutacao2.log`). Reapliquei a migration e o teste voltou verde.

## Rollback (executado no banco local)
`hermes-db-migrar supabase/migrations/20261013023000_sla_open_rows_sweep.sql` →
`APLICADA no banco LOCAL 'v2-261016021398f4' (produção não foi tocada)`.
Rodei as 5 linhas do bloco `-- Rollback:` (linhas 11-15 do arquivo: `create or replace function / revoke /
do / drop function / drop function`), RC=0. Antes → depois (medido no banco):
- `register_first_response_internal`: md5 `fb900a631c8bf66d3dc9c23f24887ac0` → `2843000331dfd9999c7275d34eeefbfb`;
  `v_open_id` presente (posição 391) → ausente (0) e o caminho antigo (`on conflict`) de volta (0 → 1407);
  a função restaurada EXECUTA (`select public.register_first_response_internal(id, now())` no banco local,
  sem erro);
- job `sla-first-response-sweep` no pg_cron: 1 → 0;
- `sla_first_response_sweep` / `sla_first_response_evaluate`: existem → dropadas (`to_regprocedure` NULL).
Reaplicando a migration, o md5 do corpo voltou ao valor de antes (`fb900a631c8bf66d3dc9c23f24887ac0`) e o
job voltou: o par migration/rollback é reversível. Diferença conhecida: o corpo restaurado não repete o
`;` final depois do `END` (o `CREATE FUNCTION` passa e a função executa; o resto é idêntico caractere a
caractere).

## Verificação
- `zapp-verify . --rapido` (o comando do CRITÉRIO DE PRONTO) → `VERIFY: VERDE SEM BANCO (319s)`, `OK` em
  dependencias, db_guard, tipos (312s), lint e migrations.
- Tentativa extra com o conjunto ligado (`zapp-verify . v2-261016021398f4 --rapido`): `OK travas` (depois
  de rodar o mesmo passo que o `up` roda, `update cron.job set active = false` — o job nasce ativo pela
  migration, que é o que a produção precisa), `OK tipos/lint/migrations`, mas `banco_local` FALHOU por
  condição do AMBIENTE — a mensagem é `não consegui ler o registro da produção: vale a regra estrita` —
  com as mesmas 324 diferenças estruturais que o próprio `up` já reportava às 08:22 (antes de qualquer
  verify). `grep sweep` nesse log = 0 ocorrências: nem `sla_first_response_sweep` nem
  `sla_first_response_evaluate` aparecem na lista de diferenças.

## Efeito esperado nos percentuais dos painéis (pedido do cartão)
Hoje as linhas de `conversation_sla` nascem só quando alguém responde: o denominador de "primeira
resposta" é só o das conversas JÁ respondidas, então o percentual de estouro fica subestimado e conversa
sem resposta nenhuma não aparece no SLA. Com a varredura, toda conversa com mensagem de cliente pendente
passa a ter linha ABERTA e o estouro entra no vencimento do prazo (não no instante em que o atendente
finalmente responde). Efeito: o denominador cresce (entram as sem resposta), o percentual de "dentro do
prazo" CAI para o valor real, o de estouro SOBE, e o estouro passa a aparecer no tempo certo. Não
afirmei número de produção: contagem de painel só com consulta medida.

## O que NÃO fiz e por quê
- Não reimplementei a regra de prazo nem o alerta dentro da minha migration: o pedido manda usar
  `resolve_applicable_sla` e `record_sla_alert` (uma regra só para medir e alertar).
- Não mexi nos arquivos dos pais nem nos testes deles: são de outros cartões.
- Não rodei E2E/Playwright, preview nem banco remoto: a prova deste cartão é SQL no banco LOCAL com
  papéis reais.

## Juiz barato
- Rodada 1 e 3 pediam "dividir em cartões menores / cada um com seu teste": cumprido nesta versão — a
  entrega é a fatia independente de 2 arquivos (acima), que é a opção 1 da própria recusa.
- Rodada 2 avisava sobre o gatilho BEFORE UPDATE de `updated_at` em `conversation_sla`. Resolvido do jeito
  certo, sem desligar gatilho: o UPDATE do avaliador é preso por `id` + `first_response_at IS NULL` +
  `breached ainda false`, então só a linha realmente mudada é reescrita — e o cartão QUER esse UPDATE (é
  ele que dispara o realtime que `useSLANotifications` escuta). O teste prova por `ctid`, linha a linha,
  com antes/depois (C1 reescrita na 1ª passada; C4 intocada; na passada seguinte nenhuma das duas ganha
  versão nova) e falha quando a guarda é retirada (mutação acima).
