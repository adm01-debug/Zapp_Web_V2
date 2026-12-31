-- =====================================================================
-- Desfazer de 20261231142000_lote2d_painel_eventos_e_limiares.sql
-- =====================================================================
BEGIN;
SET LOCAL lock_timeout = '5s';

DROP FUNCTION IF EXISTS public.eventos_admin_reenviar_janela(text, timestamptz, timestamptz);
DROP FUNCTION IF EXISTS public.eventos_admin_republicar_sem_destino(text, integer);
DROP FUNCTION IF EXISTS public.eventos_admin_reprocessar_entrada(uuid);
DROP FUNCTION IF EXISTS public.eventos_admin_reenfileirar(uuid, text);
DROP FUNCTION IF EXISTS public.eventos_painel_sinais(integer);
DROP FUNCTION IF EXISTS public.eventos_painel_falhas(integer);
DROP FUNCTION IF EXISTS public.eventos_painel_entradas(integer);
DROP FUNCTION IF EXISTS public.eventos_painel_entregas(text, integer);
DROP FUNCTION IF EXISTS public.eventos_painel_fila();
DROP FUNCTION IF EXISTS public.eventos_painel_guarda();
DROP FUNCTION IF EXISTS public.ops_alertas_checar_agora();
DROP FUNCTION IF EXISTS public.preco_modelo_ia_registrar(text, text, numeric, text, text, text);
DROP FUNCTION IF EXISTS public.limiar_ops_salvar(text, numeric, boolean);
DROP FUNCTION IF EXISTS public.limiar_ia_salvar(text, text, numeric, integer, boolean, text);
DROP FUNCTION IF EXISTS public.ops_saude_painel();
DROP FUNCTION IF EXISTS public.precos_modelo_ia_listar(integer);
DROP FUNCTION IF EXISTS public.limiares_ops_listar();
DROP FUNCTION IF EXISTS public.limiares_ia_listar();
DROP FUNCTION IF EXISTS public.limiares_painel_guarda(boolean);

COMMIT;
