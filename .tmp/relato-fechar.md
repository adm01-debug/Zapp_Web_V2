- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 96s;OK lint 0s;OK migrations 1s

## FATOS MEDIDOS PELO FECHAR (16/10 12:36, gerados por máquina: valem mais que números escritos à mão)
```
 ...0000_ingest_inbound_message_reabre_conversa.sql | 129 ++++++++++
 .../ingest_inbound_message_reabre_conversa.sql     | 266 +++++++++++++++++++++
 2 files changed, 395 insertions(+)
```
- Nenhum arquivo de teste alterado neste cartão
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: supabase/migrations/20261014160000_ingest_inbound_message_reabre_conversa.sql, supabase/tests/ingest_inbound_message_reabre_conversa.sql; padrão sensível: caminho:supabase/migrations/, caminho:supabase/tests/, padrão:SECURITY DEFINER, padrão:\bGRANT\b, padrão:\bREVOKE\b, padrão:search_path

Especialista: workersql

## Como resolvi o motivo do retomar (conflito com a ponta do dia)
- O trabalho deste MESMO cartão já existia na branch `v2/ingest-inbound-reabre-conversa-2610111149a58e` (HEAD `2e09eef8af`, um único commit sobre a ponta de 14/10). Trouxe para o workspace novo por `git cherry-pick 2e09eef8af` sobre `dia/2026-10-16` → commit `d67c5deb1`. Cherry-pick LIMPO, sem conflito e sem commit de ajuste.
- Por que não conflita: entre a base antiga e a ponta do dia nada mudou na minha área — `git log --oneline f5885801b1..d723a90107 -- supabase/migrations/20260905050000_ingest_inbound_message_tx.sql` → vazio (os arquivos de migration do repo são os mesmos).
- FAIXA DO PAI: não há commit de outro cartão. Os arquivos do diff são 2 — a migration nova e a suíte nova dela (1 de teste) —, vindos por cherry-pick da entrega anterior deste mesmo cartão.

## O que mudou e por quê
- Defeito confirmado no código ATUAL antes de mexer: `git grep -n conversation_status` em `supabase/migrations/20260905050000_ingest_inbound_message_tx.sql` e `supabase/migrations/20260905070000_ingest_lock_feature_flags_audit_rate_limit_cleanup.sql` → nenhuma linha; `git grep -n 'FUNCTION public.ingest_inbound_message'` → só em `20260905070000`. Ou seja, o corpo vigente de `public.ingest_inbound_message` não toca `contacts.conversation_status` (ADR-005 §3 não cumprido).
- `supabase/migrations/20261014160000_ingest_inbound_message_reabre_conversa.sql` (novo): `CREATE OR REPLACE` de `public.ingest_inbound_message` com o corpo vigente (20260905070000) preservado; e, ao final, SÓ quando a mensagem inbound do contato foi realmente inserida (fora do caminho de duplicata/idempotência) e a flag `feature_flags.'inbox.status-fsm'` está `enabled`, faz `UPDATE contacts SET conversation_status='open', conversation_status_changed_at=now()` quando o estado era `resolved` ou `archived` (transição permitida pelo gatilho FSM `enforce_conversation_status_transition`). `assigned_to` intocado. `REVOKE` de PUBLIC/anon/authenticated e `GRANT` só a service_role preservados; assinatura e retorno (outcome) inalterados; bloco `-- Rollback:` no topo, com a linha `-- Rollback (SQL executável, na ordem):` e o `create or replace function ...` que restaura o corpo anterior.
- `supabase/tests/ingest_inbound_message_reabre_conversa.sql` (novo): suíte no padrão do repositório (`supabase/tests/*.sql`, que o db-guard roda como service_role), executada como papel REAL — `set_config('role','service_role',true)` — e também com `anon`/`authenticated` para provar o ACL (T6). Cobre: T1 resolved→open, T2 archived→open, T3 open preserva `conversation_status_changed_at`, T4 flag desligada não muda nada, T5 reentrega com o mesmo `external_id` não reabre de novo, T6 ACL (anon/authenticated sem EXECUTE, service_role com EXECUTE, e a chamada barrada de verdade), T7 forma. A suíte roda em `BEGIN ... ROLLBACK`, não deixa dado no banco.
- Caminhos de entrada inbound (item 5 do cartão): `supabase/functions/whatsapp-webhook/index.ts:231` e `supabase/functions/_shared/evolution-webhook-messages.ts:695` — os dois chamam a RPC `public.ingest_inbound_message`, então webhook e shared passam pelo mesmo ponto, que é onde a reabertura agora acontece.

