-- Desfaz a 20261230200000_historico_whaticket (a cópia local do WhaTicket continua intacta). Não toca em
-- public.messages nem em public.contacts: nenhum contato é apagado, nem o criado pela carga.
-- Com qualquer conversa ou mensagem carregada, RECUSA sem exceção: histórico carregado não se apaga.
-- Após a carga, para tirar da tela sem apagar, use ocultar.sql (volta com reexibir.sql).
BEGIN;
LOCK TABLE public.historico_conversas, public.mensagens_historico IN ACCESS EXCLUSIVE MODE;
DO $$
DECLARE
  linhas bigint;
BEGIN
  SELECT count(*) INTO linhas FROM public.mensagens_historico;
  IF linhas > 0 THEN
    RAISE EXCEPTION 'há % mensagem(ns) do WhaTicket guardada(s): desfazer recusado, o histórico não se apaga', linhas;
  END IF;
  IF EXISTS (SELECT 1 FROM public.historico_conversas) THEN
    RAISE EXCEPTION 'há conversa do WhaTicket carregada: desfazer recusado, o histórico não se apaga';
  END IF;
END
$$;
DROP TRIGGER contacts_historico_nao_anonimiza ON public.contacts;
DROP POLICY historico_whaticket_le_quem_ve_a_conversa ON storage.objects;
DROP FUNCTION public.historico_arquivos_do_contato(uuid, timestamptz, uuid, integer), public.historico_contar_arquivos(uuid),
  public.historico_buscar(text, text, boolean, timestamptz, text[], integer), public.historico_pode_abrir_arquivo(text), public.historico_da_conversa(uuid, timestamptz, integer, uuid, integer),
  public.historico_gravar_lote(uuid, jsonb, jsonb), public.historico_ligar_conversas(uuid, uuid, jsonb);
DROP TABLE public.mensagens_historico, public.historico_conversas, public.historico_arquivos, public.historico_cargas;
DROP FUNCTION public.historico_nao_se_apaga(), public.historico_contato_nao_anonimiza();
COMMIT;
