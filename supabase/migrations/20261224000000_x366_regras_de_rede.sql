-- 20261224000000_x366_regras_de_rede
-- E033 do plano de pendências: regras de rede (faixa de IP, escrita só admin e
-- bloqueio progressivo).
--
-- Causa dos três defeitos, comprovada nas definições vigentes:
--   1. resolve_network_policy (20261126010508, linhas 282-290) compara IP por
--      TEXTO: `where ip_address = p_ip`. Uma faixa `10.0.0.0/8` na whitelist
--      nunca casa com `10.1.2.3`, e `2001:DB8::1` não casa com
--      `2001:db8:0000::1` (mesmo endereço escrito de outro jeito).
--   2. ip_whitelist e geo_blocking_settings deixavam o SUPERVISOR escrever
--      (20260317222728:19-23 e 20260317222352:95-98) enquanto blocked_ips,
--      allowed_countries e blocked_countries já eram só admin (gate16,
--      20260830150000). Quem só consulta conseguia abrir a própria porta.
--   3. record_failed_login (20261003272707:1182-1215) zera o contador quando o
--      bloqueio vence: quem já atacou volta a ter 5 tentativas em vez de
--      continuar escalando, e a escalada `2^(n-5)` sem teto passa de 16h.
--
-- Nada aqui apaga linha: o CHECK valida o que já existe antes de entrar.
-- Rollback: drop dos CHECKs, recriação das policies anteriores e a função
-- anterior de resolve_network_policy (5 args) / record_failed_login sem trava.

-- ---------------------------------------------------------------------------
-- 1) Validação de endereço/faixa
-- ---------------------------------------------------------------------------
-- A função validadora é chamada dentro do CHECK. Se `authenticated` não tiver
-- EXECUTE nela, TODO insert/update da tabela quebra no painel — o grant vem
-- antes do CHECK de propósito.
create or replace function public.is_valid_inet_cidr(p_value text)
returns boolean
language plpgsql
immutable
set search_path = pg_catalog
as $$
declare
  v_host inet;
begin
  -- Tamanho e espaço: valor vazio, gigante ou com espaço nas pontas é erro de
  -- digitação, não endereço.
  if p_value is null then
    return false;
  end if;
  if pg_catalog.length(p_value) < 1 or pg_catalog.length(p_value) > 64 then
    return false;
  end if;
  if pg_catalog.length(p_value) <> pg_catalog.length(pg_catalog.btrim(p_value)) then
    return false;
  end if;
  -- `/` no máximo um, e só no fim.
  if pg_catalog.split_part(p_value, '/', 3) <> '' then
    return false;
  end if;

  -- `host::inet` recusa octeto > 255 e grupo IPv6 inválido.
  v_host := pg_catalog.split_part(p_value, '/', 1)::inet;
  if pg_catalog.strpos(p_value, '/') = 0 then
    return true;
  end if;

  -- Forma canônica: o texto do endereço com o prefixo (que o `::inet` já
  -- reduziu aos bits de rede) é igual ao texto da rede. `10.0.0.1/8` vira
  -- `10.0.0.1/8 <> 10.0.0.0/8` e cai. Prefixo incoerente (/33 em IPv4, /200
  -- em IPv6) nem chega aqui: o cast lança erro. Por isso este trecho fica
  -- ANTES do bloco protegido.
  return (p_value)::inet::text = pg_catalog.network((p_value)::inet)::text;
exception when others then
  return false;
end
$$;

comment on function public.is_valid_inet_cidr(text) is
  'E033: aceita IPv4/IPv6 puro ou em CIDR com prefixo coerente e valor canônico (10.0.0.0/8 sim, 10.0.0.1/8 não). Espaco nas pontas recusado para nao esconder erro de digitacao.';

revoke all on function public.is_valid_inet_cidr(text) from public, anon;
grant execute on function public.is_valid_inet_cidr(text) to authenticated, service_role;

