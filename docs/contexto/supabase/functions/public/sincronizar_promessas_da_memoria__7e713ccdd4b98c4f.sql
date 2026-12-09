CREATE OR REPLACE FUNCTION public.sincronizar_promessas_da_memoria(p_contact_id uuid, p_autor_id uuid DEFAULT NULL::uuid)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$
