-- email_attachments: chave de upsert estavel pelo partId da parte MIME
--
-- CAUSA
-- O upsert dos anexos usa `onConflict: email_message_id,gmail_attachment_id`
-- (`supabase/functions/_shared/gmail-helpers.ts:385` e
-- `supabase/functions/gmail-webhook/index.ts:313`), mas o `attachmentId` do
-- Gmail **nao e estavel**: a API devolve um id novo a cada `messages.get` da
-- mesma mensagem. A constraint `email_attachments_msg_att_key` existe e esta
-- correta para o que declara -- ela so nunca casa, porque o lado direito da
-- chave muda. Cada re-sincronizacao da mesma mensagem insere o anexo de novo.
--
-- MEDIDO EM PRODUCAO (21/12/2026, so leitura)
--   email_attachments: 84.790 linhas para 245 e-mails = 346,1 por mensagem
--   pior mensagem: 485e1be4-e154-41ec-ade4-e15b14b64ccc, 10.328 linhas para 2
--     arquivos
--   outra: 4e1d6b46..., 5.233 copias de cada um dos 3 arquivos
--
-- O `partId` da parte MIME, ao contrario, e fixo para a mensagem: identifica a
-- posicao da parte na arvore MIME, que nao muda depois que a mensagem foi
-- entregue.
--
-- EFEITO NA TELA
-- `src/hooks/integrations/useGmail.ts:394` lista os anexos paginando ate o fim:
-- abrir a thread da pior mensagem carrega 10.328 linhas para mostrar 2 arquivos.
-- `supabase/functions/gmail-sync/index.ts:448` autoriza o download procurando
-- `gmail_attachment_id`; com a chave estavel a linha passa a guardar sempre o id
-- MAIS RECENTE, entao esse caminho melhora -- hoje ele pode nao achar o anexo
-- quando o id que o front tem envelheceu.
--
-- O QUE MUDA
-- Coluna `gmail_part_id` e indice unico `(email_message_id, gmail_part_id)`.
-- O indice e TOTAL de proposito: as 84.790 linhas antigas ficam com NULL, e no
-- Postgres NULLs sao distintos entre si num indice unico, entao elas nao
-- conflitam. Indice parcial nao serviria: `ON CONFLICT (a, b)` so infere um
-- indice parcial se o INSERT repetir o predicado, e o PostgREST nao o repete.
--
-- O QUE ESTA MIGRATION NAO FAZ
-- Nao apaga nenhuma das 84.790 linhas -- deleção de dado e decisão do dono.
-- Para a conta crescer, nao a encolhe. Na primeira re-sincronizacao de uma
-- mensagem antiga o upsert por `partId` nao casa as linhas de NULL e insere UMA
-- linha nova por anexo; dai em diante casa sempre.
-- Nao remove `email_attachments_msg_att_key`: ela continua barrando o par
-- (mensagem, attachmentId) repetido, e o UPDATE do upsert atualiza a propria
-- linha, sem violar.
--
-- ROLLBACK
--   DROP INDEX IF EXISTS public.email_attachments_part_unico;
--   ALTER TABLE public.email_attachments DROP COLUMN IF EXISTS gmail_part_id;

ALTER TABLE public.email_attachments
  ADD COLUMN IF NOT EXISTS gmail_part_id text;

COMMENT ON COLUMN public.email_attachments.gmail_part_id IS
  'partId da parte MIME no Gmail: fixo para a mensagem, ao contrario de gmail_attachment_id, que muda a cada messages.get. E a chave de upsert dos anexos. NULL nas linhas gravadas antes de 20261219346000.';

CREATE UNIQUE INDEX IF NOT EXISTS email_attachments_part_unico
  ON public.email_attachments (email_message_id, gmail_part_id);
