-- IA-060: mede a utilidade das sugestoes de resposta da IA (gerada -> aceita -> descartada).
--
-- Causa: ate 22/12/2026 o sistema nao respondia se a sugestao foi usada ou jogada
-- fora. Existia so `copilot_feedback` (edit_distance no envio e joinha do radar),
-- que enxerga apenas o que JA foi aceito e enviado; "gerada e descartada" nao
-- ficava registrado em lugar nenhum, e por isso nao dava para calcular a taxa de
-- aceitacao nem distinguir "a IA nao ajuda" de "a IA nem foi aberta".
--
-- Desenho:
--   * `public.ai_suggestion_outcomes`: um evento por decisao do atendente, SEM
--     nenhum texto de conversa ou de sugestao. So ids opacos (request_id = uuid do
--     clique, IA-048/IA-051), tipo do evento, motivo do descarte, indice/tipo da
--     sugestao escolhida, quantas sugestoes foram oferecidas e a latencia ate a
--     decisao. Nao contem dado pessoal.
--   * INSERT direto pelo front (`authenticated`), com `created_by = auth.uid()`.
--     NAO existe policy de SELECT: atendente nao le a telemetria dos outros.
--   * Leitura apenas para admin/supervisor pela RPC `ai_utility_health`, que
--     agrega esta tabela e tambem os contadores de `copilot_feedback`
--     (edit_level e joinha) sem expor `suggestion_text`/`sent_text`.
--   * Migration aditiva: nada existente e alterado.
--
-- rollback:
--   drop function if exists public.ai_utility_health(integer);
--   drop table if exists public.ai_suggestion_outcomes;
--   (o drop da tabela so se justifica se o dono aceitar perder os eventos de
--   utilidade ja coletados; ate la o rollback seguro e so remover a RPC)

create table if not exists public.ai_suggestion_outcomes (
  id uuid primary key default gen_random_uuid(),
  request_id text not null,
  capability text not null default 'resposta_rapida',
  event text not null,
  contact_id uuid,
  suggestion_count integer,
  suggestion_index integer,
  suggestion_type text,
  discard_reason text,
  latency_ms integer,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  constraint ai_suggestion_outcomes_request_id_check
    check (char_length(request_id) between 1 and 64),
  constraint ai_suggestion_outcomes_event_check
    check (event in ('generated', 'accepted', 'discarded')),
  constraint ai_suggestion_outcomes_discard_reason_check
    check (discard_reason is null or discard_reason in ('fechou', 'regerou', 'trocou_contato', 'desmontou', 'outro')),
  constraint ai_suggestion_outcomes_suggestion_count_check
    check (suggestion_count is null or suggestion_count between 0 and 50),
  constraint ai_suggestion_outcomes_suggestion_index_check
    check (suggestion_index is null or suggestion_index between 0 and 49),
  constraint ai_suggestion_outcomes_suggestion_type_check
    check (suggestion_type is null or suggestion_type in ('direct', 'empathetic', 'followup')),
  constraint ai_suggestion_outcomes_latency_check
    check (latency_ms is null or latency_ms between 0 and 86400000),
  constraint ai_suggestion_outcomes_event_shape_check
    check (
      (event = 'generated' and suggestion_count is not null and discard_reason is null and suggestion_index is null)
      or (event = 'accepted' and suggestion_index is not null and discard_reason is null)
      or (event = 'discarded' and discard_reason is not null and suggestion_index is null)
    )
);

create index if not exists ai_suggestion_outcomes_created_at_idx
  on public.ai_suggestion_outcomes using btree (created_at desc);

alter table public.ai_suggestion_outcomes enable row level security;

drop policy if exists ai_suggestion_outcomes_insert_own on public.ai_suggestion_outcomes;
create policy ai_suggestion_outcomes_insert_own
  on public.ai_suggestion_outcomes
  for insert
  to authenticated
  with check (created_by = (select auth.uid()));

revoke all on table public.ai_suggestion_outcomes from public, anon, authenticated;
grant insert on table public.ai_suggestion_outcomes to authenticated;
grant select, insert, update, delete, truncate, references, trigger on table public.ai_suggestion_outcomes to service_role;

create or replace function public.ai_utility_health(p_window_hours integer default 24)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $function$
declare
  v_since timestamptz;
  v_gen bigint;
  v_acc bigint;
  v_disc bigint;
  v_offered bigint;
  v_avg_ms numeric;
  v_discard jsonb;
  v_sent bigint;
  v_igual bigint;
  v_pouco bigint;
  v_muito bigint;
  v_pos bigint;
  v_neg bigint;
