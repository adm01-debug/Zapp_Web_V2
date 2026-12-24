-- CT-086 — DESLIGA o expurgo definitivo da lixeira de contatos.
--
-- DECISÃO DO DONO (Joaquim, 15/12/2026; TAREFA nº 1 do coordenador no mural, 2º aviso):
--   nada é apagado, nunca. A #4064 ("LGPD é eliminação") cai na mesma regra.
--
-- O QUE ESTAVA ERRADO
--   `20261213173000_ct086_lixeira_de_contatos.sql` entregava o expurgo completo:
--   `contact_trash_purge_after` (= deleted_at + 30 dias), a coluna `days_left` da lista e
--   `purge_contacts` fazendo DELETE em `contacts` e nas 5 tabelas `copilot_*`. A tela
--   (ContactsTrashDialog) mostrava o prazo e o botão "Apagar de vez". Isto é exclusão
--   irreversível de dado de cliente — proibida pela regra do dono.
--
-- O QUE ESTA MIGRATION FAZ
--   (1) `contact_trash_purge_after` passa a devolver NULL: não existe data de expurgo.
--   (2) `contacts_trash` mantém o CONTRATO (mesmas colunas) mas `purge_after`/`days_left`
--       vêm NULL — sem prazo, nada é "expurgável".
--   (3) `purge_contacts` RECUSA SEMPRE (`feature_not_supported`), sem tocar em nenhuma
--       tabela: nem `contacts`, nem `copilot_*`. Quem precisar reverter usa
--       `restore_contacts`, que continua intacta.
--   (4) EXECUTE de `purge_contacts`/`contact_trash_purge_after` revogado de `anon`.
--       Mantido para `authenticated`/`service_role` porque o contrato de resposta
--       (recusa) precisa chegar à tela; a função não escreve nada.
--
-- Reversão (se o dono voltar atrás): reaplicar o corpo original de
--   `20261213173000_ct086_lixeira_de_contatos.sql` com CREATE OR REPLACE nas 3 funções.

CREATE OR REPLACE FUNCTION public.contact_trash_purge_after(p_deleted_at timestamptz)
RETURNS timestamptz
LANGUAGE sql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $function$
  -- Expurgo desligado: não existe prazo. A função continua existindo porque
  -- `contacts_trash` e telas antigas ainda a citam.
  SELECT NULL::timestamptz;
$function$;

COMMENT ON FUNCTION public.contact_trash_purge_after(timestamptz) IS
  'CT-086: expurgo DESLIGADO por decisao do dono (nada e apagado). Sempre NULL - nao existe prazo de retencao a cumprir na lixeira de contatos.';

CREATE OR REPLACE FUNCTION public.contacts_trash(
  p_search text DEFAULT NULL,
  p_limit integer DEFAULT 200,
  p_offset integer DEFAULT 0
)
RETURNS TABLE(
  id uuid,
  name text,
  phone text,
  company text,
  deleted_at timestamptz,
  purge_after timestamptz,
  days_left integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_search text := nullif(btrim(coalesce(p_search, '')), '');
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN QUERY
  SELECT c.id,
         c.name,
         c.phone,
         c.company,
         c.deleted_at,
         public.contact_trash_purge_after(c.deleted_at) AS purge_after,
         -- Expurgo desligado: NULL em vez de 0, para nenhum cliente calcular
         -- "faltam 0 dias" e oferecer apagar de vez.
         CASE
           WHEN public.contact_trash_purge_after(c.deleted_at) IS NULL THEN NULL
           ELSE GREATEST(0, ceil(extract(epoch FROM (public.contact_trash_purge_after(c.deleted_at) - now())) / 86400))::integer
         END AS days_left
    FROM public.contacts c
   WHERE c.deleted_at IS NOT NULL
     AND public.can_edit_contact(
           c.assigned_to,
           c.queue_id,
           (SELECT array_agg(v) FROM public.get_visible_agent_ids(auth.uid()) v),
           (SELECT public.get_profile_id_for_user(auth.uid())),
           (SELECT public.is_admin_or_supervisor(auth.uid()))
         )
     AND (
           v_search IS NULL
           OR c.name ILIKE '%' || v_search || '%'
           OR c.phone ILIKE '%' || v_search || '%'
           OR coalesce(c.company, '') ILIKE '%' || v_search || '%'
         )
   ORDER BY c.deleted_at DESC
   LIMIT LEAST(GREATEST(coalesce(p_limit, 200), 1), 500)
  OFFSET GREATEST(coalesce(p_offset, 0), 0);
END;
$function$;

COMMENT ON FUNCTION public.contacts_trash(text, integer, integer) IS
  'CT-086: lista da lixeira de contatos (soft-deleted) que o chamador pode editar. purge_after e days_left vem NULL: o expurgo esta desligado.';

CREATE OR REPLACE FUNCTION public.purge_contacts(p_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- Recusa SEMPRE, sem escrever em nenhuma tabela. A lixeira é histórico, não fila de
  -- exclusão: contato excluído fica guardado e pode ser restaurado por restore_contacts().
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  RAISE EXCEPTION 'O expurgo definitivo da lixeira está desligado: contatos excluídos ficam guardados para sempre e podem ser restaurados.'
    USING ERRCODE = 'feature_not_supported';
END;
$function$;

COMMENT ON FUNCTION public.purge_contacts(uuid[]) IS
  'CT-086: DESLIGADA por decisao do dono - recusa sempre (feature_not_supported), nao apaga nada. Use restore_contacts(uuid[]).';

REVOKE EXECUTE ON FUNCTION public.purge_contacts(uuid[]) FROM anon;
REVOKE EXECUTE ON FUNCTION public.contact_trash_purge_after(timestamptz) FROM anon;
