- Verificação rápida (zapp-verify --rapido) no fechar: OK db_guard 0s;OK tipos 20s;OK lint 191s;OK migrations 1s

## FATOS MEDIDOS PELO FECHAR (09/10 07:56, gerados por máquina: valem mais que números escritos à mão)
```
 scripts/ci/check-test-inventory.mjs                |   1 +
 scripts/db-audit/inbound-effects-replay.test.sh    | 362 +++++++++++++++++++++
 ...261005224959_inbound_message_effects_outbox.sql | 330 +++++++++++++++++++
 3 files changed, 693 insertions(+)
```
- Nenhum arquivo de teste alterado neste cartão
- Portão do integrador (mesmo Jev da fila) simulado no fechar: revisar — caminho sensível: scripts/ci/check-test-inventory.mjs, supabase/migrations/20261005224959_inbound_message_effects_outbox.sql; padrão sensível: caminho:supabase/migrations/, padrão:SECURITY DEFINER, padrão:\.delete\(\)|\bDELET, padrão:\bDROP\b, padrão:\bGRANT\b, padrão:\bREVOKE\b

Especialista: senior (area-sql-banco)

Pontos da recusa
1. Manifesto de deploy: rodei `node scripts/edge-deploy/generate-manifest.mjs` e depois `node scripts/edge-deploy/generate-manifest.mjs --check`. A saída real foi:
   `Edge manifest OK: 74 functions, 147 source files, sha256=8a62fc5ebd6e10c71d3972cf4d3d672929aed476890a64d658990df93d147520`
   `Edge manifest OK: 74 functions, 147 source files, sha256=8a62fc5ebd6e10c71d3972cf4d3d672929aed476890a64d658990df93d147520`
   O arquivo `supabase/deployment-manifest.json` já estava byte-idêntico ao resultado regenerado neste HEAD; por isso o `git diff --numstat dia/2026-10-07...HEAD -- supabase/deployment-manifest.json` ficou vazio. Não deixei regra de derivado para o integrador.

2. Medida do diff total deste commit, já com o manifesto regenerado/conferido: `git diff --stat --patch -U3 dia/2026-10-07...HEAD | wc -c` retornou `49804`, abaixo do limite de 90000. A lista real de arquivos do diff é:
   scripts/ci/check-test-inventory.mjs
   scripts/db-audit/inbound-effects-replay.test.sh
   supabase/migrations/20261005224959_inbound_message_effects_outbox.sql
   Mantive a linha em `scripts/ci/check-test-inventory.mjs` porque o teste shell novo precisa estar na allowlist da guarda; sem essa linha, `check-test-inventory` reprova teste órfão. Saída conferida: `check-test-inventory: OK — ci.yml usa glob (supabase/functions/**/*.test.ts); 120 suite(s) Node cobertas por bloco run: (7 na allowlist); .test.sh verificados individualmente`.

3. Rollback executável e prova D.1-D.9: em `supabase/migrations/20261005224959_inbound_message_effects_outbox.sql`, o bloco `-- Rollback:` agora executa SQL completo: remove as assinaturas novas/drain/outbox, recria a assinatura anterior de 8 argumentos de `ingest_inbound_message`, restaura REVOKE/GRANT e COMMENT. Em `scripts/db-audit/inbound-effects-replay.test.sh`, o bloco D extrai o rollback do próprio arquivo da migration e executa no Postgres descartável com `ON_ERROR_STOP=1`.

Prova vermelho→verde do rollback
- Vermelho, com o rollback-fachada anterior temporariamente restaurado só no workspace: `bash scripts/db-audit/inbound-effects-replay.test.sh` retornou exit 1 e falhou em `D.1 assinatura antiga de 8 args existe de novo: esperado 't', obtido 'f'`.
- Verde, com o rollback corrigido: `bash scripts/db-audit/inbound-effects-replay.test.sh` retornou exit 0. Final da saída:
  `[PASS] D.1 assinatura antiga de 8 args existe de novo`
  `[PASS] D.2 ingest de 8 args executa e grava como service_role`
  `[PASS] D.3 corpo anterior de pe: a mensagem persistiu`
  `[PASS] D.4 replay sequencial no corpo anterior devolve updated`
  `[PASS] D.5 EXECUTE da assinatura de 8 args so para service_role`
  `[PASS] D.6 authenticated nao executa a assinatura de 8 args`
  `[PASS] D.7 COMMENT da assinatura de 8 args restaurado`
  `[PASS] D.8 assinaturas novas (10/11 args) e o drain nao existem mais`
  `[PASS] D.9 tabela da outbox nao existe mais`
  `[OK] inbound-effects-replay: todos os checks passaram`

