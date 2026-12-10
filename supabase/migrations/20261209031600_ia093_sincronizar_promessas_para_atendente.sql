-- IA-093 / IA-074 — o atendente importa as promessas da memoria da conversa.
--
-- `sincronizar_promessas_da_memoria(uuid, uuid)` (20261205191000) converte
-- `conversation_memory.promises_made` em `contact_notes` (category 'promise'),
-- mas so executava como service_role: nenhuma tela conseguia chamar e a promessa
-- gravada na memoria nunca virava registro de compromisso. Esta migration abre a
-- funcao ao atendente com os guardas que faltavam:
--
--   * chamada com JWT de usuario (auth.uid() nao nulo): exige perfil e que o
--     contato esteja no escopo do usuario (is_contact_visible_to_user) — 42501
--     senao. A funcao e SECURITY DEFINER e nao checava quem chamava;
--   * o autor passa a ser SEMPRE o perfil logado; `p_autor_id` vindo do cliente
--     e ignorado, para ninguem forjar autoria;
--   * chamada com service_role (auth.uid() nulo) mantem o comportamento atual
--     (p_autor_id ou contacts.assigned_to).
--
-- Mesma assinatura (uuid, uuid) e mesmo corpo de importacao: idempotente, dedupe
-- por contato e texto, itens vazios ou > 2000 caracteres ignorados.

CREATE OR REPLACE FUNCTION public.sincronizar_promessas_da_memoria(
  p_contact_id uuid,
  p_autor_id uuid DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $fn$
DECLARE
  v_item jsonb;
  v_texto text;
  v_criadas int := 0;
  v_memoria jsonb;
  v_tipo text;
  v_user uuid := auth.uid();
  v_autor uuid := p_autor_id;
BEGIN
  IF v_user IS NOT NULL THEN
    v_autor := public.current_profile_id();
    IF v_autor IS NULL THEN
      RAISE EXCEPTION 'sincronizar_promessas_da_memoria: perfil não encontrado' USING ERRCODE = '42501';
    END IF;
    IF NOT public.is_contact_visible_to_user(p_contact_id, v_user) THEN
      RAISE EXCEPTION 'sincronizar_promessas_da_memoria: contato fora do escopo do usuário' USING ERRCODE = '42501';
    END IF;
  END IF;

  SELECT promises_made INTO v_memoria
    FROM public.conversation_memory
   WHERE contact_id = p_contact_id
   LIMIT 1;

  IF v_memoria IS NULL OR jsonb_typeof(v_memoria) <> 'array' THEN
    RETURN 0;
  END IF;

  FOR v_item IN SELECT jsonb_array_elements(v_memoria) LOOP
    IF jsonb_typeof(v_item) = 'string' THEN
      v_texto := btrim(v_item #>> '{}');
    ELSE
      v_texto := btrim(coalesce(v_item ->> 'texto', v_item ->> 'text', ''));
    END IF;

    IF v_texto = '' OR length(v_texto) > 2000 THEN
      CONTINUE;
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.contact_notes n
       WHERE n.contact_id = p_contact_id
         AND n.category = 'promise'
         AND btrim(n.content) = v_texto
    ) THEN
      CONTINUE;
    END IF;

    v_tipo := CASE WHEN jsonb_typeof(v_item) = 'string' THEN 'humano' ELSE coalesce(v_item ->> 'origem', 'humano') END;

    INSERT INTO public.contact_notes (
      contact_id, author_id, content, category, promise_status, promise_owner_id
    ) VALUES (
      p_contact_id,
      coalesce(v_autor, (SELECT c.assigned_to FROM public.contacts c WHERE c.id = p_contact_id)),
      v_texto,
      'promise',
      -- Promessa declarada por humano ja nasce confirmada; a extraida pela IA e
      -- proposta ate alguem confirmar.
      CASE WHEN v_tipo = 'humano' THEN 'confirmada' ELSE 'proposta' END,
      NULL
    );
    v_criadas := v_criadas + 1;
  END LOOP;

  RETURN v_criadas;
END
$fn$;

REVOKE ALL ON FUNCTION public.sincronizar_promessas_da_memoria(uuid, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sincronizar_promessas_da_memoria(uuid, uuid) FROM anon;
GRANT EXECUTE ON FUNCTION public.sincronizar_promessas_da_memoria(uuid, uuid) TO authenticated, service_role;

-- Rollback (manual): reaplicar o corpo de 20261205191000 e
--   REVOKE EXECUTE ON FUNCTION public.sincronizar_promessas_da_memoria(uuid, uuid) FROM authenticated;
