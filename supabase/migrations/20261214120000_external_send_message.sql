-- Canal unico de mensagem para os sistemas do ecossistema Promo.
--
-- Contexto: mensagem entre sistemas (Gifts, Champions, automacoes) saia pelo
-- Bitrix24 e essa ponte esta morta. O WhatsApp do Zapp Web e o canal real da
-- empresa, para pessoa e para grupo de trabalho.
--
-- Estas tabelas sao o ENDERECO do canal; o transporte e a edge
-- `integration-messages` (#4018), que e a porta unica do ecossistema:
--   external_collaborators    -> espelho do colaborador (dono do dado: DP)
--   external_groups           -> apelido de grupo de trabalho (JID @g.us)
--   external_channel_routing  -> qual instancia atende cada projeto/audiencia
--   external_message_log      -> auditoria + idempotencia do envio
--
-- Sem telefone cadastrado a linha existe mas nao recebe: o envio pula. Nunca
-- inferir numero a partir de e-mail.

-- Espelho do Departamento Pessoal (DD-03), nao cadastro do Zapp. A chave e o id
-- do colaborador no DP e a linha e escrita pela rota `sync_collaborators` a
-- partir dos eventos colaborador.criado/atualizado/desligado. Desligado no DP =
-- `active = false` aqui; nada e apagado.
--
-- Sem INSERT de dados pessoais nesta migration: o repositorio e publico e o
-- colaborador e dado do DP, nao do codigo.
CREATE TABLE IF NOT EXISTS public.external_collaborators (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dp_colaborador_id text NOT NULL,
  email text NOT NULL,
  full_name text,
  phone_e164 text CHECK (phone_e164 IS NULL OR phone_e164 ~ '^[0-9]{12,15}$'),
  wa_jid text,
  instance_id text,
  active boolean NOT NULL DEFAULT true,
  source text NOT NULL DEFAULT 'departamento_pessoal',
  synced_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT external_collaborators_dp_id_key UNIQUE (dp_colaborador_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS external_collaborators_email_key
  ON public.external_collaborators (lower(email));

CREATE TABLE IF NOT EXISTS public.external_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project text NOT NULL CHECK (project IN ('promo_gifts', 'promo_champions', 'promo_zapp',
                         'promo_supply', 'departamento_pessoal', 'fator_x',
                         'singu', 'lalamove', 'promo_finance', 'loggi_flow')),
  group_key text NOT NULL,
  display_name text NOT NULL,
  wa_jid text NOT NULL,
  instance_id text,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT external_groups_project_key_key UNIQUE (project, group_key),
  CONSTRAINT external_groups_jid_is_group CHECK (wa_jid LIKE '%@g.us')
);

CREATE TABLE IF NOT EXISTS public.external_channel_routing (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project text NOT NULL CHECK (project IN ('promo_gifts', 'promo_champions', 'promo_zapp',
                         'promo_supply', 'departamento_pessoal', 'fator_x',
                         'singu', 'lalamove', 'promo_finance', 'loggi_flow')),
  audience text NOT NULL CHECK (audience IN ('collaborator', 'group')),
  instance_id text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT external_channel_routing_project_audience_key UNIQUE (project, audience)
);

CREATE TABLE IF NOT EXISTS public.external_message_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id text NOT NULL,
  project text NOT NULL CHECK (project IN ('promo_gifts', 'promo_champions', 'promo_zapp',
                         'promo_supply', 'departamento_pessoal', 'fator_x',
                         'singu', 'lalamove', 'promo_finance', 'loggi_flow')),
  audience text NOT NULL CHECK (audience IN ('collaborator', 'group')),
  channel text NOT NULL DEFAULT 'whatsapp',
  -- e-mail do colaborador ou group_key do grupo: nunca o telefone.
  recipient_ref text NOT NULL,
  instance_id text,
  status text NOT NULL CHECK (status IN ('sending', 'sent', 'failed')),
  provider_message_id text,
  error_code text,
  metadata jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  -- Claim de idempotencia: repetir a chamada com o mesmo request_id e
  -- destinatario viola esta chave e a edge responde `duplicate`.
  CONSTRAINT external_message_log_request_recipient_key UNIQUE (request_id, recipient_ref)
);

CREATE INDEX IF NOT EXISTS external_message_log_project_created_idx
  ON public.external_message_log (project, created_at DESC);

CREATE INDEX IF NOT EXISTS external_message_log_status_idx
  ON public.external_message_log (status, created_at DESC)
  WHERE status <> 'sent';

ALTER TABLE public.external_collaborators ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_channel_routing ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_message_log ENABLE ROW LEVEL SECURITY;

-- A tela le o endereco; so grupo e rota sao editaveis, e por admin. Colaborador
-- e espelho (quem escreve e a rota `sync_collaborators`, com service_role) e o
-- log e auditoria: nenhum dos dois e editavel a mao.
-- DELETE nao existe para authenticated em nenhuma tabela: desligar = active=false.
GRANT SELECT ON public.external_collaborators TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.external_groups TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.external_channel_routing TO authenticated;
GRANT SELECT ON public.external_message_log TO authenticated;
GRANT ALL ON public.external_collaborators TO service_role;
GRANT ALL ON public.external_groups TO service_role;
GRANT ALL ON public.external_channel_routing TO service_role;
GRANT ALL ON public.external_message_log TO service_role;

-- As 4 tabelas JA existem nos ambientes aplicados: sem o DROP abaixo o replay
-- quebra em `policy already exists` e a migration deixa de ser reexecutavel.
DROP POLICY IF EXISTS external_collaborators_admin_read ON public.external_collaborators;
DROP POLICY IF EXISTS external_groups_admin_read ON public.external_groups;
DROP POLICY IF EXISTS external_groups_admin_insert ON public.external_groups;
DROP POLICY IF EXISTS external_groups_admin_update ON public.external_groups;
DROP POLICY IF EXISTS external_channel_routing_admin_read ON public.external_channel_routing;
DROP POLICY IF EXISTS external_channel_routing_admin_insert ON public.external_channel_routing;
DROP POLICY IF EXISTS external_channel_routing_admin_update ON public.external_channel_routing;
DROP POLICY IF EXISTS external_message_log_admin_read ON public.external_message_log;

CREATE POLICY external_collaborators_admin_read ON public.external_collaborators
  FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));

CREATE POLICY external_groups_admin_read ON public.external_groups
  FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));

CREATE POLICY external_groups_admin_insert ON public.external_groups
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()));

CREATE POLICY external_groups_admin_update ON public.external_groups
  FOR UPDATE TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()))
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()));

CREATE POLICY external_channel_routing_admin_read ON public.external_channel_routing
  FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));

CREATE POLICY external_channel_routing_admin_insert ON public.external_channel_routing
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()));

CREATE POLICY external_channel_routing_admin_update ON public.external_channel_routing
  FOR UPDATE TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()))
  WITH CHECK (public.is_admin_or_supervisor(auth.uid()));

-- Log e escrito pela edge (service_role). Admin le; ninguem reescreve.
CREATE POLICY external_message_log_admin_read ON public.external_message_log
  FOR SELECT TO authenticated
  USING (public.is_admin_or_supervisor(auth.uid()));
