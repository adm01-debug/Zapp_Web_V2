do $$ begin if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.unschedule(jobid) from cron.job where jobname = 'csat-reply-capture-tick'; end if; end $$;
drop function if exists public.fn_capture_csat_replies(integer);
drop function if exists public.claim_due_csat_surveys(integer);
drop policy if exists "Service role manages CSAT surveys" on public.csat_surveys;
alter table public.csat_surveys drop constraint if exists csat_surveys_responded_consistency;
alter table public.csat_surveys drop constraint if exists csat_surveys_rating_range;
alter table public.csat_surveys drop constraint if exists csat_surveys_status_check;
drop index if exists public.uq_csat_surveys_conversation;
drop index if exists public.idx_csat_surveys_dispatch;
alter table public.csat_surveys drop column if exists message_text;
alter table public.csat_surveys drop column if exists conversation_id;
alter table public.csat_surveys drop column if exists responded_at;
alter table public.csat_surveys drop column if exists send_at;
alter table public.csat_surveys drop column if exists status;
-- NOTA: rating/agent_id só voltam a NOT NULL sem linha nula; o rollback não apaga convite,
-- então em banco que já recebeu convite (agent_id nulo) ele falha de propósito, em vez de mentir.
alter table public.csat_surveys alter column rating set not null;
alter table public.csat_surveys alter column agent_id set not null;
* consent_status = 'revoked' BLOQUEIA o convite (o convite vira 'failed'); 'granted',
  'unknown', 'opt_in' e nulo liberam. Não há CHECK de consent_status na base, então a
  leitura é por valor: só 'revoked' barra.
* O cooldown conta CONVITES (linhas de csat_surveys em 'sent'/'responded' criadas nos
  últimos 30 dias), não encerramentos de conversa. Um convite que falhou ('failed') não
  consome o cooldown; duas pesquisas para a MESMA conversa nunca coexistem (índice único
  parcial em conversation_id).
* V2 não tem tabela de conversas (a conversa é o contato): conversation_id fica sem FK,
  só como identificador da conversa de origem informado pelo sistema.