begin
  if auth.uid() is null then
    raise exception 'not_authenticated' using errcode = '42501';
  end if;

  if not public.is_admin_or_supervisor(auth.uid()) then
    raise exception 'staff_required' using errcode = '42501';
  end if;

  if p_window_hours is null or p_window_hours not in (24, 168, 720) then
    raise exception 'invalid_window_hours' using errcode = '22023';
  end if;

  v_since := statement_timestamp() - make_interval(hours => p_window_hours);

  -- Uma requisicao (request_id) e uma sugestao gerada. accepted/discarded contam
  -- requisicoes distintas: clique duplo ou evento repetido nao inflam o funil.
  select
    count(distinct o.request_id) filter (where o.event = 'generated'),
    count(distinct o.request_id) filter (where o.event = 'accepted'),
    count(distinct o.request_id) filter (where o.event = 'discarded'),
    coalesce(sum(o.suggestion_count) filter (where o.event = 'generated'), 0),
    avg(o.latency_ms) filter (where o.event = 'accepted' and o.latency_ms is not null)
  into v_gen, v_acc, v_disc, v_offered, v_avg_ms
  from public.ai_suggestion_outcomes o
  where o.created_at >= v_since;

  select coalesce(
           jsonb_agg(
             jsonb_build_object('reason', d.discard_reason, 'count', d.n)
             order by d.n desc, d.discard_reason
           ),
           '[]'::jsonb
         )
    into v_discard
  from (
    select coalesce(o.discard_reason, 'outro') as discard_reason, count(*)::bigint as n
    from public.ai_suggestion_outcomes o
    where o.created_at >= v_since
      and o.event = 'discarded'
    group by 1
  ) as d;

  -- Envio marcado como originado de IA (IA-080): edit_level diz quanto o texto
  -- enviado difere da sugestao; joinha fica no mesmo registro com outro tipo.
  select
    count(*) filter (where f.feedback_type = 'edit_distance'),
    count(*) filter (where f.feedback_type = 'edit_distance' and f.edit_level = 'igual'),
    count(*) filter (where f.feedback_type = 'edit_distance' and f.edit_level = 'pouco'),
    count(*) filter (where f.feedback_type = 'edit_distance' and f.edit_level = 'muito'),
    count(*) filter (where f.feedback_type = 'thumbs' and f.rating = 'positive'),
    count(*) filter (where f.feedback_type = 'thumbs' and f.rating = 'negative')
  into v_sent, v_igual, v_pouco, v_muito, v_pos, v_neg
  from public.copilot_feedback f
  where f.created_at >= v_since;

  return jsonb_build_object(
    'window_hours', p_window_hours,
    'since', v_since,
    'suggestions', jsonb_build_object(
      'generated', v_gen,
      'offered', v_offered,
      'accepted', v_acc,
      'discarded', v_disc,
      'pending', greatest(v_gen - v_acc - v_disc, 0),
      'acceptance_rate', case when v_gen > 0 then round(v_acc::numeric / v_gen::numeric, 4) else null end,
      'avg_accept_ms', case when v_avg_ms is null then null else round(v_avg_ms)::bigint end
    ),
    'discard_reasons', v_discard,
    'sent', jsonb_build_object(
      'total', v_sent,
      'unchanged', v_igual,
      'lightly_edited', v_pouco,
      'heavily_edited', v_muito,
      'unchanged_rate', case when v_sent > 0 then round(v_igual::numeric / v_sent::numeric, 4) else null end
    ),
    'thumbs', jsonb_build_object('positive', v_pos, 'negative', v_neg)
  );
end;
$function$;

revoke all on function public.ai_utility_health(integer) from public, anon;
grant execute on function public.ai_utility_health(integer) to authenticated;

comment on function public.ai_utility_health(integer) is
  'Utilidade das sugestoes de IA (IA-060): funil gerada -> aceita -> descartada por request_id '
  'em public.ai_suggestion_outcomes na janela de p_window_hours (24/168/720, default 24), mais '
  'contadores de envio (edit_level) e joinha de public.copilot_feedback. Devolve '
  '{window_hours, since, suggestions:{generated, offered, accepted, discarded, pending, '
  'acceptance_rate, avg_accept_ms}, discard_reasons:[{reason, count}], sent:{total, unchanged, '
  'lightly_edited, heavily_edited, unchanged_rate}, thumbs:{positive, negative}}. NUNCA devolve '
  'texto de conversa/sugestao. SECURITY DEFINER, search_path fixo, staff-only '
  '(is_admin_or_supervisor); EXECUTE fechado a PUBLIC/anon.';