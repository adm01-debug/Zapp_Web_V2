-- Desfaz a 20261230200000_historico_whaticket. Só antes da virada e com ordem do dono: remove o histórico do
-- Zapp (a cópia local do WhaTicket continua intacta). Não toca em public.messages nem em contato que já existia.
-- Contato criado pela carga só sai se nada mais o usa; o que já recebeu mensagem fica.
BEGIN;
DROP TRIGGER contacts_historico_nao_anonimiza ON public.contacts;
CREATE TEMP TABLE criados ON COMMIT DROP AS SELECT DISTINCT contact_id AS id FROM public.historico_conversas WHERE situacao = 'criado';
DROP POLICY historico_whaticket_le_quem_ve_a_conversa ON storage.objects;
DROP FUNCTION public.historico_arquivos_do_contato(uuid, timestamptz, uuid, integer), public.historico_contar_arquivos(uuid),
  public.historico_buscar(text, text, boolean, timestamptz, text[], integer), public.historico_pode_abrir_arquivo(text), public.historico_da_conversa(uuid, timestamptz, integer, uuid, integer),
  public.historico_gravar_lote(uuid, jsonb, jsonb), public.historico_ligar_conversas(uuid, uuid, jsonb);
DROP TABLE public.mensagens_historico, public.historico_conversas, public.historico_arquivos, public.historico_cargas;
DROP FUNCTION public.historico_nao_se_apaga(), public.historico_contato_nao_anonimiza();
DELETE FROM public.contacts c USING criados k
WHERE c.id = k.id AND c.lead_origin = 'whaticket_historico' AND c.assigned_to IS NULL AND c.conversation_status = 'resolved'
  AND NOT EXISTS (SELECT 1 FROM public.messages m WHERE m.contact_id = c.id);
COMMIT;
