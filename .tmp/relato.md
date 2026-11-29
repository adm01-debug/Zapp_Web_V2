Especialista: complexo (backend-zapp-como-provar)

## O que mudou e por quê
- tests/talkx/save_talkx_template.test.ts (arquivo novo, único no diff contra a base do dia): teste de integração da RPC public.save_talkx_template em node:test, falando com o banco local da cópia pelo psql do conjunto (SET LOCAL ROLE + request.jwt.claims, papel authenticated; sem service_role, sem dado real, cada caso em transação própria com ROLLBACK). Cobre: versão anterior imutável em talkx_template_versions com a nota; linha viva atualizada; guard_talkx_template_update autoriza; optimistic locking recusa expected_updated_at velho; anon e usuário sem perfil negados; REVOKE de EXECUTE para anon/PUBLIC. A entrega já estava commitada no workspace (63fe6e7bf); nesta sessão o executor (Claude Code, comando fixo do cartão) conferiu e não alterou nada — git status limpo, diff só com esse arquivo, sem IDs de outro cartão.

## Prova
- vermelho antes: `ZAPP_DB_LOCAL=v2-2610101027cf8b node --test tests/talkx/save_talkx_template.test.ts` com a RPC e a coluna note removidas do banco local (rollback executável da migration) → `pass 0`, `fail 5` (os 5 casos falham sem a RPC).
- verde depois: mesmo comando com a migration 20261011000012_talkx_template_save_rpc.sql aplicada no banco local → `pass 5`, `fail 0` (`tests 5, suites 0, pass 5, fail 0, cancelled 0, skipped 0`).
- `zapp-verify . --rapido` → VERDE SEM BANCO (db_guard, tipos, lint, migrations OK; banco_local não verificado sem conjunto).

## O que NÃO fiz e por quê
- Não criei nem editei migration: a RPC e a coluna note são do cartão t_a3551220 (migration 20261011000012, de outro cartão). Para a prova apliquei o SQL dessa migration SOMENTE no banco local da tarefa (setup de teste, fora do workspace); nenhum arquivo de migration foi tocado.
- Não fiz push, merge, deploy nem acessei produção.
- Ressalva medida: `zapp-verify . v2-2610101027cf8b --rapido` marca banco_local FALHOU por 87 diferenças de ESTRUTURA contra o retrato da produção; 82 já existiam no `up` antes de qualquer setup meu (drift pré-existente da base do dia: wa labels, reminders, whatsapp mode, sons, warroom, gamificação) e 5 vêm da RPC/coluna aplicadas por mim no banco local para a prova. Nenhuma delas vem do meu diff (que não tem migration). Drift de retrato se conserta no retrato, fora deste cartão.