-- Linhas existentes que não passariam no CHECK: o CHECK entrar sozinho faria a
-- migration falhar sem dizer o quê. Aqui falha com o valor na mensagem.
do $pre$
declare
  v_invalidas text;
begin
  select pg_catalog.string_agg(t.label || '=' || t.valor, ', ')
    into v_invalidas
    from (
      select 'ip_whitelist' as label, ip_address as valor
        from public.ip_whitelist
       where not public.is_valid_inet_cidr(ip_address)
      union all
      select 'blocked_ips', ip_address
        from public.blocked_ips
       where not public.is_valid_inet_cidr(ip_address)
      limit 20
    ) t;

  if v_invalidas is not null then
    raise exception 'E033: linhas existentes fora do formato (corrija antes): %', v_invalidas
      using errcode = '23514';
  end if;
end
$pre$;

alter table public.ip_whitelist
  drop constraint if exists ip_whitelist_ip_address_formato;
alter table public.ip_whitelist
  add constraint ip_whitelist_ip_address_formato
  check (public.is_valid_inet_cidr(ip_address));

alter table public.blocked_ips
  drop constraint if exists blocked_ips_ip_address_formato;
alter table public.blocked_ips
  add constraint blocked_ips_ip_address_formato
  check (public.is_valid_inet_cidr(ip_address));

