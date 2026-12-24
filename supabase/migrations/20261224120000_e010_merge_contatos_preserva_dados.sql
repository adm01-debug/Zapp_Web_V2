-- E010 ? Mesclar contatos sem apagar dados do secund?rio.
--
-- CAUSA MEDIDA (etapa E010 de docs/plans/PLANO_PENDENCIAS_300_ETAPAS_2026-12-23.md,
-- sobre a vers?o viva em 20261114120500_merge_contacts_phone_secundario_unique.sql:132):
--   1. `DELETE FROM public.contacts WHERE id = ANY(v_secondary_ids)` apagava o secund?rio
--      em definitivo. O telefone dele sa?a do banco ? mensagem que chegasse depois desse
--      n?mero criava um contato novo em vez de cair no principal.
--   2. O principal recebia SOMENTE `p_merged_fields` (o que o usu?rio escolheu na tela
--      ContactMergeDialog). Campo que s? o secund?rio tinha ? e-mail, empresa, cargo,
--      apelido ? desaparecia sem volta.
--
-- O QUE ESTA MIGRATION FAZ (mesma assinatura, mesmas regras de permiss?o):
--   a) `contacts.merged_into_id` e `contacts.merged_at` (soft delete de mesclagem). O
--      secund?rio fica no banco com `deleted_at`, `merged_into_id` e `merged_at`.
--   b) `public.contact_merge_phone_history`: telefone original de cada secund?rio, para a
--      mensagem recebida do n?mero antigo cair no principal.
--   c) `public.contact_merge_audit`: trilha recuper?vel (snapshot jsonb do secund?rio,
--      telefone, ator, data) com RLS ? s? admin/supervisor l?; escrita s? pela RPC.
--   d) `merge_contacts_atomic` preenche s? os campos VAZIOS do principal com os do
--      secund?rio (o escolhido em `p_merged_fields` continua vencendo) e troca o DELETE
--      por soft delete.
--   e) `restore_contacts` recusa (P0001) contato mesclado: ele n?o volta como contato
--      solto, porque o telefone j? foi reaproveitado pelo principal.
--   f) `merge_contacts_atomic` grava o telefone no principal DEPOIS de liberar o valor
--      (soft delete do secund?rio + telefone dele guardado na hist?ria), o que mant?m o
--      comportamento da 20261114120500 para `contacts_phone_key` (UNIQUE NOT DEFERRABLE).
--
-- Rollback (volta ao estado anterior a esta migration):
--   ALTER TABLE public.contacts DROP COLUMN IF EXISTS merged_at, DROP COLUMN IF EXISTS merged_into_id;
--   DROP TABLE IF EXISTS public.contact_merge_audit;
--   DROP TABLE IF EXISTS public.contact_merge_phone_history;
--   reaplicar `restore_contacts` de 20261213173000_ct086_lixeira_de_contatos.sql e
--   `merge_contacts_atomic` de 20261114120500_merge_contacts_phone_secundario_unique.sql.
--
-- Classe: contrato (DDL aditivo + CREATE OR REPLACE de fun??o). Regra 8: PR com o dono.

ALTER TABLE public.contacts
  ADD COLUMN IF NOT EXISTS merged_into_id uuid,
  ADD COLUMN IF NOT EXISTS merged_at timestamptz;

DO $do$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.contacts'::regclass
      AND conname = 'contacts_merged_into_id_fkey'
  ) THEN
    ALTER TABLE public.contacts
      ADD CONSTRAINT contacts_merged_into_id_fkey
      FOREIGN KEY (merged_into_id) REFERENCES public.contacts(id) ON DELETE SET NULL;
  END IF;
END;
$do$;

-- Secund?rio mesclado n?o aparece em lista de contato ativo.
CREATE INDEX IF NOT EXISTS idx_contacts_merged_into_id
  ON public.contacts (merged_into_id)
  WHERE merged_into_id IS NOT NULL;