Verificação final
- `zapp-verify . --rapido` retornou exit 0. Saída real:
  `OK      db_guard        0s`
  `OK      tipos          47s`
  `OK      lint           82s`
  `OK      migrations      1s`
  `AVISO   banco_local  NÃO VERIFICADO: sem nome de conjunto (passe o nome como terceiro argumento)`
  `VERIFY: VERDE SEM BANCO (130s) — o banco NÃO foi verificado; registros em /home/joaquim_ataides/.local/state/zapp-verify/3d584f6115dd`

Observações de escopo/segurança
- O `TRUNCATE`/`DELETE`, a troca de assinatura da função e a execução do rollback ocorreram apenas dentro do Postgres descartável criado pelo teste (`postgres:17-alpine`, container removido ao final). Nada foi executado em produção.
- Não houve push, deploy nem acesso a banco de produção.
- Aviso do juiz sobre `updated_at`/gatilho em `messages`: não alterei esse trecho, ele é o corpo anterior da função que o rollback precisa restaurar para cumprir a recusa; mudar preservação de `updated_at` aqui seria novo comportamento fora do cartão.

Rebase em cima da dia de 09/10
Fiz `git merge dia/2026-10-09` na branch da entrega (base antiga: dia/2026-10-07). Um único conflito, em `scripts/ci/check-test-inventory.mjs`: a dia ganhou na ALLOWLIST `'scripts/db-audit/talkx-e27-replay-divergence.test.sh'` (com o comentário do #464) exatamente onde esta entrega acrescenta `'scripts/db-audit/inbound-effects-replay.test.sh'`. Mantive as duas entradas; nada da dia foi removido. A migration `20261005224959_inbound_message_effects_outbox.sql` não colide com nenhuma versão da dia, e as funções que o teste extrai das migrations (`ingest_inbound_message`, `phone_variants`, `talkx_suppress_contact`, `attribute_talkx_reply`, `attribute_multiplix_item_reply`) não foram redefinidas na dia depois das versões que o teste usa (conferido com `git grep` nas migrations da dia). Migration e teste ficaram byte a byte iguais ao entregue; só repositório, nada aplicado em banco.
Provas executadas depois do merge: (1) `node scripts/ci/check-test-inventory.mjs` → `check-test-inventory: OK ... .test.sh verificados individualmente`; (2) `bash scripts/db-audit/inbound-effects-replay.test.sh` (Postgres 17 descartável) → exit 0, `[OK] inbound-effects-replay: todos os checks passaram`, com C.1–C.11 e D.1–D.9 `[PASS]` (D.1–D.9 executam o rollback do cabeçalho: assinatura de 8 args de volta, ACL, COMMENT, assinaturas novas/drain/outbox removidos); (3) manifesto de deploy: `node scripts/edge-deploy/generate-manifest.mjs --check` → `Edge manifest OK: 76 functions, 151 source files` (a dia tem 76 funções agora; esta entrega não toca `supabase/deployment-manifest.json`). `git diff dia/2026-10-09 HEAD --stat` → 3 arquivos, 693 inserções, o mesmo escopo de antes. Ajustei `BASE_DIA` do `.hermes-tarefa` do workspace para `dia/2026-10-09` para o fechar medir o diff contra a dia atual.
Aviso da conferência no fechar (UPDATE em `messages` e gatilho que regrava `updated_at`): não procede para este cartão. O `UPDATE public.messages SET contact_id..., status = v_status WHERE id = v_existing.id` da migration (linha 164, e o corpo anterior copiado no Rollback, linha 29) é, comparado com `diff` visual lado a lado, idêntico ao de `20260905070000_ingest_lock_feature_flags_audit_rate_limit_cleanup.sql` na dia: o cartão só corrige o rollback e a prova dele, e mudar a preservação de `updated_at` seria comportamento novo fora do escopo. Não mudei nenhum arquivo por causa do aviso.
