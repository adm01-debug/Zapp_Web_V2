-- E53 — o card "Sessões Search Box / 500" usa a view `searchbox_usage_daily` para
-- mostrar o consumo diário do Search Box no painel admin.
--
-- CORREÇÃO DESTA MIGRATION (18/12/2026): a versão anterior deste arquivo mandava
-- `ALTER VIEW public.searchbox_usage_daily ENABLE ROW LEVEL SECURITY` e criava uma
-- policy em cima da view. **O PostgreSQL não aceita isso**: RLS é propriedade de
-- TABELA, e o replay das migrations parava exatamente aqui com
--
--   ERROR: ALTER action ENABLE ROW SECURITY cannot be performed on relation
--          "searchbox_usage_daily"
--
-- O que o PostgreSQL 15 passou a oferecer para views não é RLS, é `security_invoker`
-- — que é justamente o mecanismo já usado aqui. Conferido em produção
-- (`tnnnlkbymytvtqngbbqh`, 18/12/2026, só leitura):
--
--   * `pg_class.relkind = 'v'`        -> é view, não tabela;
--   * `reloptions = {security_invoker=true}` -> a leitura atravessa a RLS de QUEM CHAMA;
--   * `anon` NÃO tem SELECT; `authenticated` tem.
--
-- Ou seja: **a proteção pretendida já está valendo**. Como a view lê `audit_logs`,
-- que é admin-only por RLS, um `authenticated` comum não enxerga linha nenhuma, e o
-- admin/supervisor enxerga. Nenhum dado fica exposto.
--
-- O que sobra como queixa legítima da versão anterior é só a ERGONOMIA: o não-admin
-- recebe uma lista vazia em vez de um erro de permissão. Isso NÃO se resolve com RLS
-- em view; resolve-se na tela, que já decide o que mostrar por papel. Trocar a porta
-- aqui (revogar o SELECT de `authenticated`) quebraria o painel do admin, porque o
-- papel de admin não é um ROLE do Postgres — é linha em `user_roles`.
--
-- Esta migration passa então a AFIRMAR o contrato, de forma idempotente, em vez de
-- tentar o impossível: garante `security_invoker = true` (sem ele a view passaria a
-- ler `audit_logs` com os poderes do dono e aí sim vazaria) e deixa o motivo escrito
-- para a próxima pessoa não repetir a tentativa.
--
-- Rollback: não há o que desfazer — `security_invoker = true` é o estado já vigente
-- em produção. Para voltar ao estado inseguro (NÃO faça):
--   ALTER VIEW public.searchbox_usage_daily SET (security_invoker = false);

ALTER VIEW public.searchbox_usage_daily SET (security_invoker = true);

-- Cinto e suspensório: o anônimo nunca lê este consumo.
REVOKE ALL ON public.searchbox_usage_daily FROM PUBLIC;
REVOKE ALL ON public.searchbox_usage_daily FROM anon;
GRANT SELECT ON public.searchbox_usage_daily TO authenticated;

COMMENT ON VIEW public.searchbox_usage_daily IS
  'Consumo diário do Search Box para o painel admin. Protegida por security_invoker=true: '
  'a leitura atravessa a RLS de audit_logs (admin-only), então um authenticated comum '
  'recebe zero linhas. RLS não pode ser habilitada aqui — é view, não tabela.';
