-- 20261214130000_zapp_send_cron_secret
-- Credencial de máquina da edge `zapp-send` — o canal oficial de mensagens
-- automatizadas do ecossistema Promo Brindes (Singu, Departamento Pessoal e
-- Fator X mandam WhatsApp de cliente, colaborador e grupo de trabalho por ela).
--
-- Padrão já usado no projeto (20260927320000 / 20260930240000 /
-- 20261120080000): segredo DEDICADO no Vault, lido por RPC SECURITY DEFINER
-- liberada só para service_role. A credencial nunca vai para anon/authenticated
-- nem para o bundle do front; o chamador manda `x-cron-secret`.
--
-- Sem cron aqui de propósito: quem chama é o sistema de origem (o Singu avisa
-- colaborador no vencimento de tarefa, o DP avisa férias), não um tick fixo.
-- Sem BEGIN/COMMIT: o gateway aplica a migration numa transação única.

-- 1. Segredo dedicado (idempotente, gerado DENTRO do Postgres).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'zapp_send_cron_secret') THEN
    PERFORM vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'zapp_send_cron_secret',
      'Credencial de maquina da edge zapp-send (mensagens automatizadas do ecossistema Promo Brindes). Gerada in-db. NUNCA logar.'
    );
  END IF;
END $$;

-- 2. RPC de leitura do segredo (SECURITY DEFINER, somente service_role).
CREATE OR REPLACE FUNCTION public.get_zapp_send_cron_secret()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT decrypted_secret
  FROM vault.decrypted_secrets
  WHERE name = 'zapp_send_cron_secret'
  LIMIT 1
$$;

REVOKE ALL ON FUNCTION public.get_zapp_send_cron_secret() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_zapp_send_cron_secret() TO service_role;

COMMENT ON FUNCTION public.get_zapp_send_cron_secret() IS
  'Segredo de maquina da edge zapp-send (x-cron-secret). So service_role le.';