COMMENT ON COLUMN public.contacts.merged_into_id IS
  'E010: contato principal para onde este foi mesclado. Preenchido junto com deleted_at; o registro nunca e apagado.';
COMMENT ON COLUMN public.contacts.merged_at IS
  'E010: quando a mesclagem aconteceu (mesmo instante do deleted_at do secundario).';

CREATE TABLE IF NOT EXISTS public.contact_merge_phone_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Sem FOREIGN KEY de proposito: o loop de FK de merge_contacts_atomic move TODA FK
  -- simples para contacts(id), e aqui a referencia e historico (aponta para contato que
  -- deixou de existir como contato ativo).
  contact_id uuid NOT NULL,
  primary_contact_id uuid NOT NULL,
  phone text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.contact_merge_phone_history IS
  'E010: telefone original de cada contato secundario mesclado. Mensagem recebida do numero antigo e resolvida para primary_contact_id.';

CREATE INDEX IF NOT EXISTS idx_contact_merge_phone_history_phone
  ON public.contact_merge_phone_history (phone);
CREATE INDEX IF NOT EXISTS idx_contact_merge_phone_history_primary
  ON public.contact_merge_phone_history (primary_contact_id);

ALTER TABLE public.contact_merge_phone_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS contact_merge_phone_history_admin_read ON public.contact_merge_phone_history;
CREATE POLICY contact_merge_phone_history_admin_read
  ON public.contact_merge_phone_history
  FOR SELECT
  TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));

REVOKE ALL ON public.contact_merge_phone_history FROM PUBLIC, anon;
GRANT SELECT ON public.contact_merge_phone_history TO authenticated;
GRANT ALL ON public.contact_merge_phone_history TO service_role;

CREATE TABLE IF NOT EXISTS public.contact_merge_audit (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  primary_contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  secondary_contact_id uuid NOT NULL,
  primary_phone_before text,
  secondary_snapshot jsonb NOT NULL,
  merged_fields jsonb NOT NULL DEFAULT '{}'::jsonb,
  moved_relations bigint NOT NULL DEFAULT 0,
  actor_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.contact_merge_audit IS
  'E010: trilha recuperavel de cada mesclagem (snapshot integral do secundario antes da mesclagem). Escrita so pela RPC merge_contacts_atomic.';

CREATE INDEX IF NOT EXISTS idx_contact_merge_audit_primary
  ON public.contact_merge_audit (primary_contact_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_contact_merge_audit_secondary
  ON public.contact_merge_audit (secondary_contact_id);

ALTER TABLE public.contact_merge_audit ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS contact_merge_audit_admin_read ON public.contact_merge_audit;
CREATE POLICY contact_merge_audit_admin_read
  ON public.contact_merge_audit
  FOR SELECT
  TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));

REVOKE ALL ON public.contact_merge_audit FROM PUBLIC, anon;
GRANT SELECT ON public.contact_merge_audit TO authenticated;
GRANT ALL ON public.contact_merge_audit TO service_role;

