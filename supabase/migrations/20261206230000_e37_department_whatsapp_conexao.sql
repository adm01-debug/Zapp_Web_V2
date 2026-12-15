-- e37_department_whatsapp_conexao
-- Rollback: DROP FUNCTION IF EXISTS public.get_department_whatsapp_connection_name(text);

-- E37: o Salvar gravava o MODO mas a tela nunca ligava o departamento a um
-- numero. A URL da Evolution API era digitada, enviada e descartada
-- (`evolution_url` nao e coluna nem parametro da RPC), e nao havia como escolher
-- a conexao.
--
-- O contrato de banco JA EXISTE desde 20261006213734 (F10):
--   * `get_department_whatsapp_config(p_department_id)` devolve
--     TABLE(mode, instance_id, has_api_key) sob a guarda canonica
--     public.is_admin_or_supervisor();
--   * `set_department_whatsapp_config(..., p_instance_id)` grava a coluna.
-- Logo esta migration NAO toca nenhuma delas (tipo de retorno de TABLE nao
-- muda sem DROP + recriacao, e recriar seria sobrescrever o contrato de outro
-- agente). O que faltava era o front: enviar `p_instance_id` e oferecer a
-- escolha. O unico acrescimo de banco e o NOME da conexao, para o admin
-- reconhecer o numero na tela — `instance_id` sozinho nao diz nada.
--
-- Aditiva e leitura: mesma guarda da RPC irma; nenhuma coluna de segredo.

CREATE OR REPLACE FUNCTION public.get_department_whatsapp_connection_name(p_instance_id text)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF NOT public.is_admin_or_supervisor(auth.uid()) THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  IF p_instance_id IS NULL OR p_instance_id = '' THEN
    RETURN NULL;
  END IF;

  RETURN (SELECT wc.name FROM public.whatsapp_connections wc
           WHERE wc.instance_id = p_instance_id
           LIMIT 1);
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.get_department_whatsapp_connection_name(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_department_whatsapp_connection_name(text) TO authenticated;