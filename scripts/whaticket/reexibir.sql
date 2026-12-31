-- Desfaz ocultar.sql.
BEGIN;
ALTER FUNCTION public.historico_da_conversa_oculta(uuid, timestamptz, integer, uuid, integer) RENAME TO historico_da_conversa;
ALTER FUNCTION public.historico_arquivos_do_contato_oculta(uuid, timestamptz, uuid, integer) RENAME TO historico_arquivos_do_contato;
ALTER FUNCTION public.historico_contar_arquivos_oculta(uuid) RENAME TO historico_contar_arquivos;
ALTER FUNCTION public.historico_buscar_oculta(text, text, boolean, timestamptz, text[], integer) RENAME TO historico_buscar;
NOTIFY pgrst, 'reload schema';
COMMIT;
