-- IA-093 — Registro de compromissos: condicao, responsavel e estados.
--
-- O registro manual (categoria `promise` em `contact_notes`) sabia apenas
-- aberta/concluida (`is_done`) e nunca dizia QUEM assumiu o compromisso — so quem
-- digitou a nota. Falta tambem a CONDICAO ("entrega se o pedido fechar acima de
-- X") e os estados de negociacao: proposta, confirmada, alterada, cancelada.
--
-- Decisoes de forma:
--  * `is_done` continua sendo a verdade de "cumprida". O estado NAO substitui
--    `is_done`: um compromisso cancelado nao esta cumprido. Estado e o ciclo de
--    vida; `is_done` e o desfecho de sucesso.
--  * `promise_owner_id` nulavel: sem responsavel explicito, quem registrou a nota
--    assume (o front ja mostra "Por: <autor>"), e o null representa exatamente
--    isso. Nao inventamos o autor no banco para nao congelar uma informacao falsa.

ALTER TABLE public.contact_notes
  ADD COLUMN IF NOT EXISTS promise_condition text,
  ADD COLUMN IF NOT EXISTS promise_owner_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS promise_status text NOT NULL DEFAULT 'proposta';

ALTER TABLE public.contact_notes DROP CONSTRAINT IF EXISTS contact_notes_promise_status_check;
ALTER TABLE public.contact_notes
  ADD CONSTRAINT contact_notes_promise_status_check
  CHECK (promise_status IN ('proposta', 'confirmada', 'alterada', 'cancelada', 'cumprida'));

-- Cancelada nao pode estar cumprida ao mesmo tempo: os dois campos sao coerentes.
ALTER TABLE public.contact_notes DROP CONSTRAINT IF EXISTS contact_notes_promise_cancelada_ck;
ALTER TABLE public.contact_notes
  ADD CONSTRAINT contact_notes_promise_cancelada_ck
  CHECK (NOT (promise_status = 'cancelada' AND is_done = true));

COMMENT ON COLUMN public.contact_notes.promise_condition IS
  'IA-093: condicao do compromisso (ex.: entrega condicionada a aprovacao da arte)';
COMMENT ON COLUMN public.contact_notes.promise_owner_id IS
  'IA-093: quem assumiu o compromisso (null = quem registrou a nota)';
COMMENT ON COLUMN public.contact_notes.promise_status IS
  'IA-093: proposta | confirmada | alterada | cancelada | cumprida';

-- A tela de promessas filtra por contato + categoria e ordena por prazo.
CREATE INDEX IF NOT EXISTS idx_contact_notes_promise_abertas
  ON public.contact_notes (contact_id, due_date)
  WHERE category = 'promise' AND is_done = false;

-- ---------------------------------------------------------------------------
-- 2) Da memoria da conversa para o registro: `conversation_memory.promises_made`
--    era jsonb solto que morria ali. Esta funcao converte os itens ainda nao
--    registrados em promessas de verdade, de forma idempotente (dedupe pelo
--    texto dentro do mesmo contato).
-- ---------------------------------------------------------------------------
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
BEGIN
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
      coalesce(p_autor_id, (SELECT c.assigned_to FROM public.contacts c WHERE c.id = p_contact_id)),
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
REVOKE ALL ON FUNCTION public.sincronizar_promessas_da_memoria(uuid, uuid) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sincronizar_promessas_da_memoria(uuid, uuid) TO service_role;
