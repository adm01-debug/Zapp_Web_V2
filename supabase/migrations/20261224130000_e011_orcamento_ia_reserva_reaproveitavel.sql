-- E011 (P0) · Orçamento de IA: reserva reaproveitada só vale se estiver viva e for do mesmo dono
--
-- Problema: `ai_budget_reserve` devolvia `allowed = true` para QUALQUER chave de
-- idempotência já existente, sem olhar `status`, `expires_at` nem `user_id`. Como a
-- chave é derivada do conteúdo do pedido (`deriveAiIdempotencyKey`), repetir o mesmo
-- pedido depois de settled/released/expired devolvia uma reserva morta e a chamada
-- paga ao provedor acontecia SEM capacidade reservada (o limite por usuário furava).
--
-- Regra nova (mesma assinatura, mesmos grants — só `service_role`):
--   * chave existente e VIVA (`reserved`, `expires_at > now()`) do MESMO dono:
--     reaproveita a linha (retry não dobra consumo) e reafirma `expires_at` para
--     `now() + ttl` — o retry precisa da reserva viva durante a nova tentativa;
--   * chave existente mas MORTA (`settled`, `released`, `expired` ou vencida):
--     conta como NOVA reserva: soma as vivas do dono e, cabendo, REATIVA a linha
--     (sem perder `actual_tokens` da tentativa anterior); não cabendo, nega. O
--     `actual_tokens` antigo só é zerado quando o settle da nova tentativa chega;
--   * chave existente de OUTRO dono: nega (`allowed = false`, `id` NULL).
--
-- Rollback (define de novo a versão anterior, a de
-- 20261002361230_ia043_ia044_rate_limit_e_orcamento.sql):
--
--   create or replace function public.ai_budget_reserve(
--     p_idempotency_key text, p_user_id uuid, p_function_name text,
--     p_estimated_tokens integer, p_limit_tokens integer, p_ttl_ms integer
--   ) returns table (id uuid, allowed boolean, used_tokens integer, limit_tokens integer)
--   language plpgsql security definer set search_path = public as $$
--   declare v_id uuid; v_used integer;
--   begin
--     if p_idempotency_key is null or btrim(p_idempotency_key) = '' then return; end if;
--     perform pg_advisory_xact_lock(hashtext(coalesce(p_user_id::text, 'anon')));
--     select r.id into v_id from public.ai_budget_reservations as r
--      where r.idempotency_key = p_idempotency_key;
--     if v_id is not null then
--       select coalesce(sum(r.reserved_tokens), 0) into v_used
--         from public.ai_budget_reservations as r
--        where r.user_id is not distinct from p_user_id
--          and r.status = 'reserved' and r.expires_at > now();
--       return query select v_id, true, v_used, p_limit_tokens;
--       return;
--     end if;
--     select coalesce(sum(r.reserved_tokens), 0) into v_used
--       from public.ai_budget_reservations as r
--      where r.user_id is not distinct from p_user_id
--        and r.status = 'reserved' and r.expires_at > now();
--     if v_used + p_estimated_tokens <= p_limit_tokens then
--       insert into public.ai_budget_reservations as r
--         (idempotency_key, user_id, function_name, reserved_tokens, status, expires_at)
--       values (p_idempotency_key, p_user_id, p_function_name, p_estimated_tokens, 'reserved',
--               now() + make_interval(secs => p_ttl_ms::double precision / 1000.0))
--       returning r.id into v_id;
--       return query select v_id, true, v_used + p_estimated_tokens, p_limit_tokens;
--     else
--       return query select null::uuid, false, v_used, p_limit_tokens;
--     end if;
--   end; $$;
--   revoke all on function public.ai_budget_reserve(text, uuid, text, integer, integer, integer) from public, anon, authenticated;
--   grant execute on function public.ai_budget_reserve(text, uuid, text, integer, integer, integer) to service_role;