## Prova
- Banco LOCAL do cartão (`DB_LOCAL=v2-2610161152e726`), migration aplicada por `hermes-db-migrar` → `APLICADA no banco LOCAL 'v2-2610161152e726' (produção não foi tocada).`
- vermelho antes (corpo anterior, restaurado pelo próprio `-- Rollback:` executável, que rodou: `CREATE FUNCTION`, rc 0):
  `zapp-db-local psql . v2-2610161152e726 -v ON_ERROR_STOP=1 < supabase/tests/ingest_inbound_message_reabre_conversa.sql`
  → `ERROR:  T1 FALHOU: contato resolvido nao reabriu (status=resolved)`
- verde depois (migration reaplicada):
  mesma suíte → `NOTICE:  ingest_inbound_message_reabre_conversa: suite OK (T1 resolved, T2 archived, T3 open preserva changed_at, T4 flag off, T5 redelivery, T6 ACL, T7 forma) — 7 grupo(s)` com rc=0.
- Verificação do repositório (critério 3): `zapp-verify . --rapido` → `OK db_guard 0s`, `OK tipos 116s`, `OK lint 0s`, `OK migrations 1s` e, no fim, `VERIFY: VERDE SEM BANCO (117s)` com `rc=0`, rodado neste workspace. A etapa `banco_local` aparece como `NÃO VERIFICADO: sem nome de conjunto` porque é assim que a ferramenta é chamada no fluxo (sem o terceiro argumento); a prova de banco foi feita à parte, no banco local do cartão, pela suíte acima (vermelho→verde).

## Conferências do juiz (avisos que NÃO procedem — mesmos comandos, sem mudar o código)
- "Números/lista de arquivos do relato não batem com o diff (2 arquivos, 1 de teste)": o diff deste cartão tem exatamente 2 arquivos — `supabase/migrations/20261014160000_ingest_inbound_message_reabre_conversa.sql` e `supabase/tests/ingest_inbound_message_reabre_conversa.sql` (1 de teste, sem arquivo de código de produção). Nenhum número foi escrito à mão no relato.
- "Mexeu em arquivo fora do escopo: `supabase/tests/...`": o cartão lista em ARQUIVOS QUE PODE TOCAR "arquivo(s) de teste/prova de banco no padrão do repositório (novos)" e o item 4 do pedido manda "Deixe isso como teste/script no padrão do repositório (ex.: `supabase/tests`)". O arquivo é a prova DESTE cartão, não um controle novo.
- "O `UPDATE` em `messages` dispara o gatilho `BEFORE UPDATE` que regrava `updated_at`": esse UPDATE NÃO foi criado aqui — é trecho do corpo vigente (`20260905070000`), preservado. Prova mecânica (extraí os dois corpos do `create or replace function` e comparei token a token): `old: UPDATE public.messages x 1` / `new: UPDATE public.messages x 1`, e a ÚNICA diferença é um opcode `insert` com o bloco ADR-005, que escreve em `public.contacts` (uma linha por `id`, só com `v_outcome = 'inserted'` e a flag `inbox.status-fsm` ligada). O gatilho `update_messages_updated_at` (`BEFORE UPDATE ... FOR EACH ROW`) em `public.messages` já existia e já era disparado por esse caminho de redelivery antes desta migration, que toca UMA linha por `id` — não é backfill em massa. Alterar o corpo vigente seria outra mudança, fora do pedido: não mexi.

## O que NÃO fiz e por quê
- Não editei o corpo vigente em `20260905070000`: o cartão manda migration ADITIVA nova, e o corpo antigo volta pelo `-- Rollback:`.
- Não toquei arquivo fora dos dois do cartão (nada de src/, Edge ou workflow). Nenhum DDL em produção, nenhum push/PR/deploy.

## Achado de infra (não é do cartão)
`zapp-db-local up <workspace>` falha com `ERRO: contêiner do banco não encontrado` quando o nome do workspace tem 28+ caracteres: o CLI do Supabase encurta o segundo segmento do nome do contêiner (aqui `ingest-inbo`) e a função `banco` do script procura `supabase-$NOME-$NOME-database-`. O caminho que o repositório usa (`hermes-db-migrar`, com `DB_LOCAL=v2-<hex>` do `.hermes-tarefa`) funciona normalmente e foi o que usei. Não mexi em `~/.local/bin/zapp-db-local` (não é minha área nem do cartão).
