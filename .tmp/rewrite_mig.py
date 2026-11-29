import io, sys

fix = "supabase/migrations/20261010124150_talkx_n102_window_fixes.sql"
text = io.open(fix, encoding="utf-8").read()
lines = text.split("\n")
rollback = lines[1]

i = rollback.index("CREATE OR REPLACE FUNCTION public.talkx_campaign_window_open")
wo = rollback[i:]
j = wo.index("delete from public.talkx_settings")
wo_body = wo[:j].rstrip()          # "...$function$;"
deld = wo[j:].strip()              # "delete from ... ;"

acl = ("REVOKE ALL ON FUNCTION public.talkx_campaign_window_open(uuid, timestamptz) "
       "FROM PUBLIC, anon, authenticated, service_role; "
       "GRANT EXECUTE ON FUNCTION public.talkx_campaign_window_open(uuid, timestamptz) "
       "TO authenticated;")

new_rollback = wo_body + " " + acl + " " + deld

header = [
    "-- N-102 - janela de envio das campanhas TalkX (send_weekdays + DND): correcao",
    "-- Rollback: " + new_rollback,
    "-- Corrige 20261009203548_talkx_campaigns_send_weekdays_dnd.sql (refazer) em 4 pontos:",
    "--   1) save_talkx_campaign_draft / update_talkx_campaign_limits faziam",
    "--      (jsonb -> 'send_weekdays')::smallint[] -- cast por I/O que estourava 22P02",
    "--      (invalid_input_syntax) para valor nao-inteiro e aceitava dia fora de 0..6.",
    "--      Agora a conversao e validada elemento a elemento e rejeita com 22023.",
    "--   2) talkx_campaign_window_open ignorava schedule_timezone: avaliava weekday,",
    "--      feriados e DND no fuso da sessao (UTC). Agora converte p_at uma vez para o",
    "--      horario local da campanha (AT TIME ZONE) e usa EXTRACT(DOW ...) de ponta a ponta.",
    "--   3) talkx_campaign_window_open era executavel por authenticated. Agora so",
    "--      service_role (REVOKE de PUBLIC, anon e authenticated).",
    "--   4) o INSERT de 'dnd_hours' era destrutivo (ON CONFLICT DO UPDATE) e sobrescrevia",
    "--      valor/descricao de outro dono. Agora e ON CONFLICT DO NOTHING.",
    "--",
    "-- O QUE NAO MUDAR: default do setting dnd_hours, semantica de send_weekdays",
    "-- (null = todos os dias; 0=domingo .. 6=sabado), assinaturas das funcoes tocadas.",
    "-- Sem BEGIN/COMMIT (o ledger aplica cada migration em transacao propria).",
    "--",
    "-- Reversao: a linha '-- Rollback:' (acima, executavel) recria",
    "-- public.talkx_campaign_window_open no corpo e no ACL de 20261009203548 (volta a",
    "-- conceder EXECUTE a authenticated) e remove 'dnd_hours' apenas se ainda estiver",
    "-- no default desta serie, preservando valor de outro dono. As RPCs de cast",
    "-- (save_talkx_campaign_draft / update_talkx_campaign_limits) tem assinatura e ACL",
    "-- identicas antes e depois: a reversao de schema delas e o proprio ACL inalterado.",
]

out = header + lines[23:]
io.open(fix, "w", encoding="utf-8").write("\n".join(out))
print("ok linhas=%d rollback_chars=%d" % (len(out), len(new_rollback)))
