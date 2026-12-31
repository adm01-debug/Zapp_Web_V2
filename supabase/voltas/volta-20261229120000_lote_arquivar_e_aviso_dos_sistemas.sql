-- Volta do lote de 20261229120000_lote_arquivar_e_aviso_dos_sistemas.sql
--
-- Regra do dono (27/12 e 30/12): nenhuma tabela, coluna ou linha e removida
-- para "voltar". A volta devolve o comportamento anterior das funcoes, gatilhos
-- e politicas. As colunas de arquivamento e as tabelas de guarda
-- (messages_apagadas, team_messages_apagadas, team_system_notices,
-- team_notice_channels) FICAM: ja guardam historia e apagar seria perda.
--
-- Cada bloco abaixo segue, na ordem, o "-- Rollback" da parte correspondente
-- da migration. Rodar em transacao unica.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. set_department_active: departamento volta a ser apagavel
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.set_department_active(uuid, boolean);
-- delete_department de 20261011191021_departments_admin.sql fica como esta;
-- restaurar a versao que apaga exige reaplicar aquele arquivo (decisao do dono).

-- ---------------------------------------------------------------------------
-- 2. Nota de contato volta a poder ser apagada
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS contact_notes_marca_arquivamento ON public.contact_notes;
DROP FUNCTION IF EXISTS public.contact_notes_marca_arquivamento();
-- GRANT DELETE de contact_notes NAO volta: ninguem apaga tabela nenhuma, regra do dono (31/12).

-- ---------------------------------------------------------------------------
-- 3. Base de conhecimento volta a poder ser apagada
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS knowledge_base_articles_marca_arquivamento ON public.knowledge_base_articles;
DROP TRIGGER IF EXISTS knowledge_base_files_marca_arquivamento ON public.knowledge_base_files;
DROP FUNCTION IF EXISTS public.knowledge_base_marca_arquivamento();

-- ---------------------------------------------------------------------------
-- 4. Conexao de WhatsApp volta a poder ser apagada
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS whatsapp_connections_marca_remocao ON public.whatsapp_connections;
DROP FUNCTION IF EXISTS public.whatsapp_connections_marca_remocao();
-- GRANT DELETE de whatsapp_connections NAO volta: ninguem apaga tabela nenhuma, regra do dono (31/12).
DROP POLICY IF EXISTS "Admins can delete connections" ON public.whatsapp_connections;
CREATE POLICY "Admins can delete connections" ON public.whatsapp_connections
  FOR DELETE TO authenticated USING (public.is_admin(auth.uid()));

-- ---------------------------------------------------------------------------
-- 5. Mensagem: sai a guarda de copia, a tabela messages_apagadas fica
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_messages_guarda_original ON public.messages;
DROP FUNCTION IF EXISTS public.messages_guarda_original();

-- ---------------------------------------------------------------------------
-- 6. Arquivo em uso: sai a trava do Storage
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "arquivo em uso nao se apaga" ON storage.objects;
DROP POLICY IF EXISTS "arquivo em uso nao se troca" ON storage.objects;
DROP FUNCTION IF EXISTS public.arquivo_em_uso(text, text);

-- ---------------------------------------------------------------------------
-- 7. Retencao de envio de teste volta ao padrao
-- ---------------------------------------------------------------------------
UPDATE public.talkx_settings SET value = '90'::jsonb WHERE key = 'retention_days_test_sends';

COMMIT;