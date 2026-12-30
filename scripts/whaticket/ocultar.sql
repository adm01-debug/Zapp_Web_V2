-- Tira o histórico do WhaTicket da tela sem apagar nada: sem estas funções o Zapp fica como antes da carga.
-- Volta com reexibir.sql.
BEGIN;
ALTER FUNCTION public.historico_da_conversa(uuid, timestamptz, integer, uuid, integer) RENAME TO historico_da_conversa_oculta;
ALTER FUNCTION public.historico_arquivos_do_contato(uuid, timestamptz, uuid, integer) RENAME TO historico_arquivos_do_contato_oculta;
ALTER FUNCTION public.historico_contar_arquivos(uuid) RENAME TO historico_contar_arquivos_oculta;
ALTER FUNCTION public.historico_buscar(text, text, boolean, timestamptz, text[], integer) RENAME TO historico_buscar_oculta;
NOTIFY pgrst, 'reload schema';
COMMIT;
