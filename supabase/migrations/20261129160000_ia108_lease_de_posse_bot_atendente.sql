-- IA-108 — Disputa bot × atendente: lease de posse da conversa.
--
-- O bot L1 decidia responder só olhando `chatbot_flows.is_active`. Quando um
-- atendente humano assumia a conversa, nada avisava o bot: ele continuava
-- respondendo por cima, às vezes contradizendo o que o humano acabou de dizer.
--
-- Aqui a posse da conversa (contato + conexão, que é a chave real do canal) fica
-- registrada com prazo. Quem tem a posse responde; os demais falam só quando ela
-- vence. `held_until` no passado equivale a livre, então não há rotina de faxina.

CREATE TABLE IF NOT EXISTS public.conversation_ownership (
  contact_id uuid NOT NULL REFERENCES public.contacts(id) ON DELETE CASCADE,
  whatsapp_connection_id uuid NOT NULL,
  owner_kind text NOT NULL CHECK (owner_kind IN ('agent', 'bot')),
  owner_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  held_until timestamptz NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (contact_id, whatsapp_connection_id)
);

COMMENT ON TABLE public.conversation_ownership IS
  'IA-108: quem responde a conversa (atendente ou bot) e até quando. Posse vencida = livre.';

ALTER TABLE public.conversation_ownership ENABLE ROW LEVEL SECURITY;

-- Leitura para quem atende: a UI precisa mostrar quem está com a conversa.
DROP POLICY IF EXISTS "conversation_ownership_select_staff" ON public.conversation_ownership;
CREATE POLICY "conversation_ownership_select_staff"
  ON public.conversation_ownership FOR SELECT TO authenticated
  -- `is_staff(uuid)` existe no banco de produção mas nunca entrou na cadeia de
  -- migrations (o replay local reprovava esta migration por isso). A função
  -- equivalente que a cadeia cria é `is_admin_or_supervisor`.
  USING (public.is_admin_or_supervisor(auth.uid()));

-- Escrita só pelo servidor (as funções abaixo, com SECURITY DEFINER). Sem
-- política de INSERT/UPDATE/DELETE para `authenticated`: posse não se forja.

/**
 * O atendente assume a conversa. Enquanto a posse durar, o bot L1 não responde.
 * `p_minutes` é a janela de silêncio do bot; assumir de novo estende a janela.
 */
CREATE OR REPLACE FUNCTION public.register_conversation_ownership(
  p_contact_id uuid,
  p_connection_id uuid,
  p_minutes integer DEFAULT 30
) RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_profile uuid;
  v_until timestamptz;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'register_conversation_ownership: usuário não autenticado' USING ERRCODE = '42501';
  END IF;
  IF p_minutes IS NULL OR p_minutes <= 0 OR p_minutes > 720 THEN
    RAISE EXCEPTION 'register_conversation_ownership: p_minutes deve estar entre 1 e 720' USING ERRCODE = '22023';
  END IF;

  SELECT id INTO v_profile FROM public.profiles WHERE user_id = v_user;
  IF v_profile IS NULL THEN
    RAISE EXCEPTION 'register_conversation_ownership: perfil não encontrado' USING ERRCODE = '42501';
  END IF;
  -- Só quem enxerga o contato pode assumir a conversa dele.
  IF NOT public.is_contact_visible_to_user(p_contact_id, v_user) THEN
    RAISE EXCEPTION 'register_conversation_ownership: contato fora do escopo do usuário' USING ERRCODE = '42501';
  END IF;

  v_until := now() + make_interval(mins => p_minutes);

  INSERT INTO public.conversation_ownership
    (contact_id, whatsapp_connection_id, owner_kind, owner_user_id, held_until, updated_at)
  VALUES (p_contact_id, p_connection_id, 'agent', v_profile, v_until, now())
  ON CONFLICT (contact_id, whatsapp_connection_id) DO UPDATE
    SET owner_kind = 'agent',
        owner_user_id = EXCLUDED.owner_user_id,
        held_until = EXCLUDED.held_until,
        updated_at = now();

  RETURN v_until;
END;
$$;

/**
 * O atendente devolve a conversa ao bot (libera a posse agora).
 */
CREATE OR REPLACE FUNCTION public.release_conversation(
  p_contact_id uuid,
  p_connection_id uuid
) RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profile uuid;
BEGIN
  SELECT id INTO v_profile FROM public.profiles WHERE user_id = auth.uid();
  IF v_profile IS NULL THEN
    RAISE EXCEPTION 'release_conversation: perfil não encontrado' USING ERRCODE = '42501';
  END IF;

  UPDATE public.conversation_ownership
     SET held_until = now(), updated_at = now()
   WHERE contact_id = p_contact_id
     AND whatsapp_connection_id = p_connection_id
     AND owner_kind = 'agent';

  RETURN FOUND;
END;
$$;

/**
 * Quem responde agora. `p_owner` = 'agent' | 'bot' | null (ninguém).
 * Chamada pelo bot L1 (service_role) antes de gerar resposta.
 */
CREATE OR REPLACE FUNCTION public.conversation_owner(
  p_contact_id uuid,
  p_connection_id uuid
) RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT o.owner_kind
    FROM public.conversation_ownership o
   WHERE o.contact_id = p_contact_id
     AND o.whatsapp_connection_id = p_connection_id
     AND o.held_until > now()
$$;

GRANT EXECUTE ON FUNCTION public.register_conversation_ownership(uuid, uuid, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.release_conversation(uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.conversation_owner(uuid, uuid) TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.register_conversation_ownership(uuid, uuid, integer) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.release_conversation(uuid, uuid) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.conversation_owner(uuid, uuid) FROM PUBLIC, anon;
