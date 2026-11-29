import subprocess

base = 'supabase/migrations/20261009203548_talkx_campaigns_send_weekdays_dnd.sql'
src = open(base, encoding='utf-8').read().split('\n')


def find(pred, start=0):
    for i in range(start, len(src)):
        if pred(src[i].strip()):
            return i
    raise SystemExit('nao achei')


i_save = find(lambda s: s.startswith('CREATE OR REPLACE FUNCTION public.save_talkx_campaign_draft('))
i_upd = find(lambda s: s.startswith('CREATE OR REPLACE FUNCTION public.update_talkx_campaign_limits('))
i_win = find(lambda s: s.startswith('CREATE OR REPLACE FUNCTION public.talkx_campaign_window_open('))
end_save = find(lambda s: s == '$function$;', i_save)
end_upd = find(lambda s: s == '$function$;', i_upd)
end_win = find(lambda s: s == '$function$;', i_win)


def join(a, b):
    return '\n'.join(src[a - 1:b])


SAVE = join(i_save + 1, i_upd)
UPD = join(i_upd + 1, i_win)
save_fn = src[i_save:end_save + 1]
upd_fn = src[i_upd:end_upd + 1]
win_fn = src[i_win:end_win + 1]

old_save = "  v_send_weekdays := (p_payload -> 'send_weekdays')::smallint[];"
old_upd = "    v_send_weekdays := (p_limits -> 'send_weekdays')::smallint[];"
assert old_save in SAVE, 'linha do save nao achada'
assert old_upd in UPD, 'linha do update nao achada'


def fix(payload_expr, msg, p):
    return f"""{p}IF {payload_expr} IS NOT NULL AND jsonb_typeof({payload_expr}) <> 'null' THEN
{p}  IF jsonb_typeof({payload_expr}) <> 'array' THEN
{p}    RAISE EXCEPTION '{msg}' USING ERRCODE = '22023';
{p}  END IF;
{p}  IF EXISTS (
{p}    SELECT 1
{p}      FROM jsonb_array_elements({payload_expr}) AS item
{p}     WHERE jsonb_typeof(item) <> 'number'
{p}        OR (item)::text ~ '[.eE]'
{p}  ) THEN
{p}    RAISE EXCEPTION '{msg}' USING ERRCODE = '22023';
{p}  END IF;
{p}  v_send_weekdays := ARRAY(
{p}    SELECT element.value::text::smallint
{p}      FROM jsonb_array_elements({payload_expr}) WITH ORDINALITY AS element(value, ord)
{p}     ORDER BY element.ord
{p}  );
{p}ELSE
{p}  v_send_weekdays := NULL;
{p}END IF;"""


SAVE_F = SAVE.replace(old_save, fix("(p_payload -> 'send_weekdays')", 'invalid_talkx_campaign_draft', '  '))
UPD_F = UPD.replace(old_upd, fix("(p_limits -> 'send_weekdays')", 'invalid_talkx_limits_values', '    '))

WIN_F = """CREATE OR REPLACE FUNCTION public.talkx_campaign_window_open(
  p_campaign_id uuid,
  p_at timestamptz
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_campaign public.talkx_campaigns%ROWTYPE;
  v_dnd_hours jsonb;
  v_timezone text;
  v_local_at timestamp;
  v_local_date date;
  v_weekday integer;
  v_start_minutes integer;
  v_end_minutes integer;
  v_minutes_of_day integer;
BEGIN
  SELECT * INTO v_campaign
    FROM public.talkx_campaigns
   WHERE id = p_campaign_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'talkx_campaign_not_found' USING ERRCODE = 'P0002';
  END IF;

  -- Fuso da campanha: weekday, feriados e DND sao avaliados no horario local do
  -- schedule_timezone, nunca no fuso da sessao (Supabase = UTC). Mesmo fallback de
  -- save_talkx_campaign_draft.
  v_timezone := COALESCE(NULLIF(btrim(COALESCE(v_campaign.schedule_timezone, '')), ''), 'America/Sao_Paulo');
  v_local_at := p_at AT TIME ZONE v_timezone;
  v_local_date := v_local_at::date;

  -- send_weekdays: null = todos os dias; array = dias permitidos (0=domingo .. 6=sabado)
  IF v_campaign.send_weekdays IS NOT NULL THEN
    v_weekday := EXTRACT(DOW FROM v_local_at)::integer;
    IF NOT (v_weekday = ANY(v_campaign.send_weekdays)) THEN
      RETURN false;
    END IF;
  END IF;

  -- DND: se respect_dnd=true, verifica se o horario local esta na janela de nao perturbe
  IF v_campaign.respect_dnd THEN
    SELECT value INTO v_dnd_hours
      FROM public.talkx_settings
     WHERE key = 'dnd_hours';

    IF v_dnd_hours IS NOT NULL AND jsonb_typeof(v_dnd_hours) = 'object' THEN
      v_minutes_of_day := EXTRACT(HOUR FROM v_local_at)::integer * 60
                          + EXTRACT(MINUTE FROM v_local_at)::integer;
      v_start_minutes := (split_part(v_dnd_hours ->> 'start', ':', 1))::integer * 60
                         + (split_part(v_dnd_hours ->> 'start', ':', 2))::integer;
      v_end_minutes := (split_part(v_dnd_hours ->> 'end', ':', 1))::integer * 60
                       + (split_part(v_dnd_hours ->> 'end', ':', 2))::integer;

      -- domingo: se sundays=false, DND nao aplica (janela aberta)
      IF EXTRACT(DOW FROM v_local_at) = 0 AND (v_dnd_hours ->> 'sundays')::boolean = false THEN
        RETURN true;
      END IF;

      -- feriados: comparados por data local, sem cast jsonb -> date[]
      IF jsonb_array_length(v_dnd_hours -> 'holidays') > 0 THEN
        IF v_local_date::text = ANY(ARRAY(SELECT jsonb_array_elements_text(v_dnd_hours -> 'holidays'))) THEN
          RETURN true;
        END IF;
      END IF;

      -- Janela DND: se start < end, verifica se esta dentro; se start > end (cruza
      -- meia-noite), verifica se esta fora do intervalo permitido
      IF v_start_minutes < v_end_minutes THEN
        IF v_minutes_of_day >= v_start_minutes AND v_minutes_of_day < v_end_minutes THEN
          RETURN false;
        END IF;
      ELSIF v_start_minutes > v_end_minutes THEN
        IF v_minutes_of_day >= v_start_minutes OR v_minutes_of_day < v_end_minutes THEN
          RETURN false;
        END IF;
      END IF;
    END IF;
  END IF;

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.talkx_campaign_window_open(uuid, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.talkx_campaign_window_open(uuid, timestamptz)
  TO service_role;"""

