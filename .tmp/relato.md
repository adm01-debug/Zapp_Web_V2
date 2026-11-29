Especialista: senior (area-sql-banco)

Ponto 1 da recusa — duplicate em corrida não pode enfileirar efeito novo mantendo outcome=duplicate.
Mudei `supabase/migrations/20261005224959_inbound_message_effects_outbox.sql`: quando o INSERT bate no índice único e o outcome fica `duplicate`, a RPC só resolve `v_message_id` para retorno e não passa pelo enfileiramento de `inbound_message_effects`. Atualizei também o COMMENT da função para declarar que `p_from_me=true` e `duplicate` não criam efeito novo. O caminho `inserted`/`updated` continua criando/retentando efeito e o `ON CONFLICT` continua impedindo reaplicação.
Teste que prova: `scripts/db-audit/inbound-effects-replay.test.sh` agora cobre B.12-B.15: simula a corrida com uma transação segurando a linha em `messages`, chama a RPC real como service_role, confirma `duplicate|true`, confirma 0 linhas de outbox para `MSG-BR`, confirma drain sem supressão e 0 blacklist para o contato. Vermelho antes da correção: `[FAIL] B.13 corrida duplicate nao cria outbox indevido: esperado '0', obtido '1'`. Verde depois: `[OK] inbound-effects-replay: todos os checks passaram`.

Ponto 2 da recusa — relato precisa bater com o diff.
Este relato descreve só os dois arquivos do diff e separa o contrato corrigido: duplicate não cria efeito novo; replay/retentativa acontece por linhas pendentes já criadas pela transação que venceu o ingest. Não declarei que duplicate retoma efeito pendente.

Recusa original de t_a4bd1b27 — rollback executável do outbox inbound.
Aproveitei o trabalho anterior só nos arquivos permitidos e mantive o rollback no topo da migration como SQL executável: dropa a assinatura nova e o drain, recria a assinatura anterior de 8 argumentos de `ingest_inbound_message`, restaura REVOKE/GRANT/COMMENT e remove `inbound_message_effects`. O teste D extrai o bloco `-- Rollback:` do arquivo real com `awk`, executa no mesmo Postgres descartável com `ON_ERROR_STOP=1` e confere assinatura antiga, ACL, COMMENT, ausência das assinaturas novas/drain e ausência da tabela.
Vermelho da fachada: substituindo temporariamente o bloco por uma fachada, o mesmo teste falhou em D com `[FAIL] extracao do -- Rollback: incompleta (faltou o DROP TABLE final)` e exit 1. Verde restaurado: D.1-D.9 passaram e o teste terminou com `[OK] inbound-effects-replay: todos os checks passaram`.

Manifesto de deploy.
Rodei `node scripts/edge-deploy/generate-manifest.mjs` e `node scripts/edge-deploy/generate-manifest.mjs --check`: `Edge manifest OK: 74 functions, 147 source files, sha256=8a62fc5ebd6e10c71d3972cf4d3d672929aed476890a64d658990df93d147520`. `git diff --numstat -- supabase/deployment-manifest.json` ficou vazio; não há mudança de manifesto para versionar. O diff total medido ficou em 49024 caracteres, abaixo do limite de 90000.

Aviso do juiz barato.
O juiz apontou o `UPDATE public.messages` por possível trigger de `updated_at`. Não alterei esse ponto porque ele já existia no corpo anterior da assinatura de 8 argumentos e o cartão/refazer não pede mudar o contrato de atualização de mensagem; mexer nisso agora seria diff fora do título. O rollback D.2-D.4 prova que a assinatura antiga restaurada mantém esse contrato; o ponto corrigido aqui é só o enfileiramento indevido em `duplicate`.

Arquivos no diff (`git diff --name-only dia/2026-10-07...HEAD`):
scripts/db-audit/inbound-effects-replay.test.sh
supabase/migrations/20261005224959_inbound_message_effects_outbox.sql

Verificações rodadas:
- `scripts/db-audit/inbound-effects-replay.test.sh` — verde; inclui blocos A, B, C e D com rollback real em Postgres descartável.
- Red novo do duplicate — antes da correção, o teste falhou em B.13 com esperado `0`, obtido `1`.
- Red do rollback-fachada — com bloco de rollback temporariamente trocado por fachada, falhou em D por ausência do `DROP TABLE` extraído.
- `node scripts/edge-deploy/generate-manifest.mjs --check` — verde; manifesto byte-idêntico.
- `zapp-verify . --rapido` — exit 0: `VERIFY: VERDE SEM BANCO`; o banco foi coberto pelo teste descartável acima.
- `git diff dia/2026-10-07...HEAD | wc -c` — 49024.
- `git log --oneline dia/2026-10-07..HEAD` — `f77dafb35 fix(db): evita efeitos em duplicate do outbox inbound`.

Observação de segurança: as trocas de assinatura, inserts de fixture e o teste da fachada/rollback rodaram só no banco Postgres descartável do script. Não houve acesso nem alteração em banco real; não usei TRUNCATE/DELETE fora desse ambiente descartável.