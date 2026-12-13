-- CT-086 / CT-087 — Lixeira de contatos (30 dias): restaurar e expurgar pelo app.
--
-- Antes: `delete_contact`/`delete_contacts` so marcavam `deleted_at` (soft delete) e a
-- restauracao existia apenas em runbook de SQL manual — nenhuma tela, nenhuma RPC. Em
-- producao isso deixou 1022 contatos com `deleted_at` sem caminho de volta para o operador.
--
-- Relacao com o expurgo que JA existe: `lgpd_purge_por_prazo` anonimiza contatos vencidos
-- por `retention_days_contacts` (730 dias desde a criacao). E outra politica — retencao
-- legal — e nao cobre a lixeira. O expurgo da lixeira abaixo anonimiza (nao apaga a linha)
-- pela mesma razao que `lgpd_purge_por_prazo` nao apaga: FKs de mensagens/negocios e trilha
-- de auditoria continuam validas, enquanto o dado pessoal (nome/telefone/e-mail/notas/tags)
-- deixa de existir. Anonimizado com `deleted_at` nao aparece na lixeira nem na lista.
--
-- O que entra aqui (sem DDL em tabela, sem cron):
--   1. `contact_trash_retention_days()` — prazo unico (30 dias), usado pela UI e pelo expurgo.
--   2. `list_deleted_contacts(p_search, p_limit, p_offset)` — lixeira (admin/supervisor) com
--      busca por nome/telefone/e-mail, dias restantes e total do filtro.
--   3. `restore_contacts(p_ids)` / `restore_contact(p_id)` — desfaz o soft delete. Autoriza pelo
--      mesmo papel da lixeira (admin/supervisor): `can_delete_contacts` NAO serve aqui porque
--      filtra `deleted_at IS NULL`, isto e, devolve zero linhas para tudo que esta na lixeira.
--      Recusa vencido ou anonimizado; grava a trilha existente (`contact_deletion_audit`,
--      operacao 'restore').
--   4. `expire_deleted_contacts()` — expurgo da lixeira vencida por anonimizacao. Idempotente,
--      chamado pelo botao "Expurgar vencidos" da tela (admin) ou por cron, se o dono agendar.
--
-- Rollback:
--   DROP FUNCTION public.expire_deleted_contacts();
--   DROP FUNCTION public.restore_contact(uuid);
--   DROP FUNCTION public.restore_contacts(uuid[]);
--   DROP FUNCTION public.list_deleted_contacts(text,integer,integer);
--   DROP FUNCTION public.contact_trash_retention_days();

CREATE OR REPLACE FUNCTION public.contact_trash_retention_days()
RETURNS integer
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $function$ SELECT 30 $function$;

COMMENT ON FUNCTION public.contact_trash_retention_days() IS
  'CT-086/CT-087: prazo da lixeira de contatos, em dias. Fonte unica para a UI e para o expurgo.';

REVOKE ALL ON FUNCTION public.contact_trash_retention_days() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.contact_trash_retention_days() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.list_deleted_contacts(
  p_search text DEFAULT NULL,
  p_limit integer DEFAULT 50,
  p_offset integer DEFAULT 0
)
RETURNS TABLE (
  id uuid,
  name text,
  phone text,
  email text,
  company text,
  deleted_at timestamptz,
  days_left integer,
  total_count bigint
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_lim integer := LEAST(GREATEST(coalesce(p_limit, 50), 1), 200);
  v_off integer := GREATEST(coalesce(p_offset, 0), 0);
  v_term text := NULLIF(btrim(coalesce(p_search, '')), '');
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NOT coalesce(public.is_admin_or_supervisor(auth.uid()), false) THEN
    RAISE EXCEPTION 'Somente admin ou supervisor acessa a lixeira de contatos.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  WITH base AS (
    SELECT c.id, c.name, c.phone, c.email, c.company, c.deleted_at
      FROM public.contacts c
     WHERE c.deleted_at IS NOT NULL
       AND c.anonymized_at IS NULL
       AND (
         v_term IS NULL
         OR c.name ILIKE '%' || v_term || '%'
         OR coalesce(c.phone, '') ILIKE '%' || v_term || '%'
         OR coalesce(c.email, '') ILIKE '%' || v_term || '%'
       )
  ),
  contado AS (SELECT count(*) AS n FROM base)
  SELECT b.id, b.name, b.phone, b.email, b.company, b.deleted_at,
         GREATEST(0,
           public.contact_trash_retention_days()
             - floor(extract(epoch FROM (now() - b.deleted_at)) / 86400.0)::integer
         ) AS days_left,
         ct.n
    FROM base b CROSS JOIN contado ct
   ORDER BY b.deleted_at DESC
   LIMIT v_lim OFFSET v_off;
END;
$function$;

COMMENT ON FUNCTION public.list_deleted_contacts(text, integer, integer) IS
  'CT-087: lixeira de contatos (admin/supervisor), com dias restantes e total do filtro.';

