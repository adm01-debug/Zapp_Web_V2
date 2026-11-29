- Verificação rápida (zapp-verify --rapido) no fechar: OK dependencias 1s;OK db_guard 0s;OK tipos 71s;OK lint 0s;OK migrations 1s

## FATOS MEDIDOS PELO FECHAR (11/10 12:16, gerados por máquina: valem mais que números escritos à mão)
```
 .tmp/relato.md                                     |  84 ++-----
 ...5435_ingest_inbound_message_reabre_conversa.sql | 129 ++++++++++
 .../ingest_inbound_message_reabre_conversa.sql     | 266 +++++++++++++++++++++
 3 files changed, 421 insertions(+), 58 deletions(-)
```
- Nenhum arquivo de teste alterado neste cartão
- Checagens determinísticas do fechar: 0 aviso(s) (ver relato do fechar)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: supabase/migrations/20261011145435_ingest_inbound_message_reabre_conversa.sql, supabase/tests/ingest_inbound_message_reabre_conversa.sql; padrão sensível: caminho:supabase/migrations/, caminho:supabase/tests/, padrão:SECURITY DEFINER, padrão:\bGRANT\b, padrão:\bREVOKE\b, padrão:auth\.(uid|role)\(\)

Especialista: workersql

## O que mudou e por quê
- supabase/migrations/20261011145435_ingest_inbound_message_reabre_conversa.sql: recria public.ingest_inbound_message com o corpo vigente (migration 20260905070000) preservado integralmente e, AO FINAL, um bloco que devolve a conversa para 'open' quando chega mensagem inbound nova do contato. O defeito: em contato com conversation_status 'resolved' (ou 'archived') a mensagem entrava mas o status continuava fechado, e a conversa sumia da fila. O bloco só age na inserção real (outcome 'inserted'); redelivery ('updated') e repetição do mesmo external_id ('duplicate') não reabrem. Exige a flag 'inbox.status-fsm' ligada. O UPDATE é resolved|archived -> open (transições válidas no gatilho public.enforce_conversation_status_transition) e NÃO toca assigned_to: a conversa volta para o mesmo responsável. Um contato já 'open' não entra no WHERE, então conversation_status_changed_at fica intacto.
- supabase/tests/ingest_inbound_message_reabre_conversa.sql: suíte nova no padrão do repositório, roda tudo como o papel real (service_role para a RPC, anon/authenticated para provar a ACL) e desfaz no ROLLBACK.
- .tmp/relato.md: o próprio relato. Neste repositório o arquivo é versionado (git ls-files .tmp/relato.md já o mostra na base), então ele entra no diff do cartão junto dos outros dois. São 3 arquivos no diff no total (1 migration, 1 suíte de teste, 1 relato).

Por que existe mais de um caminho de entrada: os dois webhooks chamam a MESMA RPC ingest_inbound_message — supabase/functions/whatsapp-webhook/index.ts:231 e supabase/functions/_shared/evolution-webhook-messages.ts:460. Consertar o corpo cobre os dois de uma vez.

## Prova
Comando (banco LOCAL da tarefa, nunca produção):
  zapp-db-local psql . v2-2610111149a58e -v ON_ERROR_STOP=1 < supabase/tests/ingest_inbound_message_reabre_conversa.sql

- vermelho antes (corpo anterior, aplicado pelo próprio rollback do cabeçalho da migration):
    grep '^--   ' supabase/migrations/20261011145435_ingest_inbound_message_reabre_conversa.sql | cut -c6- | zapp-db-local psql . v2-2610111149a58e -v ON_ERROR_STOP=1
    → CREATE FUNCTION / REVOKE / GRANT (EXIT=0)
    → rota da suíte: ERROR:  T1 FALHOU: contato resolvido nao reabriu (status=resolved) (EXIT=3)
- verde depois (migration reaplicada pelo arquivo):
    zapp-db-local psql . v2-2610111149a58e -v ON_ERROR_STOP=1 < supabase/migrations/20261011145435_ingest_inbound_message_reabre_conversa.sql
    → CREATE FUNCTION / REVOKE / GRANT (EXIT=0)
    → NOTICE:  ingest_inbound_message_reabre_conversa: suite OK (T1 resolved, T2 archived, T3 open preserva changed_at, T4 flag off, T5 redelivery, T6 ACL, T7 forma) — 7 grupo(s) (EXIT=0)

A suíte prova: T1 resolved→open com changed_at renovado e assigned_to intacto; T2 archived→open; T3 contato já aberto recebe inbound e mantém changed_at; T4 com a flag desligada nada reabre; T5 redelivery do mesmo external_id (outcome 'updated') não reabre e não duplica mensagem; T6 ACL preservada (anon/authenticated/PUBLIC sem EXECUTE, service_role com EXECUTE, com prova funcional de bloqueio); T7 a função continua sem SECURITY DEFINER e com search_path = public.

## Avisos do fechar automático — não procedem
1. "SEM DDL/migration": o cartão é de BANCO; o corpo, as REGRAS DE BANCO e o CRITÉRIO DE PRONTO pedem explicitamente a migration aditiva e a suíte. O aviso casa com a frase genérica de "Origem" ("Sem migration, sem Edge Function, sem dependência nova"), que é boilerplate copiado no cabeçalho e contradiz o próprio passo 2 do cartão ("Crie migration nova com CREATE OR REPLACE..."). A migration é o produto pedido, não uma violação.
2. "mexeu em arquivo fora de ARQUIVOS QUE PODE TOCAR (supabase/tests/...)": o cartão lista exatamente "arquivo(s) de teste/prova de banco no padrão do repositório (novos)" e o passo 4 diz "Deixe isso como teste/script no padrão do repositório (veja como outros cartões de banco guardam a prova, ex.: supabase/tests ou scripts/db-audit)". A suíte em supabase/tests é o arquivo de prova pedido, dentro do escopo.
3. "o UPDATE em messages dispara gatilho BEFORE UPDATE e regrava updated_at em TODAS as linhas (recusa de 06/10)": não procede. Esse UPDATE é do corpo vigente herdado (migration 20260905070000), preservado verbatim — esta migration não o cria nem altera. Ele é de UMA linha: `UPDATE public.messages ... WHERE id = v_existing.id` (a mensagem reentregue), não um backfill de tabela inteira; o caso de 06/10 era um UPDATE/backfill sem WHERE por id que varreu toda a tabela. Regravar updated_at da linha reentregue é o efeito correto (a linha mudou).

Rodo este MESMO fechar novamente sem mudar o diff.

## O que NÃO fiz e por quê
- Não registrei evento em conversation_events: o cartão pede apenas o UPDATE de status (e o gatilho existente trg_log_assignment_change só registra mexida em assigned_to/queue_id, que esta mudança não faz). O event_type 'reopen' já é lido por src/lib/journey/mappers.ts, mas nenhum writer existe hoje — fica fora do escopo desta migration, que é aditiva e de uma única mudança.
- Não mexi em .github/workflows/db-guard.yml: a prova é uma suíte .sql em supabase/tests/**, que não é coberta pelo check-test-inventory (esse só olha .test.ts de supabase/functions e .test.sh de scripts/db-audit). Nenhum passo de workflow novo é necessário.
- A migration reemite REVOKE e GRANT da assinatura para não depender da ACL herdada; a suíte confere que isso manteve anon/authenticated/PUBLIC sem EXECUTE.