-- ---------------------------------------------------------------------------
-- E010: contato mesclado nao volta como contato solto pela lixeira.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.restore_contacts(p_ids uuid[])
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_count integer;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sem sessao autenticada.' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_ids IS NULL OR array_length(p_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  -- E010: o telefone de um contato mesclado ja foi reaproveitado pelo principal, entao
  -- restaura-lo criaria um contato solto com o mesmo numero na historia. Restaurar o
  -- principal desfaz a mesclagem de fato; use-o em vez do secundario.
  IF EXISTS (
    SELECT 1 FROM public.contacts
     WHERE id = ANY(p_ids) AND merged_into_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'Contato mesclado nao pode ser restaurado: ele faz parte de outro contato. Restaure o contato principal.'
      USING ERRCODE = 'P0001';
  END IF;

  WITH restaurados AS (
    UPDATE public.contacts c
       SET deleted_at = NULL
     WHERE c.id = ANY(p_ids)
       AND c.deleted_at IS NOT NULL
       AND c.merged_into_id IS NULL
       AND public.can_edit_contact(
             c.assigned_to,
             c.queue_id,
             (SELECT array_agg(v) FROM public.get_visible_agent_ids(auth.uid()) v),
             (SELECT public.get_profile_id_for_user(auth.uid())),
             (SELECT public.is_admin_or_supervisor(auth.uid()))
           )
    RETURNING c.id
  )
  SELECT count(*) INTO v_count FROM restaurados;

  IF COALESCE(v_count, 0) = 0 THEN
    RAISE EXCEPTION 'Nenhum contato elegivel para restauracao.' USING ERRCODE = 'P0001';
  END IF;

  RETURN v_count;
END;
$function$;

COMMENT ON FUNCTION public.restore_contacts(uuid[]) IS
  'CT-086: tira contatos da lixeira (deleted_at = NULL) com o mesmo predicado de permissao da exclusao. E010: recusa contato mesclado (merged_into_id preenchido).';

REVOKE ALL ON FUNCTION public.restore_contacts(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.restore_contacts(uuid[]) TO authenticated;

-- ---------------------------------------------------------------------------
-- RPC de mesclagem: soft delete + preenchimento de campo vazio.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.merge_contacts_atomic(
  p_primary_id uuid,
  p_secondary_ids uuid[],
  p_merged_fields jsonb DEFAULT '{}'::jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_secondary_ids uuid[];
  v_expected integer;
  v_locked integer;
  v_relation record;
  v_moved bigint := 0;
  v_affected bigint;
  v_secondary_link public.crm_contact_links%ROWTYPE;
  v_primary_before public.contacts%ROWTYPE;
  v_sec public.contacts%ROWTYPE;
  v_filled text[] := ARRAY[]::text[];
  v_name text;
  v_surname text;
  v_nickname text;
  v_phone text;
  v_email text;
  v_company text;
  v_job_title text;
  v_contact_type text;
  v_avatar_url text;
  v_tags text[];
BEGIN
  IF COALESCE(auth.role(), '') <> 'service_role'
     AND COALESCE(public.is_admin_or_supervisor(auth.uid()), false) IS NOT TRUE THEN
    RAISE EXCEPTION 'insufficient_privilege' USING ERRCODE = '42501';
  END IF;

  SELECT array_agg(DISTINCT id ORDER BY id), count(DISTINCT id)
  INTO v_secondary_ids, v_expected
  FROM unnest(COALESCE(p_secondary_ids, ARRAY[]::uuid[])) AS ids(id)
  WHERE id IS NOT NULL AND id <> p_primary_id;

  IF p_primary_id IS NULL OR v_expected IS NULL OR v_expected < 1 OR v_expected > 50 THEN
    RAISE EXCEPTION 'invalid_contact_merge_set' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(COALESCE(p_merged_fields, '{}'::jsonb)) <> 'object'
     OR EXISTS (
       SELECT 1 FROM jsonb_object_keys(COALESCE(p_merged_fields, '{}'::jsonb)) AS key
       WHERE key NOT IN ('name','surname','nickname','phone','email','company','job_title','contact_type','avatar_url','tags')
     ) THEN
    RAISE EXCEPTION 'invalid_contact_merge_fields' USING ERRCODE = '22023';
  END IF;

  PERFORM 1 FROM public.contacts
  WHERE id = p_primary_id OR id = ANY(v_secondary_ids)
  ORDER BY id
  FOR UPDATE;
  GET DIAGNOSTICS v_locked = ROW_COUNT;
  IF v_locked <> v_expected + 1 THEN
    RAISE EXCEPTION 'contact_merge_target_missing' USING ERRCODE = 'P0002';
  END IF;

  -- E010: secundario ja mesclado nao e mesclado de novo (evita trilha duplicada).
  IF EXISTS (
    SELECT 1 FROM public.contacts
    WHERE id = ANY(v_secondary_ids) AND merged_into_id IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'contact_already_merged' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_primary_before FROM public.contacts WHERE id = p_primary_id;

  IF EXISTS (SELECT 1 FROM public.crm_contact_links WHERE zapp_contact_id = p_primary_id)
     AND EXISTS (SELECT 1 FROM public.crm_contact_links WHERE zapp_contact_id = ANY(v_secondary_ids)) THEN
    RAISE EXCEPTION 'crm_contact_link_conflict' USING ERRCODE = '23505';
  END IF;
  SELECT * INTO v_secondary_link
  FROM public.crm_contact_links
  WHERE zapp_contact_id = ANY(v_secondary_ids)
  ORDER BY zapp_contact_id
  LIMIT 1;
  IF FOUND AND (
    SELECT count(*) FROM public.crm_contact_links WHERE zapp_contact_id = ANY(v_secondary_ids)
  ) > 1 THEN
    RAISE EXCEPTION 'crm_contact_link_conflict' USING ERRCODE = '23505';
  END IF;
  IF v_secondary_link.id IS NOT NULL THEN
    UPDATE public.crm_contact_links
    SET zapp_contact_id = p_primary_id, verified_at = now()
    WHERE id = v_secondary_link.id;
  END IF;

  -- Mesclagem autorizada em andamento: o loop abaixo reatribui contact_id das notas (e demais
  -- FKs) do secundario para o primario. O guard de identidade das notas aceita essa reatribuicao
  -- SOMENTE enquanto este sinal transacional estiver ligado.
  PERFORM set_config('app.contact_merge_identity', 'on', true);

  -- Move todas as FKs simples atuais e futuras que apontem para contacts(id).
  -- Unique/conflict em qualquer dependencia aborta e reverte a transacao inteira.
  FOR v_relation IN
    SELECT ns.nspname AS schema_name, rel.relname AS table_name, att.attname AS column_name
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace ns ON ns.oid = rel.relnamespace
    JOIN pg_attribute att ON att.attrelid = con.conrelid AND att.attnum = con.conkey[1]
    WHERE con.contype = 'f'
      AND con.confrelid = 'public.contacts'::regclass
      AND array_length(con.conkey, 1) = 1
      AND array_length(con.confkey, 1) = 1
      AND ns.nspname = 'public'
      AND rel.relname <> 'crm_contact_links'
    LOOP
    EXECUTE format(
      'UPDATE %I.%I SET %I = $1 WHERE %I = ANY($2)',
      v_relation.schema_name, v_relation.table_name,
      v_relation.column_name, v_relation.column_name
    ) USING p_primary_id, v_secondary_ids;
    GET DIAGNOSTICS v_affected = ROW_COUNT;
    v_moved := v_moved + v_affected;
  END LOOP;

  -- Desliga o sinal: o resto da funcao/transacao volta ao caminho padrao (nota imutavel).
  PERFORM set_config('app.contact_merge_identity', 'off', true);

  -- E010: trilha recuperavel. O snapshot integral do secundario e o que permite refazer
  -- qualquer campo que o usuario nao escolheu.
  INSERT INTO public.contact_merge_audit (
    primary_contact_id, secondary_contact_id, primary_phone_before,
    secondary_snapshot, merged_fields, moved_relations, actor_id
  )
  SELECT p_primary_id, c.id, v_primary_before.phone, to_jsonb(c),
         COALESCE(p_merged_fields, '{}'::jsonb), v_moved, auth.uid()
  FROM public.contacts c
  WHERE c.id = ANY(v_secondary_ids);

  -- Preenchimento: o que veio em p_merged_fields vence; o que ficou vazio no primario
  -- recebe o primeiro valor nao vazio encontrado nos secundarios, na ordem de id.
  v_name := v_primary_before.name;
  v_surname := v_primary_before.surname;
  v_nickname := v_primary_before.nickname;
  v_phone := v_primary_before.phone;
  v_email := v_primary_before.email;
  v_company := v_primary_before.company;
  v_job_title := v_primary_before.job_title;
  v_contact_type := v_primary_before.contact_type;
  v_avatar_url := v_primary_before.avatar_url;
  v_tags := v_primary_before.tags;

  FOR v_sec IN
    SELECT * FROM public.contacts
    WHERE id = ANY(v_secondary_ids)
    ORDER BY id
  LOOP
    IF nullif(btrim(COALESCE(v_name, '')), '') IS NULL AND nullif(btrim(COALESCE(v_sec.name, '')), '') IS NOT NULL THEN
      v_name := v_sec.name; v_filled := v_filled || ARRAY['name']::text[];
    END IF;
    IF nullif(btrim(COALESCE(v_surname, '')), '') IS NULL AND nullif(btrim(COALESCE(v_sec.surname, '')), '') IS NOT NULL THEN
      v_surname := v_sec.surname; v_filled := v_filled || ARRAY['surname']::text[];
    END IF;
    IF nullif(btrim(COALESCE(v_nickname, '')), '') IS NULL AND nullif(btrim(COALESCE(v_sec.nickname, '')), '') IS NOT NULL THEN
      v_nickname := v_sec.nickname; v_filled := v_filled || ARRAY['nickname']::text[];
    END IF;
    IF nullif(btrim(COALESCE(v_phone, '')), '') IS NULL AND nullif(btrim(COALESCE(v_sec.phone, '')), '') IS NOT NULL THEN
      v_phone := v_sec.phone; v_filled := v_filled || ARRAY['phone']::text[];
    END IF;
    IF nullif(btrim(COALESCE(v_email, '')), '') IS NULL AND nullif(btrim(COALESCE(v_sec.email, '')), '') IS NOT NULL THEN
      v_email := v_sec.email; v_filled := v_filled || ARRAY['email']::text[];
    END IF;
    IF nullif(btrim(COALESCE(v_company, '')), '') IS NULL AND nullif(btrim(COALESCE(v_sec.company, '')), '') IS NOT NULL THEN
      v_company := v_sec.company; v_filled := v_filled || ARRAY['company']::text[];
    END IF;
    IF nullif(btrim(COALESCE(v_job_title, '')), '') IS NULL AND nullif(btrim(COALESCE(v_sec.job_title, '')), '') IS NOT NULL THEN
      v_job_title := v_sec.job_title; v_filled := v_filled || ARRAY['job_title']::text[];
    END IF;
    IF nullif(btrim(COALESCE(v_contact_type, '')), '') IS NULL AND nullif(btrim(COALESCE(v_sec.contact_type, '')), '') IS NOT NULL THEN
      v_contact_type := v_sec.contact_type; v_filled := v_filled || ARRAY['contact_type']::text[];
    END IF;
    IF nullif(btrim(COALESCE(v_avatar_url, '')), '') IS NULL AND nullif(btrim(COALESCE(v_sec.avatar_url, '')), '') IS NOT NULL THEN
      v_avatar_url := v_sec.avatar_url; v_filled := v_filled || ARRAY['avatar_url']::text[];
    END IF;
    IF COALESCE(array_length(v_tags, 1), 0) = 0 AND COALESCE(array_length(v_sec.tags, 1), 0) > 0 THEN
      v_tags := v_sec.tags; v_filled := v_filled || ARRAY['tags']::text[];
    END IF;
  END LOOP;

  IF p_merged_fields ? 'name' THEN v_name := NULLIF(p_merged_fields->>'name', ''); END IF;
  IF p_merged_fields ? 'surname' THEN v_surname := p_merged_fields->>'surname'; END IF;
  IF p_merged_fields ? 'nickname' THEN v_nickname := p_merged_fields->>'nickname'; END IF;
  IF p_merged_fields ? 'phone' THEN v_phone := NULLIF(p_merged_fields->>'phone', ''); END IF;
  IF p_merged_fields ? 'email' THEN v_email := p_merged_fields->>'email'; END IF;
  IF p_merged_fields ? 'company' THEN v_company := p_merged_fields->>'company'; END IF;
  IF p_merged_fields ? 'job_title' THEN v_job_title := p_merged_fields->>'job_title'; END IF;
  IF p_merged_fields ? 'contact_type' THEN v_contact_type := p_merged_fields->>'contact_type'; END IF;
  IF p_merged_fields ? 'avatar_url' THEN v_avatar_url := p_merged_fields->>'avatar_url'; END IF;
  IF p_merged_fields ? 'tags' THEN
    v_tags := ARRAY(
      SELECT DISTINCT value FROM jsonb_array_elements_text(p_merged_fields->'tags') AS value
    );
  END IF;

  -- E010: soft delete no lugar do DELETE fisico. O registro continua no banco com o
  -- telefone dele; o vinculo para o principal fica em merged_into_id.
  UPDATE public.contacts
  SET deleted_at = COALESCE(deleted_at, now()),
      merged_into_id = p_primary_id,
      merged_at = now(),
      updated_at = now()
  WHERE id = ANY(v_secondary_ids);
  GET DIAGNOSTICS v_affected = ROW_COUNT;
  IF v_affected <> v_expected THEN
    RAISE EXCEPTION 'contact_merge_delete_failed' USING ERRCODE = 'P0002';
  END IF;

  -- Grava os campos no primario SOMENTE depois que os secundarios foram liberados: se o
  -- telefone escolhido for o do secundario, o valor so fica livre agora (contacts_phone_key
  -- e UNIQUE NOT DEFERRABLE).
  UPDATE public.contacts
  SET name = v_name,
      surname = v_surname,
      nickname = v_nickname,
      phone = v_phone,
      email = v_email,
      company = v_company,
      job_title = v_job_title,
      contact_type = v_contact_type,
      avatar_url = v_avatar_url,
      tags = v_tags,
      updated_at = now()
  WHERE id = p_primary_id;

  -- E010: guarda o telefone original de cada secundario. Sai do SNAPSHOT da trilha, nao da
  -- tabela: o loop acima move toda FK simples (inclusive a de contact_merge_audit) e, como o
  -- telefone do secundario continua em contacts ate o fim da transacao, ler contacts aqui
  -- exigiria esperar o UPDATE de soft delete. Aqui o dado ja esta seguro na trilha.
  INSERT INTO public.contact_merge_phone_history (contact_id, primary_contact_id, phone)
  SELECT (a.secondary_snapshot->>'id')::uuid, p_primary_id, a.secondary_snapshot->>'phone'
  FROM public.contact_merge_audit a
  WHERE a.primary_contact_id = p_primary_id
    AND a.secondary_contact_id = ANY(v_secondary_ids)
    AND nullif(btrim(COALESCE(a.secondary_snapshot->>'phone', '')), '') IS NOT NULL;

  RETURN jsonb_build_object(
    'primary_id', p_primary_id,
    'merged_contacts', v_expected,
    'moved_relations', v_moved,
    'filled_from_secondary', to_jsonb(v_filled)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.merge_contacts_atomic(uuid, uuid[], jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.merge_contacts_atomic(uuid, uuid[], jsonb) TO authenticated, service_role;

COMMENT ON FUNCTION public.merge_contacts_atomic(uuid, uuid[], jsonb) IS
  'E010: mescla contatos preservando dados. O secundario vira soft delete (deleted_at + merged_into_id) com snapshot em contact_merge_audit e telefone em contact_merge_phone_history; campo vazio do primario recebe o valor do secundario e p_merged_fields sempre vence.';
