Especialista: senior
## O que mudou e por quê
- supabase/migrations/20261014160000_ingest_inbound_message_reabre_conversa.sql: recria ingest_inbound_message com o bloco de reabertura (resolved/archived -> open quando a flag esta on, via UPDATE ... WHERE que respeita a FSM), REVOKE + GRANT de EXECUTE. Renomeada de 20261011145435 para 20261014160000 para ficar posterior a maior migration da ponta (20261014014129_close_stale_calls.sql).
- supabase/tests/ingest_inbound_message_reabre_conversa.sql: suite com 7 grupos (T1 resolved reabre, T2 archived reabre, T3 open preserva changed_at, T4 flag off, T5 redelivery idempotente, T6 ACL anon sem EXECUTE, T7 NULL vs '' vs numero). So comentario de cabecalho atualizado para o novo nome da migration.

## Prova
- vermelho antes (stack de base pura v2-base-596f08c8, sem a migration): `zapp-db-local psql . v2-base-596f08c8 -v ON_ERROR_STOP=1 < supabase/tests/ingest_inbound_message_reabre_conversa.sql` → `ERROR:  T1 FALHOU: contato resolvido nao reabriu (status=resolved)`
- verde depois (stack v2-reabre-596f08c8, com a migration): mesmo comando → `NOTICE:  ingest_inbound_message_reabre_conversa: suite OK (T1 resolved, T2 archived, T3 open preserva changed_at, T4 flag off, T5 redelivery, T6 ACL, T7 forma) — 7 grupo(s)` + `ROLLBACK`
- rollback executado: apliquei o bloco `-- Rollback:` (linhas 4-6 da migration, descomentadas) no stack v2-reabre-596f08c8 → suite volta a falhar em `ERROR:  T1 FALHOU: contato resolvido nao reabriu (status=resolved)`; reapliquei a migration → suite OK 7 grupos. O .bak indica que a diferenca para o corpo da base pura e so formatacao (uma linha vs multilinha), sem `conversation_status` em nenhum dos dois.
- `zapp-verify full .` → `VERIFY: VERDE SEM BANCO (1396s)` com `OK db_guard`, `OK tipos`, `OK lint`, `OK migrations`, `OK testes`, `OK build`, zero FALHOU/ERRO. `AVISO banco_local NAO VERIFICADO: sem nome de conjunto` — o banco foi provado a parte via psql acima, como manda a suite.

## Pontos do revisor
- Ponto 1 (recusa original — conflito com a ponta do dia): resolvido — rebase da branch sobre f5885801b1 (ponta de dia/2026-10-14, commit das 14:35 de hoje), sem conflito funcional: nenhuma migration nova da ponta toca em ingest_inbound_message, conversation_status ou na FSM, e o corpo-base 20260905070000 esta inalterado entre base e ponta. `git log --oneline dia/2026-10-14..HEAD` tem 1 commit so.
- Ponto 2 ([devolver] — branch moveu apos o fechar, reproduzir com `zapp-verify full .`): reproducao feita — full verde acima (1396s), nenhum vermelho para corrigir.
- Ponto 3a (supervisao — nao misturar entrega anterior, so arquivos do titulo): `git diff --name-only dia/2026-10-14...HEAD` lista exatamente os 2 arquivos acima; nenhum arquivo alheio no diff.
- Ponto 3b (supervisao — timestamp anterior ao da ponta): migration renomeada para 20261014160000, posterior a 20261014014129 (maior timestamp da ponta); conteudo identico.
- Ponto 3c (supervisao — NULL vs ''): NULLIF preservado na migration e T7 cobre os 3 casos (NULL, '' e numero); suite OK inclui T7.
- Ponto 3d (supervisao — descartar drift se a ponta ja tiver a reabertura): verificado — a ponta nao tem o bloco de reabertura, nada a descartar.
- Ponto 3e (supervisao — prova do teste do cartao nesta execucao): saidas vermelho/verde/rollback acima, todas desta rodada.
- Item 5 do pedido (caminhos de entrada): whatsapp-webhook faz POST em rpc/ingest_inbound_message e supabase/functions/_shared/evolution-webhook-messages.ts:695 chama supabase.rpc('ingest_inbound_message', ...) — ambos passam pela funcao corrigida.

## O que NAO fiz e por que
- NAO criei stack novo de banco (ordem da supervisao: reaproveitar); usei v2-reabre-596f08c8 e v2-base-596f08c8.
- NAO rodei `travas` nem segundo `zapp-verify` (ordem da supervisao: 1 rodada so, sem sobrecarregar a maquina).
- NAO toquei em schema-manifest.json, CI, guardas nem em codigo de Edge/front: fora do titulo.