-- ---------------------------------------------------------------------------
-- 2) Comparecimento por faixa e família (inet <<= em vez de texto)
-- ---------------------------------------------------------------------------
create or replace function public.resolve_network_policy(
  p_ip text,
  p_country_code text,
  p_city text DEFAULT NULL,
  p_endpoint text DEFAULT NULL,
  p_default_max_requests integer DEFAULT NULL,
  p_default_window_seconds integer DEFAULT NULL
)
returns table (
  allowed boolean,
  reason text,
  rate_limit_max_requests integer,
  rate_limit_window_seconds integer
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_geo_mode text;
  v_city_enabled boolean;
  v_country text;
  v_city_key text;
  v_ip inet;
  v_ip_whitelisted boolean;
  v_ip_blocked boolean;
  v_max integer;
  v_window integer;
  v_geo_setting_id uuid;
begin
  if p_ip is null or btrim(p_ip) = '' then
    raise exception 'resolve_network_policy: p_ip obrigatorio' using errcode = '22023';
  end if;
  if p_endpoint is null or btrim(p_endpoint) = '' then
    raise exception 'resolve_network_policy: p_endpoint obrigatorio' using errcode = '22023';
  end if;
  if p_default_max_requests is null or p_default_max_requests < 1 then
    raise exception 'resolve_network_policy: p_default_max_requests invalido' using errcode = '22023';
  end if;
  if p_default_window_seconds is null or p_default_window_seconds < 1 then
    raise exception 'resolve_network_policy: p_default_window_seconds invalido' using errcode = '22023';
  end if;

  -- Endereço recebido (pode trazer porta de proxy: 1.2.3.4:5678 -> 1.2.3.4).
  begin
    v_ip := btrim(split_part(btrim(p_ip), '%', 1))::inet;
  exception when others then
    -- Segundo formato aceito: IPv4 com porta de proxy (1.2.3.4:5678).
    begin
      if btrim(p_ip) ~ '^[0-9]{1,3}(\.[0-9]{1,3}){3}:[0-9]{1,5}$' then
        v_ip := split_part(btrim(p_ip), ':', 1)::inet;
      else
        raise exception 'E033: p_ip invalido';
      end if;
    exception when others then
      raise exception 'resolve_network_policy: p_ip nao e endereco valido (%)', left(p_ip, 64)
        using errcode = '22023';
    end;
  end;

  v_country := nullif(upper(btrim(coalesce(p_country_code, ''))), '');
  v_city_key := public.normalize_city_name(p_city);

  -- --- Resolução de rate limit (configurável) ----------------------------
  select rc.max_requests, rc.window_seconds
    into v_max, v_window
    from public.rate_limit_configs rc
   where rc.is_active
     and (
       rc.endpoint_pattern = p_endpoint
       or p_endpoint like
         replace(replace(replace(replace(rc.endpoint_pattern, '\', '\\'), '%', '\%'), '_', '\_'), '*', '%')
         escape '\'
     )
   order by
     (rc.endpoint_pattern = p_endpoint) desc,
     length(rc.endpoint_pattern) desc,
     rc.updated_at desc nulls last,
     rc.id asc
   limit 1;

  if v_max is null then
    v_max := p_default_max_requests;
    v_window := p_default_window_seconds;
  end if;

  -- --- 1) Política de IP -------------------------------------------------
  -- `v_ip <<= valor_da_linha` casa valor exato, faixa (10.0.0.0/8) e as duas famílias; a
  -- comparação é numérica, então 2001:DB8::1 e 2001:db8:0::1 são o mesmo IP.
  -- Linha ilegível não derruba a decisão: é ignorada e registrada em log.
  begin
    select exists (
      select 1 from public.ip_whitelist w
       where v_ip <<= w.ip_address::inet
    ) into v_ip_whitelisted;
  exception when others then
    raise warning 'resolve_network_policy: ip_whitelist com valor ilegivel, ignorado';
    v_ip_whitelisted := false;
  end;

  if not v_ip_whitelisted then
    begin
      select exists (
        select 1 from public.blocked_ips b
         where v_ip <<= b.ip_address::inet
           and (b.expires_at is null or b.expires_at > now())
      ) into v_ip_blocked;
    exception when others then
      raise warning 'resolve_network_policy: blocked_ips com valor ilegivel, ignorado';
      v_ip_blocked := false;
    end;

    if v_ip_blocked then
      return query select false, 'ip_blocked'::text, v_max, v_window;
      return;
    end if;
  end if;

  -- --- 2) Política de país (sempre aplicada, mesmo com IP whitelisted) ---
  select s.id, s.mode, s.city_whitelist_enabled into v_geo_setting_id, v_geo_mode, v_city_enabled
    from public.geo_blocking_settings s
   order by s.updated_at desc nulls last, s.created_at desc nulls last, s.id asc
   limit 1;

  if v_geo_mode is null or v_geo_mode = 'disabled' then
    null;
  elsif v_geo_mode = 'whitelist' then
    if v_country is null or not exists (
      select 1 from public.allowed_countries where country_code = v_country
    ) then
      return query select false, 'country_blocked'::text, v_max, v_window;
      return;
    end if;
  elsif v_geo_mode = 'blacklist' then
    if v_country is null or exists (
      select 1 from public.blocked_countries where country_code = v_country
    ) then
      return query select false, 'country_blocked'::text, v_max, v_window;
      return;
    end if;
  else
    return query select false, 'country_blocked'::text, v_max, v_window;
    return;
  end if;

  -- --- 3) Política de cidade (sempre aplicada, mesmo com IP whitelisted) --
  -- Só atua com o toggle ligado. Ligado: cidade ausente, fora da lista, inativa ou
  -- lista vazia => nega (falha fechada).
  if coalesce(v_city_enabled, false) then
    if v_city_key is null or not exists (
      select 1 from public.city_whitelist w
       where w.city_key = v_city_key and w.is_active
    ) then
      return query select false, 'city_blocked'::text, v_max, v_window;
      return;
    end if;
  end if;

  return query select true, null::text, v_max, v_window;
end;
$$;

revoke all on function public.resolve_network_policy(text, text, text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.resolve_network_policy(text, text, text, text, integer, integer) to service_role;

comment on function public.resolve_network_policy(text, text, text, text, integer, integer) is
  'R2-AUTH-022 (27.1) + cidade + faixa: fronteira canônica de decisão de política de rede. Decide IP (whitelist/blocked_ips por inet <<=, com CIDR e IPv6; whitelist isenta só bloqueio), país (geo_blocking_settings, falha fechada), cidade (city_whitelist_enabled + city_whitelist, falha fechada, nasce desligado) e rate limit efetivo. Chamada por Edge Functions com service_role.';

-- ---------------------------------------------------------------------------
-- 3) Escrita em regras de rede só para admin
-- ---------------------------------------------------------------------------
-- Reaproveita o critério do gate16: WRITES → is_admin(); SELECT mantém
-- is_admin_or_supervisor(). O supervisor continua lendo as telas.
drop policy if exists "Admins can manage IP whitelist" on public.ip_whitelist;
create policy "Admins can manage IP whitelist" on public.ip_whitelist
  for all to authenticated
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

drop policy if exists "Admins can manage geo settings" on public.geo_blocking_settings;
create policy "Admins can manage geo settings" on public.geo_blocking_settings
  for all to authenticated
  using (public.is_admin(auth.uid()))
  with check (public.is_admin(auth.uid()));

-- Leitura preservada para supervisor (policy de SELECT que já existe pode ter
-- sido a única a sobrescrever; recriar garante o caminho independente).
drop policy if exists "Security can view IP whitelist" on public.ip_whitelist;
create policy "Security can view IP whitelist" on public.ip_whitelist
  for select to authenticated
  using (public.is_admin_or_supervisor(auth.uid()));

-- ---------------------------------------------------------------------------
-- 4) Bloqueio progressivo que sobrevive ao vencimento
-- ---------------------------------------------------------------------------
-- Escalada 2^(n-5) minutos, teto de 15 minutos por bloqueio; a contagem só
-- volta a zero depois de 60 minutos SEM falha (`last_attempt_at`). Antes, o
-- primeiro erro posterior ao vencimento zerava tudo e o atacante recuperava
-- as 5 tentativas de graça.
create or replace function public.record_failed_login(p_email text, p_ip_address text DEFAULT NULL::text, p_user_agent text DEFAULT NULL::text)
returns table(is_locked boolean, locked_until timestamp with time zone, attempts integer)
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_new_count     INTEGER;
  v_locked_until  TIMESTAMP WITH TIME ZONE;
  v_last_attempt  TIMESTAMP WITH TIME ZONE;
  v_janela        INTERVAL  := INTERVAL '60 minutes';
  v_max_attempts  INTEGER   := 5;
  v_teto_minutos  INTEGER   := 15;
begin
  SELECT la.attempt_count, la.locked_until, la.last_attempt_at
  INTO v_new_count, v_locked_until, v_last_attempt
  FROM public.login_attempts la
  WHERE la.email = LOWER(BTRIM(p_email))
  FOR UPDATE;

  IF v_new_count IS NULL THEN
    -- Primeira falha conhecida deste e-mail.
    INSERT INTO public.login_attempts (email, ip_address, user_agent, attempt_count,
                                       last_attempt_at, updated_at)
    VALUES (LOWER(BTRIM(p_email)), p_ip_address, p_user_agent, 1, now(), now());
    v_new_count := 1;
  ELSE
    -- Fora da janela: recomeca em 1. Dentro dela: acumula (bloqueio vencido
    -- NAO zera). Bloqueio vigente fica intacto aqui; quem estica e o
    -- escalonamento abaixo, sempre para frente.
    IF v_last_attempt < now() - v_janela THEN
      v_new_count := 1;
    ELSE
      v_new_count := LEAST(v_new_count + 1, 10000);
    END IF;

    UPDATE public.login_attempts
    SET attempt_count   = v_new_count,
        last_attempt_at = now(),
        locked_until    = v_locked_until,
        ip_address      = COALESCE(p_ip_address, ip_address),
        user_agent      = COALESCE(p_user_agent, user_agent),
        updated_at      = now()
    WHERE email = LOWER(BTRIM(p_email));
  END IF;

  -- Escalona ao estourar o teto. Cada falha nova dentro da serie empurra o
  -- bloqueio para max(atual, now + 2^(n-5) min), entao a trava nunca encurta e
  -- nunca fica curta depois de uma tentativa a mais.
  IF v_new_count >= v_max_attempts
     AND (v_locked_until IS NULL
          OR v_locked_until <= now()
          OR v_locked_until < now() + (LEAST(
               POWER(2, LEAST(v_new_count - v_max_attempts, 10))::INTEGER,
               v_teto_minutos
             ) * INTERVAL '1 minute')) THEN
    v_locked_until := now() + (
      LEAST(
        POWER(2, LEAST(v_new_count - v_max_attempts, 10))::INTEGER,
        v_teto_minutos
      ) * INTERVAL '1 minute'
    );
    UPDATE public.login_attempts
    SET locked_until = v_locked_until,
        updated_at   = now()
    WHERE email = LOWER(BTRIM(p_email));
  END IF;

  RETURN QUERY SELECT
    (v_locked_until IS NOT NULL AND v_locked_until > now()),
    v_locked_until,
    v_new_count;
END;
$function$;

revoke all on function public.record_failed_login(text, text, text) from public, anon;
grant execute on function public.record_failed_login(text, text, text) to authenticated, service_role;

comment on function public.record_failed_login(text, text, text) is
  'ADR-006 + E033: trava progressiva. Escalada 2^(n-5) minutos limitada a 15 min por bloqueio; a contagem so volta a zero apos 60 min sem falha, entao quem ja atacou nao recupera as 5 tentativas de graca quando o bloqueio vence.';

-- ---------------------------------------------------------------------------
-- 5) Pós-condições (falham a migration se o estado não for o esperado)
-- ---------------------------------------------------------------------------
do $pos$
declare
  v_falta text;
