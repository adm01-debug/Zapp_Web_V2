-- RECONSTRUCAO RETROATIVA. Este arquivo nao e prova do SQL que rodou em
-- producao: o registro `20261210090000 |
-- r9_f12_get_department_whatsapp_mode_is_admin_or_supervisor` existe no ledger
-- do banco oficial `tnnnlkbymytvtqngbbqh` com `statements` VAZIO (zero
-- elementos) e nunca teve arquivo no Git. O conteudo abaixo foi extraido do
-- estado real desse banco por `pg_get_functiondef` e pelo catalogo (`p.proacl`)
-- em 20/12/2026, conforme a regra 10 de `docs/agentes/banco.md` ("o ledger ao
-- vivo e a verdade"). O drift foi acusado pelo run do db-live-guard de 15/12.
--
-- A regra responde uma pergunta so: qual o modo de WhatsApp salvo no
-- departamento ('none' | 'evolution' | 'official'), sem devolver credencial
-- nenhuma. A tela de configuracao de WhatsApp do departamento le isso para
-- saber qual provedor mostrar; so admin e supervisor podem ler.
--
-- O que mudou em relacao a `20261009170000_p1_department_whatsapp_mode.sql`
-- (versao anterior da MESMA funcao, essa sim com arquivo no Git): o portao de
-- papel deixou de ler `profiles.role` na mao e passou a chamar
-- `public.is_admin_or_supervisor(auth.uid())`. Assinatura, tipo de retorno,
-- STABLE/SECURITY DEFINER, `search_path` e os SQLSTATE 42501 nao mudaram.

CREATE OR REPLACE FUNCTION public.get_department_whatsapp_mode(p_department_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_profile_id uuid;
  v_mode text;
BEGIN
  v_profile_id := public.current_profile_id();
  IF v_profile_id IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501';
  END IF;

  -- is_admin_or_supervisor() nunca devolve NULL (EXISTS e sempre boolean):
  -- deny-by-default fica implicito no NOT, sem precisar de IS NOT TRUE.
  IF NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  SELECT whatsapp_mode INTO v_mode FROM public.departments WHERE id = p_department_id;
  RETURN v_mode;
END;
$function$
;

-- Grants medidos no banco oficial em 20/12/2026 (`p.proacl` =
-- {postgres=X/postgres,authenticated=X/postgres,service_role=X/postgres}):
-- EXECUTE para `authenticated` e `service_role`, e para nenhum outro papel
-- (`anon` nao tem). `postgres` e o dono.
REVOKE ALL ON FUNCTION public.get_department_whatsapp_mode(uuid) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.get_department_whatsapp_mode(uuid) TO authenticated, service_role;
