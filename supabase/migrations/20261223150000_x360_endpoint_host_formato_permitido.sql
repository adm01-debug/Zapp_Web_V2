-- x360_endpoint_host_formato_permitido (E027)
-- Rollback SQL (executável): ver bloco no fim do arquivo.
--
-- A guarda de `ai_provider_endpoint_is_safe` (20261125120000) só tinha regras
-- negativas: https, sem `@`, sem literal de IP, sem porta, sem hostname interno.
-- Um host com percent-encoding (`https://%31%32%37.0.0.1`) ou com dígitos
-- full-width (`https://１２７.０.０.１`) passava no CHECK, e o parser WHATWG (o
-- mesmo que o `fetch` usa) converte esses hostnames em IP — o destino efetivo
-- deixava de ser o que o painel mostrou e podia cair em endereço interno.
--
-- Correção: LISTA POSITIVA no host (rótulos DNS em ASCII minúsculo, separados
-- por ponto) sobre o texto cru da autoridade, ANTES do parser. Punycode continua
-- válido porque `xn--...` é ASCII; qualquer `%`, dígito full-width, barra
-- invertida ou rótulo vazio na autoridade é recusado.
--
-- O espelho em TypeScript é `validateAiProviderEndpoint`, em
-- supabase/functions/_shared/ai-provider-egress.ts (provedor novo entra nos dois).

CREATE OR REPLACE FUNCTION public.ai_provider_endpoint_is_safe(endpoint text)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT
    endpoint IS NULL
    OR (
      endpoint ~ '^https://'
      AND position('@' in endpoint) = 0
      -- barra invertida nunca é parte de URL válida e é tratada como `/` por
      -- alguns parsers (`https:/\evil.com` viraria autoridade dupla).
      AND position(chr(92) in endpoint) = 0
      -- só ASCII imprimível: dígito full-width, espaço ideográfico e afins saem.
      AND endpoint ~ '^[\x21-\x7E]+$'
      AND endpoint !~ '^https://#'
      -- autoridade = tudo entre `//` e a primeira `/`, `?` ou `#`, ainda no texto
      -- cru (antes de qualquer normalização do parser). Trecho após `#` (fragmento)
      -- nao entra na autoridade, por isso o corte por `#`.
      AND (
        CASE
          WHEN split_part(split_part(split_part(substr(endpoint, 9), '/', 1), '?', 1), '#', 1) ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$'
            THEN true
          -- lista positiva do host ACEITA :443 explícito (o TS permite "" e "443").
          WHEN split_part(split_part(split_part(substr(endpoint, 9), '/', 1), '?', 1), '#', 1) ~ '^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z0-9]([a-z0-9-]*[a-z0-9])?:443$'
            THEN true
          ELSE false
        END
      )
      -- `127.1` (IPv4 abreviado) e qualquer autoridade começando por dígito + ponto
      -- continuam recusadas mesmo que passassem a lista positiva.
      AND split_part(split_part(split_part(substr(endpoint, 9), '/', 1), '?', 1), '#', 1) !~ '^[0-9]'
      AND endpoint !~ '^https://\['
      -- hostname interno/localhost: a lista positiva aceita `localhost` (tem um
      -- rótulo só? não: o regex exige ao menos um ponto), mas `localhost.com.br`
      -- passaria — daí o sufixo.
      AND endpoint !~* '^https://([^/]*\.)?(localhost|local|internal|lan|home|corp|intranet)([:/]|$)'
    );
$$;

COMMENT ON FUNCTION public.ai_provider_endpoint_is_safe(text) IS
  'IA-EGRESS-001/E027: endpoint de provedor com host em formato permitido (lista positiva ASCII sobre o texto cru). Espelha validateAiProviderEndpoint em supabase/functions/_shared/ai-provider-egress.ts.';

-- Rollback SQL:
--   CREATE OR REPLACE FUNCTION public.ai_provider_endpoint_is_safe(endpoint text)
--   RETURNS boolean LANGUAGE sql IMMUTABLE AS $$
--     SELECT endpoint IS NULL OR (
--       endpoint ~ '^https://'
--       AND position('@' in endpoint) = 0
--       AND endpoint !~ '^https://[0-9]'
--       AND endpoint !~ '^https://\[[0-9a-fA-F:]+\]'
--       AND endpoint !~ '^https://[^/]+:[0-9]+'
--       AND endpoint !~* '^https://([^/]*\.)?(localhost|local|internal|lan|home|corp|intranet)([:/]|$)'
--     );
--   $$;