create or replace function public.ai_budget_reserve(
  p_idempotency_key text,
  p_user_id uuid,
  p_function_name text,
  p_estimated_tokens integer,
  p_limit_tokens integer,
  p_ttl_ms integer
)
returns table (id uuid, allowed boolean, used_tokens integer, limit_tokens integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_status text;
  v_expires_at timestamptz;
  v_owner uuid;
  v_viva boolean;
  v_used integer;
begin
  if p_idempotency_key is null or btrim(p_idempotency_key) = '' then
    raise exception 'ai_budget_reserve: p_idempotency_key obrigatorio' using errcode = '22023';
  end if;
  if p_function_name is null or btrim(p_function_name) = '' then
    raise exception 'ai_budget_reserve: p_function_name obrigatorio' using errcode = '22023';
  end if;
  if p_estimated_tokens is null or p_estimated_tokens < 0 then
    raise exception 'ai_budget_reserve: p_estimated_tokens invalido' using errcode = '22023';
  end if;
  if p_limit_tokens is null or p_limit_tokens < 0 then
    raise exception 'ai_budget_reserve: p_limit_tokens invalido' using errcode = '22023';
  end if;
  if p_ttl_ms is null or p_ttl_ms <= 0 then
    raise exception 'ai_budget_reserve: p_ttl_ms invalido' using errcode = '22023';
  end if;

  -- Serializa TODAS as reservas do mesmo dono dentro desta transacao (duas chamadas
  -- paralelas do mesmo usuario nao podem somar o MESMO estado e ambas passar).
  perform pg_advisory_xact_lock(hashtext(coalesce(p_user_id::text, 'anon')));

  select r.id, r.status, r.expires_at, r.user_id
    into v_id, v_status, v_expires_at, v_owner
    from public.ai_budget_reservations as r
   where r.idempotency_key = p_idempotency_key;

  if v_id is not null then
    -- Reaproveitamento so vale para a MESMA pessoa: a chave derivada nao e segredo,
    -- entao a linha de outro dono nao pode virar passe livre de consumo.
    if v_owner is distinct from p_user_id then
      select coalesce(sum(r.reserved_tokens), 0) into v_used
        from public.ai_budget_reservations as r
       where r.user_id is not distinct from p_user_id
         and r.status = 'reserved'
         and r.expires_at > now();
      return query select null::uuid, false, v_used, p_limit_tokens;
      return;
    end if;

    v_viva := v_status = 'reserved' and v_expires_at > now();

    if v_viva then
      -- Retry da MESMA solicitacao: devolve a mesma reserva e reafirma a validade
      -- (a tentativa nova leva o mesmo tempo da primeira).
      update public.ai_budget_reservations as r
         set expires_at = now() + make_interval(secs => p_ttl_ms::double precision / 1000.0),
             function_name = p_function_name,
             updated_at = now()
       where r.id = v_id;

      -- `used_tokens` e a soma viva DEPOIS do reaproveitamento (inclui esta reserva,
      -- que nunca entra duas vezes: a linha e a mesma).
      select coalesce(sum(r.reserved_tokens), 0) into v_used
        from public.ai_budget_reservations as r
       where r.user_id is not distinct from p_user_id
         and r.status = 'reserved'
         and r.expires_at > now();
      return query select v_id, true, v_used, p_limit_tokens;
      return;
    end if;
  end if;

  -- Soma viva do dono (sob o lock). Reserva MORTA da mesma chave nao entra nesta soma.
  select coalesce(sum(r.reserved_tokens), 0) into v_used
    from public.ai_budget_reservations as r
   where r.user_id is not distinct from p_user_id
     and r.status = 'reserved'
     and r.expires_at > now();

  if v_used + p_estimated_tokens > p_limit_tokens then
    return query select null::uuid, false, v_used, p_limit_tokens;
    return;
  end if;

  if v_id is not null then
    -- Reativa a linha morta como NOVA reserva. `actual_tokens` da tentativa anterior
    -- fica ate o proximo settle (o registro de uso nao e perdido).
    update public.ai_budget_reservations as r
       set status = 'reserved',
           reserved_tokens = p_estimated_tokens,
           function_name = p_function_name,
           expires_at = now() + make_interval(secs => p_ttl_ms::double precision / 1000.0),
           updated_at = now()
     where r.id = v_id;
    return query select v_id, true, v_used + p_estimated_tokens, p_limit_tokens;
    return;
  end if;

  insert into public.ai_budget_reservations as r
    (idempotency_key, user_id, function_name, reserved_tokens, status, expires_at)
  values
    (p_idempotency_key, p_user_id, p_function_name, p_estimated_tokens, 'reserved',
     now() + make_interval(secs => p_ttl_ms::double precision / 1000.0))
  returning r.id into v_id;

  return query select v_id, true, v_used + p_estimated_tokens, p_limit_tokens;
end;
$$;

revoke all on function public.ai_budget_reserve(text, uuid, text, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.ai_budget_reserve(text, uuid, text, integer, integer, integer) to service_role;

comment on function public.ai_budget_reserve(text, uuid, text, integer, integer, integer) is
  'IA-044/E011: reserva atomica por dono (advisory lock) e idempotente por p_idempotency_key. Reaproveita so reserva VIVA do MESMO dono; chave morta (settled/released/expired/vencida) conta como nova reserva e reativa a linha; chave de outro dono nega.';