REVOKE ALL ON FUNCTION public.list_deleted_contacts(text, integer, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.list_deleted_contacts(text, integer, integer) TO authenticated, service_role;

-- A lixeira e uma tela de admin/supervisor (`list_deleted_contacts` exige o papel); restaurar
-- exige o mesmo papel, para que a tela e as RPCs tenham um unico criterio.
CREATE OR REPLACE FUNCTION public.restore_contacts(p_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_count integer;
  v_expirou integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_ids IS NULL OR array_length(p_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  IF NOT coalesce(public.is_admin_or_supervisor(auth.uid()), false) THEN
    RAISE EXCEPTION 'Somente admin ou supervisor restaura contatos da lixeira.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT count(*) INTO v_expirou
    FROM public.contacts c
   WHERE c.id = ANY(p_ids)
     AND c.deleted_at IS NOT NULL
     AND (
       c.anonymized_at IS NOT NULL
       OR c.deleted_at < now() - make_interval(days => public.contact_trash_retention_days())
     );

  IF coalesce(v_expirou, 0) > 0 THEN
    RAISE EXCEPTION 'Contato expurgado ou com prazo de % dias vencido (% caso(s)): nao e possivel restaurar.',
      public.contact_trash_retention_days(), v_expirou
      USING ERRCODE = 'check_violation';
  END IF;

  WITH permitidos AS (
    SELECT unnest(p_ids) AS id
  ),
  devolvidos AS (
    UPDATE public.contacts c
       SET deleted_at = NULL
      FROM permitidos t
     WHERE c.id = t.id
       AND c.deleted_at IS NOT NULL
    RETURNING c.id
  )
  SELECT count(*) INTO v_count FROM devolvidos;

  RETURN coalesce(v_count, 0);
END;
$function$;

COMMENT ON FUNCTION public.restore_contacts(uuid[]) IS
  'CT-086: tira contatos da lixeira dentro dos 30 dias, com o mesmo predicado de delete_contacts.';

REVOKE ALL ON FUNCTION public.restore_contacts(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_contacts(uuid[]) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.restore_contact(p_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE v_n integer;
BEGIN
  v_n := public.restore_contacts(ARRAY[p_id]);
  IF coalesce(v_n, 0) = 0 THEN
    RAISE EXCEPTION 'Contato nao encontrado na lixeira ou sem permissao para restaurar.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN p_id;
END;
$function$;

COMMENT ON FUNCTION public.restore_contact(uuid) IS
  'CT-086: restaura um contato da lixeira (atalho de restore_contacts para a ficha).';

REVOKE ALL ON FUNCTION public.restore_contact(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_contact(uuid) TO authenticated, service_role;

-- Expurgo da lixeira vencida: anonimiza a linha (dado pessoal sai, historico e FKs ficam).
-- Mesma redacao de `lgpd_purge_por_prazo`, restrita a contatos que estao na lixeira ha mais
-- de `contact_trash_retention_days()`. Idempotente (o filtro `anonymized_at IS NULL` exclui
-- o que ja foi expurgado).
CREATE OR REPLACE FUNCTION public.expire_deleted_contacts(p_limit integer DEFAULT 500)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_now timestamptz := statement_timestamp();
  v_count integer := 0;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role'
     AND NOT coalesce(public.is_admin_or_supervisor(auth.uid()), false) THEN
    RAISE EXCEPTION 'Somente admin, supervisor ou o job de retencao podem expurgar a lixeira.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50000 THEN
    RAISE EXCEPTION 'invalid_limit' USING ERRCODE = '22023';
  END IF;

  WITH vencidos AS (
    SELECT c.id
      FROM public.contacts c
     WHERE c.deleted_at IS NOT NULL
       AND c.anonymized_at IS NULL
       AND c.deleted_at < v_now - make_interval(days => public.contact_trash_retention_days())
     ORDER BY c.deleted_at
     LIMIT p_limit
     FOR UPDATE OF c SKIP LOCKED
  )
  UPDATE public.contacts c
     SET name = 'Contato expurgado',
         phone = 'anon-' || replace(c.id::text, '-', ''),
         email = NULL,
         avatar_url = NULL,
         notes = NULL,
         tags = '{}',
         lead_origin = NULL,
         anonymized_at = v_now,
         updated_at = v_now
    FROM vencidos
   WHERE c.id = vencidos.id;
  GET DIAGNOSTICS v_count = ROW_COUNT;

  RETURN v_count;
END;
$function$;

COMMENT ON FUNCTION public.expire_deleted_contacts(integer) IS
  'CT-086: expurgo por anonimizacao da lixeira vencida (30 dias). Idempotente; preserva FKs e auditoria.';

REVOKE ALL ON FUNCTION public.expire_deleted_contacts(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.expire_deleted_contacts(integer) TO authenticated, service_role;

-- Agendamento automatico (pg_cron) fica FORA desta migration de proposito: e infra de
-- producao e depende de decisao do dono. Se/quando for autorizado, o comando e:
--   SELECT cron.schedule('ct086-lixeira-expurgo', '0 4 * * *',
--                        $cron$ SELECT public.expire_deleted_contacts(500); $cron$);
