-- Desfaz a 20270101185000 (E440): some a lista de conversas aguardando, a pendencia por
-- conversa e o calculo novo; o painel volta a ler sla_first_response_metrics (ja com o formato
-- antigo, por linha), por isso nada em producao depende destas funcoes. Nenhuma tabela e criada
-- nem alterada pela migration, entao nao ha dado a preservar.
BEGIN;
DROP FUNCTION IF EXISTS public.sla_conversas_aguardando(timestamptz, uuid);
DROP FUNCTION IF EXISTS public.sla_first_response_pendencias(timestamptz);
DROP FUNCTION IF EXISTS public.sla_first_response_metrics_v2(timestamptz);
COMMIT;