begin
  select pg_catalog.string_agg(f.nome, ', ') into v_falta
    from (values
      ('is_valid_inet_cidr', has_function_privilege('authenticated', 'public.is_valid_inet_cidr(text)', 'execute')),
      ('resolve_network_policy', has_function_privilege('service_role', 'public.resolve_network_policy(text,text,text,text,integer,integer)', 'execute')),
      ('resolve_network_policy_sem_authenticated', not has_function_privilege('authenticated', 'public.resolve_network_policy(text,text,text,text,integer,integer)', 'execute')),
      ('record_failed_login', has_function_privilege('service_role', 'public.record_failed_login(text,text,text)', 'execute')),
      ('record_failed_login_sem_anon', not has_function_privilege('anon', 'public.record_failed_login(text,text,text)', 'execute')),
      ('check_ip_whitelist', exists (select 1 from pg_constraint where conname = 'ip_whitelist_ip_address_formato' and conrelid = 'public.ip_whitelist'::regclass)),
      ('check_blocked_ips', exists (select 1 from pg_constraint where conname = 'blocked_ips_ip_address_formato' and conrelid = 'public.blocked_ips'::regclass)),
      ('policy_whitelist_admin', exists (select 1 from pg_policies where tablename = 'ip_whitelist' and cmd = 'ALL' and qual like '%is_admin(%' and qual not like '%is_admin_or_supervisor%')),
      ('policy_whitelist_leitura', exists (select 1 from pg_policies where tablename = 'ip_whitelist' and cmd = 'SELECT' and qual like '%is_admin_or_supervisor%')),
      ('policy_geo_admin', exists (select 1 from pg_policies where tablename = 'geo_blocking_settings' and cmd = 'ALL' and qual like '%is_admin(%' and qual not like '%is_admin_or_supervisor%'))
    ) as f(nome, ok)
   where not f.ok;

  if v_falta is not null then
    raise exception 'E033: pos-condicao falhou: %', v_falta using errcode = '55000';
  end if;
end
$pos$;