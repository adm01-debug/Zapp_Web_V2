# Cartao t_d921e73f — Talk X — teste de integracao da RPC save_talkx_template

ID do cartao: t_d921e73f
Slug: talkx-teste-save-template

## Escopo (ARQUIVOS QUE PODE TOCAR)
- SOMENTE: tests/talkx/save_talkx_template.test.ts (teste novo, ja existe neste workspace, 527 linhas)
- NAO criar nem editar migration. A RPC public.save_talkx_template e a coluna note
  vivem na migration 20261011000012_talkx_template_save_rpc.sql (de outro cartao).
- NAO tocar producao; banco local da tarefa: conjunto v2-2610101027cf8b.

## O que o teste prova (criterio de pronto)
Teste de integracao em node:test que fala com o banco local da copia pelo mesmo
caminho dos outros testes de banco (psql do conjunto local, SET LOCAL ROLE +
request.jwt.claims, papel de cliente autenticado; sem service_role, sem dado real).
Cada caso roda numa transacao propria que termina em ROLLBACK.
Cobre: versao anterior vai para public.talkx_template_versions (imutavel, com nota);
linha viva de public.talkx_templates recebe o conteudo; guard canonico
public.guard_talkx_template_update autoriza; optimistic locking recusa
expected_updated_at velho; anon e usuario sem perfil sao negados; REVOKE de EXECUTE
para anon/PUBLIC conferido.
Vermelho/verde: sem a migration a RPC e a coluna note NAO existem e os casos
falham; com ela, passam.

## Como rodar (a partir da raiz da copia)
ZAPP_DB_LOCAL=v2-2610101027cf8b node --test tests/talkx/save_talkx_template.test.ts

## Restricoes
- Nao faca push, merge, deploy nem acesse producao.
- Rode zapp-verify . --rapido ao final.
