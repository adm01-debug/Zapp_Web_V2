-- inbox_unread_total(): computar o contexto de visibilidade UMA vez por chamada.
--
-- CAUSA
-- A funcao reduz as mensagens nao lidas a uma lista de contatos e entao pergunta,
-- CONTATO A CONTATO, `is_contact_visible_to_user(contact_id, auth.uid())`. Essa
-- funcao recalcula a cada chamada tres coisas que dependem SO de `auth.uid()` e
-- portanto sao constantes na requisicao inteira:
--
--   is_admin_or_supervisor(uid)   -> consulta user_roles
--   get_visible_agent_ids(uid)    -> consulta profiles + agent_visibility_grants + user_roles
--   get_profile_id_for_user(uid)  -> consulta profiles
--
-- Em producao (`tnnnlkbymytvtqngbbqh`, 21/12/2026) ha 53.152 mensagens nao lidas
-- de contato, que se reduzem a 2.543 contatos distintos. Sao 2.543 recalculos do
-- mesmo contexto por chamada da tela, e a tela chamou 8.886 vezes:
--
--   pg_stat_statements, `inbox_unread_total()`: 8.886 chamadas,
--   793,7 ms de media, 7.053 s acumulados.
--
-- A assinatura aparece nos contadores das tabelas pequenas, que nenhum indice
-- resolve porque o custo nao e por varredura e sim o NUMERO de avaliacoes:
--
--   profiles       (11 linhas): 150.425.280 seq_scan, 616.997.101 linhas lidas
--   queue_members   (4 linhas):  58.456.060 seq_scan, idx_scan = 0
--   user_roles     (11 linhas):  25.859.450 seq_scan
--
-- O mesmo defeito ja foi corrigido NAS POLICIES desta base, que envolvem as tres
-- funcoes em `( SELECT ... )` para o planner avalia-las uma vez (InitPlan), e a
-- sobrecarga `can_edit_contact(assigned_to, queue_id, visible_ids, profile_id,
-- is_admin)` existe exatamente para receber esses valores prontos. A correcao
-- aqui e aplicar o padrao que ja existe: nenhuma regra de visibilidade muda.
--
-- A VARREDURA DE `messages` NAO E O PROBLEMA
-- `idx_messages_unread_conversas (contact_id) WHERE sender='contact' AND
-- is_read IS NOT TRUE` ja existe e tem 117.309 usos. Nao falta indice nenhum.
--
-- EQUIVALENCIA
-- A regra de `is_contact_visible_to_user` e a mesma de `can_edit_contact`:
-- admin/supervisor OU `assigned_to` entre os agentes visiveis OU membro ativo da
-- fila do contato. O `EXISTS (SELECT 1 FROM contacts WHERE contact.id = ...)` da
-- versao antiga vira o JOIN com `contacts`, que impoe a mesma condicao de
-- existencia. O teste `_user_id = auth.uid()` era sempre verdadeiro aqui, porque
-- o argumento passado JA era `auth.uid()`. Nenhum filtro novo foi adicionado: em
-- particular `deleted_at` continua FORA, como estava.
--
-- VERIFICADO em Postgres 16.15 descartavel, com os volumes de producao
-- (101.346 mensagens, 53.152 nao lidas, 2.532 contatos candidatos, 5.792
-- contatos, 11 profiles, 11 user_roles, 4 queue_members):
--
--   equivalencia: 13 perfis (admin, supervisor, 4 agentes com fila, 5 sem fila,
--                 uuid inexistente e sem JWT) -> 0 divergencias
--   tempo:        562,7 ms -> 32,1 ms de media (17,5x); para os agentes, que sao
--                 o caso comum, 527-738 ms -> 23-45 ms (ate 26,6x)
--
-- ROLLBACK
-- Reaplicar o corpo anterior com CREATE OR REPLACE; a assinatura, o tipo de
-- retorno, o SECURITY DEFINER e o search_path nao mudam, e nenhum dado e lido,
-- alterado ou apagado.

create or replace function public.inbox_unread_total()
 returns bigint
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  WITH ctx AS MATERIALIZED (
    SELECT
      (SELECT array_agg(v) FROM public.get_visible_agent_ids(auth.uid()) v) AS visible_ids,
      public.get_profile_id_for_user(auth.uid())                            AS profile_id,
      public.is_admin_or_supervisor(auth.uid())                             AS is_admin
  ),
  candidatos AS MATERIALIZED (
    SELECT DISTINCT m.contact_id
    FROM public.messages AS m
    WHERE m.sender = 'contact'
      AND m.is_read IS NOT TRUE
      AND m.contact_id IS NOT NULL
  )
  SELECT COALESCE(count(*), 0)::bigint
  FROM candidatos AS c
  JOIN public.contacts AS ct ON ct.id = c.contact_id
  CROSS JOIN ctx
  WHERE public.can_edit_contact(ct.assigned_to, ct.queue_id, ctx.visible_ids, ctx.profile_id, ctx.is_admin);
$function$;