SETTING = """INSERT INTO public.talkx_settings (key, value, description)
VALUES (
  'dnd_hours',
  '{"start":"22:00","end":"08:00","sundays":true,"holidays":[]}'::jsonb,
  'Janela "não perturbe": envios só fora deste horário quando respect_dnd=true'
)
ON CONFLICT (key) DO NOTHING;"""


def flat(lines):
    out = []
    for ln in lines:
        s = ln.strip()
        if not s or s.startswith('--'):
            continue
        out.append(s)
    return ' '.join(out)


TS = '20261010143817'  # nome fixo: o arquivo desta migration ja existe com este timestamp
target = 'supabase/migrations/%s_talkx_n102_window_send_fixes.sql' % TS

RB = ' '.join([
    flat(save_fn),
    flat(upd_fn),
    flat(win_fn),
    "delete from public.talkx_settings where key = 'dnd_hours' and value = "
    "'{\"start\":\"22:00\",\"end\":\"08:00\",\"sundays\":true,\"holidays\":[]}'::jsonb and description = "
    "'Janela \"não perturbe\": envios só fora deste horário quando respect_dnd=true';",
])

header = """-- N-102 · janela de envio das campanhas TalkX (send_weekdays + DND): correcao
-- Rollback: %s
-- Corrige 20261009203548_talkx_campaigns_send_weekdays_dnd.sql (refazer):
--   1) save_talkx_campaign_draft / update_talkx_campaign_limits faziam
--      (jsonb -> 'send_weekdays')::smallint[], cast por I/O que estourava 22P02
--      (invalid_input_syntax) para valor nao-inteiro e aceitava fora de 0..6.
--      Agora a conversao e validada elemento a elemento e rejeita com 22023.
--   2) talkx_campaign_window_open ignorava schedule_timezone: avaliava weekday,
--      feriados e DND no fuso da sessao (UTC). Agora converte p_at uma vez para o
--      horario local da campanha e usa EXTRACT(DOW ...) de ponta a ponta.
--   3) talkx_campaign_window_open era executavel por authenticated. Agora so
--      service_role (REVOKE de PUBLIC, anon e authenticated).
--   4) o INSERT de 'dnd_hours' era destrutivo (ON CONFLICT DO UPDATE) e sobrescrevia
--      valor/descricao de outro dono. Agora e ON CONFLICT DO NOTHING.
--
-- O QUE NAO MUDAR: default do setting dnd_hours, semantica de send_weekdays
-- (null = todos os dias; 0=domingo .. 6=sabado), assinaturas das quatro funcoes.
-- Sem BEGIN/COMMIT (o ledger aplica cada migration em transacao propria).
--
-- Reversao: a linha '-- Rollback:' do cabecalho (acima, executavel) restaura as tres
-- funcoes de 20261009203548 e remove 'dnd_hours' apenas se ainda estiver no default
-- desta serie (preserva valor de outro dono). O ACL endurecido NAO e revertido de
-- proposito: o rollback nao reabre authenticated.

-- =========================================================================
-- 1) send_weekdays nas duas RPCs: validacao elemento a elemento -> 22023
-- =========================================================================
%s

-- =========================================================================
-- 2) update_talkx_campaign_limits: mesma validacao
-- =========================================================================
%s

-- =========================================================================
-- 3) talkx_campaign_window_open: horario local (schedule_timezone) + ACL
-- =========================================================================
%s

-- =========================================================================
-- 4) setting dnd_hours: nao sobrescreve valor de outro dono
-- =========================================================================
%s

""" % (RB, SAVE_F, UPD_F, WIN_F, SETTING)

open(target, 'w', encoding='utf-8').write(header)
print('TARGET', target)
print('bytes', len(header))
for ln in header.split('\n'):
    if ln.startswith('-- Rollback:'):
        print('rollback line len', len(ln))
