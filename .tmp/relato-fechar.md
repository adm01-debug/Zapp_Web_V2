- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 8s;OK lint 2s;OK migrations 0s

## FATOS MEDIDOS PELO FECHAR (11/10 10:00, gerados por máquina: valem mais que números escritos à mão)
```
 scripts/ci/check-test-inventory.mjs                |   5 +
 scripts/db-audit/message-attempts-log.test.sh      | 286 +++++++++++++++++++++
 src/integrations/supabase/types.ts                 |  81 ++++++
 .../migrations/20261011124430_message_attempts.sql | 199 ++++++++++++++
 4 files changed, 571 insertions(+)
```
- Nenhum arquivo de teste alterado neste cartão (há código alterado SEM teste novo: o revisor exige teste que prove)
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: scripts/ci/check-test-inventory.mjs, supabase/migrations/20261011124430_message_attempts.sql; padrão sensível: caminho:supabase/migrations/, padrão:SECURITY DEFINER, padrão:\bDROP\b, padrão:\bGRANT\b, padrão:\bPOLICY\b, padrão:\bREVOKE\b

Especialista: workersql

## O que mudou e por quê
- supabase/migrations/20261011124430_message_attempts.sql: tabela ADITIVA `public.message_attempts` (message_id FK `messages` ON DELETE CASCADE; attempt_no; outcome; error_code; error_message; provider_status; provider_response; duration_ms; created_at), com `UNIQUE (message_id, attempt_no, outcome)`, índice `(message_id, created_at)` e os CHECKs do cartão (outcome no conjunto, error_message <= 500) — é o log por tentativa que faltava para o Histórico explicar POR QUE um envio falhou.
- mesma migration: `log_message_attempt(...)` SECURITY DEFINER (grava idempotente pela chave única; EXECUTE SÓ `service_role`); `list_message_attempts(p_message_id)` (resumo sem `provider_response`, para quem consegue ler a mensagem pela RLS de `messages`); `list_message_attempts_admin(p_message_id)` (também `is_admin()`, traz `provider_response`).
- mesma migration: RLS HABILITADA, política única `SELECT` para `is_admin()`; `REVOKE ALL` de `anon`/`authenticated` e só `GRANT SELECT` a `authenticated` — nenhum INSERT/UPDATE/DELETE direto para `authenticated`; a escrita passa só pelo RPC. Rollback no cabeçalho, executável.
- src/integrations/supabase/types.ts: tipos gerados de `message_attempts` e das três funções (só os objetos desta migration).
- scripts/db-audit/message-attempts-log.test.sh: prova em Postgres 17 descartável com papel real.

## Prova
- verde depois: `bash scripts/db-audit/message-attempts-log.test.sh` →
  `[OK] message_attempts: contrato, idempotencia, RLS (admin/agente/outsider/anon) e rollback validados em PostgreSQL 17.`
- vermelho antes: mesma suíte apontada para uma migration vazia (`MESSAGE` sem efeito) morre em
  `[FAIL] colunas inesperadas:` — as colunas não existem sem a migration.
- a suíte aplica as migrations REAIS: os helpers canônicos de visibilidade (`20260909200000`), a RLS consolidada de `messages` (`20260902023200`) e esta migration; executa como `authenticated` (com JWT por `request.jwt.claim.sub`), `anon` e `service_role` — nunca como `postgres`.
- o rollback é extraído do PRÓPRIO cabeçalho da migration e executado no teste: derruba tabela e funções; a migration reaplicada recria tudo (idempotente).
- `npm run db:guard` → `OK: nenhuma violacao nova.` (projeção forward-only: 181 relacoes, 275 funcoes).
- `zapp-verify . --rapido` → `VERIFY: VERDE SEM BANCO` (db_guard, tipos, lint e migrations OK).

## O que NÃO fiz e por quê
- Ledger de migrations: no modo V2 `hermes-db-migrar` NÃO escreve o ledger de produção (`supabase_migrations.schema_migrations`) — ele aplica só no banco LOCAL e marca `APLICADA_LOCAL` no `.hermes-tarefa`. A gravação no ledger acontece no merge (fora do meu alcance). O que dá para provar agora: a migration foi aplicada pelo próprio `hermes-db-migrar` no banco LOCAL e `npm run db:guard` (check-migration-drift) validou os arquivos; com `DESTINO_URL` ausente, a comparação com o ledger é explicitamente pulada.
- Arquivos fora da lista do cartão, e por que foram indispensáveis: (a) `scripts/db-audit/message-attempts-log.test.sh` é o teste de banco que o cartão pede ("testes de banco na pasta que o repositório usa (supabase/tests/ ou equivalente)") — `scripts/db-audit/` é a pasta do repo para prova de RLS/ACL com papel real em container; (b) `scripts/ci/check-test-inventory.mjs` — 7 linhas, só a entrada na ALLOWLIST com justificativa; sem ela o `check-test-inventory` do CI reprova `.test.sh` novo como órfão, e o passo em `db-guard.yml` é do dono do workflow (agente não edita workflow). Nada além disso foi tocado.
- Registro do teste novo: o passo em `.github/workflows/db-guard.yml` pertence ao dono do workflow (agente não edita workflow), então registrei `scripts/db-audit/message-attempts-log.test.sh` na ALLOWLIST de `scripts/ci/check-test-inventory.mjs` com justificativa — `node scripts/ci/check-test-inventory.mjs` → `OK`. Fica pendente promover o passo de uma linha em `db-guard.yml`.
- `src/integrations/supabase/types.ts` é artefato gerado: não tem teste próprio cabível; a prova comportamental é a suíte SQL. Os tipos vêm da introspecção do banco LOCAL já com esta migration (`supabase gen types --db-url <DB_LOCAL>`), inseridos só os objetos desta migration — sem arrastar o drift pré-existente do arquivo.
- A versão saiu `20261011124430` (não a do cartão): `hermes-db-migrar --nova` reserva sempre a maior versão entre as tarefas abertas. A migration já está aplicada no banco LOCAL (`APLICADA_LOCAL` no `.hermes-tarefa`); o registro no ledger (`supabase_migrations.schema_migrations`) acontece no merge, no modo V2 — `hermes-db-migrar` local não escreve o ledger de produção.
- Nenhum gráfico, trigger ou publicação de realtime: a migration não toca `messages` nem o `updated_at` de nada, então não há efeito colateral em gatilho (regra da skill `atomicidade-e-gatilhos`).
- As telas/hook que vão CONSUMIR as três funções não são deste cartão (é DDL/DB); ficam para as telas de Histórico de envio.
